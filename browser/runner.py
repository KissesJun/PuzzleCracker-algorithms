"""Pyodide bridge. Arguments are transferred as bytes, never as URLs."""

import json

import cv2 as cv

from .images import decode
from .pipeline import match_photo
from .registration import register


def analyze(action, first, second, limit, cell_width=0):
    try:
        align = action == "register"
        board = decode(first.to_py(), limit)
        other = second.to_py()
        result = (
            register(board, decode(other, limit))
            if align
            else match_photo(board, other, cell_width)
        )
        return json.dumps(result, allow_nan=False)
    except ValueError as exc:
        return json.dumps({"error": str(exc)})
    except (cv.error, MemoryError):
        return json.dumps({"error": "图片无法分析，请尝试缩小图片或重新拍摄"})
