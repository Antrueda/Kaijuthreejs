"""Construye el Valle Agricola en Blender 5.3: granero, 2 silos, henil y gallinero x (entero, danado, en ruinas, escombros),
las plataformas, las piezas que se mueven, el suelo y el fondo. Texturas de Poly Haven (CC0), 1k jpg: rock_face_03, weathered_brown_planks,
pine_bark, blue_metal_plate, box_profile_metal_sheet, concrete_wall_008, concrete_debris y red_brick_03; hierba, surcos y paja las calcula texturas.py."""
import bpy, bmesh, math, random
from mathutils import Vector, noise
import comun
from comun import *
import rocas
from rocas import *

# Mismas medidas que src/game/arenas.ts (x, z del juego; Blender usa y = -z)
SPECS = {
 'granero':    dict(x=-7.5,  z=-15.0, w=7.4, d=5.8, h=6.2),
 'silo_alto':  dict(x=2.2,   z=-15.0, w=4.2, d=4.2, h=11.8),
 'henil':      dict(x=17.5,  z=-10.5, w=5.6, d=4.6, h=4.2),
 'silo_bajo':  dict(x=-17.5, z=11.2,  w=3.8, d=3.8, h=7.6),
 'gallinero':  dict(x=16.5,  z=12.2,  w=5.0, d=4.2, h=3.8),
}
BLANCO, ROJO, CREMA, MENTA = rgb(1.35, 1.32, 1.24), rgb(.62, .06, .035), rgb(1.3, 1.08, .72), rgb(.42, .72, .58)
HIERRO, ACERO, HENO, CALIDO = rgb(.2, .21, .22), rgb(1.05, 1.12, 1.18), rgb(1.15, 1.0, .72), rgb(1, .8, .45)
CLARA, OSCURA, TEJA, PIZARRA = rgb(1.75, 1.4, 1.05), rgb(.95, .7, .5), rgb(.4, .1, .05), rgb(.17, .19, .22)
VERDE, TIERRA = Vector((.2, .37, .065)), Vector((.55, .36, .2))
rocas.PIEDRA = PIEDRA = rgb(1.2, 1.08, .92); rocas.CIMA = (HIERBA, rgb(*VERDE))
v3 = lambda t: rgb(*t)

def pasto(m, n0=0, umbral=.62):
    """La roca que mira hacia arriba pasa a hierba."""
    m.bm.normal_update(); m.bm.faces.ensure_lookup_table()
    for f in m.bm.faces[n0:]:
        if f.material_index == ROCA and f.normal.z > umbral:
            f.material_index = HIERBA
            for l in f.loops: l[m.col] = v3(VERDE*(1+.35*noise.noise(l.vert.co*.6)))
rocas.cubrir = pasto

# ---------- heno ----------
def paca(m, M, L, W, H, rng):
    """Bala rectangular de cantos matados, a lo largo de x y centrada, con dos cuerdas."""
    b = .07; per = [(-W/2+b, -H/2), (W/2-b, -H/2), (W/2, -H/2+b), (W/2, H/2-b), (W/2-b, H/2), (-W/2+b, H/2), (-W/2, H/2-b), (-W/2, -H/2+b)]; c = shade(HENO, rng.uniform(.78, 1.15)); filas = []
    def fila(x, e): return [m.bm.verts.new(M @ Vector((x, p*e+rng.uniform(-.012, .012), q*e+rng.uniform(-.012, 0)))) for p, q in per]
    for x, e in ((-L/2, .9), (-L/2+b, 1), (0, 1), (L/2-b, 1), (L/2, .9)): filas.append(fila(x, e))
    for a, q in zip(filas, filas[1:]):
        for i in range(8): e = (i+1) % 8; m.cara((a[e], a[i], q[i], q[e])[::-1], PAJA, c)
    m.cara(filas[0][::-1], PAJA, c); m.cara(filas[-1], PAJA, c)
    for x in (-L*.24, L*.24): m.caja((x-.025, -W/2-.012, -H/2+.01), (x+.025, W/2+.012, H/2+.006), PAJA, rgb(.3, .2, .1), 1, None, M)

def pacas(m, x, y, z, w, d, h, rng, falta=0):
    """Pila que llena justo la caja w x d x h; `falta` deja huecos en la capa de arriba."""
    n = max(1, round(h/.8))
    for k in range(n):
        giro = k % 2; A, B = (d, w) if giro else (w, d); nx, ny = max(1, round(A/1.6)), max(1, round(B/.85))
        for i in range(nx):
            for j in range(ny):
                if k == n-1 and rng.random() < falta: continue
                p, q = -A/2+(i+.5)*A/nx, -B/2+(j+.5)*B/ny; M = T((x+(q if giro else p), y+(p if giro else q), z+(k+.5)*h/n)) @ R(giro*math.pi/2, 4, 'Z')
                paca(m, M, A/nx-.03, B/ny-.03, h/n-.01, rng)

def paja_suelta(m, x, y, r, n, rng):
    for _ in range(n): a = rng.uniform(0, 6.28); d = r*rng.uniform(.8, 1.15); mata(m, x+d*math.cos(a), y+d*math.sin(a), 0, rng, 5, .28, (.75, .52, .2))

# ---------- granero ----------
def techo_en(x):
    """Perfil quebrado del tejado del granero."""
    x = abs(x); return 6.1-x/2.4*.9 if x < 2.4 else 5.2-(x-2.4)/1.2*1.95

def tablas_verticales(m, L, E, cima, hue, M, c, rng):
    n = round(L/.29)
    for i in range(n):
        a, b = [-L/2+L*k/n for k in (i, i+1)]; zs = [.35, min(cima(a), cima(b))-.06]
        for x, h0, h1, w in hue:
            if abs((a+b)/2-x) < w/2: zs += [h0, h1]
        zs.sort()
        for p, q in zip(zs[::2], zs[1::2]):
            if q-p > .05: m.caja((a+.012, -E-.05, p), (b-.012, -E+.08, q), PINTURA, shade(c, rng.uniform(.78, 1.15)), max(1, round((q-p)/1.3)), None, M)

def marco(m, x, z0, z1, w, E, M, aspa=False):
    """Marco blanco; con `aspa`, tambien la hoja cerrada con su X."""
    for p, q in (((x-w/2-.08, z0), (x-w/2+.07, z1)), ((x+w/2-.07, z0), (x+w/2+.08, z1)), ((x-w/2-.08, z1-.05), (x+w/2+.08, z1+.12)), ((x-w/2, z0), (x+w/2, z0+.12))): m.caja((p[0], -E-.13, p[1]), (q[0], -E+.05, q[1]), PINTURA, BLANCO, 1, None, M)
    if not aspa: return
    m.caja((x-w/2, -E-.02, z0), (x+w/2, -E+.06, z1), PINTURA, shade(ROJO, .72), 2, None, M); d = math.atan2(z1-z0, w); L = math.hypot(z1-z0, w)/2-.1
    for s in (-1, 1): m.caja((-L, -.05, -.065), (L, .03, .065), PINTURA, BLANCO, 2, None, M @ T((x, -E-.05, (z0+z1)/2)) @ R(s*d, 4, 'Y'))

def faldon(m, p, q, y0, y1, c, M, rng, g=.1, n=10):
    """Plano de chapa de p a q (x, z), partido en tiras, con remate blanco en los dos bordes."""
    N = M @ T((p[0], 0, p[1])) @ R(math.atan2(p[1]-q[1], q[0]-p[0]), 4, 'Y'); L = math.hypot(q[0]-p[0], q[1]-p[1])
    for i in range(n): a, b = [y0+(y1-y0)*k/n for k in (i, i+1)]; m.caja((0, a, -g), (L, b, 0), CHAPA, shade(c, rng.uniform(.85, 1.12)), 3, None, N)
    for y in (y0-.05, y1-.05): m.caja((0, y, -.3), (L, y+.1, .02), PINTURA, BLANCO, 2, None, N)

