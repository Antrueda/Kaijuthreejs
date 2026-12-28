"""Construye Costa del Sol en Blender 5.3: faro, chiringuito, caseta de surf y 2 rocas x (entero, danado, en ruinas, escombros),
las plataformas, las dos barcas, el suelo y el fondo. Texturas de Poly Haven (CC0), 1k jpg: rock_face_03, weathered_brown_planks,
pine_bark, blue_metal_plate, concrete_wall_008, concrete_debris y corrugated_iron_02; la arena y la paja las calcula texturas.py."""
import bpy, bmesh, math, random
from mathutils import Vector, Matrix, noise
import comun
from comun import *
import rocas
from rocas import *

# Mismas medidas que src/game/arenas.ts (x, z del juego; Blender usa y = -z)
SPECS = {
 'faro':        dict(x=-14.5, z=-14.0, w=4.8, d=4.8, h=12.8),
 'chiringuito': dict(x=.5,    z=-15.5, w=6.2, d=4.8, h=4.6),
 'roca_grande': dict(x=16.5,  z=-11.5, w=5.4, d=5.4, h=7.2),
 'roca_baja':   dict(x=-16.8, z=10.5,  w=4.4, d=4.4, h=4.5),
 'surf':        dict(x=15.8,  z=12.5,  w=5.0, d=4.4, h=4.0),
}
BLANCO, ROJO, TURQUESA, AMARILLO = rgb(1.5, 1.47, 1.4), rgb(.8, .07, .05), rgb(.1, .62, .62), rgb(1.1, .68, .1)
HIERRO, CALIDO, ARENILLA = rgb(.22, .25, .3), rgb(1, .82, .48), rgb(1, 1, 1)
CLARA, OSCURA = rgb(1.75, 1.45, 1.12), rgb(.95, .72, .52)     # tablas
rocas.PIEDRA = PIEDRA = rgb(1.25, 1.12, .95); rocas.CIMA = (ROCA, rgb(.75, 1.05, .45))

def musgo(m, n0=0, umbral=.62):
    """Verdin arriba y roca mojada y oscura abajo."""
    m.bm.normal_update(); m.bm.faces.ensure_lookup_table()
    for f in m.bm.faces[n0:]:
        if f.material_index != ROCA: continue
        for l in f.loops:
            p = l.vert.co; k = .55+.45*min(1, max(0, (p.z-.15+.35*noise.noise(p*1.1))/.8)) if p.z > -1 else .5
            c = l[m.col]; v = rgb(.75, 1.05, .45) if f.normal.z > umbral+.12*noise.noise(p*.9) else c; l[m.col] = (v[0]*k, v[1]*k, v[2]*k, 1)
rocas.cubrir = musgo

def mata(m, x, y, z, rng, n=9, h=.7, c=(.16, .34, .07)):
    """Hierba de playa: hojas de dos caras."""
    for i in range(n):
        a = rng.uniform(0, 6.283); L = h*rng.uniform(.6, 1.2); u = Vector((math.cos(a), math.sin(a), 0)); s = u.cross(Vector((0, 0, 1)))*.045; b = Vector((x, y, z))+u*rng.uniform(0, .14)
        p, q = b+u*L*.25+Vector((0, 0, L*.6)), b+u*L*.6+Vector((0, 0, L*.85)); k = shade(c, rng.uniform(.7, 1.4))
        for d in (s, -s): m.cara([m.bm.verts.new(v) for v in (b+d, b-d, p-d*.8, p+d*.8)], PINO, k); m.cara([m.bm.verts.new(v) for v in (p+d*.8, p-d*.8, q)], PINO, k)

def remate_roca(cima, H, seed, nv):
    m = Malla(); rng = random.Random(seed*3+nv)
    for i in range([16, 11, 5][nv]): p = cima[rng.randrange(len(cima))]*rng.uniform(.3, .85); mata(m, p.x, p.y, H, rng, 7, .55)
    return objeto(m, 'r')
rocas.remate = remate_roca

# ---------- faro ----------
def torno(m, perfil, mat, color, n=32, M=None):
    """Solido de revolucion cerrado; perfil = [(radio, z)], color(i) por tramo."""
    A = []
    for r, z in perfil: A.append([m.bm.verts.new((M or Matrix()) @ Vector((r*math.cos(i/n*6.28319), r*math.sin(i/n*6.28319), z))) for i in range(n)])
    for j, (a, b) in enumerate(zip(A, A[1:])):
        for i in range(n): e = (i+1) % n; m.cara((a[i], a[e], b[e], b[i]), mat, color(j))
    m.cara(A[0][::-1], mat, color(0)); m.cara(A[-1], mat, color(len(A)-2))

