"""Soap pills: single-use soap capsules in a blister pack. A full product set with real optics.
Usage: python pills.py spec.json out_dir      spec: shot, frames, only, step, w, h, samples"""
import bpy, bmesh, json, math, random, sys, os
from mathutils import Euler, Matrix, Vector, noise
def cores():
    """The processor share this container may really use. More threads than that only wait for each other."""
    n = len(os.sched_getaffinity(0))
    try: q, t = open('/sys/fs/cgroup/cpu.max').read().split(); n = n if q == 'max' else min(n, max(1, round(int(q) / int(t))))
    except (OSError, ValueError): pass
    return n
R = random.Random(4)

# ---------- materials ----------
class T:
    """A small helper to wire shader nodes."""
    def __init__(s, name): s.m = bpy.data.materials.new(name); s.m.use_nodes = True; s.t = s.m.node_tree; s.t.nodes.clear(); s.o = s('OutputMaterial')
    def __call__(s, kind, **k):
        n = s.t.nodes.new('ShaderNode' + kind)
        for a, v in k.items():
            a = a.replace('_', ' ')
            if a in n.inputs: n.inputs[a].default_value = v
            else: setattr(n, a.replace(' ', '_'), v)
        return n
    def link(s, a, b): s.t.links.new(a, b)
    def ramp(s, src, stops):
        r = s('ValToRGB'); e = r.color_ramp.elements; e[0].position, e[0].color = stops[0][0], (*[stops[0][1]] * 3, 1); e[1].position, e[1].color = stops[-1][0], (*[stops[-1][1]] * 3, 1)
        for p, v in stops[1:-1]: x = e.new(p); x.color = (v, v, v, 1)
        s.link(src, r.inputs[0]); return r.outputs[0]
    def shadow(s, shader, tint):
        """Lets light through clear things, tinted, instead of a hard black shadow."""
        lp, tr, mx = s('LightPath'), s('BsdfTransparent', Color=(*tint, 1)), s('MixShader'); s.link(lp.outputs['Is Shadow Ray'], mx.inputs[0]); s.link(shader, mx.inputs[1]); s.link(tr.outputs[0], mx.inputs[2]); s.link(mx.outputs[0], s.o.inputs[0]); return s.m

def soap(color=(1.0, 0.125, 0.006)):
    """Glycerine soap: clear enough to glow, milky enough to be soap and not medicine."""
    t = T('soap'); n = t('TexNoise', Scale=2.2, Detail=3.0); b = t('Bump', Strength=0.05); t.link(n.outputs[0], b.inputs['Height'])
    p = t('BsdfPrincipled', Base_Color=(*color, 1), Transmission_Weight=0.68, Subsurface_Weight=1.0, Subsurface_Radius=(1.0, 0.22, 0.04), Subsurface_Scale=0.6, Roughness=0.09, IOR=1.46, Coat_Weight=1.0, Coat_Roughness=0.02); t.link(b.outputs[0], p.inputs['Normal'])
    return t.shadow(p.outputs[0], tuple(min(1, c + 0.1) ** 0.6 for c in color))
def clear(name='pvc', rough=0.025):
    t = T(name); n = t('TexNoise', Scale=7.0, Detail=2.0); b = t('Bump', Strength=0.035); t.link(n.outputs[0], b.inputs['Height'])
    f, g, tr, mx = t('Fresnel', IOR=1.5), t('BsdfGlossy', Roughness=rough), t('BsdfTransparent', Color=(0.97, 0.97, 0.96, 1)), t('MixShader'); t.link(b.outputs[0], g.inputs['Normal']); t.link(b.outputs[0], f.inputs['Normal'])
    t.link(f.outputs[0], mx.inputs[0]); t.link(tr.outputs[0], mx.inputs[1]); t.link(g.outputs[0], mx.inputs[2]); t.link(mx.outputs[0], t.o.inputs[0]); return t.m
def water():
    t = T('water'); return t.shadow(t('BsdfPrincipled', Base_Color=(1, 1, 1, 1), Transmission_Weight=1.0, Roughness=0.0, IOR=1.333).outputs[0], (0.95, 0.95, 0.95))
def foil(knurl=12.5, bite=0.38, rough=(0.2, 0.34), crease=0.16, tone=0.83):
    """Aluminium pressed with the fine diamond pattern every blister pack has."""
    t = T('foil'); c = t('TexCoord'); m = t('Mapping'); m.inputs['Rotation'].default_value = (0, 0, math.pi / 4); t.link(c.outputs['Object'], m.inputs[0])
    w1, w2 = t('TexWave', Scale=knurl, bands_direction='X'), t('TexWave', Scale=knurl, bands_direction='Y'); mx = t('Math', operation='MULTIPLY'); [t.link(m.outputs[0], w.inputs['Vector']) for w in (w1, w2)]; t.link(w1.outputs[1], mx.inputs[0]); t.link(w2.outputs[1], mx.inputs[1])
    n = t('TexNoise', Scale=1.7, Detail=5.0); t.link(c.outputs['Object'], n.inputs['Vector']); b2 = t('Bump', Strength=crease, Distance=0.12); t.link(n.outputs[0], b2.inputs['Height']); b = t('Bump', Strength=bite, Distance=0.008); t.link(mx.outputs[0], b.inputs['Height']); t.link(b2.outputs[0], b.inputs['Normal'])
    s = t('TexNoise', Scale=60.0, Detail=2.0); p = t('BsdfPrincipled', Base_Color=(tone, tone * 0.99, tone * 0.965, 1), Metallic=1.0, Coat_Weight=0.8, Coat_Roughness=0.03); t.link(t.ramp(s.outputs[0], [(0.3, rough[0]), (0.7, rough[1])]), p.inputs['Roughness']); t.link(b.outputs[0], p.inputs['Normal']); t.link(p.outputs[0], t.o.inputs[0]); return t.m