def granero(rng):
    m = Malla(); W, D = 3.5, 2.7
    m.caja((-W-.1, -D-.1, 0), (W+.1, D+.1, .36), ROCA, PIEDRA, 4); m.caja((-W+.45, -D+.4, .3), (W-.45, D-.4, 3.2), TABLON, rgb(.09, .06, .045), 3); m.caja((-2.0, -D+.4, 3.1), (2.0, D-.4, 5.0), PAJA, rgb(.3, .22, .12), 3)
    frente = [(0, .35, 3.0, 2.9), (0, 3.75, 4.85, 1.3)]; atras = [(0, 3.75, 4.85, 1.3)]; lado = [(-1.3, 1.5, 2.45, .85), (1.3, 1.5, 2.45, .85)]
    for k in range(4):
        M = R(k*math.pi/2, 4, 'Z'); L, E = (2*W, D) if k % 2 == 0 else (2*D, W); hue = (frente, lado, atras, lado)[k]
        tablas_verticales(m, L, E, techo_en if k % 2 == 0 else lambda x: 3.45, hue, M, ROJO, rng)
        for x, a, b, w in hue:
            if w > 2: marco(m, -.73, a, b, 1.42, E, M, True); marco(m, .73, a, b, 1.42, E, M, True)
            else: marco(m, x, a, b, w, E, M)
        for x in (-L/2, L/2): m.caja((x-.12, -E-.09, .3), (x+.12, -E+.1, 3.3), PINTURA, BLANCO, 3, None, M)
        if k % 2 == 0: m.caja((-W, -E-.1, 3.28), (W, -E+.05, 3.46), PINTURA, BLANCO, 5, None, M)
    for s in (0, 1):
        M = R(s*math.pi, 4, 'Z'); faldon(m, (-.02, 6.2), (2.46, 5.27), -D-.32, D+.32, PIZARRA, M, rng); faldon(m, (2.38, 5.32), (3.72, 3.05), -D-.32, D+.32, PIZARRA, M, rng)
    m.tubo([(0, -D-.36, 6.17), (0, D+.36, 6.17)], .09, METAL, PIZARRA, 8)
    m.caja((-.09, -D-.95, 5.35), (.09, -D+.1, 5.5), TABLON, OSCURA); m.tubo([(0, -D-.85, 5.35), (0, -D-.85, 4.6)], .025, PAJA, HENO, 4)   # polea del pajar
    pacas(m, 0, -D+.35, 3.8, 1.1, .8, .6, rng)
    m.tubo([(0, 0, 6.1), (0, 0, 6.95)], .035, METAL, HIERRO, 5); m.caja((-.45, -.02, 6.68), (.45, .02, 6.73), METAL, HIERRO); m.casco((0, 0, 7.0), (.5, .05, .36), METAL, HIERRO, random.Random(4))   # veleta
    return m

# ---------- silos ----------
def escalera(m, a, r, z0, z1):
    M = R(a, 4, 'Z')
    for x in (-.24, .24): m.tubo([M @ Vector((x, -r-.16, z)) for z in (z0, (z0+z1)/2, z1)], .035, METAL, HIERRO, 5)
    for i in range(round((z1-z0)/.32)): z = z0+.2+i*.32; m.tubo([M @ Vector((x, -r-.16, z)) for x in (-.24, .24)], .025, METAL, HIERRO, 4)

def silo(tipo, rng):
    m = Malla(); alto = tipo == 'silo_alto'
    if alto:                                                    # chapa ondulada, franja roja y cupula
        torno(m, [(2.1, 0), (2.1, .5), (2.02, .56)], FACHADA, lambda j: rgb(.9, .88, .82)); per = []; z = .5
        while z < 9.6: per += [(1.93, z), (2.0, z+.1), (2.0, z+.2), (1.93, z+.38)]; z += .4
        torno(m, per, PINTURA, lambda j: shade(ROJO if 6.9 < per[j][1] < 8.5 else ACERO, .8 if j % 4 == 3 else 1.), 28)
        cup = [(2.08, 9.55), (2.08, 9.72)]+[(2.02*math.cos(t*.147), 9.72+2.02*math.sin(t*.147)) for t in range(1, 10)]+[(.3, 11.72), (.3, 11.8)]
        torno(m, cup, PINTURA, lambda j: shade(ACERO, 1.05 if j % 2 else .92), 24)
        m.tubo([(-1.2, -1.95, .3), (-1.2, -1.95, 9.4), (-.5, -1.1, 10.9)], .16, PINTURA, ACERO, 8); escalera(m, .35, 2.0, .5, 9.7)
        for z in (2.5, 5, 7.5): m.caja((-1.4, -2.05, z), (-1.0, -1.6, z+.12), METAL, HIERRO)
        m.caja((-.45, -2.12, .56), (.45, -1.7, 1.9), METAL, HIERRO, 2)
    else:                                                       # ladrillo con zunchos y gorro de tejas
        torno(m, [(1.88, 0), (1.88, .45), (1.8, .55)], ROCA, lambda j: PIEDRA); torno(m, [(1.72, .5+i*.55) for i in range(11)], LADRILLO, lambda j: shade(rgb(1.15, .95, .8), .92+.16*(j % 2)), 32)
        for z in (1.3, 2.5, 3.7, 4.9): torno(m, [(1.76, z), (1.76, z+.1)], METAL, lambda j: HIERRO, 32)
        torno(m, [(1.9, 5.9), (1.9, 6.04), (1.5, 6.62), (1.0, 7.1), (.45, 7.42), (.3, 7.6)], PINTURA, lambda j: shade(rgb(.12, .3, .27), 1.1 if j % 2 else .9), 20)
        for z in (.75, 1.85, 3.05, 4.25): m.caja((-.4, -1.86, z), (.4, -1.5, z+.8), TABLON, OSCURA); marco(m, 0, z, z+.75, .8, 1.76, Matrix())
        escalera(m, .55, 1.72, .5, 6.0)
    return m

def montoncito(o, x, y, r, h, seed):
    """Grano derramado al pie del silo."""
    m = Malla(); monticulo(m, r, h, seed, PAJA, rgb(1.2, .95, .5))
    for v in m.bm.verts: v.co += Vector((x, y, 0))
    unir(o, objeto(m, 'x'))

def hacer_silo(tipo, B):
    st = SPECS[tipo]; r = st['w']/2; col = (ACERO, ACERO, ROJO) if tipo == 'silo_alto' else (rgb(.62, .26, .17), rgb(.5, .2, .13)); u = Vector((-st['x'], st['z'], 0)).normalized()
    mat = PINTURA if tipo == 'silo_alto' else LADRILLO
    for nv in range(3):
        rng = random.Random(30+nv); o = objeto(silo(tipo, rng), f'{tipo}_{nv}')
        if nv:
            cortar(o, [mordisco(p, q, 31+i+nv*4, (1, 1, 1), PAJA) for i, (p, q) in enumerate(B[nv])]); montoncito(o, u.x*r, u.y*r, 1.0+.45*nv, .35+.3*nv, 3)
            X = Malla(); cascotes(X, rng, r*1.15, 0, 9*nv, col, mat); unir(o, objeto(X, 'x'))
        acabar(o, [])
    Rr = st['w']*.62; Hr = 1.4 if tipo == 'silo_alto' else 1.1; rng = random.Random(8); m = Malla(); monticulo(m, Rr, Hr, 5, PAJA, rgb(1.2, .95, .5)); cascotes(m, rng, Rr, Hr, 40, col, mat)
    for i in range(7):                                          # planchas dobladas y zunchos
        a = rng.uniform(0, 6.28); M = T((Rr*.7*math.cos(a), Rr*.7*math.sin(a), Hr*.62)) @ R(a, 4, 'Z') @ R(rng.uniform(.2, .8), 4, 'Y'); m.caja((-.8, -.6, -.03), (.8, .6, .03), PINTURA if tipo == 'silo_alto' else CHAPA, shade(rng.choice(col), .8) if tipo == 'silo_alto' else rgb(.12, .3, .27), 3, None, M)
    acabar(objeto(m, f'{tipo}_escombros'), [])