RT = lambda z: 2.18-.62*(z/10.4)**.85                         # radio de la torre
def faro(nv):
    m = Malla()
    torno(m, [(2.42, 0), (2.42, .75), (2.3, .9)], ROCA, lambda j: PIEDRA)
    zs = [.85+i*(10.35-.85)/25 for i in range(26)]
    torno(m, [(RT(z), z) for z in zs], FACHADA, lambda j: ROJO if j//5 % 2 else BLANCO)
    torno(m, [(1.6, 10.2), (2.12, 10.5), (2.12, 10.72)], FACHADA, lambda j: BLANCO)
    for i in range(20):                                       # barandilla
        a, b = [k/20*6.28319 for k in (i, i+1)]; p, q = [Vector((2.03*math.cos(t), 2.03*math.sin(t), 0)) for t in (a, b)]
        m.tubo([p+Vector((0, 0, 10.7)), p+Vector((0, 0, 11.45))], .025, METAL, HIERRO, 4)
        for z in (11.1, 11.45): m.tubo([p+Vector((0, 0, z)), q+Vector((0, 0, z))], .028, METAL, HIERRO, 4)
    torno(m, [(1.25, 10.7), (1.25, 11.05)], FACHADA, lambda j: ROJO)
    if nv < 2: torno(m, [(.62, 11.05), (.8, 11.4), (.62, 11.95)], NEON, lambda j: CALIDO, 16)
    for i in range(10):
        a = i/10*6.28319; p = Vector((1.16*math.cos(a), 1.16*math.sin(a), 0)); m.tubo([p+Vector((0, 0, 11.0)), p+Vector((0, 0, 12.05))], .05, METAL, HIERRO, 4)
    torno(m, [(1.62, 12.0), (1.62, 12.1), (1.3, 12.42), (.7, 12.7), (.3, 12.8)], METAL, lambda j: ROJO, 24)
    # puerta y ventanucos
    for a, z, w, h, c in ((0, .15, 1.0, 1.9, rgb(.1, .28, .36)), (.35, 3.4, .5, .8, None), (-.4, 5.5, .5, .8, None), (.3, 7.6, .45, .7, None), (2.6, 4.4, .5, .8, None), (3.4, 6.8, .5, .8, None)):
        M = R(a, 4, 'Z'); e = (RT(z) if z > 1 else 2.44); m.caja((-w/2-.1, -e-.1, z), (w/2+.1, -e+.5, z+h+.12), FACHADA, BLANCO, 1, None, M)
        m.caja((-w/2, -e-.14, z+.06), (w/2, -e+.3, z+h), TABLON if c else NEON, c or (CALIDO if a in (.35, 2.6) else rgb(.05, .09, .13)), 1, None, M)
    for i in range(3): m.caja((-.8, -2.6-.28*(3-i), 0), (.8, -2.3, .13*(i+1)), ROCA, PIEDRA, 2)
    return m

def cascotes(m, rng, Rr, Hr, n, colores, mat=FACHADA):
    for i in range(n):
        a = rng.uniform(0, 6.283); r = Rr*rng.uniform(.1, 1.2)**.8; s = rng.uniform(.25, .95); z = Hr*max(0, 1-(r/(Rr*1.12))**2.2)
        m.casco((r*math.cos(a), r*math.sin(a), z+s*.12), (s*1.4, s*1.1, s*.6), mat, rng.choice(colores), rng, R(rng.uniform(0, 6.28), 4, 'Z') @ R(rng.uniform(-.6, .6), 4, 'X'), 12)

def hacer_faro():
    # hacia el centro de la arena: +x, -y
    B = [[], [((1.4, -1.3, 7.2), 1.0), ((.3, -2.1, 3.0), .85)], [((1.1, -.9, 10.6), 1.75), ((-1.4, -1.2, 6.6), 1.15), ((1.5, -1.3, 3.6), 1.3), ((-.3, 1.7, 8.6), 1.0)]]
    for nv in range(3):
        rng = random.Random(40+nv); o = objeto(faro(nv), f'faro_{nv}')
        if nv: cortar(o, [mordisco(p, r, 11+i+nv*4) for i, (p, r) in enumerate(B[nv])]); unir(o, varillas(o, B[nv], rng, 8*nv))
        if nv: X = Malla(); cascotes(X, rng, 2.6, 0, 9*nv, (BLANCO, ROJO)); unir(o, objeto(X, 'x'))
        acabar(o, B[nv])
    st = SPECS['faro']; Rr = st['w']*.62; Hr = 1.45; rng = random.Random(5); m = Malla()
    monticulo(m, Rr, Hr, 3, ESCOMBRO, POLVO); cascotes(m, rng, Rr, Hr, 46, (BLANCO, BLANCO, ROJO)); cascotes(m, rng, Rr*.9, Hr, 14, (PIEDRA,), ROCA)
    for i in range(7): a = rng.uniform(0, 6.28); p = Vector((Rr*.8*math.cos(a), Rr*.8*math.sin(a), Hr*.4)); m.tubo([p, p+Vector((rng.uniform(-1, 1), rng.uniform(-1, 1), .5)), p+Vector((rng.uniform(-1.6, 1.6), rng.uniform(-1.6, 1.6), .3))], .035, METAL, HIERRO, 5)
    M = T((.5, -.9, .75)) @ R(1.15, 4, 'X') @ R(.4, 4, 'Y'); torno(m, [(1.5, 0), (1.2, .3), (.6, .6), (.25, .7)], METAL, lambda j: ROJO, 20, M)
    acabar(objeto(m, 'faro_escombros'), [])

# ---------- casetas ----------
def techo_paja(m, W, D, alero, cumb, rng):
    """Dos aguas de paja en tres tandas, con el borde deshilachado."""
    A = math.atan2(cumb-alero, D/2); L = math.hypot(cumb-alero, D/2)
    for s in (0, 1):
        M = T((0, 0, cumb)) @ R(s*math.pi, 4, 'Z') @ R(-A, 4, 'X')
        for k in range(3):
            a, b = L*k/3-(.05 if k else 0), L*(k+1)/3+.3; z = -.1*k; g = round(W/.3)
            for i in range(g):                                  # cada haz es una cuna: grueso arriba, fino en la punta
                x0, x1 = -W/2+W*i/g, -W/2+W*(i+1)/g; e = b+rng.uniform(-.16, .14); t = z+rng.uniform(-.03, .03); c = shade(ARENILLA, rng.uniform(.8, 1.2)*(1.0-.1*k))
                q = [m.bm.verts.new(M @ Vector(p)) for p in ((x0, a, t-.12), (x1, a, t-.12), (x1, e, t-.1), (x0, e, t-.1), (x0, a, t+.1), (x1, a, t+.1), (x1, e, t-.03), (x0, e, t-.03))]
                for f in ((3, 2, 1, 0), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)): m.cara([q[i] for i in f], PAJA, c)
    m.tubo([(-W/2-.1, 0, cumb+.02), (0, 0, cumb+.05), (W/2+.1, 0, cumb+.02)], .16, PAJA, shade(ARENILLA, .8), 8)

def pared(m, L, E, z0, z1, hue, M, color, rng):
    """Tablas horizontales con huecos (x, z0, z1, ancho) y marco blanco."""
    mat = PINTURA if color == TURQUESA else TABLON
    n = round((z1-z0)/.24)
    for i in range(n):
        a, b = [z0+(z1-z0)*k/n for k in (i, i+1)]; xs = [-L/2, L/2]
        for x, h0, h1, w in hue:
            if h0-.05 < (a+b)/2 < h1+.05: xs += [x-w/2, x+w/2]
        xs.sort()
        for p, q in zip(xs[::2], xs[1::2]):
            if q-p > .05: m.caja((p, -E-.05, a+.012), (q, -E+.07, b-.012), mat, shade(color, rng.uniform(.8, 1.15)), max(1, round((q-p)/1.2)), None, M)
    for x, h0, h1, w in hue:
        for p, q in (((x-w/2-.07, h0-.07), (x-w/2+.03, h1+.07)), ((x+w/2-.03, h0-.07), (x+w/2+.07, h1+.07)), ((x-w/2, h1-.02), (x+w/2, h1+.07)), ((x-w/2, h0-.07), (x+w/2, h0+.02))):
            m.caja((p[0], -E-.1, p[1]), (q[0], -E+.1, q[1]), PINTURA, BLANCO, 1, None, M)

