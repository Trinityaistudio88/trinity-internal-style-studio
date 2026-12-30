import * as THREE from 'three'
const $ = (q) => document.querySelector(q), calm = matchMedia('(prefers-reduced-motion: reduce)').matches
const FIN = { clear: ['#ffffff', '#b9a7ff', '#ECEAF2'], smoke: ['#6f6a80', '#ff9e7d', '#D9D6DF'], rose: ['#ffc4cf', '#fff0b8', '#F3E4E6'] }
let ok = true, r
try { r = new THREE.WebGLRenderer({ canvas: $('#c'), antialias: true, alpha: false }) } catch (e) { console.warn('3D unavailable:', e.message); ok = false; document.body.classList.add('flat') }
if (ok) {
  r.toneMapping = THREE.NoToneMapping
  const s = new THREE.Scene(), cam = new THREE.PerspectiveCamera(26, 1, .1, 60); cam.position.z = 13
  const env = new THREE.Scene(); env.background = new THREE.Color('#c3c0cd')
  const card = (w, h, x, y, z, c, i) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(i), side: 2 })); m.position.set(x, y, z); m.lookAt(0, 0, 0); env.add(m) }
  card(3, 14, -7, 0, 4, '#ffffff', 1.7); card(1, 14, 7, 0, 3, '#ffe9dd', 2.4); card(8, 2, 0, 8, 2, '#dcd4ff', 1.7); card(1.4, 14, -2.4, 0, 9, '#17141f', 1); card(2, 14, 4, 0, 9, '#17141f', 1); card(12, 6, 0, -9, 0, '#2a2438', 1)
  s.environment = new THREE.PMREMGenerator(r).fromScene(env, .015).texture
  const G = new THREE.Group(); s.add(G)
  const capsule = (rad, len, top, bot) => { const p = [new THREE.Vector2(.0005, -len / 2 - rad * bot)], n = 40; for (let i = 0; i <= n; i++) { const a = -Math.PI / 2 + i / n * Math.PI / 2; p.push(new THREE.Vector2(Math.max(.0005, Math.cos(a) * rad), Math.sin(a) * rad * bot - len / 2)) } for (let i = 0; i <= n; i++) { const a = i / n * Math.PI / 2; p.push(new THREE.Vector2(Math.max(.0005, Math.cos(a) * rad), Math.sin(a) * rad * top + len / 2)) } return new THREE.LatheGeometry(p, 128) }
  const metal = new THREE.MeshPhysicalMaterial({ color: '#f1eef5', metalness: 1, roughness: .12, side: THREE.DoubleSide, iridescence: .18, iridescenceIOR: 1.3 })
  const glass = new THREE.MeshPhysicalMaterial({ color: FIN.clear[0], transmission: 1, thickness: .3, ior: 1.4, roughness: .01, side: THREE.DoubleSide, iridescence: .45, iridescenceIOR: 1.35, iridescenceThicknessRange: [180, 520], attenuationColor: new THREE.Color(FIN.clear[0]), attenuationDistance: 2.2 })
  const core = new THREE.MeshPhysicalMaterial({ color: FIN.clear[1], roughness: .28, clearcoat: 1, emissive: FIN.clear[1], emissiveIntensity: .32 })
  // An open cup with a thick rim, so the core can really go in and out.
  const cup = () => { const p = [], n = 40, y0 = -.85, rim = 1.0; for (let i = 0; i <= n; i++) { const a = -Math.PI / 2 + i / n * Math.PI / 2; p.push(new THREE.Vector2(Math.max(.0005, Math.cos(a)), Math.sin(a) + y0)) } p.push(new THREE.Vector2(1, rim - .06), new THREE.Vector2(.975, rim - .015), new THREE.Vector2(.93, rim), new THREE.Vector2(.885, rim - .015), new THREE.Vector2(.86, rim - .06)); for (let i = n; i >= 0; i--) { const a = -Math.PI / 2 + i / n * Math.PI / 2; p.push(new THREE.Vector2(Math.max(.0005, Math.cos(a) * .86), Math.sin(a) * .86 + y0)) } return new THREE.LatheGeometry(p, 160) }
  const shell = new THREE.Mesh(cup(), glass), heart = new THREE.Mesh(capsule(.56, 1.2, 1, 1), core), cap = new THREE.Group()
  cap.add(new THREE.Mesh(new THREE.CylinderGeometry(1.03, 1.03, .3, 128, 1, true), metal)); const dome = new THREE.Mesh(new THREE.SphereGeometry(1.03, 96, 48, 0, 7, 0, Math.PI / 2), metal); dome.position.y = .15; dome.scale.y = .92; cap.add(dome); const lip = new THREE.Mesh(new THREE.TorusGeometry(1.0, .032, 20, 160), metal); lip.rotation.x = Math.PI / 2; lip.position.y = -.15; cap.add(lip); const inner = new THREE.Mesh(new THREE.SphereGeometry(.97, 64, 32, 0, 7, 0, Math.PI / 2), new THREE.MeshStandardMaterial({ color: '#4b4655', metalness: .6, roughness: .5, side: THREE.BackSide })); inner.position.y = .1; inner.scale.y = .9; cap.add(inner); cap.position.y = 1.02; G.add(shell, heart, cap)
  const bgc = new THREE.Color(FIN.clear[2]); s.background = bgc
  const size = () => { const w = innerWidth, h = innerHeight; r.setPixelRatio(Math.min(Math.max(devicePixelRatio, 1.5), 2)); r.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix() }; size(); addEventListener('resize', size)
  let sc = 0, px = 0, py = 0, to = FIN.clear, live = true
  addEventListener('pointermove', (e) => { px = e.clientX / innerWidth - .5; py = e.clientY / innerHeight - .5 }, { passive: true })
  document.addEventListener('visibilitychange', () => { live = !document.hidden; if (live && !calm) requestAnimationFrame(loop) })
  const lerp = (a, b, k) => a + (b - a) * k, ease = (x) => { x = Math.min(1, Math.max(0, x)); return x * x * (3 - 2 * x) }
  const top = (q) => $(q).getBoundingClientRect(), into = (q) => { const b = top(q); return (innerHeight * .75 - b.top) / (innerHeight * .75) }
  const c1 = new THREE.Color(), c2 = new THREE.Color(), c3 = new THREE.Color()
  function frame(t, snap) {
    sc = snap ? scrollY : lerp(sc, scrollY, .12); const wide = innerWidth > 860, parts = ease(into('#parts')) * (1 - ease(into('#finish'))), fin = ease(into('#finish')), end = ease(into('#end'))
    const mid = !wide && innerWidth > 600, base = wide ? 1 : mid ? .6 : .48
    G.position.x = wide ? lerp(lerp(1.75, 2, parts), -1.9, fin) + end * 1.9 : mid ? .7 * (1 - Math.max(parts, fin, end)) : 0; G.position.y = wide ? lerp(0, -.62, parts) + end * 1.25 : lerp(mid ? -.62 : -.34, 1.2, Math.max(parts, fin)) - parts * (mid ? .16 : -.04)
    G.scale.setScalar(base * lerp(1.18, wide ? .72 : mid ? .62 : .74, parts) * (1 - fin * .06 - end * (wide ? .42 : .12))); G.rotation.set(.18 + py * .25 + parts * -.1, (t * .22 + sc * .0022) * (1 - parts) + px * .5, lerp(-.34, -.08, parts) + fin * .42 - end * .42)
    cap.position.y = 1.02 + parts * 2.15; heart.position.y = -.12 + parts * 1.42 + Math.sin(t * .9) * .03; shell.position.y = parts * -.3; heart.position.x = 0; heart.rotation.z = 0
    glass.color.lerp(c1.set(to[0]), .07); glass.attenuationColor.copy(glass.color); core.color.lerp(c2.set(to[1]), .07); core.emissive.copy(core.color)
    bgc.lerp(c3.set(to[2]), .07)
    r.render(s, cam)
  }
  let k = 0; const loop = (ms) => { if (!live) return; frame(ms / 1000); if (!k++) document.body.classList.add('ready'); if (!calm) requestAnimationFrame(loop) }
  requestAnimationFrame(loop)
  if (calm) { const still = () => { for (let i = 0; i < 60; i++) { glass.color.lerp(c1.set(to[0]), .1); bgc.lerp(c3.set(to[2]), .1); core.color.lerp(c2.set(to[1]), .1) } frame(1, true) }; addEventListener('scroll', still, { passive: true }); addEventListener('resize', still); addEventListener('finish', still) }
  window.setFinish = (n) => { to = FIN[n]; dispatchEvent(new Event('finish')) }
}
document.querySelectorAll('input[name=f]').forEach((i) => i.addEventListener('change', () => { document.documentElement.style.setProperty('--bg', FIN[i.value][2]); window.setFinish?.(i.value); $('#fd').textContent = i.dataset.d }))
