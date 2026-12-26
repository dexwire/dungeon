"""Builds the gargoyle end to end: build.py <work dir> <out.glb> [--reuse]   (--reuse redoes only the rig and clips)"""
import os, sys, time, bpy, numpy as np
import model, clips, scene

work, out = os.path.abspath(sys.argv[1]), os.path.abspath(sys.argv[2])
SIZE = {'Hide': 2048, 'Wings': 1024}
T0 = time.time()
log = lambda *a: print(f'[{time.time() - T0:6.1f}s]', *a, flush=True)


def active(ob):
    bpy.ops.object.select_all(action='DESELECT'); ob.select_set(True); bpy.context.view_layer.objects.active = ob


def unwrap(ob):
    ob.data.uv_layers.new(name='UVMap'); active(ob); bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.smart_project(angle_limit=np.radians(50), island_margin=.0008, area_weight=.3, correct_aspect=True, scale_to_bounds=False)      # wider angles fold the brow over itself
    bpy.ops.uv.select_all(action='SELECT'); bpy.ops.uv.pack_islands(rotate=True, margin_method='FRACTION', margin=.0015, shape_method='CONCAVE'); bpy.ops.object.mode_set(mode='OBJECT')


def bake(ob, name, kind, sock=None, div=1, spp=1, source=None):
    """One channel of every material on ob, as a float array."""
    size = SIZE[ob.name] // div; im = bpy.data.images.new(name, size, size, alpha=False); im.colorspace_settings.name = 'sRGB' if name == 'color' else 'Non-Color'; undo = []
    for t in {sl.material.node_tree for sl in ob.material_slots}:
        n = t.nodes.new('ShaderNodeTexImage'); n.image = im; t.nodes.active = n; undo.append((t, n))
        if sock:
            o = next(q for q in t.nodes if q.type == 'OUTPUT_MATERIAL'); b = next(q for q in t.nodes if q.type == 'BSDF_PRINCIPLED'); e = t.nodes.new('ShaderNodeEmission'); i = b.inputs[sock]
            if i.is_linked: t.links.new(i.links[0].from_socket, e.inputs[0])
            else: v = i.default_value; e.inputs[0].default_value = (v, v, v, 1) if isinstance(v, float) else v
            t.links.new(e.outputs[0], o.inputs[0]); undo.append((t, e))
    active(ob); bpy.context.scene.cycles.samples = spp
    if source: source.hide_render = False; source.select_set(True)
    bpy.ops.object.bake(type=kind, margin=5, use_selected_to_active=bool(source), cage_extrusion=.03, max_ray_distance=.07)
    if source: source.hide_render = True
    for t in {t for t, _ in undo}:
        t.links.new(next(q for q in t.nodes if q.type == 'BSDF_PRINCIPLED').outputs[0], next(q for q in t.nodes if q.type == 'OUTPUT_MATERIAL').inputs[0])
    for t, n in undo: t.nodes.remove(n)
    a = np.empty(size * size * 4, 'f'); im.pixels.foreach_get(a); bpy.data.images.remove(im); log('baked', ob.name, name); return a.reshape(size, size, 4)[..., :3]


def store(name, a, color):
    from PIL import Image
    p = f'{work}/{name}.png'; Image.fromarray((np.clip(a[::-1], 0, 1) * 255 + .5).astype(np.uint8)).save(p, compress_level=1); return scene.image(p, color)


def spread(ob, way):
    """Pull horns, claws and teeth clear of the skin, so the detail bake cannot catch a neighbour. way = 1 out, -1 back."""
    me = ob.data; n = len(me.vertices); i = np.empty(n, 'i'); me.attributes['piece'].data.foreach_get('value', i); v = np.empty(n * 3, 'f'); me.vertices.foreach_get('co', v); v = v.reshape(-1, 3); v[:, 2] += way * 4 * i; me.vertices.foreach_set('co', v.ravel()); me.update()