def tabla_surf(m, M, c, c2):
    """Tabla de 2 m de pie, de canto redondeado."""
    n = 18; A = []
    for y in (-.035, .035): A.append([m.bm.verts.new(M @ Vector((.27*math.cos(i/n*6.28319)*(1-.12*math.sin(i/n*6.28319)), y, 1.05+1.05*math.sin(i/n*6.28319)))) for i in range(n)])
    m.cara(A[0], PINTURA, c); m.cara(A[1][::-1], PINTURA, c)
    for i in range(n): e = (i+1) % n; m.cara((A[0][e], A[0][i], A[1][i], A[1][e]), PINTURA, c2)
    for y in (-.045, .045): m.caja((-.03, min(y, y*.7), .12), (.03, max(y, y*.7), 1.98), PINTURA, c2, 1, None, M)

def casa(tipo, rng):
    """Casetas de madera sobre una tarima. Las dos miran a -y (camara) y tienen hueco tambien en +y."""
    st = SPECS[tipo]; m = Malla(); bar = tipo == 'chiringuito'; W, D, H = st['w']-.7, st['d']-.8, st['h']; col = CLARA if bar else TURQUESA; ZT = .42; alero = H-1.15
    for i in range(round(st['d']/.3)): y = -st['d']/2+.3*i; m.caja((-st['w']/2, y+.012, ZT-.1), (st['w']/2, y+.288, ZT), TABLON, shade(OSCURA, rng.uniform(.8, 1.15)), 4)
    for x in (-1, 0, 1):
        for y in (-1, 1): m.tubo([(x*(st['w']/2-.25), y*(st['d']/2-.25), 0), (x*(st['w']/2-.25), y*(st['d']/2-.25), ZT-.1)], .13, CORTEZA, OSCURA, 7)
    m.caja((-W/2+.5, -D/2+.5, ZT), (W/2-.5, D/2-.5, alero-.1), TABLON, rgb(.1, .075, .06), 3)
    frente = [(-.55, 1.35, 2.55, 3.1), (1.95, ZT+.05, 2.45, .95)] if bar else [(-1.0, 1.25, 2.3, 1.3), (1.05, ZT+.05, 2.35, 1.0)]
    for lado in range(4):
        L, E = (W, D/2) if lado % 2 == 0 else (D, W/2); pared(m, L, E, ZT, alero, frente if lado == 0 else [(0, 1.25, 2.3, 1.1)], R(lado*math.pi/2, 4, 'Z'), col, rng)
    for x in (-1, 1):
        for y in (-1, 1): m.caja((x*W/2-.1, y*D/2-.1, ZT), (x*W/2+.1, y*D/2+.1, alero+.05), PINTURA, BLANCO, 3)
    for s in (0, 1):                                            # hastiales
        M = R(s*math.pi+math.pi/2, 4, 'Z')
        for i in range(5): z = alero+i*(H-alero)/5; w = D/2*(1-(i+.5)/5); m.caja((-w, -W/2-.03, z), (w, -W/2+.07, z+(H-alero)/5-.012), TABLON if bar else PINTURA, shade(col, rng.uniform(.8, 1.1)), 1, None, M)
    if bar:
        techo_paja(m, st['w']+.5, st['d']+.35, alero-.05, H-.02, rng)
        m.caja((-2.2, -D/2-.42, 1.2), (1.1, -D/2+.1, 1.32), TABLON, OSCURA, 3)
        for i in range(9): m.tubo([(-1.95+i*.36, -D/2+.34, 1.62), (-1.95+i*.36, -D/2+.34, 1.85), (-1.95+i*.36, -D/2+.34, 2.02)], .055, NEON, rng.choice([rgb(.1, .5, .3), rgb(.75, .3, .08), rgb(.75, .65, .3), rgb(.55, .08, .12), rgb(.12, .4, .65)]), 6, .02)
        m.caja((-2.1, -D/2+.2, 1.55), (1.0, -D/2+.45, 1.62), TABLON, OSCURA, 2)
        for x in (-1.7, -.6, .5): torno(m, [(.06, 0), (.06, .72), (.2, .74), (.2, .82)], TABLON, lambda j: OSCURA, 10, T((x, -D/2-.62, ZT-.42)))
        m.caja((-1.5, -1.5, H-.72), (1.5, -1.38, H), PINTURA, ROJO, 3); letrero(m, 'TIKI BAR', T((0, -1.52, H-.36)), CALIDO, .56)
        for i in range(12): m.casco((-W/2+i*W/11, -st['d']/2-.12, alero-.3-.13*math.sin(i/11*math.pi*3)**2), (.13, .13, .13), NEON, rng.choice([CALIDO, rgb(1, .4, .25), rgb(.4, .85, 1)]), rng, None, 14)
    else:
        A = math.atan2(1.05, st['d']/2+.1)
        for s in (0, 1): m.caja((-st['w']/2-.15, -.02, -.1), (st['w']/2+.15, math.hypot(1.05, st['d']/2)+.25, -.02), CHAPA, rgb(1.7, .5, .32), 6, None, T((0, 0, H)) @ R(s*math.pi, 4, 'Z') @ R(-A, 4, 'X'))
        m.tubo([(-st['w']/2-.16, 0, H-.04), (st['w']/2+.16, 0, H-.04)], .09, METAL, ROJO, 8)
        for i in range(9):                                      # toldo a rayas
            x = -1.95+i*.21; q = [m.bm.verts.new(p) for p in ((x, -D/2-.06, 2.62), (x+.21, -D/2-.06, 2.62), (x+.21, -D/2-.72, 2.36), (x, -D/2-.72, 2.36))]
            for f in ((3, 2, 1, 0), (0, 1, 2, 3)): m.cara([m.bm.verts.new(q[k].co) for k in f], PINTURA, AMARILLO if i % 2 else BLANCO)
        m.caja((-1.0, -1.3, H-.78), (1.0, -1.18, H), PINTURA, BLANCO, 2); letrero(m, 'SURF', T((0, -1.32, H-.38)), rgb(.85, .12, .06), .66)
        for i, (c, c2) in enumerate(((AMARILLO, ROJO), (BLANCO, rgb(.08, .3, .7)), (rgb(.95, .3, .2), BLANCO))): tabla_surf(m, T((-W/2-.12, -.8+i*.75, ZT-.05)) @ R(math.pi/2, 4, 'Z') @ R(.1, 4, 'X'), c, c2)
        tabla_surf(m, T((W/2+.16, .2, ZT-.05)) @ R(-math.pi/2, 4, 'Z') @ R(.1, 4, 'X'), rgb(.1, .5, .75), AMARILLO)
    for i in range(2): m.caja((1.3 if bar else .5, -st['d']/2-.3*(2-i), 0), (2.6 if bar else 1.6, -st['d']/2+.05, .15*(i+1)), TABLON, OSCURA, 2)
    return m

