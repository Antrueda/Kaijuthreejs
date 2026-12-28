"""Construye Cumbre Alpina en Blender 5.3: 4 riscos y 1 refugio x (entero, danado, en ruinas, escombros), las plataformas,
el suelo y el fondo. Texturas de Poly Haven (CC0), 1k jpg: rock_face_03, snow_02, snow_field_aerial, weathered_brown_planks,
pine_bark, blue_metal_plate y concrete_wall_008."""
import bpy, bmesh, math, random
from mathutils import Vector, Matrix, noise
from comun import *

# Mismas medidas que src/game/arenas.ts (x, z del juego; Blender usa y = -z)
SPECS = {
 'risco_alto':    dict(x=0,     z=-15.5, w=5.6, d=5.6, h=11.0),
 'refugio':       dict(x=-17.0, z=-10.5, w=6.4, d=5.2, h=5.0),
 'risco_derecho': dict(x=16.8,  z=-12.0, w=4.6, d=4.6, h=8.0),
 'risco_bajo':    dict(x=-15.0, z=12.0,  w=4.2, d=4.2, h=5.2),
 'risco_frontal': dict(x=15.8,  z=11.0,  w=4.0, d=4.0, h=6.4),
}
T = Matrix.Translation; R = Matrix.Rotation
BLANCO, PIEDRA = rgb(1.15, 1.18, 1.24), rgb(.8, .84, .92)
MADERA, MADERA2 = rgb(1.5, 1.12, .8), rgb(.85, .6, .42)
HIERRO, ROJO, CALIDO = rgb(.3, .33, .38), rgb(.75, .07, .05), rgb(1, .8, .45)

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

# ---------- riscos ----------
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
    m.cara(rs[0][::-1], ROCA, PIEDRA); m.cara(rs[-1], NIEVE, BLANCO); nevar(m, 0, .84); return m, [Vector((v.co.x, v.co.y, 0)) for v in rs[-1]]

def cornisa_nieve(cima, H, seed, falta=0.):
    """Capa de nieve que desborda la cima, con carambanos."""
    m = Malla(); rng = random.Random(seed); n = len(cima); lo, hi, ce = [], [], []
    for p in cima:
        u = p.normalized(); w = p+u*.1; h = .2+.3*abs(noise.noise(p*1.4+Vector((seed, 0, 0))))
        lo.append(m.bm.verts.new(w+Vector((0, 0, H-h)))); hi.append(m.bm.verts.new(p+u*.07+Vector((0, 0, H+.01)))); ce.append(m.bm.verts.new(p*.86+Vector((0, 0, H+.05))))
        if rng.random() < .4: q = p+u*.05; m.tubo([q+Vector((0, 0, H-h+.04)), q+Vector((0, 0, H-h-rng.uniform(.2, .75)))], .055, NIEVE, rgb(1, 1.15, 1.35), 4, .01)
    for i in range(n):
        e = (i+1) % n
        if falta and math.cos(i/n*6.28319-seed) > 1-2*falta: continue
        m.cara((lo[i], lo[e], hi[e], hi[i]), NIEVE, BLANCO); m.cara((hi[i], hi[e], ce[e], ce[i]), NIEVE, BLANCO)
    if not falta: m.cara(ce, NIEVE, BLANCO)
    return objeto(m, 'n')

def piedras(m, rng, radio, Hr, n, tam=(.25, .95), a0=.2):
    for i in range(n):
        a = rng.uniform(0, 6.283); r = radio*rng.uniform(a0, 1.25)**.8; s = rng.uniform(*tam); z = Hr*max(0, 1-(r/(radio*1.12))**2.2)
        M = R(rng.uniform(0, 6.28), 4, 'Z') @ R(rng.uniform(-.5, .5), 4, 'X')
        m.casco((r*math.cos(a), r*math.sin(a), z+s*.16), (s*1.4, s*1.1, s*.85), ROCA, shade(PIEDRA, rng.uniform(.75, 1.1)), rng, M, 13)

