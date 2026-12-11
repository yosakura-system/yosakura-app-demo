# -*- coding: utf-8 -*-
"""manual/ のPDFの1枚目を、同じ名前の .jpg にする（1枚マニュアルとレシピのカードに出す絵）。PDFを足した・差し替えたら実行する。
   python tools/make-thumbs.py   （PyMuPDF と Pillow が要る）"""
import os, io, fitz
from PIL import Image
D = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'manual')
for f in sorted(os.listdir(D)):
    if not f.endswith('.pdf'): continue
    p = fitz.open(os.path.join(D, f))[0]
    pm = p.get_pixmap(matrix=fitz.Matrix(560 / p.rect.width, 560 / p.rect.width))
    im = Image.frombytes('RGB', (pm.width, pm.height), pm.samples)
    im = im.crop((0, 0, im.width, min(im.height, round(im.width * 3 / 4))))     # カードは 4:3 の上側だけを見せる
    out = os.path.join(D, f[:-4] + '.jpg'); im.save(out, quality=72, optimize=True)
    print(f[:-4] + '.jpg', os.path.getsize(out) // 1024, 'KB')
