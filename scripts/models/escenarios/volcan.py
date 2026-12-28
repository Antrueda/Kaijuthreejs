"""Construye la Caldera Volcanica en Blender 5.3: aguja de obsidiana, 2 chimeneas, organo de basalto y garra de cristal
x (entero, danado, en ruinas, escombros), las plataformas, las piezas que se mueven, el suelo y el fondo.
Texturas de Poly Haven (CC0), 1k jpg: rock_face_03, blue_metal_plate y concrete_wall_008; el basalto lo calcula texturas.py."""
import bpy, math, random
from mathutils import Vector, Matrix, noise
import comun
from comun import *
import rocas
from rocas import *

# Mismas medidas que src/game/arenas.ts (x, z del juego; Blender usa y = -z)
SPECS = {
 'aguja':         dict(x=0,     z=-15.5, w=5.4, d=5.4, h=13.0),
 'chimenea_izq':  dict(x=-16.5, z=-11.5, w=4.8, d=4.8, h=6.4),
 'chimenea_der':  dict(x=16.5,  z=-11.5, w=4.8, d=4.8, h=6.8),
 'organo':        dict(x=-15.5, z=12.0,  w=4.2, d=4.2, h=7.4),
 'garra':         dict(x=15.8,  z=11.8,  w=4.2, d=4.2, h=8.2),
}
rocas.PIEDRA = PIEDRA = rgb(.2, .145, .135); rocas.CIMA = (ROCA, PIEDRA)
GRISES, VIDRIO, HUESO = rgb(.34, .3, .31), rgb(.02, .026, .075), rgb(1.15, .95, .7)
BLANCA, NARANJA, ROJA, BRASA = rgb(1, .46, .05), rgb(1, .17, .008), rgb(.6, .035, .002), rgb(.16, .012, .002)   # lava, de caliente a fria
rocas.cubrir = lambda m, n0=0, umbral=.62: None

def mezcla(t):
    """Color de lava: 0 fria, 1 al rojo blanco."""
    e = (BRASA, ROJA, NARANJA, BLANCA); t = min(.999, max(0, t))*3; i = int(t); return rgb(*Vector(e[i][:3]).lerp(Vector(e[i+1][:3]), t-i))
def tinte(m, cara, cs):
    for l, c in zip(cara.loops, cs): l[m.col] = c

def veta(m, P, W, N, calor=1.):
    """Tira de lava sobre la linea P, con anchos W y normales N: centro claro y bordes oscuros."""
    fila = None
    for i, (p, w, n) in enumerate(zip(P, W, N)):
        d = (P[min(i+1, len(P)-1)]-P[max(i-1, 0)]).normalized(); s = d.cross(n).normalized()*w/2; t = calor*(1-.45*i/len(P)); q = [m.bm.verts.new(p+s*k+n*(.012 if abs(k) < 1 else 0)) for k in (-1, -.45, .45, 1)]; c = [mezcla(.22*t), mezcla(.95*t), mezcla(.95*t), mezcla(.22*t)]
        if fila:
            for k in range(3): tinte(m, m.cara((fila[0][k], fila[0][k+1], q[k+1], q[k]), NEON, NARANJA), (fila[1][k], fila[1][k+1], c[k+1], c[k]))
        fila = q, c

def grieta(m, p, a, L, w, rng, puntos, z=.03, fuera=None, calor=1.):
    """Grieta que serpentea por el suelo y se ramifica."""
    P, W = [Vector((p[0], p[1], z))], [w]; n = max(3, round(L/.7))
    for i in range(n):
        a += rng.uniform(-.55, .55); q = P[-1]+Vector((math.cos(a), math.sin(a), 0))*rng.uniform(.5, .9)
        if max(abs(q.x), abs(q.y)) > 29.4 or (fuera and fuera(q)): break
        P.append(q); W.append(w*(1-(i+1)/n)**.7*rng.uniform(.6, 1.2)+.03)
        if w > .16 and rng.random() < .3: grieta(m, q, a+rng.choice((-1, 1))*rng.uniform(.6, 1.2), L*rng.uniform(.25, .5), w*.55, rng, puntos, z+.004, fuera, calor*.85)
    if len(P) > 2: veta(m, P, W, [Vector((0, 0, 1))]*len(P), calor); puntos += P

# ---------- piezas de roca ----------
def cristal(m, base, eje, r, L, rng, n=6, plano=False, c=VIDRIO):
    """Prisma de obsidiana facetado con punta; `plano` la corta en llano."""
    e = Vector(eje).normalized(); x = e.orthogonal().normalized(); y = e.cross(x); g = rng.random()*6; k = [rng.uniform(.78, 1.12) for _ in range(n)]; A = []
    for t, s in ((0, 1.0), (.45, 1.04), (.84, .8), (1., .5 if plano else .06)):
        f = []
        for i in range(n):
            a = g+i/n*6.28319; q = Vector(base)+e*L*t+(x*math.cos(a)+y*math.sin(a))*r*k[i]*s
            if t == .84: q += e*L*rng.uniform(-.05, .05)
            if plano and t == 1: q.z = (Vector(base)+e*L).z
            f.append(m.bm.verts.new(q))
        A.append(f)
    m.cara(A[0][::-1], CHARCO, c); m.cara(A[-1], CHARCO, c)
    for p, q in zip(A, A[1:]):
        for i in range(n): j = (i+1) % n; m.cara((p[i], p[j], q[j], q[i]), CHARCO, shade(c, rng.uniform(.6, 2.2)))