def risco(nombre, seed):
    st = SPECS[nombre]; H, r0 = st['h'], st['w']/2
    c = Vector((-st['x'], st['z'], 0)).normalized(); d = Vector((-c.y, c.x, 0))      # hacia el centro de la arena y de lado
    en = lambda u, k, z: tuple(u*r0*k+Vector((0, 0, z)))
    B = [[], [(en(c, 1.02, H*.66), r0*.55), (en(d, 1.02, H*.35), r0*.42)],
         [(en(c, .85, H*.93), r0*.95), (en(d, .95, H*.52), r0*.72), (en(-d, 1., H*.3), r0*.6), (en(c, 1.05, H*.24), r0*.6)]]
    for nv in range(3):
        m, cima = columna(st, seed); o = objeto(m, f'{nombre}_{nv}'); rng = random.Random(seed*7+nv)
        if nv: cortar(o, [mordisco(p, r, seed+i+nv*4, (1, 1, .9), ROCA) for i, (p, r) in enumerate(B[nv])])
        unir(o, cornisa_nieve(cima, H, seed, [0, .18, .62][nv]))
        X = Malla(); piedras(X, rng, r0*1.02, 0, [7, 14, 24][nv], (.2, .5), .95); nevar(X, 0, .8); unir(o, objeto(X, 'x')); acabar(o, [])
    # escombros: monton de bloques con la base del risco asomando
    Rr = st['w']*.62; Hr = min(1.45, max(.9, H*.14)); rng = random.Random(seed+50); m = Malla()
    monticulo(m, Rr, Hr, seed, ROCA, shade(PIEDRA, .8)); piedras(m, rng, Rr, Hr, 44)
    for i in range(6):
        a = i/6*6.283+rng.random(); s = rng.uniform(.8, 1.25)*r0/2.4
        m.casco((Rr*.6*math.cos(a), Rr*.6*math.sin(a), Hr*.55), (s*1.6, s*1.2, s*1.2), ROCA, PIEDRA, rng, R(a, 4, 'Z') @ R(rng.uniform(-.5, .5), 4, 'Y'), 18)
    nevar(m, 0, .96); acabar(objeto(m, f'{nombre}_escombros'), [])

