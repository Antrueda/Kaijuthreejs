"""Construye Metropolis en Blender 5.3: 6 edificios x (entero, danado, en ruinas, escombros), suelo y ciudad de fondo.
Definir antes TEX (carpeta de texturas), OUT_GLB y OUT_BLEND, o pasarlos tras `--`.
Texturas de Poly Haven (CC0), version 1k jpg, mapas Diffuse, nor_gl y arm: concrete_wall_008, red_brick_03,
rusty_metal_02, concrete_debris, asphalt_04 y concrete_pavement."""
import bpy, bmesh, math, random
from mathutils import Vector, Matrix, noise
from comun import *

# Mismas medidas que src/game/arenas.ts (x, z del juego; Blender usa y = -z)
SPECS = {
 'rascacielos':   dict(x=0,     z=-14.5, w=5.0, d=5.0, h=12.6),
 'ladrillo':      dict(x=-16.5, z=-13.0, w=5.8, d=5.4, h=8.6),
 'cristal_alto':  dict(x=16.8,  z=-13.5, w=5.4, d=4.8, h=9.8),
 'deposito':      dict(x=-17.0, z=11.5,  w=4.0, d=4.0, h=6.2),
 'cristal_medio': dict(x=16.5,  z=11.8,  w=4.4, d=4.4, h=5.2),
 'cristal_bajo':  dict(x=-5.5,  z=-2.0,  w=3.4, d=3.4, h=3.8),
}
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

def escombros(st, S, V, rng):
    """Restos: base de muros rota, monticulo y cascotes. Altura y radio como en arenaBuilder.ts."""
    W, D = st['w'], st['d']; R = max(W, D)*.62; Hr = min(1.45, max(.9, st['h']*.14)); z = Hr*.8
    o = objeto(S, 'e')
    c = mordisco((0, 0, 0), 1, st['seed']+9)
    for v in c.data.vertices: n = v.co.normalized(); v.co = Vector((n.x*(W+3), n.y*(D+3), z + (20 if n.z > .2 else 0) + (v.co.length-1)*.9 + .55*noise.noise(Vector((n.x*9, n.y*9, st['seed'])))))
    cortar(o, [c], z+2, .2); unir(o, cristales(V, [], .8, rng, z))
    m = Malla(); mat, cm = st['muro'], st['cm']
    monticulo(m, R, Hr, st['seed'], ESCOMBRO, rgb(1, 1, 1))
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

