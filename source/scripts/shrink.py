"""Makes the art light enough for a phone on a golf course. Run after import-logo.py or import-characters.mjs: python3 scripts/shrink.py [unzipped logo folder]"""
import glob, os, sys
from PIL import Image
for f in glob.glob('public/characters/*/*.png'):  # same pixels, smaller file
    a = Image.open(f).convert('RGBA'); w = f[:-4] + '.webp'; a.save(w, lossless=True, exact=True, method=6); assert Image.open(w).convert('RGBA').tobytes() == a.tobytes(), f; os.remove(f)
if len(sys.argv) > 1:
    s = sys.argv[1]
    for a, b in (('Portrait', 'az-tall'), ('Landscape', 'az-wide')): Image.open(f'{s}/backgrounds/Golffellas-Arizona-{a}.png').convert('RGB').save(f'public/art/ui/{b}.webp', quality=72, method=6)
    l = Image.open('public/art/ui/logo.webp'); l.resize((800, 459), Image.LANCZOS).save('public/art/ui/logo.webp', quality=82, method=6)