# ---------- refugio ----------
def chalet(nv, rng):
    """Base de piedra, paredes de troncos, balcon y tejado bajo a dos aguas con nieve. Mira al centro de la arena (-y)."""
    st = SPECS['refugio']; W, D = 5.9, 4.5; m = Malla(); V = []; ALERO, CUMB = 4.35, 5.25
    m.caja((-W/2-.12, -D/2-.12, 0), (W/2+.12, D/2+.12, .85), ROCA, PIEDRA, 5)
    m.caja((-W/2+.3, -D/2+.3, .85), (W/2-.3, D/2-.3, .95), TABLON, MADERA2, 3); m.caja((-W/2+.3, -D/2+.3, 2.55), (W/2-.3, D/2-.3, 2.68), TABLON, MADERA2, 3)
    m.caja((-W/2+.9, -D/2+.9, .95), (W/2-.9, D/2-.9, 4.2), TABLON, rgb(.08, .06, .05), 3)
    r = .175; filas = 10; HUE = [(-1.75, 1.25, 2.15, .95), (1.75, 1.25, 2.15, .95), (-1.75, 3., 3.85, .95), (0, 2.75, 3.95, 1.), (1.75, 3., 3.85, .95), (0, .85, 2.35, 1.05)]   # x, z0, z1, ancho
    HUL = [(-1., 1.25, 2.15, .95), (1., 1.25, 2.15, .95), (0, 3., 3.85, 1.1)]
    for lado in range(4):
        L = W if lado % 2 == 0 else D; E = D/2 if lado % 2 == 0 else W/2; M = R(lado*math.pi/2, 4, 'Z'); hue = HUE if lado == 0 else HUL if lado % 2 else HUE[:2]+HUE[2:5:2]
        for i in range(filas):
            z = .85+r+i*.35+(0 if lado % 2 == 0 else .0); xs = [-L/2-.28, L/2+.28]
            for x, a, b, w in hue:
                if a-.05 < z < b+.05: xs += [x-w/2, x+w/2]
            xs.sort(); col = shade(MADERA, rng.uniform(.8, 1.12))
            for a, b in zip(xs[::2], xs[1::2]): m.tubo([M @ Vector((a, -E, z)), M @ Vector(((a+b)/2, -E, z)), M @ Vector((b, -E, z))], r, CORTEZA if i % 5 == 4 else TABLON, col, 8)
        for x, a, b, w in hue:
            for p, q in (((x-w/2-.08, -E-.2, a-.08), (x-w/2+.04, -E+.12, b+.08)), ((x+w/2-.04, -E-.2, a-.08), (x+w/2+.08, -E+.12, b+.08)), ((x-w/2, -E-.2, b-.03), (x+w/2, -E+.12, b+.08)), ((x-w/2, -E-.2, a-.08), (x+w/2, -E+.12, a+.03))): m.caja(p, q, TABLON, MADERA2, 1, None, M)
            if lado == 0 and x == 0 and a < 1: m.caja((x-w/2+.05, -E-.02, a), (x+w/2-.05, -E+.08, b-.04), TABLON, rgb(.6, .13, .08), 2, None, M); continue
            V.append([M @ Vector(q) for q in ((x-w/2+.04, -E-.02, a+.03), (x+w/2-.04, -E-.02, a+.03), (x+w/2-.04, -E-.02, b-.03), (x-w/2+.04, -E-.02, b-.03))])
        if lado % 2:                                            # hastiales
            for k in range(3): h = L/2*(1-k/3.2); m.tubo([M @ Vector((-h, -E, ALERO+.05+k*.27)), M @ Vector((h, -E, ALERO+.05+k*.27))], .16, TABLON, MADERA, 7)
    # balcon
    m.caja((-W/2, -D/2-.42, 2.5), (W/2, -D/2-.1, 2.6), TABLON, MADERA2, 5); m.caja((-W/2, -D/2-.44, 3.02), (W/2, -D/2-.36, 3.1), TABLON, MADERA, 5)
    for i in range(23): x = -W/2+.06+i*(W-.12)/22; m.caja((x-.03, -D/2-.42, 2.6), (x+.03, -D/2-.38, 3.02), TABLON, MADERA)
    for i in range(4): m.caja((-.8, -D/2-.25-.2*(4-i), 0), (.8, -D/2-.1, .21*(i+1)), ROCA, PIEDRA, 2)
    # tejado: tablas, vigas y nieve encima
    for s in (-1, 1):
        A = math.atan2(CUMB-ALERO, D/2); L = math.hypot(CUMB-ALERO, D/2)+.55; M = T((0, 0, CUMB)) @ (R(-A, 4, 'X') if s > 0 else R(math.pi, 4, 'Z') @ R(-A, 4, 'X'))
        for i in range(8): x = -W/2-.4+i*(W+.8)/7; m.caja((x-.06, 0, -.16), (x+.06, L+.06, -.04), TABLON, MADERA2, 2, None, M)
        m.caja((-W/2-.45, 0, -.05), (W/2+.45, L, .04), TABLON, MADERA2, 5, None, M)
        g = 9; fila = []                                        # manto de nieve ondulado
        for i in range(g+1):
            x = -W/2-.5+i*(W+1)/g; e = .1*noise.noise(Vector((x, s*3, 1))); fila.append([m.bm.verts.new(M @ Vector(p)) for p in ((x, 0, .04), (x, L+.1+e, .04), (x, L+.12+e, .16+e*.4), (x, L*.5, .24+e*.6), (x, 0, .24))])
        for p, q in zip(fila, fila[1:]):
            for i in range(4): m.cara((p[i], p[i+1], q[i+1], q[i]), NIEVE, BLANCO)
            m.cara((p[4], p[0], q[0], q[4]), NIEVE, BLANCO)
        for p, inv in ((fila[0], 0), (fila[-1], 1)): m.cara(p if inv else p[::-1], NIEVE, BLANCO)
    m.caja((1.5, .5, 4.5), (2.2, 1.2, 5.9), ROCA, PIEDRA, 3); m.caja((1.42, .42, 5.9), (2.28, 1.28, 6.0), NIEVE, BLANCO)
    for x in (-.75, .75): m.caja((x-.07, -D/2-.32, 1.9), (x+.07, -D/2-.18, 2.12), NEON, CALIDO)
    return m, V