# ---------- henil y gallinero ----------
def henil(rng):
    """Cobertizo abierto por delante, lleno de pacas."""
    m = Malla(); X, Y = 2.55, 2.05
    m.caja((-2.8, -2.3, 0), (2.8, 2.3, .14), FACHADA, rgb(.8, .72, .6), 4)
    for x in (-X, 0, X):
        for y, h in ((-Y, 3.85), (Y, 3.2)): m.caja((x-.13, y-.13, .1), (x+.13, y+.13, h), TABLON, OSCURA, 4)
        for s in ((-1, 1) if x == 0 else (-1 if x > 0 else 1,)): m.tubo([(x, -Y, 2.9), (x+s*.85, -Y, 3.72)], .07, TABLON, OSCURA, 5)
    for y, h in ((-Y, 3.72), (Y, 3.07)): m.caja((-2.75, y-.1, h), (2.75, y+.1, h+.2), TABLON, OSCURA, 4)
    pared(m, 2*X, Y+.1, .14, 3.1, [], R(math.pi, 4, 'Z'), CLARA, rng)
    for s in (1, 3): pared(m, 2*Y, X+.1, .14, 1.9, [], R(s*math.pi/2, 4, 'Z'), CLARA, rng)
    faldon(m, (-2.5, 4.2), (2.45, 3.5), -2.95, 2.95, rgb(.3, .36, .38), R(math.pi/2, 4, 'Z'), rng, .1, 12)
    pacas(m, -.75, .35, .14, 3.2, 2.9, 2.45, rng, .35); pacas(m, 1.6, .5, .14, 1.4, 2.6, 1.6, rng, .3); pacas(m, .9, -1.5, .14, 1.5, .8, .75, rng)
    return m

def gallina(m, x, y, z, a, rng, c):
    M = T((x, y, z)) @ R(a, 4, 'Z')
    for p, t, k, mt in (((0, 0, .3), (.52, .34, .36), c, PAJA), ((.24, 0, .55), (.2, .18, .3), c, PAJA), ((-.27, 0, .5), (.2, .1, .34), shade(c, .8), PAJA), ((.26, 0, .74), (.18, .05, .13), rgb(.7, .03, .02), PINO), ((.38, 0, .58), (.14, .06, .07), rgb(1, .5, .05), PINO)): m.casco(M @ Vector(p), t, mt, k, rng, R(a, 4, 'Z'), 16)
    for s in (-.07, .07): m.tubo([M @ Vector((0, s, 0)), M @ Vector((0, s, .2))], .02, PINO, rgb(.9, .5, .08), 4)

def gallinero(rng):
    m = Malla(); W, D, Z = 4.2, 3.3, .75; al = 2.75
    for x in (-1.9, 0, 1.9):
        for y in (-1.45, 1.45): m.caja((x-.12, y-.12, 0), (x+.12, y+.12, Z), TABLON, OSCURA)
    for i in range(14): y = -2.0+4.0*i/14; m.caja((-2.4, y+.01, Z-.12), (2.4, y+4/14-.01, Z), TABLON, shade(OSCURA, rng.uniform(.8, 1.15)), 3)
    m.caja((-W/2+.35, -D/2+.35, Z), (W/2-.35, D/2-.35, al), TABLON, rgb(.1, .075, .05), 2)
    hue = [[(-1.15, Z+.05, 1.75, .8), (.75, 1.35, 2.2, 1.5)], [(0, 1.35, 2.2, 1.2)], [(0, 1.35, 2.2, 1.2)], [(0, 1.35, 2.2, 1.2)]]
    for k in range(4):
        M = R(k*math.pi/2, 4, 'Z'); L, E = (W, D/2) if k % 2 == 0 else (D, W/2); pared(m, L, E, Z, al, hue[k], M, MENTA, rng, PINTURA, BLANCO)
        for x, a, b, w in hue[k]:
            if a > 1:                                           # tela metalica
                for i in range(1, round(w/.17)): p = x-w/2+i*w/round(w/.17); m.tubo([M @ Vector((p, -E, a)), M @ Vector((p, -E, b))], .012, METAL, ACERO, 3)
                for i in range(1, 5): z = a+i*(b-a)/5; m.tubo([M @ Vector((x-w/2, -E, z)), M @ Vector((x+w/2, -E, z))], .012, METAL, ACERO, 3)
    for x in (-1, 1):
        for y in (-1, 1): m.caja((x*W/2-.1, y*D/2-.1, Z), (x*W/2+.1, y*D/2+.1, al+.05), PINTURA, BLANCO, 2)
    for s in (0, 1):
        M = R(s*math.pi+math.pi/2, 4, 'Z')
        for i in range(4): z = al+i*.24; w = D/2*(1-(i+.5)/4.3); m.caja((-w, -W/2-.04, z), (w, -W/2+.07, z+.228), PINTURA, shade(MENTA, rng.uniform(.8, 1.1)), 1, None, M)
        faldon(m, (-.02, 3.8), (2.08, 2.55), -2.5, 2.5, TEJA, R(s*math.pi+math.pi/2, 4, 'Z'), rng)
    m.tubo([(-2.55, 0, 3.77), (2.55, 0, 3.77)], .08, METAL, TEJA, 8)
    m.caja((0, -.42, -.05), (1.75, .42, .03), TABLON, CLARA, 3, None, T((-1.15, -2.0, Z)) @ R(-math.pi/2, 4, 'Z') @ R(.45, 4, 'Y'))   # rampa con travesanos
    for i in range(6): m.caja((.2+i*.26, -.42, .03), (.26+i*.26, .42, .07), TABLON, OSCURA, 1, None, T((-1.15, -2.0, Z)) @ R(-math.pi/2, 4, 'Z') @ R(.45, 4, 'Y'))
    m.caja((.3, -1.95, Z), (2.0, -1.68, 1.15), TABLON, CLARA, 2); paja_suelta(m, 0, 0, 2.5, 18, rng)
    for x, y, z, a, c in ((.6, -2.6, 0, 2.6, BLANCO), (2.5, -2.4, 0, 3.6, rgb(.8, .4, .2)), (1.0, -1.82, 1.15, .4, rgb(1.1, .75, .4))): gallina(m, x, y, z, a, rng, c)
    return m

def nave(tipo, hacer, B, col, chapa):
    """Los tres estados y los escombros de un edificio de madera."""
    st = SPECS[tipo]; w = st['w']/2; Rr = st['w']*.6; Hr = min(1.4, st['h']*.24)
    for nv in range(3):
        o = objeto(hacer(random.Random(9)), f'{tipo}_{nv}'); rng = random.Random(70+nv)
        if nv: cortar(o, [mordisco(p, r, 21+i+nv*3, (1, 1, .9), TABLON) for i, (p, r) in enumerate(B[nv])])
        X = Malla(); tablones(X, rng, [0, 10, 26][nv], w*1.02, 0, col); paja_suelta(X, 0, 0, w, 10*nv, rng); unir(o, objeto(X, 'x')); acabar(o, B[nv])
    rng = random.Random(80); m = Malla(); monticulo(m, Rr*.95, Hr*.9, 6, PAJA, shade(HENO, .7)); tablones(m, rng, 80, Rr, Hr, col)
    for i in range(12):
        a = rng.uniform(0, 6.28); r = Rr*rng.uniform(.1, 1.0); M = T((r*math.cos(a), r*math.sin(a), Hr*(1-(r/Rr/1.12)**2)+.2)) @ R(rng.uniform(0, 6), 4, 'Z') @ R(rng.uniform(-.5, .5), 4, 'X')
        if i % 2: paca(m, M, 1.3, .75, .65, rng)
        else: m.caja((-1.0, -.6, -.03), (1.0, .6, .03), CHAPA, shade(chapa, rng.uniform(.7, 1.1)), 3, None, M)
    acabar(objeto(m, f'{tipo}_escombros'), [])