def stone():
    """Black slate with a thin broken film of water."""
    t = T('stone'); c = t('TexCoord'); n, big, fine = t('TexNoise', Scale=0.55, Detail=6.0, Roughness=0.62), t('TexNoise', Scale=2.6, Detail=10.0, Roughness=0.7), t('TexNoise', Scale=26.0, Detail=6.0)
    [t.link(c.outputs['Object'], x.inputs['Vector']) for x in (n, big, fine)]; wet = t.ramp(n.outputs[0], [(0.22, 0.0), (0.32, 1.0)])
    inv = t('Math', operation='SUBTRACT'); inv.inputs[0].default_value = 1.0; t.link(wet, inv.inputs[1]); h = t('Math', operation='ADD'); s1 = t('Math', operation='MULTIPLY'); s1.inputs[1].default_value = 0.22; t.link(fine.outputs[0], s1.inputs[0]); t.link(big.outputs[0], h.inputs[0]); t.link(s1.outputs[0], h.inputs[1])
    b = t('Bump', Distance=0.09); t.link(h.outputs[0], b.inputs['Height']); k = t('Math', operation='MULTIPLY'); k.inputs[1].default_value = 0.55; t.link(inv.outputs[0], k.inputs[0]); t.link(k.outputs[0], b.inputs['Strength'])
    p = t('BsdfPrincipled', Base_Color=(0.011, 0.0105, 0.0105, 1), IOR=1.4); t.link(b.outputs[0], p.inputs['Normal']); mr = t('MapRange'); mr.inputs['To Min'].default_value = 0.4; mr.inputs['To Max'].default_value = 0.03; t.link(wet, mr.inputs[0]); t.link(mr.outputs[0], p.inputs['Roughness']); t.link(p.outputs[0], t.o.inputs[0]); return t.m
def lather():
    """One bubble wall: a bright wet rim over a thin milky skin."""
    t = T('lather'); l, g, tr, mx = t('LayerWeight', Blend=0.35), t('BsdfGlossy', Roughness=0.04, Color=(1, 0.98, 0.95, 1)), t('BsdfTransparent'), t('MixShader'); w, m2 = t('BsdfTranslucent', Color=(1, 0.97, 0.93, 1)), t('MixShader'); d, m3 = t('BsdfDiffuse', Color=(1, 0.98, 0.95, 1)), t('MixShader'); m3.inputs[0].default_value = 0.5; t.link(w.outputs[0], m3.inputs[1]); t.link(d.outputs[0], m3.inputs[2])
    k = t('Math', operation='MULTIPLY_ADD'); k.inputs[1].default_value = 0.6; k.inputs[2].default_value = 0.10; t.link(l.outputs['Facing'], k.inputs[0]); t.link(k.outputs[0], m2.inputs[0]); t.link(tr.outputs[0], m2.inputs[1]); t.link(m3.outputs[0], m2.inputs[2]); f = t('Math', operation='MULTIPLY'); f.inputs[1].default_value = 0.6; t.link(l.outputs['Fresnel'], f.inputs[0]); t.link(f.outputs[0], mx.inputs[0]); t.link(m2.outputs[0], mx.inputs[1]); t.link(g.outputs[0], mx.inputs[2]); t.link(mx.outputs[0], t.o.inputs[0]); return t.m
def cream():
    t = T('cream'); n = t('TexVoronoi', Scale=34.0); b = t('Bump', Strength=0.35, Distance=0.02); t.link(n.outputs[0], b.inputs['Height']); p = t('BsdfPrincipled', Base_Color=(0.92, 0.89, 0.84, 1), Subsurface_Weight=1.0, Subsurface_Radius=(0.5, 0.35, 0.25), Subsurface_Scale=0.12, Roughness=0.35, Coat_Weight=0.5); t.link(b.outputs[0], p.inputs['Normal']); t.link(p.outputs[0], t.o.inputs[0]); return t.m
def panel(col, power, edge=0.35):
    """A studio softbox: bright in the middle and soft towards its edges, so reflections look photographed."""
    t = T('softbox'); c = t('TexCoord'); m = t('Mapping'); m.inputs['Location'].default_value = (-1, -1, 0); m.inputs['Scale'].default_value = (2, 2, 0); g = t('TexGradient', gradient_type='QUADRATIC_SPHERE'); t.link(c.outputs['Generated'], m.inputs[0]); t.link(m.outputs[0], g.inputs[0]); e = t('Emission', Color=(*col, 1)); mm = t('Math', operation='MULTIPLY'); mm.inputs[1].default_value = power; t.link(t.ramp(g.outputs[0], [(0.0, 0.0), (edge, 1.0)]), mm.inputs[0]); t.link(mm.outputs[0], e.inputs[1]); t.link(e.outputs[0], t.o.inputs[0]); return t.m