def hexagono(m, x, y, r, z0, z1, c, rng, lados=True):
    g = rng.uniform(-.06, .06); P = [Vector((x+r*math.cos(i*1.0472+g), y+r*math.sin(i*1.0472+g), 0)) for i in range(6)]; zs = [z0]; k = 0
    while zs[-1] < z1-.01: zs.append(min(z1, zs[-1]+rng.uniform(.9, 1.9)))
    A = [[m.bm.verts.new(p+Vector((0, 0, z))) for p in P] for z in zs]; m.cara(A[0][::-1], ROCA, c); f = m.cara(A[-1], ROCA, shade(c, 1.35))
    for a, b in zip(A, A[1:]):
        t = rng.uniform(.8, 1.12)
        for i in range(6): e = (i+1) % 6; m.cara((a[i], a[e], b[e], b[i]), ROCA, shade(c, t))

def columnas(m, cx, cy, w, d, z0, alto, c, rng, r=.46, dentro=None):
    """Haz de columnas hexagonales que cubre w x d; alto(x, y) da la altura de cada una."""
    dx, dy = r*1.5+.015, r*1.732+.015; I, J = int(w/2/dx)+1, int(d/2/dy)+1
    for i in range(-I, I+1):
        for j in range(-J, J+1):
            x, y = i*dx, (j+(i % 2)*.5)*dy
            if (dentro(x, y) if dentro else abs(x) <= w/2-r*.72 and abs(y) <= d/2-r*.6): hexagono(m, cx+x, cy+y, r, z0, alto(x, y), shade(c, rng.uniform(.8, 1.2)), rng)

# ---------- edificios ----------
def aguja(rng):
    m = Malla(); cristal(m, (0, 0, -.2), (0, 0, 1), 1.75, 13.2, rng, 7, True)
    for i in range(9):
        a = i/9*6.28319+rng.uniform(-.2, .2); u = Vector((math.cos(a), math.sin(a), 0)); cristal(m, u*rng.uniform(1.1, 1.5)-Vector((0, 0, .3)), u*rng.uniform(.1, .24)+Vector((0, 0, 1)), rng.uniform(.55, .95), rng.choice((3.2, 4.6, 6.2, 8.2, 9.6)), rng)
    for i in range(12): a = i/12*6.28319+.2; u = Vector((math.cos(a), math.sin(a), 0)); cristal(m, u*rng.uniform(2.0, 2.4)-Vector((0, 0, .3)), u*.5+Vector((0, 0, 1)), rng.uniform(.25, .45), rng.uniform(1.0, 2.2), rng)
    return m

def garra(rng):
    """Cristales que se cierran hacia arriba como una garra alrededor de una brasa."""
    m = Malla(); cristal(m, (0, 0, -.2), (.03, 0, 1), 1.15, 8.4, rng, 6, True, rgb(.075, .02, .06))
    for i in range(7):
        a = i/7*6.28319; u = Vector((math.cos(a), math.sin(a), 0)); L = rng.uniform(4.4, 6.8); b = u*1.65; cristal(m, b-Vector((0, 0, .2)), Vector((0, 0, 1))-u*.1, .55, L, rng, 5, False, rgb(.065, .018, .05)); cristal(m, u*1.8-Vector((0, 0, .2)), u*.55+Vector((0, 0, 1)), .34, rng.uniform(1.2, 2.0), rng, 5, False, rgb(.065, .018, .05))
    return m

def organo(rng):
    m = Malla(); h = SPECS['organo']['h']
    def alto(x, y): r = math.hypot(x, y); return h if r < 1.05 else max(1.0, h*(1-.17*(r-.8))-rng.uniform(0, 1.5)*(r-.9))
    columnas(m, 0, 0, 4.4, 4.4, -.1, alto, GRISES, rng, .4, lambda x, y: math.hypot(x, y) < 1.95)
    for i in range(16): a = i/16*6.28319; hexagono(m, 2.15*math.cos(a), 2.15*math.sin(a), .33, -.1, rng.uniform(.35, 1.3), shade(GRISES, .85), rng)
    return m

def radio(a, z, H, seed):
    """Pared de la chimenea: cono con costillas de colada."""
    t = max(0, z/H); q = Vector((math.cos(a)*2, math.sin(a)*2, z*.6+seed*9)); return 2.35-.85*t**.75+.16*arista(q)+.1*math.sin(a*7+seed)*(1-t*.6)
def chimenea(tipo, rng):
    H = SPECS[tipo]['h']; seed = len(tipo)+H; m = Malla(); n = 44; A = []
    for k in range(17): z = H*k/16-(.1 if k == 0 else 0); A.append([m.bm.verts.new((radio(i/n*6.28319, z, H, seed)*math.cos(i/n*6.28319), radio(i/n*6.28319, z, H, seed)*math.sin(i/n*6.28319), z+(.12*noise.noise(Vector((i*.9, 0, seed))) if k == 16 else 0))) for i in range(n)])
    for r, z in ((1.12, H-.03), (1.0, H-.16)): A.append([m.bm.verts.new((r*math.cos(i/n*6.28319), r*math.sin(i/n*6.28319), z)) for i in range(n)])
    m.cara(A[0][::-1], ROCA, PIEDRA)
    for k, (a, b) in enumerate(zip(A, A[1:])):
        for i in range(n):
            e = (i+1) % n; f = m.cara((a[i], a[e], b[e], b[i]), ROCA, PIEDRA); t = min(1, k/16)
            for l in f.loops: h = max(0, l.vert.co.z/H-.62)*1.6; j = .85+.5*noise.noise(l.vert.co*1.3); l[m.col] = (PIEDRA[0]*j*(1+.5*t)+h*.5, PIEDRA[1]*j*(1+.35*t)+h*.07, PIEDRA[2]*j*(1+.3*t), 1)
    m.cara(A[-1], NEON, NARANJA); return m

