"""Construye Metropolis en Blender 5.3: 6 edificios x (entero, danado, en ruinas, escombros), suelo y ciudad de fondo.
Definir antes TEX (carpeta de texturas), OUT_GLB y OUT_BLEND, o pasarlos tras `--`.
Texturas de Poly Haven (CC0), version 1k jpg, mapas Diffuse, nor_gl y arm: concrete_wall_008, red_brick_03,
rusty_metal_02, concrete_debris, asphalt_04 y concrete_pavement."""
import bpy, bmesh, math, os, random, sys
from mathutils import Vector, Matrix, noise
if 'TEX' not in globals(): TEX, OUT_GLB, OUT_BLEND = sys.argv[-3:]

# Mismas medidas que src/game/arenas.ts (x, z del juego; Blender usa y = -z)
SPECS = {
 'rascacielos':   dict(x=0,     z=-14.5, w=5.0, d=5.0, h=12.6),
 'ladrillo':      dict(x=-16.5, z=-13.0, w=5.8, d=5.4, h=8.6),
 'cristal_alto':  dict(x=16.8,  z=-13.5, w=5.4, d=4.8, h=9.8),
 'deposito':      dict(x=-17.0, z=11.5,  w=4.0, d=4.0, h=6.2),
 'cristal_medio': dict(x=16.5,  z=11.8,  w=4.4, d=4.4, h=5.2),
 'cristal_bajo':  dict(x=-5.5,  z=-2.0,  w=3.4, d=3.4, h=3.8),
}
ASF = 'asphalt_04'
FACHADA, LADRILLO, VENTANA, METAL, ESCOMBRO, NEON, ASFALTO, ACERA, FONDO = range(9)
TILE = {FACHADA: 2.6, LADRILLO: 1.15, METAL: 2.4, ESCOMBRO: 1.7, NEON: 1, ASFALTO: 9.0, ACERA: 2.0}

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

def mordisco(p, r, seed, esc=(1, 1, 1)):
    bm = bmesh.new(); bmesh.ops.create_icosphere(bm, subdivisions=4, radius=1); off = Vector((seed*3.7, seed*1.3, seed*2.1))
    for v in bm.verts:
        n = v.co.normalized()
        k = 1 + .34*noise.noise(n*1.7+off) + .2*noise.noise(n*4.5+off) + .1*noise.noise(n*11+off)
        v.co = Vector(p) + Vector([n[i]*r*k*esc[i] for i in range(3)])
    for f in bm.faces: f.material_index = ESCOMBRO
    me = bpy.data.meshes.new('corte'); bm.to_mesh(me); bm.free()
    for x in MATS: me.materials.append(x)
    o = bpy.data.objects.new('corte', me); bpy.context.scene.collection.objects.link(o); return o

def cortar(o, cutters, tope=99):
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
    for c in cutters:
        md = o.modifiers.new('b', 'BOOLEAN'); md.operation = 'DIFFERENCE'; md.object = c; md.solver = 'EXACT'; md.use_self = True
        md.material_mode = 'INDEX'
    dg = bpy.context.evaluated_depsgraph_get(); me = bpy.data.meshes.new_from_object(o.evaluated_get(dg))
    o.modifiers.clear(); old = o.data; o.data = me; bpy.data.meshes.remove(old)
    for c in cutters: d = c.data; bpy.data.objects.remove(c); bpy.data.meshes.remove(d)
    unir(o, resto)

# ---------- edificio por plantas ----------
LADOS = [((0, -1), (1, 0)), ((1, 0), (0, 1)), ((0, 1), (-1, 0)), ((-1, 0), (0, -1))]   # normal, tangente

