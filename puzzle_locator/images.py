"""Decode only local raster images, applying camera orientation before matching."""

from io import BytesIO

import cv2 as cv
import numpy as np
from PIL import Image, ImageOps

from .matching import Frame

MAX_BYTES = 20 * 1024 * 1024
MAX_PIXELS = 32_000_000


def has_clear_background(opacity):
    """Only trust substantial transparency connected to the outside of the photo."""
    clear = np.uint8(opacity <= 32)
    sides = (clear[0], clear[-1], clear[:, 0], clear[:, -1])
    if sum(side.mean() >= 0.30 for side in sides) < 2:
        return False
    # Connect the transparent regions at the boundary via a one-pixel frame.
    # Internal transparent holes and isolated dots must not contribute.
    framed = cv.copyMakeBorder(clear, 1, 1, 1, 1, cv.BORDER_CONSTANT, value=1)
    count = cv.floodFill(framed, None, (0, 0), 2, flags=4)[0]
    outside = count - (framed.size - clear.size)
    return outside >= 0.03 * clear.size


def decode(data: bytes, limit: int) -> Frame:
    if not 0 < len(data) <= MAX_BYTES:
        raise ValueError("请选择一张不超过 20 MB 的图片")
    try:
        with Image.open(BytesIO(data), formats=["JPEG", "PNG", "WEBP"]) as source:
            if (
                min(source.size) < 16
                or max(source.size) > 16000
                or source.width * source.height > MAX_PIXELS
            ):
                raise ValueError(
                    "图片的短边至少 16 像素，长边最多 16000 像素，总像素不超过 3200 万"
                )
            if getattr(source, "is_animated", False):
                raise ValueError("请使用静态图片")
            scale = min(1.0, limit / max(source.size))
            # Ask libjpeg to downsample while decoding. This avoids holding two
            # full-resolution camera photos in the mobile WebAssembly heap.
            if source.format == "JPEG":
                source.draft("L", (limit, limit))
            photo = ImageOps.exif_transpose(source)
            if scale < 1:
                photo.thumbnail((limit, limit), Image.Resampling.LANCZOS)
            mask = None
            if "A" in photo.getbands() or "transparency" in photo.info:
                alpha = np.asarray(photo.convert("RGBA").getchannel("A"))
                if alpha.min() < 128:
                    mask = np.uint8(alpha >= 128) * 255
                    if cv.countNonZero(mask) < 100:
                        raise ValueError("图片没有足够的可见区域")
                    if not has_clear_background(alpha):
                        mask = None
            return Frame(np.asarray(photo.convert("L")), mask, scale)
    except (OSError, SyntaxError, Image.DecompressionBombError) as error:
        raise ValueError("无法读取图片，请使用完好的 JPG、PNG 或 WebP 图片") from error