def coladas(tipo, rng):
    """Charco de lava de la boca y chorros que bajan por la pared (van aparte para que el corte no los toque)."""
    H = SPECS[tipo]['h']; seed = len(tipo)+H; m = Malla(); c = m.bm.verts.new((0, 0, H-.06)); anillo = [(m.bm.verts.new((.62*math.cos(i*.5236), .62*math.sin(i*.5236), H-.07)), m.bm.verts.new((1.1*math.cos(i*.5236), 1.1*math.sin(i*.5236), H-.1))) for i in range(12)]
    for i in range(12): p, q = anillo[i], anillo[(i+1) % 12]; tinte(m, m.cara((c, p[0], q[0]), NEON, BLANCA), (BLANCA, mezcla(.85), mezcla(.85))); tinte(m, m.cara((p[0], p[1], q[1], q[0]), NEON, NARANJA), (mezcla(.85), mezcla(.4), mezcla(.4), mezcla(.85)))
    for i in range(8):
        a = i/8*6.28319+rng.uniform(-.25, .25); fin = H*rng.choice((0, 0, .15, .35, .5)); P, N = [Vector((1.0*math.cos(a), 1.0*math.sin(a), H-.02))], [Vector((0, 0, 1))]; z = H
        while z > fin: b = a+.16*noise.noise(Vector((z*.7, i*5, seed))); r = radio(b, z, H, seed)+.07; u = Vector((math.cos(b), math.sin(b), .3)).normalized(); P.append(Vector((r*math.cos(b), r*math.sin(b), z+(.09 if z == H else 0)))); N.append(u); z -= .4
        w = rng.uniform(.22, .5); veta(m, P, [w*(1-.55*k/len(P)) for k in range(len(P))], N, rng.uniform(.8, 1.05))
    return m

def nucleo(m, r0, r1, z0, z1, seed, n=12):
    """Roca fundida por dentro: solo asoma donde un golpe abre la pared."""
    A = [[m.bm.verts.new((r*math.cos(i/n*6.28319), r*math.sin(i/n*6.28319), z)) for i in range(n)] for r, z in [((r0+(r1-r0)*k/14)*(1+.22*noise.noise(Vector((k*.8, seed, 0)))), z0+(z1-z0)*k/14) for k in range(15)]]
    for a, b in zip(A, A[1:]):
        for i in range(n): e = (i+1) % n; tinte(m, m.cara((a[i], a[e], b[e], b[i]), NEON, NARANJA), [mezcla(.62+.42*noise.noise(v.co*1.8+Vector((seed, 0, 0)))) for v in (a[i], a[e], b[e], b[i])])
    m.cara(A[-1], NEON, mezcla(.8))

def trozos(m, rng, n, radio, Hr, clase, tam=(.3, 1.0)):
    """Restos: 0 roca, 1 obsidiana, 2 columnas."""
    for i in range(n):
        a = rng.uniform(0, 6.283); r = radio*rng.uniform(.1 if Hr else .92, 1.2)**.8; s = rng.uniform(*tam); z = Hr*max(0, 1-(r/(radio*1.12))**2.2)
        p = Vector((r*math.cos(a), r*math.sin(a), z)); M = R(rng.uniform(0, 6.28), 4, 'Z') @ R(rng.uniform(-.6, .6), 4, 'X')
        if clase == 1: d = Vector((rng.uniform(-1, 1), rng.uniform(-1, 1), rng.uniform(.05, .5))); cristal(m, p+Vector((0, 0, s*.1)), d, s*.32, s*1.9, rng, 5)
        elif clase == 2:
            e = (M @ Vector((1, 0, 0))); q = p+Vector((0, 0, s*.3)); m.tubo([q-e*s, q, q+e*s], .36, ROCA, shade(GRISES, rng.uniform(.75, 1.2)), 6)
        else: m.casco(p+Vector((0, 0, s*.15)), (s*1.4, s*1.1, s*.85), ROCA, shade(PIEDRA, rng.uniform(.8, 1.3)), rng, M, 14)

def estados(nombre, hacer, B, clase, nuc, encima=None):
    st = SPECS[nombre]; w = st['w']/2; mat = CHARCO if clase == 1 else ROCA
    for nv in range(3):
        o = objeto(hacer(random.Random(9)), f'{nombre}_{nv}'); rng = random.Random(70+nv)
        if nv:
            cortar(o, [mordisco(p, r, 15+i+nv*5, (1, 1, 1), mat) for i, (p, r) in enumerate(B[nv])]); X = Malla(); nucleo(X, *nuc[nv-1], 3)
        else: X = Malla()
        trozos(X, rng, [5, 13, 24][nv], w*1.05, 0, clase, (.2, .55))
        if encima and nv < 2: unir(o, objeto(encima(random.Random(5)), 'x'))
        unir(o, objeto(X, 'x')); acabar(o, [], False)
    rng = random.Random(80); Rr = st['w']*.62; Hr = min(1.45, st['h']*.17); m = Malla(); monticulo(m, Rr, Hr, 6, ROCA, shade(PIEDRA, .8)); trozos(m, rng, 46, Rr, Hr, clase); trozos(m, rng, 12, Rr, Hr, 0)
    for i in range(7):                                          # brasas entre los restos
        a = i*.9+rng.random()*.4; P, N = [], []
        for k in range(7): r = Rr*(.12+.15*k); b = a+.35*noise.noise(Vector((k*.6, i*3, 0))); q = Vector((r*math.cos(b), r*math.sin(b), 0)); q.z = Hr*max(0, 1-(r/Rr/1.12)**2.2)*(1+.3*noise.noise(q*1.1+Vector((6, 0, 0))))+.22*noise.noise(q*3.1)+.09; P.append(q); N.append(Vector((0, 0, 1)))
        veta(m, P, [.34*(1-.11*k) for k in range(7)], N, .9)
    acabar(objeto(m, f'{nombre}_escombros'), [], False)

