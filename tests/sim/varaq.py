"""Kontakt-varaq: python tests/sim/varaq.py natija.jpg balandlik ustunlar rasm1 rasm2 ..."""
import sys
from PIL import Image, ImageDraw
out, h, cols, files = sys.argv[1], int(sys.argv[2]), int(sys.argv[3]), sys.argv[4:]
ims = []
for f in files:
    im = Image.open(f).convert("RGB")
    im = im.resize((round(im.width * h / im.height), h))
    ImageDraw.Draw(im).text((6, 4), f.replace("\\", "/").split("/")[-1], fill=(255, 255, 0))
    ims.append(im)
rows = [ims[i:i + cols] for i in range(0, len(ims), cols)]
W = max(sum(i.width for i in r) for r in rows)
sheet = Image.new("RGB", (W, h * len(rows)))
for y, r in enumerate(rows):
    x = 0
    for i in r:
        sheet.paste(i, (x, y * h)); x += i.width
sheet.save(out, quality=88)