def tablones(m, rng, n, radio, Hr, colores):
    for i in range(n):
        a = rng.uniform(0, 6.283); r = radio*rng.uniform(.15 if Hr else .95, 1.2); L = rng.uniform(.6, 2.) if Hr else rng.uniform(.4, .9); z = Hr*max(0, 1-(r/(radio*1.12))**2.2)+.1
        M = T((r*math.cos(a), r*math.sin(a), z)) @ R(rng.uniform(0, 6.28), 4, 'Z') @ R(rng.uniform(-.5, .5) if Hr else rng.uniform(-.1, .1), 4, 'Y'); m.caja((-L/2, -.12, -.035), (L/2, .12, .035), TABLON, shade(rng.choice(colores), rng.uniform(.65, 1.1)), 2, None, M)

def caseta(tipo, lado):
    st = SPECS[tipo]; w, d, h = st['w']/2, st['d']/2, st['h']; col = (CLARA, OSCURA) if tipo == 'chiringuito' else (TURQUESA, BLANCO, OSCURA)
    B = [[], [((lado*w*.85, -d*.8, h*.72), .95), ((-lado*w*.5, -d*.9, h*.35), .6)], [((lado*w*.7, -d*.5, h*.95), 1.7), ((-lado*w*.85, -d*.7, h*.5), 1.1), ((lado*w*.1, d*.7, h*.9), 1.1), ((0, -d, h*.35), .75)]]
    for nv in range(3):
        o = objeto(casa(tipo, random.Random(9)), f'{tipo}_{nv}'); rng = random.Random(70+nv)
        if nv: cortar(o, [mordisco(p, r, 21+i+nv*3, (1, 1, .9), TABLON) for i, (p, r) in enumerate(B[nv])])
        X = Malla(); tablones(X, rng, [0, 9, 24][nv], w*1.02, 0, col); unir(o, objeto(X, 'x')); acabar(o, B[nv])
    rng = random.Random(80); m = Malla(); Rr = st['w']*.62; Hr = .9; monticulo(m, Rr*.95, Hr*.9, 6, ARENA, shade(ARENILLA, .75)); tablones(m, rng, 80, Rr, Hr, col)
    for i in range(16 if tipo == 'chiringuito' else 0):         # haces de paja caidos
        a = rng.uniform(0, 6.28); r = Rr*rng.uniform(.1, .95); m.casco((r*math.cos(a), r*math.sin(a), Hr*(1-(r/Rr/1.12)**2)+.12), (1.5, .8, .3), PAJA, shade(ARENILLA, rng.uniform(.7, 1.1)), rng, R(rng.uniform(0, 6), 4, 'Z') @ R(rng.uniform(-.4, .4), 4, 'X'), 16)
    if tipo == 'surf':
        for i, c in enumerate((AMARILLO, BLANCO, ROJO)): tabla_surf(m, T((-1.2+i*1.1, -1+i*.5, .7)) @ R(i*1.3, 4, 'Z') @ R(1.25, 4, 'X'), c, TURQUESA)
        for i in range(4): m.caja((-1.1, -.7, -.03), (1.1, .7, .03), CHAPA, rgb(1.7, .5, .32), 3, None, T((rng.uniform(-1.4, 1.4), rng.uniform(-1.2, 1.2), .95)) @ R(rng.uniform(0, 6), 4, 'Z') @ R(rng.uniform(-.4, .4), 4, 'X'))
    acabar(objeto(m, f'{tipo}_escombros'), [])

# ---------- plataformas (mismas medidas que `platforms` en arenas.ts) ----------
def palmera(m, h, rng, inclina=.18):
    """Tronco curvo en el origen y 13 hojas con foliolos de dos caras."""
    a = rng.uniform(0, 6.28); u = Vector((math.cos(a), math.sin(a), 0)); K = 9; P = [Vector((0, 0, -.3+(h+.3)*k/K))+u*h*inclina*(k/K)**1.8 for k in range(K+1)]
    for k in range(K): m.tubo([P[k], P[k].lerp(P[k+1], .5), P[k+1]], .25-.012*k, CORTEZA, shade(rgb(1.7, 1.35, 1.0), .85+.25*(k % 2)), 8, .2-.012*k)
    c = P[-1]
    for i in range(5): b = i/5*6.28; m.casco(c+Vector((.22*math.cos(b), .22*math.sin(b), -.18)), (.3, .3, .34), CORTEZA, rgb(.55, .38, .22), rng, None, 14)
    for i in range(13):
        a = i/13*6.28319*2+rng.uniform(-.2, .2); u = Vector((math.cos(a), math.sin(a), 0)); lado = Vector((-u.y, u.x, 0)); L = h*rng.uniform(.44, .56); sube = rng.uniform(.15, .95); g = 17; v = shade(rgb(.035, .11, .016), rng.uniform(.75, 1.35))
        q = [c+u*L*t+Vector((0, 0, L*(sube*t-(.45+sube)*t*t*1.05))) for t in [k/g for k in range(g+1)]]
        m.tubo(q[::4]+[q[-1]], .035, PINO, rgb(.2, .24, .07), 4, .012)
        for k in range(1, g):
            an = L*.27*math.sin(math.pi*(k+.6)/(g+1))**.7
            for s in (-1, 1):
                punta = q[min(g, k+2)]+lado*s*an+Vector((0, 0, -an*.45)); w = [q[k], q[k].lerp(q[k+1], .62), punta]; w = w if s > 0 else [w[1], w[0], w[2]]
                m.cara([m.bm.verts.new(p) for p in w], PINO, shade(v, rng.uniform(.85, 1.2))); m.cara([m.bm.verts.new(p-Vector((0, 0, .012))) for p in w[::-1]], PINO, shade(v, .6))