# ---------- plataformas (mismas medidas que `platforms` en arenas.ts) ----------
def losa(m, x, y, w, d, z0, z1, seed, abre=0., calor=.8):
    """Bloque de roca con la cara de arriba de basalto y costados al rojo por abajo."""
    n0 = len(m.bm.faces); bloque(m, x, y, w, d, z0, z1, seed, False, abre); m.bm.normal_update(); m.bm.faces.ensure_lookup_table()
    for f in m.bm.faces[n0:]:
        if f.normal.z > .7:
            f.material_index = BASALTO
            for l in f.loops: l[m.col] = GRISES
        else:
            for l in f.loops: q = l.vert.co; h = calor*max(0, 1-(q.z-z0)/(z1-z0)*1.7+.6*noise.noise(q*.9)); c = l[m.col]; l[m.col] = (c[0]+h*.75, c[1]+h*.11, c[2]+h*.01, 1)

def plataformas():
    m = Malla(); rng = random.Random(4)
    # arcos de roca entre las chimeneas y la aguja: x +-8.4, y 14, 9.4 x 3, arriba a 4.2
    for s in (-1, 1):
        N = 20; F = []
        for i in range(N+1):
            t = i/N*2-1; x = s*8.4+t*4.7; g = .42+1.5*abs(t)**5+.12*noise.noise(Vector((x, 0, s))); q = [(12.5, 4.2), (15.5, 4.2), (15.5+.12*noise.noise(Vector((x, 1, 0))), 4.0), (15.1, 4.2-g), (12.9, 4.2-g), (12.5-.12*noise.noise(Vector((x, 2, 0))), 4.0)]; F.append([m.bm.verts.new((x, *p)) for p in q])
        for a, b in zip(F, F[1:]):
            for i in range(6):
                e = (i+1) % 6; f = m.cara((a[i], b[i], b[e], a[e]), BASALTO if i == 0 else ROCA, GRISES if i == 0 else PIEDRA)
                if i in (2, 3, 4): [l.__setitem__(m.col, rgb(.2+.4*max(0, 3.9-l.vert.co.z), .145+.05*max(0, 3.9-l.vert.co.z), .135)) for l in f.loops]
        m.cara(F[0], ROCA, PIEDRA); m.cara(F[-1][::-1], ROCA, PIEDRA)
        for t in (-1, 1):                                       # estribos: bajan al suelo por detras
            p = Vector((s*8.4+t*4.2, 14.6, 3.4)); m.tubo([p, p+Vector((-t*.1, .3, -1.6)), p+Vector((t*.25, .5, -3.6))], .62, ROCA, PIEDRA, 9, .95)
    # escalones de basalto por fuera de las chimeneas: x +-22, y 15, 3.6 x 3.6, arriba a 3
    for s in (-1, 1):
        columnas(m, s*22, 15, 3.9, 3.9, -.1, lambda x, y: 3.0, GRISES, rng, .5)
        for i in range(12): a = i/12*6.28319; hexagono(m, s*22+2.35*math.cos(a)*(1.1 if i % 3 == 0 else 1), 15+2.3*math.sin(a), .36, -.1, rng.uniform(.3, 1.5), shade(GRISES, .8), rng)
    # espinazo del titan: x 0, y 36, 26 x 3, arriba a 4.2
    espinazo(m, rng); craneo(m, rng)
    acabar(objeto(m, 'plataformas'), [], False)

def espinazo(m, rng):
    n = 17
    for i in range(n):
        x = -13+26*(i+.5)/n; L = 26/n; c = shade(HUESO, rng.uniform(.82, 1.08))
        for a, b, y, z0, z1 in ((-L*.46, L*.46, .62, 3.25, 4.2), (-L*.33, L*.33, 1.5, 3.88, 4.2)):   # cuerpo y apofisis: planos por arriba
            P = [(x+a, -y*.8), (x+a*.7, -y), (x+b*.7, -y), (x+b, -y*.8), (x+b, y*.8), (x+b*.7, y), (x+a*.7, y), (x+a, y*.8)]; hi = [m.bm.verts.new((p, 36+q, z1)) for p, q in P]; lo = [m.bm.verts.new((x+(p-x)*.72, 36+q*.72, z0)) for p, q in P]; m.cara(hi, FACHADA, c); m.cara(lo[::-1], FACHADA, shade(c, .5))
            for k in range(8): e = (k+1) % 8; m.cara((lo[k], lo[e], hi[e], hi[k]), FACHADA, shade(c, .8))
        if 1 <= i <= 14:
            g = 1-.045*abs(i-6)
            for s in (-1, 1):
                if (i, s) in ((4, -1), (11, 1)): continue       # costillas rotas
                P = [Vector((x+.35*t*t*2, 36+s*(1.1+4.1*g*math.sin(t*2.35)), 3.9-9.0*g*t**1.55+.5*math.sin(t*3.14))) for t in [k/9 for k in range(10)]]; m.tubo(P[:5] if (i, s) == (8, -1) else P, .3, FACHADA, shade(c, .95), 7, .13)
    P = [Vector((-13-1.35*k, 36+.5*math.sin(k*.6), 3.75-.095*k**2.1)) for k in range(8)]  # la cola se hunde en la lava
    for k, p in enumerate(P): s = 1.15-.1*k; m.casco(p, (1.25, s*1.3, s), FACHADA, shade(HUESO, rng.uniform(.8, 1)), rng, None, 26); m.tubo([p, p+Vector((-.5, 0, s*1.1))], .16, FACHADA, HUESO, 5, .05)

