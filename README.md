# Owlin's Cathedral

A third-person action RPG, starting with its hero: a storm-charged owl.

**Play:** https://dexwire.github.io/dungeon/ (plug in a controller, press any button)

## Controls

| | Controller | Keyboard |
|---|---|---|
| Move (push gently to walk, all the way to run) | Left stick | WASD, Shift to run |
| Back up, then turn round if held | Left stick, away from where he faces | S |
| Look | Right stick | Drag |
| Jump. Hold to fly up, let go to hover, double-tap to drop | A | Space |
| Blast off, on the ground: fire and lightning straight down, and up he goes. Hold for purple and more height. The ground he leaves burns whatever stands on it for a few seconds, wider and stronger the longer the charge | B | E |
| Glide on or off, in the air (on the ground it holds the run) | L3 | T |
| Dash, eight directions with the stick | X | Q |
| Swoop smash, in the air: fire and lightning where the fist lands. Hold to hover and charge; at full charge it is purple. A dash or a jump calls it off | B | E |
| Fire sweep: a quarter ring rolls out at the target, without turning. Hold to charge | LB | 1 |
| Call lightning down on a target near by, or in front; works in the air. Hold to charge | RB | 2 |
| Double blast (large area), fire on his left and lightning on his right. Hold to charge; at full charge it is purple | LB + RB | 3 |
| Purple homing shot | Charge LT and RT together, then let go | Hold F and G |
| Homing fire. Hold to charge | LT | F |
| Homing lightning. Hold to charge | RT | G |
| Portrait camera | | C |
| Camera on the target, or back to normal. It turns to the nearest enemy, awake ones first, unless you pick another | Y | V |
| Pick another target, with the camera on one | Flick the right stick | Tab, or swipe |
| Camera behind, or onto the gargoyle in a fight | R3 | R |
| Zoom | D-pad up / down | Wheel |
| Show or hide the list of controls (hidden at first) | View | H |
| Pause, and back | Menu | Esc or P |
| Volume | D-pad left / right | - and =, M to mute |

Xbox names are shown; the on-screen help switches to PlayStation or Nintendo labels. Touch controls appear on phones.
While an attack is being charged the target stays the same, however the owl moves, until it falls or the right stick (or mouse) turns the view to another.
The circle on the target takes on the look of the attack in hand: flame, lightning, half of each, or a purple void (`src/reticle.js`). The camera hangs on a loose leash, so the owl can move about on screen before it follows (`LEASH` in `src/main.js`). Locked on, it turns with the enemy and keeps it in view (`LOCK`), and with a wall behind the owl it looks over his head (`SQUEEZE`). Movement and combat numbers are in `TUNE` in `src/hero.js`, and damage and radius are in `KINDS` in `src/effects.js`.

## Menus and tutorial

The game opens on a main menu with Play, Levels and Tutorial. Levels lists the eight places in the order they are played, then the four levels of the one chosen, with the name of any boss; all of them are open from the start. Choosing one loads the page afresh at that level. The pause button (also on screen, top right) stops the game and offers Resume, Restart checkpoint, Menu and Quit. A checkpoint is the start of a level: the owl goes back there with full health, and enemies already beaten stay beaten. The main menu then has Continue, Levels, Tutorial and New game, which starts over from the first level. Quit asks once, drops the run and goes back to the title; from the title it closes the tab, or says so if the browser will not. The button in the corner fills the screen: Esc still pauses there, and held it leaves fullscreen where the browser allows that, or else Esc does both. A level that loads the page afresh leaves fullscreen until the next click or key. All of it works with a controller (left stick or D-pad, A, B), keyboard, mouse or touch.

The tutorial is eleven short lessons with the real controls, on straw dummies near the start of the level the owl is in. Opened in the middle of a game, it puts the owl back exactly where he was. Pausing in it offers to skip a lesson or leave.

The list on screen is `src/menu.js`, what is on it is in `src/main.js`, and the lessons are `LESSONS` in `src/tutorial.js`: when a control changes, change its lesson and `NAMES` there too. `?menu=0` starts without the main menu, as `?debug` does unless `menu=1` is added.

## Cooldowns and stamina

| | Ready again after |
|---|---|
| LT, RT | 0.2 seconds for a tap, up to 2 for a full charge |
| LT + RT (purple shot) | 4.5 seconds, for both triggers |
| LB | 4.5 seconds |
| RB | 5.5 seconds |
| LB + RB | 12 seconds, apart from LB and RB |
| Blast off | 6 seconds |
| Swoop | 5 seconds |

The wait starts when the attack goes off. A button kept down while it waits starts charging as soon as it is ready. LT and RT have six shots each, counted on the two halves of the bar under his health: every shot takes one, charged or not, and the purple one takes one from each. A second without using a trigger brings all six of its shots back. Its sixth in a row holds it up for three seconds; the other trigger goes on as before. Enemies cannot break off a launch or a double blast: a hit still hurts, but the charge goes on, and nothing knocks the owl down while he is on his way up. Dashes use a quarter of the stamina bar each, and it fills again from 0.7 seconds after the last one, at 22% a second. Jumping, flying and gliding cost nothing.

The display at the bottom of the screen shows all of this, with lines between the buttons that combine. On touch the buttons themselves fill up. It is in `src/deck.js`.

## Stuns, burning and other lasting effects

| From the owl | Does |
|---|---|
| Fire (LT, LB, the fire side of a quick launch or swoop) | Sets enemies burning: 0.3 damage a second for each stack, up to 5 stacks, until 4 seconds after the last hit. Charged fire leaves 2 stacks |
| Lightning (RT, RB, the lightning side of a quick launch or swoop) | Leaps on to as many as 3 more awake enemies within 5.5 m of each other, with 60% of the damage each time |
| Purple (charged LT + RT, charged launch, charged swoop smash, LB + RB) | Stuns for about 2 seconds, and brings fliers down. Bosses and half-bosses are only stunned by LB + RB, for 1 second and at most once in 6 |

