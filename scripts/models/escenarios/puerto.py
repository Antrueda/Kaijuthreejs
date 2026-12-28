"""Construye Puerto Nocturno en Blender 5.3: 2 gruas, 1 almacen y 2 pilas de contenedores x (entero, danado, en ruinas,
escombros), el muelle y el fondo. Texturas de Poly Haven (CC0), 1k jpg: box_profile_metal_sheet, blue_metal_plate,
hangar_concrete_floor, concrete_wall_008, rusty_metal_02 y concrete_debris."""
import bpy, bmesh, math, random
from mathutils import Vector, Matrix, noise
import comun
from comun import *

# Mismas medidas que src/game/arenas.ts (x, z del juego; Blender usa y = -z)
SPECS = {
 'grua_roja':      dict(x=-15.5, z=-13.5, w=5.2, d=4.8, h=13.4),
 'grua_azul':      dict(x=15.5,  z=-13.5, w=5.2, d=4.8, h=13.4),
 'almacen':        dict(x=0,     z=-15.2, w=8.4, d=5.2, h=6.0),
 'contenedores_a': dict(x=-16.8, z=11.2,  w=6.2, d=4.2, h=5.8),
 'contenedores_b': dict(x=16.8,  z=11.2,  w=6.2, d=4.2, h=5.8),
}
ROJO, AZUL, NARANJA, VERDE, CREMA, GRANATE, TURQUESA, AMARILLO = [rgb(*c) for c in ((.62, .07, .05), (.05, .17, .5), (.85, .28, .04), (.06, .34, .18), (.8, .76, .66), (.32, .05, .09), (.04, .42, .48), (.9, .58, .06))]
PALETA = [ROJO, AZUL, NARANJA, VERDE, CREMA, GRANATE, TURQUESA, AZUL, ROJO]
HIERRO, CIAN, CALIDO = rgb(.2, .22, .26), rgb(.13, .83, .93), rgb(1, .8, .45)
T, R = Matrix.Translation, Matrix.Rotation

def verts_desde(S, n): S.bm.verts.ensure_lookup_table(); return S.bm.verts[n:]

def cajon(S, tam, M, mat, c, n=(6, 2, 3), dentro=False):
    """Caja subdividida centrada en x, y y apoyada en z = 0, con UV propia para que la chapa gire con la pieza."""
    P = {}; L = Vector(tam)
    def v(p):
        k = tuple(round(x, 4) for x in p)
        if k not in P: P[k] = S.bm.verts.new(Vector(p))
        return P[k]
    for ax in range(3):
        u, w = (ax+1) % 3, (ax+2) % 3
        for lado in (0, 1):
            for i in range(n[u]):
                for j in range(n[w]):
                    q = []
                    for a, b in ((0, 0), (1, 0), (1, 1), (0, 1)):
                        p = [0, 0, 0]; p[ax] = lado*L[ax]; p[u] = (i+a)/n[u]*L[u]; p[w] = (j+b)/n[w]*L[w]
                        q.append((p[0]-L.x/2, p[1]-L.y/2, p[2]))
                    if (lado == 0) != dentro: q = q[::-1]
                    uv = [(((p[1] if ax == 0 else p[0])+9)/TILE[mat], ((p[2] if ax < 2 else p[1])+9)/TILE[mat]) for p in q]
                    S.cara([v(p) for p in q], mat, c, uv)
    for q in P.values(): q.co = M @ q.co

LC, AC, HC = 3.0, 1.34, 1.42
def contenedor(S, M, c, rng, abollado=0., aplastado=1.):
    n0 = len(S.bm.verts); I = Matrix()
    cajon(S, (LC-.06, AC-.06, HC-.06), T((0, 0, .03)), CHAPA, c)
    cajon(S, (LC-.16, AC-.16, HC-.16), T((0, 0, .08)), CHAPA, shade(c, .1), (3, 1, 1), True)
    b, m = .04, shade(c, .75)
    for y in (-AC/2, AC/2-2*b):
        for z in (0, HC-2*b): S.caja((-LC/2, y, z), (LC/2, y+2*b, z+2*b), PINTURA, m, 4)
        for x in (-LC/2, LC/2-2*b): S.caja((x, y, 0), (x+2*b, y+2*b, HC), PINTURA, m, 2)
    for x in (-LC/2, LC/2-2*b):
        for z in (0, HC-2*b): S.caja((x, -AC/2, z), (x+2*b, AC/2, z+2*b), PINTURA, m, 2)
    for lado in (-1, 1):                                       # puertas y barras de cierre
        x = lado*(LC/2-.025); S.caja((x-.02, -AC/2+.1, .1), (x+.02, -.01, HC-.1), PINTURA, c); S.caja((x-.02, .01, .1), (x+.02, AC/2-.1, HC-.1), PINTURA, c)
        for y in (-.42, -.16, .16, .42): S.caja((x+lado*.02-.012, y-.012, .08), (x+lado*.02+.012, y+.012, HC-.08), PINTURA, rgb(.7, .72, .75))
    et = CREMA if c is not CREMA else AZUL
    for y in (-AC/2, AC/2):                                    # placa de la naviera
        a = rng.uniform(-1.1, .3); s = -1 if y < 0 else 1
        S.caja((a, y+s*.0-.012, .88), (a+.75, y+.012, 1.18), PINTURA, et); S.caja((a, y-.012, .74), (a+.45, y+.012, .8), PINTURA, et)
    off = Vector([rng.uniform(0, 99) for _ in range(3)])
    for v in verts_desde(S, n0):
        p = v.co.copy()
        if abollado:
            n = noise.noise(p*1.1+off); p -= Vector((p.x*.12, p.y*.55, (p.z-HC/2)*.35))*abollado*max(0, n+.25)*1.6; p += Vector((noise.noise(p*2+off), noise.noise(p*2-off), 0))*.07*abollado
        p.z *= aplastado*(1+(.35*noise.noise(p*1.4+off) if aplastado < 1 else 0)); v.co = M @ p