# ---------- plataformas (mismas medidas que `platforms` en arenas.ts) ----------
def poste(m, x, y, z0, z1, r=.14): m.tubo([(x, y, z0), (x, y, (z0+z1)/2), (x, y, z1)], r, CORTEZA, OSCURA, 8)
def vacio(nombre, padre, loc):
    e = bpy.data.objects.new(nombre, None); bpy.context.scene.collection.objects.link(e); e.location = loc; e.parent = padre; return e
def hijo(m, nombre, padre): o = acabar(objeto(m, nombre), [], False); o.parent = padre; return o

def plataformas():
    m = Malla(); rng = random.Random(4)
    for x, y, w, d, h in ((-15.6, 10.4, 3.4, 3.4, 1.6), (-13.6, 15, 3.4, 4.6, 3.4), (12.4, 10.5, 3.2, 3.8, 2.1)): pacas(m, x, y, 0, w, d, h, rng); [paja_suelta(m, x+s*w*.35, y, w*.45, 9, rng) for s in (-1, 1)]
    # pasarela del estanque: x -1, y -21.5, 4 x 13, arriba a .9
    for i in range(40): y = -28+13*i/40; m.caja((-3+rng.uniform(-.05, .05), y+.012, .79), (1+rng.uniform(-.05, .05), y+13/40-.012, .9), TABLON, shade(CLARA, rng.uniform(.7, 1.1)), 3)
    for x in (-2.75, .75): m.caja((x-.1, -27.95, .55), (x+.1, -15.05, .79), TABLON, OSCURA, 8)
    for i in range(5):
        for x in (-2.85, .85): poste(m, x, -27.6+i*3.05, -.3, .95, .16)
    # molino: x -25, y 25.4, 3.6 x 3.6, arriba a 11.6
    c = (-25, 25.4, 0); torno(m, [(2.05, 0), (2.0, .9), (1.92, 1.0)], ROCA, lambda j: PIEDRA, 28, T(c)); torno(m, [(1.88-.052*(z-1), z) for z in [1+i*9.7/12 for i in range(13)]], FACHADA, lambda j: BLANCO, 28, T(c))
    torno(m, [(1.55, 10.6), (1.95, 10.75), (1.9, 10.95), (1.72, 11.3), (1.45, 11.52), (.3, 11.6)], TABLON, lambda j: shade(rgb(1.4, .6, .4), 1-.12*(j % 2)), 24, T(c))
    M = T(c); m.caja((-.6, -2.12, .1), (.6, -1.6, 2.2), TABLON, OSCURA, 2, None, M); marco(m, 0, .1, 2.2, 1.2, 2.06, M)
    for a, z in ((0, 4.2), (0, 6.6), (1.4, 5.2), (-1.4, 3.4)): N = M @ R(a, 4, 'Z'); r = 1.88-.052*z; m.caja((-.32, -r-.08, z), (.32, -r+.3, z+.85), NEON, rgb(.06, .1, .14), 1, None, N); marco(m, 0, z, z+.8, .64, r+.03, N)
    # deposito de agua: x 24.5, y 19, 4.6 x 4.6, arriba a 5.4
    x, y = 24.5, 19; m.caja((x-1.5, y-1.5, 0), (x+1.5, y+1.5, 2.5), LADRILLO, rgb(1.1, .9, .75), 3); m.caja((x-.5, y-1.6, .05), (x+.5, y-1.4, 1.9), TABLON, OSCURA, 2)
    for a in (-1, 1):
        for b in (-1, 1): m.caja((x+a*2.1-.16, y+b*2.1-.16, 0), (x+a*2.1+.16, y+b*2.1+.16, 2.7), TABLON, OSCURA, 3)
        for s in (-1, 1): m.tubo([(x-2.1, y+a*2.12, .3 if s > 0 else 2.4), (x+2.1, y+a*2.12, 2.4 if s > 0 else .3)], .07, TABLON, OSCURA, 5); m.tubo([(x+a*2.12, y-2.1, .3 if s > 0 else 2.4), (x+a*2.12, y+2.1, 2.4 if s > 0 else .3)], .07, TABLON, OSCURA, 5)
    m.caja((x-2.3, y-2.3, 2.5), (x+2.3, y+2.3, 2.75), TABLON, OSCURA, 4)
    for i in range(30): N = T((x, y, 0)) @ R(i/30*6.28319, 4, 'Z'); m.caja((-.225, -2.16, 2.75), (.225, -2.0, 5.2), TABLON, shade(CLARA, rng.uniform(.75, 1.15)), 3, None, N)
    for z in (3.1, 3.9, 4.75): torno(m, [(2.2, z), (2.2, z+.09)], METAL, lambda j: HIERRO, 30, T((x, y, 0)))
    for i in range(12): a = y-2.3+4.6*i/12; m.caja((x-2.3, a+.012, 5.2), (x+2.3, a+4.6/12-.012, 5.4), TABLON, shade(CLARA, rng.uniform(.75, 1.05)), 3)
    m.caja((x-1.5, y-2.32, 3.5), (x+1.5, y-2.2, 4.5), PINTURA, BLANCO, 2); letrero(m, 'VALLE', T((x, y-2.34, 4.0)), rgb(.08, .3, .12), .72); m.tubo([(x+1.75, y-1.75, .2), (x+1.75, y-1.75, 2.6)], .1, METAL, HIERRO, 7)
    # bancales de lavanda al borde izquierdo
    bloque(m, -35.25, -6, 10.5, 12, -4.6, .8, 3, False, .8); bloque(m, -38, -6, 5, 12, .3, 3.0, 5, False)
    for x0, z, L in ((-34.4, .8, 5.6), (-33.0, .8, 5.6), (-31.6, .8, 5.6), (-39.4, 3.0, 5.6), (-37.9, 3.0, 5.6), (-36.5, 3.0, 5.6)):
        for i in range(26):
            y0 = -6-L+2*L*i/25; mata(m, x0+rng.uniform(-.12, .12), y0, z, rng, 7, .4, (.2, .3, .12))
            for _ in range(5): p = Vector((x0+rng.uniform(-.26, .26), y0+rng.uniform(-.2, .2), z+rng.uniform(.3, .55))); m.casco(p, (.09, .09, .26), PINO, shade(rgb(.24, .09, .5), rng.uniform(.7, 1.3)), rng, None, 7)
    o = acabar(objeto(m, 'plataformas'), [], False)
    aspas(o); trigo(o)

def aspas(padre):
    """Las cuatro aspas giran con las cestas: eje en (-25, 23.8, 9)."""
    e = vacio('aspas', padre, (-25, 23.8, 9)); m = Malla(); m.tubo([(0, .9, 0), (0, -.3, 0)], .24, TABLON, OSCURA, 10); m.tubo([(0, -.12, 0), (0, -.36, 0)], .42, METAL, ROJO, 12)
    for k in range(4):
        M = R(k*math.pi/2, 4, 'Y'); m.caja((-.09, -.1, .2), (.09, .08, 5.75), TABLON, OSCURA, 5, None, M); m.caja((.55, -.06, 1.3), (.95, .04, 1.36), TABLON, CLARA, 1, None, M)
        for i in range(11): m.caja((-.1, -.07, 1.3+i*.4), (1.35, .03, 1.36+i*.4), TABLON, CLARA, 1, None, M)
        m.caja((1.3, -.07, 1.3), (1.37, .03, 5.36), TABLON, CLARA, 3, None, M); m.caja((.08, .0, 1.4), (1.3, .03, 5.3), PINTURA, BLANCO, 3, None, M)
    hijo(m, 'aspas_malla', e)