# ---------- shapes ----------
_ball = {}
def balls(name, items, m, u=16, v=10):
    """Thousands of small round things in one mesh. items: 4x4 matrices of a unit ball."""
    if (u, v) not in _ball:
        bm = bmesh.new(); bmesh.ops.create_uvsphere(bm, u_segments=u, v_segments=v, radius=1); bm.verts.index_update(); _ball[u, v] = ([x.co.copy() for x in bm.verts], [[x.index for x in f.verts] for f in bm.faces]); bm.free()
    V, Q = _ball[u, v]; vs, fs = [], []
    for M in items: k = len(vs); vs += [M @ x for x in V]; fs += [[k + i for i in q] for q in Q]
    me = bpy.data.meshes.new(name); me.from_pydata(vs, [], fs); me.materials.append(m); o = bpy.data.objects.new(name, me); bpy.context.collection.objects.link(o); me.polygons.foreach_set('use_smooth', [True] * len(me.polygons)); return o
def add(name, bm, m, at=(0, 0, 0), rot=(0, 0, 0), smooth=True, sub=0):
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free(); o = bpy.data.objects.new(name, me); bpy.context.collection.objects.link(o); o.location = at; o.rotation_euler = rot; me.materials.append(m)
    for p in me.polygons: p.use_smooth = smooth
    if sub: k = o.modifiers.new('s', 'SUBSURF'); k.levels = k.render_levels = sub
    return o