def edificio(st, rng):
    """Devuelve (solidos, ventanas). Cada ventana: 4 esquinas, normal."""
    S = Malla(); V = []; W, D, H = st['w'], st['d'], st['h']; z0 = 0; fh = st['fh']
    muro, cm, cp = st['muro'], st['cm'], st['cp']
    for si, (top, inset) in enumerate(st['tramos']):
        w, d = W*inset, D*inset; nf = max(1, round((top-z0)/fh)); h = (top-z0)/nf
        for f in range(nf+1):                                  # forjados
            z = z0+f*h; last = f == nf
            S.caja((-w/2+.1, -d/2+.1, z-.05), (w/2-.1, d/2-.1, z+.05 if not last else z+.06), FACHADA, shade(GRIS, .55) if last else OSCURO)
        S.caja((-w*.2, -d*.2, z0+.06), (w*.2, d*.2, top-.06), FACHADA, shade(OSCURO, .9), seg=nf)
        for (nx, ny), (tx, ty) in LADOS:
            L = w if nx == 0 else d; E = d/2 if nx == 0 else w/2
            nb = max(2, round(L/st['bay'])); bw = L/nb
            def P(t, e, z): return (tx*t+nx*e, ty*t+ny*e, z)
            def C(t0, t1, e0, e1, a, b, mat, c, seg=1):
                p, q = P(t0, e0, a), P(t1, e1, b)
                S.caja([min(i, j) for i, j in zip(p, q)], [max(i, j) for i, j in zip(p, q)], mat, c, seg, (nx, ny, 0))
            for i in range(nb+1):                              # pilares
                gr = i % st['cada'] == 0 or i == nb; pw = st['pw'] if gr else st['pw']*.45; t = -L/2+i*bw
                t = min(max(t, -L/2+pw/2), L/2-pw/2)
                C(t-pw/2, t+pw/2, E-.14, E+(st['rel'] if gr else .0), z0+(.0 if si == 0 else .06), top-.02, muro if gr else st['mfino'], shade(cp, rng.uniform(.93, 1.04)), nf)
            for f in range(nf):
                a = z0+f*h; planta0 = si == 0 and f == 0
                sill = h*(.1 if planta0 else st['ante']); dint = h*st['dintel']
                k = rng.uniform(.93, 1.05)
                C(-L/2+.02, L/2-.02, E-.12, E-.03, a, a+sill, muro, shade(cm, k), nb)
                C(-L/2+.02, L/2-.02, E-.12, E-.03, a+h-dint, a+h, muro, shade(cm, k), nb)
                if st['cornisa'] and (f % st['cornisa'] == 0) and f:
                    C(-L/2, L/2, E-.02, E+.07, a-.035, a+.035, FACHADA, cp, nb)
                for i in range(nb):
                    t0, t1 = -L/2+i*bw+.03, -L/2+(i+1)*bw-.03
                    V.append(([Vector(P(t0, E-.075, a+sill)), Vector(P(t1, E-.075, a+sill)), Vector(P(t1, E-.075, a+h-dint)), Vector(P(t0, E-.075, a+h-dint))], Vector((nx, ny, 0)), planta0))
                    if st.get('aire') and not planta0 and rng.random() < st['aire']:
                        m = (t0+t1)/2; C(m-.09, m+.09, E-.03, E+.12, a+sill, a+sill+.13, FACHADA, rgb(1.1, 1.15, 1.3))
                    if st.get('toldo') and planta0 and i % 2 == 0:
                        C(t0, t1, E, E+.32, a+h-dint-.02, a+h-dint+.05, FACHADA, st['toldo'])
            C(-L/2-.05, L/2+.05, E-.12, E+.08, top-.04, top+.2, muro, cp, nb)     # peto
        z0 = top
    # azotea
    w, d = W*st['tramos'][-1][1], D*st['tramos'][-1][1]; g = rgb(.62, .66, .7)
    for i in range(st['clima']):
        x, y = rng.uniform(-w*.33, w*.33), rng.uniform(-d*.33, d*.33); a, b, c = rng.uniform(.25, .5), rng.uniform(.25, .45), rng.uniform(.2, .42)
        S.caja((x-a/2, y-b/2, H+.07), (x+a/2, y+b/2, H+.07+c), FACHADA, shade(g, rng.uniform(.7, 1)))
    S.caja((w*.12, d*.05, H+.07), (w*.38, d*.36, H+.75), muro, cm)
    return S, V