def pila(nombre, seed):
    H = SPECS[nombre]['h']
    def pos(i, j, k): return Vector(((i-.5)*(LC+.12), (j-1)*(AC+.06), k*(HC+.012)))
    def color(i, j, k): return PALETA[(i*5+j*3+k*7+seed*4+(i*j*k)) % len(PALETA)]
    for nv in range(3):
        rng = random.Random(seed*10+nv); S = Malla()
        for k in range(4):
            for j in range(3):
                for i in range(2):
                    p = pos(i, j, k); M = T(p); ab = 0.; h = (i*3+j*5+k*2+seed) % 7
                    if nv == 1:
                        ab = .9 if h in (1, 4) else .15
                        if k == 3 and h == 2: continue
                        if k == 3: M = T(p+Vector((rng.uniform(-.12, .2), rng.uniform(-.1, .1), 0))) @ R(rng.uniform(-.09, .09), 4, 'Z')
                    if nv == 2:
                        ab = rng.uniform(.5, 1.5)
                        if k == 3 and (i, j) != (seed % 2, 2): continue
                        if k == 2 and h in (0, 3, 5): continue
                        if k > 0: M = T(p+Vector((rng.uniform(-.15, .15), rng.uniform(-.12, .12), -.05*k))) @ R(rng.uniform(-.12, .12), 4, 'Z') @ T((0, 0, .03)) @ R(rng.uniform(-.05, .05), 4, 'Y')
                    contenedor(S, M, color(i, j, k), rng, ab)
        o = objeto(S, f'{nombre}_{nv}'); s = 1 if SPECS[nombre]['x'] < 0 else -1            # el dano mira a la arena
        B = [[], [((s*3.0, .9, 4.3), .85), ((-s*.8, 2.1, 2.2), .6)], [((s*2.8, 1.5, 3.6), 1.45), ((-s*1.6, 2.1, 1.7), .95), ((s*1.4, -2.1, 2.4), .9)]][nv]
        if B: cortar(o, [mordisco(p, r, seed+i+nv*4, mat=METAL) for i, (p, r) in enumerate(B)])
        X = Malla()
        if nv == 2:                                             # uno de arriba, volcado sobre el hueco
            contenedor(X, T((s*1.2, -.2, 4.05)) @ R(s*.42, 4, 'Y') @ R(.35, 4, 'Z'), NARANJA, rng, 1.2)
            unir(o, objeto(X, 'x'))
        acabar(o, B)
    rng = random.Random(seed+50); m = Malla(); W, D = 6.2, 4.2; Rr, Hr = 6.2*.62, .9
    monticulo(m, Rr*.98, Hr*.8, seed, ESCOMBRO, rgb(1, 1, 1))
    for i in range(9):
        a = i/9*6.283+rng.uniform(-.3, .3); r = rng.uniform(1.3, 2.7) if i else 0
        contenedor(m, T((r*math.cos(a), r*.8*math.sin(a), .12 if i % 2 else .3)) @ R(rng.uniform(0, 6.28), 4, 'Z') @ R(rng.uniform(-.14, .14), 4, 'Y') @ R(rng.uniform(-.12, .12), 4, 'X'), PALETA[(i*4+seed) % 9], rng, 1.6, rng.uniform(.3, .5))
    chatarra(m, rng, Rr, Hr, 30); acabar(objeto(m, f'{nombre}_escombros'), [])

def chatarra(m, rng, Rr, Hr, n, c=None):
    """Planchas dobladas, cascotes y hierros sueltos."""
    for i in range(n):
        a = rng.uniform(0, 6.283); r = Rr*rng.uniform(.2, 1.25)**.8; z = Hr*max(0, 1-(r/(Rr*1.1))**2.2); p = Vector((r*math.cos(a), r*math.sin(a), z+.06)); s = rng.uniform(.25, .7)
        M = R(rng.uniform(0, 6.28), 4, 'Z') @ R(rng.uniform(-.5, .5), 4, 'X'); k = i % 4
        if k == 0: m.casco(p, (s, s*.8, s*.45), ESCOMBRO, GRIS, rng, M)
        elif k == 1: m.tubo([p, p+Vector((s*math.cos(a*2), s*math.sin(a*2), .12)), p+Vector((s*2*math.cos(a*2+.5), s*2*math.sin(a*2+.5), .05))], .035, METAL, OXIDO, 4)
        else: m.casco(p, (s*1.7, s*1.2, .07), PINTURA, c or rng.choice(PALETA), rng, M, 8)

