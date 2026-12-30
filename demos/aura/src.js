// AURA: scroll-driven product page. Trinity concept, fictional brand. Built to demos/aura/index.html by build.sh
import * as THREE from "three";
const canvas = document.getElementById("gl"), clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const seg = (s, a, b) => { const x = clamp((s - a) / (b - a)); return x * x * (3 - 2 * x); };
const lerp = (a, b, t) => a + (b - a) * t;
const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
let gl;
try { gl = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" }); }
catch (e) { document.documentElement.classList.add("flat"); }
if (gl) start();

function start() {
  gl.setPixelRatio(Math.min(devicePixelRatio, 2));
  gl.toneMapping = THREE.ACESFilmicToneMapping; gl.toneMappingExposure = 1.05;
  const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(34, 1, 0.01, 60);

  // Studio light: a dark room with soft boxes, turned into reflections
  const room = new THREE.Scene(); room.background = new THREE.Color(0x050403);
  const box = (w, h, x, y, z, c, k) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(k), side: 2 })); m.position.set(x, y, z); m.lookAt(0, 0, 0); room.add(m); };
  box(1.6, 8, -5, 2, 2, "#ffe9c8", 9); box(.5, 9, 5, 1, 1, "#ffd9a0", 14); box(6, 1.2, 0, 6, -1, "#fff4e2", 7); box(.25, 6, 2.6, 0, -6, "#ff9a4a", 9); box(7, .5, 0, -1, 7, "#ffcf96", 1.2);
  const pm = new THREE.PMREMGenerator(gl); scene.environment = pm.fromScene(room, 0.015).texture;

  // Warm glow behind the product
  const glowTex = (() => { const c = document.createElement("canvas"); c.width = c.height = 256; const g = c.getContext("2d"), r = g.createRadialGradient(128, 128, 0, 128, 128, 128); r.addColorStop(0, "rgba(255,190,110,1)"); r.addColorStop(.35, "rgba(214,120,40,.42)"); r.addColorStop(1, "rgba(0,0,0,0)"); g.fillStyle = r; g.fillRect(0, 0, 256, 256); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; })();
  const glow = (size, o) => new THREE.Mesh(new THREE.PlaneGeometry(size, size), new THREE.MeshBasicMaterial({ map: glowTex, transparent: true, opacity: o, depthWrite: false, toneMapped: false, blending: THREE.AdditiveBlending }));

  const rounded = (w, h, d, r) => { const s = new THREE.Shape(), x = -w / 2, y = -h / 2; s.moveTo(x + r, y); s.lineTo(x + w - r, y); s.quadraticCurveTo(x + w, y, x + w, y + r); s.lineTo(x + w, y + h - r); s.quadraticCurveTo(x + w, y + h, x + w - r, y + h); s.lineTo(x + r, y + h); s.quadraticCurveTo(x, y + h, x, y + h - r); s.lineTo(x, y + r); s.quadraticCurveTo(x, y, x + r, y);
    const b = Math.min(r * .6, .05), g = new THREE.ExtrudeGeometry(s, { depth: d - 2 * b, bevelEnabled: true, bevelThickness: b, bevelSize: b, bevelOffset: -b, bevelSegments: 6, curveSegments: 16 }); g.translate(0, 0, -(d - 2 * b) / 2); return g; };
  const gold = new THREE.MeshPhysicalMaterial({ color: "#d9ab55", metalness: 1, roughness: .2, clearcoat: .4 });
  // Lit liquid: brighter where light passes through the middle, deep at the edges
  const amber = new THREE.ShaderMaterial({ transparent: true, uniforms: { k: { value: 0 }, t: { value: 0 } },
    vertexShader: "varying vec3 n,v,p;void main(){p=position;vec4 m=modelViewMatrix*vec4(position,1.);v=normalize(-m.xyz);n=normalize(normalMatrix*normal);gl_Position=projectionMatrix*m;}",
    fragmentShader: `varying vec3 n,v,p;uniform float k,t;void main(){float f=pow(1.-abs(dot(normalize(n),v)),1.6);
      float c=1.-smoothstep(.0,.95,length(vec2(p.x*1.25,p.y+.12)));float top=smoothstep(.40,.56,p.y);
      float ca=.5+.5*sin(p.x*9.+sin(p.y*7.+t*.5)*1.4+t*.3);
      vec3 q=mix(vec3(.10,.018,.002),vec3(.86,.25,.022),c*.9+.06);q+=vec3(1.,.55,.16)*pow(c,3.2)*.5;q+=vec3(1.,.5,.12)*ca*c*.10;q+=vec3(1.,.55,.2)*f*.24+vec3(1.,.5,.14)*top*.14;q+=vec3(.75,.24,.03)*k;
      gl_FragColor=vec4(q,.97);
      #include <colorspace_fragment>
      }` });

  // ---- Bottle ----
  const bottle = new THREE.Group(); scene.add(bottle);
  const liquid = new THREE.Mesh(rounded(1.16, 1.2, .6, .12), amber); liquid.position.y = -.17; bottle.add(liquid);
  const glass = new THREE.Group(), shell = rounded(1.34, 1.7, .78, .17);
  glass.add(new THREE.Mesh(shell, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
    vertexShader: "varying vec3 n,v;void main(){vec4 m=modelViewMatrix*vec4(position,1.);v=normalize(-m.xyz);n=normalize(normalMatrix*normal);gl_Position=projectionMatrix*m;}",
    fragmentShader: "varying vec3 n,v;void main(){float f=pow(1.-abs(dot(normalize(n),v)),2.6);gl_FragColor=vec4(vec3(1.,.86,.66)*f*.62,1.);}" })));
  const shine = new THREE.MeshPhysicalMaterial({ color: "#000000", roughness: .03, metalness: 0, transparent: true, opacity: 1, blending: THREE.AdditiveBlending, clearcoat: 1, clearcoatRoughness: .02, envMapIntensity: 1.1, depthWrite: false });
  glass.add(new THREE.Mesh(shell, shine));
  bottle.add(glass);
  const neck = new THREE.Mesh(new THREE.TorusGeometry(.2, .035, 24, 80), gold); neck.rotation.x = Math.PI / 2; neck.position.y = .86; bottle.add(neck);
  const cap = new THREE.Mesh(new THREE.CylinderGeometry(.24, .24, .42, 96, 1), gold); cap.position.y = 1.1; bottle.add(cap);
  const capTop = new THREE.Mesh(new THREE.TorusGeometry(.225, .018, 16, 96), gold); capTop.rotation.x = Math.PI / 2; capTop.position.y = .21; cap.add(capTop);
  const bg = glow(5.4, .5); bg.position.set(0, -.1, -1.6); bottle.add(bg);
  const stone = new THREE.Mesh(new THREE.CylinderGeometry(1.7, 1.7, .3, 128), new THREE.MeshPhysicalMaterial({ color: "#0b0907", roughness: .3, metalness: .2, clearcoat: .5, clearcoatRoughness: .15 })); stone.position.y = -1; bottle.add(stone);
  const pool = glow(2.6, .5); pool.rotation.x = -Math.PI / 2; pool.position.set(0, -.845, .25); bottle.add(pool);

  // ---- Inside the amber ----
  const inside = new THREE.Group(); scene.add(inside);
  const sky = new THREE.Mesh(new THREE.SphereGeometry(20, 48, 32), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, uniforms: { t: { value: 0 }, k: { value: 0 } }, vertexShader: "varying vec3 p;void main(){p=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}",
    fragmentShader: `varying vec3 p;uniform float t,k;
      float n(vec3 q){return sin(q.x*2.1+t*.2)*sin(q.y*2.7-t*.16+q.x)*sin(q.z*2.3+t*.12+q.y*1.4);}
      void main(){float v=n(p*1.6)+.5*n(p*3.7+2.);float g=smoothstep(-.9,1.,p.y+v*.28);
      vec3 c=mix(vec3(.045,.012,.002),vec3(.60,.20,.025),g);c+=vec3(1.,.62,.24)*pow(max(0.,p.y),5.)*.9;c+=vec3(.5,.2,.04)*smoothstep(.25,.9,v)*.35;gl_FragColor=vec4(c*k,1.);
      #include <colorspace_fragment>
      }` })); inside.add(sky);
  const N = 420, pos = new Float32Array(N * 3), rnd = (i, k) => { const x = Math.sin(i * 127.1 + k * 311.7) * 43758.5453; return x - Math.floor(x); };
  for (let i = 0; i < N; i++) { pos[i * 3] = (rnd(i, 1) - .5) * 7; pos[i * 3 + 1] = (rnd(i, 2) - .5) * 9; pos[i * 3 + 2] = -rnd(i, 3) * 15 + 1; }
  const dustG = new THREE.BufferGeometry(); dustG.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  const dust = new THREE.Points(dustG, new THREE.PointsMaterial({ map: glowTex, size: .13, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, color: "#ffd8a0", opacity: .75 })); inside.add(dust);
  const beads = []; const beadG = new THREE.SphereGeometry(1, 40, 28), beadM = new THREE.MeshPhysicalMaterial({ color: "#ffbf73", roughness: .05, metalness: .1, clearcoat: 1, transparent: true, opacity: .5, emissive: "#a34a08", emissiveIntensity: .5, envMapIntensity: 1.8 });
  for (let i = 0; i < 34; i++) { const b = new THREE.Mesh(beadG, beadM), a = rnd(i, 7) * 6.283, r = 1 + rnd(i, 8) * 1.8; b.scale.setScalar(.04 + rnd(i, 9) ** 3 * .3); b.userData = { x: Math.cos(a) * r, y: Math.sin(a) * r * 1.3, z: -rnd(i, 10) * 13, p: rnd(i, 11) * 6 }; beads.push(b); inside.add(b); }
  const silk = (color, sheen, z, side, phase) => { const g = new THREE.PlaneGeometry(1.5, 7.5, 40, 200), m = new THREE.Mesh(g, new THREE.MeshPhysicalMaterial({ color, roughness: .42, metalness: .15, sheen: 1, sheenColor: new THREE.Color(sheen), sheenRoughness: .3, side: 2, transparent: true, opacity: .94, emissive: color, emissiveIntensity: .16 }));
    m.position.set(side * .5, 0, z); m.rotation.z = side * -.42; m.userData = { base: g.attributes.position.array.slice(), phase }; inside.add(m); return m; };
  const silks = [silk("#e8b04a", "#fff0c0", -3.4, 1, 0), silk("#c24c10", "#ffb070", -7.2, -1, 2), silk("#5a2a14", "#e0a070", -11, 1, 4)];
  const key = new THREE.DirectionalLight("#ffe0b0", 2.6); key.position.set(-2, 4, 3); scene.add(key);
  const wave = (m, t) => { const a = m.geometry.attributes.position.array, b = m.userData.base, p = m.userData.phase; for (let i = 0; i < a.length; i += 3) { const x = b[i], y = b[i + 1]; const w = Math.sin(y * .9 + t * .55 + p); a[i] = x * (0.55 + .35 * Math.cos(y * .7 + p + t * .3)) + w * .45; a[i + 1] = y; a[i + 2] = Math.sin(y * 1.25 + x * 2.6 + t * .7 + p) * .42 + Math.cos(x * 4.2 + y * .5 - t * .4 + p) * .14; } m.geometry.attributes.position.needsUpdate = true; m.geometry.computeVertexNormals(); };

  // ---- Ring ----
  const ring = new THREE.Group(); scene.add(ring);
  const band = new THREE.Mesh(new THREE.TorusGeometry(.72, .052, 48, 220), gold); ring.add(band);
  const gem = new THREE.Mesh(new THREE.SphereGeometry(.25, 72, 48), new THREE.MeshPhysicalMaterial({ color: "#ff9a38", roughness: .03, transmission: .75, thickness: .5, ior: 1.45, attenuationColor: "#c4540a", attenuationDistance: .4, emissive: "#8a3604", emissiveIntensity: .55, clearcoat: 1 })); gem.scale.set(1.12, .82, .82); gem.position.y = .87; ring.add(gem);
  const spark = glow(.34, .8); spark.position.set(0, .87, 0); ring.add(spark);
  const bezel = new THREE.Mesh(new THREE.TorusGeometry(.262, .024, 24, 120), gold); bezel.scale.set(1.12, .84, 1); bezel.rotation.x = Math.PI / 2; bezel.position.y = .80; ring.add(bezel);
  for (const x of [-1, 1]) for (const z of [-1, 1]) { const p = new THREE.Mesh(new THREE.CapsuleGeometry(.017, .15, 8, 16), gold); p.position.set(x * .222, .885, z * .148); p.rotation.set(z * -.62, 0, x * .5); ring.add(p); }
  const rg = glow(4.6, .42); rg.position.set(0, .3, -1.6); scene.add(rg);

  const V = (x, y, z) => new THREE.Vector3(x, y, z), eye = V(), aim = V();
  // The page is one long camera move. s = scroll 0..1, t = seconds.
  function frame(s, t) {
    const w = canvas.clientWidth, h = canvas.clientHeight, tall = h > w;
    if (canvas.width !== Math.floor(w * gl.getPixelRatio()) || canvas.height !== Math.floor(h * gl.getPixelRatio())) gl.setSize(w, h, false);
    cam.aspect = w / h; const far = tall ? 1 : .8;
    const A = s < .36, C = s >= .74, B = !A && !C;
    bottle.visible = A; inside.visible = B || (s > .3 && s < .8); ring.visible = rg.visible = C; sky.visible = inside.visible && !A && !C; dust.visible = true;
    scene.background = new THREE.Color(0x070504); scene.fog = B ? new THREE.Fog(0x3a1402, 4, 13) : null;
    if (A) {
      inside.visible = false; const lift = seg(s, .05, .17), over = seg(s, .1, .27), fall = seg(s, .25, .36);
      cap.position.set(lift * .5, 1.1 + lift * 1.35, lift * -.5); cap.rotation.z = lift * -.9; cap.visible = lift < 1;
      const az = -.42 + s * 2.2 + Math.sin(t * .3) * .02;
      const r = lerp(6.1 * far, .02, over), y = lerp(.28, 3.6, over);
      eye.set(Math.sin(az) * r, lerp(y, .45, fall), Math.cos(az) * r); aim.set(0, lerp(lerp(.02, .5, over), -.6, fall), 0);
      cam.up.set(0, 1, 0); if (over > .02) cam.up.set(-Math.sin(az) * over, 1 - over * .98, -Math.cos(az) * over).normalize();
      amber.uniforms.k.value = fall * .7; shine.opacity = 1 - over; shine.visible = over < .98; amber.uniforms.t.value = t; cam.fov = lerp(34, 56, fall);
    } else if (B) {
      const k = (s - .36) / .38; eye.set(Math.sin(k * 5) * .3, Math.cos(k * 4) * .25, 2 - k * 13.6); aim.set(Math.sin(k * 5 + .7) * .5, 0, eye.z - 4); cam.up.set(Math.sin(k * 3.1) * .16, 1, 0); cam.fov = 56;
      sky.position.copy(eye); sky.material.uniforms.t.value = t; sky.material.uniforms.k.value = 1 + 1.6 * (1 - seg(s, .36, .41)) + 1.6 * seg(s, .69, .74);
      silks.forEach(m => wave(m, t)); beads.forEach(b => { const u = b.userData; b.position.set(u.x + Math.sin(t * .4 + u.p) * .12, u.y + Math.cos(t * .33 + u.p) * .16, u.z); });
    } else {
      const k = seg(s, .74, .93), az = lerp(1.5, -.35, k) + Math.sin(t * .35) * .06; ring.rotation.set(0, lerp(1.2, .5, k), lerp(.5, -.16, k));
      const g = V(0, .87, 0).applyEuler(ring.rotation); const r = lerp(.3, tall ? 6.1 : 4.6, k); aim.set(lerp(g.x, 0, k), lerp(g.y, tall ? -.42 : 0, k), lerp(g.z, 0, k));
      eye.set(aim.x + Math.sin(az) * r, aim.y + lerp(.05, .55, k), aim.z + Math.cos(az) * r); cam.up.set(0, 1, 0); cam.fov = lerp(58, 32, k);
      spark.lookAt(eye); spark.material.opacity = .55 + .25 * Math.sin(t * 1.2);
    }
    const side = tall ? 0 : A ? 1 - seg(s, .1, .27) : C ? seg(s, .78, .93) : 0; // wide screens: product right, words left
    cam.setViewOffset(w, h, -w * .2 * side, 0, w, h);
    cam.position.copy(eye); cam.lookAt(aim); cam.updateProjectionMatrix(); gl.render(scene, cam); words(s);
  }
  const blocks = [...document.querySelectorAll("[data-in]")];
  const veil = document.getElementById("veil");
  function words(s) {
    for (const b of blocks) { const a = +b.dataset.in, z = +b.dataset.out, o = Math.min(a <= 0 ? 1 : seg(s, a, a + .03), z >= 1 ? 1 : 1 - seg(s, z - .03, z)); b.style.opacity = o; b.style.transform = `translateY(${(1 - o) * 18}px)`; b.style.visibility = o < .01 ? "hidden" : "visible"; }
    veil.style.opacity = Math.max(seg(s, .325, .36) * (1 - seg(s, .36, .4)), seg(s, .705, .74) * (1 - seg(s, .74, .78)));
  }
  const where = () => clamp(scrollY / Math.max(1, document.documentElement.scrollHeight - innerHeight));
  let cur = where(); window.aura = { frame, hold: false };
  const still = new URLSearchParams(location.search).has("still");
  document.documentElement.classList.add("ready");
  if (still) { frame(cur, 0); return; }
  if (calm) { const go = () => frame(where(), 0); go(); addEventListener("scroll", go, { passive: true }); addEventListener("resize", go); return; }
  const loop = ms => { if (!window.aura.hold) { cur += (where() - cur) * .09; frame(cur, ms / 1000); } requestAnimationFrame(loop); }; requestAnimationFrame(loop);
}