def extras(st, S, nivel, rng):
    """Antenas, escalera de incendios y rotulos, por nivel de dano."""
    W, D, H = st['w'], st['d'], st['h']; k = st['nombre']
    if k == 'rascacielos' and nivel < 2:
        dx = .5*nivel
        S.tubo([(0, 0, H), (dx*.3, 0, H+1.6), (dx, 0, H+3.3)], .13, METAL, rgb(.8, .82, .86), 6, .025)
        for z in (.8, 1.5): S.caja((-.4+dx*.25, -.03, H+z), (.4+dx*.25, .03, H+z+.05), METAL, g2)
        if nivel == 0: S.caja((-.07, -.07, H+3.28), (.07, .07, H+3.42), NEON, rgb(1, .08, .05))
    if k == 'ladrillo' and nivel < 2:                          # escalera de incendios en la fachada que mira a la arena
        y = -D/2-.02; x0 = -1.5; fh = st['fh']; n = int(6.6/fh)
        for f in range(1, n - 2*nivel):
            z = f*6.6/round(6.6/fh); S.caja((x0, y-.42, z-.02), (x0+1.5, y-.05, z+.015), METAL, OXIDO)
            for e in (y-.42, ): S.caja((x0, e, z+.2), (x0+1.5, e+.02, z+.22), METAL, OXIDO)
            for i in range(4): S.caja((x0+i*.49, y-.42, z), (x0+i*.49+.02, y-.4, z+.22), METAL, OXIDO)
            a, b = (x0+.1, x0+1.35) if f % 2 else (x0+1.35, x0+.1)
            S.tubo([(a, y-.25, z), (b, y-.25, z+6.6/round(6.6/fh))], .035, METAL, OXIDO, 4)
        S.tubo([(-1.2, 1, H), (-1.2, 1, H+.35)], .36, METAL, OXIDO, 10); S.tubo([(-1.2, 1, H+.35), (-1.2, 1, H+1.05)], .4, LADRILLO, rgb(.75, .55, .42), 12)
        S.tubo([(-1.2, 1, H+1.05), (-1.2, 1, H+1.4)], .45, METAL, OSCURO, 12, .02)
    if k in ('cristal_medio', 'cristal_alto') and nivel < 2:
        # rotulo que mira al centro de la arena
        txt, c = (('KAIJU NEWS', rgb(1, .25, .06)) if k == 'cristal_alto' else ('MOTEL', rgb(.1, .8, 1)))
        fy = -1 if st['z'] < 0 else 1; y = fy*(D/2-.25); ln = W*.86; hh = .8
        M = Matrix.Translation((0, y, H+.25)) @ Matrix.Rotation(.0 if not nivel else .16, 4, 'Y')
        S.caja((-ln/2, -.05, .25), (ln/2, .05, .25+hh), METAL, NEGRO, 1, None, M)
        for x in (-ln*.38, 0, ln*.38): S.caja((x-.04, -.04, -.25), (x+.04, .04, .3), METAL, OSCURO, 1, None, M)
        for fy in (-1, 1):
            cu = bpy.data.curves.new('t', 'FONT'); cu.body = txt if not nivel else txt[:2]+' '+txt[3:]; cu.align_x = 'CENTER'; cu.align_y = 'CENTER'; cu.size = .9 if k == 'cristal_medio' else .72; cu.extrude = .02; cu.resolution_u = 2
            o = bpy.data.objects.new('t', cu); bpy.context.scene.collection.objects.link(o); dg = bpy.context.evaluated_depsgraph_get()
            me = bpy.data.meshes.new_from_object(o.evaluated_get(dg)); bpy.data.objects.remove(o)
            R = M @ Matrix.Translation((0, fy*.075, .25+hh/2)) @ (Matrix.Rotation(math.pi, 4, 'Z') if fy > 0 else Matrix()) @ Matrix.Rotation(math.pi/2, 4, 'X')
            me.transform(R); n0 = len(S.bm.faces); S.bm.from_mesh(me); S.bm.faces.ensure_lookup_table()
            for f in S.bm.faces[n0:]:
                f.material_index = NEON
                for l in f.loops: l[S.col] = c
g2 = rgb(.55, .58, .62)

def acabar(o, heridas, techo=None):
    """UV por proyeccion, hollin cerca de los cortes y suciedad a ras de suelo."""
    me = o.data; bm = bmesh.new(); bm.from_mesh(me); col = bm.loops.layers.float_color['Color']; uv = bm.loops.layers.uv['UVMap']
    bmesh.ops.dissolve_degenerate(bm, dist=.002, edges=bm.edges); bm.normal_update()
    for f in bm.faces:
        n = f.normal; k = max(range(3), key=lambda i: abs(n[i])); m = f.material_index
        for l in f.loops:
            p = l.vert.co
            if m == ESCOMBRO: l[col] = rgb(.62, .6, .6)
            if m not in (VENTANA, FONDO):
                T = TILE[m]; l[uv].uv = ((p.y if k == 0 else p.x)/T, (p.z if k < 2 else p.y)/T)
            if m == NEON: continue
            s = 1.
            for (c, r) in heridas: s = min(s, .13 + .87*min(1, max(0, ((p-Vector(c)).length - r*.85)/(r*.7+.35))))
            if m == ESCOMBRO: s = .45+.4*s
            g = (.72+.28*min(1, p.z/1.2)) * s * (1+.12*noise.noise(p*1.3))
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

