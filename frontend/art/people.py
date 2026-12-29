"""Cuts the four AI-made people out of their pictures and gives them a white sticker edge.

pip install rembg onnxruntime pillow; python people.py <folder with gym.jpg, women.jpg, senior.jpg and youth.jpg>
"""
import os
import sys

from PIL import Image, ImageEnhance, ImageFilter
from rembg import new_session, remove

W, H, EDGE = 920, 1000, 11
# name: head height as a share of the person, middle of the head as a share of the width, head height wanted
PEOPLE = {
    "gym": (0.29, 0.54, 322),
    "women": (0.30, 0.525, 350),
    "senior": (0.303, 0.48, 350),
    "youth": (0.304, 0.503, 345),
}
session = None
for name, (share, middle, head) in PEOPLE.items():
    saved = f"{sys.argv[1]}/{name}_c.png"
    if not os.path.exists(saved):
        session = session or new_session("birefnet-general-lite")
        remove(Image.open(f"{sys.argv[1]}/{name}.jpg"), session=session).save(saved)
    cut = Image.open(saved)
    cut = cut.crop(cut.getchannel("A").point(lambda a: 255 * (a > 128)).getbbox())
    scale = head / (share * cut.height)
    cut = cut.resize((round(cut.width * scale), round(cut.height * scale)), Image.LANCZOS)
    alpha = cut.getchannel("A")
    cut = ImageEnhance.Color(cut.convert("RGB")).enhance(1.08)
    left = min(max(W // 2 - round(cut.width * middle), EDGE + 4), W - EDGE - 4 - cut.width)
    top = max(EDGE + 4, H - cut.height)
    person = Image.new("RGBA", (W, H))
    person.paste(cut, (left, top))
    mask = Image.new("L", (W, H))
    mask.paste(alpha, (left, top))
    person.putalpha(mask)
    edge = mask.point(lambda a: 255 * (a > 110)).filter(ImageFilter.GaussianBlur(EDGE)).point(lambda a: min(255, max(0, (a - 16) * 12)))
    sticker = Image.new("RGBA", (W, H), "white")
    sticker.putalpha(edge)
    sticker.alpha_composite(person)
    sticker.save(f"../public/people/{name}.webp", quality=86, method=6)
