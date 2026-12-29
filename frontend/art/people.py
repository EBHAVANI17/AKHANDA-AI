"""Cuts the four people out of their photos and gives them a white sticker edge.

pip install rembg onnxruntime pillow; python people.py <folder with the photos as {id}.jpg>
"""
import os
import sys

from PIL import Image, ImageEnhance, ImageFilter
from rembg import new_session, remove

W, H, EDGE = 920, 1000, 11
# name: Pexels photo, head height as a share of the person, head height wanted, brightness
PEOPLE = {
    "gym": ("30672394", 0.269, 325, 1.22),
    "women": ("26423890", 0.46, 385, 1.05),
    "senior": ("5497655", 0.467, 385, 1.06),
    "youth": ("7129708", 0.385, 350, 1.06),
}
session = None
for name, (photo, share, head, light) in PEOPLE.items():
    saved = f"{sys.argv[1]}/{photo}_c.png"
    if not os.path.exists(saved):
        session = session or new_session("birefnet-general-lite")
        remove(Image.open(f"{sys.argv[1]}/{photo}.jpg"), session=session).save(saved)
    cut = Image.open(saved)
    cut = cut.crop(cut.getchannel("A").point(lambda a: 255 * (a > 128)).getbbox())
    scale = head / (share * cut.height)
    cut = cut.resize((round(cut.width * scale), round(cut.height * scale)), Image.LANCZOS)
    alpha = cut.getchannel("A")
    cut = ImageEnhance.Color(ImageEnhance.Brightness(cut.convert("RGB")).enhance(light)).enhance(1.12)
    top = max(EDGE + 4, H - cut.height)
    person = Image.new("RGBA", (W, H))
    person.paste(cut, ((W - cut.width) // 2, top))
    mask = Image.new("L", (W, H))
    mask.paste(alpha, ((W - cut.width) // 2, top))
    person.putalpha(mask)
    edge = mask.point(lambda a: 255 * (a > 110)).filter(ImageFilter.GaussianBlur(EDGE)).point(lambda a: min(255, max(0, (a - 16) * 12)))
    sticker = Image.new("RGBA", (W, H), "white")
    sticker.putalpha(edge)
    sticker.alpha_composite(person)
    sticker.save(f"../public/people/{name}.webp", quality=86, method=6)