def trigo(padre):
    """Dos campos de ocho hileras; cada hilera es un nodo para que el juego la meza, y comparten malla."""
    mallas = []
    for v in range(2):
        m = Malla(); rng = random.Random(60+v)
        for i in range(44):
            for _ in range(5):
                b = Vector((rng.uniform(-.42, .42), -4.75+i*.22+rng.uniform(-.1, .1), 0)); h = rng.uniform(.85, 1.25); d = Vector((rng.uniform(-.16, .16), rng.uniform(-.16, .16), h)); c = shade(rgb(.58, .33, .06), rng.uniform(.7, 1.2)); a = rng.uniform(0, 3.14); s = Vector((math.cos(a), math.sin(a), 0))*.035
                for e in (s, -s): m.cara([m.bm.verts.new(p) for p in (b+e, b-e, b+d)], PINO, shade(c, .75))
                s = s.normalized()*.042; t = s.cross(Vector((0, 0, 1))); q = b+d; w = [q+s, q+t, q-s, q-t]; f0, f1 = q-Vector((0, 0, .1)), q+d*.34
                for k in range(4): m.cara([m.bm.verts.new(p) for p in (w[k], w[(k+1) % 4], f1)][::-1], PINO, c); m.cara([m.bm.verts.new(p) for p in (w[(k+1) % 4], w[k], f0)][::-1], PINO, c)
        mallas.append(m)
    datos = [acabar(objeto(m, f'espigas_{i}'), [], False) for i, m in enumerate(mallas)]
    for i in range(16):
        e = vacio(f'trigo_{i}', padre, ((-1 if i < 8 else 1)*(20.8+i % 8), 0, 0)); o = datos[i % 2] if i < 2 else bpy.data.objects.new(f'espigas_{i}', datos[i % 2].data)
        if i > 1: bpy.context.scene.collection.objects.link(o)
        o.parent = e