def cristales(V, heridas, rotas, rng, corte=None):
    m = Malla()
    for vs, n, bajo in V:
        c = sum(vs, Vector())/4; dist = min([(c-Vector(p)).length - r for p, r in heridas] or [9])
        if dist < .12 or (corte and c.z > corte-.15): continue
        i = rng.randrange(16); u, v = i % 4/4, i//4/4; tint = rgb(*[rng.uniform(.8, 1.1)]*3)
        if dist < .55 or rng.random() < rotas:                  # rota: solo quedan esquirlas en el marco
            for a in range(4):
                if rng.random() < .75:
                    p, q, s = vs[a], vs[(a+1) % 4], vs[(a+3) % 4]
                    k1, k2 = rng.choice([(rng.uniform(.5, .95), rng.uniform(.08, .25)), (rng.uniform(.08, .25), rng.uniform(.5, .95)), (.3, .3)])
                    m.cara([m.bm.verts.new(x) for x in (p, p.lerp(q, k1), p.lerp(s, k2))], VENTANA, tint, [(u+.03, v+.03), (u+.12, v+.03), (u+.03, v+.12)])
            continue
        m.cara([m.bm.verts.new(x) for x in vs], VENTANA, tint, [(u, v), (u+.25, v), (u+.25, v+.25), (u, v+.25)])
    return objeto(m, 'v')

def varillas(o, heridas, rng, n):
    """Ferralla doblada que sale de los cortes."""
    me = o.data; caras = [p for p in me.polygons if p.material_index == ESCOMBRO and p.area > .004]
    m = Malla()
    for p in rng.sample(caras, min(n, len(caras))):
        c = p.center; h = min(heridas, key=lambda q: (c-Vector(q[0])).length); d = (Vector(h[0])-c).normalized(); d.z *= .4
        L = rng.uniform(.22, .55); j = Vector([rng.uniform(-.12, .12) for _ in range(3)])
        m.tubo([c-d*.05, c+d*L*.5+j*.4, c+d*L+j-Vector((0, 0, L*.3))], .016, METAL, OXIDO, 3)
    return objeto(m, 'r')

def escombros(st, S, V, rng):
    """Restos: base de muros rota, monticulo y cascotes. Altura y radio como en arenaBuilder.ts."""
    W, D = st['w'], st['d']; R = max(W, D)*.62; Hr = min(1.45, max(.9, st['h']*.14)); z = Hr*.8
    o = objeto(S, 'e')
    c = mordisco((0, 0, 0), 1, st['seed']+9)
    for v in c.data.vertices: n = v.co.normalized(); v.co = Vector((n.x*(W+3), n.y*(D+3), z + (20 if n.z > .2 else 0) + (v.co.length-1)*.9 + .55*noise.noise(Vector((n.x*9, n.y*9, st['seed'])))))
    cortar(o, [c], z+2); unir(o, cristales(V, [], .8, rng, z))
    m = Malla(); mat, cm = st['muro'], st['cm']
    n = 14; vs = {}                                            # monticulo
    for i in range(n+1):
        for a in range(20):
            r = R*1.12*i/n; t = a/20*2*math.pi; p = Vector((r*math.cos(t), r*math.sin(t), 0))
            p.z = Hr*max(0, 1-(i/n)**2.2)*(1+.3*noise.noise(p*1.1+Vector((st['seed'], 0, 0)))) + .22*noise.noise(p*3.1) - (.12 if i == n else 0)
            vs[i, a] = m.bm.verts.new(p) if i or a == 0 else vs[0, 0]
    for i in range(n):
        for a in range(20):
            q = [vs[i, a], vs[i+1, a], vs[i+1, (a+1) % 20], vs[i, (a+1) % 20]]
            m.cara(q if i else [vs[0, 0], q[1], q[2]], ESCOMBRO, rgb(1, 1, 1))
    for i in range(46):
        a = rng.uniform(0, 6.283); r = R*rng.uniform(.25, 1.25)**.8; s = rng.uniform(.2, .75) if i < 26 else rng.uniform(.1, .25)
        z = Hr*max(0, 1-(r/(R*1.12))**2.2)
        M = Matrix.Rotation(rng.uniform(0, 6.28), 4, 'Z') @ Matrix.Rotation(rng.uniform(-.6, .6), 4, 'X')
        mt = rng.choice([mat, mat, ESCOMBRO, FACHADA]); m.casco((r*math.cos(a), r*math.sin(a), z+s*.12), (s*1.5, s, s*.45), mt, cm if mt == mat else shade(GRIS, .9), rng, M)
    for i in range(7):                                         # vigas y forjados caidos
        a = rng.uniform(0, 6.283); r = R*rng.uniform(.3, .85); L = rng.uniform(.8, 1.7)
        M = Matrix.Translation((r*math.cos(a), r*math.sin(a), Hr*.55)) @ Matrix.Rotation(a, 4, 'Z') @ Matrix.Rotation(rng.uniform(.15, .75), 4, 'Y')
        b = .5 if i % 2 else .1
        m.caja((-L/2, -b, -.06), (L/2, b, .06), FACHADA, shade(GRIS, .75), 2, None, M)
        for e in (-.06, 0, .06): m.tubo([M @ Vector((L/2-.05, e, 0)), M @ Vector((L/2+.25, e*2, .06)), M @ Vector((L/2+.42, e*3, .2+e))], .016, METAL, OXIDO, 3)
    unir(o, objeto(m, 'm')); return acabar(o, [])

