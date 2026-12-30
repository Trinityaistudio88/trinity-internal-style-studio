"""Films a product shot with Blender's Cycles renderer. Free, local, no account.
Usage: python film.py spec.json out_dir            renders the frames of one shot
The spec names a form, a material, a set, a camera move and a length. Nothing in it can run code."""
import bpy, json, math, random, sys, os
from mathutils import Euler, Matrix, Vector

ORANGE = (1.0, 0.145, 0.0)            # #FF6A00 in linear light
FORMS = ['bar', 'beads', 'bracelet', 'morph', 'bottle', 'jar', 'tube', 'box', 'drop', 'candle', 'sphere', 'cup']
MATERIALS = ['soap', 'glass', 'matte', 'metal', 'wax', 'ceramic', 'liquid', 'paper']
SETS = ['stone', 'halo', 'void']
FRAMES = ['wide', 'close', 'macro']
MOVES = ['push', 'orbit', 'slide', 'rise', 'pull', 'still']

def mat(kind, color=None):
    m = bpy.data.materials.new(kind); m.use_nodes = True; b = m.node_tree.nodes['Principled BSDF']; i = b.inputs
    def put(**k):
        for n, v in k.items():
            n = n.replace('_', ' ')
            if n in i: i[n].default_value = v
    c = (*(color or (0.95, 0.24, 0.025)), 1)
    if kind == 'soap': put(Base_Color=c, Subsurface_Weight=0.35, Subsurface_Radius=(0.6, 0.14, 0.03), Subsurface_Scale=0.4, Roughness=0.16, IOR=1.44, Transmission_Weight=0.78, Coat_Weight=0.5, Coat_Roughness=0.08)
    if kind == 'glass': put(Base_Color=(*(color or (1, 0.93, 0.86)), 1), Transmission_Weight=1, Roughness=0.02, IOR=1.47)
    if kind == 'liquid': put(Base_Color=c, Transmission_Weight=1, Roughness=0.03, IOR=1.36)
    if kind == 'water': put(Base_Color=(1, 1, 1, 1), Transmission_Weight=1, Roughness=0.0, IOR=1.333)
    if kind == 'matte': put(Base_Color=(*(color or (0.012, 0.011, 0.011)), 1), Roughness=0.42, Coat_Weight=0.25, Coat_Roughness=0.25)
    if kind == 'metal': put(Base_Color=(*(color or (0.9, 0.55, 0.32)), 1), Metallic=1, Roughness=0.2)
    if kind == 'wax': put(Base_Color=(*(color or (0.85, 0.72, 0.55)), 1), Subsurface_Weight=1, Subsurface_Radius=(0.6, 0.3, 0.15), Subsurface_Scale=0.3, Roughness=0.5)
    if kind == 'ceramic': put(Base_Color=(*(color or (0.75, 0.72, 0.67)), 1), Roughness=0.3, Coat_Weight=0.6)
    if kind == 'paper': put(Base_Color=(*(color or (0.7, 0.66, 0.58)), 1), Roughness=0.85)
    if kind == 'stone':
        put(Base_Color=(0.012, 0.0115, 0.011, 1), Roughness=0.3)
        t = m.node_tree; n = t.nodes.new('ShaderNodeTexNoise'); n.inputs['Scale'].default_value = 3.2; n.inputs['Detail'].default_value = 9
        r = t.nodes.new('ShaderNodeValToRGB'); r.color_ramp.elements[0].position = 0.42; r.color_ramp.elements[0].color = (0.06, 0.06, 0.06, 1); r.color_ramp.elements[1].position = 0.62; r.color_ramp.elements[1].color = (0.55, 0.55, 0.55, 1)
        u = t.nodes.new('ShaderNodeBump'); u.inputs['Strength'].default_value = 0.12
        t.links.new(n.outputs[0], r.inputs[0]); t.links.new(r.outputs[0], i['Roughness']); t.links.new(n.outputs[0], u.inputs['Height']); t.links.new(u.outputs[0], i['Normal'])
    return m
def glow(strength, color=ORANGE):
    m = bpy.data.materials.new('glow'); m.use_nodes = True; t = m.node_tree; t.nodes.clear(); e = t.nodes.new('ShaderNodeEmission'); e.inputs[0].default_value = (*color, 1); e.inputs[1].default_value = strength; t.links.new(e.outputs[0], t.nodes.new('ShaderNodeOutputMaterial').inputs[0]); return m
