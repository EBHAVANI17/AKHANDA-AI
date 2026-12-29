import io

from fastapi import HTTPException, UploadFile
from PIL import Image, UnidentifiedImageError

IMAGE_TYPES = {"image/jpeg", "image/png", "image/webp", "image/jpg"}
MAX_IMAGE_BYTES = 10 * 1024 * 1024
MAX_IMAGE_PIXELS = 16_000_000
MAX_IMAGE_EDGE = 4_096
MAX_AUDIO_BYTES = 2 * 1024 * 1024  # about a minute of phone audio


async def read_limited(file: UploadFile, limit: int, what: str) -> bytes:
    data = await file.read(limit + 1)
    if not data:
        raise HTTPException(status_code=400, detail=f"The {what} is empty.")
    if len(data) > limit:
        raise HTTPException(status_code=413, detail=f"The {what} is larger than {limit // (1024 * 1024)} MB.")
    return data


async def read_image(file: UploadFile) -> bytes:
    if (file.content_type or "").lower() not in IMAGE_TYPES:
        raise HTTPException(status_code=415, detail="Please upload a JPG, PNG or WebP photo.")
    data = await read_limited(file, MAX_IMAGE_BYTES, "photo")
    try:
        with Image.open(io.BytesIO(data), formats=("JPEG", "PNG", "WEBP")) as img:
            width, height = img.size
            too_big = width * height > MAX_IMAGE_PIXELS or max(width, height) >= MAX_IMAGE_EDGE
            if not too_big:
                img.verify()
    except (UnidentifiedImageError, OSError, SyntaxError, Image.DecompressionBombError) as exc:
        raise HTTPException(status_code=400, detail="This photo could not be opened.") from exc
    if too_big:
        raise HTTPException(status_code=413, detail="This photo is too large. Please use one under 4096 pixels wide.")
    return data