def pill(r=0.40, L=0.52, flat=0.86, n=40, half=False, grow=0.0):
    """A capsule lying along X. half gives the clear dome around it, with a small flange."""
    bm = bmesh.new(); rings = []; r += grow; N = 18
    prof = [(-L / 2 - r * math.cos(a), r * math.sin(a)) for a in [math.pi / 2 * i / N for i in range(N + 1)]] + [(L / 2 + r * math.sin(a), r * math.cos(a)) for a in [math.pi / 2 * i / N for i in range(N + 1)]]
    for x, q in prof:
        q = max(q, 1e-4); rings.append([bm.verts.new((x, q * math.cos(2 * math.pi * k / n), q * math.sin(2 * math.pi * k / n) * flat)) for k in range(n)])
    for a, b in zip(rings, rings[1:]):
        for k in range(n): bm.faces.new((a[k], a[(k + 1) % n], b[(k + 1) % n], b[k]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    if half: bmesh.ops.bisect_plane(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:], plane_co=(0, 0, 0), plane_no=(0, 0, 1), clear_inner=True)
    return bm
def sheet(w, h, d, rad=0.22):
    """A thin card with rounded corners, flat in XY."""
    bm = bmesh.new(); pts = [(sx * (w / 2 - rad) + rad * math.cos(a), sy * (h / 2 - rad) + rad * math.sin(a)) for sx, sy, s in [(1, 1, 0), (-1, 1, 1), (-1, -1, 2), (1, -1, 3)] for a in [math.pi / 2 * (s + i / 10) for i in range(11)]]
    f = bm.faces.new([bm.verts.new((x, y, 0)) for x, y in pts]); e = bmesh.ops.extrude_face_region(bm, geom=[f]); bmesh.ops.translate(bm, verts=[v for v in e['geom'] if isinstance(v, bmesh.types.BMVert)], vec=(0, 0, -d)); bmesh.ops.recalc_face_normals(bm, faces=bm.faces); return bm
COLS, ROWS, DX, DY = 2, 5, 1.56, 1.08
def pack(M, missing=(), at=(0, 0, 0), rot=(0, 0, 0)):
    """The blister pack: pressed foil, a clear sheet, and a capsule in each clear dome."""
    e = bpy.data.objects.new('pack', None); bpy.context.collection.objects.link(e); w, h = COLS * DX + 0.28, ROWS * DY + 0.3; kids = [add('foil', sheet(w, h, 0.02), M['foil'], smooth=False), add('film', sheet(w, h, 0.022), M['pvc'], (0, 0, 0.03), smooth=False)]
    caps = {}
    for i in range(COLS * ROWS):
        c, r = i % COLS, i // COLS; x, y = (c - (COLS - 1) / 2) * DX, ((ROWS - 1) / 2 - r) * DY
        kids.append(add('dome', pill(grow=0.055, half=True, flat=1.0), M['pvc'], (x, y, 0.03)))
        # The pressed rim around each dome catches the light.
        rim = pill(grow=0.10, half=True, flat=0.10); kids.append(add('rim', rim, M['pvc'], (x, y, 0.028)))
        if i in missing: kids.append(torn(M, x, y))
        else: caps[i] = add('cap', pill(), M['soap'], (x + R.uniform(-.015, .015), y + R.uniform(-.012, .012), 0.39), (R.uniform(-.05, .05), 0, R.uniform(-.03, .03))); kids.append(caps[i])
    for r in range(1, ROWS):
        y = (ROWS / 2 - r) * DY; bm = bmesh.new()
        for k in range(46): bmesh.ops.create_cube(bm, size=1, matrix=Matrix.Translation((-w / 2 + 0.08 + k * (w - 0.16) / 45, y, 0.034)) @ Matrix.Diagonal((0.032, 0.009, 0.004, 1)))
        kids.append(add('perf', bm, M['dark'], smooth=False))
    for k in kids: k.parent = e
    e.location = at; e.rotation_euler = rot; return e, caps
def torn(M, x, y):
    bm = bmesh.new(); n = 22; c = [bm.verts.new((0.56 * math.cos(a) * (1 + R.uniform(-.07, .07)), 0.31 * math.sin(a) * (1 + R.uniform(-.1, .1)), 0.034)) for a in [2 * math.pi * k / n for k in range(n)]]; bm.faces.new(c); o = add('hole', bm, M['dark'], (x, y, 0), smooth=False)
    b2 = bmesh.new()
    for k in range(9):
        a, b = 2 * math.pi * k / 9, 2 * math.pi * (k + 1) / 9; m = (a + b) / 2; q = lambda t, s: (0.56 * s * math.cos(t), 0.31 * s * math.sin(t)); s = R.uniform(.45, .75); v = [b2.verts.new((*q(a, 1.02), 0.04)), b2.verts.new((*q(b, 1.02), 0.04)), b2.verts.new((*q(m + R.uniform(-.1, .1), s), 0.04 + R.uniform(.03, .13)))]; b2.faces.new(v)
    f = add('flap', b2, M['foil'], (0, 0, 0), smooth=False); f.parent = o; return o
def drops(M, on, n, size=(0.012, 0.05), seed=1, up=None):
    """Water beads sitting on a surface, flattened by their weight, never two on the same spot."""
    r = random.Random(seed); bpy.context.view_layer.update(); dg = bpy.context.evaluated_depsgraph_get(); ev = on.evaluated_get(dg); me = ev.to_mesh(); W = on.matrix_world.copy(); fs = [p for p in me.polygons if p.area > 1e-5 and (up is None or (W.to_3x3() @ p.normal).normalized().dot(up) > 0.25)]; ws = [p.area for p in fs]; mats = []; used = []
    for p in r.choices(fs, ws, k=n * 3):
        if len(used) >= n: break
        vs = [me.vertices[i].co for i in p.vertices]; w = [r.random() for _ in vs]; c = sum((v * (x / sum(w)) for v, x in zip(vs, w)), Vector()); s = size[0] + (size[1] - size[0]) * r.random() ** 3
        if any((c - u).length < (s + t) * 1.05 for u, t in used): continue
        used.append((c, s)); q = p.normal.to_track_quat('Z', 'Y').to_matrix().to_4x4(); mats.append(Matrix.Translation(c + p.normal * s * 0.18) @ q @ Matrix.Diagonal((s * r.uniform(.9, 1.15), s * r.uniform(.9, 1.1), s * 0.62, 1)))
    ev.to_mesh_clear(); o = balls('drops', mats, M['water']); o.parent = on.parent; o.matrix_world = W; return o
def foam(M, c, spread, n, size=(0.02, 0.12), seed=2, flat=0.45):
    """Lather: a mound of bubbles that touch, big ones on top, with cream underneath."""
    r = random.Random(seed); got = []
    for _ in range(n * 14):
        if len(got) >= n: break
        a, d = r.uniform(0, 2 * math.pi), math.sqrt(r.random()); s = size[0] + (size[1] - size[0]) * r.random() ** 3.2; x, y = c[0] + spread[0] * d * math.cos(a), c[1] + spread[1] * d * math.sin(a); z = c[2] + r.random() * flat * max(0, 1 - d * d) + s * 0.6; p = Vector((x, y, z))
        if any((p - q).length < (s + t) * 0.80 for q, t in got): continue
        got.append((p, s))
    o = balls('foam', [Matrix.Translation(p) @ Matrix.Diagonal((s, s, s, 1)) for p, s in got], M['lather'], 20, 12); b = bmesh.new(); bmesh.ops.create_uvsphere(b, u_segments=64, v_segments=32, radius=1)
    for v in b.verts: k = 1 + 0.32 * noise.noise(v.co * 1.7 + Vector((seed, 0, 0))) + 0.1 * noise.noise(v.co * 5); v.co = Vector((v.co.x * spread[0] * 0.92 * k, v.co.y * spread[1] * 0.92 * k, v.co.z * flat * 0.55 * k))
    add('cream', b, M['cream'], c, sub=1); return o

# ---------- studio ----------
def soft(at, look, w, h, col, power, edge=0.35, seen=False):
    bm = bmesh.new(); bmesh.ops.create_grid(bm, x_segments=1, y_segments=1, size=0.5); o = add('box', bm, panel(col, power, edge), at, smooth=False); o.scale = (w, h, 1); o.rotation_euler = (Vector(look) - Vector(at)).to_track_quat('-Z', 'Y').to_euler(); o.visible_camera = seen; return o
def glowwall(look):
    """A warm breath of light far behind the product."""
    t = T('wall'); c = t('TexCoord'); m = t('Mapping'); m.inputs['Location'].default_value = (-1, -1, 0); m.inputs['Scale'].default_value = (2, 2, 0); g = t('TexGradient', gradient_type='QUADRATIC_SPHERE'); t.link(c.outputs['Generated'], m.inputs[0]); t.link(m.outputs[0], g.inputs[0]); r = t('ValToRGB'); e = r.color_ramp.elements; e[0].color = (0, 0, 0, 1); e[1].color = (0.62, 0.13, 0.012, 1); x = e.new(0.35); x.color = (0.07, 0.012, 0.001, 1); t.link(g.outputs[0], r.inputs[0]); q = t('Emission', Strength=0.9); t.link(r.outputs[0], q.inputs[0]); t.link(q.outputs[0], t.o.inputs[0])
    bm = bmesh.new(); bmesh.ops.create_grid(bm, x_segments=1, y_segments=1, size=0.5); o = add('wall', bm, t.m, (0.6, 13, look.z + 1.2), (math.pi / 2, 0, 0), smooth=False); o.scale = (17, 19, 1)
def studio(look):
    w = bpy.data.worlds.new('w'); bpy.context.scene.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (0.0016, 0.0013, 0.0011, 1)
    soft((-5.2, -3.4, look.z + 3.8), look, 3.2, 6.4, (1, 0.93, 0.85), 26); soft((5.2, -0.6, look.z + 1.0), look, 1.4, 7, (1, 0.60, 0.28), 52, 0.5); soft((-1.0, 5.4, look.z + 3.4), look, 5.0, 2.0, (1, 0.36, 0.06), 26).visible_glossy = False; glowwall(look); soft((0.5, -1.5, look.z + 7), look, 5, 3, (1, 0.9, 0.8), 6).visible_glossy = False
def camera(frm, to, lens, f, focus=None):
    c = bpy.data.cameras.new('c'); o = bpy.data.objects.new('c', c); bpy.context.collection.objects.link(o); bpy.context.scene.camera = o; o.location = frm; t = bpy.data.objects.new('t', None); bpy.context.collection.objects.link(t); t.location = to; k = o.constraints.new('TRACK_TO'); k.target = t; k.track_axis, k.up_axis = 'TRACK_NEGATIVE_Z', 'UP_Y'; c.lens = lens; c.dof.use_dof = True; c.dof.aperture_fstop = f; c.dof.aperture_blades = 9; q = bpy.data.objects.new('focus', None); bpy.context.collection.objects.link(q); q.location = focus or to; c.dof.focus_object = q; return o, t, q
def glide(o, a, b, F):
    o.location = a; o.keyframe_insert('location', frame=1); o.location = b; o.keyframe_insert('location', frame=F)

def hero(M, F):
    """The product, understood in one second: a pack of ten, one capsule out and already making lather."""
    lean = math.radians(74); h = (ROWS * DY + 0.3) / 2; p, caps = pack(M, missing=(8,), at=(0.15, 0.6, h * math.sin(lean) + 0.02), rot=(lean, 0, math.radians(-17)))
    bpy.context.view_layer.update(); [drops(M, o, 7, (0.008, 0.03), k) for k, o in enumerate(x for x in p.children if x.name.startswith('dome'))]; drops(M, [x for x in p.children if x.name.startswith('film')][0], 120, (0.007, 0.028), 77, Vector((0, -1, 0)))
    c = add('out', pill(), M['soap'], (-0.55, -3.3, 0.40), (0.1, 0, math.radians(18))); drops(M, c, 46, (0.008, 0.04), 5, Vector((0, -0.3, 1)))
    foam(M, (-1.25, -3.05, 0), (0.78, 0.46), 900, (0.014, 0.14), 3, 0.62); foam(M, (0.2, -2.9, 0), (0.72, 0.38), 700, (0.012, 0.12), 6, 0.46)
    studio(Vector((0, 0, 2.2))); o, a, q = camera((-1.6, -19.5, 3.7), (-0.05, 0, 2.05), 85, 0.36, (-0.5, -1.6, 1)); glide(o, Vector((-2.6, -21.0, 4.0)), Vector((-1.2, -18.8, 3.5)), F); return o

def old(M, F):
    """The ordinary world: one tired bar that everybody shares, melting in its own puddle."""
    t = T('oldsoap'); c = t('TexCoord'); v = t('TexVoronoi', Scale=0.5, feature='DISTANCE_TO_EDGE'); w = t('TexNoise', Scale=1.6, Detail=6.0); mv = t('VectorMath', operation='MULTIPLY_ADD'); mv.inputs[1].default_value = (0.9, 0.9, 0.9); t.link(w.outputs[1], mv.inputs[0]); t.link(c.outputs['Object'], mv.inputs[2]); t.link(mv.outputs[0], v.inputs['Vector']); t.link(c.outputs['Object'], w.inputs['Vector']); cr = t.ramp(v.outputs[0], [(0.0, 0.0), (0.012, 1.0)])
    col = t('Mix', data_type='RGBA'); col.inputs[6].default_value = (0.27, 0.20, 0.10, 1); col.inputs[7].default_value = (0.52, 0.43, 0.26, 1); t.link(cr, col.inputs[0]); n = t('TexNoise', Scale=9.0, Detail=8.0); t.link(c.outputs['Object'], n.inputs['Vector']); b1 = t('Bump', Strength=0.8, Distance=0.05); t.link(cr, b1.inputs['Height']); b2 = t('Bump', Strength=0.25, Distance=0.03); t.link(n.outputs[0], b2.inputs['Height']); t.link(b1.outputs[0], b2.inputs['Normal'])
    # The word pressed into the bar, half worn away, says what it is without a caption.
    im = t('TexImage'); im.image = bpy.data.images.load(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'soap-mark.png')); im.image.colorspace_settings.name = 'Non-Color'; im.extension = 'EXTEND'; mp = t('Mapping'); mp.inputs['Location'].default_value = (0.5, 0.5, 0); mp.inputs['Scale'].default_value = (1 / 2.9, 1 / 1.81, 1); t.link(c.outputs['Object'], mp.inputs[0]); t.link(mp.outputs[0], im.inputs[0]); b3 = t('Bump', Strength=1.0, Distance=0.16); t.link(im.outputs[0], b3.inputs['Height']); t.link(b2.outputs[0], b3.inputs['Normal'])
    p = t('BsdfPrincipled', Subsurface_Weight=1.0, Subsurface_Radius=(0.7, 0.45, 0.2), Subsurface_Scale=0.3, Roughness=0.42, Coat_Weight=0.35, Coat_Roughness=0.12); dk = t('Mix', data_type='RGBA', blend_type='MULTIPLY'); dk.inputs[0].default_value = 1; t.link(col.outputs[2], dk.inputs[6]); t.link(t.ramp(im.outputs[0], [(0.0, 0.42), (0.9, 1.0)]), dk.inputs[7]); t.link(dk.outputs[2], p.inputs['Base Color']); t.link(b3.outputs[0], p.inputs['Normal']); t.link(p.outputs[0], t.o.inputs[0])
    bm = bmesh.new(); bmesh.ops.create_uvsphere(bm, u_segments=128, v_segments=80, radius=1)
    for x in bm.verts:
        q = x.co; e = 3.2; k = (abs(q.x) ** e + abs(q.y) ** e + abs(q.z) ** e) ** (-1 / e); q = q * k; d = 0.10 * noise.noise(q * 1.3 + Vector((3, 1, 0))) + 0.03 * noise.noise(q * 4); q = q * (1 + d); z = q.z * 0.46
        if q.z > 0: z -= 0.16 * math.exp(-((q.x - 0.15) ** 2 * 2.2 + q.y ** 2 * 2.6))
        x.co = Vector((q.x * 1.65, q.y * 1.02, z))
    bar = add('bar', bm, t.m, (0, 0, 0.40), (0, 0, math.radians(-16))); drops(M, bar, 60, (0.012, 0.06), 3, Vector((0, -0.4, 1)))
    # Two stray hairs lie on it. Nobody needs the problem explained.
    bpy.context.view_layer.update(); hm = T('hair'); hm.link(hm('BsdfPrincipled', Base_Color=(0.012, 0.006, 0.003, 1), Roughness=0.3).outputs[0], hm.o.inputs[0])
    for sx, sy, an, cu in [(-1.0, -0.62, 0.35, 0.030), (0.35, 0.25, -0.75, -0.045)]:
        pts, x, y = [], sx, sy
        for i in range(60):
            hit, p_, nn, _ = bar.ray_cast(Vector((x, y, 3)), Vector((0, 0, -1)))
            if hit: pts.append(p_ + nn * 0.007)
            an += cu + 0.05 * math.sin(i * 0.33); x += 0.034 * math.cos(an); y += 0.034 * math.sin(an)
        cv = bpy.data.curves.new('hair', 'CURVE'); cv.dimensions = '3D'; cv.bevel_depth = 0.0055; sp = cv.splines.new('POLY'); sp.points.add(len(pts) - 1)
        for a_, b_ in zip(sp.points, pts): a_.co = (*b_, 1)
        ho = bpy.data.objects.new('hair', cv); bpy.context.collection.objects.link(ho); ho.matrix_world = bar.matrix_world.copy(); cv.materials.append(hm.m)
    foam(M, (-1.2, -0.75, 0), (0.75, 0.42), 160, (0.012, 0.07), 4, 0.06); foam(M, (1.15, -0.6, 0), (0.6, 0.4), 120, (0.012, 0.06), 8, 0.05)
    w = bpy.data.worlds.new('w'); bpy.context.scene.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (0.003, 0.003, 0.0032, 1); look = Vector((0, 0, 0.4))
    soft((-3.5, 2.2, 4.6), look, 4, 2.6, (0.95, 0.98, 1), 60).visible_glossy = False; soft((-7.5, -2.6, 3.6), look, 3, 4, (0.92, 0.96, 1), 62); soft((4.6, -1.0, 2.2), look, 1.2, 4, (0.9, 0.95, 1), 26); o, a, q = camera((1, -9, 3), look, 85, 0.45, (0, -0.8, 0.5)); glide(o, Vector((1.8, -13.0, 10.6)), Vector((0.8, -11.9, 9.4)), F); return o