# ---------- gruas ----------
def grua(nombre, C, seed):
    H = SPECS[nombre]['h']; lx, ly = 2.35, 2.12; zp = 10.6
    for nv in range(3):
        rng = random.Random(seed*10+nv); S = Malla()
        def viga(a, b, g, c=C, seg=6, mat=PINTURA):
            a, b = Vector(a), Vector(b); d = b-a; M = T(a) @ d.to_track_quat('Z', 'Y').to_matrix().to_4x4(); S.caja((-g, -g, 0), (g, g, d.length), mat, c, seg, None, M)
        for x in (-lx, lx):
            for y in (-ly, ly):
                viga((x, y, .55), (x, y, zp), .19, seg=9); S.caja((x-.24, y-.24, .5), (x+.24, y+.24, .95), PINTURA, NEGRO)
                for u in (-.28, .28): S.tubo([(x+u, y-.12, .24), (x+u, y+.12, .24)], .24, METAL, HIERRO, 10)
                S.caja((x-.55, y-.16, .3), (x+.55, y+.16, .62), PINTURA, AMARILLO)
                for z in range(3): S.caja((x-.2, y-.2, 1.3+z*.4), (x+.2, y+.2, 1.5+z*.4), PINTURA, NEGRO if z % 2 else AMARILLO)
            viga((x, -ly, 1.0), (x, ly, 1.0), .15); viga((x, -ly, 7.3), (x, ly, 7.3), .15)
            viga((x, -ly, 7.4), (x, 0, zp), .08); viga((x, ly, 7.4), (x, 0, zp), .08)
            if nv < 2 or x < 0: viga((x, -ly, 1.1), (x, ly, 4.1), .07); viga((x, ly, 4.2), (x, -ly, 7.2), .07)
        for y in (-ly, ly):
            for z in (4.1, 7.3): viga((-lx, y, z), (lx, y, z), .17)
            viga((-lx, y, 7.4), (0, y, zp), .08); viga((lx, y, 7.4), (0, y, zp), .08)
            S.caja((-lx-.2, y-.2, zp), (lx+.2, y+.2, zp+.5), PINTURA, C, 6)
        for x in (-lx, lx): S.caja((x-.2, -ly, zp), (x+.2, ly, zp+.5), PINTURA, C, 6)
        for y in (-1.25, 1.25): S.caja((-lx, y-.1, zp+.08), (lx, y+.1, zp+.4), PINTURA, shade(C, .8), 4)
        S.caja((-2.55, -2.35, zp+.5), (2.55, 2.35, zp+.58), METAL, HIERRO, 4)
        cajon(S, (3.6, 3.0, 1.95), T((0, .3, zp+.58)), CHAPA, CREMA, (5, 4, 2)); cajon(S, (3.4, 2.8, 1.75), T((0, .3, zp+.68)), CHAPA, NEGRO, (2, 2, 1), True)
        S.caja((-2.45, -2.25, H-.24), (2.45, 2.25, H-.04), PINTURA, C, 5)         # cubierta sobre la que se puede estar de pie
        for x in (-2.35, 2.35):
            for y in (-2.15, 2.15): viga((x, y, zp+.5), (x, y, H-.2), .07, HIERRO, 2)
        # cabina, escalera y bajos ocupados
        S.caja((-.6, -2.35, zp-1.25), (.6, -1.25, zp-.1), PINTURA, CREMA, 1); S.caja((-.52, -2.38, zp-1.0), (.52, -2.34, zp-.35), NEON, rgb(.35, .62, .7))
        for i in range(9 if nv < 2 else 5):
            z = 1+i*1.05; e = 1 if i % 2 else -1; S.caja((lx+.22, -1.2, z), (lx+.5, 1.2, z+.04), METAL, HIERRO)
            S.tubo([(lx+.36, -e*1.1, z), (lx+.36, e*1.1, z+1.05)], .05, METAL, HIERRO, 4)
        for k, (z, c) in enumerate(((.32, TURQUESA if C is ROJO else NARANJA), (.34+HC, CREMA), (.36+2*HC, GRANATE if C is AZUL else AZUL))):
            for y in (-.75, .75): contenedor(S, T((0, y, z)) @ R((k-1)*.02, 4, 'Z'), c, rng, .15+.6*nv*(k == 2))
        S.caja((-1.6, -1.5, .02), (1.6, 1.5, .3), METAL, HIERRO, 2)
        # pluma hacia el mar, con tirantes y carro
        fin = 15.5 if nv < 2 else 8.2; ns = int(fin/1.3)
        for x in (-.75, .75): S.caja((x-.1, 1.5, zp+.0), (x+.1, fin, zp+.36), PINTURA, C, ns)
        for i in range(ns):
            y = 1.8+i*(fin-2)/ns; S.caja((-.75, y, zp+.1), (.75, y+.09, zp+.22), PINTURA, shade(C, .8))
            S.tubo([(-.75, y, zp+.16), (.75, y+(fin-2)/ns, zp+.16)], .03, PINTURA, shade(C, .8), 4)
        for x in (-.75, .75):
            viga((x*1.6, 2.1, zp+.5), (x*.5, 2.1, 17), .11, seg=4)
            if nv < 2 or x < 0: S.tubo([(x*.5, 2.1, 16.9), (x, 9 if nv < 2 else 7.4, zp+.4)], .035, METAL, HIERRO, 4)
            if nv == 0 or (nv == 1 and x > 0): S.tubo([(x*.5, 2.1, 16.9), (x, 15, zp+.4)], .035, METAL, HIERRO, 4)
        S.caja((-.5, 2.0, 16.8), (.5, 2.2, 17.05), PINTURA, C)
        if nv < 2:
            y = 9.5; S.caja((-.8, y-.5, zp-.25), (.8, y+.5, zp-.02), PINTURA, HIERRO)
            for u, w in ((-.6, -.4), (.6, -.4), (-.6, .4), (.6, .4)): S.tubo([(u, y+w, zp-.2), (u*1.6, y+w, 8.0)], .018, METAL, NEGRO, 3)
            S.caja((-1.4, y-.55, 7.85), (1.4, y+.55, 8.02), PINTURA, AMARILLO); contenedor(S, T((0, y, 7.85-HC)), VERDE, rng, .1)
        o = objeto(S, f'{nombre}_{nv}'); s = 1 if SPECS[nombre]['x'] < 0 else -1
        B = [[], [((s*1.7, -1.5, 12.2), 1.0), ((s*1.2, -1.2, 3.9), .7)], [((s*1.5, -1.3, 12.6), 1.9), ((-s*1.4, -1., 4.0), 1.0), ((s*1.6, -1.8, 1.7), .8)]][nv]
        if B: cortar(o, [mordisco(p, r, seed+i+nv*4, mat=METAL) for i, (p, r) in enumerate(B)])
        X = Malla()                                             # luces de posicion
        for x in (-.88, .88): X.caja((x-.02, 2.6, zp+.14), (x+.02, fin-.2, zp+.2), NEON, CIAN)
        if nv < 2:
            X.caja((-.09, 2.0, 17.05), (.09, 2.2, 17.22), NEON, rgb(1, .08, .05))
            for x in (-1.9, 1.9): X.caja((x-.3, -2.42, H-.5), (x+.3, -2.36, H-.28), NEON, CALIDO)
        for y in (-2.33, 2.33): X.caja((-2.4, y-.02, 7.24), (2.4 if nv < 2 else -.4, y+.02, 7.32), NEON, CIAN)
        unir(o, objeto(X, 'x'))
        for v in o.data.vertices:                               # inclinacion, pata doblada y pluma caida
            p = v.co; q = p.copy(); lean = (0, .018, .05)[nv]
            if p.y > 5: q.z -= (0, .012, .09)[nv]*(p.y-5)**2; q.x += (0, .01, .03)[nv]*(p.y-5)**2*s
            if nv == 2:
                k = math.exp(-((p.x-s*lx)**2+(p.y+ly)**2)/.5)*max(0, math.sin(min(1, p.z/7.3)*math.pi)); q.x += s*.55*k*(-1); q.y += .5*k
                if p.z > 11.1: q += Vector((noise.noise(p*.9), noise.noise(p*.9+Vector((7, 0, 0))), noise.noise(p*.9+Vector((0, 7, 0)))))*.3
            q.x += lean*p.z*s*.6; q.y -= lean*p.z*.5; v.co = q
        acabar(o, B)
    # escombros: patas tronchadas, vigas en celosia y la caseta aplastada sobre un monticulo
    rng = random.Random(seed+70); m = Malla(); Rr, Hr = 5.2*.62, 1.45
    monticulo(m, Rr, Hr*.92, seed, ESCOMBRO, rgb(1, 1, 1))
    for x in (-lx, lx):
        for y in (-ly, ly):
            h = rng.uniform(.8, 1.7); S0 = m; S0.caja((x-.19, y-.19, 0), (x+.19, y+.19, h), PINTURA, C, 3, None, R(rng.uniform(-.12, .12), 4, 'X')); m.caja((x-.55, y-.16, .1), (x+.55, y+.16, .5), PINTURA, AMARILLO)
    for i in range(8):
        a = i/8*6.283+rng.uniform(-.2, .2); r = rng.uniform(.6, 1.7); L = rng.uniform(1.6, 3.2)
        M = T((r*math.cos(a), r*math.sin(a), Hr*rng.uniform(.45, .8))) @ R(rng.uniform(0, 6.28), 4, 'Z') @ R(rng.uniform(-.35, .35), 4, 'Y')
        for u in (-.24, .24): m.caja((-L/2, u-.06, -.06), (L/2, u+.06, .06), PINTURA, C, 3, None, M)
        for k in range(int(L/.45)): x = -L/2+k*.45; m.tubo([M @ Vector((x, -.24, 0)), M @ Vector((x+.45, .24, 0))], .035, PINTURA, shade(C, .8), 4)
    for i in range(3): contenedor(m, T((rng.uniform(-1.5, 1.5), rng.uniform(-1.6, 1.6), .25)) @ R(rng.uniform(0, 6), 4, 'Z') @ R(rng.uniform(-.2, .2), 4, 'Y'), [CREMA, TURQUESA, GRANATE][i], rng, 1.7, .5)
    chatarra(m, rng, Rr, Hr, 34, C); acabar(objeto(m, f'{nombre}_escombros'), [])

