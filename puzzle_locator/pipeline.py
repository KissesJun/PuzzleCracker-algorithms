"""One public matching path for desktop and WebAssembly."""

import cv2 as cv
import numpy as np

from .images import decode
from .matching import Frame, locate
from .segmentation import segment


def match_photo(board: Frame, data: bytes, cell_width=None, *, use_frame=False) -> dict:
    piece = decode(data, 620)
    outline = None if use_frame else segment(data).get("outline")
    # A few transparent pixels, separate islands or an uncertain exterior do
    # not justify removing content from the user's full search rectangle.
    if not outline:
        piece.mask = None
    # A background estimate helps small pieces, but should never destroy an
    # otherwise reliable alignment on an unmodified photograph.
    result = locate(board, piece, cell_width)
    if outline and piece.mask is None and result["status"] == "unmatched":
        mask = np.zeros_like(piece.gray)
        contour = np.round(np.float32(outline) * piece.scale).astype(np.int32)
        cv.fillPoly(mask, [contour], 255)
        result = locate(board, Frame(piece.gray, mask, piece.scale), cell_width)
    result["segment"] = outline
    if result["status"] == "found" and outline:
        points = np.float64(outline)
        transform = np.float64(result["transform"])
        h, w = piece.gray.shape
        corners = np.array([[0, 0], [w, 0], [w, h], [0, h]]) / piece.scale
        # Retain the projected photo corners independently of its silhouette.
        # The renderer uses these to draw the actual pixels under the outline.
        result["frame"] = np.round(corners @ transform[:, :2].T + transform[:, 2], 2).tolist()
        mapped = points @ transform[:, :2].T + transform[:, 2]
        result["outline"] = np.round(mapped, 1).tolist()
        # Ignore off-centre padding when locating a cut-out on the grid.
        center = (points.min(axis=0) + points.max(axis=0)) / 2
        result["center"] = np.round(transform @ [*center, 1], 1).tolist()
    result.pop("transform", None)
    return result
