"""Piezas comunes para construir escenarios en Blender 5.3: materiales, mallas, cortes, acabado y exportacion.
Uso de cada escenario: python3 <escenario>.py -- <carpeta de texturas> <salida.glb> <salida.blend>"""
import bpy, bmesh, math, os, random, sys
from mathutils import Vector, Matrix, noise
TEX, OUT_GLB, OUT_BLEND = sys.argv[-3:]
FACHADA, LADRILLO, VENTANA, METAL, ESCOMBRO, NEON, ASFALTO, ACERA, FONDO, CHAPA, PINTURA, HORMIGON, CHARCO, ROCA, NIEVE, TABLON, CORTEZA, PINO, ARENA, PAJA, HIERBA, SURCO, BASALTO = range(23)
POLVO = (.62, .6, .6, 1.)                                    # tinte de los escombros; cada escenario puede cambiarlo
TILE = {FACHADA: 2.6, LADRILLO: 1.15, METAL: 2.4, ESCOMBRO: 1.7, NEON: 1, ASFALTO: 9.0, ACERA: 2.0, CHAPA: 1.6, PINTURA: 2.2, HORMIGON: 7.0, CHARCO: 1, ROCA: 4.5, NIEVE: 5.0, TABLON: 2.2, CORTEZA: 1.2, PINO: 1, ARENA: 7.0, PAJA: 1.8, HIERBA: 5.0, SURCO: 6.0, BASALTO: 9.0}
MATS = [None]*23

def preparar(materiales):
    """Escena vacia y solo los materiales que usa el escenario: {id: argumentos de material()}."""
    bpy.ops.wm.read_factory_settings(use_empty=True)
    for i, a in materiales.items(): MATS[i] = material(*a)

# ---------- materiales ----------
def img(name, data=False):
    i = bpy.data.images.load(os.path.join(TEX, name), check_existing=True)
    if data: i.colorspace_settings.name = 'Non-Color'
    return i