def vidrios(V, her, rng, rotas):
    m = Malla()
    for q in V:
        c = sum(q, Vector())/4; dist = min([(c-Vector(p)).length-r for p, r in her] or [9])
        if dist < .25 or rng.random() < rotas: continue
        i = rng.choice([2, 5, 8, 11, 14, 1, 9]); u, v = i % 4/4, i//4/4; m.cara([m.bm.verts.new(x) for x in q], VENTANA, rgb(1, 1, 1), [(u, v), (u+.25, v), (u+.25, v+.25), (u, v+.25)])
    return objeto(m, 'v')

def refugio():
    # hacia el centro de la arena: +x, -y
    B = [[], [((2.7, -2., 3.6), 1.05), ((-1.4, -2.4, 1.6), .7)], [((2.3, -1.6, 4.6), 2.1), ((-2.7, -1.9, 2.3), 1.3), ((.3, 1.6, 5.1), 1.3), ((.5, -2.5, 1.7), .9)]]
    for nv in range(3):
        m, V = chalet(nv, random.Random(3)); rng = random.Random(30+nv); o = objeto(m, f'refugio_{nv}')
        if nv: cortar(o, [mordisco(p, r, 6+i+nv*3, (1, 1, .9), TABLON) for i, (p, r) in enumerate(B[nv])])
        unir(o, vidrios(V, B[nv], rng, [0, .15, .5][nv]))
        X = Malla(); lena(X, rng, [0, 10, 26][nv], 2.9, 0); unir(o, objeto(X, 'x')); acabar(o, B[nv])
    m, V = chalet(0, random.Random(3)); o = objeto(m, 'refugio_escombros'); st = SPECS['refugio']; Rr = 6.4*.62; Hr = .9
    c = mordisco((0, 0, 0), 1, 8, mat=TABLON)
    for v in c.data.vertices: n = v.co.normalized(); v.co = Vector((n.x*9.5, n.y*8.5, .95+(20 if n.z > .2 else 0)+(v.co.length-1)*.8+.5*noise.noise(Vector((n.x*8, n.y*8, 3)))))
    cortar(o, [c], 2.4); m = Malla(); rng = random.Random(77); monticulo(m, Rr*.9, Hr*.95, 4, ROCA, shade(PIEDRA, .7)); lena(m, rng, 54, Rr, Hr); piedras(m, rng, Rr, Hr, 16, (.2, .5))
    for i in range(5): a = i*1.3; m.casco((Rr*.5*math.cos(a), Rr*.5*math.sin(a), Hr*.9), (1.7, 1.2, .35), NIEVE, BLANCO, rng, R(a, 4, 'Z') @ R(rng.uniform(-.3, .3), 4, 'X'), 14)
    nevar(m, 0, .97); unir(o, objeto(m, 'm')); acabar(o, [])

def lena(m, rng, n, radio, Hr):
    """Troncos y tablas partidos."""
    for i in range(n):
        a = rng.uniform(0, 6.283); r = radio*rng.uniform(.3 if Hr else .95, 1.2); L = rng.uniform(.6, 2.) if Hr else rng.uniform(.4, .9); z = Hr*max(0, 1-(r/(radio*1.12))**2.2)+.14
        M = T((r*math.cos(a), r*math.sin(a), z)) @ R(rng.uniform(0, 6.28), 4, 'Z') @ R(rng.uniform(-.45, .45) if Hr else rng.uniform(-.1, .1), 4, 'Y'); c = shade(MADERA, rng.uniform(.65, 1.1))
        if i % 3: m.tubo([M @ Vector((-L/2, 0, 0)), M @ Vector((L/2, 0, 0))], .15, TABLON, c, 7)
        else: m.caja((-L/2, -.13, -.03), (L/2, .13, .03), TABLON, c, 2, None, M)