def craneo(m, rng):
    """Craneo con cuernos: x 16, y 36, 6 x 4.6, arriba a 5.4. Mira a la derecha y un poco a camara."""
    M = T((16.3, 36, 0)) @ R(-.32, 4, 'Z'); G = lambda *p: M @ Vector(p); tapa = 5.4
    def bola(c, t, col, mat=FACHADA, k=0.):
        for v in matorral(m, (0, 0, 0), t, col, random.Random(3), 4, mat): q = Vector(c)+v.co; q.z = min(q.z, tapa); v.co = M @ q
    bola((-.4, 0, 3.35), (6.4, 5.2, 4.9), HUESO); bola((2.9, 0, 2.3), (4.8, 3.3, 2.9), shade(HUESO, .95)); bola((4.6, 0, 2.35), (1.9, 2.5, 1.9), shade(HUESO, .9))
    for s in (-1, 1):
        bola((1.45, s*1.75, 3.15), (2.0, 1.5, 1.75), rgb(.05, .03, .025)); m.casco(G(1.75, s*2.33, 3.15), (.75, .3, .65), NEON, mezcla(.62), rng, R(-.32, 4, 'Z'), 30)   # cuencas con una brasa dentro
        bola((.4, s*2.0, 2.0), (3.4, 1.1, .9), shade(HUESO, .85)); m.casco(G(5.35, s*.5, 2.75), (.55, .5, .45), FACHADA, rgb(.05, .03, .025), rng, None, 24)
        m.tubo([G(-1.6, s*1.7, 4.4), G(-2.6, s*3.1, 5.0), G(-3.0, s*4.3, 6.2), G(-2.3, s*4.8, 7.7), G(-1.2, s*4.5, 8.8)], .75, FACHADA, rgb(.5, .36, .24), 11, .08)
        for i in range(7): x = 1.6+i*.52; y = s*(1.5-.09*i-(.2 if i > 5 else 0)); m.tubo([G(x, y, 1.45), G(x+.06, y*1.04, 1.0), G(x+.02, y*1.02, .35+.35*(i % 3 == 1))], .2, FACHADA, rgb(1.3, 1.2, 1.0), 6, .03)
    bola((2.4, 0, -.9), (6.2, 3.7, 1.7), shade(HUESO, .8))      # mandibula, medio hundida
    for s in (-1, 1):
        for i in range(6): x = 1.9+i*.55; m.tubo([G(x, s*(1.3-.08*i), -.4), G(x, s*(1.34-.08*i), .5)], .17, FACHADA, rgb(1.25, 1.15, .95), 6, .03)
    m.tubo([G(-1, 0, 2), G(-2.2, 0, .5), G(-2.6, 0, -5)], 1.2, FACHADA, shade(HUESO, .75), 10)

def moviles():
    # columna que sube y baja: 3.6 x 3.6, origen arriba
    m = Malla(); rng = random.Random(6); columnas(m, 0, 0, 3.9, 3.9, -5, lambda x, y: 0 if max(abs(x), abs(y)) < 1.3 else -rng.uniform(0, .1), GRISES, rng, .5); m.bm.faces.ensure_lookup_table()
    for f in m.bm.faces:
        for l in f.loops: z = l.vert.co.z; h = min(1, max(0, (-z-1.0)/3)); c = l[m.col]; l[m.col] = (c[0]*(1-h*.6)+h*.9, c[1]*(1-h*.7)+h*.1, c[2]*(1-h*.8), 1)
    for x, y in ((-.4, .3), (.8, -.6)): P = [Vector((x+i*.3, y+.25*math.sin(i*1.7+x), .02)) for i in range(-3, 4)]; veta(m, P, [.1]*7, [Vector((0, 0, 1))]*7, .8)
    acabar(objeto(m, 'columna'), [], False)
    # balsa de roca a la deriva: 7 x 7, origen arriba
    m = Malla(); losa(m, 0, 0, 7, 7, -5.2, 0, 7, .5, 1.1); P = []; dentro = lambda q: max(abs(q.x), abs(q.y)) > 3.3
    for a in (.3, 1.7, 2.9, 4.4, 5.5): grieta(m, (.5*math.cos(a), .5*math.sin(a)), a, 4.5, .2, rng, P, .02, dentro, .95)
    for i in range(9): a = i*.7+.2; k = 3.05/max(abs(math.cos(a)), abs(math.sin(a))); m.casco((k*math.cos(a), k*math.sin(a), .02), (.8, .7, .34), ROCA, shade(PIEDRA, rng.uniform(.9, 1.3)), rng, R(a, 4, 'Z'), 14)
    acabar(objeto(m, 'balsa'), [], False)