def material(name, tex=None, rough=.8, metal=0., emis=None, nstr=1., small=512, brillo=1.):
    m = bpy.data.materials.new(name); m.use_backface_culling = True
    nt = m.node_tree; b = next(n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED'); L = nt.links.new
    b.inputs['Roughness'].default_value = rough; b.inputs['Metallic'].default_value = metal
    vc = nt.nodes.new('ShaderNodeVertexColor'); vc.layer_name = 'Color'
    if tex:
        def node(f, data):
            n = nt.nodes.new('ShaderNodeTexImage'); n.image = img(f, data); return n
        if emis: c = node(f'{tex}_color.png', False)
        else:
            c = node(f'{tex}_Diffuse.jpg', False)
            a = node(f'{tex}_arm.jpg', True)
            if a.image.size[0] > small: a.image.scale(small, small)
            s = nt.nodes.new('ShaderNodeSeparateColor'); L(a.outputs[0], s.inputs[0]); L(s.outputs[1], b.inputs['Roughness'])
            if metal: L(s.outputs[2], b.inputs['Metallic'])
            n = node(f'{tex}_nor_gl.jpg', True); nm = nt.nodes.new('ShaderNodeNormalMap'); nm.inputs[0].default_value = nstr
            L(n.outputs[0], nm.inputs[1]); L(nm.outputs[0], b.inputs['Normal'])
        mx = nt.nodes.new('ShaderNodeMix'); mx.data_type = 'RGBA'; mx.blend_type = 'MULTIPLY'; mx.inputs[0].default_value = 1
        L(c.outputs[0], mx.inputs[6]); L(vc.outputs[0], mx.inputs[7]); L(mx.outputs[2], b.inputs['Base Color'])
    else: L(vc.outputs[0], b.inputs['Base Color'])
    if emis:
        e = nt.nodes.new('ShaderNodeTexImage'); e.image = img(f'{tex}_emision.png')
        L(e.outputs[0], b.inputs['Emission Color']); b.inputs['Emission Strength'].default_value = brillo
    return m

# ---------- geometria ----------
def rgb(*c): return (*c, 1.)
def shade(c, k): return (c[0]*k, c[1]*k, c[2]*k, 1.)
GRIS, OSCURO, OXIDO, NEGRO = rgb(.6, .6, .7), rgb(.1, .1, .12), rgb(.42, .2, .11), rgb(.05, .055, .065)
CORTE = {METAL: OXIDO}                                      # color de las caras que deja un corte, por material

class Malla:
    """bmesh con capas de color y uv; `solido` se corta con booleanos y `vidrio` se quita ventana a ventana."""
    def __init__(s):
        s.bm = bmesh.new(); s.col = s.bm.loops.layers.float_color.new('Color'); s.uv = s.bm.loops.layers.uv.new('UVMap')
    def cara(s, vs, mat, c, uv=None):
        f = s.bm.faces.new(vs); f.material_index = mat
        for i, l in enumerate(f.loops):
            l[s.col] = c
            if uv: l[s.uv].uv = uv[i]
        return f
    def caja(s, a, b, mat, c, seg=1, fuera=None, M=None):
        """Caja cerrada, con `seg` tramos en su eje largo. `fuera`: normal exterior; la cara contraria sale oscura."""
        a, b = Vector(a), Vector(b); sz = b - a; k = max(range(3), key=lambda i: sz[i]); u, v = (k+1) % 3, (k+2) % 3
        rings = []
        for i in range(seg+1):
            r = []
            for du, dv in ((0, 0), (1, 0), (1, 1), (0, 1)):
                p = Vector((0, 0, 0)); p[k] = a[k] + sz[k]*i/seg; p[u] = a[u] + sz[u]*du; p[v] = a[v] + sz[v]*dv
                r.append(s.bm.verts.new(M @ p if M else p))
            rings.append(r)
        fs = [s.cara(rings[0][::-1], mat, c), s.cara(rings[-1], mat, c)]
        for r0, r1 in zip(rings, rings[1:]):
            for i in range(4): j = (i+1) % 4; fs.append(s.cara((r0[i], r0[j], r1[j], r1[i]), mat, c))
        if fuera:
            for f in fs:
                f.normal_update()
                if f.normal.dot(Vector(fuera)) < -.5:
                    for l in f.loops: l[s.col] = shade(c, .15)
        return fs
    def tubo(s, pts, r, mat, c, n=5, r1=None, tapa=True):
        prev = None; N = len(pts)
        for i, p in enumerate(pts):
            p = Vector(p); d = (Vector(pts[min(i+1, N-1)]) - Vector(pts[max(i-1, 0)])).normalized()
            x = d.orthogonal().normalized(); y = d.cross(x); rr = r if r1 is None else r + (r1-r)*i/(N-1)
            ring = [s.bm.verts.new(p + (x*math.cos(t*2*math.pi/n) + y*math.sin(t*2*math.pi/n))*rr) for t in range(n)]
            if prev:
                for t in range(n): u = (t+1) % n; s.cara((prev[t], prev[u], ring[u], ring[t]), mat, c)
            elif tapa: s.cara(ring[::-1], mat, c)
            prev = ring
        if tapa: s.cara(prev, mat, c)
    def casco(s, centro, tam, mat, c, rng, M=None, n=11):
        """Trozo irregular: envolvente convexa de puntos al azar."""
        vs = [s.bm.verts.new(Vector([rng.uniform(-.5, .5)*t for t in tam])) for _ in range(n)]
        r = bmesh.ops.convex_hull(s.bm, input=vs)
        for f in {f for v in vs if v.is_valid for f in v.link_faces}:
            f.material_index = mat
            for l in f.loops: l[s.col] = shade(c, rng.uniform(.8, 1.1))
        sobra = [v for v in vs if v.is_valid and not v.link_faces]
        T = Matrix.Translation(centro) @ (M or Matrix())
        for v in vs:
            if v.is_valid: v.co = T @ v.co
        bmesh.ops.delete(s.bm, geom=sobra, context='VERTS')

def objeto(m, name):
    me = bpy.data.meshes.new(name); m.bm.normal_update(); m.bm.to_mesh(me); m.bm.free()
    for x in MATS: me.materials.append(x)
    o = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(o); return o

def mordisco(p, r, seed, esc=(1, 1, 1), mat=ESCOMBRO):
    bm = bmesh.new(); bmesh.ops.create_icosphere(bm, subdivisions=4, radius=1); off = Vector((seed*3.7, seed*1.3, seed*2.1))
    for v in bm.verts:
        n = v.co.normalized()
        k = 1 + .34*noise.noise(n*1.7+off) + .2*noise.noise(n*4.5+off) + .1*noise.noise(n*11+off)
        v.co = Vector(p) + Vector([n[i]*r*k*esc[i] for i in range(3)])
    for f in bm.faces: f.material_index = mat
    me = bpy.data.meshes.new('corte'); bm.to_mesh(me); bm.free()
    for x in MATS: me.materials.append(x)
    o = bpy.data.objects.new('corte', me); bpy.context.scene.collection.objects.link(o); return o

def cortar(o, cutters, tope=99, minimo=.5):
    # solo pasan por el booleano las piezas que toca algun corte; el resto queda intacto y ligero
    cajas = [([min(v.co[i] for v in c.data.vertices) for i in range(3)], [max(v.co[i] for v in c.data.vertices) for i in range(3)]) for c in cutters]
    bm = bmesh.new(); bm.from_mesh(o.data); bm.verts.ensure_lookup_table(); visto = set(); fuera = []; borrar = []
    for v in bm.verts:
        if v.index in visto: continue
        isla, pila = [], [v]; visto.add(v.index)
        while pila:
            q = pila.pop(); isla.append(q)
            for e in q.link_edges:
                w = e.other_vert(q)
                if w.index not in visto: visto.add(w.index); pila.append(w)
        lo = [min(q.co[i] for q in isla) for i in range(3)]; hi = [max(q.co[i] for q in isla) for i in range(3)]
        if lo[2] > tope: borrar += isla
        elif not any(all(lo[i] <= b[i] and hi[i] >= a[i] for i in range(3)) for a, b in cajas): fuera += isla
    sep = bm.copy(); sep.verts.ensure_lookup_table(); ids = {v.index for v in fuera}
    bmesh.ops.delete(sep, geom=[v for v in sep.verts if v.index not in ids], context='VERTS'); bmesh.ops.delete(bm, geom=fuera+borrar, context='VERTS')
    resto = o.copy(); resto.data = o.data.copy(); bpy.context.scene.collection.objects.link(resto)
    bm.to_mesh(o.data); sep.to_mesh(resto.data); bm.free(); sep.free()
    for propio in (True, False):                                # a veces el booleano exacto se come la pieza entera: se repite sin use_self
        for c in cutters:
            md = o.modifiers.new('b', 'BOOLEAN'); md.operation = 'DIFFERENCE'; md.object = c; md.solver = 'EXACT'; md.use_self = propio
            md.material_mode = 'INDEX'
        dg = bpy.context.evaluated_depsgraph_get(); me = bpy.data.meshes.new_from_object(o.evaluated_get(dg)); o.modifiers.clear()
        if len(me.polygons) > minimo*len(o.data.polygons): break
    else: raise RuntimeError(f'{o.name}: el corte borro la pieza')
    old = o.data; o.data = me; bpy.data.meshes.remove(old)
    for c in cutters: d = c.data; bpy.data.objects.remove(c); bpy.data.meshes.remove(d)
    unir(o, resto)

def acabar(o, heridas, suciedad=True):
    """UV por proyeccion, hollin cerca de los cortes y suciedad a ras de suelo."""
    me = o.data; bm = bmesh.new(); bm.from_mesh(me); col = bm.loops.layers.float_color['Color']; uv = bm.loops.layers.uv['UVMap']
    bmesh.ops.dissolve_degenerate(bm, dist=.002, edges=bm.edges); bm.normal_update()
    for f in bm.faces:
        n = f.normal; k = max(range(3), key=lambda i: abs(n[i])); m = f.material_index
        propia = m in (VENTANA, FONDO) or any(q[uv].uv.length_squared for q in f.loops)   # antes del bucle, que va escribiendo la uv
        for l in f.loops:
            p = l.vert.co
            if m == ESCOMBRO: l[col] = POLVO
            if not propia:
                T = TILE[m]; l[uv].uv = ((p.y if k == 0 else p.x)/T, (p.z if k < 2 else p.y)/T)
            if m == NEON: continue
            if m in CORTE and sum(l[col][:3]) < .01: l[col] = CORTE[m]
            s = 1.
            for (c, r) in heridas: s = min(s, .13 + .87*min(1, max(0, ((p-Vector(c)).length - r*.85)/(r*.7+.35))))
            if m == ESCOMBRO: s = .45+.4*s
            g = (.72+.28*min(1, p.z/1.2) if suciedad else 1) * s * (1+.12*noise.noise(p*1.3))
            c = l[col]; l[col] = (c[0]*g, c[1]*g, c[2]*g, 1)
    bm.to_mesh(me); bm.free()
    usados = sorted({p.material_index for p in me.polygons}); idx = [p.material_index for p in me.polygons]
    me.materials.clear()
    for u in usados: me.materials.append(MATS[u])
    for p, i in zip(me.polygons, idx): p.material_index = usados.index(i)
    me.color_attributes.active_color_index = me.color_attributes.find('Color'); me.color_attributes.render_color_index = me.color_attributes.active_color_index
    return o

def unir(a, b):
    bm = bmesh.new(); bm.from_mesh(a.data); bm.from_mesh(b.data); bm.to_mesh(a.data); bm.free()
    d = b.data; bpy.data.objects.remove(b); bpy.data.meshes.remove(d)

def monticulo(m, R, Hr, seed, mat, c):
    """Cupula irregular de restos; el juego deja caminar por encima a la altura Hr."""
    n = 14; vs = {}
    for i in range(n+1):
        for a in range(20):
            r = R*1.12*i/n; t = a/20*2*math.pi; p = Vector((r*math.cos(t), r*math.sin(t), 0))
            p.z = Hr*max(0, 1-(i/n)**2.2)*(1+.3*noise.noise(p*1.1+Vector((seed, 0, 0)))) + .22*noise.noise(p*3.1) - (.12 if i == n else 0)
            vs[i, a] = m.bm.verts.new(p) if i or a == 0 else vs[0, 0]
    for i in range(n):
        for a in range(20):
            q = [vs[i, a], vs[i+1, a], vs[i+1, (a+1) % 20], vs[i, (a+1) % 20]]
            m.cara(q if i else [vs[0, 0], q[1], q[2]], mat, c)

def letrero(m, txt, M, c, tam):
    cu = bpy.data.curves.new('t', 'FONT'); cu.body = txt; cu.align_x = 'CENTER'; cu.align_y = 'CENTER'; cu.size = tam; cu.extrude = .02; cu.resolution_u = 2
    o = bpy.data.objects.new('t', cu); bpy.context.scene.collection.objects.link(o); me = bpy.data.meshes.new_from_object(o.evaluated_get(bpy.context.evaluated_depsgraph_get())); bpy.data.objects.remove(o)
    me.transform(M @ Matrix.Rotation(math.pi/2, 4, 'X')); n0 = len(m.bm.faces); m.bm.from_mesh(me); m.bm.faces.ensure_lookup_table()
    for f in m.bm.faces[n0:]:
        f.material_index = NEON
        for l in f.loops: l[m.col] = c

def varillas(o, heridas, rng, n):
    """Ferralla doblada que sale de los cortes."""
    me = o.data; caras = [p for p in me.polygons if p.material_index == ESCOMBRO and p.area > .004]
    m = Malla()
    for p in rng.sample(caras, min(n, len(caras))):
        c = p.center; h = min(heridas, key=lambda q: (c-Vector(q[0])).length); d = (Vector(h[0])-c).normalized(); d.z *= .4
        L = rng.uniform(.22, .55); j = Vector([rng.uniform(-.12, .12) for _ in range(3)])
        m.tubo([c-d*.05, c+d*L*.5+j*.4, c+d*L+j-Vector((0, 0, L*.3))], .016, METAL, OXIDO, 3)
    return objeto(m, 'r')

def exportar(SPECS):
    for i in bpy.data.images: i.pack()
    bpy.ops.export_scene.gltf(filepath=OUT_GLB, export_format='GLB', export_image_format='WEBP', export_image_quality=80, export_vertex_color='ACTIVE', export_apply=True, export_animations=False)
    for o in bpy.data.objects:                                      # en el .blend, cada edificio en su sitio y los estados en fila hacia atras
        n, _, e = o.name.rpartition('_')
        if n in SPECS: s = SPECS[n]; o.location = (s['x'], -s['z'] + 70*{'0': 0, '1': 1, '2': 2, 'escombros': 3}[e], 0)
    if OUT_BLEND: bpy.ops.wm.save_as_mainfile(filepath=OUT_BLEND, compress=True)
    INFO = {o.name: sum(len(p.vertices)-2 for p in o.data.polygons) for o in bpy.data.objects if o.data}; print(INFO, sum(INFO.values()))