# ---------- almacen ----------
def letrero(m, txt, M, c, tam):
    cu = bpy.data.curves.new('t', 'FONT'); cu.body = txt; cu.align_x = 'CENTER'; cu.align_y = 'CENTER'; cu.size = tam; cu.extrude = .02; cu.resolution_u = 2
    o = bpy.data.objects.new('t', cu); bpy.context.scene.collection.objects.link(o); me = bpy.data.meshes.new_from_object(o.evaluated_get(bpy.context.evaluated_depsgraph_get())); bpy.data.objects.remove(o)
    me.transform(M @ R(math.pi/2, 4, 'X')); n0 = len(m.bm.faces); m.bm.from_mesh(me); m.bm.faces.ensure_lookup_table()
    for f in m.bm.faces[n0:]:
        f.material_index = NEON
        for l in f.loops: l[m.col] = c

def nave(nv, rng):
    W, D, H = 8.4, 5.2, 6.0; S = Malla(); V = []; ze = 4.7; g = .09; AZ = rgb(.1, .27, .36)
    S.caja((-W/2, -D/2, 0), (W/2, D/2, .3), FACHADA, shade(GRIS, .7), 6)
    puertas = (-2.7, 0, 2.7)
    for s, y in ((-1, -D/2), (1, D/2)):                          # fachadas largas: pilastras, puertas enrollables y banda de ventanas
        a, b = (y, y+g) if s < 0 else (y-g, y); f = (0, s, 0)
        S.caja((-W/2, a, 3.1), (W/2, b, 3.45), CHAPA, AZ, 10, f); S.caja((-W/2, a, 4.2), (W/2, b, ze), CHAPA, AZ, 10, f)
        cort = [-W/2]+[e for p in puertas for e in (p-.95, p+.95)]+[W/2]
        for i in range(0, 8, 2): S.caja((cort[i], a, .3), (cort[i+1], b, 3.1), CHAPA, AZ, 4, f)
        for i, p in enumerate(puertas):
            abierta = i == 1 and s < 0; z = 2.3 if abierta else .3
            q = [(p-.95, y-s*.05, z), (p+.95, y-s*.05, z), (p+.95, y-s*.05, 3.1), (p-.95, y-s*.05, 3.1)]; q = q if s < 0 else q[::-1]
            S.caja((p-.95, min(y-s*.03, y-s*.08), z), (p+.95, max(y-s*.03, y-s*.08), 3.1), CHAPA, (CREMA, AMARILLO, CREMA)[i], 6, f)
            S.caja((p-1.05, min(y, y+s*.1), 3.05), (p+1.05, max(y, y+s*.1), 3.2), PINTURA, AMARILLO)
            for u in (-1.03, .95): S.caja((p+u, min(y, y+s*.06), .3), (p+u+.08, max(y, y+s*.06), 3.1), PINTURA, AMARILLO, 3)
            if s < 0: S.caja((p-.9, y-.38, 0), (p+.9, y, .26), FACHADA, shade(GRIS, .5))
        for i in range(12):
            x0, x1 = -W/2+.12+i*.68, -W/2+.12+i*.68+.62; q = [Vector((x0, y-s*.03, 3.47)), Vector((x1, y-s*.03, 3.47)), Vector((x1, y-s*.03, 4.18)), Vector((x0, y-s*.03, 4.18))]
            V.append(q if s < 0 else q[::-1])
        for i in range(7): x = -W/2+.08+i*(W-.16)/6; S.caja((x-.08, min(y, y+s*.05), .3), (x+.08, max(y, y+s*.05), ze), PINTURA, CREMA, 5)
    for x in (-W/2, W/2-g):                                      # hastiales
        S.caja((x, -D/2+g, .3), (x+g, D/2-g, ze), CHAPA, AZ, 5, (-1 if x < 0 else 1, 0, 0))
        P = [(-D/2, ze), (D/2, ze), (0, H-.12)]; A = [S.bm.verts.new((x, *p)) for p in P]; B = [S.bm.verts.new((x+g, *p)) for p in P]
        S.cara(A[::-1], CHAPA, AZ); S.cara(B, CHAPA, AZ)
        for i in range(3): j = (i+1) % 3; S.cara((A[i], A[j], B[j], B[i]), CHAPA, AZ)
        e = -1 if x < 0 else 1; S.caja((min(x+g/2, x+g/2+e*.08), -.55, 4.7), (max(x+g/2, x+g/2+e*.08), .55, 5.2), METAL, HIERRO)
    an = math.atan2(H-.1-ze, D/2); Lr = math.hypot(D/2, H-.1-ze)
    for s in (-1, 1):                                            # cubierta a dos aguas con lucernarios
        M = T((0, 0, H-.1)) @ R(-s*an if s > 0 else an, 4, 'X')
        for i in range(7):
            x0 = -W/2-.12+i*(W+.24)/7; x1 = x0+(W+.24)/7; luz = i in (1, 3, 5)
            for j in range(3):
                y0, y1 = [s*(k/3)*(Lr+.15) for k in (j, j+1)]
                S.caja((x0+.004, min(y0, y1), -.03), (x1-.004, max(y0, y1), .04), CHAPA, rgb(.42, .5, .54) if luz and j == 1 else rgb(.3, .33, .37), 2, None, M)
    S.caja((-W/2-.1, -.16, H-.13), (W/2+.1, .16, H), PINTURA, CREMA, 6)
    for x in (-2.8, 0, 2.8): S.tubo([(x, .5, H-.35), (x, .5, H+.12)], .2, METAL, HIERRO, 8); S.tubo([(x, .5, H+.12), (x, .5, H+.28)], .28, METAL, HIERRO, 8, .04)
    for i in range(4):                                           # porticos y mercancia, visibles por las roturas
        x = -W/2+.5+i*(W-1)/3
        for y in (-D/2+.2, D/2-.2): S.caja((x-.06, y-.06, .3), (x+.06, y+.06, ze), PINTURA, shade(OXIDO, .8), 3)
        for s in (-1, 1): S.tubo([(x, s*(D/2-.2), ze-.1), (x, 0, H-.3)], .07, PINTURA, shade(OXIDO, .8), 4)
    for i in range(11):
        x, y, t = rng.uniform(-3.4, 3.4), rng.uniform(-1.5, 1.6), rng.uniform(.5, .95); S.caja((x-t/2, y-t/2, .31), (x+t/2, y+t/2, .31+t*rng.uniform(.8, 2)), FACHADA, rng.choice([rgb(.42, .27, .13), rgb(.3, .2, .11), shade(AZUL, .7)]))
    return S, V