| From enemies | Leaves on the owl |
|---|---|
| Spiders' fireballs | Burning |
| Spit from gargoyles and the stone lion, and the gargoyle's slam | Poison |
| Glass splinters from the ghost and the glass knights | Bleeding |

Each takes 2 health a second and stops the owl healing. From ordinary enemies it wears off after 4 seconds; from a boss or half-boss it stays. LB + RB clears all of it. The numbers are in `src/ailments.js`.

## The four levels

All are built by code when the game starts; there are no model files for them. Each ends at a pair of doors that swing open when the level is won and shut behind the owl. If the owl falls, it starts again at the beginning of the level it is in.

1. The Hall of Chandeliers, about 95 m long: a vaulted banqueting hall with a chequered marble floor. Ten of its chandeliers are spiders, and two middle-sized lions stand before the doors at the far end. There is no boss; once all twelve are down the doors open.
2. The crypt, about 90 m long: three vaulted aisles lined with tombs, then a round domed den, lit in jade, where the stone lion sits. He wakes once the eight guardians are down; beat him and the doors open.
3. The yard, about 95 m long and indoors: a vaulted lane, then a graveyard court under a great vault of stone and leaded glass, up to the front of the cathedral. Once its twelve guardians are beaten a stained glass ghost comes out of the rose window; beat him and the doors open.
4. The cathedral, about 110 m long: a nave with side aisles, a crossing open to the sky with two transepts, then the choir and apse, where the boss waits.

After the cathedral comes the Forbidden Library, about 310 m of it in four rooms with doors between them.

1. The Reading Hall: two storeys of shelves, a long carpet, and desks where suits of paper armour sit and read.
2. The Stacks: free-standing shelves as tall as houses with alleys between them. One has come down across the middle: walk under it or fly over.
3. The Scriptorium: slanting desks, sheets hung up to dry, and a well of ink that has overflowed.
4. The Chamber of the Manuscript: a short hall, then a dome where a giant book stands open. The Illuminated Dragon is drawn on its right-hand page, and comes off it once the five guardians in the hall are beaten.

Add `?level=reading`, `?level=stacks`, `?level=scriptorium` or `?level=vault` to start there.

After the library comes the Drowned Cloister, about 280 m of it, flooded to the ankle and lit by the moon.

1. The Drowned Walk: a covered way with holes in its vault, and slabs of it lying in the water to step across on.
2. The Moonlit Garth: a square court with a fountain in the middle and a covered walk all round.
3. The Cistern: a forest of columns under the court, lit through three wells.
4. The Heron's Pool: a short hall, then a round pool open to the sky, with stumps of columns standing in it. The Moon Heron stands on the tallest, and wakes once the four enemies in the hall are beaten.

Lightning runs across the water. Where the storm is about to strike, a ring glows on the surface for 1.6 seconds; the strike (12) then spreads through all the water near it and hurts enemies standing in it too. A dry slab, a jump or wings keep the owl out of it. His own lightning does the same for him: whatever it hits in the water, 60% of it runs on to every enemy who is wading nearby. The numbers are in `STORM` in `src/cloister/water.js`.

Add `?level=walk`, `?level=garth`, `?level=cistern` or `?level=mere` to start there.

After the cloister comes the Glasshouse, about 260 m of iron and glass under the moon, with nobody left to prune it.

1. **The Orangery**: a long house of orange trees in tubs. The first thorn stags stand among them.
2. **The Palm House**: palms up to the roof, a gallery of iron along both sides with a stair to each, and a bridge between them.
3. **The Briar House**: brambles (5 and Bleeding to walk into) have shut the way. Go round, fly over, or set fire to them: they burn down for good. Fire lights the old fire baskets too, and no moth can keep away from one.
4. **The Rosarium**: a dome with one rose left in it.

Add `?level=orangery`, `?level=palms`, `?level=briars` or `?level=rosarium` to start there.

After the glasshouse comes the Foundry, about 280 m of it, where the bells and the statues were cast.

1. The Casting Hall: a long hall with a river of molten bronze down the middle, bridges over it, and the last bells that were made here still hanging from the cranes.
2. The Moulding Floor: rows of moulds with something in them, the channels that fed them, and a great angel in its scaffold that was never finished.
3. The Rivers of Bronze: a cavern with hardly any floor, only slabs and iron wheels that turn in the bronze, and ladles overhead that somebody still empties.
4. The Great Furnace: a short porch, then a round floor in a ring of molten bronze before the mouth of the furnace. The Bellfounder works there, and turns round once the four enemies on the porch are beaten.

The bronze burns: 7 and Burning, again and again for as long as the owl stands in it. Jump it, fly over, or make a way across: lightning sets a round of it hard for a few seconds, and it can be walked on until it glows and sinks. Some of the ladles tip when the owl comes near; a ring on the floor shows where it will fall 1.8 seconds before it does. The numbers are in `SCALD` in `src/foundry/bronze.js`.

Add `?level=casting`, `?level=moulds`, `?level=rivers` or `?level=furnace` to start there.

After the foundry comes the Bell Tower, four rooms one above the other. The way out of each is a hatch in the roof that opens once its enemies are beaten: fly up through it. The owl comes out of the floor of the next.

1. The Rope Room: bell ropes that sway out of the owl's way, two galleries with steps up to them, and two lifts that balance each other.
2. The Clockwork: great wheels that turn and carry whoever stands on them, a pendulum (12) and the tower's clock from behind.
3. The Swinging Bells: three bells that knock an owl out of the air (12) if he is in their way.
4. The Belfry: open to the sky, where the Great Bell hangs.

Add `?level=ropes`, `?level=clock`, `?level=bells` or `?level=belfry` to start there.

On top of the tower is the Frozen Observatory, about 250 m of it in four rooms with doors between them.