def poste(m, p, z0, z1, r=.14, c=OSCURA): m.tubo([(p[0], p[1], z0), (p[0], p[1], (z0+z1)/2), (p[0], p[1], z1)], r, CORTEZA, c, 8)

def plataformas():
    m = Malla(); rng = random.Random(4)
    # torre de socorrista: x 0, y 4, 5 x 5, arriba a 3.4
    for i in range(17): y = 1.5+i*5/17; m.caja((-2.5, y+.012, 3.26), (2.5, y+5/17-.012, 3.4), TABLON, shade(CLARA, rng.uniform(.8, 1.1)), 4)
    m.caja((-2.55, 1.44, 2.98), (2.55, 1.54, 3.3), PINTURA, ROJO, 4); m.caja((-2.55, 6.46, 2.98), (2.55, 6.56, 3.3), PINTURA, ROJO, 4); m.caja((-2.55, 1.5, 2.98), (-2.45, 6.5, 3.3), PINTURA, BLANCO, 4); m.caja((2.45, 1.5, 2.98), (2.55, 6.5, 3.3), PINTURA, BLANCO, 4)
    letrero(m, 'SOCORRISTA', T((0, 1.43, 3.14)), BLANCO, .3)
    for x in (-1, 1):
        for y in (-1, 1): m.tubo([(x*2.45, 4+y*2.45, 0), (x*2.2, 4+y*2.2, 3.2)], .15, CORTEZA, OSCURA, 8)
        m.tubo([(x*2.4, 1.65, .4), (x*2.25, 6.2, 3.0)], .08, TABLON, OSCURA, 5); m.tubo([(x*2.4, 6.35, .4), (x*2.25, 1.8, 3.0)], .08, TABLON, OSCURA, 5)
    m.tubo([(-2.4, 6.35, .4), (2.2, 6.2, 3.0)], .08, TABLON, OSCURA, 5)
    for i in range(12):                                         # aro salvavidas y mastil con bandera
        a, b = [k/12*6.28319 for k in (i, i+1)]; f = lambda t: (1.75+.34*math.cos(t), 1.36, 2.55+.34*math.sin(t)); m.tubo([f(a), f(b)], .085, PINTURA, ROJO if i % 3 == 0 else BLANCO, 8)
    m.tubo([(2.42, 6.42, 3.2), (2.42, 6.42, 6.0)], .05, METAL, BLANCO, 6)
    for inv in (0, 1): q = [(2.42, 6.42, 5.95), (3.5, 6.5, 5.85), (3.45, 6.36, 5.3), (2.42, 6.42, 5.35)]; m.cara([m.bm.verts.new(p) for p in (q[::-1] if inv else q)], PINTURA, ROJO if inv else AMARILLO)
    # tarima de subida: x -3.8, y 4, 2.4 x 3, arriba a 1.1
    for i in range(10): y = 2.5+i*.3; m.caja((-5, y+.012, .98), (-2.6, y+.288, 1.1), TABLON, shade(CLARA, rng.uniform(.8, 1.1)), 2)
    for k in range(4):
        z = .02+k*.24
        for a, b in (((-4.98, 2.5), (-2.62, 2.58)), ((-4.98, 5.42), (-2.62, 5.5)), ((-4.98, 2.5), (-4.9, 5.5)), ((-2.7, 2.5), (-2.62, 5.5))): m.caja((*a, z), (*b, z+.215), TABLON, shade(OSCURA, rng.uniform(.8, 1.1)), 2)
    # rocas que suben hasta la grande
    bloque(m, 11.4, 14, 4, 4, 0, 2.4, 3, False); bloque(m, 22.6, 14.5, 4.6, 4.6, 0, 4.8, 6, False)
    bloque(m, 4, 37, 8, 5.5, -5.2, 2.6, 9, False, 2.2); bloque(m, -36, 24.5, 5.5, 6, -5.2, 3.4, 11, False, 2.2)   # farallones
    for i in range(26): cx, cy, w, d, z = (4, 37, 3.8, 2.5, 2.6) if i % 2 else (-36, 24.5, 2.5, 2.8, 3.4); mata(m, cx+rng.uniform(-w, w), cy+rng.uniform(-d, d), z, rng, 7, .5)
    n1 = len(m.bm.faces)
    for i in range(26):
        cx, cy, w = (11.4, 14, 4) if i % 2 else (22.6, 14.5, 4.6); a = rng.uniform(0, 6.28); u = Vector((math.cos(a), math.sin(a), 0)); u /= max(abs(u.x), abs(u.y)); t = rng.uniform(.5, 1.3); m.casco(Vector((cx, cy, t*.25))+u*w*.5, (t*1.5, t*1.2, t*1.3), ROCA, shade(PIEDRA, rng.uniform(.75, 1)), rng, R(a, 4, 'Z'), 16)
    musgo(m, n1, .9)
    for i in range(20): cx, cy, w, z = (11.4, 14, 1.8, 2.4) if i % 2 else (22.6, 14.5, 2.1, 4.8); mata(m, cx+rng.uniform(-w, w), cy+rng.uniform(-w, w), z, rng, 7, .5)
    # embarcadero: x 28.5..47.5, y -4..2, arriba a 0.5
    n = 62
    for i in range(n): x = 28.5+i*19/n; m.caja((x+.012, -4+rng.uniform(-.06, .06), .4), (x+19/n-.012, 2+rng.uniform(-.06, .06), .5), TABLON, shade(CLARA, rng.uniform(.65, 1.05)), 3)
    for y in (-3.5, -1, 1.5): m.caja((28.5, y-.12, .1), (47.4, y+.12, .4), TABLON, OSCURA, 10)
    for i in range(7):
        x = 29.6+i*2.95
        for y in (-3.95, 1.95):
            poste(m, (x, y), -6, 1.35 if x < 41 else .55, .17)
            if x < 41: m.caja((x-.2, y-.2, 1.35), (x+.2, y+.2, 1.42), PINTURA, BLANCO)
            if x < 40: m.tubo([(x+2.95*k/6, y, 1.2-.3*(1-(k/3-1)**2)) for k in range(7)], .035, PAJA, shade(ARENILLA, .9), 5)
        m.tubo([(x, -3.95, -2.6), (x, 1.95, -.2)], .08, TABLON, OSCURA, 5)
    # quiosco del final: x 44.5, y -1, 5 x 5, arriba a 3.6
    for x in (42.2, 46.8):
        for y in (-3.3, 1.3): poste(m, (x, y), .4, 3.3, .13, CLARA)
    for i in range(17): y = -3.5+i*5/17; m.caja((42, y+.012, 3.46), (47, y+5/17-.012, 3.6), TABLON, shade(CLARA, rng.uniform(.8, 1.1)), 4)
    for lado in range(4):                                       # flecos de paja alrededor
        M = T((44.5, -1, 0)) @ R(lado*math.pi/2, 4, 'Z')
        for i in range(17):
            x = -2.55+i*.3; e = 2.95+rng.uniform(-.12, .1); q = [M @ Vector(p) for p in ((x, -2.52, 3.55), (x, -2.8, e), (x+.3, -2.8, e), (x+.3, -2.52, 3.55))]; c = shade(ARENILLA, rng.uniform(.8, 1.15))
            m.cara([m.bm.verts.new(p) for p in q], PAJA, c); m.cara([m.bm.verts.new(p) for p in q[::-1]], PAJA, shade(c, .6))
    for i in range(12): m.caja((42.6+i*.31, -3.2, .5), (42.6+i*.31+.29, -3.1, 1.45), PINTURA, TURQUESA if i % 2 else BLANCO, 2)
    m.caja((42.5, -3.4, 1.45), (46.45, -2.75, 1.55), TABLON, CLARA, 4); m.caja((43.3, -3.62, 2.75), (45.7, -3.54, 3.2), PINTURA, ROJO, 2); letrero(m, 'HELADOS', T((44.5, -3.63, 2.98)), BLANCO, .36)
    # hierba, rocas y conchas
    n0 = len(m.bm.faces)
    for i in range(40):
        x, y = rng.choice([(rng.uniform(-28, 28), rng.choice([-1, 1])*rng.uniform(25, 29)), (rng.choice([-1, 1])*rng.uniform(25, 29), rng.uniform(-28, 28))])
        if x > 24 and -6 < y < 4: continue
        s = rng.uniform(.25, .8); m.casco((x, y, s*.12), (s*1.6, s*1.3, s*.8), ROCA, shade(PIEDRA, rng.uniform(.7, 1)), rng, R(rng.uniform(0, 6), 4, 'Z'), 13)
        for _ in range(3): mata(m, x+rng.uniform(-1, 1), y+rng.uniform(-.7, .7), 0, rng, 8, .75)
    musgo(m, n0, 2); o = acabar(objeto(m, 'plataformas'), [], False)
    # palmeras: cada una es un nodo aparte para que el juego las meza; dentro de la arena no hay ninguna que estorbe
    for i, (x, y, h) in enumerate(((-26.5, 26, 8.2), (-23.6, 27.4, 6.4), (26.8, 25.2, 7.8), (24.2, 27.3, 6.2), (-27, -25, 7.6), (26.2, -25.8, 7.2), (12.4, 27.4, 8.4), (14.8, 28, 6.6), (-8, -28, 5.6), (-28, 2.5, 7.4), (28, -10.5, 6.6), (28, 11, 7.6))):
        q = Malla(); palmera(q, h, random.Random(100+i)); hojas = acabar(objeto(q, f'hojas_{i}'), [], False)
        e = bpy.data.objects.new(f'palmera_{i}', None); bpy.context.scene.collection.objects.link(e); e.location = (x, y, 0); hojas.parent = e; e.parent = o

