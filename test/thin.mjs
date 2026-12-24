// Thin strokes are drawn whole in every browser: each featured character at rest, against the same character with every cell
// of its meshes kept (a pixel that is there with all of them has to be there without).
//   npm run build && node test/thin.mjs [firefox | webkit]
import { createServer } from 'node:http'
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs'
import { extname, join, normalize } from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium, firefox, webkit } from 'playwright-core'

const root = fileURLToPath(new URL('..', import.meta.url)), engine = process.argv[2] ?? 'chromium', TYPES = { '.js': 'text/javascript', '.json': 'application/json', '.webp': 'image/webp' }
const ids = readdirSync(join(root, 'characters')).filter((d) => statSync(join(root, 'characters', d)).isDirectory())
const server = createServer((req, res) => {
  const p = normalize(decodeURIComponent(new URL(req.url, 'http://x').pathname)), f = join(root, p)
  if (p === '/') { res.writeHead(200, { 'content-type': 'text/html' }).end('<!doctype html><body>'); return }
  if (!f.startsWith(root) || !existsSync(f) || statSync(f).isDirectory()) { res.writeHead(404).end(); return }
  res.writeHead(200, { 'content-type': TYPES[extname(f)] ?? 'application/octet-stream' }).end(readFileSync(f))
})
await new Promise((r) => server.listen(0, '127.0.0.1', r))
const browser = await ({ chromium, firefox, webkit }[engine]).launch(engine === 'chromium' ? { args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] } : engine === 'firefox' ? { firefoxUserPrefs: { 'webgl.force-enabled': true } } : {})
let failed = 0
try {
  const page = await browser.newPage()
  await page.goto(`http://127.0.0.1:${server.address().port}/`)
  const lost = await page.evaluate(async (ids) => {
    const { Puppet } = await import('/dist/runtime.js'), out = {}, canvas = document.createElement('canvas'), p = new Puppet(canvas)
    canvas.width = 1024; canvas.height = 1536
    const gl = p.gl, shot = () => { p.render(); const [w, h] = [canvas.width, canvas.height], d = new Uint8Array(4 * w * h); gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, d); return d }
    p.background = [0, 0, 0, 0]; p.physicsScale = 0; p.size = [1024, 1536]
    for (const id of ids) {
      await p.load(`/characters/${id}/`, { pack: false }); for (let i = 0; i < 60; i++) p.update(1 / 60)
      const now = shot()
      // the same with a picture that fills every cell for the reading alone
      const real = CanvasRenderingContext2D.prototype.getImageData
      CanvasRenderingContext2D.prototype.getImageData = function (...a) { const r = real.apply(this, a); if (this.canvas.width < 1024 && !this.canvas.isConnected) for (let i = 3; i < r.data.length; i += 4) r.data[i] ||= 1; return r }
      try { await p.load(`/characters/${id}/`, { pack: false }) } finally { CanvasRenderingContext2D.prototype.getImageData = real }
      for (let i = 0; i < 60; i++) p.update(1 / 60)
      const all = shot(); let n = 0
      for (let i = 3; i < now.length; i += 4) if (all[i] > 60 && now[i] < 8) n++
      out[id] = n
    }
    return out
  }, ids)
  const bad = Object.entries(lost).filter(([, n]) => n > 2)
  if (bad.length) failed = 1
  console.log(`${bad.length ? 'FAIL' : 'ok  '} thin strokes, ${engine}: ${bad.length ? bad.map(([id, n]) => `${id} lacks ${n} px`).join(', ') : `${ids.length} characters drawn whole`}`)
} finally { await browser.close(); server.close() }
process.exit(failed)
