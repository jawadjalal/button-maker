// button-shader.js: MIT, from github.com/jawadjalal/button-maker.
// One shared WebGL context draws every shader button on the page into its own 2D canvas.
// The hover value is the button's --bm-shader custom property, so the shader follows
// the same spring as the rest of the button. Off-screen buttons are skipped; under
// prefers-reduced-motion time stops and only hover changes redraw.

const VERT = 'attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}'
const targets = new Set()
const programs = new Map()
let gl = null
let glCanvas = null
let raf = 0
let reduced = false
let failed = false

function hexToVec3(hex) {
  let h = String(hex).replace('#', '')
  if (h.length === 3) h = h.split('').map((c) => c + c).join('')
  const n = parseInt(h, 16) || 0
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255]
}

function setup() {
  if (gl || failed) return gl
  glCanvas = document.createElement('canvas')
  gl = glCanvas.getContext('webgl', { alpha: false, antialias: false, premultipliedAlpha: false, preserveDrawingBuffer: false })
  if (!gl) {
    failed = true
    return null
  }
  const buf = gl.createBuffer()
  gl.bindBuffer(gl.ARRAY_BUFFER, buf)
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW)
  const mq = window.matchMedia('(prefers-reduced-motion: reduce)')
  reduced = mq.matches
  mq.addEventListener('change', (e) => {
    reduced = e.matches
    wake()
  })
  glCanvas.addEventListener('webglcontextlost', (e) => {
    e.preventDefault()
    programs.clear()
  })
  glCanvas.addEventListener('webglcontextrestored', () => wake())
  return gl
}

function program(frag) {
  let p = programs.get(frag)
  if (p) return p
  const sh = (type, src) => {
    const s = gl.createShader(type)
    gl.shaderSource(s, src)
    gl.compileShader(s)
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s) || 'shader')
    return s
  }
  const prog = gl.createProgram()
  gl.attachShader(prog, sh(gl.VERTEX_SHADER, VERT))
  gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, frag))
  gl.bindAttribLocation(prog, 0, 'p')
  gl.linkProgram(prog)
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog) || 'link')
  p = { prog, loc: new Map() }
  programs.set(frag, p)
  return p
}

function loc(p, name) {
  if (!p.loc.has(name)) p.loc.set(name, gl.getUniformLocation(p.prog, name))
  return p.loc.get(name)
}

function wake() {
  if (!raf && targets.size) raf = requestAnimationFrame(frame)
}

const start = performance.now()

function frame(now) {
  raf = 0
  if (!gl) return
  const t = reduced ? 2.4 : (now - start) / 1000
  let w = 1
  let h = 1
  const live = []
  for (const tg of targets) {
    if (!tg.visible || !tg.canvas.isConnected) continue
    const hover = parseFloat(getComputedStyle(tg.host).getPropertyValue('--bm-shader')) || 0
    const key = hover.toFixed(3) + tg.px + tg.py + tg.canvas.width + 'x' + tg.canvas.height + tg.version
    if (reduced && key === tg.last) continue
    tg.last = key
    tg.hover = hover
    live.push(tg)
    w = Math.max(w, tg.canvas.width)
    h = Math.max(h, tg.canvas.height)
  }
  if (live.length) {
    if (glCanvas.width < w || glCanvas.height < h) {
      glCanvas.width = Math.max(glCanvas.width, w)
      glCanvas.height = Math.max(glCanvas.height, h)
    }
    const H = glCanvas.height
    for (const tg of live) {
      try {
        const p = program(tg.frag)
        gl.useProgram(p.prog)
        gl.enableVertexAttribArray(0)
        gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0)
        const cw = tg.canvas.width
        const ch = tg.canvas.height
        gl.viewport(0, 0, cw, ch)
        gl.uniform2f(loc(p, 'u_res'), cw, ch)
        gl.uniform1f(loc(p, 'u_time'), t + tg.seed)
        gl.uniform1f(loc(p, 'u_hover'), tg.hover)
        gl.uniform2f(loc(p, 'u_pointer'), tg.px, tg.py)
        gl.uniform1f(loc(p, 'u_radius'), tg.radius * tg.dpr)
        for (const [k, v] of Object.entries(tg.uniforms)) {
          const l = loc(p, 'u_' + k)
          if (!l) continue
          if (typeof v === 'string') gl.uniform3fv(l, hexToVec3(v))
          else gl.uniform1f(l, v)
        }
        gl.drawArrays(gl.TRIANGLES, 0, 3)
        tg.ctx.clearRect(0, 0, cw, ch)
        tg.ctx.drawImage(glCanvas, 0, H - ch, cw, ch, 0, 0, cw, ch)
      } catch (err) {
        if (!tg.warned) console.warn('[button-shader]', err)
        tg.warned = true
      }
    }
  }
  // keep running while anything is visible: hover springs and time both move
  for (const tg of targets) if (tg.visible) return wake()
}

/**
 * Draw a shader into `canvas`, behind the label of the button that contains it.
 * Returns { update(uniforms), destroy() }.
 */
export function mountShader(canvas, { frag, uniforms = {}, seed = 0 }) {
  const host = canvas.closest('button') || canvas.parentElement
  const tg = {
    canvas,
    host,
    frag,
    uniforms,
    seed,
    ctx: canvas.getContext('2d'),
    visible: true,
    px: 0.5,
    py: 0.3,
    dpr: 1,
    radius: 0,
    version: 0,
    last: '',
    hover: 0,
    warned: false,
  }
  if (!setup()) {
    const first = Object.values(uniforms).find((v) => typeof v === 'string')
    if (first && tg.ctx) {
      tg.ctx.fillStyle = first
      tg.ctx.fillRect(0, 0, canvas.width, canvas.height)
    }
    return { update() {}, destroy() {} }
  }
  const size = () => {
    const r = canvas.getBoundingClientRect()
    tg.dpr = Math.min(2, window.devicePixelRatio || 1)
    // the button may be scaled (a zoomed stage); draw at the size it is shown
    const scale = canvas.offsetWidth ? r.width / canvas.offsetWidth : 1
    canvas.width = Math.max(1, Math.round(canvas.offsetWidth * scale * tg.dpr))
    canvas.height = Math.max(1, Math.round(canvas.offsetHeight * scale * tg.dpr))
    tg.radius = (parseFloat(getComputedStyle(host).borderTopLeftRadius) || 0) * scale
    tg.version++
    wake()
  }
  const move = (e) => {
    const r = host.getBoundingClientRect()
    tg.px = (e.clientX - r.left) / r.width
    tg.py = (e.clientY - r.top) / r.height
    wake()
  }
  const ro = new ResizeObserver(size)
  ro.observe(canvas)
  const io = new IntersectionObserver((es) => {
    for (const e of es) tg.visible = e.isIntersecting
    wake()
  })
  io.observe(canvas)
  host.addEventListener('pointermove', move)
  targets.add(tg)
  size()
  return {
    update(next) {
      tg.uniforms = next.uniforms || tg.uniforms
      tg.frag = next.frag || tg.frag
      tg.version++
      wake()
    },
    resize: size,
    destroy() {
      ro.disconnect()
      io.disconnect()
      host.removeEventListener('pointermove', move)
      targets.delete(tg)
    },
  }
}

/** Mount every `canvas[data-bm-shader]` under `root` whose shader source is in `sources`. */
export function mountAll(root, sources) {
  const out = []
  for (const c of root.querySelectorAll('canvas[data-bm-shader]')) {
    const s = sources[c.dataset.bmShader]
    if (s) out.push(mountShader(c, s))
  }
  return () => out.forEach((m) => m.destroy())
}