def barca(nombre, largo, casco, franja, seed):
    """Barca de pesca; origen en el centro de la cubierta. La cubierta cubre la huella 6 x largo; proa y motor sobresalen."""
    m = Malla(); rng = random.Random(seed); a = largo/2; Y = [-a, -a*.5, 0, a*.5, a*.86, a+.9, a+1.9, a+2.6]; W = [3.0, 3.05, 3.08, 3.05, 3.02, 2.2, 1.1, .08]; filas = []
    for y, w in zip(Y, W):
        sube = max(0, (y-a*.6))*.09; f = []
        for k, (e, z) in enumerate(((.12, -3.35), (.62, -3.0), (.86, -2.0), (.95, -.9), (1.0, -.25), (1.0, .32))): f.append((w*e, y-(0 if y < a else .5*(1-k/5)), z+sube*(k/5)))
        filas.append([m.bm.verts.new((-x, p, z)) for x, p, z in f[::-1]]+[m.bm.verts.new((x, p, z)) for x, p, z in f])
    n = len(filas[0]); banda = lambda i: BLANCO if i in (0, 10) else franja if i in (1, 9) else casco if i in (2, 8) else rgb(.45, .09, .06)
    for p, q in zip(filas, filas[1:]):
        for i in range(n-1): m.cara((p[i], q[i], q[i+1], p[i+1]), PINTURA, banda(i))
        for i, s in ((0, 1), (n-1, -1)):                        # cara interior de la borda y regala
            u, v = p[i].co, q[i].co; d = Vector((s*.12, 0, 0)); w = [u, v, v+d, u+d]; w = [m.bm.verts.new(x) for x in w]; m.cara(w if s < 0 else w[::-1], TABLON, OSCURA)
            w = [m.bm.verts.new(x) for x in (u+d, v+d, v+d-Vector((0, 0, .5)), u+d-Vector((0, 0, .5)))]; m.cara(w if s < 0 else w[::-1], PINTURA, BLANCO)
    m.cara(filas[0], PINTURA, casco)
    g = round((largo+2)/.32)
    for i in range(g):
        y = -a+i*(largo+1.9)/g; k = min(1, max(0, (a+2.6-y-.32)/2.7)); w = 2.93*(k**.75 if y+.32 > a else 1)
        m.caja((-w, y+.01, -.1), (w, y+(largo+1.9)/g-.01, 0), TABLON, shade(CLARA, rng.uniform(.75, 1.05)), 3)
    m.tubo([(0, a+.75, 0), (0, a+.75, 5.2)], .1, CORTEZA, CLARA, 8, .06); m.tubo([(0, a+.75, 5.0), (0, a+2.55, .7)], .02, METAL, NEGRO, 4)
    for s in (-1, 1): m.tubo([(0, a+.75, 5.0), (s*2.95, a*.55, .32)], .02, METAL, NEGRO, 4)
    for inv in (0, 1): q = [(0, a+.75, 5.1), (0, a-.35, 4.8), (0, a+.75, 4.5)]; m.cara([m.bm.verts.new(p) for p in (q[::-1] if inv else q)], PINTURA, franja)
    m.caja((-.5, -a-.55, -1.9), (.5, -a+.0, -.1), METAL, HIERRO, 2); m.caja((-.4, -a-.5, -.1), (.4, -a-.02, .55), PINTURA, BLANCO, 2)
    for s in (-1, 1):                                           # defensas colgadas
        for y in (-a*.6, 0, a*.6): m.tubo([(s*3.2, y, -.2), (s*3.22, y, -.35), (s*3.22, y, -.95), (s*3.2, y, -1.1)], .15, PINTURA, ROJO if y else BLANCO, 8)
    for i in range(3): torno(m, [(.34, 0), (.36, .08), (.3, .16)], PAJA, lambda j: shade(ARENILLA, .9), 14, T((-2.3+i*.1, -a+.6+i*.02, .16*i)))
    acabar(objeto(m, nombre), [], False)

