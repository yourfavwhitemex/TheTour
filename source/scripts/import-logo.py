"""Puts THE INVITATIONAL logo and backgrounds in the app. Run: python3 scripts/import-logo.py <unzipped logo folder>"""
import sys, glob, os
from PIL import Image
src, art = sys.argv[1], 'public/art/'
for a, b in (('Portrait', 'az-tall'), ('Landscape', 'az-wide')): Image.open(f'{src}/backgrounds/Golffellas-Arizona-{a}.png').convert('RGB').save(f'{art}ui/{b}.webp', quality=88, method=6)
full = Image.open(f'{src}/logo/Golffellas-The-Invitational.png'); box = full.getbbox(); w = 960; size = (w, round(w * (box[3] - box[1]) / (box[2] - box[0])))
logo = full.crop(box); logo.resize(size, Image.LANCZOS).save(art + 'ui/logo.webp', quality=90, method=6)
for f in glob.glob(art + 'logo/*.webp'): os.remove(f)
for i, f in enumerate(sorted(glob.glob(f'{src}/logo/aligned/*.png')), 1): Image.open(f).crop(box).resize(size, Image.LANCZOS).save(f'{art}logo/{i}.webp', quality=88, method=6)
print(size)