1. The Hall of Telescopes: brass telescopes at tall frosted windows, a giant one that has fallen across the way, and long icicles that crack and drop (10) when someone walks beneath.
2. The Orrery: a round room with a turning model of the planets. They knock down an owl who gets in their way (12), and the low ones sweep the floor. The toothed wheel in the middle carries whoever stands on it.
3. The Hall of Star Charts: a black glass floor with the sky under it, and a great globe in its rings. Stars fall where a ring closes on the floor (10), until the doors are open.
4. The Glass Dome: northern lights outside, a great telescope, and four stones to hide behind. The Eclipse hangs under the top of it.

Add `?level=scopes`, `?level=orrery`, `?level=charts` or `?level=dome` to start there.

Last comes the Hall of Mirrors, about 240 m of a frozen palace in four rooms with doors between them. The glass shows what is really in the room, and what is struck cracks for a while.

1. The Promenade: a long gallery with windows down one side and mirrors down the other. The dancers turn between the chandeliers.
2. The Cabinet of Doors: five doorways in every wall, and all but one or two of them are only reflections. A false one shows the owl walking towards himself.
3. The Ballroom: three couples go round the floor and the hosts dance in the middle. They all come at once.
4. The Looking Glass: eight sides, all mirrors, under a dome of hanging splinters. The Mirror Owl comes out of the great one at the end. The game ends here, with the sunrise.

In the first three rooms the owl's reflection is now and then somebody else's.

Add `?level=promenade`, `?level=cabinet`, `?level=ballroom` or `?level=glass` to start there. Add `?level=crypt`, `?level=yard` or `?level=cathedral` to the address to start there, or `?level=ghost` to go straight to the stained glass ghost.

| File | Does |
|---|---|
| `src/gallery.js` | The first level: layout (`GALLERY`), furniture, webs, its lighting and collision. The chandeliers light it, and each one's light moves with it |
| `src/crypt.js` | The second level: layout (`CRYPT`), tombs, the den, its lighting and collision |
| `src/yard.js` | The third level: layout (`YARD`), its roof, graves, trees, the cathedral's front, its lighting and collision |
| `src/cathedral.js` | The fourth level: layout (`PLAN`), lighting and collision |
| `src/runs.js` | The levels after the cathedral, four to a run, each run built only when the owl gets there. The game ends after the last of them |
| `src/library/index.js` | The Forbidden Library as a run: who stands where (`spawns`), names, scenes and sounds |
| `src/library/rooms.js` | Its rooms: layout (`READING`, `STACKS`, `SCRIPT`, `VAULT`), furniture, lighting and collision |
| `src/library/kit.js` | Books, shelves, floating candles, drifting pages and the writing on them |
| `src/library/paper.js` | The paper armour: the picture its sheets are cut from, and how they are folded |
| `src/finish.js` | What the enemies built by code are made of: marble, bronze, leather, ink and so on. Draws a small picture for each, and works out where a body is dark or worn |
| `src/sculpt.js`, `assets/foes/` | Reads the bodies carved by `tools/foes`, one Python file for each part of the game: `library.py`, `cloister.py` and so on make them again, and `sculpt.py` holds the chisels |
| `src/cloister/index.js` | The Drowned Cloister as a run: who stands where (`spawns`), names, scenes and sounds |
| `src/cloister/rooms.js` | Its rooms: layout (`WALK`, `GARTH`, `CISTERN`, `MERE`), lighting and collision |
| `src/cloister/kit.js` | Arcades, slabs, falling water, lanterns, lilies, reeds, and its own night sky |
| `src/cloister/water.js` | The water, what is mirrored in it, and the lightning that runs across it. The light version leaves the mirror out |
| `src/glasshouse/index.js` | The Glasshouse as a run: who stands where (`spawns`), names, scenes and sounds |
| `src/glasshouse/rooms.js` | Its rooms: layout (`ORANGERY`, `PALMS`, `BRIARS`, `ROSARIUM`), lighting and collision |
| `src/glasshouse/kit.js` | Iron ribs, glass, leaves that sway, palms, beds, ivy, and the moonlight through the bars |
| `src/glasshouse/briar.js` | Brambles that burn down, and the fire baskets |
| `src/glasshouse/foes.js` | The thorn stags and the moths |
| `src/glasshouse/rose.js` | The Night Rose and her vines |
| `src/foundry/index.js` | The Foundry as a run: who stands where (`spawns`), names, scenes and sounds |
| `src/foundry/rooms.js` | Its rooms: layout (`CASTING`, `MOULDS`, `RIVERS`, `FURNACE`), lighting and collision |
| `src/foundry/kit.js` | Bells, ladles, wheels, moulds, anvils, spouts, and what every room of it has |
| `src/foundry/bronze.js` | The molten bronze: how it runs, burns, sets when lightning strikes it, and falls from a ladle |
| `src/belltower.js` | The Bell Tower as a run: who stands where (`ROOMS`), names, scenes and sounds |
| `src/skyline.js` | The castles that stand in the cloud round the top of the bell tower |
| `src/tower.js` | Its rooms and hatches: layout (`TOWER`), lighting, collision, and everything in them that moves |
| `src/doors.js` | The doors between them (`exits` in `src/world.js`) |
| `src/observatory/index.js` | The Frozen Observatory as a run: who stands where (`spawns`), names, scenes and sounds |
| `src/observatory/rooms.js` | Its rooms: layout (`SCOPES`, `ORRERY`, `CHARTS`, `DOME`), lighting, collision, and everything in them that moves or falls |
| `src/observatory/kit.js` | Ice, brass, frosted glass, telescopes, star charts and the night sky |
| `src/mirrors/index.js` | The Hall of Mirrors as a run: who stands where (`spawns`), names, scenes, sounds and the ending |
| `src/mirrors/rooms.js` | Its rooms: layout (`PROMENADE`, `CABINET`, `BALLROOM`, `GLASS`), which doorways are real (`real`), lighting and collision |
| `src/mirrors/glass.js` | The mirrors: one is drawn anew each frame, and how they crack and ripple. The light version draws plain silver instead |
| `src/mirrors/kit.js` | Plaster, gilding, curtains, chandeliers, candelabra and the band's instruments |
| `src/masonry.js` | Walls, arches, columns and vaults they are put together from |
| `src/glow.js`, `src/glass.js` | Stone shader, flames, light beams, banners, stained glass |
| `src/warm.js` | Gets everything ready to be drawn before it is first seen |
| `src/solids.js` | What stops the owl, enemies, missiles and the camera |
| `src/world.js` | Sky, storm, character lights, and the enemy starting spots in `spawns` |