# ---------- plataformas (mismas medidas que `platforms` en arenas.ts) ----------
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
    m.cara(ce, mt, c); nevar(m, n0, .7)
    if nieve:                                                   # labio de nieve
        for i in range(n):
            e = (i+1) % n; a, b = filas[-1][i].co, filas[-1][e].co; ua, ub = [(p-Vector((x, y, p.z))).normalized()*.09 for p in (a, b)]; h = [.16+.14*abs(noise.noise(p*1.9+off)) for p in (a, b)]
            m.cara([m.bm.verts.new(p) for p in (a+ua-Vector((0, 0, h[0])), b+ub-Vector((0, 0, h[1])), b+ub*.6+Vector((0, 0, .02)), a+ua*.6+Vector((0, 0, .02)))], NIEVE, BLANCO)

def pino(m, x, y, z, h, rng):
    m.tubo([(x, y, z-.2), (x, y, z+h*.95)], .05*h, CORTEZA, rgb(.8, .7, .62), 6, .02); g = 12; a0 = rng.random()*6
    for k in range(7):
        t = k/7; r = h*.27*(1-t*.86); zb = z+h*(.16+.115*k); zt = zb+h*.2; caida = r*.38; cab = m.bm.verts.new((x, y, zt)); P = []
        for i in range(g*2):
            a = a0+k*.7+i/g/2*6.28319; rr = r*(1 if i % 2 == 0 else .62)*rng.uniform(.9, 1.08); P.append(Vector((x+rr*math.cos(a), y+rr*math.sin(a), zb-(caida if i % 2 == 0 else 0)*.5)))
        vs = [m.bm.verts.new(p) for p in P]; ab = [m.bm.verts.new(p-Vector((0, 0, .03))) for p in P]; ca2 = m.bm.verts.new((x, y, zb+.05)); v = rgb(.02, .06, .04)
        for i in range(g*2):
            e = (i+1) % (g*2); m.cara((vs[i], vs[e], cab), PINO, shade(v, rng.uniform(.8, 1.3))); m.cara((ab[e], ab[i], ca2), PINO, shade(v, .4))
        for i in range(0, g*2, 2):                              # nieve en las ramas
            if rng.random() < .8:
                c = Vector((x, y, zt)); k1 = rng.uniform(.72, .9)
                for q in ((P[i-1], P[i]), (P[i], P[(i+1) % (g*2)])):    # dos caras pegadas a las de la rama
                    w = [c.lerp(q[0], .3), c.lerp(q[0], k1 if q[0] is P[i] else .6), c.lerp(q[1], k1 if q[1] is P[i] else .6), c.lerp(q[1], .3)]
                    m.cara([m.bm.verts.new(s+Vector((0, 0, .045))) for s in w], NIEVE, BLANCO)

def puente(m, x, y, w, d, top):
    for i in range(12): a = x-w/2+i*w/12; m.caja((a+.03, y-d/2, top-.14), (a+w/12-.03, y+d/2, top), TABLON, shade(MADERA, .75+.03*(i*7 % 9)))
    for s in (-1, 1):
        yy = y+s*(d/2-.05)
        for e in (-1, 1): m.tubo([(x+e*w/2, yy, top-1.2), (x+e*w/2, yy, top+1.15)], .1, CORTEZA, rgb(1, .85, .7), 6); m.caja((x+e*w/2-.13, yy-.13, top+1.15), (x+e*w/2+.13, yy+.13, top+1.25), NIEVE, BLANCO)
        for alto in (.95, -.2): m.tubo([(x-w/2+w*i/8, yy, top+alto-(.28 if alto > 0 else .1)*(1-(2*i/8-1)**2)) for i in range(9)], .035, TABLON, MADERA2, 4)