def almacen():
    W, D, H = 8.4, 5.2, 6.0
    B = [[], [((2.9, -1.7, 5.3), 1.15), ((-3.1, -2.6, 2.2), .85)], [((2.3, -1.0, 5.7), 2.2), ((-3.3, -2.3, 3.0), 1.5), ((-1.2, 1.6, 5.8), 1.3), ((4.2, -.6, 1.7), 1.0)]]
    def vidrios(V, her, rot, rng, tope=99):
        m = Malla()
        for q in V:
            c = sum(q, Vector())/4
            if c.z > tope or min([(c-Vector(p)).length-r for p, r in her] or [9]) < .15 or rng.random() < rot: continue
            i = rng.choice([2, 5, 8, 11, 14]) if rng.random() < .65 else rng.randrange(16); u, v = i % 4/4, i//4/4
            m.cara([m.bm.verts.new(x) for x in q], VENTANA, rgb(1, 1, 1), [(u, v), (u+.25, v), (u+.25, v+.25), (u, v+.25)])
        return objeto(m, 'v')
    for nv in range(3):
        rng = random.Random(8); S, V = nave(nv, rng); rng = random.Random(80+nv); o = objeto(S, f'almacen_{nv}')
        if nv: cortar(o, [mordisco(p, r, 20+i+nv*4, mat=METAL) for i, (p, r) in enumerate(B[nv])])
        unir(o, vidrios(V, B[nv], (0, .2, .6)[nv], rng)); X = Malla()
        if nv < 2:
            M = T((-.6 if nv else 0, -D/2-.16, 5.0)) @ R(-.12*nv, 4, 'Y'); X.caja((-1.75, -.02, -.42), (1.75, .08, .42), PINTURA, NEGRO, 1, None, M); letrero(X, 'MUELLE 7' if not nv else 'MUE LE 7', M @ T((0, -.05, 0)), CIAN, .68)
        for p in (-2.7, 0, 2.7)[:3-nv]: X.caja((p-.35, -D/2-.3, 3.3), (p+.35, -D/2-.02, 3.4), NEON, CALIDO)
        unir(o, objeto(X, 'x'))
        for v in o.data.vertices:                                # la cubierta se hunde
            p = v.co
            if nv and p.z > 3.3: k = math.exp(-((p.x-(2.4 if nv == 2 else 2.8))/2.6)**2)*(.28, .95)[nv-1]*min(1, (p.z-3.3)/2); p.z -= k*(1+.4*noise.noise(p*.8)); p.y *= 1-.05*k
        acabar(o, B[nv])
    rng = random.Random(8); S, V = nave(0, rng); rng = random.Random(88); o = objeto(S, 'almacen_escombros'); Rr, Hr = W*.62, .9
    c = mordisco((0, 0, 0), 1, 31, mat=METAL)
    for v in c.data.vertices: n = v.co.normalized(); v.co = Vector((n.x*(W+3), n.y*(D+3), .75+(20 if n.z > .2 else 0)+.6*noise.noise(Vector((n.x*11, n.y*11, 3)))))
    cortar(o, [c], 3); m = Malla(); monticulo(m, Rr*.92, Hr*.95, 13, ESCOMBRO, rgb(1, 1, 1))
    for i in range(16):                                         # planchas de la cubierta caidas
        a = rng.uniform(0, 6.283); r = rng.uniform(.3, 3.9); z = Hr*max(0, 1-(r/(Rr))**2.2); L, A = rng.uniform(1, 2.2), rng.uniform(.8, 1.3); n0 = len(m.bm.verts)
        cajon(m, (L, A, .05), Matrix(), CHAPA, rng.choice([rgb(.3, .33, .37), rgb(.1, .27, .36), rgb(.42, .5, .54)]), (4, 3, 1)); off = Vector((i*3.1, 0, 0))
        M = T((r*math.cos(a), r*.75*math.sin(a), z+.12)) @ R(rng.uniform(0, 6.28), 4, 'Z') @ R(rng.uniform(-.3, .3), 4, 'X')
        for v in verts_desde(m, n0): v.co.z += .3*noise.noise(v.co*1.5+off); v.co = M @ v.co
    for i in range(6):
        a = rng.uniform(0, 6.28); p = Vector((2.4*math.cos(a), 1.6*math.sin(a), .75)); q = Vector((math.cos(a*3), math.sin(a*3), .1)); m.tubo([p-q*1.2, p+Vector((0, 0, .15)), p+q*1.3-Vector((0, 0, .3))], .08, PINTURA, OXIDO, 4)
    chatarra(m, rng, Rr, Hr, 40, rgb(.1, .27, .36)); unir(o, objeto(m, 'm')); acabar(o, [])