None of them casts real shadows. The shader works out candlelight, moonlight through the windows and floor reflections from position alone, which keeps it cheap to draw.

## Cutscenes

The cutscenes tell one story. Morning is kept in the cathedral, until somebody breaks it into eight pieces and hides one in each part of the house. The night does not end, and what keeps still by day begins to move. The owl, who watches at night and has never seen a sunrise, goes after the pieces, along a trail of black feathers. The thief is his own reflection, which lives in the dark windows and is put out by every morning.

- The first scene of the game (`OPENING`) shows how it happened, before the first level's own. The last one shows the pieces become the sun, and the house by daylight.
- Every level begins with a line of it, every boss and half-boss has one, and after each of the eight bosses the piece he kept flies to the owl (`found`). In the last shot of a level's scene the pieces he has so far go round him, and eight small lights in the lower left corner count them.
- The words, the feather, the pieces and these scenes are in `src/story.js`: `LEVEL`, `BOSS`, `PIECE`, `BEFORE` and `AFTER`. A new level needs a line in `LEVEL`.
- Nobody who sleeps in a level is seen in its opening scene before the last shot, which is the game's own view (`asleep` in `src/scenes.js`). Only the chandeliers stay, hanging still like any other. Keep the camera on the room when you add a scene.

A short camera scene plays as each level begins and as each boss appears, once a visit. Any jump or attack button ends it, and so does the Skip button on screen. The first chandelier to come alive has a scene of its own (`SPIDERS`), and the others wait until it is over. After the owl falls they are not repeated. They are listed in `src/scenes.js`, and the camera moves they are put together from are in `src/shots.js`: `LEVELS` holds the camera moves for each level, `BOSS` those for the gargoyle, and `HALVES` the names of the half-bosses, who bring their own camera (`shot` in `src/ghost.js` and `src/stonelion.js`). The sun of the ending is `dawn` in the shaders and `day` in `src/world.js`, and it ends on a menu. While any scene plays, enemies take the owl for beaten: they start no attacks, cannot hurt him, and their shots are gone; for 0.8 seconds afterwards they still cannot hurt him (`asPrey` in `src/main.js`). `?scenes=0` leaves out all but the half-bosses' own.

Each kill gets a moment of its own, during which the player stays in control (`src/kills.js`). The bigger the attack that lands it and the bigger the enemy, the longer the slow motion and the further the camera leans in: `LEAST` is a tap on the smallest enemy, `MOST` a fully charged attack on a boss, and `SHARE` says how much each of the two counts. Kills by burning, leaping lightning or burning ground count as the smallest attacks, and the last enemy of a fight gets a little extra. From the middle up, the camera steps to the side so the owl does not hide the enemy, and stays until he goes up in smoke or shatters, or only a moment while another enemy is awake nearby. The target camera lets go of a fallen enemy at the same time. A kill within 1.6 seconds of another does not slow time unless it is a bigger one. Moving the camera calls the lean off. The gargoyle's own fall goes straight to the ending. With reduced motion switched on, the camera stays where it is.

## The smaller enemies

Eight small statues stand in the crypt in two groups. Twelve stand in the yard in three groups of four, some small and some middle-sized. Twelve more line the nave in two groups of six, eight small and four middle-sized, and two glass knights wait beyond them. A group wakes when the owl comes close or hits one of them, and at most three attack at the same time. A beaten enemy keeps moving the way it was going and then goes up in a puff of smoke, which drifts on with it (`src/poof.js`). The glass knights, the stained glass ghost and the chandelier spiders shatter instead, and their shards fly on the same way until they slide to rest or meet a wall.

| Enemy | Health | What it does |
| --- | --- | --- |
| Guardian lion | 8 | Gallops in, circles, bites (9), and pounces from up to 7 m (12): dash aside. It can leap about 3.5 m up at an owl on the wing. One that flies higher, up to 10 m off, it roars at (4) |
| Small gargoyle | 6 | Swipes on the ground (8) and dives from the air (11) |
| Middle-sized lion | 17 | As the small one, with more reach: bite 14, pounce 17 from up to 8 m and 4.5 m up, roar 6 |
| Middle-sized gargoyle | 15 | Swipes (12), dives (15), and spits green fire from the air (10) |
| Glass knight, two in the cathedral | 13 | The ghost's little brothers. They step out of the last two aisle windows when the rest are down, or once the owl is past them: sword (9), charge (12), three splinters (6 each). Numbers are in `SQUIRE` in `src/ghost.js` |

The big gargoyle cannot be hurt or woken until all of them in the cathedral are down. If the owl falls, the ones already beaten stay beaten. Once the big one has been beaten and returns to his plinth, so do those twelve and the glass knights.

The ten chandelier spiders of the first level hang from the vault until the owl comes near or hits one, then shake, drop and unfold. Do not stand under them.

| Spider | Health | What it does |
| --- | --- | --- |
| Small, eight of them | 6 | Lands on whoever is below (10), stabs with its front legs (7), leaps from up to 6 m after its candles flare (10). Spits a ball of fire from up to 14 m (8), also at an owl in the air |
| Large, two of them | 17 | Lands on whoever is below (16) and stabs (12). Climbs back up on a thread, follows the owl and drops (16): leave the glowing ring, then strike while it gets up. Spits three balls of fire in a fan (9 each) |