# ---------- plataformas (mismas medidas que `platforms` en arenas.ts) ----------
def plataformas():
    m = Malla(); HOR, VIG, NAR = rgb(.62, .62, .68), rgb(.2, .26, .34), rgb(1.1, .42, .06)
    # tren elevado
    # la via sigue sobre la bahia hasta un tunel a cada lado; se pisa solo entre -29 y 29
    m.caja((-26.8, -72, 4.45), (-22.2, 72, 5), FACHADA, HOR, 60)
    for x in (-26.75, -22.35): m.caja((x, -72, 5), (x+.1, 72, 5.12), METAL, VIG, 60)
    for x in (-25.2, -23.85): m.caja((x-.05, -72, 5), (x+.05, 72, 5.06), METAL, OXIDO, 60)
    for z in range(-60, 61, 12):
        pie = 0 if abs(z) < 30 else -8.5
        m.caja((-25.1, -z-.6, pie), (-23.9, -z+.6, 3.9), FACHADA, HOR, 3); m.caja((-26.4, -z-.7, 3.9), (-22.6, -z+.7, 4.45), FACHADA, HOR, 2)
    for s in (-1, 1):                                           # tuneles: un bloque hueco donde el tren espera escondido
        y0, y1 = sorted((s*70, s*104)); T = rgb(.5, .5, .56)
        m.caja((-32, y0, -8.5), (-27, y1, 16), FACHADA, T, 6); m.caja((-22, y0, -8.5), (-17, y1, 16), FACHADA, T, 6)
        m.caja((-27, y0, 9), (-22, y1, 16), FACHADA, T, 6); m.caja((-27, y0, -8.5), (-22, y1, 4.4), FACHADA, T, 6)
        f0, f1 = sorted((s*88, s*104)); m.caja((-27, f0, 4.4), (-22, f1, 9), METAL, NEGRO)
        r0, r1 = sorted((s*69.7, s*70)); m.caja((-27.4, r0, 9), (-21.6, r1, 9.4), NEON, rgb(1.5, .85, .12))
    m.caja((-22.3, -5.5, 2.3), (-18.9, .5, 2.6), METAL, VIG, 3); m.caja((-22.34, -5.54, 2.36), (-18.86, .54, 2.46), NEON, rgb(.1, .8, 1), 3)   # marquesina
    for y in (-5, 0):
        for x in (-22, -19.2): m.tubo([(x, y, 0), (x, y, 2.3)], .09, METAL, VIG, 6)
    # edificio en obras: tres forjados, pilares, redes naranjas
    for z0, h in ((4.5, 2.6), (-1.5, 5.2), (-7.5, 7.8)):
        m.caja((21.3, -z0-3, h-.35), (27.7, -z0+3, h), FACHADA, HOR, 3)
        for k in range(1, int(h/2.6)): m.caja((21.5, -z0-2.9, k*2.6-.3), (27.7, -z0+3, k*2.6), FACHADA, shade(HOR, .8), 3)
        for x in (21.6, 27.4):
            for y in (-z0-2.7, -z0+2.7): m.caja((x-.2, y-.2, 0), (x+.2, y+.2, h-.35), FACHADA, HOR, 3); m.tubo([(x, y, h), (x, y, h+.5)], .035, METAL, OXIDO, 4)
        m.caja((27.72, -z0-3, .3), (27.76, -z0+3, h-.5), FACHADA, NAR, 3); m.caja((21.28, -z0-3, h-.3), (21.3, -z0+3, h-.12), FACHADA, rgb(1.5, .85, .12), 3)
    for x in (17.7, 20.7):                                      # torre del montacargas
        for y in (6.65, 7.15): m.tubo([(x, y, 0), (x, y, 9.6)], .07, METAL, NAR, 5)
    for k in range(12): m.tubo([(17.7, 6.9, k*.8), (20.7, 6.9, k*.8+.8)], .035, METAL, NAR, 4); m.tubo([(20.7, 6.9, k*.8), (17.7, 6.9, k*.8+.8)], .035, METAL, NAR, 4)
    m.caja((17.5, 6.5, 9.6), (20.9, 7.3, 9.9), METAL, NAR)
    acabar(objeto(m, 'plataformas'), [])
    m = Malla(); m.caja((-1.8, -2, -.3), (1.8, 2, 0), METAL, rgb(.6, .62, .66), 3); m.caja((-1.84, -2.04, -.22), (1.84, 2.04, -.1), FACHADA, rgb(1.5, .85, .12), 3)
    acabar(objeto(m, 'montacargas'), [], False)
    tren()

def tren():
    """Tres vagones, 28 m; origen en el centro del techo, que se pisa. El morro mira a -y (+z en el juego)."""
    m = Malla(); BLANCO, ROJO, GRI = rgb(1.25, 1.27, 1.3), rgb(1.1, .1, .07), rgb(.4, .43, .48); LUZ, CRI = rgb(1, .86, .55), rgb(.03, .05, .08)
    for k in range(3):
        c = (k-1)*9.5; a, b = c-4.5, c+4.5                       # caja del vagon, techo, faldon y bogies
        m.caja((-1.5, a, -2.3), (1.5, b, -.16), PINTURA, BLANCO, 6); m.caja((-1.36, a+.12, -.16), (1.36, b-.12, 0), PINTURA, GRI, 6)
        m.caja((-1.42, a+.1, -2.5), (1.42, b-.1, -2.3), METAL, NEGRO, 4)
        for y in (a+1.6, b-1.6): m.caja((-1.1, y-.9, -2.68), (1.1, y+.9, -2.5), METAL, rgb(.1, .1, .12))
        if k < 2: m.caja((-1.15, b, -2.2), (1.15, b+.5, -.35), METAL, NEGRO, 2)          # fuelle
        for s in (-1, 1):
            def lado(y0, y1, z0, z1, d, mat, col): m.caja((min(s*1.5, s*(1.5+d)), y0, z0), (max(s*1.5, s*(1.5+d)), y1, z1), mat, col)
            lado(a, b, -2.12, -1.72, .015, PINTURA, ROJO); lado(a, b, -.42, -.34, .015, PINTURA, ROJO)
            for i in range(5):
                y = a+.35+i*1.72
                if i in (1, 3):                                 # puertas dobles
                    lado(y, y+1.42, -2.28, -.5, .03, METAL, GRI)
                    for q in (y+.1, y+.76): lado(q, q+.56, -1.5, -.66, .045, NEON, LUZ)
                    lado(y+.695, y+.725, -2.28, -.5, .05, METAL, NEGRO)
                else:
                    lado(y-.05, y+1.47, -1.55, -.58, .02, METAL, NEGRO); lado(y+.03, y+1.39, -1.47, -.66, .035, NEON if (i+k) % 4 else METAL, LUZ if (i+k) % 4 else CRI)
    for s in (-1, 1):                                           # cabinas: luna, letrero y faros (rojos detras)
        y = s*14
        def cara(x0, x1, z0, z1, d, mat, col): m.caja((x0, min(y, y+s*d), z0), (x1, max(y, y+s*d), z1), mat, col)
        cara(-1.3, 1.3, -1.6, -.62, .05, METAL, CRI); cara(-.05, .05, -1.6, -.62, .07, PINTURA, BLANCO); cara(-.8, .8, -.52, -.26, .05, NEON, rgb(1.3, .62, .08))
        cara(-1.5, 1.5, -2.12, -1.76, .04, PINTURA, ROJO); cara(-1.2, 1.2, -2.6, -2.3, .3, METAL, rgb(.12, .12, .14))
        for x in (-1.28, .8): cara(x, x+.48, -2.08, -1.8, .08, NEON, rgb(1.6, 1.5, 1.2) if s < 0 else rgb(1.3, .06, .04))
    acabar(objeto(m, 'tren'), [], False)