def plataformas():
    m = Malla(); rng = random.Random(4)
    bloque(m, 0, 4, 15, 12, 0, 1.0, 1, False); bloque(m, 0, 4, 11.4, 8.6, .9, 2.0, 2)
    bloque(m, -22.5, 17, 4.4, 4.4, 0, 3.2, 3)
    bloque(m, 38, 1, 8, 9, -17, 2.0, 5, True, 7); bloque(m, -38, -4, 8, 9, -17, 2.0, 7, True, 7); bloque(m, -39.5, -1.8, 4.6, 4, 1.9, 4.8, 8)
    puente(m, 31.8, 1, 5.6, 2.6, 1.0); puente(m, -31.8, -4, 5.6, 2.6, 1.0)
    # teleferico: la cabina sube en linea recta, asi que el cable tambien va inclinado
    for s in (-1, 1):
        x = s*23.6; zc = 10.9+1.2*x/17
        for a, b in ((-1, -1), (1, -1), (-1, 1), (1, 1)): m.tubo([(x+a*.75, 21.5+b*.75, 0), (x+a*.22, 21.5+b*.22, zc-.4)], .11, METAL, HIERRO, 6)
        for k in range(6):
            z0, z1 = [(zc-.4)*(k+i)/6 for i in (0, 1)]; q = [.75-.53*z/(zc-.4) for z in (z0, z1)]
            for b in (-1, 1): m.tubo([(x-q[0], 21.5+b*q[0], z0), (x+q[1], 21.5+b*q[1], z1)], .045, METAL, HIERRO, 4); m.tubo([(x+b*q[0], 21.5-q[0], z0), (x+b*q[1], 21.5+q[1], z1)], .045, METAL, HIERRO, 4)
        m.caja((x-.4, 20.6, zc-.45), (x+.4, 22.4, zc-.05), METAL, ROJO, 2); m.caja((x-.44, 20.56, zc-.05), (x+.44, 22.44, zc+.12), NIEVE, BLANCO)
        m.caja((x-1.2, 20.3, 0), (x+1.2, 22.7, .35), ROCA, PIEDRA, 2)
    m.tubo([(-23.6, 21.5, 10.9-1.2*23.6/17), (0, 21.5, 10.9), (23.6, 21.5, 10.9+1.2*23.6/17)], .05, METAL, NEGRO, 5)
    # pinos en el borde, fuera de las zonas de paso, y rocas sueltas
    for i in range(38):
        lado = i % 4; t = rng.uniform(-27.5, 27.5); x, y = (t, 28) if lado == 0 else (t, -28.2) if lado == 1 else (-28.2, t) if lado == 2 else (28.2, t)
        if abs(x) > 26 and min(abs(y-1), abs(y+4)) < 4: continue
        if y > 0 and lado == 0 and i % 3 == 0: y = 26.2
        pino(m, x+rng.uniform(-.7, .7), y+rng.uniform(-.7, .7), 0, rng.uniform(3.6, 6.6) if y > -20 else rng.uniform(2.6, 3.8), rng)
    for x, y, h in ((36, 4, 3.4), (40.6, -2.4, 2.8), (-35.6, -7.6, 3.2), (-41, -7.2, 3.8)): pino(m, x, y, 2, h, rng)
    n0 = len(m.bm.faces)
    for i in range(46):
        x, y = rng.uniform(-27, 27), rng.uniform(-27, 27); s = rng.uniform(.18, .5)
        if abs(x) < 13 and abs(y) < 13: s *= .5
        m.casco((x, y, s*.1), (s*1.6, s*1.3, s*.7), ROCA, shade(PIEDRA, rng.uniform(.7, 1)), rng, R(rng.uniform(0, 6), 4, 'Z'), 12)
    for i in range(44):                                         # rocas arrimadas a la meseta y al bloque nevado
        cx, cy, w, d = (0, 4, 15, 12) if i < 34 else (-22.5, 17, 4.4, 4.4); u = rng.uniform(-.5, .5); l = i % 4; s = rng.uniform(.3, .85); x, y = ((u*w, d/2) if l == 0 else (u*w, -d/2) if l == 1 else (w/2, u*d) if l == 2 else (-w/2, u*d))
        m.casco((cx+x*1.012, cy+y*1.012, s*.18), (s*1.7, s*1.3, s*1.0), ROCA, shade(PIEDRA, rng.uniform(.75, 1.05)), rng, R(rng.uniform(0, 6), 4, 'Z'), 14)
    nevar(m, n0, .8); acabar(objeto(m, 'plataformas'), [], False)
    m = Malla(); W, D = 2.5, 1.8                                 # cabina abierta
    for i in range(8): m.caja((-W+i*W/4+.02, -D, -.14), (-W+(i+1)*W/4-.02, D, 0), TABLON, shade(MADERA, .85+.04*(i % 3)))
    m.caja((-W-.06, -D-.06, -.5), (W+.06, D+.06, -.14), METAL, ROJO, 3)
    for a in (-1, 1):
        for b in (-1, 1): m.tubo([(a*W, b*D, 0), (a*W, b*D, .75)], .07, METAL, HIERRO, 6); m.tubo([(a*W, b*D, .1), (a*.35, 0, 3.9)], .045, METAL, HIERRO, 5)
        m.caja((a*W-.05, -D, .68), (a*W+.05, D, .78), METAL, ROJO, 2)
    m.caja((-.55, -.14, 3.85), (.55, .14, 4.15), METAL, ROJO)
    for a in (-.4, .4): m.tubo([(a, -.1, 4.55), (a, .1, 4.55)], .2, METAL, HIERRO, 10); m.caja((a-.05, -.05, 4.1), (a+.05, .05, 4.5), METAL, HIERRO)
    acabar(objeto(m, 'cabina'), [], False)