They are built by code in `src/spider.js` (numbers in `SMALL` and `LARGE`) and have no animation clips: each leg places its own foot. At most two spit at the same time, and tables and columns stop the fire. When one dies its candles go out, and the hall grows darker.

Between attacks they circle, change direction, spring away from shots or after a strike, and now and then stop to roar. Turns, starts and blows also rock the back, head and tail on loose springs, on top of the clips (`_springs` and `_follow` in `src/gargoyle.js`). Numbers and moves are in `src/guards.js`; the spots are in `spawns` in `src/world.js`.

The library has its own. Books and ink go up in smoke; the paper armour comes apart into its sheets, which burn. Their numbers are in `src/library/foes.js`.

| In the library | Health | What it does |
| --- | --- | --- |
| Book | 5 | Asleep on a pile of others. Flaps about, opens wide and dives to bite (9) |
| Large folio | 14 | As the small one, with a bigger bite (15). Throws three of its own pages (7 each, and bleeding) |
| Ink creature | 8 | A blot on a page on the floor until the owl comes near. Rakes with its claws (9), spits ink (8, and poison), and sinks into the floor: once the pool stops under the owl it bursts upwards, 3 m high (11) |
| Large ink creature | 19 | Claws 13, three balls of ink (9 each), and bursts 4 m high (17) |
| Suit of paper armour | 12 | Folded out of the same manuscript as the dragon. Reads at a desk. Sweeps (11), chops (14), lunges from up to 8 m (13), and throws its book at an owl further off or in the air (9) |
| Captain | 26 | Sweeps 16, chops 20 with a burst of gold where the sword lands, lunges 17 |

The cloister has its own. They wake one group at a time, and their numbers are in `src/cloister/foes.js`.

| In the cloister | Health | What it does |
| --- | --- | --- |
| Fountain statue | 9 | Throws water from its urn (8), sweeps a jet of it from side to side (5 at a time), and empties it on the floor round itself (10). Breaks to pieces |
| Large fountain statue | 21 | Three throws of 9, a longer jet (7), and a wider burst (15) |
| Reflection | 8 | A glowing ring in the water until the owl comes near, then climbs out of it in his own shape. Strikes with its wings (9), spits (8), sinks, and once its ring stops under him shoots up 3 m high (11). Lightning does half as much again, fire 70% |
| Large reflection | 19 | Strikes for 14, spits three times (9 each), and shoots up 4 m high (16) |

The glasshouse has its own. They wake one group at a time, and their numbers are in `src/glasshouse/foes.js`.

| In the glasshouse | Health | What it does |
| --- | --- | --- |
| Thorn stag | 11 | Sweeps its antlers (9), charges along a line it shows first (14), and throws thorns at an owl on the wing (6 each); all leave Bleeding. One that charges into a wall is stuck there for 2.6 seconds and takes half as much again. Fire does a third more |
| Great thorn stag | 22 | The same, harder (13, 17 and 7), and rears up to bring thorns out of the ground round it (14) |
| Moth | 5 | Dives (8 and Poisoned). Any fire draws it: a burning patch, a burning enemy, a lit basket, or the shot being charged in the owl's hand. Fire does more, and one that burns sets light to those beside it |
| Great moth | 15 | The same (13), and a gust from its wings that takes the owl out of the air |

The foundry has its own. They wake one group at a time, and their numbers are in `src/foundry/foes.js`.

| In the foundry | Health | What it does |
| --- | --- | --- |
| Half-poured statue | 9 | Cuts with a sword (10), throws bronze (8), and runs across the floor as a wave (11), all of them burning. While it is soft, fire does a third of its damage. Lightning sets it hard for 8 seconds: it stands still for a moment, is half as fast, can neither throw nor run, and every blow does 60% more |
| Large half-poured statue | 21 | Cuts for 15, throws three at a time (9 each), and its wave is wider (15) |
| Living hammer | 8 | Brings its head down on the ring in front of it (11) and is stuck for a moment, when blows do 40% more. Throws itself at the owl (10), up to 4 m high |
| Sledgehammer | 20 | A wider blow (17), and a throw that reaches higher (15) |
The Bell Tower has its own. They wake by distance in all directions, so flying higher wakes the next group.

| Enemy | Health | What it does |
| --- | --- | --- |
| Small bronze bat | 5 | Hangs on a cord as a small bell, unfolds, circles and dives (8) |
| Large bronze bat | 15 | Dives (13), and rings: a cone of sound that takes an owl out of the air (6) |
| Clockwork saint | 9 | Every clock in the tower strikes every 8 seconds, and all waking saints strike with it: a hammer blow up close (14), a crack along the floor from further off (10), or its halo thrown at an owl in the air (11). Halfway through the hour it swings at whoever is next to it (8) |
| Large clockwork saint | 20 | The same with more reach: 20, 14, 15 and 12 |

They are `src/bats.js` and `src/saints.js`, built from parts and shattered by `src/brass.js`, which the chandelier spiders share.

The Frozen Observatory has constellations. Asleep they are a few dim stars; awake, lines of light join them and the night sky fills in the body. Their numbers are in `src/observatory/beasts.js`.

| In the observatory | Health | What it does |
| --- | --- | --- |
| Star hound | 9 | Bites (9), pounces (12), and draws a line on the floor that it then streaks along (12) |
| Star lion | 20 | The same, larger and with a mane: 14, 17 and 17 |
| Star bear | 24 | Sweeps with either paw (13), rears up and comes down in a ring (18), and throws stars (8) at an owl who is far off or in the air |
| Star eagle | 7 | Stoops (10) and looses three feathers (6) |
| Large star eagle | 18 | The same: 14, and five feathers of 8 |

The Hall of Mirrors has dancers and hands. Their numbers are in `src/mirrors/foes.js`.

