// Has choir.py sing, plays score.js around it in headless Chromium, and encodes each layer: node tools/music/build.js  (needs playwright, ffmpeg and what choir.py needs)
const { chromium } = require('playwright'), fs = require('fs'), path = require('path'), { execFileSync } = require('child_process'), os = require('os');
const PAD = 0.25;      // seconds of the loop repeated at both ends, so the game can loop inside the file and never meets the codec's silence

(async () => {
  const out = path.join(__dirname, '../../assets/music'), browser = await chromium.launch(), tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'music-'));
  execFileSync('python3', [path.join(__dirname, 'choir.py'), tmp], { stdio: 'inherit', env: { ...process.env, OMP_NUM_THREADS: '1' } });
  const serve = (r) => { const f = path.basename(new URL(r.request().url()).pathname), type = { '.js': 'text/javascript', '.json': 'application/json', '.wav': 'audio/wav' }[path.extname(f)]; return r.fulfill(type ? { contentType: type, body: fs.readFileSync(path.join(type === 'audio/wav' ? tmp : __dirname, f)) } : { contentType: 'text/html', body: '<p>' }); };
  await Promise.all(['calm', 'drive', 'full'].map(async (name) => {
    const page = await browser.newPage(); page.on('pageerror', (e) => { throw e; });
    await page.route('http://score.test/**', serve);
    await page.goto('http://score.test/');
    const [rate, pcm] = await page.evaluate(async ([name, pad]) => {
      const b = await (await import('/score.js')).LAYERS[name](), n = b.length, m = Math.round(pad * b.sampleRate), a = new Int16Array((n + 2 * m) * 2), ch = [b.getChannelData(0), b.getChannelData(1)];
      for (let i = 0; i < n + 2 * m; i++) for (let c = 0; c < 2; c++) a[i * 2 + c] = ch[c][(i - m + n) % n] * 26000;
      const u = new Uint8Array(a.buffer); let s = ''; for (let i = 0; i < u.length; i += 8192) s += String.fromCharCode(...u.subarray(i, i + 8192)); return [b.sampleRate, btoa(s)];
    }, [name, PAD]);
    const raw = path.join(tmp, name); fs.writeFileSync(raw, Buffer.from(pcm, 'base64'));
    execFileSync('ffmpeg', ['-v', 'error', '-y', '-f', 's16le', '-ar', String(rate), '-ac', '2', '-i', raw, '-c:a', 'libmp3lame', '-b:a', '96k', path.join(out, `${name}.mp3`)]); console.log(name, fs.statSync(path.join(out, `${name}.mp3`)).size);
  }));
  await browser.close(); fs.rmSync(tmp, { recursive: true });
})();
