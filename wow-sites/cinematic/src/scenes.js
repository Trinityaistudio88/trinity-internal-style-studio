// Eight 3D sets, all built from code: no downloaded models or pictures. Each returns { group, tick(t), glow }.
import * as T from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'

const rnd = (() => { let s = 7; return () => (s = (s * 16807) % 2147483647) / 2147483647 })()
const metal = (color, roughness = 0.18) => new T.MeshPhysicalMaterial({ color, metalness: 1, roughness, envMapIntensity: 1.3 })
const gloss = (color, roughness = 0.12) => new T.MeshPhysicalMaterial({ color, roughness, clearcoat: 1, clearcoatRoughness: 0.08 })
const matte = (color, roughness = 0.75) => new T.MeshStandardMaterial({ color, roughness })
const glass = (color, thickness = 0.8, roughness = 0.03) => new T.MeshPhysicalMaterial({ color, roughness, transmission: 1, thickness, ior: 1.45, attenuationColor: color, attenuationDistance: 2.5, clearcoat: 1, envMapIntensity: 1.6, transparent: true })
const light = (color, power = 3) => new T.MeshStandardMaterial({ color: 0x000000, emissive: color, emissiveIntensity: power })
const mesh = (geo, mat, x = 0, y = 0, z = 0, g) => { const m = new T.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = !mat.transmission; m.receiveShadow = true; g?.add(m); return m }
const lathe = (pts, mat, g, y = 0) => mesh(new T.LatheGeometry(pts.map(([x, h]) => new T.Vector2(x, h)), 96), mat, 0, y, 0, g)
const cyl = (r, h, mat, g, x = 0, y = 0, z = 0, r2 = r) => mesh(new T.CylinderGeometry(r, r2, h, 72), mat, x, y, z, g)
const box = (w, h, d, mat, g, x = 0, y = 0, z = 0, r = 0.02) => mesh(new RoundedBoxGeometry(w, h, d, 4, Math.min(r, w / 2.1, h / 2.1, d / 2.1)), mat, x, y, z, g)
// A stone plinth the product stands on.
const plinth = (g, color, y = -1.35, r = 1.5) => { cyl(r, 0.5, matte(color, 0.5), g, 0, y - 0.25); mesh(new T.TorusGeometry(r, 0.012, 8, 160), light(0xffd9a0, 1.6), 0, y, 0, g).rotation.x = Math.PI / 2 }
// Pieces that drift around the product.
function drift(g, n, make, radius = [1.7, 3.4], speed = 0.12) {
  const list = Array.from({ length: n }, (_, i) => {
    const m = make(i); g.add(m)
    const p = { m, a: rnd() * 6.28, r: radius[0] + rnd() * (radius[1] - radius[0]), y: -1.2 + rnd() * 3.4, s: 0.5 + rnd(), k: 0.4 + rnd() }
    m.scale.multiplyScalar(0.55 + rnd() * 0.7); return p
  })
  return (t) => { for (const p of list) { const a = p.a + t * speed * p.k; p.m.position.set(Math.cos(a) * p.r, p.y + Math.sin(t * 0.5 * p.k + p.a) * 0.18, Math.sin(a) * p.r * 0.75 - 0.4); p.m.rotation.set(t * 0.3 * p.k + p.a, t * 0.2 * p.s, p.a) } }
}
const canvasTexture = (w, h, draw) => { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8; return t }