# ---------- suelo y fondo ----------
def suelo():
    m = Malla(); N = 48; g = [[m.bm.verts.new((-30+60*i/N, -30+60*j/N, 0)) for j in range(N+1)] for i in range(N+1)]
    for i in range(N):
        for j in range(N):
            f = m.cara((g[i][j], g[i+1][j], g[i+1][j+1], g[i][j+1]), ARENA, ARENILLA)
            for l in f.loops:                                   # humeda y oscura cerca del agua
                p = l.vert.co; e = 30-max(abs(p.x), abs(p.y)); h = min(1, max(0, (e+1.6*noise.noise(p*.22)-.4)/2.6)); k = 1+.16*noise.noise(p*.13)+.07*noise.noise(p*.45); l[m.col] = (.9*k*(.6+.4*h), .86*k*(.6+.4*h), .8*k*(.66+.34*h), 1)
    rng = random.Random(12)
    for i in range(46):                                         # paso de tablas del chiringuito al embarcadero
        t = i/45; x = 3.6+t*24.8; y = 11.8-12.8*min(1, max(0, (t-.12)/.6)); d = math.atan2(-12.8/.6*(1 if .12 < t < .72 else 0), 24.8)
        m.caja((-.24, -1.0, 0), (.24, 1.0, .035), TABLON, shade(CLARA, rng.uniform(.65, 1.05)), 2, None, T((x, y, 0)) @ R(d+rng.uniform(-.04, .04), 4, 'Z'))
    for x, y, a, c, c2 in ((-8.5, -13.5, .3, ROJO, BLANCO), (-5.8, -14.4, .15, TURQUESA, BLANCO), (6.5, -17, -.4, AMARILLO, BLANCO), (-20.5, 3, 1.2, rgb(.1, .25, .7), AMARILLO)):   # toallas
        for k in range(8): m.caja((-.8, -1.5+k*.375, 0), (.8, -1.125+k*.375, .025), PINTURA, c if k % 2 else c2, 1, None, T((x, y, 0)) @ R(a, 4, 'Z'))
    for i in range(34):                                         # estrellas de mar y conchas
        x, y = rng.uniform(-28, 28), rng.uniform(-28, 28); c = rng.choice([rgb(.9, .28, .12), rgb(1.1, .85, .7), rgb(.85, .5, .45)]); s = rng.uniform(.16, .3); a0 = rng.random()*6; b = [m.bm.verts.new((x+s*(1 if k % 2 == 0 else .4)*math.cos(a0+k*.628319), y+s*(1 if k % 2 == 0 else .4)*math.sin(a0+k*.628319), .012)) for k in range(10)]; p = m.bm.verts.new((x, y, .06))
        for k in range(10): m.cara((b[k], b[(k+1) % 10], p), PINO, shade(c, rng.uniform(.8, 1.1)))
    acabar(objeto(m, 'suelo'), [], False)