def variantes(st):
    name = st['nombre']; W, D, H = st['w'], st['d'], st['h']
    c = Vector((-st['x'], st['z'], 0)); c = c.normalized() if c.length else Vector((0, -1, 0))   # hacia el centro de la arena
    sx = 1 if c.x >= 0 else -1; sy = 1 if c.y >= 0 else -1
    B = [[], [((sx*W*.5, sy*D*.5, H*.72), min(W, D)*.27), ((-sx*W*.22, sy*D*.52, H*.38), min(W, D)*.17)],
             [((sx*W*.42, sy*D*.42, H*.98), min(W, D)*.56), ((-sx*W*.3, sy*D*.5, H*.5), min(W, D)*.3), ((sx*W*.52, -sy*D*.1, H*.33), min(W, D)*.25), ((-sx*W*.5, -sy*D*.45, H*.9), min(W, D)*.36)]]
    for nv in range(3):
        rng = random.Random(st['seed']); S, V = edificio(st, rng); rng = random.Random(st['seed']*10+nv)
        o = objeto(S, f'{name}_{nv}')
        if B[nv]: cortar(o, [mordisco(p, r, st['seed']+i+nv*5) for i, (p, r) in enumerate(B[nv])]); unir(o, varillas(o, B[nv], rng, 26*nv))
        X = Malla(); extras(st, X, nv, rng); unir(o, objeto(X, 'x'))
        unir(o, cristales(V, B[nv], [.0, .14, .5][nv], rng)); acabar(o, B[nv])
    rng = random.Random(st['seed']); S, V = edificio(st, rng); e = escombros(st, S, V, rng); e.name = f'{name}_escombros'