def moviles():
    # carreta: origen arriba de la carga, 5.4 x 3
    m = Malla(); rng = random.Random(6); pacas(m, 0, 0, -.8, 5.2, 2.8, .8, rng)
    m.caja((-2.7, -1.5, -.95), (2.7, 1.5, -.8), TABLON, OSCURA, 4); rojo = rgb(.7, .1, .05)
    for s in (-1, 1):
        for z in (-.78, -.5, -.22): m.caja((-2.7, s*1.46-.05, z), (2.7, s*1.46+.05, z+.17), PINTURA, rojo, 4); m.caja((s*2.66-.05, -1.45, z), (s*2.66+.05, 1.45, z+.17), PINTURA, rojo, 2)
        for x in (-2.4, -.8, .8, 2.4): m.caja((x-.07, s*1.54-.05, -.9), (x+.07, s*1.54+.05, .02), TABLON, OSCURA, 1)
        m.tubo([(s*1.75, -1.5, -1.15), (s*1.75, 1.5, -1.15)], .08, METAL, HIERRO, 6); m.caja((s*1.75-.12, -1, -1.15), (s*1.75+.12, 1, -.92), TABLON, OSCURA)
    m.tubo([(2.6, 0, -1.0), (3.9, 0, -1.35)], .07, TABLON, OSCURA, 6); o = acabar(objeto(m, 'carreta'), [], False)
    q = Malla(); pts = [(.55*math.cos(k/20*6.28319), 0, .55*math.sin(k/20*6.28319)) for k in range(21)]; q.tubo(pts, .055, METAL, HIERRO, 6, None, False); q.tubo([(p[0]*.88, 0, p[2]*.88) for p in pts], .05, TABLON, OSCURA, 4, None, False); q.tubo([(0, -.12, 0), (0, .12, 0)], .13, TABLON, CLARA, 8)
    for k in range(8): a = k/8*6.28319; q.tubo([(0, 0, 0), (.5*math.cos(a), 0, .5*math.sin(a))], .035, TABLON, CLARA, 4)
    ru = acabar(objeto(q, 'radios_0'), [], False)
    for i, (x, y) in enumerate(((-1.75, -1.62), (1.75, -1.62), (-1.75, 1.62), (1.75, 1.62))):
        e = vacio(f'rueda_{i}', o, (x, y, -1.15)); w = ru if i == 0 else bpy.data.objects.new(f'radios_{i}', ru.data)
        if i: bpy.context.scene.collection.objects.link(w)
        w.parent = e
    # cesta del molino: 3.2 x 3, cuelga de un pasador a .4 sobre el suelo de la cesta y 1.6 por detras
    m = Malla()
    for i in range(9): x = -1.6+3.2*i/9; m.caja((x+.01, -1.5, -.12), (x+3.2/9-.01, 1.5, 0), TABLON, shade(CLARA, rng.uniform(.8, 1.1)), 3)
    for y in (-1.45, 1.45): m.caja((-1.6, y-.06, -.4), (1.6, y+.06, -.12), PINTURA, rojo, 3)
    for x in (-1.55, 1.55): m.caja((x-.06, -1.5, -.4), (x+.06, 1.5, -.12), PINTURA, rojo, 3); m.tubo([(x, 1.42, -.1), (x*.6, 1.5, .4), (0, 1.55, .4)], .06, METAL, HIERRO, 6)
    m.tubo([(0, 1.3, .4), (0, 1.75, .4)], .12, METAL, HIERRO, 8); acabar(objeto(m, 'cesta'), [], False)
    # globo: cesta de 4.6 x 4.6 con el suelo en el origen
    m = Malla(); n = 17
    for i in range(12): y = -2.3+4.6*i/12; m.caja((-2.3, y+.01, -.14), (2.3, y+4.6/12-.01, 0), TABLON, shade(CLARA, rng.uniform(.8, 1.1)), 3)
    for k in range(4):
        M = R(k*math.pi/2, 4, 'Z')
        for i in range(6):
            for j in range(10): a = -2.2+.44*j; e = .04*(-1)**(i+j); m.caja((a, -2.24-e-.05, -1.5+i*.225), (a+.44, -2.24-e+.06, -1.29+i*.225), PAJA, shade(rgb(.85, .55, .3), rng.uniform(.8, 1.15)), 1, None, M)
        m.tubo([M @ Vector((-2.25, -2.25, 0)), M @ Vector((2.25, -2.25, 0))], .12, PINTURA, ROJO, 8); m.tubo([M @ Vector((-2.2, -2.2, -.1)), M @ Vector((-.75, -.75, 6.4))], .035, METAL, HIERRO, 5); m.tubo([M @ Vector((-1.0, -2.36, -.3)), M @ Vector((-1.0, -2.44, -1.0))], .22, PAJA, rgb(1.1, .95, .8), 8)
    m.caja((-2.1, -2.1, -1.52), (2.1, 2.1, -1.45), TABLON, OSCURA, 2); torno(m, [(.85, 6.3), (.95, 6.4), (.95, 6.55)], METAL, lambda j: HIERRO, 16); m.casco((0, 0, 6.9), (.5, .5, 1.2), NEON, rgb(1, .62, .18), rng, None, 20)
    per = [(.95, 6.9), (1.5, 7.7), (2.6, 9.2), (3.7, 11), (4.4, 12.9), (4.55, 14.4), (4.2, 15.8), (3.3, 17), (1.9, 17.8), (.3, 18.1)]; n = 24; F = []
    for r, z in per: F.append([m.bm.verts.new((r*(1+.025*(i % 2))*math.cos(i/n*6.28319), r*(1+.025*(i % 2))*math.sin(i/n*6.28319), z)) for i in range(n)])
    gajo = (ROJO, rgb(1.15, .62, .08), BLANCO, rgb(.06, .3, .42))
    for j, (a, b) in enumerate(zip(F, F[1:])):
        for i in range(n): e = (i+1) % n; m.cara((a[i], a[e], b[e], b[i]), PINTURA, BLANCO if j == 4 else gajo[(i//3) % 4]).smooth = True
    m.cara(F[-1], PINTURA, ROJO); m.cara(F[0][::-1], PINTURA, rgb(.12, .05, .03)); acabar(objeto(m, 'globo'), [], False)

# ---------- suelo y fondo ----------
HUERTOS = ((-29, -29, -11, -15), (11, -29, 29, -16), (6, 21, 21, 29))
CX, CY = -1, -21.5                                            # estanque de 16 x 10; el agua la pone el juego a .06
def flor(m, x, y, h, c, rng, r=.13):
    m.tubo([(x, y, 0), (x+rng.uniform(-.06, .06), y, h)], .018, PINO, rgb(.14, .32, .06), 3); p = [m.bm.verts.new((x+r*math.cos(k*1.2566), y+r*math.sin(k*1.2566), h+.04)) for k in range(5)]; t = m.bm.verts.new((x, y, h-.03))
    for k in range(5): m.cara((p[k], p[(k+1) % 5], t), PINO, c)
def suelo():
    m = Malla(); N = 60; g = [[m.bm.verts.new((-30+60*i/N, -30+60*j/N, 0)) for j in range(N+1)] for i in range(N+1)]; rng = random.Random(12)
    def senda(p):                                               # tierra pisada: lo que recorre la carreta, puertas y paso al estanque
        d = max(0, abs(p.x)-12)+abs(p.y-7)*.8; d = min(d, max(0, abs(p.y-1.5)-13)+abs(p.x+1-2.6*math.sin(p.y*.16))*1.1, math.hypot(max(0, abs(p.x+7.5)-1.6), max(0, abs(p.y-10)-2.5)), math.hypot(p.x-16.5, (p.y+16)*1.6)*.8)
        return min(1, max(0, (2.5-d+1.5*noise.noise(p*.35))/1.6))
    for i in range(N):
        for j in range(N):
            x, y = -30+60*(i+.5)/N, -30+60*(j+.5)/N; h = any(a < x < c and b < y < d for a, b, c, d in HUERTOS); f = m.cara((g[i][j], g[i+1][j], g[i+1][j+1], g[i][j+1]), SURCO if h else HIERBA, BLANCO)
            for l in f.loops:
                p = l.vert.co; k = 1+.3*noise.noise(p*.16)+.16*noise.noise(p*.6)
                if h: l[m.col] = v3(TIERRA*.62*k)
                else: s = senda(p); l[m.col] = v3((VERDE*k+Vector((.07, .02, 0))*noise.noise(p*.09+Vector((7, 0, 0)))).lerp(TIERRA*1.15*k, s*.85))
    n = 64; aros = []
    def caja_r(u, a, b): return min(a/max(abs(u.x), 1e-6), b/max(abs(u.y), 1e-6))
    for f, z in ((lambda u: 1/math.hypot(u.x/7.3, u.y/4.4)*(.97+.06*noise.noise(u*2.1)), .02), (lambda u: 1/math.hypot(u.x/7.9, u.y/4.95)*(1+.05*noise.noise(u*2.1)), .19), (lambda u: caja_r(u, 8.35, 5.35), .19), (lambda u: caja_r(u, 9.6, 6.5), -.03)):
        fila = []
        for i in range(n): u = Vector((math.cos((i+.5)/n*6.28319), math.sin((i+.5)/n*6.28319), 0)); fila.append(m.bm.verts.new(Vector((CX, CY, z))+u*f(u)))
        aros.append(fila)
    for k, (a, b) in enumerate(zip(aros, aros[1:])):
        for i in range(n): e = (i+1) % n; f = m.cara((a[i], b[i], b[e], a[e]), HIERBA, v3(VERDE)); [l.__setitem__(m.col, v3(TIERRA*.55 if k == 0 and l.vert.co.z < .1 else VERDE*(1+.3*noise.noise(l.vert.co*.6)))) for l in f.loops]
    for i in range(46):                                         # piedras, juncos y nenufares
        a = rng.uniform(0, 6.28); x, y = CX+7.7*math.cos(a), CY+4.8*math.sin(a)
        if -3.4 < x < 1.4: continue
        if i % 2: s = rng.uniform(.4, .9); m.casco((x, y, .16), (s*1.4, s*1.1, s*.7), ROCA, shade(PIEDRA, rng.uniform(.7, 1.05)), rng, R(a, 4, 'Z'), 15)
        else: mata(m, x, y, .1, rng, 12, 1.25, (.07, .2, .03)); [m.tubo([(x+q, y+.1, .9), (x+q*1.1, y+.1, 1.35)], .06, PINO, rgb(.25, .12, .05), 6) for q in (-.15, .2)]
    for i in range(14):
        x, y, r = CX+rng.choice([-1, 1])*rng.uniform(2.9, 6), CY+rng.uniform(-2.6, 2.6), rng.uniform(.28, .5); a = rng.uniform(0, 6); q = [m.bm.verts.new((x, y, .16))]+[m.bm.verts.new((x+r*math.cos(a+k*.58), y+r*math.sin(a+k*.58), .17)) for k in range(11)]
        for k in range(1, 11): m.cara((q[0], q[k], q[k+1]), PINO, rgb(.06, .21, .05))
        if i % 3 == 0: m.casco((x, y, .28), (.3, .3, .22), PINO, rgb(1.1, .5, .65), rng, None, 12)
    for h, (a, b, c, d) in enumerate(HUERTOS):                  # coles, calabazas y girasoles, en la cresta de cada surco
        for r in range(-30, 30):
            y = 1.2*(r-.25)
            if not b+.4 < y < d-.4: continue
            x = a+.8
            while x < c-.5:
                X, Y = x+rng.uniform(-.12, .12), y+rng.uniform(-.08, .08); x += (1.15, 1.7, 1.3)[h]
                if h == 1:
                    v = rng.choice((rgb(.12, .3, .08), rgb(.18, .36, .12), rgb(.2, .05, .17))); m.casco((X, Y, .2), (.46, .46, .4), PINO, shade(v, 1.25), rng, None, 10)
                    for k in range(6): t = k*1.047+rng.random(); u = Vector((math.cos(t), math.sin(t), 0)); s = Vector((-u.y, u.x, 0)); o = Vector((X, Y, .05)); q = [o+u*.1-s*.12, o+u*.42-s*.2+Vector((0, 0, .16)), o+u*.42+s*.2+Vector((0, 0, .16)), o+u*.1+s*.12]; m.cara([m.bm.verts.new(p) for p in q], PINO, shade(v, rng.uniform(.7, 1))); m.cara([m.bm.verts.new(p) for p in q[::-1]], PINO, shade(v, .5))
                elif h == 0:
                    mata(m, X, Y, 0, rng, 7, .42, (.12, .3, .05))
                    if rng.random() < .42: s = rng.uniform(.3, .55); m.casco((X+.3, Y, s*.38), (s*1.2, s*1.2, s*.9), PINO, shade(rgb(.75, .17, .01), rng.uniform(.8, 1.1)), rng, None, 22); m.tubo([(X+.3, Y, s*.7), (X+.34, Y, s*1.05)], .035, PINO, rgb(.2, .28, .06), 4)
                else:
                    z = rng.uniform(1.3, 1.9); m.tubo([(X, Y, 0), (X, Y-.03, z*.6), (X, Y-.12, z)], .035, PINO, rgb(.16, .34, .07), 4)
                    for k in range(3): t = rng.uniform(0, 6.28); mata(m, X, Y, z*(.2+.2*k), rng, 2, .4, (.14, .34, .07))
                    q = [m.bm.verts.new((X+.36*math.cos(k*.4488)*(1 if k % 2 else .72), Y-.16-.05*(k % 2), z+.36*math.sin(k*.4488)*(1 if k % 2 else .72))) for k in range(14)]; t = m.bm.verts.new((X, Y-.2, z)); e = m.bm.verts.new((X, Y-.02, z))
                    for k in range(14): m.cara((q[k], q[(k+1) % 14], t), PINO, rgb(.95, .45, .015)); m.cara((q[(k+1) % 14], q[k], e), PINO, rgb(.2, .3, .06))
                    m.casco((X, Y-.2, z), (.26, .1, .26), PINO, rgb(.16, .08, .03), rng, None, 14)
    puesto = 0
    while puesto < 190:                                         # hierba alta y flores donde nadie pisa
        x, y = rng.uniform(-29.5, 29.5), rng.uniform(-29.5, 29.5)
        if senda(Vector((x, y, 0))) > .05 or any(a-.3 < x < c+.3 and b-.3 < y < d+.3 for a, b, c, d in HUERTOS) or (abs(x-CX) < 8.6 and abs(y-CY) < 5.6): continue
        puesto += 1; mata(m, x, y, 0, rng, 6, .42, (.12, .27, .035))
        if puesto % 3 == 0:
            c = rng.choice([BLANCO, rgb(1.1, .75, .08), rgb(.8, .08, .05), rgb(.45, .25, .8)])
            for _ in range(4): flor(m, x+rng.uniform(-.7, .7), y+rng.uniform(-.7, .7), rng.uniform(.25, .42), c, rng)
    acabar(objeto(m, 'suelo'), [], False)

BOLAS = {}
def matorral(m, p, t, c, rng, fino=2):
    """Bola irregular y suave con textura de hierba, mas oscura por debajo."""
    if fino not in BOLAS:
        q = bmesh.new(); bmesh.ops.create_icosphere(q, subdivisions=fino, radius=1); BOLAS[fino] = [v.co.copy() for v in q.verts], [[v.index for v in f.verts] for f in q.faces]; q.free()
    co, caras = BOLAS[fino]; off = Vector((rng.random()*50, rng.random()*50, 0)); vs = [m.bm.verts.new(Vector(p)+Vector([n[i]*t[i]/2 for i in range(3)])*(1+.55*noise.noise(n*1.6+off))) for n in co]
    for q in caras:
        f = m.cara([vs[i] for i in q], HIERBA, c); f.smooth = True
        for l, i in zip(f.loops, q): l[m.col] = shade(c, .72+.34*co[i].z)

def arbol(m, x, y, z, h, rng, fruta=None):
    """Tronco con ramas y copa de hojas sueltas sobre un relleno oscuro."""
    b = Vector((x, y, z)); c = b+Vector((rng.uniform(-.3, .3), rng.uniform(-.3, .3), h*.45)); m.tubo([b-Vector((0, 0, .3)), b.lerp(c, .5)+Vector((.12, 0, 0)), c], h*.05, CORTEZA, rgb(1.5, 1.2, .95), 8, h*.035); v = shade(rgb(.075, .19, .025), rng.uniform(.8, 1.25))
    for i in range(6):
        a = i*1.257+rng.uniform(-.3, .3); r = h*(.2 if i < 5 else 0); p = c+Vector((r*math.cos(a), r*math.sin(a), h*(rng.uniform(.12, .28) if i < 5 else .38))); s = h*rng.uniform(.19, .25); m.tubo([c-Vector((0, 0, .2)), p], h*.025, CORTEZA, rgb(1.3, 1, .8), 5, h*.01); matorral(m, p, (s*1.85, s*1.85, s*1.7), shade(v, 1.0), rng)
        for _ in range(75):
            u = Vector([rng.gauss(0, 1) for _ in range(3)]).normalized(); q = p+u*s*rng.uniform(.82, 1.08); t = u.orthogonal().normalized(); t = (R(rng.uniform(0, 6.28), 3, u) @ t+u*rng.uniform(-.1, .5)).normalized(); w = u.cross(t).normalized()*h*.032; L = t*h*.085; k = shade(v, rng.uniform(.7, 1.35)*(.8+.35*u.z)); f = [q, q+L*.5+w, q+L, q+L*.5-w]
            m.cara([m.bm.verts.new(e) for e in f], PINO, k); m.cara([m.bm.verts.new(e) for e in f[::-1]], PINO, k)
        if fruta:
            for _ in range(6): u = Vector([rng.gauss(0, 1) for _ in range(3)]).normalized(); m.casco(p+u*s*1.05, (.2, .2, .2), PINO, fruta, rng, None, 12)

def altura(p):
    """Relieve del valle: llano junto a la granja y colinas alrededor."""
    r = math.hypot(p.x, p.y); k = min(1, max(0, (r-58)/170)); k = k*k*(3-2*k); q = Vector((p.x, p.y, 0))
    return -4.2+.35*noise.noise(q*.05)+k*(17+17*noise.noise(q*.011+Vector((3, 8, 0)))+7*noise.noise(q*.03))
def fondo():
    m = Malla(); E = 30.02; n = 34; K = 6; filas = []; rng = random.Random(8)
    per = [(-E+2*E*i/n, -E) for i in range(n)]+[(E, -E+2*E*i/n) for i in range(n)]+[(E-2*E*i/n, E) for i in range(n)]+[(-E, E-2*E*i/n) for i in range(n)]
    for j in range(K+1):                                        # talud de hierba y tierra
        t = j/K; f = []
        for x, y in per:
            u = Vector((x if abs(x) > E-.1 else 0, y if abs(y) > E-.1 else 0, 0)).normalized(); q = Vector((x, y, 0)); f.append(m.bm.verts.new(q+Vector((0, 0, -.02-4.6*t**.9))+u*(t**1.3*5*(1+.4*noise.noise(q*.15))+(.25*noise.noise(q*.5+Vector((0, 0, j)))+.12 if j else 0))))
        filas.append(f)
    for a, b in zip(filas, filas[1:]):
        for i in range(4*n):
            e = (i+1) % (4*n); f = m.cara((b[i], b[e], a[e], a[i]), HIERBA, BLANCO); f.smooth = True
            for l in f.loops: p = l.vert.co; l[m.col] = v3(VERDE.lerp(TIERRA*.7, min(1, max(0, .5+1.6*noise.noise(p*.4)-.25*(p.z > -.3)))))
    # campos: mosaico de Voronoi sobre el relieve
    A, Q = 200, 64; g = [[None]*A for _ in range(Q+1)]; sem = [Vector(((i+rng.uniform(-.38, .38))*34, (j+rng.uniform(-.38, .38))*26, 0)) for i in range(-10, 11) for j in range(-13, 14)]
    tipo = [rng.choice([(HIERBA, VERDE*1.05), (HIERBA, VERDE*.85), (HIERBA, Vector((.32, .42, .08))), (SURCO, Vector((.72, .46, .1))), (SURCO, TIERRA*.8), (SURCO, Vector((.19, .34, .07))), (SURCO, Vector((.62, .5, .07))), (HIERBA, Vector((.6, .47, .16))), (SURCO, Vector((.2, .11, .4)))]) for _ in sem]; giro = [rng.uniform(0, 3.14) for _ in sem]
    for j in range(Q+1):
        r = 29+301*(j/Q)**1.7
        for i in range(A): a = i/A*6.28319; p = Vector((r*math.cos(a), r*math.sin(a), 0)); p.z = altura(p) if r > 34 else -4.6; g[j][i] = m.bm.verts.new(p)
    ids = {}
    for j in range(Q):
        for i in range(A):
            e = (i+1) % A; vs = (g[j][i], g[j+1][i], g[j+1][e], g[j][e]); c = sum((v.co for v in vs), Vector())/4; w = Vector((c.x+5*noise.noise(c*.04), c.y+5*noise.noise(c*.04+Vector((9, 0, 0))), 0)); k = min(range(len(sem)), key=lambda q: (sem[q]-w).length_squared); ids[j, i] = k
            mt, col = tipo[k]; T0 = 13 if mt == SURCO else 16; cs, sn = math.cos(giro[k]), math.sin(giro[k]); f = m.cara(vs, mt, BLANCO, [((v.co.x*cs+v.co.y*sn)/T0+.013, (v.co.y*cs-v.co.x*sn)/T0+.013) for v in vs]); f.smooth = True
            for l in f.loops: l[m.col] = v3(col*(1+.25*noise.noise(l.vert.co*.03)))
    libre = lambda p: not (p.y < 0 and math.hypot(p.x, p.y) < 75) and not (-44 < p.x < -28 and -15 < p.y < 4) and math.hypot(p.x-36, p.y-16) > 9
    for (j, i), k in ids.items():                               # setos en las lindes
        r = g[j][i].co.xy.length
        if 48 < r < 190 and (ids.get((j+1, i), k) != k or ids[j, (i+1) % A] != k) and rng.random() < .5:
            p = g[j][i].co; s = rng.uniform(1.0, 1.9)*(1+r/260)
            if libre(p): matorral(m, p+Vector((0, 0, s*.3)), (s*2.1, s*2.1, s*1.4), shade(rgb(.1, .22, .04), rng.uniform(.7, 1.3)), rng, 2 if r < 80 else 1)
    def sitio(r0, r1):
        while True:
            a, r = rng.uniform(0, 6.28), rng.uniform(r0, r1); p = Vector((r*math.cos(a), r*math.sin(a), 0)); p.z = altura(p)
            if libre(p): return p, a
    for _ in range(190):                                        # arboledas
        p, _a = sitio(75, 270)
        for _ in range(rng.choice((1, 1, 3, 5))): s = rng.uniform(2.6, 5); q = p+Vector((rng.uniform(-6, 6), rng.uniform(-6, 6), 0)); q.z = altura(q)+s*.6; matorral(m, q, (s*1.5, s*1.5, s*1.6), shade(rgb(.09, .22, .035), rng.uniform(.65, 1.35)), rng, 2 if p.xy.length < 120 else 1)
    for _ in range(26):                                         # caserios
        p, a = sitio(70, 190); w, d, h = rng.uniform(5, 8), rng.uniform(4, 5.5), rng.uniform(2.8, 4); M = T(p) @ R(a+math.pi/2+rng.uniform(-.5, .5), 4, 'Z'); m.caja((-w/2, -d/2, -2), (w/2, d/2, h), *rng.choice([(FACHADA, BLANCO), (FACHADA, CREMA), (PINTURA, ROJO)]), 1, None, M)
        v = [m.bm.verts.new(M @ Vector(q)) for q in ((-w/2-.4, -d/2-.4, h), (w/2+.4, -d/2-.4, h), (w/2+.4, d/2+.4, h), (-w/2-.4, d/2+.4, h), (-w/2-.4, 0, h+d*.45), (w/2+.4, 0, h+d*.45))]
        for q in ((0, 1, 5, 4), (2, 3, 4, 5), (1, 2, 5), (3, 0, 4), (3, 2, 1, 0)): m.cara([v[t] for t in q], CHAPA, TEJA)
        for x in (-w*.25, w*.25): m.caja((x-.4, -d/2-.06, h*.4), (x+.4, -d/2+.1, h*.4+1.1), PINTURA, rgb(.1, .15, .2), 1, None, M)
    for _ in range(38):                                         # rollos de heno en los prados cercanos
        p, a = sitio(44, 95); M = T(p+Vector((0, 0, 1.0))) @ R(rng.uniform(0, 3.1), 4, 'Z'); torno(m, [(1.05, -.8), (1.12, -.6), (1.12, .6), (1.05, .8)], PAJA, lambda j: HENO, 14, M @ R(math.pi/2, 4, 'Y'))
    for x, y, h in ((-14, 38, 8.5), (-3, 41, 7), (9, 37.5, 8), (19, 42, 9), (-40, 30, 9.5), (-46, 14, 8), (-49, -20, 7.5), (45, -4, 8.5), (42, -17, 7), (50, 26, 9), (31, 39, 7.5)): q = Vector((x, y, 0)); arbol(m, x, y, altura(q), h, rng, rgb(.75, .06, .03) if h < 8.2 else None)
    for (x0, y0), (x1, y1) in (((-36, 35), (30, 35.5)), ((41, 24), (43, -24))):       # cercas de los prados, abajo del talud
        L = math.hypot(x1-x0, y1-y0); N = round(L/2.4); P = [Vector((x0+(x1-x0)*i/N, y0+(y1-y0)*i/N, 0)) for i in range(N+1)]
        for p in P: p.z = altura(p)
        for p, q in zip(P, P[1:]):
            m.caja(p-Vector((.1, .1, .3)), p+Vector((.1, .1, 1.35)), TABLON, CLARA, 1)
            for z in (.5, 1.05): m.tubo([p+Vector((0, 0, z+rng.uniform(-.05, .05))), q+Vector((0, 0, z))], .07, TABLON, CLARA, 4)
    acabar(objeto(m, 'fondo'), [], False)

# ---------- todo ----------
comun.POLVO = POLVO = rgb(.7, .62, .52)
preparar({FACHADA: ('Fachada', 'concrete_wall_008'), LADRILLO: ('Ladrillo', 'red_brick_03'), METAL: ('Metal', 'pintura', .5), ESCOMBRO: ('Escombro', 'concrete_debris'), NEON: ('Neon', None, .5), CHAPA: ('Chapa', 'chapa', .6),
    PINTURA: ('Pintura', 'pintura', .5), ROCA: ('Roca', 'roca', .8, 0., None, 1.5), TABLON: ('Tablon', 'weathered_brown_planks'), CORTEZA: ('Corteza', 'pine_bark'), PINO: ('Hoja', None, .75), PAJA: ('Paja', 'paja'),
    HIERBA: ('Hierba', 'hierba', .9, 0., None, .8), SURCO: ('Surco', 'surco', .9, 0., None, 1.)})
for t in ('hierba', 'surco', 'red_brick_03'): img(f'{t}_nor_gl.jpg', True).scale(512, 512)   # se repiten mucho: con la mitad basta
CORTE.update({ROCA: rgb(.95, .85, .7), TABLON: rgb(.34, .22, .14), PAJA: rgb(1.2, .92, .48)})
nave('granero', granero, [[], [((2.9, -2.6, 4.6), 1.15), ((-2.2, -2.8, 1.6), .8)], [((2.4, -2.0, 5.6), 2.0), ((-3.0, -2.4, 3.4), 1.35), ((.3, -2.9, 1.7), 1.0), ((-.5, 2.4, 5.4), 1.4)]], (rgb(1.7, .3, .2), OSCURA, CLARA), PIZARRA)
nave('henil', henil, [[], [((-2.3, -2.1, 3.9), 1.0), ((2.5, 0, 1.6), .7)], [((-1.8, -1.6, 4.1), 1.7), ((2.4, -1.2, 3.7), 1.2), ((.4, -1.2, 1.5), .9)]], (CLARA, OSCURA), rgb(.3, .36, .38))
nave('gallinero', gallinero, [[], [((-1.9, -1.7, 3.0), .95), ((1.7, -1.7, 1.4), .6)], [((-1.5, -1.2, 3.5), 1.6), ((1.9, -1.5, 2.4), 1.1), ((.3, 1.6, 3.2), 1.0)]], (rgb(.9, 1.5, 1.2), OSCURA, CLARA), TEJA)
hacer_silo('silo_alto', [[], [((-.3, -2.0, 6.0), .95), ((-1.9, -.6, 2.8), .85)], [((-.5, -1.2, 10.4), 1.75), ((1.5, -1.4, 6.6), 1.25), ((-1.3, -1.6, 3.2), 1.25)]])
hacer_silo('silo_bajo', [[], [((1.4, 1.1, 3.9), .85), ((.6, -1.6, 2.2), .7)], [((1.0, .4, 6.6), 1.5), ((.4, -1.6, 3.6), 1.1), ((-1.5, .7, 2.6), .95)]])
plataformas(); moviles(); suelo(); fondo()
exportar(SPECS)
