"""Trata o PNG da cena: tira grao, acerta cor e some com as bordas. Uso: python tratar.py entrada.png saida.webp"""
import sys
from PIL import Image, ImageFilter, ImageEnhance, ImageDraw, ImageChops

im = Image.open(sys.argv[1]).convert("RGB"); w, h = im.size
limpa = im.filter(ImageFilter.MedianFilter(3)).filter(ImageFilter.GaussianBlur(0.9)).filter(ImageFilter.MedianFilter(3)).filter(ImageFilter.UnsharpMask(2, 60, 3))
# A tela do celular ja sai limpa do render: fica a original, nitida.
tela = Image.new("L", im.size, 0)
ImageDraw.Draw(tela).polygon([(w * x / 800, h * y / 720) for x, y in [(512, 208), (704, 204), (697, 640), (508, 625)]], fill=255)
im = Image.composite(im, limpa, tela.filter(ImageFilter.GaussianBlur(2)))
im = ImageEnhance.Contrast(ImageEnhance.Color(ImageEnhance.Brightness(im).enhance(1.12)).enhance(1.4)).enhance(1.08)
im = im.resize((w * 2, h * 2), Image.LANCZOS).filter(ImageFilter.UnsharpMask(1.6, 70, 2)); W, H = im.size
s = lambda t: (lambda k: k * k * (3 - 2 * k))(max(0.0, min(1.0, t)))
lado = Image.new("L", (W, 1)); lado.putdata([int(255 * s(x / (W * 0.05)) * s((W - 1 - x) / (W * 0.105))) for x in range(W)])
alto = Image.new("L", (1, H)); alto.putdata([int(255 * s(y / (H * 0.1)) * s((H - 1 - y) / (H * 0.17))) for y in range(H)])
im.putalpha(ImageChops.multiply(lado.resize((W, H)), alto.resize((W, H))))
im.save(sys.argv[2], quality=84, method=6)