def sweep(M, F):
    """Light travels over the pack, close enough to touch."""
    p, caps = pack(M, at=(0, 0, 0.05), rot=(0, 0, math.radians(24))); bpy.context.view_layer.update(); [drops(M, o, 10, (0.008, 0.034), k) for k, o in enumerate(x for x in p.children if x.name.startswith('dome'))]; drops(M, [x for x in p.children if x.name.startswith('film')][0], 170, (0.008, 0.035), 7)
    look = Vector((0.1, -0.5, 0.3)); studio(look); s_ = soft((-6, 1.5, 4.4), look, 0.8, 6.5, (1, 0.9, 0.78), 42, 0.5); soft((1, 8, 7.2), look, 10, 6, (1, 0.93, 0.86), 40); glide(s_, Vector((-6.5, 1.5, 4.0)), Vector((5.5, 2.5, 4.4)), F); o, a, q = camera((0, -7, 3), look, 85, 0.30, (0, -0.9, 0.5)); glide(o, Vector((-2.2, -8.0, 6.6)), Vector((-0.7, -7.2, 5.9)), F); return o
def pop(M, F):
    """The gesture everybody knows: press, and one capsule breaks through the foil."""
    shiny = foil(20.0, 0.30, (0.27, 0.36), 0.12, 0.42); ink = T('ink'); ink.link(ink('BsdfPrincipled', Base_Color=(0.80, 0.09, 0.0, 1), Roughness=0.45).outputs[0], ink.o.inputs[0])
    e = bpy.data.objects.new('back', None); bpy.context.collection.objects.link(e); w, h = 3 * DX + 0.3, 5 * DY + 0.3; kids = []; sh = add('foil', sheet(w, h, 0.02), shiny, smooth=False); kids.append(sh)
    for c in range(3):
        for r_ in range(5):
            x, y = (c - 1) * DX, (2 - r_) * DY
            if (c, r_) != (1, 2): kids.append(add('press', pill(grow=0.03, half=True, flat=0.075), shiny, (x, y, -0.004)))
    # The back of the pack is printed, as every real one is: it says soap, so nobody has to guess.
    fp = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../remotion/public/archivo-latin-800-normal.woff2')
    for c in range(3):
        for r_ in range(6):
            tc = bpy.data.curves.new('print', 'FONT'); tc.body = 'SOAP  •  1 WASH'; tc.size = 0.15; tc.align_x = tc.align_y = 'CENTER'; tc.materials.append(ink.m)
            try: tc.font = bpy.data.fonts.load(fp, check_existing=True)
            except RuntimeError: pass
            to = bpy.data.objects.new('print', tc); bpy.context.collection.objects.link(to); to.location = ((c - 1) * DX, (2.5 - r_) * DY, 0.004); kids.append(to)
    n = 26; bm = bmesh.new(); bm.faces.new([bm.verts.new((0.66 * math.copysign(abs(math.cos(a)) ** .75, math.cos(a)), 0.40 * math.copysign(abs(math.sin(a)) ** .9, math.sin(a)), 0.004)) for a in [2 * math.pi * k / n for k in range(n)]]); kids.append(add('hole', bm, M['dark'], smooth=False))
    f0, f1 = int(F * .12), int(F * .62)
    # Sealed at first, it swells under the thumb and then gives way.
    lid = add('lid', pill(grow=0.03, half=True, flat=0.075), shiny, (0, 0, -0.004)); kids.append(lid)
    for fr, q in [(1, 1.0), (f0, 3.4)]: lid.scale = (1, 1, q); lid.keyframe_insert('scale', frame=fr)
    for fr, hid in [(1, False), (f0 + 1, True)]: lid.hide_render = hid; lid.keyframe_insert('hide_render', frame=fr)
    for k in range(9):
        a, b = 2 * math.pi * k / 9 + R.uniform(-.1, .1), 2 * math.pi * (k + 1) / 9 + R.uniform(-.1, .1); m = (a + b) / 2; g = lambda t, q=1.0: Vector((0.66 * q * math.cos(t), 0.40 * q * math.sin(t), 0)); mid = (g(a) + g(b)) / 2; ax = (g(b) - g(a)).normalized(); bm = bmesh.new(); tip = g(m + R.uniform(-.2, .2), R.uniform(.0, .18)); N = 5; rows = []
        for i in range(N + 1):
            t_ = i / N; A, B = g(a).lerp(tip, t_), g(b).lerp(tip, t_); jag = 0.03 * t_; rows.append([bm.verts.new(A.lerp(B, j / 4) - mid + Vector((R.uniform(-jag, jag), R.uniform(-jag, jag), R.uniform(-.025, .025) * (1 if 0 < i else 0) + 0.10 * t_ * t_))) for j in range(5)])
        for u, v in zip(rows, rows[1:]):
            for j in range(4): bm.faces.new((u[j], u[j + 1], v[j + 1], v[j]))
        o = add('flap', bm, shiny, mid + Vector((0, 0, 0.012)));
        for fr, hid in [(1, True), (f0 + 1, False)]: o.hide_render = hid; o.keyframe_insert('hide_render', frame=fr)
        o.rotation_mode = 'AXIS_ANGLE'; o.parent = e; o.modifiers.new('t', 'SOLIDIFY').thickness = 0.008
        for fr, an in [(f0, 0.0), (f0 + int((f1 - f0) * .45), R.uniform(.6, .8)), (f1, R.uniform(.95, 1.3))]: o.rotation_axis_angle = (an, *ax); o.keyframe_insert('rotation_axis_angle', frame=fr)
    c = add('cap', pill(), M['soap'], (0, 0, -0.5)); c.parent = e; drops(M, c, 1, (0.001, 0.002), 1)
    for fr, dx, dy, z, rx in [(1, 0, 0, -0.42, 0), (f0, 0, 0, -0.36, 0), (f1, 0, -0.06, 0.55, .12), (F, 0.34, -0.80, 1.05, .5)]: c.location = (dx, dy, z); c.rotation_euler = (rx, 0.12 * rx, 0); c.keyframe_insert('location', frame=fr); c.keyframe_insert('rotation_euler', frame=fr)
    for k in kids: k.parent = e
    e.location = (0, 0, 3); e.rotation_euler = (math.radians(80), 0, math.radians(-20)); look = Vector((0, 0, 3)); studio(look); soft((1.5, -7, 5.5), look, 4, 3, (1, 0.9, 0.8), 9); o, a, q = camera((0, -9, 3), look, 85, 0.40, (0, -0.35, 3)); glide(o, Vector((-1.5, -10.6, 3.5)), Vector((-1.0, -8.9, 3.3)), F); return o