def fondo():
    m = Malla(); E = 30.03; n = 34; k = 8; filas = []; rng = random.Random(8)
    per = [(-E+2*E*i/n, -E) for i in range(n)]+[(E, -E+2*E*i/n) for i in range(n)]+[(E-2*E*i/n, E) for i in range(n)]+[(-E, E-2*E*i/n) for i in range(n)]
    for j in range(k+1):                                        # talud: cae recto en el borde y se tiende bajo el agua
        t = j/k; f = []
        for x, y in per:
            u = Vector((x if abs(x) > E-.1 else 0, y if abs(y) > E-.1 else 0, 0)).normalized(); q = Vector((x, y, 0)); z = -.02-5.2*t**.8
            f.append(m.bm.verts.new(q+Vector((0, 0, z))+u*(t**1.6*(8+3*noise.noise(q*.12))+(.25*noise.noise(Vector((x, y, z))*.8)+.1 if 0 < j else 0))))
        filas.append(f)
    for a, b in zip(filas, filas[1:]):
        for i in range(4*n):
            e = (i+1) % (4*n); f = m.cara((b[i], b[e], a[e], a[i]), ARENA, ARENILLA); f.smooth = True
            for l in f.loops: h = min(1, max(0, (l.vert.co.z+3.2)/3)); l[m.col] = (.4+.3*h, .42+.26*h, .42+.24*h, 1)
    n0 = len(m.bm.faces)
    for i in range(120):                                        # rocas en la orilla
        x, y = per[rng.randrange(4*n)]; u = Vector((x if abs(x) > E-.1 else 0, y if abs(y) > E-.1 else 0, 0)).normalized(); d = rng.uniform(1.5, 6); s = rng.uniform(.6, 2.4)
        if x > 29 and -6 < y < 4: continue
        m.casco(Vector((x, y, -2.6-d*.16))+u*d, (s*1.6, s*1.4, s), ROCA, shade(PIEDRA, rng.uniform(.45, .8)), rng, R(rng.uniform(0, 6), 4, 'Z'), 16)
    # costa lejana: sierra verde detras de la arena (+y) que se hunde en el mar hacia los lados
    A, Q = 170, 34; g = []
    for j in range(Q+1):
        r = 128+190*(j/Q)**1.2; f = []
        for i in range(A+1):
            a = -.35+i/A*(math.pi+.7); p = Vector((r*math.cos(a), r*math.sin(a), 0)); s = p*.014+Vector((3, 9, 0)); alto = 0; amp = 1
            for o in range(5): alto += amp*(1-abs(noise.noise(s))*2.0); s = s*2.05+Vector((3, 5, 1)); amp *= .45
            lado = min(1, max(0, (math.sin(a)+.22+.25*noise.noise(p*.012))/.55)); sube = min(1, max(0, (j/Q-.04-.12*noise.noise(p*.02))/.5)); cala = lado*sube*(2-sube)
            f.append(m.bm.verts.new((p.x, p.y, -9+cala*(9.5+max(0, alto-.1)*21))))
        g.append(f)
    for a, b in zip(g, g[1:]):
        for i in range(A):
            vs = (a[i], b[i], b[i+1], a[i+1]); z = sum(v.co.z for v in vs)/4
            if z < -7.5: continue
            nor = (b[i].co-a[i].co).cross(a[i+1].co-a[i].co).normalized(); f = m.cara(vs, ROCA, PIEDRA, [(v.co.x/16+.01, (v.co.y+v.co.z)/16+.01) for v in vs]); f.smooth = True
            for l in f.loops:
                p = l.vert.co; w = noise.noise(p*.05); pr = min(1, max(0, (nor.z-.5+.25*w)/.2)); ar = 1 if p.z < -1.2 else 0; verde = Vector((.42+.2*w, .95+.3*w, .16)); roca = Vector((1.3, .98, .66)); are = Vector((2.3, 1.95, 1.4)); c = are if ar else roca.lerp(verde, pr); l[m.col] = (*c, 1)
    def sitio(zmin, zmax, jmax):
        while True:
            j, i = rng.randrange(1, jmax), rng.randrange(A); v = g[j][i].co
            if zmin < v.z < zmax: return v, math.atan2(-v.y, -v.x)
    for _ in range(70):                                         # pueblo blanco
        v, a = sitio(.5, 7, 14); w, d, h = rng.uniform(3, 5), rng.uniform(3, 4.5), rng.uniform(2.6, 4.6); M = T(v) @ R(a+math.pi/2, 4, 'Z'); m.caja((-w/2, -d/2, -3), (w/2, d/2, h), PINTURA, shade(rgb(1.7, 1.66, 1.6), rng.uniform(.85, 1.05)), 1, None, M)
        m.caja((-w/2-.3, -d/2-.3, h), (w/2+.3, d/2+.3, h+.5), FACHADA, rgb(.95, .36, .2), 1, None, M)
        for x in (-w*.25, w*.25): m.caja((x-.4, -d/2-.06, h*.45), (x+.4, -d/2+.1, h*.45+1.2), FACHADA, rgb(.12, .2, .3), 1, None, M)
    for _ in range(340): v, a = sitio(.5, 20, 24); s = rng.uniform(1.8, 4); m.casco(v+Vector((0, 0, s*.35)), (s, s, s*1.1), PINO, shade(rgb(.07, .17, .045), rng.uniform(.7, 1.4)), rng, None, 15)
    for x, y, s in ((-78, -18, 9), (-86, -30, 6), (74, -40, 7), (92, 6, 10), (60, -86, 8)): # islotes
        for i in range(4): t = s*rng.uniform(.5, 1.1); m.casco((x+rng.uniform(-s, s)*.7, y+rng.uniform(-s, s)*.7, -3), (t*1.7, t*1.5, t*2.0), ROCA, PIEDRA, rng, None, 22)
    for x, y, a, c in ((-64, 30, .5, BLANCO), (70, 44, 2.4, ROJO), (-52, -70, 1.2, BLANCO), (24, -92, 2.9, AMARILLO), (100, -30, .9, BLANCO)): # veleros
        M = T((x, y, -3.2)) @ R(a, 4, 'Z')
        m.tubo([M @ Vector(p) for p in ((-3, 0, .5), (0, 0, .35), (3.4, 0, .8))], .9, PINTURA, BLANCO, 8, .25); m.tubo([M @ Vector((0, 0, .5)), M @ Vector((0, 0, 9.5))], .08, METAL, HIERRO, 4)
        for q in (((.2, .1, 1.8), (.2, 0, 9.3), (-3.2, .5, 1.8)), ((.4, .1, 1.6), (3.2, .3, 1.6), (.3, 0, 8.4))):
            for inv in (0, 1): m.cara([m.bm.verts.new(M @ Vector(p)) for p in (q[::-1] if inv else q)], PINTURA, c)
    acabar(objeto(m, 'fondo'), [], False)

# ---------- todo ----------
comun.POLVO = POLVO = rgb(.74, .64, .52)
preparar({FACHADA: ('Fachada', 'concrete_wall_008'), METAL: ('Metal', 'pintura', .5), ESCOMBRO: ('Escombro', 'concrete_debris'), NEON: ('Neon', None, .5), CHAPA: ('Chapa', 'corrugated_iron_02'),
    PINTURA: ('Pintura', 'pintura', .5), ROCA: ('Roca', 'roca', .8, 0., None, 1.5), TABLON: ('Tablon', 'weathered_brown_planks'), CORTEZA: ('Corteza', 'pine_bark'), PINO: ('Hoja', None, .75),
    ARENA: ('Arena', 'arena', .9, 0., None, .8), PAJA: ('Paja', 'paja')})
CORTE.update({ROCA: rgb(.95, .78, .6), TABLON: rgb(.3, .2, .13)})
hacer_faro(); caseta('chiringuito', -1); caseta('surf', -1)
for i, k in enumerate(('roca_grande', 'roca_baja')): risco(k, SPECS[k], i+5)
plataformas(); barca('barca_azul', 10, rgb(.06, .3, .62), AMARILLO, 1); barca('barca_roja', 9, rgb(.05, .5, .46), ROJO, 2); suelo(); fondo()
exportar(SPECS)