# ---------- suelo y fondo ----------
def suelo():
    m = Malla(); N = 40
    g = [[m.bm.verts.new((-30+60*i/N, -30+60*j/N, 0)) for j in range(N+1)] for i in range(N+1)]
    for i in range(N):
        for j in range(N):
            q = g[i][j].co; k = .92+.28*noise.noise(q*.11)+.12*noise.noise(q*.4); m.cara((g[i][j], g[i+1][j], g[i+1][j+1], g[i][j+1]), HORMIGON, rgb(1.3*k, 1.34*k, 1.42*k))
    rng = random.Random(12)                                     # ventisqueros y placas de hielo casi a ras
    for i in range(34):
        x, y = rng.uniform(-27, 27), rng.uniform(-27, 27); r = rng.uniform(1.1, 3.4); off = Vector((i*3.7, 0, 0)); n = 26; e = rng.uniform(.4, .8); a0 = rng.uniform(0, 3); hielo = i % 6 == 0
        def anillo(f, z):
            P = []
            for k in range(n): t = k/n*6.28319; u = Vector((math.cos(t), math.sin(t), 0)); rr = r*f*(1+.5*noise.noise(u+off)); v = R(a0, 3, 'Z') @ Vector((u.x*rr, u.y*rr*e, 0)); P.append(m.bm.verts.new((min(29.9, max(-29.9, x+v.x)), min(29.9, max(-29.9, y+v.y)), z)))
            return P
        if hielo: m.cara(anillo(.8, .014), CHARCO, rgb(.42, .6, .75)); continue
        A, B, C = anillo(1, .004), anillo(.72, .05), anillo(.35, .08)
        for p, q in ((A, B), (B, C)):
            for k in range(n): s = (k+1) % n; m.cara((p[k], p[s], q[s], q[k]), NIEVE, BLANCO)
        m.cara(C, NIEVE, BLANCO)
    acabar(objeto(m, 'suelo'), [], False)

