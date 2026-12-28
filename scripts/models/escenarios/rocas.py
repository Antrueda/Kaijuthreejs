"""Rocas, riscos, tablas y madera rota que comparten la cumbre, la costa, el valle y el volcan. Cada escenario ajusta PIEDRA, CIMA, cubrir y remate."""
import bmesh, math, random
from mathutils import Vector, Matrix, noise
from comun import *
T = Matrix.Translation; R = Matrix.Rotation
BLANCO, PIEDRA = rgb(1.15, 1.18, 1.24), rgb(.8, .84, .92)
MADERA, MADERA2 = rgb(1.5, 1.12, .8), rgb(.85, .6, .42)
CIMA = (NIEVE, BLANCO)                                       # material y color de lo alto de un risco

def nevar(m, n0=0, umbral=.62):
    """La roca que mira hacia arriba pasa a nieve."""
    m.bm.normal_update(); m.bm.faces.ensure_lookup_table()
    for f in m.bm.faces[n0:]:
        if f.material_index == ROCA and f.normal.z > umbral:
            f.material_index = NIEVE
            for l in f.loops: l[m.col] = BLANCO

def arista(p):
    """Ruido con crestas: grietas verticales y estratos."""
    a = 1-abs(noise.noise(Vector((p.x*.9, p.y*.9, p.z*.22))))*2.2; b = noise.noise(p*1.7); c = noise.noise(Vector((p.x*.25, p.y*.25, p.z*1.9)))
    return a*.55+b*.3+c*.45

def cubrir(m, n0=0, umbral=.62): nevar(m, n0, umbral)          # que crece o cae sobre la roca
def remate(cima, H, seed, nivel): return None                # pieza opcional sobre la cima

def columna(st, seed):
    """Aguja de roca cerrada: estratos rotos de planta poligonal con repisas nevadas. La cima queda a la altura del juego."""
    m = Malla(); rng = random.Random(seed*13); H = st['h']; r0 = st['w']/2; n = 48; off = Vector((seed*5.1, seed*2.3, 0)); rs = []
    lados = [((k+rng.uniform(-.25, .25))/8*6.28319, rng.uniform(.84, 1.0)) for k in range(8)]; z = 0
    while z < H:                                                # cada estrato repite la planta, algo girada y desplazada
        alto = rng.uniform(.8, 2.1); z1 = H if H-z-alto < .7 else z+alto; g = rng.uniform(-.13, .13); L = [(a+g, d*rng.uniform(.93, 1.07)) for a, d in lados]; k = max(1, round((z1-z)/.55))
        for j in range(k+1):
            y = z+(z1-z)*j/k; fila = []
            for i in range(n):
                a = i/n*6.28319; u = Vector((math.cos(a), math.sin(a), 0)); d = min(d/max(.35, math.cos(a-b)) for b, d in L); q = u*r0+Vector((0, 0, y))+off
                r = r0*(d*(1.0-.17*y/H)+.1*arista(q*.8)-.03-(.05 if j == k and z1 < H else 0))+.3*max(0, 1-y/.8)
                fila.append(m.bm.verts.new((u.x*r, u.y*r, y+(.09*noise.noise(q*1.6) if 0 < y < H-.01 else 0))))
            rs.append(fila)
        z = z1
    for a, b in zip(rs, rs[1:]):
        for i in range(n): e = (i+1) % n; m.cara((a[i], a[e], b[e], b[i]), ROCA, shade(PIEDRA, .85+.35*noise.noise(a[i].co*.7+off)))
    m.cara(rs[0][::-1], ROCA, PIEDRA); m.cara(rs[-1], *CIMA); cubrir(m, 0, .84); return m, [Vector((v.co.x, v.co.y, 0)) for v in rs[-1]]

def piedras(m, rng, radio, Hr, n, tam=(.25, .95), a0=.2):
    for i in range(n):
        a = rng.uniform(0, 6.283); r = radio*rng.uniform(a0, 1.25)**.8; s = rng.uniform(*tam); z = Hr*max(0, 1-(r/(radio*1.12))**2.2)
        M = R(rng.uniform(0, 6.28), 4, 'Z') @ R(rng.uniform(-.5, .5), 4, 'X')
        m.casco((r*math.cos(a), r*math.sin(a), z+s*.16), (s*1.4, s*1.1, s*.85), ROCA, shade(PIEDRA, rng.uniform(.75, 1.1)), rng, M, 13)

