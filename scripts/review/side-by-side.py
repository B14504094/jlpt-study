"""Before and after screenshots side by side: python scripts/review/side-by-side.py screenshots/before screenshots/after screenshots/compare"""
import os, sys
from PIL import Image

before, after, out = sys.argv[1:4]
os.makedirs(out, exist_ok=True)
for name in sorted(os.listdir(after)):
    if not name.endswith('.png') or not os.path.exists(os.path.join(before, name)):
        continue
    a = Image.open(os.path.join(before, name)).convert('RGB')
    b = Image.open(os.path.join(after, name)).convert('RGB')
    gap = 24
    img = Image.new('RGB', (a.width + b.width + gap, max(a.height, b.height)), (148, 163, 184))
    img.paste(a, (0, 0))
    img.paste(b, (a.width + gap, 0))
    img.save(os.path.join(out, name), optimize=True)
print('done')
