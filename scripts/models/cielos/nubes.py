"""Nubes de un cielo de Poly Haven (CC0) en gris, sin el color ni el resplandor del sol: el juego les pone los suyos.
Se ejecuta dentro de Blender. Uso: nubes('sunflowers_puresky_4k.hdr', 'salida.png'); luego webp a calidad 72."""
import bpy
import numpy as np

ALTO = 704  # filas desde el horizonte, unos 62 grados


def suavizar(a, b):
    h, w = a.shape
    s = a.reshape(h // b, b, w // b, b).mean((1, 3))
    s = np.concatenate([s[:, -2:], s, s[:, :2]], 1)
    s = np.concatenate([s[:1], s, s[-1:]], 0)
    y, x = (np.arange(h) + .5) / b + .5, (np.arange(w) + .5) / b + 1.5
    y0, x0 = y.astype(int), x.astype(int)
    fy, fx = (y - y0)[:, None], (x - x0)[None]
    q = lambda i, j: s[np.ix_(i, j)]
    return (q(y0, x0) * (1 - fx) + q(y0, x0 + 1) * fx) * (1 - fy) + (q(y0 + 1, x0) * (1 - fx) + q(y0 + 1, x0 + 1) * fx) * fy


def nubes(hdr, salida):
    im = bpy.data.images.load(hdr)
    w, h = im.size
    a = np.empty(w * h * 4, np.float32)
    im.pixels.foreach_get(a)
    bpy.data.images.remove(im)
    luz = np.log(np.maximum(a.reshape(h, w, 4)[h // 2:h // 2 + ALTO, :, :3] @ np.array([.2126, .7152, .0722], np.float32), 1e-4))
    d = luz - suavizar(suavizar(luz, 64), 64)
    px = np.ones((ALTO, w, 4), np.float32)
    px[..., :3] = (.5 + .5 * np.tanh(d / (2.2 * d.std())))[..., None]
    o = bpy.data.images.new('nubes', w, ALTO)
    o.colorspace_settings.name = 'Non-Color'
    o.pixels.foreach_set(px.ravel())
    o.filepath_raw, o.file_format = salida, 'PNG'
    o.save()
    bpy.data.images.remove(o)