# ---------- muelle y fondo ----------
def suelo():
    m = Malla(); rng = random.Random(3); N = 24
    g = [[m.bm.verts.new((-30+60*i/N, -30+60*j/N, 0)) for j in range(N+1)] for i in range(N+1)]
    for i in range(N):
        for j in range(N): k = rng.uniform(2.3, 2.75); m.cara((g[i][j], g[i+1][j], g[i+1][j+1], g[i][j+1]), HORMIGON, rgb(k*.92, k*1.0, k*1.15))
    def q(x0, x1, z0, z1, h, mat, c): m.caja((x0, -z1, 0), (x1, -z0, h), mat, c, max(1, int(max(x1-x0, z1-z0)/3)))
    BL, AM = rgb(.75, .78, .85), rgb(.95, .55, .08)
    for i in range(-20, 30, 10):                                # juntas de dilatacion
        q(i-.04, i+.04, -29, 29, .006, FACHADA, NEGRO); q(-29, 29, i-.04, i+.04, .006, FACHADA, NEGRO)
    for z in (-13.5-2.12, -13.5+2.12):                          # carriles de las gruas
        q(-29.3, 29.3, z-.3, z+.3, .012, FACHADA, rgb(.16, .17, .2)); q(-29.3, 29.3, z-.07, z+.07, .05, METAL, rgb(.6, .62, .68))
    for z in (-8.9, -8.55): q(-28.8, 28.8, z, z+.13, .018, FACHADA, AM)
    for z in (6.2, 16.2):
        for a, b in ((-28, -11.5), (11.5, 28)): q(a, b, z, z+.13, .018, FACHADA, BL)
    for x in (-28, -22.3, -11.5, 11.5, 22.3, 28): q(x-.06, x+.06, 6.2, 16.2, .018, FACHADA, BL)
    for r0, r1, c in ((11.6, 12.1, CIAN), (3.1, 3.3, BL)):        # circulo central, gastado
        n = 72
        for i in range(n):
            if rng.random() < .1: continue
            a, b = i/n*6.28319, (i+1)/n*6.28319; m.cara([m.bm.verts.new((r*math.cos(t), r*math.sin(t), .02)) for r, t in ((r0, a), (r1, a), (r1, b), (r0, b))], FACHADA, shade(c, .8*rng.uniform(.75, 1)))
    q(-.22, .22, -1.9, 2.0, .02, FACHADA, BL); q(-1.1, 1.1, -1.35, -.95, .021, FACHADA, BL)      # ancla pintada en el centro
    for i in range(14):
        a, b = [math.pi+(j/14)*math.pi for j in (i, i+1)]; m.cara([m.bm.verts.new((r*math.cos(t), r*math.sin(t)-.1, .022)) for r, t in ((1.55, a), (2.0, a), (2.0, b), (1.55, b))], FACHADA, BL)
    for s in (-1, 1):
        for k in range(40):
            a = -30+k*1.5; c = AM if k % 2 else NEGRO; q(a, a+1.5, s*29.6-.4, s*29.6+.4, .056, FACHADA, c); q(s*29.6-.4, s*29.6+.4, a, a+1.5, .055, FACHADA, c)
        for k in range(-3, 4):                                  # bolardos y defensas de goma
            for x, y in ((k*8.4, s*28.7), (s*28.7, k*8.4)):
                m.tubo([(x, y, 0), (x, y, .5)], .2, METAL, HIERRO, 10); m.tubo([(x, y, .46), (x, y, .62)], .3, METAL, AMARILLO, 10)
            for x, y, ax in ((k*8.4+3, s*30.25, 'X'), (s*30.25, k*8.4+3, 'Y')):
                d = Vector((0, .28, 0)) if ax == 'X' else Vector((.28, 0, 0)); p = Vector((x, y, -.95)); m.tubo([p-d, p+d], .72, FACHADA, rgb(.04, .04, .05), 12)
    for x, z in ((-27.6, -26.5), (27.6, -26.5), (-27.6, 26.8), (27.6, 26.8), (-27.6, -3), (27.6, -3)):   # torres de luz
        m.tubo([(x, -z, 0), (x, -z, 6.4)], .12, METAL, HIERRO, 6, .07); m.caja((x-.7, -z-.08, 6.3), (x+.7, -z+.08, 6.45), METAL, HIERRO)
        for u in (-.5, 0, .5): m.caja((x+u-.17, -z-.14, 6.42), (x+u+.17, -z+.14, 6.66), NEON, CALIDO)
    for i in range(24):                                         # charcos
        x, y = rng.uniform(-26, 26), rng.uniform(-26, 26); r = rng.uniform(.6, 1.7); off = Vector((i*7.7, 0, 0)); n = 40; e = rng.uniform(.45, .9); a0 = rng.uniform(0, 3)
        P = []
        for k in range(n): t = k/n*6.28319; u = Vector((math.cos(t), math.sin(t), 0)); rr = r*(1+.6*noise.noise(u*.9+off)+.12*noise.noise(u*2.2+off)); v = R(a0, 3, 'Z') @ Vector((u.x*rr, u.y*rr*e, 0)); P.append(m.bm.verts.new((x+v.x, y+v.y, .012)))
        m.cara(P, CHARCO, rgb(.17, .155, .145))
    acabar(objeto(m, 'suelo'), [], False)