| In the hall of mirrors | Health | What it does |
| --- | --- | --- |
| Waltzing armor | 14 each | Always two together. They whirl at the owl arm in arm (9), part, and lunge from both sides at once (12). If he flies, one throws the other up at him (11). Beat one and the other grieves for two seconds, then fights on alone and faster |
| The hosts | 31 each | The same, a head taller: 13, 16 and 15 |
| Hand in the glass | 9 | Moves from mirror to mirror; the glass ripples where it is about to come out. Swipes (11), slams (14) and flings splinters (9). It can only be hurt while it is out |
| Great hand | 24 | The same with a longer reach: 15, 19 and five splinters of 11 |

Every one of them leaves the owl bleeding.

## The lions' roar

Every lion, large or small, can roar an owl out of the air. It breathes in for most of a second, with dust drawn into its jaws, and then rings of sound run out in a cone. An owl hit in flight drops to the floor and cannot fly, glide or swoop until he lands. To dodge it, dash as the rings arrive, leave the cone, or put a pillar in between. Each lion then needs six seconds or more before the next one. The numbers are under `roar` in `src/guards.js` and `src/stonelion.js`.

## The stone lion

The half-boss of the level before the yard: a guardian lion in grey stone, over three metres tall on his feet, with jade fire inside. He sits on his plinth until that level's guardians are down, then breaks loose, roars and leaps to the floor. If the owl falls he goes back to his plinth, whole again, and wakes when the owl comes near. He never leaves his den, but spits fire at an owl who does. 50 health; below half he is quicker, stamps twice as many waves and charges twice.

| His move | Answer |
|---|---|
| Bite (13) and a wide sweep of the paw (12) | Dash, or stay further off |
| Rears up and stamps (21 beneath his paws), sending a green wave through the floor (13) | Jump over the wave |
| Leaps from up to 13 m (18), and over 7 m up at a flying owl, with a smaller wave as he lands | Dash aside, then jump |
| Roars an owl out of the air (8), from up to 19 m | Dash as the rings arrive |
| Scrapes the floor, then charges in a straight line (20) | Step aside. If he runs into a wall he is dazed for over two seconds and takes half as much damage again |
| Roars three to five balls of green fire (9 each), mostly at an owl in the air | Keep moving |

He is `src/stonelion.js` (numbers in `GREAT`). The half-bosses are listed by level in `halves` in `src/main.js` and share the same handles: `rise`, `skip`, `retry`, `clear`, `awake`, `entering`, `beaten` and `shot`.

## The stained glass ghost

The yard's half-boss: a floating knight of coloured panes. When the twelve guardians are down and the owl is in the court, the camera turns to the great window and he steps out of it, leaving it dark. Any jump or attack button cuts his entrance short. If the owl falls he waits before the doors, whole again, and the entrance is not repeated. He follows the owl into the air.

| His move | Answer |
|---|---|
| Sword cuts, up to three in a row | Dash, or step back |
| Charge with the sword, along the line of light on the ground | Dash sideways once the line stops turning |
| Seven splinters of glass, one after another | Dash, or keep moving |
| A rose of light under the owl, then a shaft from the sky | Leave the circle; flying up does not help |

Below half health he throws more splinters, calls three roses instead of one, and recovers faster. When he breaks, his colours go back to the window. He is built by code when the game starts, so there is no model file; his numbers are in `GHOST` in `src/ghost.js`.

## The gargoyle

He sits on a plinth below the apse windows as a statue, and wakes when the small ones are beaten and the owl reaches the crossing. All of the owl's attacks work on him.

| His move | Answer |
|---|---|
| Claw swipes, one to three in a row | Dash, or step back |
| Two-fisted ground slam | Jump or fly over it |
| Green fire, on the ground or in the air | Dash sideways |
| Dive from the air, after a short hang | Dash when he stops in the air |

Glass knights join him while the fight lasts. The first steps out of an apse window after 8 seconds, then one every 14, coming faster each time, up to three at once. Beating one keeps the next away for at least 8 seconds, so you can leave them and let them add up, or clear them and have him to yourself for a while. When he falls they break too. The timing is in `RESERVE` in `src/reserve.js`.

Enough damage in a row makes him flinch, or knocks him out of the sky. Below half health he is quicker, swipes up to three times running and spits three balls of fire at once. At zero health he goes up in smoke, and a new statue takes the plinth after about 15 seconds or more. The owl heals slowly when left alone; at zero health the fight starts over. The gargoyle's numbers are in `FOE` in `src/gargoyle.js`, and the owl's health is in `TUNE`.

## The Illuminated Dragon

The boss of the library, a drawing in gold leaf with no thickness at all: he slides off the page of the great manuscript, and his body follows wherever his head has been. 95 health. Five loose pages hang on him as armour, shown as marks under his bar, and while he has any only 35% of a blow gets through. Fire, burning and purple (at 70%) burn them away one by one. Without them he drops to the floor for 6.5 seconds, open to everything, then goes back into the book for three new ones. If the owl falls he is back on his page, whole again.

| Attack | Damage | How to avoid it |
|---|---|---|
| Swoop, down a lane of light on the floor. Twice below half health | 17, bleeding | Leave the lane, or fly over 3 m |
| Molten gold, three balls, five below half health | 11 each, burning | Dash |
| Letters of gold written on the floor, five, then eight below half health | 15 each, burning | Leave the ring before it closes |
| Goes flat, slides over the floor as a drawing, and shoots up under the owl | 18 | Keep moving, and leave the ring |

He is `src/library/dragon.js`, with his numbers in `DRAGON`.

## The Moon Heron

The boss of the cloister, a marble bird who fights in the air and from the stumps of the columns, and never comes down by herself. 190 health. Enough damage in a row, or LB + RB, brings her down into the water for about 4 seconds, where every blow counts for half as much again; after that she cannot be brought down for 12 seconds. The more she is hit between attacks, the sooner the next one comes. Below half health she is quicker and has one more attack. If the owl falls she is back on her column, whole again.