def wash(M, F):
    """Water meets the capsule and it turns to lather."""
    c = add('cap', pill(), M['soap'], (0, 0, 0.40), (0.1, 0, math.radians(-14))); drops(M, c, 60, (0.01, 0.05), 5, Vector((0, -0.3, 1))); r = random.Random(12)
    for k, (x, y, sx, sy, n, h) in enumerate([(-0.85, 0.1, .6, .42, 420, .5), (0.82, -0.05, .62, .4, 420, .5), (0.0, 0.62, .8, .36, 360, .62), (-0.35, -0.55, .55, .24, 260, .26), (0.5, -0.52, .5, .22, 240, .24), (-1.45, -0.25, .5, .34, 240, .24), (1.45, -0.2, .5, .34, 240, .24)]):
        before = set(bpy.data.objects); foam(M, (0, 0, 0), (sx, sy), n, (0.013, 0.12), 20 + k, h); e = bpy.data.objects.new('grow', None); bpy.context.collection.objects.link(e); e.location = (x, y, 0)
        for o in set(bpy.data.objects) - before - {e}: o.parent = e
        a = int(F * (.06 + .07 * k)); 
        for fr, q in [(a, .02), (a + int(F * .38), .85), (F + 8, 1.06)]: e.scale = (q, q, q); e.keyframe_insert('scale', frame=max(1, fr))
    for k in range(46):
        q = 0.02 + 0.05 * r.random() ** 2; x, y = r.uniform(-2.2, 2.2), r.uniform(-1.6, 1.8); fr = r.uniform(-10, F); o = balls('fall', [Matrix.Diagonal((q, q, q * 1.35, 1))], M['water'], 20, 14); o.location = (x, y, 6.5); o.keyframe_insert('location', frame=fr); o.location = (x, y, -0.3); o.keyframe_insert('location', frame=fr + 15)
        for g in o.animation_data.action.layers[0].strips[0].channelbags[0].fcurves:
            for kp in g.keyframe_points: kp.interpolation = 'LINEAR'
    look = Vector((0, 0, 0.55)); studio(look); o, a, q = camera((0, -9, 2), look, 85, 0.34, (0, -0.35, 0.5)); glide(o, Vector((-0.7, -9.6, 2.0)), Vector((0.4, -8.4, 1.8)), F); return o
