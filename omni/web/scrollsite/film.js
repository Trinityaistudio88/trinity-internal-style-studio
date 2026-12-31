// Plays the film from the scroll position. Pictures load coarse first, so the film moves long before all of it has arrived.
(() => {
  const root = document.documentElement, track = document.querySelector('[data-film-track]')
  if (!track || root.classList.contains('still')) return
  // Sections rise into place as they arrive. Added here, so a page without this file shows everything.
  root.classList.add('anim')
  const rise = new IntersectionObserver((list) => list.forEach((e) => { if (e.isIntersecting) { e.target.classList.add('in'); rise.unobserve(e.target) } }), { rootMargin: '0px 0px -8% 0px' })
  document.querySelectorAll('.rv').forEach((x) => rise.observe(x))
  const bar = () => root.style.setProperty('--p', Math.min(1, scrollY / Math.max(1, root.scrollHeight - innerHeight)).toFixed(4))
  addEventListener('scroll', bar, { passive: true })
  const canvas = track.querySelector('canvas'), g = canvas.getContext('2d'), stages = [...track.querySelectorAll('.stage')], ticks = [...track.querySelectorAll('.rail i')]
  const n = +track.dataset.frames, shots = stages.length - 1, per = n / shots, clamp = (x, a, b) => Math.min(b, Math.max(a, x))
  let set = '', pics = [], now = 0, raf = 0, seen = true
  const near = (i) => { for (let d = 0; d < n; d++) { if (pics[i - d]?.ok) return pics[i - d]; if (pics[i + d]?.ok) return pics[i + d] } }
  const paint = (im, a) => { const w = canvas.width, h = canvas.height, k = Math.max(w / im.naturalWidth, h / im.naturalHeight) * (1 + 0.06 * (now / shots)), x = im.naturalWidth * k, y = im.naturalHeight * k; g.globalAlpha = a; g.drawImage(im, (w - x) / 2, (h - y) / 2, x, y) }
  // The film rests a moment on each stage, where the words are read.
  const target = () => { const r = track.getBoundingClientRect(), p = clamp(-r.top / (r.height - innerHeight), 0, 1) * shots, s = Math.min(Math.floor(p), shots - 1), t = clamp((p - s - 0.14) / 0.72, 0, 1); return s + t * t * (3 - 2 * t) }
  function draw() {
    const s = Math.min(Math.floor(now), shots - 1), at = s * per + (now - s) * (per - 1), i = Math.floor(at), f = at - i, a = near(i)
    if (a) { paint(a, 1); if (f > 0.03 && pics[i + 1]?.ok) paint(pics[i + 1], f) }
    stages.forEach((x, k) => { const v = clamp(1 - (Math.abs(now - k) - 0.1) / 0.22, 0, 1); x.style.setProperty('--v', v.toFixed(3)) })
    ticks.forEach((x, k) => x.classList.toggle('on', Math.round(now) === k)); root.dataset.frame = i
  }
  function step() { raf = 0; root.classList.toggle('past', track.getBoundingClientRect().bottom < 90); const t = target(), d = t - now; now = Math.abs(d) < 0.0008 ? t : now + d * 0.16; draw(); root.dataset.rest = now === t ? 'yes' : 'no'; if (now !== t && seen) raf = requestAnimationFrame(step) }
  const wake = () => { if (!raf && seen) raf = requestAnimationFrame(step) }
  function load(name) {
    set = name; const mine = pics = Array(n), order = []
    for (const gap of [24, 8, 4, 2, 1]) for (let i = 0; i < n; i += gap) if (!order.includes(i)) order.push(i)
    order.splice(1, 0, n - 1); const list = [...new Set(order)]; let left = list.length, next = 0
    const one = () => { const i = list[next++]; if (i === undefined || mine !== pics) return; const im = new Image(); im.decoding = 'async'
      const done = (ok) => { im.ok = ok; if (mine === pics) { left--; if (ok) wake(); if (ok && !root.dataset.film) root.dataset.film = 'playing'; if (!left) root.dataset.film = 'ready' } one() }
      im.onload = () => done(true); im.onerror = () => done(false); im.src = `film/${name}/${String(i).padStart(3, '0')}.webp?${track.dataset.build}`; mine[i] = im }
    for (let k = 0; k < 6; k++) one()
  }
  function size() {
    const r = Math.min(devicePixelRatio || 1, 2), b = canvas.getBoundingClientRect(), w = Math.round(b.width * r), h = Math.round(b.height * r), name = b.width / b.height < 0.9 ? 'p' : 'w'
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h }
    if (name !== set) load(name); draw(); wake()
  }
  new IntersectionObserver((e) => { seen = e[0].isIntersecting; wake() }).observe(track)
  addEventListener('scroll', () => { if (!seen) root.classList.toggle('past', track.getBoundingClientRect().bottom < 90); wake() }, { passive: true }); addEventListener('resize', size); now = target(); size()
})()