# ---------- deposito de agua ----------
def deposito(st):
    H = st['h']; R = 1.78; z0, z1 = 2.7, 5.35; A = rgb(.86, .9, .95); n = 28; pint = rgb(.62, .16, .1)
    def tanque(S, abolla):
        def ring(r, z): return [S.bm.verts.new(abolla(Vector((r*math.cos(i/n*6.28319), r*math.sin(i/n*6.28319), z)))) for i in range(n)]
        zs = [z0+(z1-z0)*i/8 for i in range(9)]
        perf = [(.05, z0-.35), (R*.7, z0-.22)]+[(R*(1.025 if i in (0, 4, 8) else 1), z) for i, z in enumerate(zs)]+[(R*1.06, z1+.03), (R*.55, z1+.5), (.05, z1+.8)]
        perf += [(.04, z1+.72), (R*.5, z1+.42), (R*.93, z1-.04), (R*.93, z0+.02), (.04, z0-.25)]
        rs = [ring(*p) for p in perf]; rs.append(rs[0])
        for j, (a, b) in enumerate(zip(rs, rs[1:])):
            c = shade(A, .22) if j > 13 else (pint if j in (5, 6) or j in (11, 12) else A)
            for i in range(n): k = (i+1) % n; S.cara((a[i], a[k], b[k], b[i]), METAL, c)
    B = [[], [((.9, 1.5, 4.5), .62)], [((1., 1.3, 4.7), 1.15), ((-1.6, .5, 3.6), .75)]]
    for nv in range(3):
        rng = random.Random(40+nv); S = Malla()
        def ab(p):
            q = p.copy()
            for (c, r) in [((1.75, -.4, 4.2), .9), ((-1.2, -1.4, 4.9), .8), ((-.3, 1.9, 3.4), .9)][:nv*2]:
                u = Vector((p.x, p.y, 0)).normalized()*R; u.z = p.z; k = max(0, 1-(u-Vector(c)).length/(r*1.3)); k *= min(1, Vector((p.x, p.y)).length/R); q -= Vector((p.x, p.y, 0))*k*.32
            if nv == 2: q = Matrix.Rotation(.09, 3, 'X') @ q
            return q
        tanque(S, ab); o = objeto(S, f'deposito_{nv}')
        if B[nv]:
            cortar(o, [mordisco(p, r, 3+i+nv) for i, (p, r) in enumerate(B[nv])])
            for p in o.data.polygons: p.material_index = METAL
        X = Malla(); P = [Vector((1.62*math.cos(i/6*6.28319+.3), 1.62*math.sin(i/6*6.28319+.3), 0)) for i in range(6)]
        for i, p in enumerate(P):
            dob = Vector((.35, .25, 0)) if nv == 2 and i in (0, 3) else Vector()
            X.tubo([p, p*.96+Vector((0, 0, 1.3))+dob, p*.9+Vector((0, 0, z0-.1))], .085, METAL, g2, 6)
            X.caja(p-Vector((.2, .2, 0)), p+Vector((.2, .2, .14)), FACHADA, shade(GRIS, .7)); q = P[(i+1) % 6]
            if nv == 0 or rng.random() > .3*nv:
                X.tubo([p+Vector((0, 0, .25)), q*.93+Vector((0, 0, z0-.3))], .028, METAL, OXIDO, 4); X.tubo([q+Vector((0, 0, .25)), p*.93+Vector((0, 0, z0-.3))], .028, METAL, OXIDO, 4)
            X.tubo([p*.96+Vector((0, 0, 1.3)), q*.96+Vector((0, 0, 1.3))], .04, METAL, g2, 4)
        X.tubo([(0, 0, 0), (0, 0, z0-.3)], .17, METAL, shade(A, .6), 8)
        N = 24                                                  # pasarela y barandilla
        for i in range(N if nv == 0 else N-5*nv):
            a, b = [j/N*6.28319+2.2 for j in (i, i+1)]; f = lambda t, r, z: Vector((r*math.cos(t), r*math.sin(t), z))
            X.tubo([f(a, 1.97, z0+.4), f(b, 1.97, z0+.4)], .016, METAL, OXIDO, 3); X.tubo([f(a, 1.97, z0+.02), f(a, 1.97, z0+.4)], .016, METAL, OXIDO, 3)
            q = [f(a, R, z0), f(a, 2., z0), f(b, 2., z0), f(b, R, z0)]
            X.cara([X.bm.verts.new(v) for v in q], METAL, OXIDO); X.cara([X.bm.verts.new(v-Vector((0, 0, .03))) for v in q[::-1]], METAL, shade(OXIDO, .5))
        for e in (-.13, .13): X.tubo([(e, -1.9, .1), (e, -1.86, z1)], .02, METAL, OXIDO, 3)
        for i in range(24): X.caja((-.13, -1.9, .3+i*.2), (.13, -1.87, .32+i*.2), METAL, OXIDO)
        unir(o, objeto(X, 'x')); acabar(o, B[nv])
    # escombros: tanque aplastado y tumbado entre patas dobladas
    rng = random.Random(77); S = Malla()
    def aplasta(p):
        q = Matrix.Rotation(1.35, 3, 'X') @ (p-Vector((0, 0, 4))); q.z = q.z*.4*(1+.35*noise.noise(p*1.3)) + .35; q += Vector((noise.noise(p), noise.noise(p+Vector((9, 0, 0))), 0))*.3; return Vector((q.x*1.05, q.y*.95, max(-.05, q.z)))
    tanque(S, aplasta); o = objeto(S, 'deposito_escombros'); cortar(o, [mordisco((.7, -.6, .9), .85, 5)])
    for p in o.data.polygons: p.material_index = METAL
    X = Malla()
    for i in range(9):
        a = rng.uniform(0, 6.28); p = Vector((math.cos(a), math.sin(a), 0)); X.tubo([p*.9+Vector((0, 0, .7)), p*1.7+Vector((.2, 0, .45)), p*2.5+Vector((.3, -.3, .06))], .08 if i < 5 else .03, METAL, g2 if i < 5 else OXIDO, 6)
    for i in range(34):
        a = rng.uniform(0, 6.28); r = rng.uniform(.8, 2.8); s = rng.uniform(.12, .5); M = Matrix.Rotation(a*3, 4, 'Z') @ Matrix.Rotation(rng.uniform(-.5, .5), 4, 'X'); f = i % 3
        X.casco((r*math.cos(a), r*math.sin(a), s*.12), (s*1.5, s, s*(.12 if f else .5)), METAL if f else ESCOMBRO, shade(A, .7) if f else GRIS, rng, M)
    unir(o, objeto(X, 'x')); acabar(o, [])