def fondo():
    m = Malla(); rng = random.Random(21); MAR = -3.8
    def edificio(M, w, d, z0, z1, k, mat=FONDO):
        P = [(-w/2, -d/2), (w/2, -d/2), (w/2, d/2), (-w/2, d/2)]
        for j in range(4):
            p, q = P[j], P[(j+1) % 4]; u = round(math.dist(p, q)/1.3)/16; m.cara([m.bm.verts.new(M @ Vector(e)) for e in ((*p, z0), (*q, z0), (*q, z1), (*p, z1))], mat, rgb(k, k, k*1.05), [(0, 0), (u, 0), (u, round((z1-z0)/1.7)/16), (0, round((z1-z0)/1.7)/16)])
        m.cara([m.bm.verts.new(M @ Vector((*p, z1))) for p in P], METAL, rgb(.1, .11, .13))
    for i in range(70):                                         # ciudad al otro lado de la bahia
        a = i/70*6.28319+rng.uniform(-.03, .03); r = rng.uniform(125, 175); edificio(T((r*math.cos(a), r*math.sin(a), MAR)) @ R(a, 4, 'Z'), rng.uniform(9, 16), rng.uniform(10, 20), 0, rng.uniform(8, 46), rng.uniform(.5, 1))
    def barco(M, L, B, h, c, filas):
        X = [(-L/2, .8), (-L/2+2, 1), (L*.34, 1), (L*.44, .62), (L/2, .04)]; lo, hi = [], []
        for x, b in X: lo.append([M @ Vector((x*(.96 if x > 0 else 1), s*b*B/2*.8, MAR-.5)) for s in (-1, 1)]); hi.append([M @ Vector((x, s*b*B/2, MAR+h+(1.6 if x > L*.4 else 0))) for s in (-1, 1)])
        me = [[p.lerp(q, .42) for p, q in zip(a, b)] for a, b in zip(lo, hi)]; V = lambda *p: [m.bm.verts.new(x) for x in p]
        for i in range(4):
            for A, C, col in ((lo, me, rgb(.4, .05, .04)), (me, hi, c)):
                m.cara(V(A[i][0], A[i+1][0], C[i+1][0], C[i][0]), PINTURA, col); m.cara(V(A[i+1][1], A[i][1], C[i][1], C[i+1][1]), PINTURA, col)
            m.cara(V(hi[i][0], hi[i+1][0], hi[i+1][1], hi[i][1]), PINTURA, rgb(.22, .1, .08))
        for A, C, col in ((lo, me, rgb(.4, .05, .04)), (me, hi, c)): m.cara(V(A[0][1], A[0][0], C[0][0], C[0][1]), PINTURA, col)
        z = MAR+h; ny = int(B*.86/2.9); nx = int(L*.6/6.4)
        for i in range(nx):
            alto = rng.randint(max(1, filas-2), filas)
            for j in range(ny):
                for k in range(alto-(rng.random() < .3)):
                    x, y = -L*.24+i*6.5, (j-(ny-1)/2)*2.95; cajon(m, (6.2, 2.75, 2.75), M @ T((x, y, z+k*2.8)), CHAPA, rng.choice(PALETA), (1, 1, 1))
        edificio(M @ T((-L*.4, 0, 0)), 5.5, B*.8, z, z+filas*2.8+6, 1.7); m.caja((-L*.4-3, -B*.5, z+filas*2.8+3.4), (-L*.4+3, B*.5, z+filas*2.8+4.6), PINTURA, CREMA, 1, None, M)
        m.caja((-L*.4-2.8, -1.4, z), (-L*.4-1, 1.4, z+filas*2.8+9), PINTURA, c, 1, None, M)
        for s in (-1, 1): m.caja((-L*.42, s*B*.47-.2, z+filas*2.8+4.8), (-L*.42+.5, s*B*.47+.2, z+filas*2.8+5.3), NEON, rgb(.1, 1, .3) if s < 0 else rgb(1, .1, .08), 1, None, M)
        m.caja((-L*.46, -.5, z+.6), (-L*.42, .5, z+.8), NEON, CALIDO, 1, None, M)
    barco(T((-66, -8, 0)) @ R(1.35, 4, 'Z'), 62, 13, 4.5, rgb(.03, .2, .17), 3); barco(T((74, 22, 0)) @ R(-1.2, 4, 'Z'), 58, 13, 4.5, rgb(.3, .04, .04), 3)
    for x, y, a in ((-52, -44, 1.9), (54, -46, -2.2), (62, 40, 2.4), (90, 62, 2.6), (-92, 58, .4)):      # gruas lejanas
        M = T((x, y, MAR)) @ R(a, 4, 'Z'); c = rgb(.16, .24, .36)
        for u in (-3, 3):
            for v in (-2.6, 2.6): m.caja((u-.4, v-.4, 0), (u+.4, v+.4, 24), PINTURA, c, 1, None, M)
            m.caja((u-.35, -2.6, 9), (u+.35, 2.6, 9.7), PINTURA, c, 1, None, M)
        m.caja((-9, -1.1, 22.6), (24, 1.1, 24), PINTURA, c, 1, None, M); m.caja((-6, -2, 24), (1, 2, 27), CHAPA, rgb(.4, .42, .45), 1, None, M)
        m.tubo([M @ Vector((0, 0, 24)), M @ Vector((0, 0, 33))], .4, PINTURA, c, 4); m.tubo([M @ Vector((0, 0, 32.6)), M @ Vector((22, 0, 24))], .12, PINTURA, c, 3); m.tubo([M @ Vector((0, 0, 32.6)), M @ Vector((-8, 0, 24))], .12, PINTURA, c, 3)
        m.caja((-9, -1.2, 23.2), (24, -1.12, 23.4), NEON, CIAN, 1, None, M); m.caja((-9, 1.12, 23.2), (24, 1.2, 23.4), NEON, CIAN, 1, None, M); m.caja((-.3, -.3, 33), (.3, .3, 33.6), NEON, rgb(1, .08, .05), 1, None, M)
        m.caja((-6, -5, -3), (6, 5, .6), FACHADA, rgb(.2, .22, .26), 1, None, M)
    acabar(objeto(m, 'fondo'), [], False)