SHOTS = {'hero': hero, 'old': old, 'sweep': sweep, 'pop': pop, 'wash': wash}
SHOTS.update({'blister': hero, 'capsules': sweep, 'lather': wash, 'usedbar': old})
def build(s):
    if 'shot' not in s: s = {**s, 'shot': s['form']}
    bpy.ops.wm.read_factory_settings(use_empty=True); sc = bpy.context.scene; F = int(s.get('frames', 90)); sc.frame_start, sc.frame_end = 1, F
    d = T('dark'); d.link(d('BsdfPrincipled', Base_Color=(0.004, 0.004, 0.004, 1), Roughness=0.6).outputs[0], d.o.inputs[0]); M = dict(soap=soap(tuple(s['color'])) if s.get('color') else soap(), pvc=clear(), water=water(), foil=foil(), stone=stone(), lather=lather(), cream=cream(), dark=d.m)
    bpy.ops.mesh.primitive_plane_add(size=60); f = bpy.context.object; f.data.materials.append(M['stone']); f.name = 'floor'
    r2 = random.Random(9); balls('beads', [Matrix.Translation((r2.uniform(-4, 4), r2.uniform(-6, 3), q * .1)) @ Matrix.Diagonal((q * r2.uniform(.9, 1.4), q, q * 0.5, 1)) for q in [0.012 + 0.075 * r2.random() ** 3 for _ in range(500)]], M['water'], 20, 10); SHOTS[s['shot']](M, F)
    return finish(sc, s, F)
