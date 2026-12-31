"""Shrinks the Arizona Swing art pack for the app. Run: python3 scripts/import-art.py <unzipped folder>"""
import sys, os
import numpy as np
from PIL import Image
src, pub = sys.argv[1], 'public/'
o = lambda f: Image.open(os.path.join(src, f))
os.makedirs(pub + 'art/badge', exist_ok=True)
o('Awards-Podium.png').convert('RGB').save(pub + 'art/ui/podium.webp', quality=86, method=6)
for f, n in (('Closest-to-the-Pin', 'pin'), ('Hardest-Hole', 'hard')): o(f'banners/{f}.png').convert('RGB').save(pub + f'art/game/{n}.webp', quality=90, method=6)
o('banners/Hardest-Hole.png').convert('RGB').crop((296, 16, 918, 260)).save(pub + 'art/game/hard-view.webp', quality=88, method=6)
for f, n in {'First-Blood': 'blood', 'Birdie-Machine': 'bird', 'Sandbagger': 'bag', 'Three-Putt-King': 'putt', 'Water-Magnet': 'water', 'Money-Maker': 'money', 'Biggest-Loser': 'loser', 'Cart-Path-Legend': 'cart', 'Comeback-Kid': 'comeback', 'Choke-Artist': 'choke', 'Trip-Champion': 'champ'}.items():
    o(f'badges/{f}.png').crop((8, 8, 248, 248)).save(pub + f'art/badge/{n}.webp', quality=90, method=6)
ic = o('App-Icon.png').convert('RGB')
for f, s in (('icon-512', 512), ('icon-192', 192), ('apple-touch-icon', 180)): ic.resize((s, s), Image.LANCZOS).save(pub + f + '.png', optimize=True)
Image.fromarray(np.pad(np.array(ic), ((90, 90), (90, 90), (0, 0)), 'edge')).resize((512, 512), Image.LANCZOS).save(pub + 'icon-mask-512.png', optimize=True)
