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
  const click = async (el, ms = 650) => {
    const c = typeof el === 'string' ? center($(el)) : center(el)
    await moveTo(c, ms)
    await press(60)
    ;(typeof el === 'string' ? $(el) : el).click()
    await sleep(120)
  }
  const byText = (sel, text) => $$(sel).find((e) => e.textContent.trim() === text || e.getAttribute('aria-label') === text)
  const scrollInspector = async (secId, ms = 700) => {
    const box = $('.bm-inspector')
    const sec = doc().getElementById('sec-' + secId)
    const target = sec.offsetTop - 8
    const s = { y: box.scrollTop }
    await tween(s, { y: target }, ms).then(() => (box.scrollTop = target))
    return s
  }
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

  window.__film = async () => {
    const s = bm()
    s.view({ zoom: 4, pinned: null, theme: 'light', ground: 'light', backdrop: 'type', panel: 'design', editing: 'press' })
    win().navigator.clipboard.writeText = () => Promise.resolve()
    await sleep(300)
    const b0 = center(stageBtn())
    cam = { x: b0.x, y: b0.y + 10, s: 1.5 }
    mouse = { x: b0.x + 700, y: b0.y + 420, down: 0 }

    // 1. the glass button: hover, light follows, press
    await sleep(500)
    await moveTo({ x: b0.x + 260, y: b0.y + 40 }, 1200)
    s.view({ pinned: 'hover' })
    await moveTo({ x: b0.x - 120, y: b0.y - 20 }, 1300)
    await moveTo({ x: b0.x + 40, y: b0.y + 10 }, 700)
    s.view({ pinned: 'press' })
    await press(220)
    s.view({ pinned: 'hover' })
    await sleep(500)
    s.view({ pinned: 'press' })
    await press(120)
    s.view({ pinned: 'hover' })
    await sleep(600)

    // 2. pull back to the workspace
    s.view({ pinned: null })
    await moveTo({ x: b0.x + 300, y: b0.y + 260 }, 600)
    s.view({ zoom: 2.5 })
    await shot(800, 500, 1.2, 1700)
    await sleep(400)

    // 3. a shape change
    await shot(1180, 260, 1.45, 1100)
    await click(byText('.bm-seg-item', 'Squircle'))
    await sleep(500)
    await click(byText('.bm-seg-item', 'XL'))
    await sleep(500)
    await click(byText('.bm-seg-item', 'Custom corners'))
    await sleep(300)
    const tl = $$('.bm-corners .bm-scrub-label')[0]
    const tlc = center(tl)
    await moveTo(tlc, 500)
    await tween(mouse, { down: 1 }, 70)
    const r0 = s.selected().shape.radii.tl
    for (let i = 1; i <= 24; i++) {
      s.edit((d) => { d.shape.radii.tl = Math.max(0, Math.round(r0 - i)); d.shape.radii.br = Math.max(0, Math.round(r0 - i)) }, 'film:tl')
      mouse.x = tlc.x + i * 4
      await sleep(33)
    }
    await tween(mouse, { down: 0 }, 90)
    await sleep(400)

    // 4. a shader
    await scrollTo($('.bm-inspector'), doc().getElementById('sec-fill').offsetTop - 8, 700)
    await shot(1250, 330, 1.45, 900)
    await click(byText('.bm-seg-item', 'Shader'))
    await sleep(500)
    const sel = $('#sec-fill .bm-select-btn')
    await click(sel)
    await sleep(350)
    await click(byText('.bm-menu-item', 'Liquid metal'))
    await sleep(300)
    const b1 = center(stageBtn())
    await shot(b1.x + 40, b1.y, 1.35, 1300)
    await moveTo({ x: b1.x - 80, y: b1.y + 10 }, 700)
    s.view({ pinned: 'hover' })
    await moveTo({ x: b1.x + 120, y: b1.y - 10 }, 1400)
    await moveTo({ x: b1.x - 40, y: b1.y + 20 }, 900)
    s.view({ pinned: null })

    // 5. tune the press
    await click(byText('.bm-state', 'press') || $$('.bm-state')[3], 800)
    await sleep(300)
    await shot(1150, 520, 1.35, 1100)
    await scrollTo($('.bm-inspector'), doc().getElementById('sec-states').offsetTop + 150, 600)
    const damp = $$('.bm-motion .bm-scrub-label')[1]
    const dc = center(damp)
    await moveTo(dc, 600)
    await tween(mouse, { down: 1 }, 70)
    const d0 = s.selected().states.press.motion.damping
    for (let i = 1; i <= 22; i++) {
      s.edit((d) => { d.states.press.motion.damping = Math.round(d0 - i) }, 'film:damp')
      mouse.x = dc.x - i * 4
      await sleep(33)
    }
    await tween(mouse, { down: 0 }, 90)
    await sleep(300)
    const replay = $('.bm-timeline .bm-ibtn')
    await click(replay, 600)
    await sleep(900)
    await click(replay, 300)
    await sleep(900)

    // 6. export: code, then a prompt
    await click(byText('.bm-btn-ink', 'export'), 900)
    await shot(1300, 420, 1.5, 1000)
    await sleep(900)
    await scrollTo($('.bm-code'), 420, 1200)
    await sleep(300)
    await click(byText('.bm-tab', 'Prompt'), 700)
    await sleep(900)
    await shot(1150, 640, 1.25, 900)
    await click($('.bm-export-actions .bm-btn-ink'), 700)
    await sleep(1400)

    // 7. back to where we started: undo walks it home
    s.view({ panel: 'design' })
    await shot(b0.x, b0.y + 10, 1.25, 900)
    for (let i = 0; i < 12; i++) {
      s.undo()
      await sleep(90)
    }
    s.view({ zoom: 4, pinned: null })
    await moveTo({ x: b0.x + 60, y: b0.y + 4 }, 800)
    s.view({ pinned: 'hover' })
    await shot(b0.x, b0.y + 10, 1.5, 900)
    s.view({ pinned: 'press' })
    await press(160)
    s.view({ pinned: 'hover' })
    await tween(end.style, {}, 1)
    const e = { o: 0 }
    const fade = () => { end.style.opacity = e.o; if (e.o < 1) requestAnimationFrame(fade) }
    requestAnimationFrame(fade)
    await tween(e, { o: 1 }, 700)
    await sleep(1600)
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