def baked_material(ob, sculpt=None):
    from scipy.ndimage import gaussian_filter
    for o in filter(None, (sculpt and ob, sculpt)): spread(o, 1)
    c, nrm = bake(ob, 'color', 'EMIT', 'Base Color', spp=2, source=sculpt), bake(ob, 'normal', 'NORMAL', spp=4, source=sculpt); r = bake(ob, 'rough', 'EMIT', 'Roughness', 2, source=sculpt)[..., 0]
    for o in filter(None, (sculpt and ob, sculpt)): spread(o, -1)
    ao = gaussian_filter(bake(ob, 'ao', 'AO', div=2, spp=8)[..., 0], .8)
    k = np.repeat(np.repeat(ao, 2, 0), 2, 1)[..., None]; c = c * (.55 + .45 * np.clip(k * 1.25, 0, 1))
    ims = store(f'{ob.name}_color', c, True), store(f'{ob.name}_normal', nrm, False), store(f'{ob.name}_orm', np.stack([ao, r, r * 0], -1), False)
    s = scene.Nodes('Gargoyle' + ob.name); a, n, o = (s.n('TexImage', image=i) for i in ims); sep = s.n('SeparateColor'); s.t.links.new(o.outputs[0], sep.inputs[0]); nm = s.n('NormalMap'); s.put(nm.inputs[1], n.outputs[0])
    for k, v in (('Base Color', a.outputs[0]), ('Roughness', sep.outputs[1]), ('Metallic', sep.outputs[2]), ('Normal', nm.outputs[0])): s.put(s.bsdf.inputs[k], v)
    g = bpy.data.node_groups.get('glTF Material Output')
    if not g: g = bpy.data.node_groups.new('glTF Material Output', 'ShaderNodeTree'); g.interface.new_socket('Occlusion', in_out='INPUT', socket_type='NodeSocketFloat')
    q = s.n('Group'); q.node_tree = g; s.put(q.inputs[0], sep.outputs[0]); s.m.use_backface_culling = ob.name == 'Hide'
    ob.data.materials.clear(); ob.data.materials.append(s.m); ob.data.polygons.foreach_set('material_index', np.zeros(len(ob.data.polygons), 'i'))


baked = f'{work}/gargoyle.blend'
if '--reuse' in sys.argv:
    bpy.ops.wm.open_mainfile(filepath=baked); obs = {k: bpy.data.objects[k] for k in ('Hide', 'Wings', 'Glow')}
else:
    obs = model.build(); log({k: sum(len(p.vertices) - 2 for p in o.data.polygons) for k, o in obs.items()})
    sc = bpy.context.scene; sc.render.engine = 'CYCLES'; sc.cycles.use_denoising = False; sc.world = bpy.data.worlds.new('w'); sc.world.light_settings.distance = .30
    for o in obs.values(): o.data.validate()
    sculpt = obs.pop('Sculpt'); sculpt.hide_render = True      # must not shade the light mesh it overlaps
    for k in SIZE:
        unwrap(obs[k]); log('unwrapped', k); baked_material(obs[k], sculpt if k == 'Hide' else None)
    bpy.data.objects.remove(sculpt)
    obs['Hide'].data.attributes.remove(obs['Hide'].data.attributes['piece'])
    for o in obs.values():
        for n in ('Col', 'Aux'): o.data.color_attributes.remove(o.data.color_attributes[n])
    bpy.ops.wm.save_as_mainfile(filepath=baked)
rig = clips.armature(); clips.bind(rig, list(obs.values())); clips.bake_clips(rig); log('animated')
bpy.ops.object.select_all(action='DESELECT')
bpy.ops.export_scene.gltf(filepath=out, export_format='GLB', export_animation_mode='NLA_TRACKS', export_force_sampling=False, export_optimize_animation_size=True, export_def_bones=False, export_tangents=False, export_apply=False, export_all_influences=False, export_influence_nb=4)
log('exported', os.path.getsize(out) // 1024, 'KB')