def risco(nombre, st, seed):
    H, r0 = st['h'], st['w']/2
    c = Vector((-st['x'], st['z'], 0)).normalized(); d = Vector((-c.y, c.x, 0))      # hacia el centro de la arena y de lado
    en = lambda u, k, z: tuple(u*r0*k+Vector((0, 0, z)))
    B = [[], [(en(c, 1.02, H*.66), r0*.55), (en(d, 1.02, H*.35), r0*.42)],
         [(en(c, .85, H*.93), r0*.95), (en(d, .95, H*.52), r0*.72), (en(-d, 1., H*.3), r0*.6), (en(c, 1.05, H*.24), r0*.6)]]
    for nv in range(3):
        m, cima = columna(st, seed); o = objeto(m, f'{nombre}_{nv}'); rng = random.Random(seed*7+nv)
        if nv: cortar(o, [mordisco(p, r, seed+i+nv*4, (1, 1, .9), ROCA) for i, (p, r) in enumerate(B[nv])])
        extra = remate(cima, H, seed, nv)
        if extra: unir(o, extra)
        X = Malla(); piedras(X, rng, r0*1.02, 0, [7, 14, 24][nv], (.2, .5), .95); cubrir(X, 0, .8); unir(o, objeto(X, 'x')); acabar(o, [])
    # escombros: monton de bloques con la base del risco asomando
    Rr = st['w']*.62; Hr = min(1.45, max(.9, H*.14)); rng = random.Random(seed+50); m = Malla()
    monticulo(m, Rr, Hr, seed, ROCA, shade(PIEDRA, .8)); piedras(m, rng, Rr, Hr, 44)
    for i in range(6):
        a = i/6*6.283+rng.random(); s = rng.uniform(.8, 1.25)*r0/2.4
        m.casco((Rr*.6*math.cos(a), Rr*.6*math.sin(a), Hr*.55), (s*1.6, s*1.2, s*1.2), ROCA, PIEDRA, rng, R(a, 4, 'Z') @ R(rng.uniform(-.5, .5), 4, 'Y'), 18)
    cubrir(m, 0, .96); acabar(objeto(m, f'{nombre}_escombros'), [])

def lena(m, rng, n, radio, Hr):
    """Troncos y tablas partidos."""
    for i in range(n):
        a = rng.uniform(0, 6.283); r = radio*rng.uniform(.3 if Hr else .95, 1.2); L = rng.uniform(.6, 2.) if Hr else rng.uniform(.4, .9); z = Hr*max(0, 1-(r/(radio*1.12))**2.2)+.14
        M = T((r*math.cos(a), r*math.sin(a), z)) @ R(rng.uniform(0, 6.28), 4, 'Z') @ R(rng.uniform(-.45, .45) if Hr else rng.uniform(-.1, .1), 4, 'Y'); c = shade(MADERA, rng.uniform(.65, 1.1))
        if i % 3: m.tubo([M @ Vector((-L/2, 0, 0)), M @ Vector((L/2, 0, 0))], .15, TABLON, c, 7)
        else: m.caja((-L/2, -.13, -.03), (L/2, .13, .03), TABLON, c, 2, None, M)

def bloque(m, x, y, w, d, z0, z1, seed, nieve=True, abre=0.):
    """Bloque de roca: arriba respeta la huella exacta; los lados son irregulares y se abren `abre` hacia abajo."""
    nx, ny, nz = [max(2, round(v/.75)) for v in (w, d, z1-z0)]; off = Vector((seed*3.3, seed*1.9, 0)); n0 = len(m.bm.faces); per = []
    for i in range(nx): per.append((-w/2+w*i/nx, -d/2))
    for i in range(ny): per.append((w/2, -d/2+d*i/ny))
    for i in range(nx): per.append((w/2-w*i/nx, d/2))
    for i in range(ny): per.append((-w/2, d/2-d*i/ny))
    filas = []
    for j in range(nz+1):
        z = z0+(z1-z0)*j/nz; t = 1-j/nz; f = []
        for px, py in per:
            u = Vector((px/w*2, py/d*2, 0)); u = u.normalized() if u.length else u; q = Vector((x+px, y+py, z)); k = (.16*arista(q+off)+.02 if t else 0)+abre*t**1.3*(1+.5*noise.noise(q*.35+off))
            f.append(m.bm.verts.new(q+u*k))
        filas.append(f)
    n = len(per)
    for a, b in zip(filas, filas[1:]):
        for i in range(n): e = (i+1) % n; m.cara((a[i], a[e], b[e], b[i]), ROCA, shade(PIEDRA, .85+.3*noise.noise(a[i].co*.8)))
    ce = [m.bm.verts.new(Vector((x+(v.co.x-x)*.9, y+(v.co.y-y)*.9, z1+(.05 if nieve else 0)))) for v in filas[-1]]; mt, c = (NIEVE, BLANCO) if nieve else (ROCA, PIEDRA)
    for i in range(n): e = (i+1) % n; m.cara((filas[-1][i], filas[-1][e], ce[e], ce[i]), mt, c)
    m.cara(ce, mt, c); cubrir(m, n0, .7)
    if nieve:                                                   # labio de nieve
        for i in range(n):
            e = (i+1) % n; a, b = filas[-1][i].co, filas[-1][e].co; ua, ub = [(p-Vector((x, y, p.z))).normalized()*.09 for p in (a, b)]; h = [.16+.14*abs(noise.noise(p*1.9+off)) for p in (a, b)]
            m.cara([m.bm.verts.new(p) for p in (a+ua-Vector((0, 0, h[0])), b+ub-Vector((0, 0, h[1])), b+ub*.6+Vector((0, 0, .02)), a+ua*.6+Vector((0, 0, .02)))], NIEVE, BLANCO)