def finish(sc, s, F):
    """Camera quality shared by every shot."""
    k = sc.camera.data; k.lens *= float(s.get('zoom', 1)); k.shift_y = -float(s.get('raise', 0))  # raise lifts the product to leave room for words under it
    r = sc.render; r.engine = 'CYCLES'; r.resolution_x, r.resolution_y, r.resolution_percentage = int(s.get('w', 1080)), int(s.get('h', 1920)), 100; r.use_motion_blur = F > 1; r.motion_blur_shutter = 0.5; r.threads_mode = 'FIXED'; r.threads = cores(); r.use_persistent_data = True
    y = sc.cycles; y.samples = int(s.get('samples', 96)); y.use_denoising = True; y.use_adaptive_sampling = True; y.adaptive_threshold = 0.02; y.max_bounces = 18; y.transmission_bounces = 14; y.transparent_max_bounces = 32; y.glossy_bounces = 8; y.caustics_reflective = True; y.caustics_refractive = True; y.blur_glossy = 0.6; y.sample_clamp_indirect = 6
    sc.view_settings.view_transform = 'AgX'; sc.view_settings.look = s.get('look', 'AgX - Punchy'); sc.view_settings.exposure = float(s.get('exposure', 0.4)); r.image_settings.file_format = 'PNG'; return sc
if __name__ == '__main__':
    s = json.load(open(sys.argv[1])); out = sys.argv[2]; os.makedirs(out, exist_ok=True); import time; t0 = time.time(); sc = build(s); print('Saved: set built in', round(time.time() - t0, 1), flush=True)
    for f in (s.get('only') or range(1, int(s['frames']) + 1, int(s.get('step', 1)))):
        p = os.path.join(out, f'{f:04d}.png')
        if os.path.exists(p): continue
        sc.frame_set(f); sc.render.filepath = p + '.tmp.png'; bpy.ops.render.render(write_still=True); os.replace(p + '.tmp.png', p); print('frame', f, flush=True)