| Attack | Damage | How to avoid it |
|---|---|---|
| Draws a line of light through the owl and dives along it, twice running, three times below half health | 20, bleeding | Dash as she stops following him. With a column behind him her beak sticks in it for 2.8 seconds |
| Seven quills in a fan, twice, then three times below half health | 8 each, bleeding | Dash between them |
| Three blades of moonlight off her wings, then four | 14 each | They slant: jump, or stay under the high end |
| Beats a storm down into the pool | 18 | Be out of the water when the glow reaches the edge |
| Pecks from a stump, up to 5 m | 12, bleeding | Keep away, or behind her |
| Five spears of water under the owl, below half health | 15 each | Leave the ring, or fly above 4 m |

She is `src/cloister/heron.js`, with her numbers in `HERON`.

## The Night Rose

The boss of the glasshouse, rooted under the dome. 110 health, but nothing touches her while one of her vines stands: they are the marks under her bar. Fire burns them back fastest. When the last is down she opens for about 9 seconds, and then she can be hurt; LB + RB while she is open holds her so for 2 seconds more. When the petals tremble, get away: they snap shut (16) and the vines grow again, seven of them instead of five below half health.

| Attack | Damage | How to avoid it |
| --- | --- | --- |
| Lash | 14, Bleeding | A vine comes down along a marked line. Step aside, or be in the air |
| Snatch | 12, Bleeding | Two vines, one after the other, reach for an owl on the wing and pull him down; three below half health. Dash as each one glows |
| Seeds | 11, Bleeding | Five of them, seven below half health, fly up round an owl on the wing, hang there glowing and burst. Leave the sparks that close in on them, or dash as they go off |
| Thorns | 13, Bleeding | Up through the floor where the rings are |
| Petals | 8 each | A fan of them, two when she is past half, with a column up and down as well if the owl is in the air. Slip between, or stand behind a rose arch |
| Pollen | 4, Poisoned | Slow clouds. Fire burns them off, along with any vine that is close |

She is `src/glasshouse/rose.js`, with her numbers in `ROSE`.

## The Bellfounder

The boss of the foundry, a giant in bronze with a bell for a helm. 100 health, and six plates of armour, shown as marks under his bar. While he wears any, only a third of a blow gets through, but every few blows break a plate off, lightning much sooner than fire. Without the last he reels for 2.6 seconds, then fights on unarmoured for 13. After that he walks to the furnace and casts himself six new plates, one at a time: 9 damage while he does it, or LB + RB, and they burst before they have set. If he finishes, they are red hot for 9 seconds and burn (5) whoever stands next to him, though lightning breaks them faster still. Below half health he is quicker, and there is more of everything. If the owl falls he is back in the middle, whole again.

His hammer rings like a bell whenever it lands on the floor, and the ring knocks an owl within 14 m out of the air, so the wave or the ladles that come with it can reach him.

| Attack | Damage | How to avoid it |
|---|---|---|
| Swings the hammer round, then may follow with the next | 17 | Keep 6 m away, or stay behind him |
| Brings it down on the ring in front of him, and a wave runs out over the floor | 24, wave 13 | Leave the ring and jump the wave. The hammer sticks for a moment |
| Throws what is in his ladle, three splashes or five | 12 each, burning | Leave the rings |
| Strikes the floor twice, and the ladles overhead tip, five or eight of them | 13 each, burning | Keep moving, out of the rings |
| Rings the hammer on the floor when the owl is in the air, twice below half health. A dome of sound crosses the hall | 8, and he falls | Be on the floor when it comes by, or dash through it |
| Charges with his shoulder | 20 | Step or dash aside. If he runs to the edge of the floor he is dazed |

He is `src/foundry/founder.js`, with his numbers in `FOUNDER`.

## The Great Bell

The boss of the Bell Tower, a giant who hides under its own bell. It hangs in the belfry until the saints and bats there are beaten, then the cable snaps. While the bell is down on the floor only 15% of a blow gets through, so strike when it stands up. If the owl falls it waits in the middle, whole again. 95 health; below half it is quicker, and tolls five times instead of three.

| Its move | Answer |
|---|---|
| Shuts itself in and tolls. Each stroke sends out a wall of sound (14) | Fly over it: a jump is not high enough |
| Swings its arms (16) | Dash, or stay further off |
| Spins like a top after the owl (18) | Fly up, or dash aside. Afterwards it is dizzy and takes half as much damage again |
| Leaps up and comes down over the owl, in the air too (24) | Leave the glowing ring, then fly over the wave |
| Rings an owl out of the air (9) | Dash as the rings arrive |
| Calls bronze bats, at two thirds and at one third of its health | They fall with it |

It is `src/greatbell.js`, with its numbers in `GREATBELL`.

## The Eclipse

The boss of the observatory: a brass sun and a silver moon, 52 health each, with a bar each. They come down once the dome's beasts are beaten, and the fight is over when both have fallen.

The sun takes half as much again from lightning and about a third from fire, and does not burn. The moon is the other way round: half as much again from fire and burning, a third from lightning. Purple does its usual damage to both, and both bumpers together knock one to the floor.

- The sun throws fans of fire (9 a ball), draws a beam across the floor (14), and rolls on its rim (16). If it rolls into a wall or a stone it lies dazed.
- The moon throws crescents that come back (11), raises ice from marked rings (12), and lies flat to mow down a lane (14).
- Twice, as their health runs down, they meet in the middle and the dome goes dark. A few seconds later a burst of light (28) hits everyone it can see. Get behind one of the four stones, where the floor gleams blue, or break it up with both bumpers, which leaves both of them dazed.
- One left alone is quicker and does more at a time.

It is `src/observatory/eclipse.js`, with its numbers in `ECLIPSE`.

## The Mirror Owl