# ---------- todo ----------
preparar({
    FACHADA: ('Fachada', 'concrete_wall_008'), LADRILLO: ('Ladrillo', 'red_brick_03'), VENTANA: ('Ventana', 'ventanas', .16, .3, True),
    METAL: ('Metal', 'rusty_metal_02', .5, .6), ESCOMBRO: ('Escombro', 'concrete_debris', .8, 0., None, 1.4), NEON: ('Neon', None, .5),
    ASFALTO: ('Asfalto', 'asphalt_04'), ACERA: ('Acera', 'concrete_pavement'), PINTURA: ('Pintura', 'pintura', .5), FONDO: ('Fondo', 'fondo', .8, 0, True, 1., 512, .8)})
base = dict(cada=1, pw=.16, rel=.05, ante=.3, dintel=.12, cornisa=0, clima=4, mfino=FACHADA)
ESTILO = {
 'rascacielos': dict(fh=.84, bay=.72, muro=FACHADA, cm=rgb(.55, .47, .44), cp=rgb(.8, .7, .66), tramos=[(9.24, 1.), (12.6, .84)], cornisa=5, cada=2, pw=.24, rel=.09, seed=1),
 'ladrillo': dict(fh=.82, bay=.78, muro=LADRILLO, cm=rgb(1.1, 1.0, .95), cp=rgb(1.15, 1.02, .95), tramos=[(6.6, 1.), (8.6, .8)], cornisa=3, pw=.22, aire=.2, toldo=rgb(.15, .45, .3), seed=2, ante=.32, dintel=.16),
 'cristal_alto': dict(fh=.7, bay=.6, muro=FACHADA, cm=rgb(.12, .17, .27), cp=rgb(.3, .38, .55), tramos=[(9.8, 1.)], cada=3, pw=.1, rel=.05, ante=.1, dintel=.08, mfino=FACHADA, seed=3),
 'cristal_medio': dict(fh=.74, bay=.73, muro=FACHADA, cm=rgb(.72, .34, .24), cp=rgb(.95, .82, .78), tramos=[(5.2, 1.)], cornisa=1, seed=4, aire=.22, toldo=rgb(.6, .12, .1)),
 'cristal_bajo': dict(fh=.76, bay=.57, muro=FACHADA, cm=rgb(.06, .28, .36), cp=rgb(.72, .76, .92), tramos=[(3.8, 1.)], cada=2, pw=.12, ante=.14, dintel=.1, clima=3, seed=5),
}
for k, e in ESTILO.items(): variantes({**base, **SPECS[k], **e, 'nombre': k})
deposito(SPECS['deposito']); suelo(); fondo(); plataformas()
exportar(SPECS)