export const SCENES = {
  perfume(main) {
    const g = new T.Group(), b = new T.Group(); g.add(b); plinth(g, 0x1a1210)
    box(1.35, 1.75, 0.72, glass(main, 1.2), b, 0, -0.45, 0, 0.16)
    box(1.08, 1.25, 0.46, glass(main, 0.4, 0.1), b, 0, -0.62, 0, 0.12)
    cyl(0.2, 0.2, metal(0xd9b36c), b, 0, 0.52); cyl(0.36, 0.52, metal(0xd9b36c, 0.12), b, 0, 0.88)
    box(0.7, 0.34, 0.012, metal(0xd9b36c, 0.3), b, 0, -0.5, 0.37)
    const petal = new T.SphereGeometry(0.16, 24, 16); petal.scale(1, 0.12, 0.62)
    const d = drift(g, 38, () => new T.Mesh(petal, gloss(main, 0.45)))
    return { group: g, tick: (t) => { b.rotation.y = Math.sin(t * 0.3) * 0.5; d(t) } }
  },
  watch(main) {
    const g = new T.Group(), w = new T.Group(); g.add(w)
    const dial = canvasTexture(1024, 1024, (c) => {
      const col = '#' + new T.Color(main).getHexString(), gr = c.createRadialGradient(512, 512, 20, 512, 512, 512); gr.addColorStop(0, col); gr.addColorStop(1, '#05070c'); c.fillStyle = gr; c.fillRect(0, 0, 1024, 1024)
      c.translate(512, 512); for (let i = 0; i < 60; i++) { c.save(); c.rotate(i * Math.PI / 30); c.fillStyle = '#e9d9ae'; i % 5 ? c.fillRect(-2, -470, 4, 26) : c.fillRect(-11, -470, 22, 100); c.restore() }
      for (const [x, y] of [[-190, 0], [190, 0], [0, 190]]) { c.strokeStyle = '#e9d9ae88'; c.lineWidth = 4; c.beginPath(); c.arc(x, y, 92, 0, 7); c.stroke() }
    })
    cyl(1.32, 0.34, metal(0xcfd3da, 0.14), w).rotation.x = Math.PI / 2
    mesh(new T.CircleGeometry(1.17, 96), new T.MeshStandardMaterial({ map: dial, roughness: 0.35, metalness: 0.4 }), 0, 0, 0.175, w)
    mesh(new T.TorusGeometry(1.25, 0.1, 24, 160), metal(0xd9b36c, 0.08), 0, 0, 0.19, w)
    const hand = (len, wd, mat, z) => { const h = new T.Group(); box(wd, len, 0.02, mat, h, 0, len / 2 - 0.12, 0, 0.005); h.position.z = z; w.add(h); return h }
    const hh = hand(0.66, 0.08, metal(0xf2e6c4), 0.21), mh = hand(0.98, 0.055, metal(0xf2e6c4), 0.23), sh = hand(1.08, 0.018, light(0xff6a2a, 2), 0.25)
    cyl(0.07, 0.1, metal(0xd9b36c), w, 0, 0, 0.25).rotation.x = Math.PI / 2
    cyl(0.17, 0.3, metal(0xd9b36c, 0.25), w, 1.46, 0, 0).rotation.z = Math.PI / 2
    for (const s of [1, -1]) for (let i = 0; i < 5; i++) box(1.15 - i * 0.07, 0.3, 0.16, metal(i % 2 ? 0x8f949e : 0xcfd3da, 0.22), w, 0, s * (1.42 + i * 0.31), -0.05 - i * i * 0.045, 0.05).rotation.x = -s * i * 0.14
    const gear = (r, teeth) => { const sh = new T.Shape(); for (let i = 0; i <= teeth * 4; i++) { const a = i / (teeth * 4) * 6.2832, rr = i % 4 < 2 ? r : r * 0.86; sh[i ? 'lineTo' : 'moveTo'](Math.cos(a) * rr, Math.sin(a) * rr) } sh.holes.push(new T.Path().absarc(0, 0, r * 0.5, 0, 6.29, true)); return new T.ExtrudeGeometry(sh, { depth: 0.08, bevelSize: 0.01, bevelThickness: 0.01 }) }
    const gears = [[1.1, 30, -2.3, 0.9, -1.6], [0.75, 20, -2.5, -0.9, -1.1], [1.5, 40, 2.6, -0.5, -2.2]].map(([r, n, x, y, z]) => mesh(gear(r, n), metal(0xa98a52, 0.3), x, y, z, g))
    w.position.y = 0.1
    return { group: g, tick: (t) => { const d = new Date(), s = d.getSeconds() + d.getMilliseconds() / 1000, m = d.getMinutes() + s / 60; sh.rotation.z = -s * Math.PI / 30; mh.rotation.z = -m * Math.PI / 30; hh.rotation.z = -(d.getHours() % 12 + m / 60) * Math.PI / 6; w.rotation.set(-0.12 + Math.sin(t * 0.4) * 0.08, Math.sin(t * 0.27) * 0.45, 0); gears.forEach((x, i) => (x.rotation.z = t * (i % 2 ? -0.35 : 0.24))) } }
  },
  coffee(main) {
    const g = new T.Group(), c = new T.Group(); g.add(c); plinth(g, 0x22140c)
    const china = gloss(main, 0.16)
    lathe([[0.01, 0], [0.55, 0], [0.74, 0.12], [0.9, 0.6], [0.98, 1.25], [0.9, 1.25], [0.82, 0.62], [0.66, 0.22], [0.01, 0.16]], china, c, -1.06)
    lathe([[0.01, 0.02], [1.15, 0.04], [1.55, 0.2], [1.5, 0.23], [1.12, 0.1], [0.01, 0.09]], china, c, -1.33)
    mesh(new T.TorusGeometry(0.34, 0.085, 20, 64, Math.PI * 1.25), china, 0.98, -0.38, 0, c).rotation.z = -Math.PI * 0.62
    const crema = canvasTexture(512, 512, (x) => { const gr = x.createRadialGradient(256, 256, 20, 256, 256, 256); gr.addColorStop(0, '#d9a066'); gr.addColorStop(0.7, '#8a4b1f'); gr.addColorStop(1, '#3a1c0a'); x.fillStyle = gr; x.fillRect(0, 0, 512, 512); x.strokeStyle = '#f3d6ae'; x.lineCap = 'round'; for (let i = 0; i < 7; i++) { x.lineWidth = 16 - i; x.beginPath(); x.ellipse(256, 190 + i * 27, 105 - i * 13, 34 - i * 3, 0, 0.15, 2.99); x.stroke() } })
    mesh(new T.CircleGeometry(0.9, 64), new T.MeshStandardMaterial({ map: crema, roughness: 0.3 }), 0, 0.13, 0, c).rotation.x = -Math.PI / 2
    const bean = new T.SphereGeometry(0.15, 32, 20); bean.scale(1, 0.62, 0.74)
    const d = drift(g, 34, () => { const m = new T.Group(); m.add(new T.Mesh(bean, gloss(0x3b1d0e, 0.35))); box(0.24, 0.02, 0.018, matte(0x120804), m, 0, 0.094, 0); return m })
    const puff = canvasTexture(128, 128, (x) => { const gr = x.createRadialGradient(64, 64, 0, 64, 64, 64); gr.addColorStop(0, 'rgba(255,240,225,.55)'); gr.addColorStop(1, 'rgba(255,240,225,0)'); x.fillStyle = gr; x.fillRect(0, 0, 128, 128) })
    const steam = Array.from({ length: 22 }, (_, i) => { const s = new T.Sprite(new T.SpriteMaterial({ map: puff, transparent: true, depthWrite: false })); g.add(s); return s })
    return { group: g, tick: (t) => { c.rotation.y = -0.4 + Math.sin(t * 0.25) * 0.4; d(t); steam.forEach((s, i) => { const k = (t * 0.16 + i / steam.length) % 1; s.position.set(Math.sin(k * 7 + i) * 0.22 * (0.4 + k), 0.2 + k * 2.1, Math.cos(k * 5 + i) * 0.12); s.scale.setScalar(0.25 + k * 0.85); s.material.opacity = Math.sin(k * Math.PI) * 0.32 }) } }
  },
  cocktail(main) {
    const g = new T.Group(), c = new T.Group(); g.add(c)
    const crystal = glass(0xffffff, 0.15)
    lathe([[0.01, -1.3], [0.72, -1.3], [0.7, -1.26], [0.09, -1.2], [0.055, -0.1], [0.14, 0.05], [1.18, 1.12], [1.15, 1.14], [0.1, 0.13], [0.01, 0.12]], crystal, c)
    lathe([[0.01, 0.14], [0.12, 0.16], [0.86, 0.85], [0.01, 0.85]], new T.MeshPhysicalMaterial({ color: main, roughness: 0.05, transmission: 0.55, thickness: 1.2, ior: 1.33, emissive: main, emissiveIntensity: 0.25, transparent: true }), c)
    const olive = mesh(new T.SphereGeometry(0.17, 32, 24), gloss(0x74802a, 0.25), 0.28, 0.72, 0, c); olive.scale.y = 1.25
    const pick = cyl(0.016, 1.6, metal(0xd9b36c), c, 0.52, 1.1, 0); pick.rotation.z = -0.6
    box(6, 0.16, 2.4, gloss(0x0c0b10, 0.06), g, 0, -1.4, 0)
    const ring = (r, col, x, y, z) => mesh(new T.TorusGeometry(r, 0.025, 12, 160), light(col, 3), x, y, z, g)
    const rings = [ring(2.5, main, 0, 0.2, -2.4), ring(1.9, 0x3a7bff, 0, 0.2, -2.9), ring(3.3, 0xff3a8c, 0, 0.2, -3.6)]
    const d = drift(g, 18, () => new T.Mesh(new RoundedBoxGeometry(0.3, 0.3, 0.3, 4, 0.06), crystal))
    const bub = Array.from({ length: 40 }, () => { const m = mesh(new T.SphereGeometry(0.018, 8, 8), light(0xffffff, 1), 0, 0, 0, c); m.userData = { a: rnd() * 6.28, r: rnd(), o: rnd() }; return m })
    return { group: g, tick: (t) => { c.rotation.y = t * 0.18; d(t); rings.forEach((r, i) => { r.rotation.y = Math.sin(t * 0.3 + i) * 0.35 }); bub.forEach((b) => { const k = (t * 0.25 + b.userData.o) % 1, r = b.userData.r * 0.62 * k; b.position.set(Math.cos(b.userData.a) * r, 0.18 + k * 0.64, Math.sin(b.userData.a) * r) }) } }
  },
  skincare(main) {
    const g = new T.Group(), j = new T.Group(), b = new T.Group(); g.add(j, b)
    lathe([[0.01, 0], [0.86, 0], [0.94, 0.1], [0.94, 0.78], [0.8, 0.86], [0.01, 0.86]], gloss(main, 0.28), j, -1.35)
    cyl(0.96, 0.34, metal(0xe8c9a8, 0.16), j, 0, -0.3)
    lathe([[0.01, 0], [0.42, 0], [0.48, 0.08], [0.48, 1.2], [0.2, 1.42], [0.2, 1.55], [0.01, 1.55]], glass(main, 0.9, 0.06), b, -1.35)
    cyl(0.23, 0.22, metal(0xe8c9a8), b, 0, 0.3); cyl(0.12, 0.42, gloss(0xf6eee6, 0.3), b, 0, 0.62)
    j.position.set(-0.72, 0, 0.35); b.position.set(0.85, 0, -0.35); b.scale.setScalar(1.15); b.position.y = 0.2
    const water = mesh(new T.PlaneGeometry(26, 26, 150, 150), new T.MeshPhysicalMaterial({ color: new T.Color(main).multiplyScalar(0.35), roughness: 0.04, metalness: 0.6 }), 0, -1.36, 0, g); water.rotation.x = -Math.PI / 2
    const pos = water.geometry.attributes.position, base = Float32Array.from(pos.array)
    const d = drift(g, 26, () => new T.Mesh(new T.SphereGeometry(0.13, 32, 24), glass(0xffffff, 0.3, 0)))
    return { group: g, tick: (t) => { j.rotation.y = t * 0.2; b.rotation.y = -t * 0.25; d(t); for (let i = 0; i < pos.count; i++) { const r = Math.hypot(base[i * 3], base[i * 3 + 1]); pos.array[i * 3 + 2] = Math.sin(r * 5 - t * 2.2) * 0.035 * Math.exp(-r * 0.25) } pos.needsUpdate = true; water.geometry.computeVertexNormals() } }
  },
  villa(main) {
    const g = new T.Group()
    const wall = matte(0xd8d2c6, 0.8), dark = matte(0x1d1b19, 0.6), win = light(main, 1.5), wood = matte(0x6b4a30, 0.6)
    box(3.4, 0.14, 1.9, wall, g, -0.2, -0.2, 0); box(3.6, 0.12, 2.1, dark, g, -0.2, -0.33, 0)
    box(2.4, 0.14, 1.6, wall, g, 0.7, 0.95, -0.1); box(2.1, 0.95, 1.2, wall, g, 0.8, 0.4, -0.3); box(1.7, 0.72, 0.04, win, g, 0.75, 0.42, 0.32)
    box(2.9, 0.8, 1.4, wall, g, -0.35, -0.73, -0.25); box(2.35, 0.66, 0.04, win, g, -0.4, -0.74, 0.47)
    for (let i = 0; i < 7; i++) { box(0.04, 0.68, 0.06, dark, g, -1.55 + i * 0.39, -0.74, 0.5); if (i < 5) box(0.04, 0.74, 0.06, dark, g, -0.08 + i * 0.41, 0.42, 0.35) }
    for (let i = 0; i < 9; i++) box(0.07, 1.05, 0.1, wood, g, -1.75 + i * 0.13, 0.4, 0.4)
    box(9, 0.2, 6, matte(0x17130f, 0.9), g, 0, -1.27, -1.6)
    box(4.2, 0.08, 1.5, new T.MeshPhysicalMaterial({ color: 0x0b3b52, roughness: 0.02, metalness: 0.8 }), g, -0.2, -1.17, 1.65)
    box(4.4, 0.1, 0.05, light(0x7fe6ff, 2), g, -0.2, -1.14, 0.9)
    for (const [x, z, s] of [[-3.1, -0.6, 1.3], [2.8, -0.2, 1.1], [3.4, -1.4, 1.5], [-2.5, -1.7, 1]]) { cyl(0.04, 0.5 * s, dark, g, x, -1 + 0.2 * s, z); mesh(new T.SphereGeometry(0.32 * s, 24, 24), matte(0x12231a, 0.9), x, -0.75 + 0.8 * s, z, g).scale.y = 2.2 }
    for (let i = 0; i < 8; i++) mesh(new T.SphereGeometry(0.035, 12, 12), light(0xffc27a, 5), -2.4 + i * 0.68, -1.12, 2.5, g)
    const stars = new T.Points(new T.BufferGeometry().setFromPoints(Array.from({ length: 500 }, () => new T.Vector3((rnd() - 0.5) * 30, rnd() * 11, -9 - rnd() * 5))), new T.PointsMaterial({ color: 0xcfd8ff, size: 0.035 })); g.add(stars)
    mesh(new T.SphereGeometry(0.5, 32, 32), light(0xfff1d6, 1.7), 4.2, 3.2, -8, g)
    return { group: g, tick: (t) => { g.rotation.y = -0.35 + Math.sin(t * 0.18) * 0.3; win.emissiveIntensity = 1.4 + Math.sin(t * 0.8) * 0.12 } }
  },
  auto(main) {
    const g = new T.Group(), car = new T.Group(); g.add(car)
    const side = (pts, depth, mat, bevel) => { const s = new T.Shape(); pts.forEach((p, i) => (i === 0 ? s.moveTo(...p) : p.length === 4 ? s.quadraticCurveTo(...p) : s.lineTo(...p))); const geo = new T.ExtrudeGeometry(s, { depth, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 8, curveSegments: 48 }); geo.translate(0, 0, -depth / 2); return mesh(geo, mat, 0, 0, 0, car) }
    side([[-2.15, -0.72], [-1.75, -0.72], [-1.75, -0.5, -1.3, -0.4], [-0.85, -0.5, -0.85, -0.72], [0.85, -0.72], [0.85, -0.5, 1.3, -0.4], [1.75, -0.5, 1.75, -0.72], [2.2, -0.68], [2.38, -0.5, 2.2, -0.3], [1.2, -0.06, 0.55, 0.02], [-1.5, 0.08], [-2.2, 0.05, -2.25, -0.25], [-2.15, -0.72]], 1.15, gloss(main, 0.18), 0.14)
    side([[-1.35, 0.06], [-0.6, 0.66, 0.05, 0.58], [0.55, 0.5, 1.1, -0.02], [-1.35, 0.06]], 0.9, new T.MeshPhysicalMaterial({ color: 0x07090d, roughness: 0.02, metalness: 0.9 }), 0.09)
    const wheels = []
    for (const x of [-1.3, 1.3]) for (const z of [0.72, -0.72]) { const w = new T.Group(); w.position.set(x, -0.72, z); car.add(w); wheels.push(w); mesh(new T.TorusGeometry(0.31, 0.13, 20, 64), matte(0x0a0a0b, 0.85), 0, 0, 0, w); mesh(new T.TorusGeometry(0.22, 0.03, 12, 64), metal(0xcfd3da), 0, 0, z > 0 ? 0.08 : -0.08, w); for (let i = 0; i < 5; i++) box(0.045, 0.42, 0.04, metal(0x9aa0aa), w, 0, 0, z > 0 ? 0.09 : -0.09).rotation.z = i * 0.628 }
    for (const z of [0.45, -0.45]) { box(0.06, 0.07, 0.34, light(0xcfe8ff, 6), car, 2.4, -0.4, z); box(0.06, 0.06, 0.4, light(0xff2a1a, 5), car, -2.37, -0.18, z) }
    mesh(new T.CircleGeometry(9, 96), new T.MeshPhysicalMaterial({ color: 0x030406, roughness: 0.22, metalness: 0.5, envMapIntensity: 0.15 }), 0, -1.16, 0, g).rotation.x = -Math.PI / 2
    const strips = Array.from({ length: 9 }, (_, i) => box(0.05, 0.05, 7, light(i % 2 ? 0x2a6bff : 0xffffff, 2.2), g, -6 + i * 1.5, 3, -1))
    return { group: g, tick: (t) => { car.rotation.y = -0.5 + t * 0.16; wheels.forEach((w) => (w.rotation.z = -t * 1.2)); strips.forEach((s, i) => (s.position.x = ((i * 1.5 + t * 0.7) % 13.5) - 6.75)) } }
  },
  fitness(main) {
    const g = new T.Group(), k = new T.Group(), d = new T.Group(); g.add(k, d); plinth(g, 0x101012, -1.35, 2)
    const iron = metal(0x6a6e78, 0.34), chrome = metal(0xe6e9ef, 0.08)
    mesh(new T.SphereGeometry(0.78, 64, 48), iron, 0, -0.62, 0, k).scale.y = 0.94
    mesh(new T.TorusGeometry(0.47, 0.13, 24, 96, Math.PI * 1.2), iron, 0, 0.18, 0, k).rotation.z = -Math.PI * 0.1
    mesh(new T.TorusGeometry(0.4, 0.025, 12, 96), light(main, 2.5), 0, -0.62, 0.74, k)
    k.position.set(-0.85, 0, 0.5); d.scale.setScalar(0.85)
    cyl(0.09, 1.9, chrome, d).rotation.z = Math.PI / 2
    for (const s of [-1, 1]) [[0.55, 0.2, 0.62], [0.47, 0.18, 0.84], [0.34, 0.14, 1.02]].forEach(([r, h, x], i) => { const p = cyl(r, h, i === 1 ? gloss(main, 0.3) : iron, d, s * x, 0, 0); p.rotation.z = Math.PI / 2 })
    d.position.set(0.85, 0.55, -0.4)
    const dust = new T.Points(new T.BufferGeometry().setFromPoints(Array.from({ length: 900 }, () => new T.Vector3((rnd() - 0.5) * 9, (rnd() - 0.5) * 6, (rnd() - 0.5) * 6))), new T.PointsMaterial({ color: main, size: 0.022, transparent: true, opacity: 0.8 })); g.add(dust)
    return { group: g, tick: (t) => { k.rotation.y = Math.sin(t * 0.35) * 0.7; d.rotation.set(Math.sin(t * 0.5) * 0.2, Math.sin(t * 0.4) * 0.5, 0.35); d.position.y = 0.55 + Math.sin(t * 0.9) * 0.1; dust.rotation.y = t * 0.05; dust.position.y = (t * 0.12) % 0.6 } }
  },
}