# ---------- suelo y fondo ----------
CHARCOS = ((-23.5, 21.5), (23.5, 21.5), (-23.5, -21.5), (23.5, -21.5)); POZOS = ((-4.6, .5), (4.6, .5), (0, -7.5))
def suelo():
    m = Malla(); rng = random.Random(12); calor = []; libre = lambda q: any(math.hypot(q.x-x, q.y-y) < 2.6 for x, y in CHARCOS)
    for i, (x, y) in enumerate(CHARCOS):                        # charcos de lava con su costra
        n = 26; f = lambda a, k: Vector((x+k*(3.1+.7*noise.noise(Vector((math.cos(a)*1.4, math.sin(a)*1.4, i*7))))*math.cos(a), y+k*(3.1+.7*noise.noise(Vector((math.cos(a)*1.4, math.sin(a)*1.4, i*7))))*math.sin(a), 0)); c = m.bm.verts.new((x, y, .05)); A = [[m.bm.verts.new(f(j/n*6.28319, k)+Vector((0, 0, z))) for j in range(n)] for k, z in ((.55, .05), (.93, .05), (1.02, .17), (1.2, -.02))]
        for j in range(n):
            e = (j+1) % n; tinte(m, m.cara((c, A[0][j], A[0][e]), NEON, BLANCA), (mezcla(.97), mezcla(.8), mezcla(.8))); tinte(m, m.cara((A[0][j], A[1][j], A[1][e], A[0][e]), NEON, NARANJA), (mezcla(.8), mezcla(.36), mezcla(.36), mezcla(.8)))
            for p, q in ((1, 2), (2, 3)): m.cara((A[p][j], A[q][j], A[q][e], A[p][e]), ROCA, rgb(.6, .18, .1) if p == 1 else PIEDRA)
        calor += [f(j/n*6.28319, 1.0) for j in range(n)]
        for j in range(9): a = rng.uniform(0, 6.28); s = rng.uniform(.5, 1.0); m.casco(f(a, rng.uniform(.1, .7))+Vector((0, 0, .06)), (s*1.3, s, .12), ROCA, rgb(.16, .1, .09), rng, R(a, 4, 'Z'), 12)
        for j in range(3): a = math.atan2(-y, -x)+rng.uniform(-1.1, 1.1); grieta(m, f(a, 1.12), a, rng.uniform(8, 14), .34, rng, calor, .03, libre)
    for i, (x, y) in enumerate(POZOS):                          # foso al rojo de cada columna movil: 3.6 x 3.6
        n = 32; A = []
        for k, z in ((1.2, .02), (2.02, .03), (2.22, .15), (2.6, -.02)):
            A.append([m.bm.verts.new((x+min(k, 1.9)*(1+.06*(k > 2))*max(-1, min(1, 1.25*math.cos(j/n*6.28319)))+(k-1.75)*.5*math.cos(j/n*6.28319), y+min(k, 1.9)*(1+.06*(k > 2))*max(-1, min(1, 1.25*math.sin(j/n*6.28319)))+(k-1.75)*.5*math.sin(j/n*6.28319), z)) for j in range(n)])
        for j in range(n):
            e = (j+1) % n; tinte(m, m.cara((A[0][j], A[1][j], A[1][e], A[0][e]), NEON, NARANJA), (mezcla(.95), mezcla(.5), mezcla(.5), mezcla(.95)))
            for p, q in ((1, 2), (2, 3)): m.cara((A[p][j], A[q][j], A[q][e], A[p][e]), ROCA, rgb(.5, .16, .1) if p == 1 else PIEDRA)
        calor += [v.co.copy() for v in A[1]]
        for j in range(2): a = rng.uniform(0, 6.28); grieta(m, (x+2.5*math.cos(a), y+2.5*math.sin(a)), a, rng.uniform(4, 8), .2, rng, calor)
    for x, y, a, L in ((-29, 6, 0, 13), (29, 3, 3.1, 12), (4, 29, -1.7, 9), (-8, -29, 1.4, 11), (9, -29, 1.9, 10), (-12, 28, -1.2, 8)): grieta(m, (x, y), a, L, .32, rng, calor, .03, libre)
    N = 60; g = [[m.bm.verts.new((-30+60*i/N, -30+60*j/N, 0)) for j in range(N+1)] for i in range(N+1)]; H = {}
    for i in range(N+1):
        for j in range(N+1): p = g[i][j].co; H[i, j] = max(0, 1-min(math.hypot(p.x-q.x, p.y-q.y) for q in calor)/1.7)**1.6
    for i in range(N):
        for j in range(N):
            e = ((i, j), (i+1, j), (i+1, j+1), (i, j+1)); f = m.cara([g[a][b] for a, b in e], BASALTO, GRISES)
            for l, k in zip(f.loops, e):
                p = l.vert.co; s = 1+.38*noise.noise(p*.13)+.16*noise.noise(p*.5); c = Vector((.27, .235, .24)).lerp(Vector((.42, .36, .34)), min(1, max(0, .5+noise.noise(p*.09+Vector((4, 0, 0)))*1.4)))*s; h = H[k]; l[m.col] = (c.x*(1-.4*h)+h*.95, c.y*(1-.55*h)+h*.16, c.z*(1-.65*h)+h*.02, 1)
    for i in range(70):                                         # piedras sueltas y esquirlas en los bordes
        x, y = rng.choice([(rng.uniform(-29, 29), rng.choice([-1, 1])*rng.uniform(26, 29.4)), (rng.choice([-1, 1])*rng.uniform(26, 29.4), rng.uniform(-29, 29))]); s = rng.uniform(.3, .95)
        if libre(Vector((x, y, 0))): continue
        if i % 4: m.casco((x, y, s*.15), (s*1.5, s*1.2, s*.85), ROCA, shade(PIEDRA, rng.uniform(.8, 1.4)), rng, R(rng.uniform(0, 6), 4, 'Z'), 13)
        else: [cristal(m, (x+rng.uniform(-.3, .3), y+rng.uniform(-.3, .3), -.1), (rng.uniform(-.5, .5), rng.uniform(-.5, .5), 1), .16, rng.uniform(.6, 1.3), rng, 5) for _ in range(3)]
    acabar(objeto(m, 'suelo'), [], False)

