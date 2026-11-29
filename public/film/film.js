// The film: a camera over the real app in an iframe, a cursor, and the app's own store.
// Every move runs on timers and rAF, so the recorder's virtual clock makes each frame exact.
;(() => {
  const W = 1920, H = 1080
  const world = document.getElementById('world')
  const frame = document.getElementById('app')
  const cur = document.getElementById('cursor')
  const end = document.getElementById('end')
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
  const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2)
  const lerp = (a, b, t) => a + (b - a) * t

  let cam = { x: 800, y: 500, s: 1.2 }
  let mouse = { x: 1700, y: 1150, down: 0 }
  const tweens = []
  const tween = (obj, to, ms, fn = ease) =>
    new Promise((done) => {
      const from = {}
      for (const k in to) from[k] = obj[k]
      tweens.push({ obj, from, to, ms, t0: performance.now(), fn, done })
    })

  const win = () => frame.contentWindow
  const doc = () => frame.contentDocument
  const bm = () => win().__bm
  const $ = (sel) => doc().querySelector(sel)
  const $$ = (sel) => [...doc().querySelectorAll(sel)]
  const center = (el) => {
    const r = el.getBoundingClientRect()
    return { x: r.left + r.width / 2, y: r.top + r.height / 2, r }
  }
  const stageBtn = () => $('.bm-stage-zoom button')

  // tell the button where the pointer is: the light reads --bm-px/py, the shader reads pointermove
  const feedPointer = () => {
    const b = stageBtn()
    if (!b) return
    const r = b.getBoundingClientRect()
    if (mouse.x < r.left - 30 || mouse.x > r.right + 30 || mouse.y < r.top - 30 || mouse.y > r.bottom + 30) return
    b.style.setProperty('--bm-px', ((mouse.x - r.left) / r.width) * 100 + '%')
    b.style.setProperty('--bm-py', ((mouse.y - r.top) / r.height) * 100 + '%')
    b.dispatchEvent(new (win().PointerEvent)('pointermove', { clientX: mouse.x, clientY: mouse.y, bubbles: true }))
  }

  const draw = (now) => {
    for (let i = tweens.length - 1; i >= 0; i--) {
      const tw = tweens[i]
      const t = Math.min(1, (now - tw.t0) / tw.ms)
      const k = tw.fn(t)
      for (const key in tw.to) tw.obj[key] = lerp(tw.from[key], tw.to[key], k)
      if (t >= 1) {
        tweens.splice(i, 1)
        tw.done()
      }
    }
    world.style.transform = `translate(${W / 2 - cam.x * cam.s}px, ${H / 2 - cam.y * cam.s}px) scale(${cam.s})`
    const sx = W / 2 + (mouse.x - cam.x) * cam.s
    const sy = H / 2 + (mouse.y - cam.y) * cam.s
    cur.style.transform = `translate(${sx - 3}px, ${sy - 2}px) scale(${1 - 0.14 * mouse.down})`
    try { feedPointer() } catch {}
    requestAnimationFrame(draw)
  }
  requestAnimationFrame(draw)

  const shot = (x, y, s, ms = 1400) => tween(cam, { x, y, s }, ms)
  const moveTo = (p, ms = 700) => tween(mouse, { x: p.x, y: p.y }, ms)
  const press = async (hold = 110) => {
    await tween(mouse, { down: 1 }, 70)
    await sleep(hold)
    await tween(mouse, { down: 0 }, 90)
  }
  // move on an eased path, settle, then click
  const click = async (el, ms = 500) => {
    const target = typeof el === 'string' ? $(el) : el
    await moveTo(center(target), ms)
    await sleep(100)
    await press(60)
    target.click()
    await sleep(120)
  }
  const byText = (sel, text) => $$(sel).find((e) => e.textContent.trim() === text || e.getAttribute('aria-label') === text)
  // keep scrollTop in step with a tween (the tween only animates the number)
  const scrollTo = (el, to, ms) => {
    const s = { y: el.scrollTop }
    const p = tween(s, { y: to }, ms)
    const tick = () => {
      el.scrollTop = s.y
      if (tweens.some((t) => t.obj === s)) requestAnimationFrame(tick)
      else el.scrollTop = to
    }
    requestAnimationFrame(tick)
    return p
  }

  // the smallest text in view, in screen pixels at 1080p (the film bar asks for 18 or more)
  window.__minText = () => {
    const d = doc()
    const vx0 = cam.x - W / 2 / cam.s, vx1 = cam.x + W / 2 / cam.s
    const vy0 = cam.y - H / 2 / cam.s, vy1 = cam.y + H / 2 / cam.s
    const walker = d.createTreeWalker(d.body, NodeFilter.SHOW_TEXT)
    let min = Infinity, what = '', n
    while ((n = walker.nextNode())) {
      if (!n.nodeValue.trim()) continue
      const el = n.parentElement
      if (!el || el.closest('[aria-hidden="true"]')) continue
      const r = el.getBoundingClientRect()
      if (!r.width || !r.height || r.bottom < vy0 || r.top > vy1 || r.right < vx0 || r.left > vx1) continue
      const cx = Math.min(Math.max(r.left + Math.min(r.width, 20) / 2, 0), 1599)
      const cy = Math.min(Math.max(r.top + r.height / 2, 0), 999)
      const hit = d.elementFromPoint(cx, cy)
      if (!hit || !(el.contains(hit) || hit.contains(el))) continue
      const cs = win().getComputedStyle(el)
      if (cs.visibility === 'hidden' || +cs.opacity === 0) continue
      const own = el.offsetHeight ? r.height / el.offsetHeight : 1
      const px = parseFloat(cs.fontSize) * own * cam.s
      if (px < min) { min = px; what = n.nodeValue.trim().slice(0, 24) }
    }
    return { px: Math.round(min * 10) / 10, what, s: Math.round(cam.s * 100) / 100 }
  }

  // a camera shot that holds these elements, at a scale that keeps text at 18px or more
  const MIN_S = 1.7
  const fit = (els, { s = null, ms = 1100, dx = 0, dy = 0, max = 2.2 } = {}) => {
    const rs = els.filter(Boolean).map((e) => e.getBoundingClientRect())
    const l = Math.min(...rs.map((r) => r.left)), r = Math.max(...rs.map((r) => r.right))
    const t = Math.min(...rs.map((r) => r.top)), b = Math.max(...rs.map((r) => r.bottom))
    const k = s ?? Math.max(MIN_S, Math.min(max, (W - 160) / (r - l), (H - 120) / (b - t)))
    return shot((l + r) / 2 + dx, (t + b) / 2 + dy, k, ms)
  }
  const sec = (id) => doc().getElementById('sec-' + id)
  const zoomTo = (to, ms) => {
    const z = { v: bm().get().view.zoom }
    const p = tween(z, { v: to }, ms)
    const tick = () => {
      bm().view({ zoom: Math.round(z.v * 1000) / 1000 })
      if (tweens.some((t) => t.obj === z)) requestAnimationFrame(tick)
      else bm().view({ zoom: to })
    }
    requestAnimationFrame(tick)
    return p
  }
  const drag = async (el, axis, n, apply, key) => {
    const c = center(el)
    await moveTo(c, 550)
    await sleep(120)
    await tween(mouse, { down: 1 }, 70)
    for (let i = 1; i <= n; i++) {
      bm().edit((d) => apply(d, i), key)
      mouse.x = c.x + axis * i * 4
      await sleep(33)
    }
    await tween(mouse, { down: 0 }, 90)
  }

  window.__film = async () => {
    const s = bm()
    s.view({ zoom: 4, pinned: null, theme: 'light', ground: 'light', backdrop: 'type', panel: 'design', editing: 'press' })
    win().navigator.clipboard.writeText = () => Promise.resolve()
    await sleep(300)
    const b0 = center(stageBtn())
    cam = { x: b0.x, y: b0.y + 6, s: 2.3 }
    mouse = { x: b0.x + 520, y: b0.y + 340, down: 0 }
    window.__rolling = true

    // 0. the hero: the glass button, still, for a breath
    await sleep(2400)

    // 1. hover: the light follows; then a springy press
    await moveTo({ x: b0.x + 240, y: b0.y + 40 }, 800)
    s.view({ pinned: 'hover' })
    await moveTo({ x: b0.x - 120, y: b0.y - 18 }, 900)
    await moveTo({ x: b0.x + 30, y: b0.y + 8 }, 500)
    await sleep(120)
    s.view({ pinned: 'press' })
    await press(220)
    s.view({ pinned: 'hover' })
    await sleep(450)

    // 2. pull back to the workspace: stage and inspector, cropped big
    s.view({ pinned: null })
    moveTo({ x: b0.x + 260, y: b0.y + 200 }, 900)
    zoomTo(2.5, 1400)
    await fit([$('.bm-stage'), sec('shape')], { s: 1.7, ms: 1400, dx: 60 })
    await sleep(150)

    // 3. a shape change, beside the button it changes
    await fit([sec('shape')], { s: 2, ms: 800, dx: -140 })
    await click(byText('.bm-seg-item', 'Squircle'))
    await sleep(350)
    await click(byText('.bm-seg-item', 'Custom corners'))
    await sleep(200)
    const r0 = s.selected().shape.radii.tl
    await drag($$('.bm-corners .bm-scrub-label')[0], 1, 22, (d, i) => {
      d.shape.radii.tl = Math.max(0, Math.round(r0 - i))
      d.shape.radii.br = Math.max(0, Math.round(r0 - i))
    }, 'film:tl')
    await sleep(300)

    // 4. a shader: Liquid metal, then hover it
    await scrollTo($('.bm-inspector'), sec('fill').offsetTop - 8, 600)
    await fit([sec('fill')], { s: 2, ms: 700, dx: -140 })
    await click(byText('.bm-seg-item', 'Shader'))
    await sleep(350)
    await click($('#sec-fill .bm-select-btn'))
    await sleep(300)
    await click(byText('.bm-menu-item', 'Liquid metal'))
    await sleep(200)
    const b1 = center(stageBtn())
    await shot(b1.x, b1.y, 2.6, 900)
    await moveTo({ x: b1.x - 90, y: b1.y + 10 }, 500)
    s.view({ pinned: 'hover' })
    await moveTo({ x: b1.x + 110, y: b1.y - 10 }, 1000)
    s.view({ pinned: null })

    // 5. tune the press: pick the state, loosen its spring, replay it
    const pressRow = byText('.bm-state', 'press') || $$('.bm-state')[3]
    await fit([pressRow, $('.bm-states')], { s: 2, ms: 700, dx: 120 })
    await click(pressRow, 500)
    await sleep(150)
    await scrollTo($('.bm-inspector'), sec('states').offsetTop + 150, 500)
    const damp = $$('.bm-motion .bm-scrub-label')[1]
    await fit([damp, $('.bm-timeline')], { s: 1.9, ms: 700, dx: -120 })
    const d0 = s.selected().states.press.motion.damping
    await drag(damp, -1, 20, (d, i) => { d.states.press.motion.damping = Math.round(d0 - i) }, 'film:damp')
    await sleep(200)
    await click($('.bm-timeline .bm-ibtn'), 450)
    await sleep(800)

    // 6. export: the real code, then the prompt
    await click(byText('.bm-btn-ink', 'export'), 600)
    await sleep(100)
    await fit([$('.bm-tabs'), $('.bm-code')], { s: 2, ms: 800, dy: 80 })
    await scrollTo($('.bm-code'), 380, 900)
    await click(byText('.bm-tab', 'Prompt'), 500)
    await sleep(500)
    await fit([$('.bm-export-actions')], { s: 2, ms: 700, dy: -200 })
    await click($('.bm-export-actions .bm-btn-ink'), 500)
    await sleep(600)

    // 7. home: undo walks it back to the glass button
    s.view({ panel: 'design' })
    const home = shot(b0.x, b0.y + 10, 1.9, 800)
    for (let i = 0; i < 12; i++) {
      s.undo()
      await sleep(65)
    }
    await home
    zoomTo(4, 800)
    moveTo({ x: b0.x + 60, y: b0.y + 4 }, 800)
    await shot(b0.x, b0.y + 10, 2.3, 800)
    s.view({ pinned: 'hover' })
    await sleep(200)
    s.view({ pinned: 'press' })
    await press(160)
    s.view({ pinned: 'hover' })
    const e = { o: 0 }
    const fade = () => { end.style.opacity = e.o; if (e.o < 1) requestAnimationFrame(fade) }
    requestAnimationFrame(fade)
    await tween(e, { o: 1 }, 600)
    await sleep(2100)
    window.__done = true
  }

  const ready = () => {
    try {
      if (bm() && doc().documentElement.hasAttribute('data-ready')) return (window.__ready = true)
    } catch {}
    setTimeout(ready, 50)
  }
  frame.addEventListener('load', ready)
})()
