// One website: the 3D set behind, the words in front. Used by the gallery and by every downloaded page.
import * as T from 'three'
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js'
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js'
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js'
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'
import { SCENES } from './scenes.js'
import { FONTS } from './templates.js'

const el = (tag, cls, ...kids) => { const n = document.createElement(tag); if (cls) n.className = cls; n.append(...kids.filter((k) => k != null)); return n }

export function mountSite(root, data, { onEdit } = {}) {
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches
  root.textContent = ''; root.className = 'site font-' + data.font
  const style = () => { root.style.setProperty('--accent', data.accent); root.style.setProperty('--bg', data.bg); root.style.setProperty('--display', `"${FONTS[data.font]}"`) }
  style()
  // Text the owner can click and change. path says where it lives in the data.
  const words = (tag, path, cls) => {
    const at = path.slice(0, -1).reduce((o, k) => o[k], data), k = path.at(-1), n = el(tag, cls, at[k])
    if (onEdit) { n.contentEditable = 'plaintext-only'; n.spellcheck = false; n.addEventListener('input', () => { at[k] = n.innerText; onEdit() }) }
    return n
  }
  const stage = el('div', 'stage'), canvas = el('canvas'), photo = el('div', 'photo'); stage.append(canvas, photo, el('div', 'shade'), el('div', 'grain'))
  const nav = el('nav', '', words('strong', ['brand']), words('span', ['button'], 'pill'))
  const hero = el('section', 'hero', el('div', '', words('h1', ['hero', 0]), words('p', ['hero', 1]), el('small', 'cue', 'Scroll')))
  const chapters = data.chapters.map((_, i) => el('section', 'chapter ' + (i % 2 ? 'right' : 'left'), el('div', '', el('b', 'num', '0' + (i + 1)), words('h2', ['chapters', i, 0]), words('p', ['chapters', i, 1]))))
  const offers = el('section', 'offers', words('h2', ['offerTitle']), el('ul', '', ...data.offers.map((_, i) => el('li', '', words('h3', ['offers', i, 0]), words('p', ['offers', i, 1]), words('b', ['offers', i, 2])))))
  const gallery = data.gallery.length ? el('section', 'gallery', ...data.gallery.map((src) => { const i = el('img'); i.src = src; i.alt = ''; return i })) : null
  const end = el('section', 'end', words('h2', ['closing']), words('p', ['contact'], 'pill'), el('footer', '', 'Concept website. The brand and prices are examples.'))
  const page = el('main', '', hero, ...chapters, offers, gallery, end)
  root.append(stage, nav, page)

  const renderer = new T.WebGLRenderer({ canvas, antialias: true })
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5)); renderer.toneMapping = T.ACESFilmicToneMapping; renderer.toneMappingExposure = 0.92
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = T.PCFSoftShadowMap
  const scene = new T.Scene(), camera = new T.PerspectiveCamera(34, 1, 0.1, 60)
  const pmrem = new T.PMREMGenerator(renderer); scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture; scene.environmentIntensity = 0.45
  const key = new T.SpotLight(0xfff0dd, 62, 30, 0.55, 0.65); key.position.set(3.5, 5.5, 4); key.castShadow = true; key.shadow.mapSize.set(1024, 1024); key.shadow.bias = -0.0004
  const rim = new T.SpotLight(0xffffff, 80, 30, 0.7, 0.8); rim.position.set(-4, 2.5, -4)
  const fill = new T.PointLight(0xffffff, 14, 20); fill.position.set(-3, -0.5, 3); scene.add(key, rim, fill)
  let set, size
  const composer = new EffectComposer(renderer); composer.addPass(new RenderPass(scene, camera))
  const bloom = new UnrealBloomPass(new T.Vector2(1, 1), 0.34, 0.45, 0.96); composer.addPass(bloom); composer.addPass(new OutputPass())
  const build = () => {
    if (set) { scene.remove(set.group); set.group.traverse((o) => { o.geometry?.dispose(); [o.material].flat().forEach((m) => { m?.map?.dispose(); m?.dispose() }) }) }
    const bg = new T.Color(data.bg); scene.background = bg; scene.fog = new T.Fog(bg, 10, 24)
    rim.color.set(data.accent); fill.color.set(data.main)
    set = SCENES[data.id](new T.Color(data.main)); scene.add(set.group)
    photo.style.backgroundImage = data.photo ? `url("${data.photo}")` : ''; root.classList.toggle('has-photo', !!data.photo)
  }
  build()
  const resize = () => { size = [stage.clientWidth || innerWidth, stage.clientHeight || innerHeight]; renderer.setSize(...size, false); composer.setSize(...size); camera.aspect = size[0] / size[1]; camera.updateProjectionMatrix() }
  const ro = new ResizeObserver(resize); ro.observe(stage); resize()
  const scroller = root.parentElement === document.body ? document.scrollingElement : root
  let mx = 0, my = 0, smooth = 0, raf
  const move = (e) => { mx = e.clientX / innerWidth - 0.5; my = e.clientY / innerHeight - 0.5 }
  addEventListener('pointermove', move)
  const seen = new IntersectionObserver((es) => es.forEach((e) => e.isIntersecting && e.target.classList.add('in')), { threshold: 0.25 })
  ;[...page.children].forEach((s) => seen.observe(s))
  // Camera stops: hero, three chapters, the offers, the ending. [angle, height, distance, side]
  const STOPS = [[0, 0.5, 8.2, -1.35], [0.75, 0.25, 5.6, -1.5], [-0.8, 1.35, 5.8, 1.5], [0.35, -0.25, 5, -1.4], [0, 2.4, 9.5, 0], [-0.25, 0.4, 8.4, 0]]
  const ease = (x) => x * x * (3 - 2 * x), start = performance.now()
  const frame = (now) => {
    raf = requestAnimationFrame(frame)
    const t = calm ? 1.5 : (now - start) / 1000, marks = [...page.children].filter((s) => !s.classList.contains('gallery')), top = scroller.scrollTop
    let i = 0; while (i < marks.length - 2 && top >= marks[i + 1].offsetTop) i++
    const k = ease(Math.min(1, Math.max(0, (top - marks[i].offsetTop) / Math.max(1, marks[i + 1].offsetTop - marks[i].offsetTop))))
    smooth += (i + k - smooth) * (calm ? 1 : 0.07)
    const a = Math.min(STOPS.length - 2, Math.floor(smooth)), f = smooth - a
    const [ang, h, dist, side] = STOPS[a].map((v, j) => v + (STOPS[a + 1][j] - v) * f)
    const tall = camera.aspect < 0.85, far = dist * (tall ? 1.45 : 1) * (data.id === 'villa' || data.id === 'auto' ? 1.25 : 1), yaw = ang + mx * 0.25
    camera.position.set(Math.sin(yaw) * far, h - my * 0.6, Math.cos(yaw) * far)
    const off = tall ? 0 : side * (data.id === 'villa' ? 1.55 : 1)
    camera.lookAt(Math.cos(yaw) * off, tall ? -0.75 : -0.05, -Math.sin(yaw) * off)
    set.tick(t); photo.style.transform = `scale(${1.08 + smooth * 0.025})`
    composer.render()
  }
  raf = requestAnimationFrame(frame)
  return {
    refresh() { style(); build() },
    destroy() { cancelAnimationFrame(raf); ro.disconnect(); seen.disconnect(); removeEventListener('pointermove', move); composer.dispose(); pmrem.dispose(); renderer.dispose(); renderer.forceContextLoss() },
  }
}