def finish(o, m, bevel=0, sub=0):
    o.data.materials.clear(); o.data.materials.append(m)
    if bevel: k = o.modifiers.new('b', 'BEVEL'); k.width = bevel; k.segments = 6
    if sub: k = o.modifiers.new('s', 'SUBSURF'); k.levels = k.render_levels = sub
    for p in o.data.polygons: p.use_smooth = True
    return o
def cube(size, m, at=(0, 0, 0), bevel=0.1):
    bpy.ops.mesh.primitive_cube_add(size=1, location=at); o = bpy.context.object; o.scale = size; bpy.ops.object.transform_apply(location=False, rotation=False, scale=True); return finish(o, m, bevel)
def ball(r, m, at=(0, 0, 0), seg=32):
    bpy.ops.mesh.primitive_uv_sphere_add(radius=r, location=at, segments=seg, ring_count=seg // 2); return finish(bpy.context.object, m)
def lathe(profile, m, at=(0, 0, 0)):
    """Turns a side profile of (radius, height) points into a round object."""
    n = 96; v = [(r * math.cos(a), r * math.sin(a), z) for r, z in profile for a in [2 * math.pi * k / n for k in range(n)]]
    f = [(i * n + k, i * n + (k + 1) % n, (i + 1) * n + (k + 1) % n, (i + 1) * n + k) for i in range(len(profile) - 1) for k in range(n)]
    me = bpy.data.meshes.new('lathe'); me.from_pydata(v, [], f); o = bpy.data.objects.new('lathe', me); bpy.context.collection.objects.link(o); o.location = at; return finish(o, m)
def ring_beads(n, R, z, m, upright=False):
    out = []
    for k in range(n):
        a = 2 * math.pi * k / n; w = 2 * math.pi * R / n * 0.95; o = cube((w, 0.36, 0.62), m, bevel=0.1)
        o.location = (R * math.cos(a), 0, z + R * math.sin(a)) if upright else (R * math.cos(a), R * math.sin(a), z)
        o.rotation_euler = Euler((0, -(a + math.pi / 2), 0)) if upright else Euler((0, 0, a + math.pi / 2)); out.append(o)
    return out
def droplets(on, n, m, seed=3, size=(0.018, 0.085)):
    """Water beads scattered on the surface of an object."""
    rnd = random.Random(seed); dg = bpy.context.evaluated_depsgraph_get(); ev = on.evaluated_get(dg); me = ev.to_mesh(); ps = [p for p in me.polygons if p.area > 1e-6]; ws = [p.area for p in ps]
    for p in rnd.choices(ps, ws, k=n):
        vs = [me.vertices[i].co for i in p.vertices]; w = [rnd.random() for _ in vs]; t = sum(w); co = sum((v * (x / t) for v, x in zip(vs, w)), Vector()); r = size[0] + (size[1] - size[0]) * rnd.random() ** 2.2
        o = ball(r, m, seg=20); o.scale = (1, 1, 0.55); o.rotation_mode = 'QUATERNION'; o.rotation_quaternion = p.normal.to_track_quat('Z', 'Y'); o.location = co + p.normal * r * 0.1; o.parent = on
    ev.to_mesh_clear()

def backdrop(z, power, a):
    """A warm haze far behind the subject, so black never looks empty."""
    m = bpy.data.materials.new('haze'); m.use_nodes = True; t = m.node_tree; t.nodes.clear(); N = t.nodes.new; co, mp, g, rp, e = N('ShaderNodeTexCoord'), N('ShaderNodeMapping'), N('ShaderNodeTexGradient'), N('ShaderNodeValToRGB'), N('ShaderNodeEmission'); g.gradient_type = 'SPHERICAL'; mp.inputs['Scale'].default_value = (0.16, 0.13, 0.16)
    rp.color_ramp.elements[0].color = (0, 0, 0, 1); rp.color_ramp.elements[1].color = (0.5, 0.085, 0.006, 1); k = rp.color_ramp.elements.new(0.5); k.color = (0.07, 0.01, 0.001, 1); e.inputs[1].default_value = power
    for p, q in [(co.outputs['Object'], mp.inputs[0]), (mp.outputs[0], g.inputs[0]), (g.outputs[0], rp.inputs[0]), (rp.outputs[0], e.inputs[0]), (e.outputs[0], N('ShaderNodeOutputMaterial').inputs[0])]: t.links.new(p, q)
    bpy.ops.mesh.primitive_plane_add(size=40, location=(-11 * math.sin(a), 11 * math.cos(a), z), rotation=(math.pi / 2, 0, a)); finish(bpy.context.object, m)

def form(kind, m, frames, wet, lift=0):
    """Returns the subject objects and the point the camera looks at."""
    water = mat('water') if wet else None; o = []
    if kind == 'bar':
        o = [cube((2.5, 1.5, 0.78), m, (0, 0, 0.39), 0.24)]
        if wet: droplets(o[0], wet, water)
        return o, Vector((0, 0, 0.4))
    if kind in ('beads', 'bracelet'):
        o = ring_beads(14, 1.35, 0.27, m) if kind == 'beads' else ring_beads(14, 1.35, 1.62 + lift, m, True)
        if wet: [droplets(x, max(1, wet // 14), water, k, (0.015, 0.05)) for k, x in enumerate(o)]
        return o, Vector((0, 0, 0.27 if kind == 'beads' else 1.62 + lift))
    if kind == 'morph':
        o = ring_beads(14, 1.35, 1.62 + lift, m, True); rnd = random.Random(5)
        for k, x in enumerate(o):
            end, er = x.location.copy(), x.rotation_euler.copy(); start = Vector(((k % 7 - 3) * 0.6, (k // 7 - 0.5) * 0.4, 0.8)); mid = start.lerp(end, 0.5) + Vector((rnd.uniform(-.5, .5), rnd.uniform(-1.1, .2), rnd.uniform(.1, .9))); d = int(k * frames * 0.012)
            for f, p, r in [(1 + int(frames * .1) + d, start, Euler((0, 0, 0))), (int(frames * .42) + d, mid, Euler((rnd.uniform(-2, 2), rnd.uniform(-2, 2), rnd.uniform(-2, 2)))), (int(frames * .74) + d, end, er)]:
                x.location, x.rotation_euler = p, r; x.keyframe_insert('location', frame=f); x.keyframe_insert('rotation_euler', frame=f)
        return o, Vector((0, 0, 1.3))
    if kind == 'sphere': o = [ball(0.9, m, (0, 0, 0.9), 96)]
    if kind == 'box': o = [cube((1.5, 0.7, 2.1), m, (0, 0, 1.05), 0.03)]
    if kind == 'drop': o = [lathe([(0.001, 2.2), (0.06, 2.0), (0.2, 1.7), (0.48, 1.25), (0.7, 0.8), (0.68, 0.45), (0.45, 0.14), (0.001, 0.02)], m)]
    if kind == 'candle': o = [lathe([(0.001, 0), (0.7, 0), (0.75, 0.05), (0.75, 1.5), (0.7, 1.56), (0.3, 1.5), (0.001, 1.48)], m), lathe([(0.02, 1.4), (0.02, 1.8), (0.001, 1.81)], mat('matte')), lathe([(0.001, 1.75), (0.08, 1.88), (0.07, 2.0), (0.001, 2.3)], glow(18, (1, .35, .06)))]
    if kind == 'jar': o = [lathe([(0.001, 0), (0.85, 0), (0.95, 0.1), (0.95, 0.85), (0.88, 0.95), (0.8, 0.97), (0.8, 0.2), (0.001, 0.18)], m), lathe([(0.001, 1.42), (0.86, 1.42), (0.92, 1.36), (0.92, 0.99), (0.001, 0.99)], mat('matte'))]
    if kind == 'bottle': o = [lathe([(0.001, 0), (0.6, 0), (0.68, 0.08), (0.68, 1.6), (0.55, 1.85), (0.26, 2.0), (0.24, 2.15), (0.001, 2.15)], m), lathe([(0.001, 2.75), (0.3, 2.75), (0.33, 2.7), (0.33, 2.15), (0.001, 2.15)], mat('matte'))]
    if kind == 'tube':
        n = 64; v = []; hs = [(0.55, 0.62, 0.62), (0.7, 0.66, 0.66), (1.6, 0.68, 0.5), (2.5, 0.74, 0.18), (2.75, 0.76, 0.03), (2.95, 0.76, 0.025)]
        for z, a, b in hs: v += [(a * math.cos(2 * math.pi * k / n), b * math.sin(2 * math.pi * k / n), z) for k in range(n)]
        me = bpy.data.meshes.new('tube'); me.from_pydata(v, [], [(i * n + k, i * n + (k + 1) % n, (i + 1) * n + (k + 1) % n, (i + 1) * n + k) for i in range(len(hs) - 1) for k in range(n)]); t = bpy.data.objects.new('tube', me); bpy.context.collection.objects.link(t); o = [finish(t, m, sub=2), lathe([(0.001, 0), (0.42, 0), (0.45, 0.03), (0.45, 0.5), (0.6, 0.56), (0.001, 0.56)], mat('metal'))]
    if kind == 'cup': o = [lathe([(0.001, 0), (0.42, 0), (0.6, 0.12), (0.78, 0.7), (0.82, 1.15), (0.78, 1.16), (0.73, 0.7), (0.55, 0.18), (0.001, 0.14)], m), lathe([(0.001, 0.9), (0.765, 0.9)], mat('liquid', (0.09, 0.022, 0.006)))]
    if wet: droplets(o[0], wet, water)
    top = max((x.matrix_world @ Vector(c)).z for x in o for c in x.bound_box); return o, Vector((0, 0, top * 0.5))

def area(at, look, size, power, color, name='light'):
    d = bpy.data.lights.new(name, 'AREA'); d.energy, d.color, d.size = power, color, size; o = bpy.data.objects.new(name, d); bpy.context.collection.objects.link(o); o.location = at; o.rotation_euler = (Vector(look) - Vector(at)).to_track_quat('-Z', 'Y').to_euler(); return o
def cores():
    """The processor share this container may really use. More threads than that only wait for each other."""
    n = len(os.sched_getaffinity(0))
    try: q, t = open('/sys/fs/cgroup/cpu.max').read().split(); n = n if q == 'max' else min(n, max(1, round(int(q) / int(t))))
    except (OSError, ValueError): pass
    return n
def build(s):
    bpy.ops.wm.read_factory_settings(use_empty=True); sc = bpy.context.scene; F = int(s['frames']); sc.frame_start, sc.frame_end = 1, F
    w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (0.004, 0.003, 0.0025, 1)
    m = mat(s.get('material', 'soap'), s.get('color')); subj, look = form(s['form'], m, F, int(s.get('wet', 0)), float(s.get('lift', 0))); st = s.get('set', 'stone')
    floor = ''
    if st in ('stone', 'halo'): bpy.ops.mesh.primitive_plane_add(size=60); floor = finish(bpy.context.object, mat('stone')).name
    if s.get('haze', 1): backdrop(look.z + 0.6, float(s.get('haze', 1)) * 0.22, math.radians(float(s.get('angle', -20))) * 0.8)
    if st == 'halo':
        bpy.ops.mesh.primitive_torus_add(major_radius=2.05, minor_radius=0.03, major_segments=160, location=(0, 1.9, look.z + 0.1), rotation=(math.pi / 2, 0, 0)); finish(bpy.context.object, glow(2.6, (1, 0.15, 0.004)))
    if s.get('bubbles'):
        rnd = random.Random(8); g = mat('glass', (1, 1, 1)); g.node_tree.nodes['Principled BSDF'].inputs['IOR'].default_value = 1.08
        for _ in range(int(s['bubbles'])):
            r = rnd.uniform(.01, .042); x, y, z = rnd.uniform(-2, 2), rnd.uniform(-1.2, .8), look.z + rnd.uniform(-2.2, 1.8); b = ball(r, g, (x, y, z), 24); b.keyframe_insert('location', frame=1); b.location = (x + rnd.uniform(-.2, .2), y, z + rnd.uniform(.5, 1.2)); b.keyframe_insert('location', frame=F)
    k = float(s.get('light', 1)); area((2.6, 3.6, look.z + 2.2), look, 1.6, 620 * k, (1, 0.42, 0.13), 'rim'); area((-3.4, 1.2, look.z + 1.4), look, 1.1, 240 * k, (1, 0.62, 0.34), 'side'); key = area((-1.6, -3.2, look.z + 3.6), look, 1.8, 130 * k, (1, 0.86, 0.72), 'key')
    # The warm lights touch only the subject, so the floor never shows their square shapes.
    only = bpy.data.collections.new('subject'); [only.objects.link(x) for x in bpy.data.objects if x.type == 'MESH' and x.name != floor and not (x.data.materials and x.data.materials[0].name.startswith(('haze', 'glow')))]
    for l in bpy.data.objects:
        if l.type == 'LIGHT': l.light_linking.receiver_collection = only
    area((0.5, 5, 4.5), (0, 0.5, 0), 5, 160 * k, (1, 0.45, 0.16), 'pool').visible_glossy = False
    if s.get('sweep'): key.data.energy *= 1.6; key.location.x = -5; key.keyframe_insert('location', frame=1); key.location.x = 4; key.keyframe_insert('location', frame=F)
    cd = bpy.data.cameras.new('cam'); cam = bpy.data.objects.new('cam', cd); bpy.context.collection.objects.link(cam); sc.camera = cam; cd.lens = float(s.get('lens', 70)); aim = bpy.data.objects.new('aim', None); bpy.context.collection.objects.link(aim); aim.location = look + Vector(s.get('aim', (0, 0, 0)))
    c = cam.constraints.new('TRACK_TO'); c.target = aim; c.track_axis, c.up_axis = 'TRACK_NEGATIVE_Z', 'UP_Y'; cd.dof.use_dof = True; cd.dof.focus_object = aim; cd.dof.aperture_fstop = float(s.get('fstop', 2.8)) / 10
    # Without a set distance the camera stands where the whole subject fits, then steps in for close and macro shots.
    if 'distance' not in s:
        bpy.context.view_layer.update(); cs = [x.matrix_world @ Vector(q) for x in subj for q in x.bound_box]; W = max(max(c.x for c in cs) - min(c.x for c in cs), max(c.y for c in cs) - min(c.y for c in cs)); T = max(c.z for c in cs) - min(c.z for c in cs)
        if s['form'] == 'morph': W, T = 3.4, 3.4
        s['distance'] = max(W * 1.4 / 0.288, T * 1.75 / 0.514) * {'wide': 1, 'close': 0.68, 'macro': 0.46}[s.get('frame', 'wide')] * cd.lens / 70
    D, H, A = float(s['distance']), float(s.get('height', 1.6)), math.radians(float(s.get('angle', -20))); mv = s.get('move', 'push')
    def pos(a, d, h, x=0): return Vector((d * math.sin(a) + x, -d * math.cos(a), look.z + h))
    a, b = {'push': (pos(A, D * 1.18, H), pos(A * .6, D * .86, H * .8)), 'pull': (pos(A, D * .7, H * .6), pos(A * .7, D * 1.15, H)), 'slide': (pos(A, D, H, -.9), pos(A, D, H, .9)), 'rise': (pos(A, D, H * .1), pos(A, D, H * 1.5)), 'still': (pos(A, D, H), pos(A, D * .985, H)), 'orbit': (None, None)}[mv]
    if mv == 'orbit':
        for q in range(9): cam.location = pos(A + math.radians(float(s.get('sweepAngle', 50))) * q / 8, D, H); cam.keyframe_insert('location', frame=1 + (F - 1) * q / 8)
    else: cam.location = a; cam.keyframe_insert('location', frame=1); cam.location = b; cam.keyframe_insert('location', frame=F)
    if s.get('turn'):
        e = bpy.data.objects.new('turn', None); bpy.context.collection.objects.link(e); e.location = look
        for x in subj: x.parent = e; x.matrix_parent_inverse = Matrix.Translation(-look)
        e.keyframe_insert('rotation_euler', frame=1); e.rotation_euler = (0, 0, math.radians(float(s['turn']))); e.keyframe_insert('rotation_euler', frame=F)
    r = sc.render; r.engine = 'CYCLES'; r.resolution_x, r.resolution_y, r.resolution_percentage = int(s.get('w', 720)), int(s.get('h', 1280)), 100; r.fps = 24; r.use_motion_blur = bool(s.get('blur', True)); r.motion_blur_shutter = 0.5
    r.threads_mode = 'FIXED'; r.threads = cores()
    y = sc.cycles; y.samples = int(s.get('samples', 48)); y.use_denoising = True; y.use_adaptive_sampling = True; y.adaptive_threshold = 0.03; y.max_bounces = 10; y.transmission_bounces = 8; y.transparent_max_bounces = 8; y.caustics_reflective = False; y.caustics_refractive = False; y.sample_clamp_indirect = 4; r.use_persistent_data = True
    sc.view_settings.view_transform = 'Standard'; sc.view_settings.exposure = float(s.get('exposure', 0)); r.image_settings.file_format = 'PNG'
    return sc

if __name__ == '__main__':
    s = json.load(open(sys.argv[1])); out = sys.argv[2]; os.makedirs(out, exist_ok=True)
    for k, ok in [('form', FORMS), ('material', MATERIALS), ('set', SETS), ('move', MOVES), ('frame', FRAMES)]:
        if s.get(k) and s[k] not in ok: sys.exit(f'{k} must be one of: ' + ', '.join(ok))
    if not 1 <= int(s['frames']) <= 240: sys.exit('A shot has 1 to 240 frames')
    sc = build(s); step = int(s.get('step', 1))
    for f in (s.get('only') or range(1, int(s['frames']) + 1, step)):
        p = os.path.join(out, f'{f:04d}.png')
        if os.path.exists(p): continue
        sc.frame_set(f); sc.render.filepath = p + '.tmp.png'; bpy.ops.render.render(write_still=True); os.replace(p + '.tmp.png', p); print('frame', f, flush=True)
