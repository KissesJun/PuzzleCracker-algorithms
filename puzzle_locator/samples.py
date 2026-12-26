"""Public repository fixtures. Example coordinates are never sent to the matcher."""

from functools import lru_cache
from io import BytesIO
from pathlib import Path

from PIL import Image, ImageDraw, ImageOps

ROOT = Path(__file__).resolve().parents[1]
PHOTOS = ROOT / "puzzleCases" / "fully"
FILES = {
    "board": PHOTOS / "full_puzzle3.jpg",
    "windows": ROOT / "readme" / "input.jpg",
    "single": ROOT / "puzzleCases" / "pieces2" / "0126 (3).JPG",
    "corner": PHOTOS / "full_puzzle3_corner_part.jpg",
    "left": PHOTOS / "full_left.JPG",
    "right": PHOTOS / "full_right.JPG",
    "title": ROOT / "puzzleCases" / "full_puzzle_mojipart.jpg",
}


@lru_cache(maxsize=12)
def get_sample(name: str) -> tuple[bytes, str]:
    if name in {"left", "right"}:
        with Image.open(FILES[name]) as source:
            view = ImageOps.exif_transpose(source)
            view.thumbnail((1250, 1250))
            buffer = BytesIO()
            view.save(buffer, "JPEG", quality=94)
            return buffer.getvalue(), "image/jpeg"
    if name in FILES:
        return FILES[name].read_bytes(), "image/jpeg"
    crop_name = name.removesuffix("-source")
    x, y = {"tower": (760, 280), "moon": (164, 89), "city": (416, 467)}[crop_name]
    with Image.open(FILES["board"]) as board:
        piece = board.crop((x - 84, y - 84, x + 84, y + 84)).convert("RGBA")
    # Demo only: include the original crop so holding a generated piece
    # reveals the exact source from which it was cut.
    if name.endswith("-source"):
        buffer = BytesIO()
        piece.convert("RGB").save(buffer, "JPEG", quality=97)
        return buffer.getvalue(), "image/jpeg"
    mask = Image.new("L", piece.size)
    draw = ImageDraw.Draw(mask)
    draw.rounded_rectangle((25, 35, 142, 132), radius=5, fill=255)
    for cx, cy, fill in [(84, 27, 255), (84, 140, 255), (32, 84, 0), (135, 84, 0)]:
        draw.ellipse((cx - 18, cy - 18, cx + 18, cy + 18), fill=fill)
    piece.putalpha(mask)
    buffer = BytesIO()
    piece.save(buffer, "PNG")
    return buffer.getvalue(), "image/png"
