"""Public repository fixtures. Example coordinates are never sent to the matcher."""

from functools import lru_cache
from io import BytesIO
from pathlib import Path

from PIL import Image, ImageOps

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
    x, y = {"tower": (760, 280), "moon": (164, 89), "city": (416, 467)}[name]
    with Image.open(FILES["board"]) as board:
        piece = board.crop((x - 84, y - 84, x + 84, y + 84)).convert("RGB")
    buffer = BytesIO()
    piece.save(buffer, "PNG")
    return buffer.getvalue(), "image/png"
