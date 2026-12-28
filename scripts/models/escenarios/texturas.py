"""Pinta el atlas de 16 ventanas (color + emision). Uso: python3 ventanas.py <carpeta de texturas>"""
import os, sys, random
from PIL import Image, ImageOps, ImageDraw, ImageFilter
out = sys.argv[1]; C = 256; random.seed(7)
col = Image.new('RGB', (C*4, C*4)); emi = Image.new('RGB', (C*4, C*4))
LIT = {2: (255, 196, 120), 5: (190, 215, 255), 8: (255, 214, 150), 11: (255, 170, 95), 14: (205, 225, 255)}
for i in range(16):
    c = Image.new('RGB', (C, C)); d = ImageDraw.Draw(c); e = Image.new('RGB', (C, C)); de = ImageDraw.Draw(e)
    base = random.uniform(.8, 1.2)
    for y in range(C):
        t = 1 - y / C
        d.line([(0, y), (C, y)], fill=tuple(int(v*base) for v in (34+44*t, 44+54*t, 54+60*t)))
    if i in LIT:
        r, g, b = LIT[i]
        for y in range(C):
            k = .55 + .45 * (1 - y / C)
            d.line([(0, y), (C, y)], fill=(int(r*k*.8), int(g*k*.8), int(b*k*.8)))
            de.line([(0, y), (C, y)], fill=(int(r*k), int(g*k), int(b*k)))
        for _ in range(3):                                   # muebles y siluetas a contraluz
            x = random.randint(20, 200); w = random.randint(18, 55); h = random.randint(40, 110)
            for q in (d, de): q.rectangle([x, C-h, x+w, C], fill=(38, 30, 26))
        for q in (d, de): q.rectangle([50, 26, 206, 34], fill=(255, 250, 235))
    elif i % 4 == 0:                                         # persiana
        h = random.randint(70, 190)
        for y in range(0, h, 12): d.rectangle([0, y, C, y+8], fill=(150, 146, 134)); d.rectangle([0, y+8, C, y+12], fill=(84, 82, 78))
    elif i % 4 == 1:                                         # cortinas
        w = random.randint(40, 90)
        for x in range(0, w, 14):
            s = random.randint(95, 135)
            d.rectangle([x, 0, x+12, C], fill=(s, s-10, s-22)); d.rectangle([C-x-12, 0, C-x, C], fill=(s, s-10, s-22))
    refl = Image.new('L', (C, C)); dr = ImageDraw.Draw(refl); x = random.randint(20, 150)
    dr.polygon([(x, 0), (x+60, 0), (x-40, C), (x-100, C)], fill=46); dr.polygon([(x+78, 0), (x+92, 0), (x-8, C), (x-22, C)], fill=34)
    c.paste((205, 225, 240), (0, 0), refl.filter(ImageFilter.GaussianBlur(3)))
    for q, f in ((ImageDraw.Draw(c), (30, 33, 37)), (de, (0, 0, 0))):
        q.rectangle([0, 0, C-1, C-1], outline=f, width=11); q.rectangle([C//2-4, 0, C//2+4, C], fill=f); q.rectangle([0, 70, C, 76], fill=f)
    p = (i % 4 * C, i // 4 * C); col.paste(c, p); emi.paste(e, p)
col.save(f'{out}/ventanas_color.png'); emi.save(f'{out}/ventanas_emision.png')
# Fachada repetible de 16 x 16 ventanas con muro entre ellas, para la ciudad de fondo
n, c = 16, 32; col = Image.new('RGB', (n*c, n*c), (92, 94, 100)); emi = Image.new('RGB', (n*c, n*c)); d = ImageDraw.Draw(col); e = ImageDraw.Draw(emi)
for i in range(n):
    d.rectangle([0, i*c, n*c, i*c+3], fill=(70, 72, 78))
    for j in range(n):
        q = [j*c+8, i*c+9, j*c+24, i*c+27]; on = random.random() < .13; s = random.randint(24, 46)
        d.rectangle(q, fill=(s, s+7, s+16))
        if on: k = random.uniform(.5, 1); f = random.choice([(255, 200, 130), (255, 220, 170), (200, 218, 255)]); f = tuple(int(v*k) for v in f); d.rectangle(q, fill=f); e.rectangle(q, fill=f)
col.save(f'{out}/fondo_color.png'); emi.save(f'{out}/fondo_emision.png')
# Chapas en gris claro, para darles color por vertice (puerto)
for src, dst in (('box_profile_metal_sheet', 'chapa'), ('blue_metal_plate', 'pintura')):
    if not os.path.exists(f'{out}/{src}_Diffuse.jpg'): continue
    g = ImageOps.autocontrast(Image.open(f'{out}/{src}_Diffuse.jpg').convert('L'), cutoff=1)
    g.point(lambda v: int(120 + v*.42)).convert('RGB').save(f'{out}/{dst}_Diffuse.jpg', quality=92)
    for m in ('nor_gl', 'arm'): Image.open(f'{out}/{src}_{m}.jpg').convert('RGB').save(f'{out}/{dst}_{m}.jpg', quality=92)
# Roca gris y nieve limpia (cumbre)
for src, dst, a, b in (('rock_face_03', 'roca', 34, .62), ('snow_02', 'nieve', 120, .53)):
    if not os.path.exists(f'{out}/{src}_Diffuse.jpg'): continue
    g = ImageOps.autocontrast(Image.open(f'{out}/{src}_Diffuse.jpg').convert('L'), cutoff=1)
    Image.merge('RGB', [g.point(lambda v, k=k: min(255, int((a + v*b)*k))) for k in (.95, .99, 1.06)]).save(f'{out}/{dst}_Diffuse.jpg', quality=92)
    for m in ('nor_gl', 'arm'): Image.open(f'{out}/{src}_{m}.jpg').convert('RGB').save(f'{out}/{dst}_{m}.jpg', quality=92)
# Arena, paja, hierba, surcos y basalto, calculados: ruido repetible con ondas o con fibras
if not os.path.exists(f'{out}/basalto_Diffuse.jpg'):
    import numpy as np
    n = 1024; rng = np.random.default_rng(3); f = np.fft.fftfreq(n)*n; fx, fy = np.meshgrid(f, f)
    def ruido(kx, ky, p):                                    # espectro de potencia estirado: siempre repite sin costura
        w = 1/(1+(fx/kx)**2+(fy/ky)**2)**p; h = np.fft.ifft2(np.fft.fft2(rng.standard_normal((n, n)))*w).real; return (h-h.mean())/h.std()
    def guardar(nombre, alto, tono, fuerza, a, b, rugoso):
        dx = np.roll(alto, 1, 1)-np.roll(alto, -1, 1); dy = np.roll(alto, -1, 0)-np.roll(alto, 1, 0); N = np.dstack([dx*fuerza, dy*fuerza, np.ones_like(dx)]); N /= np.linalg.norm(N, axis=2, keepdims=True)
        t = np.clip(tono, 0, 1)[..., None]; g = lambda v, s, q=92: Image.fromarray(np.clip(v, 0, 255).astype('uint8')).save(f'{out}/{nombre}_{s}.jpg', quality=q)
        g(np.array(a)*(1-t)+np.array(b)*t, 'Diffuse'); g(N*127.5+127.5, 'nor_gl'); g(np.dstack([np.full((n, n), 255), np.full((n, n), rugoso), np.zeros((n, n))]), 'arm')
    y = np.arange(n)/n; onda = np.sin(2*np.pi*(y[:, None]*22+ruido(5, 5, 2)*.55)); grano = rng.standard_normal((n, n)); manchas = ruido(6, 6, 1.6)
    guardar('arena', onda*.8+ruido(40, 40, 1)*.5+grano*.16, .56+onda*.07+manchas*.09+grano*.06, 1.1, (166, 134, 92), (240, 217, 176), 235)
    fibra = ruido(220, 5, 1.3); guardar('paja', fibra, .5+fibra*.23+ruido(9, 9, 2)*.1, 1.4, (92, 64, 30), (226, 188, 116), 240)
    def briznas(ang):                                        # fibras cortas en una direccion cualquiera
        a, b = fx*np.cos(ang)+fy*np.sin(ang), fy*np.cos(ang)-fx*np.sin(ang); w = 1/(1+(a/110)**2+(b/16)**2)**1.4; h = np.fft.ifft2(np.fft.fft2(rng.standard_normal((n, n)))*w).real; return (h-h.mean())/h.std()
    h = np.max([briznas(a) for a in (.2, .9, 1.6, 2.4)], axis=0); h = (h-h.mean())/h.std()   # hierba y surcos salen casi grises: el color lo da el vertice
    guardar('hierba', h, .5+h*.2+ruido(6, 6, 1.6)*.08, 1.0, (92, 96, 70), (236, 240, 205), 235)
    s = np.sin(2*np.pi*5*(y[:, None]+ruido(4, 4, 2)*.003)); t = ruido(45, 45, 1); guardar('surco', s*3+t*.7, .5+s*.2+t*.13, .9, (84, 76, 70), (236, 228, 218), 240)
    d1 = np.full((n, n), 9.); d2 = d1.copy(); nivel = d1*0; X, Y = np.meshgrid(y, y)   # basalto: losas de Voronoi con grietas
    X, Y = X+ruido(9, 9, 2)*.004, Y+ruido(9, 9, 2)*.004
    for i in range(9):
        for j in range(9):
            px, py, h = (i+rng.uniform(.08, .92))/9, (j+rng.uniform(.08, .92))/9, rng.standard_normal()
            d = np.hypot((X-px+.5) % 1-.5, (Y-py+.5) % 1-.5); cerca = d < d1; d2 = np.where(cerca, d1, np.minimum(d2, d)); nivel = np.where(cerca, h, nivel); d1 = np.where(cerca, d, d1)
    borde = np.clip((d2-d1)*55, 0, 1)**.6; t = ruido(30, 30, 1); guardar('basalto', borde*9+t*.8, .08+borde*(.42+nivel*.09+ruido(5, 5, 1.6)*.08+t*.1), .9, (34, 32, 34), (196, 186, 182), 215)