def fondo():
    m = Malla(); E = 30.03; n = 30; k = 9; filas = []
    per = [(-E+2*E*i/n, -E) for i in range(n)]+[(E, -E+2*E*i/n) for i in range(n)]+[(E-2*E*i/n, E) for i in range(n)]+[(-E, E-2*E*i/n) for i in range(n)]
    for j in range(k+1):                                        # farallon bajo la arena; pegado al borde arriba para no tapar a quien cuelga
        z = -.02-17*(j/k)**1.15; f = []
        for x, y in per:
            q = Vector((x, y, z)); u = Vector((x if abs(x) > E-.1 else 0, y if abs(y) > E-.1 else 0, 0)).normalized(); t = j/k
            f.append(m.bm.verts.new(q+u*((.28*max(0, arista(q*.8)) if j else 0)+t**1.3*(6+3.5*noise.noise(q*.13)))))
        filas.append(f)
    for a, b in zip(filas, filas[1:]):
        for i in range(4*n): e = (i+1) % (4*n); m.cara((b[i], b[e], a[e], a[i]), ROCA, shade(PIEDRA, .7+.3*noise.noise(a[i].co*.4)))
    nevar(m, 0, .6); n1 = len(m.bm.faces)
    A, Q = 208, 54; g = []                                      # valle glaciar y cordillera en un solo terreno polar
    for j in range(Q+1):
        r = 26+264*(j/Q)**1.45; f = []
        for i in range(A):
            a = i/A*6.28319; p = Vector((r*math.cos(a), r*math.sin(a), 0)); s = p*.0125+Vector((7, 3, 0)); alto = 0; amp = 1
            for o in range(5): alto += amp*(1-abs(noise.noise(s))*2.1); s = s*2.03+Vector((3, 5, 1)); amp *= .46
            sube = min(1, max(0, (r-62)/75)); sube = sube*sube*(3-2*sube)
            f.append(m.bm.verts.new((p.x, p.y, -17.5+1.6*noise.noise(p*.05)+sube*(16+max(0, alto-.2)*46))))
        g.append(f)
    def nevado(j, i):                                           # 0 roca, 1 nieve: segun la pendiente
        a, b, c, d = g[max(0, j-1)][i].co, g[min(Q, j+1)][i].co, g[j][i-1].co, g[j][(i+1) % A].co; z = (b-a).cross(d-c).normalized().z; p = g[j][i].co
        return min(1, max(0, .5+(z-.66)*4+.55*noise.noise(p*.09)+.3*noise.noise(p*.3)))
    F = [[nevado(j, i) for i in range(A)] for j in range(Q+1)]
    for j in range(Q):
        for i in range(A):
            e = (i+1) % A; ids = ((j, i), (j+1, i), (j+1, e), (j, e)); vs = [g[y][x] for y, x in ids]; nv = [F[y][x] for y, x in ids]; nieve = sum(nv) > 1.7; lum = .92+.25*noise.noise(vs[0].co*.05); t = 21 if nieve else 17
            f = m.cara(vs, NIEVE if nieve else ROCA, BLANCO, [(v.co.x/t+.01, (v.co.y+v.co.z)/t+.01) for v in vs]); f.smooth = True
            for l, v in zip(f.loops, nv):                       # en el borde la nieve se apaga hacia el gris de la roca
                q = min(1, max(0, (v-.3)/.4)) if nieve else 0; l[m.col] = shade([a+(b-a)*q for a, b in zip((.34, .38, .46), BLANCO)] if nieve else (.72, .78, .9), lum)
    rng = random.Random(8)                                      # bosque en la ladera
    for i in range(70):
        a = rng.uniform(0, 6.283); r = rng.uniform(60, 92); j = min(Q-1, int(((r-26)/264)**(1/1.45)*Q)); v = g[j][int(a/6.28319*A) % A].co; pino(m, v.x, v.y, v.z-.3, rng.uniform(6, 11), rng)
    acabar(objeto(m, 'fondo'), [], False)

# ---------- todo ----------
preparar({FACHADA: ('Fachada', 'concrete_wall_008'), VENTANA: ('Ventana', 'ventanas', .16, .3, True), METAL: ('Metal', 'pintura', .5),
    NEON: ('Neon', None, .5), ROCA: ('Roca', 'roca', .8, 0., None, 1.5), NIEVE: ('Nieve', 'nieve', .7, 0., None, .8), TABLON: ('Tablon', 'weathered_brown_planks'),
    CORTEZA: ('Corteza', 'pine_bark'), PINO: ('Pino', None, .9), HORMIGON: ('Suelo', 'snow_field_aerial'), CHARCO: ('Charco', None, .12)})
TILE[HORMIGON] = 15.; CORTE.update({ROCA: rgb(.66, .58, .53), TABLON: rgb(.3, .2, .13)})
risco('risco_alto', 1); risco('risco_derecho', 2); risco('risco_bajo', 3); risco('risco_frontal', 4); refugio(); plataformas(); suelo(); fondo()
exportar(SPECS)