The last boss of the game, with 185 health. He is the owl's own reflection, in black glass, with a white flame in one hand and red lightning in the other. Underneath he is the same `Hero` as the player, with the same moves, waits and stamina.

- He has every attack the owl has: quick shots (8), charged and purple ones, the sweep of fire, called lightning, the launch and the smash, and below three quarters of his health the double blast. Nothing he does costs more than 30. A ring on the floor shows where the big ones will land.
- He plays by the owl's rules too. He dashes through shots until his stamina is spent, and a strong hit makes him lose whatever he is charging.
- He walks into one mirror and out of another, often behind the owl. The glass ripples first.
- Twice, at two thirds and one third of his health, he breaks into four. Only one is real. The other three cast no shadow, have no reflection, and flicker, and their shots do nothing. Hit a false one and it bursts and sends a shot back. Hit the real one and he drops to his knees for 3.6 seconds, and takes half as much again meanwhile.

The more he is hurt, the more he cracks. When he falls the great mirror breaks with him. He is `src/mirrors/owl.js`, with his numbers in `MIRROR`.

## Sound

`src/sounds.js` holds a short recipe for most sounds, rendered in the browser at start-up; the second number in each is its loudness. The lions, the owl's cries, and the pages, book and bell of the menu are recordings in `assets/voices`, cut by `tools/voices/build.py`; sources and licences are in `assets/voices/CREDITS.md`. `src/audio.js` watches the owl, the gargoyle and the effects each frame and decides what to play, so the game code itself never mentions sound.

When the browser first lets sound through, an organ chord (`opening`) builds up and the music begins out of its echo. There are four slow organ pieces: a vigil in D minor, *Pange lingua*, which starts from the old chant, a lament over a falling bass, and a dark waltz. The table at the top of `src/audio.js` says which level plays which, and a new piece comes in as the last one dies away. Each has three layers that play in step: `calm` (soft flutes and a bell), `drive` (running pipes and timpani) and `full` (the full organ with reeds). `audio.js` brings them in for exploring, a fight and the boss. No recordings of an organ are used: `tools/music/organ.py` computes every pipe, the bell and the long echo of the cathedral, and only the kettledrum is recorded. `tools/music/scores` has the notes and `tools/music/build.py` plays them and writes `assets/music`; its first lines say what it needs. None of the music needs a credit, see `assets/music/CREDITS.md`.

Browsers stay silent until the first click, tap or key press, and some do not count controller buttons, so a note appears when that is needed.

## Run locally

Any static server works: `python3 -m http.server` and open http://localhost:8000. There is no build step.
`?quality=low` or `?quality=high` picks the lighter or fuller version. The normal one lies in between: full textures, but softer edges, fewer sparks and somewhat fewer pixels than `high`.

Whatever appears during play has to go through `ready` in `src/warm.js` while the game loads. It builds the shaders and draws the thing once out of sight, hidden parts included (smoke, rings, shadows). Otherwise the browser does that work the first time it is seen, and the game stops for a moment.

## The hero model

`assets/owl.glb` (2K) and `assets/owl-lite.glb` (1K) are standard glTF: skinned mesh, PBR textures, metres, Y up, facing +Z.

- They use WebP textures and meshopt compression, so a DCC tool may need those glTF extensions. The build below also writes an uncompressed `raw.glb`.
- Body, wing, aiming-arm and blink clips each key only their own bones, so they can be layered.
- `cast_socket_L`, `cast_socket_R` and `gem_socket` are attachment points for effects.

The model is generated by code in `tools/owl`:

| File | Makes |
|---|---|
| `parts.py` | Coat, vest, armour, collar, hands, talons, beak, eyes |
| `plumage.py` | Head, ruff and wing feathers |
| `feather_tex.py`, `eye_tex.py` | Feather atlas and eye textures |
| `scene.py` | Blender meshes and procedural materials |
| `rig.py`, `anim.py` | Skeleton, poses and clips |
| `build.py` | Bakes textures and exports |

```sh
pip install bpy==5.3.1 numpy scipy scikit-image pillow      # Python 3.13
mkdir -p work && cd tools/owl
python build.py ../../work ../../work/raw.glb                # add --reuse to redo only the rig and clips
./optimize.sh ../../work/raw.glb ../../assets
```

## The gargoyle model

`assets/gargoyle.glb` (2K, about 50,000 triangles) and `assets/gargoyle-lite.glb` (1K) are made by `tools/gargoyle`, which borrows helpers from `tools/owl`: `bones.py` (skeleton), `body.py` (sculpt, horns, claws, wings), `clips.py` (poses and moves), `model.py` (materials), `build.py` (bake and export).

```sh
cd tools/gargoyle
python build.py ../../work ../../work/gargoyle-raw.glb       # add --reuse to redo only the rig and clips
./optimize.sh ../../work/gargoyle-raw.glb ../../assets
python build.py ../../work ../../work/imp-raw.glb --reuse --small      # the small one: same body, a fifth of the triangles
./optimize-small.sh ../../work/imp-raw.glb ../../assets/imp.glb 1024 .22
```

`vendor/three` is three.js r188 (MIT).

## The guardian lion model

`assets/lion.glb` (1K, about 12,000 triangles) is made by `tools/lion`, which borrows helpers from the other two: `skeleton.py`, `lion.py` (sculpt, curls, teeth), `moves.py` (poses and moves), `make.py` (materials) and `build.py` (bake and export).

```sh
cd tools/lion
python build.py ../../work/lion ../../work/lion/raw.glb       # the work folder must exist
../gargoyle/optimize-small.sh ../../work/lion/raw.glb ../../assets/lion.glb 1024
# the giant: a finer mesh, sharper maps and four moves of his own
python build.py ../../work/great ../../work/great/raw.glb --great
../gargoyle/optimize-small.sh ../../work/great/raw.glb ../../assets/lion-great.glb 2048
../gargoyle/optimize-small.sh ../../work/great/raw.glb ../../assets/lion-great-lite.glb 1024
```