CONO = Vector((14, 114, 0))
def altura(p):
    """Borde de la caldera alrededor del mar de lava, con un volcan mayor al fondo."""
    r = math.hypot(p.x, p.y); q = Vector((p.x, p.y, 0)); a = 1-abs(noise.noise(q*.024+Vector((5, 2, 0))))*2; b = 1-abs(noise.noise(q*.06))*2; k = min(1, max(0, (r-72-9*noise.noise(q*.03))/38)); alto = -6.5+k**.8*(18+15*a+6*b)*(1-.6*max(0, q.y/max(r, 1))**2)+1.6*noise.noise(q*.16)*k
    d = math.hypot(p.x-CONO.x, p.y-CONO.y); c = 66*max(0, 1-d/53)**1.3+2.2*noise.noise(q*.09)*(d < 50)-6; c = min(c, 47+(d-9)*1.4) if d < 14 else c; return max(alto, c)
def fondo():
    m = Malla(); E = 30.02; n = 34; K = 8; filas = []; rng = random.Random(8)
    per = [(-E+2*E*i/n, -E) for i in range(n)]+[(E, -E+2*E*i/n) for i in range(n)]+[(E-2*E*i/n, E) for i in range(n)]+[(-E, E-2*E*i/n) for i in range(n)]
    for j in range(K+1):                                        # cantil de la meseta, al rojo junto a la lava
        t = j/K; f = []
        for x, y in per: u = Vector((x if abs(x) > E-.1 else 0, y if abs(y) > E-.1 else 0, 0)).normalized(); q = Vector((x, y, -.02-6*t)); f.append(m.bm.verts.new(q+u*((.75*arista(q*.6)+.5+t*1.6) if j else 0)))
        filas.append(f)
    for a, b in zip(filas, filas[1:]):
        for i in range(4*n):
            e = (i+1) % (4*n); f = m.cara((b[i], b[e], a[e], a[i]), ROCA, PIEDRA)
            for l in f.loops: p = l.vert.co; h = max(0, (-p.z-1.6)/3+.35*noise.noise(p*.5)); l[m.col] = (.2+h*.85, .145+h*.09, .135, 1)
    for i in range(26):                                         # lava que cae por el borde
        k = rng.randrange(4*n); P = [filas[j][k].co.copy() for j in range(1, K+1)]; x, y = per[k]; u = Vector((x if abs(x) > E-.1 else 0, y if abs(y) > E-.1 else 0, .15)).normalized(); veta(m, [p+u*.13 for p in P], [rng.uniform(.3, .8)*(.6+.08*j) for j in range(K)], [u]*K, rng.uniform(.75, 1.05))
    A, Q = 210, 56; g = []
    for j in range(Q+1):
        r = 62+150*(j/Q)**1.3; f = []
        for i in range(A): a = i/A*6.28319; p = Vector((r*math.cos(a), r*math.sin(a), 0)); p.z = altura(p); f.append(m.bm.verts.new(p))
        g.append(f)
    for a, b in zip(g, g[1:]):
        for i in range(A):
            e = (i+1) % A; vs = (a[i], b[i], b[e], a[e])
            if max(v.co.z for v in vs) < -5.6: continue
            f = m.cara(vs, ROCA, PIEDRA, [((v.co.x+v.co.z*.4)/17+.01, (v.co.y+v.co.z)/17+.01) for v in vs]); f.smooth = True
            for l in f.loops: p = l.vert.co; h = max(0, 1-(p.z+5)/7); d = math.hypot(p.x-CONO.x, p.y-CONO.y); h = max(h*.8, max(0, 1-d/20)); s = 1+.5*noise.noise(p*.07); l[m.col] = (.2*s+h*.8, .135*s+h*.1, .135*s+h*.01, 1)
    def rio(p, d, w, calor=1.):                                 # baja siempre por la pendiente
        P, N = [], []
        for _ in range(70):
            q = Vector((p.x, p.y, altura(p)+.7))
            if q.z < -5: break
            P.append(q); e = 1.5; s = Vector((altura(p-Vector((e, 0, 0)))-altura(p+Vector((e, 0, 0))), altura(p-Vector((0, e, 0)))-altura(p+Vector((0, e, 0))), 0)); N.append((s/(2*e)+Vector((0, 0, 1))).normalized()); d = (d*.55+s.normalized()*.45 if s.length > .01 else d).normalized(); p = p+d*2.4
        if len(P) > 4: veta(m, P, [w*(.75+.25*math.sin(i*.9))*(1+.6*i/len(P)) for i in range(len(P))], N, calor)
    for i in range(9): a = -1.57+(i-4)*.42; u = Vector((math.cos(a), math.sin(a), 0)); rio(CONO+u*8, u, rng.uniform(1.0, 2.2), .95)
    for i in range(20): a = i/20*6.28319+rng.uniform(-.1, .1); u = Vector((math.cos(a), math.sin(a), 0)); rio(u*rng.uniform(100, 122), -u, rng.uniform(.7, 1.6), rng.uniform(.65, .9))
    c = m.bm.verts.new(CONO+Vector((0, 0, 42))); an = [m.bm.verts.new(CONO+Vector((9*math.cos(i*.5236), 9*math.sin(i*.5236), 44.5))) for i in range(12)]
    for i in range(12): tinte(m, m.cara((c, an[i], an[(i+1) % 12]), NEON, BLANCA), (BLANCA, mezcla(.8), mezcla(.8)))
    for i in range(20):                                         # penacho de humo
        t = i/19; s = 9+30*t; q = CONO+Vector((22*t*t+rng.uniform(-6, 6)*(.4+t), 8*t+rng.uniform(-5, 5), 49+62*t)); k = max(0, 1-t*2.6); matorral(m, q, (s, s, s*.8), rgb(.1+.5*k, .075+.09*k, .08), rng, 3, PINO)
    for i in range(150):                                        # placas de costra que flotan en la lava
        a, r = rng.uniform(0, 6.28), rng.uniform(36, 80); x, y = r*math.cos(a), r*math.sin(a); s = rng.uniform(1.4, 4.6)
        if max(abs(x), abs(y)) < 33+s or (abs(x) < 44 and abs(y) < 23) or (abs(x) < 26 and 29 < y < 43): continue
        k = rng.randrange(5, 8); g0 = rng.random()*6; P = [Vector((x+s*rng.uniform(.65, 1)*math.cos(g0+i/k*6.28319), y+s*rng.uniform(.65, 1)*math.sin(g0+i/k*6.28319), 0)) for i in range(k)]; hi = [m.bm.verts.new(p+Vector((0, 0, -3.75))) for p in P]; lo = [m.bm.verts.new(p*1.01+Vector((0, 0, -5))) for p in P]; m.cara(hi, BASALTO, shade(GRISES, rng.uniform(.4, .75)))
        for i in range(k): m.cara((lo[i], lo[(i+1) % k], hi[(i+1) % k], hi[i]), ROCA, rgb(.85, .16, .05))
    for x, y, s in ((-50, 30, 6), (52, -34, 7), (-56, -38, 8), (47, 38, 5), (-22, -58, 5), (18, -62, 6)):     # agujas que asoman del mar de lava
        for i in range(6): a = i*1.05; u = Vector((math.cos(a), math.sin(a), 0)); cristal(m, Vector((x, y, -6))+u*s*.3, u*.3+Vector((0, 0, 1)), s*rng.uniform(.16, .3), s*rng.uniform(.9, 2.0), rng, 6, False, rgb(.07, .05, .07))
    acabar(objeto(m, 'fondo'), [], False)