# ---------- plataformas (mismas medidas que `platforms` en arenas.ts) ----------
def plataformas():
    m = Malla(); rng = random.Random(9); MAR = -3.8; V = lambda *p: [m.bm.verts.new(x) for x in p]
    # carguero amarrado: cubierta de 56 x 14 a 1.6 m, con proa y popa fuera de la zona de juego
    X = [(-31, .72), (-28, 1), (28, 1), (34, .66), (39, .05)]; Y0, D = 39.5, 1.6
    lo = [[Vector((x*.97, Y0+s*b*5.9, MAR-.6)) for s in (-1, 1)] for x, b in X]; hi = [[Vector((x, Y0+s*b*7, D+(1.5 if x > 30 else 0))) for s in (-1, 1)] for x, b in X]
    me = [[p.lerp(q, .45) for p, q in zip(a, b)] for a, b in zip(lo, hi)]; ROJ, CAS = rgb(.42, .05, .04), rgb(.03, .1, .24)
    for i in range(4):
        for A, C, col in ((lo, me, ROJ), (me, hi, CAS)):
            k = 14 if i == 1 else 2                             # tramos cortos para que la suciedad por vertice varie
            for j in range(k):
                L = lambda F, s, t: F[i][s].lerp(F[i+1][s], t); t0, t1 = j/k, (j+1)/k
                m.cara(V(L(A, 0, t0), L(A, 0, t1), L(C, 0, t1), L(C, 0, t0)), PINTURA, col); m.cara(V(L(A, 1, t1), L(A, 1, t0), L(C, 1, t0), L(C, 1, t1)), PINTURA, col)
        m.cara(V(hi[i][0], hi[i+1][0], hi[i+1][1], hi[i][1]), PINTURA, rgb(.2, .1, .08))
    for A, C, col in ((lo, me, ROJ), (me, hi, CAS)): m.cara(V(A[0][1], A[0][0], C[0][0], C[0][1]), PINTURA, col)
    for k in range(29):                                         # borda baja, con hueco en las pasarelas
        x = -28+k*2
        for y in (32.6, 46.4):
            if y < 40 and min(abs(x+9), abs(x-9)) < 2.3: continue
            m.tubo([(x, y, D), (x, y, D+.55)], .05, METAL, CREMA, 4)
            if k < 28 and not (y < 40 and min(abs(x+11), abs(x+9), abs(x-9), abs(x-7)) < 1.8): m.tubo([(x, y, D+.55), (x+2, y, D+.55)], .05, METAL, CREMA, 4)
    for x in (-9, 9):                                           # pasarelas
        m.caja((x-1.7, 29.4, .6), (x+1.7, 33, .8), METAL, HIERRO, 3)
        for s in (-1, 1): m.caja((x+s*1.62-.08, 29.4, .8), (x+s*1.62+.08, 33, .86), PINTURA, AMARILLO)
    def carga(x0, nx, nz):
        for i in range(nx):
            for j in range(2):
                for k in range(nz): cajon(m, (6.12, 2.76, 2.76), T((x0+3.1+i*6.2, 40.8+j*2.8, D+k*2.8)), CHAPA, rng.choice(PALETA), (6, 2, 3))
    carga(-17.8, 2, 1); carga(-5, 2, 2); carga(7.9, 1, 1)
    m.caja((-26.5, 34.5, D), (-19.5, 45.5, 11.8), PINTURA, CREMA, 4); m.caja((-26.9, 34, 11.8), (-19.1, 46, 12.6), PINTURA, CREMA, 3)
    for z in (3.6, 6.2, 8.8):                                   # ventanas del puente
        for y0 in range(5): m.caja((-19.52, 35.2+y0*2.05, z), (-19.44, 36.6+y0*2.05, z+1.1), NEON if rng.random() < .55 else METAL, CALIDO if rng.random() < .8 else CIAN)
        for x0 in range(3): m.caja((-25.8+x0*2.1, 34.42, z), (-24.4+x0*2.1, 34.52, z+1.1), NEON if (x0+int(z)) % 2 else METAL, CALIDO)
    m.caja((-19.5, 34.6, 10.4), (-19.42, 45.4, 11.5), METAL, NEGRO); m.tubo([(-23, 40, 12.6), (-23, 40, 17)], .16, METAL, HIERRO, 6); m.caja((-23.2, 39.8, 17), (-22.8, 40.2, 17.4), NEON, rgb(1, .08, .05))
    # grua grande del muelle izquierdo
    AM = rgb(.62, .33, .03); n0 = len(m.bm.verts)
    m.caja((-43, .5, -5), (-32, 13.5, .9), FACHADA, rgb(.34, .36, .4), 5); m.caja((-43.05, .45, .7), (-31.95, 13.55, .84), PINTURA, AMARILLO, 5)
    for x in (-41.4, -33.6):
        for y in (2.4, 11.6): m.caja((x-.7, y-.7, .9), (x+.7, y+.7, 17), PINTURA, AM, 8); m.caja((x-.74, y-.74, 1.4), (x+.74, y+.74, 2.2), PINTURA, NEGRO)
        for z in (8, 15.4): m.caja((x-.4, 2.4, z), (x+.4, 11.6, z+.9), PINTURA, AM, 4)
        m.tubo([(x, 2.6, 8.8), (x, 11.4, 15.6)], .22, PINTURA, AM, 5); m.tubo([(x, 11.4, 8.8), (x, 2.6, 15.6)], .22, PINTURA, AM, 5)
    for y in (2.4, 11.6): m.caja((-41.4, y-.4, 15.4), (-33.6, y+.4, 16.3), PINTURA, AM, 4); m.tubo([(-41.2, y, 9), (-33.8, y, 15.6)], .22, PINTURA, AM, 5)
    for y in (5.7, 8.3): m.caja((-47, y-.3, 17), (8, y+.3, 18.4), PINTURA, AM, 18)
    for k in range(19): m.caja((-46.8+k*3, 5.7, 17.4), (-46.5+k*3, 8.3, 17.7), PINTURA, AM)
    m.caja((-46, 4.6, 18.4), (-39.5, 9.4, 21.2), CHAPA, rgb(.42, .44, .48), 3)
    for y in (5.7, 8.3): m.tubo([(-35, y, 18.4), (-35, 7, 26)], .26, PINTURA, AM, 5)
    for x in (-46, -14, 6): m.tubo([(-35, 7, 25.8), (x, 7, 18.4)], .1, METAL, HIERRO, 4)
    m.caja((-35.3, 6.7, 26), (-34.7, 7.3, 26.6), NEON, rgb(1, .08, .05)); m.caja((-47, 5.36, 17.5), (8, 5.4, 17.75), NEON, CIAN, 10)
    for v in verts_desde(m, n0):                                # viga alta, para que no tape el barco desde la camara
        if v.co.z > 12: v.co.z += 5.5
    # contenedores y palets del muelle
    for s, c in ((-1, NARANJA), (1, TURQUESA)):
        contenedor_largo(m, T((s*25.5, -1.5, 0)), c); x = s*21
        for z in range(3): m.caja((x-1.2, -2.7, z*.37), (x+1.2, -.3, z*.37+.34), FACHADA, rgb(.42, .27, .14), 2)
    acabar(objeto(m, 'plataformas'), [])

def contenedor_largo(m, M, c): cajon(m, (6.12, 2.74, 2.78), M, CHAPA, c, (8, 3, 3))

def moviles():
    m = Malla(); contenedor_largo(m, T((0, 0, -1.2)) @ Matrix.Diagonal((1, 1.08, .43, 1)), VERDE)   # contenedor plano colgante
    for x in (-2.8, 2.8):
        for y in (-1.3, 1.3): m.tubo([(x, y, 0), (x*.45, y, 17.9)], .06, METAL, HIERRO, 4)
    acabar(objeto(m, 'carga'), [], False)
    m = Malla(); m.caja((-4, -5, -3), (4, 5, 0), PINTURA, rgb(.2, .28, .36), 4); m.caja((-4.12, -5.12, -.5), (4.12, 5.12, -.15), PINTURA, rgb(.62, .33, .03), 4)
    for s in (-1, 1):
        for y in (-3.6, 0, 3.6): m.tubo([(s*4.25, y, -1.5), (s*4.25, y, -.1)], .34, FACHADA, NEGRO, 8)
        for y in (-4.4, 4.4): m.tubo([(s*3.5, y, 0), (s*3.5, y, .4)], .16, METAL, AMARILLO, 7)
    acabar(objeto(m, 'barcaza'), [], False)

# ---------- todo ----------
comun.POLVO = (.27, .28, .3, 1.)                                # polvo de hormigon mojado, mas oscuro que en la ciudad
preparar({FACHADA: ('Fachada', 'concrete_wall_008'), VENTANA: ('Ventana', 'ventanas', .16, .3, True), METAL: ('Metal', 'rusty_metal_02', .5, .6),
    ESCOMBRO: ('Escombro', 'concrete_debris', .8, 0., None, 1.4), NEON: ('Neon', None, .5), FONDO: ('Fondo', 'fondo', .8, 0, True, 1., 512, 1.),
    CHAPA: ('Chapa', 'chapa', .5, 0., None, 1.6), PINTURA: ('Pintura', 'pintura'), HORMIGON: ('Hormigon', 'hangar_concrete_floor'), CHARCO: ('Charco', None, .2)})
grua('grua_roja', ROJO, 1); grua('grua_azul', AZUL, 2); almacen(); pila('contenedores_a', 1); pila('contenedores_b', 4); suelo(); fondo(); plataformas(); moviles()
exportar(SPECS)