# ---------- suelo y fondo ----------
def suelo():
    m = Malla(); rng = random.Random(5); N = 30
    g = [[m.bm.verts.new((-30+60*i/N, -30+60*j/N, 0)) for j in range(N+1)] for i in range(N+1)]
    for i in range(N):
        for j in range(N): m.cara((g[i][j], g[i+1][j], g[i+1][j+1], g[i][j+1]), ASFALTO, rgb(.42, .44, .5))
    q = lambda x0, x1, z0, z1, h, mat, c: m.caja((x0, -z1, 0), (x1, -z0, h), mat, c, max(1, int(max(x1-x0, z1-z0)/2.5)))
    BL = [(-29, -9.5, -29, -8.5), (-4.5, 4.5, -29, -8.5), (10, 29, -29, -8.5), (-29, -11, 7, 29), (10.5, 29, 7, 29), (-8, -3, -4.5, .5)]
    for (a, b, c, d) in BL:
        q(a, b, c, d, .035, FACHADA, rgb(.42, .43, .5)); q(a+.22, b-.22, c+.22, d-.22, .05, ACERA, rgb(.5, .53, .62))
    BLA, AMA = rgb(1.25, 1.25, 1.35), rgb(1.5, .85, .12)
    for x in [k*2.4-28.2 for k in range(24)]:                   # avenida este-oeste: dos lineas de carril y eje amarillo doble
        q(x, x+1.2, -6.62, -6.5, .018, FACHADA, BLA)
        q(x, x+1.2, 3.6, 3.72, .018, FACHADA, BLA)
    for z in (1.75, 1.98): q(-28.8, -9 if z < 0 else 28.8, z, z+.1, .018, FACHADA, AMA)
    for z in [k*2.4+10 for k in range(8)]:
        for x in (-5.6, 5.1): q(x, x+.12, z, z+1.2, .018, FACHADA, BLA)
    for x in (-.35, -.1): q(x, x+.1, 9.5, 28.8, .018, FACHADA, AMA)
    for k in range(11): q(-10.2+k*1.9, -9.3+k*1.9, 7.2, 8.9, .018, FACHADA, BLA)       # pasos de cebra
    for x0 in (-9.2, 4.8):
        for k in range(5): q(x0+k*1.0, x0+.5+k*1.0, -10.4, -8.8, .018, FACHADA, BLA)
    for s in (-1, 1):                                           # borde de peligro de la plataforma
        for k in range(40):
            a = -30+k*1.5; c = AMA if k % 2 else NEGRO
            q(a, a+1.5, s*29.5-.5, s*29.5+.5, .056, FACHADA, c); q(s*29.5-.5, s*29.5+.5, a, a+1.5, .055, FACHADA, c)
    for i in range(34):                                         # coches aparcados junto a las aceras, para dar escala
        bl = rng.choice(BL[:5]); a, b, c, d = bl; z = (d+.35) if d < 0 else (c-.35); x = rng.uniform(a+1, b-1); al = 0
        if i % 3 == 0:
            x = (b+.32) if b < 9 else (a-.32); z = rng.uniform(c+4, d-3); al = math.pi/2
        if abs(x) > 28 or abs(z) > 28: continue
        M = Matrix.Translation((x, -z, 0)) @ Matrix.Rotation(al, 4, 'Z'); c = rng.choice([rgb(.75, .1, .08), rgb(.9, .9, .92), rgb(.1, .16, .4), rgb(.12, .12, .13), rgb(1.3, .8, .1), rgb(.4, .45, .48)])
        m.caja((-.48, -.2, .06), (.48, .2, .2), FACHADA, c, 1, None, M); m.caja((-.27, -.17, .2), (.22, .17, .33), FACHADA, NEGRO, 1, None, M); m.caja((-.24, -.165, .33), (.18, .165, .345), FACHADA, c, 1, None, M)
        for u in (-.3, .3): m.caja((u-.08, -.21, 0), (u+.08, .21, .14), FACHADA, NEGRO, 1, None, M)
    for (a, b, c, d) in BL[:5]:                                 # farolas
        for x, z in ((a+.5, d-.5 if d < 0 else c+.5), (b-.5, d-.5 if d < 0 else c+.5), ((a+b)/2, d-.5 if d < 0 else c+.5)):
            s = 1 if d < 0 else -1
            m.tubo([(x, -z, .05), (x, -z, 1.45), (x, -z-s*.12, 1.6), (x, -z-s*.45, 1.62)], .03, METAL, g2, 4); m.caja((x-.06, -z-s*.45-.1, 1.57), (x+.06, -z-s*.45+.1, 1.6), NEON, rgb(1, .82, .5))
    acabar(objeto(m, 'suelo'), [])

