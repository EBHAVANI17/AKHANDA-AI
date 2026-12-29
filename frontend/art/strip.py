"""Makes the food pictures for the app from the renders in fin/."""
import glob
import os

from PIL import Image, ImageEnhance

for path in glob.glob("fin/f_*.png"):
    picture = Image.open(path)
    vivid = ImageEnhance.Color(picture).enhance(1.25)
    vivid.putalpha(picture.getchannel("A"))
    vivid.resize((160, 160), Image.LANCZOS).save(f"../public/people/{os.path.basename(path)[:-4]}.webp", quality=86, method=6)
