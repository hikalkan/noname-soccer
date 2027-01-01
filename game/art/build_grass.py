"""Models a 0.6 m tile of real grass blades and renders seamless albedo / normal maps from above."""
import bpy, os, math, numpy as np
HERE = os.path.dirname(os.path.abspath(__file__)); CACHE = os.path.join(HERE, 'cache')
bpy.ops.wm.read_factory_settings(use_empty=True)
SC = bpy.context.scene
T = 0.6; N = 26000; rng = np.random.default_rng(4)
x, y = rng.random(N) * T, rng.random(N) * T
az = rng.random(N) * 2 * np.pi; lean = np.abs(rng.normal(0.55, 0.28, N)); h = rng.normal(0.030, 0.005, N); w = rng.normal(0.0021, 0.0004, N)
V, Fc, C = [], [], []
tone = rng.random(N)
seg = 4; b = 0
for i in range(N):
    dx, dy = math.cos(az[i]), math.sin(az[i]); sx, sy = -dy, dx
    dry = tone[i] > .965
    base = np.array((.30, .27, .10)) if dry else np.array((.075, .185, .030)) * (0.62 + .8 * rng.random()) + np.array((.035, .02, 0)) * rng.random()
    for ox in ((-T, 0, T) if x[i] < .06 or x[i] > T - .06 else (0,)):
        for oy in ((-T, 0, T) if y[i] < .06 or y[i] > T - .06 else (0,)):
            px, py, pz = x[i] + ox, y[i] + oy, 0.
            a = .12
            for k in range(seg + 1):
                ww = w[i] * (1 - (k / seg) ** 2 * .92)
                V += [(px - sx * ww, py - sy * ww, pz), (px + sx * ww, py + sy * ww, pz + ww * .5)]
                sh = .22 + .78 * k / seg
                C += [(*(base * sh), 1)] * 2
                st = h[i] / seg; px += dx * math.sin(a) * st; py += dy * math.sin(a) * st; pz += math.cos(a) * st; a += lean[i] * .62
            for k in range(seg): q = b + k * 2; Fc.append((q, q + 1, q + 3, q + 2))
            b += 2 * (seg + 1)
me = bpy.data.meshes.new('g'); me.from_pydata(V, [], Fc); me.shade_smooth()
at = me.color_attributes.new('Col', 'FLOAT_COLOR', 'POINT'); at.data.foreach_set('color', np.array(C, np.float32).ravel())
o = bpy.data.objects.new('g', me); SC.collection.objects.link(o)
gp = bpy.data.meshes.new('s'); gp.from_pydata([(-1, -1, 0), (2, -1, 0), (2, 2, 0), (-1, 2, 0)], [], [(0, 1, 2, 3)]); so = bpy.data.objects.new('s', gp); SC.collection.objects.link(so)
def emit(kind):
    m = bpy.data.materials.new(kind); m.use_nodes = True; nt = m.node_tree; nt.nodes.clear()
    out = nt.nodes.new('ShaderNodeOutputMaterial')
    if kind == 'alb':
        vc = nt.nodes.new('ShaderNodeVertexColor'); vc.layer_name = 'Col'; d = nt.nodes.new('ShaderNodeBsdfDiffuse'); nt.links.new(vc.outputs[0], d.inputs[0]); nt.links.new(d.outputs[0], out.inputs[0])
    else:
        e = nt.nodes.new('ShaderNodeEmission'); g = nt.nodes.new('ShaderNodeNewGeometry'); mm = nt.nodes.new('ShaderNodeVectorMath'); mm.operation = 'MULTIPLY_ADD'
        bf = nt.nodes.new('ShaderNodeVectorMath'); bf.operation = 'ABSOLUTE'
        mm.inputs[1].default_value = (.5, .5, .5); mm.inputs[2].default_value = (.5, .5, .5); nt.links.new(g.outputs['Normal'], mm.inputs[0]); nt.links.new(mm.outputs[0], e.inputs[0]); nt.links.new(e.outputs[0], out.inputs[0])
    return m
SC.render.engine = 'CYCLES'; pr = bpy.context.preferences.addons['cycles'].preferences; pr.compute_device_type = 'OPTIX'; pr.get_devices()
for d in pr.devices: d.use = d.type == 'OPTIX'
SC.cycles.device = 'GPU'
wd = bpy.data.worlds.new('w'); SC.world = wd; wd.use_nodes = True; wd.node_tree.nodes['Background'].inputs[0].default_value = (1, 1, 1, 1)
cam = bpy.data.objects.new('c', bpy.data.cameras.new('c')); cam.data.type = 'ORTHO'; cam.data.ortho_scale = T; cam.location = (T / 2, T / 2, 1); SC.collection.objects.link(cam); SC.camera = cam
SC.render.resolution_x = SC.render.resolution_y = 1024; SC.view_settings.view_transform = 'Raw'
SC.render.image_settings.file_format = 'PNG'
for k, sm in (('alb', 96), ('nrm', 24)):
    m = emit(k); me.materials.clear(); me.materials.append(m)
    sm_ = bpy.data.materials.new('soil'); sm_.use_nodes = True; sm_.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (.020, .024, .010, 1); gp.materials.clear(); gp.materials.append(sm_ if k == 'alb' else m)
    SC.cycles.samples = sm; SC.render.filepath = os.path.join(CACHE, f'grass_{k}.png'); bpy.ops.render.render(write_still=True)
