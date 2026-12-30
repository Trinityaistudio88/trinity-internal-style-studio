import * as THREE from 'three'
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'
const W = 1080, H = 1350, r = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true })
r.setSize(W, H); r.setPixelRatio(1); r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = 1.05; r.shadowMap.enabled = true; document.getElementById('gl').append(r.domElement)
const s = new THREE.Scene(), cam = new THREE.PerspectiveCamera(24, W / H, 0.1, 100); cam.position.set(0, 0.1, 15); cam.lookAt(0, 0.05, 0)
// Studio: dark room, two tall softboxes and a thin top strip, so metal and glass get long clean highlights.
const env = new THREE.Scene(); env.background = new THREE.Color('#070605')
const box = (w, h, x, y, z, c, i) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(i), side: 2 })); m.position.set(x, y, z); m.lookAt(0, 0, 0); env.add(m) }
box(3, 13, -8, 1, 5, '#fff1dc', 9); box(1.2, 12, 8, 1, 3, '#ffe2bd', 13); box(9, 1.2, 0, 9, 1, '#ffffff', 8); box(5, 5, 4, -4, -8, '#e8a860', 1.6); box(2, 9, -5, 0, -8, '#ffdcb0', 4); box(10, 2, 0, -8, 4, '#6b4a2a', 1)
s.environment = new THREE.PMREMGenerator(r).fromScene(env, 0.012).texture; void RoomEnvironment
const bg = document.createElement('canvas'); bg.width = 540; bg.height = 675; const g = bg.getContext('2d'), gr = g.createRadialGradient(270, 330, 10, 270, 330, 420); for (let i = 0; i <= 24; i++) { const t = i / 24, k = Math.pow(1 - t, 2.6), m = (a, b) => Math.round(a + (b - a) * k); gr.addColorStop(t, `rgb(${m(10, 104)},${m(10, 92)},${m(10, 78)})`) } g.fillStyle = gr; g.fillRect(0, 0, 540, 675)
const id = g.getImageData(0, 0, 540, 675); let sd = 7; for (let i = 0; i < id.data.length; i += 4) { sd = (sd * 16807) % 2147483647; const n = sd / 2147483647 * 5 - 2.5; id.data[i] += n; id.data[i + 1] += n; id.data[i + 2] += n } g.putImageData(id, 0, 0)
const wall = new THREE.Mesh(new THREE.PlaneGeometry(16, 20), new THREE.MeshBasicMaterial({ map: Object.assign(new THREE.CanvasTexture(bg), { colorSpace: THREE.SRGBColorSpace }) })); wall.position.z = -6; wall.scale.setScalar(.62); s.add(wall)
const gold = new THREE.MeshPhysicalMaterial({ color: '#dcc290', metalness: 1, roughness: .17, clearcoat: .4, clearcoatRoughness: .1 })
const P = new THREE.Group(); s.add(P)
const prof = (k, a = -1.62, b = 1.42) => { const p = []; for (let i = 0; i <= 90; i++) { const t = i / 90, y = a + (b - a) * t, w = 1.02 * Math.pow(Math.sin(Math.PI * Math.pow(t, .62)), .82) * (1 - t * .18); p.push(new THREE.Vector2(Math.max(.0005, w * k + (t > .9 ? (t - .9) * 1.6 : 0)), y * (k + (1 - k) * .35))) } return p }
const glass = new THREE.Mesh(new THREE.LatheGeometry(prof(1), 160), new THREE.MeshPhysicalMaterial({ color: '#fff4e2', transparent: true, opacity: .16, roughness: .02, metalness: .1, clearcoat: 1, clearcoatRoughness: .02, envMapIntensity: 2.4, depthWrite: false })); P.add(glass)
// Rim light on the glass: brightest where the wall turns away from the camera.
P.add(new THREE.Mesh(glass.geometry, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, vertexShader: 'varying vec3 n,v;void main(){n=normalize(normalMatrix*normal);vec4 p=modelViewMatrix*vec4(position,1.);v=normalize(-p.xyz);gl_Position=projectionMatrix*p;}', fragmentShader: 'varying vec3 n,v;void main(){float f=pow(1.-abs(dot(normalize(n),normalize(v))),3.2);gl_FragColor=vec4(vec3(1.,.95,.86)*f*.75,1.);}' })))
// The last of the perfume: a shallow, see-through pool with a bright surface line.
const top = -.86, lq = prof(.9).filter((p) => p.y < top); lq.push(new THREE.Vector2(lq.at(-1).x + .004, top))
const pool = (side, o) => new THREE.MeshPhysicalMaterial({ color: '#c98a3c', transparent: true, opacity: o, roughness: .04, side, depthWrite: false, clearcoat: 1, envMapIntensity: 1.1, emissive: '#8a5a22', emissiveIntensity: .35 })
const lg = new THREE.LatheGeometry(lq, 160); P.add(new THREE.Mesh(lg, pool(THREE.BackSide, .3)), new THREE.Mesh(lg, pool(THREE.FrontSide, .38)))
const face = new THREE.Mesh(new THREE.CircleGeometry(lq.at(-1).x, 120), pool(THREE.DoubleSide, .4)); face.rotation.x = -Math.PI / 2; face.position.y = top; P.add(face)
const men = new THREE.Mesh(new THREE.TorusGeometry(lq.at(-1).x, .011, 12, 160), new THREE.MeshBasicMaterial({ color: '#ffe2ae' })); men.rotation.x = Math.PI / 2; men.position.y = top; P.add(men)
// Gold claws follow the glass and meet under it.
for (let k = 0; k < 6; k++) { const a = k * Math.PI / 3 + .3, pts = prof(1.035).filter((_, i) => i % 6 === 0).map((p) => new THREE.Vector3(Math.cos(a) * p.x, p.y, Math.sin(a) * p.x)); P.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 120, .034, 14), gold)) }
const add = (geo, y, rx = 0) => { const m = new THREE.Mesh(geo, gold); m.position.y = y; m.rotation.x = rx; P.add(m); return m }
add(new THREE.SphereGeometry(.12, 40, 40), -1.7); add(new THREE.TorusGeometry(.34, .06, 24, 100), 1.4, Math.PI / 2); add(new THREE.CylinderGeometry(.3, .33, .42, 80), 1.62); add(new THREE.TorusGeometry(.3, .035, 20, 90), 1.84, Math.PI / 2)
for (let i = 0; i < 36; i++) { const a = i / 36 * Math.PI * 2, m = new THREE.Mesh(new THREE.CylinderGeometry(.014, .014, .34, 8), gold); m.position.set(Math.cos(a) * .32, 1.62, Math.sin(a) * .32); P.add(m) }
add(new THREE.SphereGeometry(.2, 48, 32, 0, 7, 0, Math.PI / 2), 1.84); const bail = add(new THREE.TorusGeometry(.2, .045, 24, 90), 2.2); bail.scale.y = 1.25
for (const side of [-1, 1]) { const c = new THREE.QuadraticBezierCurve3(new THREE.Vector3(side * .05, 2.42, .02), new THREE.Vector3(side * .9, 2.75, 0), new THREE.Vector3(side * 2.9, 5.4, -1.4)), n = 40
  for (let i = 0; i <= n; i++) { const p = c.getPointAt(i / n), t = c.getTangentAt(i / n), m = new THREE.Mesh(new THREE.TorusGeometry(.075, .02, 14, 40), gold); m.scale.x = 1.45; m.position.copy(p); m.quaternion.setFromUnitVectors(new THREE.Vector3(1, 0, 0), t); m.rotateX(i % 2 ? Math.PI / 2 : .25); P.add(m) } }
const key = new THREE.DirectionalLight('#fff0d8', 1.4); key.position.set(-4, 5, 6); s.add(key)
P.rotation.set(.06, .35, -.07); P.position.set(0, .4, 0); P.scale.setScalar(.95)
r.render(s, cam); r.render(s, cam); window.ready = true
