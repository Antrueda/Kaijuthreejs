"""Grieta del suelo desde cracked_concrete de Poly Haven (CC0). Uso: grieta.py <carpeta 1k jpg> <crack.webp>"""
import sys
import numpy as np
from PIL import Image, ImageFilter

carpeta, salida = sys.argv[1:]
abrir = lambda m: Image.open(f'{carpeta}/cracked_concrete_{m}_1k.jpg').convert('L')
gris = lambda im: np.asarray(im, np.float32) / 255
alto = abrir('disp')
hondo = gris(alto.filter(ImageFilter.GaussianBlur(40))) - gris(alto)
sombra = 1 - gris(abrir('ao'))
corte = np.clip((hondo - .015) / .055, 0, 1) + np.clip((sombra - .15) / .35, 0, 1) * .6
# El centro queda donde se juntan más grietas.
corte = np.roll(corte, (512 - 560, 512 - 520), (0, 1))
y, x = np.mgrid[-1:1:1024j, -1:1:1024j]
r, a = np.hypot(x, y), np.arctan2(y, x)
borde = .80 + .10 * np.sin(3 * a + 1) + .07 * np.sin(7 * a) + .05 * np.sin(13 * a + 2)
cerca = np.clip((borde - r) / .35, 0, 1)
hundido = np.clip(1 - r / .55, 0, 1) ** 1.5 * .38
alfa = np.clip(np.clip(corte, 0, 1) * cerca * 1.3 + hundido, 0, 1)
rgba = np.zeros((1024, 1024, 4), np.uint8)
rgba[..., :3] = (16, 13, 12)
rgba[..., 3] = alfa * 255
Image.fromarray(rgba).resize((512, 512), Image.LANCZOS).save(salida, quality=85)