# ---------- todo ----------
comun.POLVO = rgb(.4, .3, .28)
preparar({FACHADA: ('Hueso', 'concrete_wall_008'), NEON: ('Neon', None, .5), ROCA: ('Roca', 'roca', .8, 0., None, 1.5), PINO: ('Humo', None, 1.), CHARCO: ('Charco', None, .14, .1), BASALTO: ('Basalto', 'basalto', .8, 0., None, 1.3)})
CORTE.update({ROCA: rgb(.42, .2, .15), CHARCO: rgb(.13, .07, .12)})
estados('aguja', aguja, [[], [((-.6, -1.7, 6.6), 1.3), ((1.7, -.9, 3.2), 1.1)], [((.6, -1.0, 11.6), 1.9), ((-1.2, -1.4, 7.4), 1.7), ((1.4, -1.5, 3.8), 1.5), ((-.6, 1.6, 9.4), 1.3)]], 1, ((1.15, .95, .2, 10.8), (1.15, .85, .2, 9.6)))
for k, s in (('chimenea_izq', 1), ('chimenea_der', -1)):
    estados(k, lambda rng, k=k: chimenea(k, rng), [[], [((s*1.4, -1.5, 3.6), 1.05), ((-s*.8, -2.0, 1.6), .8)], [((s*1.0, -1.0, 6.0), 1.55), ((-s*1.3, -1.5, 3.4), 1.25), ((s*1.5, -1.6, 1.9), 1.1)]], 0, ((1.55, 1.05, .2, 6.0), (1.5, 1.05, .2, 4.9)), lambda rng, k=k: coladas(k, rng))
estados('organo', organo, [[], [((1.4, 1.1, 4.6), 1.1), ((.7, -1.7, 2.3), .85)], [((.9, .4, 6.8), 1.6), ((.3, -1.6, 3.6), 1.25), ((-1.6, .6, 4.2), 1.1)]], 2, ((1.0, .8, .2, 5.8), (1.0, .75, .2, 4.8)))
estados('garra', garra, [[], [((-1.2, 1.2, 4.0), 1.05), ((-.6, -1.5, 2.2), .85)], [((-.5, .4, 7.0), 1.4), ((-.3, -1.4, 3.6), 1.2), ((1.4, .6, 2.6), 1.1)]], 1, ((.68, .42, .2, 5.6), (.68, .42, .2, 5.0)))
plataformas(); moviles(); suelo(); fondo()
exportar(SPECS)