# ---------- piezas de caseta, faro y silo ----------
def torno(m, perfil, mat, color, n=32, M=None):
    """Solido de revolucion cerrado; perfil = [(radio, z)], color(i) por tramo."""
    A = []
    for r, z in perfil: A.append([m.bm.verts.new((M or Matrix()) @ Vector((r*math.cos(i/n*6.28319), r*math.sin(i/n*6.28319), z))) for i in range(n)])
    for j, (a, b) in enumerate(zip(A, A[1:])):
        for i in range(n): e = (i+1) % n; m.cara((a[i], a[e], b[e], b[i]), mat, color(j))
    m.cara(A[0][::-1], mat, color(0)); m.cara(A[-1], mat, color(len(A)-2))

def cascotes(m, rng, Rr, Hr, n, colores, mat=FACHADA):
    for i in range(n):
        a = rng.uniform(0, 6.283); r = Rr*rng.uniform(.1, 1.2)**.8; s = rng.uniform(.25, .95); z = Hr*max(0, 1-(r/(Rr*1.12))**2.2)
        m.casco((r*math.cos(a), r*math.sin(a), z+s*.12), (s*1.4, s*1.1, s*.6), mat, rng.choice(colores), rng, R(rng.uniform(0, 6.28), 4, 'Z') @ R(rng.uniform(-.6, .6), 4, 'X'), 12)

def pared(m, L, E, z0, z1, hue, M, color, rng, mat=TABLON, marco=BLANCO):
    """Tablas horizontales con huecos (x, z0, z1, ancho) y marco."""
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
            m.caja((p[0], -E-.1, p[1]), (q[0], -E+.1, q[1]), PINTURA, marco, 1, None, M)

def tablones(m, rng, n, radio, Hr, colores):
    for i in range(n):
        a = rng.uniform(0, 6.283); r = radio*rng.uniform(.15 if Hr else .95, 1.2); L = rng.uniform(.6, 2.) if Hr else rng.uniform(.4, .9); z = Hr*max(0, 1-(r/(radio*1.12))**2.2)+.1
        M = T((r*math.cos(a), r*math.sin(a), z)) @ R(rng.uniform(0, 6.28), 4, 'Z') @ R(rng.uniform(-.5, .5) if Hr else rng.uniform(-.1, .1), 4, 'Y'); m.caja((-L/2, -.12, -.035), (L/2, .12, .035), TABLON, shade(rng.choice(colores), rng.uniform(.65, 1.1)), 2, None, M)

def mata(m, x, y, z, rng, n=9, h=.7, c=(.16, .34, .07)):
    """Hierba: hojas de dos caras."""
    for i in range(n):
        a = rng.uniform(0, 6.283); L = h*rng.uniform(.6, 1.2); u = Vector((math.cos(a), math.sin(a), 0)); s = u.cross(Vector((0, 0, 1)))*.045; b = Vector((x, y, z))+u*rng.uniform(0, .14)
        p, q = b+u*L*.25+Vector((0, 0, L*.6)), b+u*L*.6+Vector((0, 0, L*.85)); k = shade(c, rng.uniform(.7, 1.4))
        for d in (s, -s): m.cara([m.bm.verts.new(v) for v in (b+d, b-d, p-d*.8, p+d*.8)], PINO, k); m.cara([m.bm.verts.new(v) for v in (p+d*.8, p-d*.8, q)], PINO, k)

BOLAS = {}
def matorral(m, p, t, c, rng, fino=2, mat=HIERBA):
    """Bola irregular y suave mas oscura por debajo."""
    if fino not in BOLAS:
        q = bmesh.new(); bmesh.ops.create_icosphere(q, subdivisions=fino, radius=1); BOLAS[fino] = [v.co.copy() for v in q.verts], [[v.index for v in f.verts] for f in q.faces]; q.free()
    co, caras = BOLAS[fino]; off = Vector((rng.random()*50, rng.random()*50, 0)); vs = [m.bm.verts.new(Vector(p)+Vector([n[i]*t[i]/2 for i in range(3)])*(1+.55*noise.noise(n*1.6+off))) for n in co]
    for q in caras:
        f = m.cara([vs[i] for i in q], mat, c); f.smooth = True
        for l, i in zip(f.loops, q): l[m.col] = shade(c, .72+.34*co[i].z)
    return vs