def fondo():
    m = Malla(); rng = random.Random(11)
    for i in range(64):
        a = i/64*6.28319+rng.uniform(-.05, .05); r = rng.uniform(80, 128); h = rng.uniform(20, 72); w, d = rng.uniform(9, 17), rng.uniform(8, 15)
        k = rng.uniform(.55, 1.15); c = rgb(k, k*.97, k*1.0); M = Matrix.Translation((r*math.cos(a), r*math.sin(a), -8.5)) @ Matrix.Rotation(a, 4, 'Z')
        z = 0
        for s, t in ((1, rng.uniform(.55, .8)), (.78, 1)):
            x, y, z1 = d*s/2, w*s/2, h*t; P = [(-x, -y), (x, -y), (x, y), (-x, y)]
            for j in range(4):
                p, q = P[j], P[(j+1) % 4]; L = math.hypot(q[0]-p[0], q[1]-p[1]); u = round(L/1.3)/16; v0, v1 = round(z/1.7)/16, round(z1/1.7)/16
                m.cara([m.bm.verts.new(M @ Vector(e)) for e in ((*p, z), (*q, z), (*q, z1), (*p, z1))], FONDO, c, [(0, v0), (u, v0), (u, v1), (0, v1)])
            m.cara([m.bm.verts.new(M @ Vector((*e, z1))) for e in P], METAL, rgb(.3, .32, .36)); z = z1
    o = objeto(m, 'fondo'); acabar(o, [])

# ---------- todo ----------
bpy.ops.wm.read_factory_settings(use_empty=True)
MATS = [material('Fachada', 'concrete_wall_008'), material('Ladrillo', 'red_brick_03'), material('Ventana', 'ventanas', .16, .3, True),
        material('Metal', 'rusty_metal_02', .5, .6), material('Escombro', 'concrete_debris', nstr=1.4), material('Neon', None, .5), material('Asfalto', ASF), material('Acera', 'concrete_pavement'), material('Fondo', 'fondo', .8, 0, True, brillo=.8)]
base = dict(cada=1, pw=.16, rel=.05, ante=.3, dintel=.12, cornisa=0, clima=4, mfino=FACHADA)
ESTILO = {
 'rascacielos': dict(fh=.84, bay=.72, muro=FACHADA, cm=rgb(.55, .47, .44), cp=rgb(.8, .7, .66), tramos=[(9.24, 1.), (12.6, .84)], cornisa=5, cada=2, pw=.24, rel=.09, seed=1),
 'ladrillo': dict(fh=.82, bay=.78, muro=LADRILLO, cm=rgb(1.1, 1.0, .95), cp=rgb(1.15, 1.02, .95), tramos=[(6.6, 1.), (8.6, .8)], cornisa=3, pw=.22, aire=.2, toldo=rgb(.15, .45, .3), seed=2, ante=.32, dintel=.16),
 'cristal_alto': dict(fh=.7, bay=.6, muro=FACHADA, cm=rgb(.12, .17, .27), cp=rgb(.3, .38, .55), tramos=[(9.8, 1.)], cada=3, pw=.1, rel=.05, ante=.1, dintel=.08, mfino=FACHADA, seed=3),
 'cristal_medio': dict(fh=.74, bay=.73, muro=FACHADA, cm=rgb(.72, .34, .24), cp=rgb(.95, .82, .78), tramos=[(5.2, 1.)], cornisa=1, seed=4, aire=.22, toldo=rgb(.6, .12, .1)),
 'cristal_bajo': dict(fh=.76, bay=.57, muro=FACHADA, cm=rgb(.06, .28, .36), cp=rgb(.72, .76, .92), tramos=[(3.8, 1.)], cada=2, pw=.12, ante=.14, dintel=.1, clima=3, seed=5),
}
for k, e in ESTILO.items(): variantes({**base, **SPECS[k], **e, 'nombre': k})
deposito(SPECS['deposito']); suelo(); fondo()
for i in bpy.data.images: i.pack()
bpy.ops.export_scene.gltf(filepath=OUT_GLB, export_format='GLB', export_image_format='WEBP', export_image_quality=80, export_vertex_color='ACTIVE', export_apply=True, export_animations=False)
for o in bpy.data.objects:                                      # en el .blend, cada edificio en su sitio y los estados en fila hacia atras
    n, _, e = o.name.rpartition('_')
    if n in SPECS: s = SPECS[n]; o.location = (s['x'], -s['z'] + 70*{'0': 0, '1': 1, '2': 2, 'escombros': 3}[e], 0)
if OUT_BLEND: bpy.ops.wm.save_as_mainfile(filepath=OUT_BLEND, compress=True)
INFO = {o.name: sum(len(p.vertices)-2 for p in o.data.polygons) for o in bpy.data.objects}; print(INFO, sum(INFO.values()))
