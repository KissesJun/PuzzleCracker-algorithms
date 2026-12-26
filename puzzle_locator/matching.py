"""Find a single piece by checking local geometry against a full-image scan."""

import math
from dataclasses import dataclass
from functools import lru_cache

import cv2 as cv
import numpy as np


@dataclass
class Frame:
    gray: np.ndarray
    mask: np.ndarray | None
    scale: float


@lru_cache(maxsize=1)
def _board_index(gray, shape, mask):
    """Keep one reduced reference in memory across consecutive pieces."""
    image = np.frombuffer(gray, np.uint8).reshape(shape)
    visible = None if mask is None else np.frombuffer(mask, np.uint8).reshape(shape)
    points, desc = cv.SIFT_create(30000, contrastThreshold=0.025).detectAndCompute(image, visible)
    if desc is None or len(desc) < 3:
        return None
    cv.setRNGSeed(43)
    search = cv.FlannBasedMatcher({"algorithm": 1, "trees": 4}, {"checks": 64})
    search.add([desc])
    search.train()
    return np.float32([p.pt for p in points]), search


def local_fit(board: Frame, piece: Frame):
    index = _board_index(
        board.gray.tobytes(), board.gray.shape, None if board.mask is None else board.mask.tobytes()
    )
    if index is None:
        return None
    points, search = index
    sift = cv.SIFT_create(contrastThreshold=0.025)
    best = None
    for size in dict.fromkeys(min(max(piece.gray.shape), n) for n in (600, 230, 110)):
        s = min(1, size / max(piece.gray.shape))
        small = cv.resize(piece.gray, None, fx=s, fy=s, interpolation=cv.INTER_AREA)
        mask = None if piece.mask is None else cv.resize(piece.mask, small.shape[::-1])
        b, query = sift.detectAndCompute(small, mask)
        if query is None:
            continue
        pairs = search.knnMatch(query, k=2)
        good = [m for m, n in pairs if m.distance < 0.80 * n.distance]
        if len(good) < 5:
            continue
        src = np.float32([b[m.queryIdx].pt for m in good]) / s
        dst = points[[m.trainIdx for m in good]]
        M, ok = cv.estimateAffinePartial2D(
            src, dst, method=cv.RANSAC, ransacReprojThreshold=3, maxIters=5000
        )
        if M is None or ok.sum() < 5:
            continue
        idx = ok.ravel().astype(bool)
        count = len(np.unique(np.round(dst[idx]), axis=0))
        coverage = cv.contourArea(cv.convexHull(src[idx])) / piece.gray.size
        if count < 5 or coverage < 0.025 or count < len(good) * 0.16:
            continue
        if best is None or count > best[1]:
            best = M, count
        if count >= 12:
            break
    return best


def scan(board: Frame, piece: Frame, M: np.ndarray):
    # Translate the rotated template to its own canvas and search every position.
    h, w = piece.gray.shape
    corners = np.float32([[0, 0], [w, 0], [w, h], [0, h]])
    rotated = corners @ M[:, :2].T
    size = np.ceil(np.ptp(rotated, axis=0) - 1e-6).astype(int)
    if min(size) < 12 or np.any(size > board.gray.shape[::-1] * np.array([1.2, 1.2])):
        return None
    warp = np.column_stack([M[:, :2], -rotated.min(axis=0)])
    raw = piece.mask if piece.mask is not None else np.full((h, w), 255, np.uint8)
    patch = cv.warpAffine(piece.gray, warp, tuple(size))
    mask = cv.warpAffine(raw, warp, tuple(size))
    mask = cv.erode(np.uint8(mask > 245), np.ones((3, 3), np.uint8))
    x, y, tw, th = cv.boundingRect(mask)
    if tw > board.gray.shape[1] or th > board.gray.shape[0] or min(tw, th) < 10:
        return None
    mask = mask[y : y + th, x : x + tw]
    patch = patch[y : y + th, x : x + tw]
    if cv.meanStdDev(patch, mask=mask)[1].item() < 5:
        return None
    scores = cv.matchTemplate(
        board.gray, patch, cv.TM_CCOEFF_NORMED, mask=None if mask.all() else mask
    )
    scores[~np.isfinite(scores) | (scores > 1.001)] = -1
    _, peak, _, loc = cv.minMaxLoc(scores)
    col, row = loc
    scores[
        max(0, row - th // 3) : row + th // 3 + 1, max(0, col - tw // 3) : col + tw // 3 + 1
    ] = -1
    second = float(scores.max())
    warp[:, 2] += np.float64(loc) - [x, y]
    return warp, min(peak, 1.0), second


def _global_search(board, piece, cell_width):
    """Check competing quarter-turns, then try the grid's expected cell size."""
    scale = board.scale / piece.scale
    transforms = [(0.0, [scale, scale])]
    if cell_width and piece.mask is not None:
        _, sides, angle = cv.minAreaRect(cv.findNonZero(piece.mask))
        if min(sides) >= 12:
            transforms.append((angle, [cell_width * board.scale / (v + 0.5) for v in sides]))
    candidates = []
    for offset, scales in transforms:
        for turn in range(4):
            M = cv.getRotationMatrix2D((0, 0), offset + turn * 90, scales[turn % 2])
            check = scan(board, piece, M)
            if check:
                candidates.append(check)
        if any(c[1] >= 0.999 for c in candidates):
            break
    if not candidates:
        return None
    candidates.sort(key=lambda c: c[1], reverse=True)
    M, peak, second = candidates[0]
    if peak < 0.88:
        return None
    center = np.array([piece.gray.shape[1] / 2, piece.gray.shape[0] / 2, 1])
    # A near-perfect match may win over a merely similar rotation. Require a
    # wider margin on photographs. Identical repeated regions always abstain.
    margin = 0.003 if peak >= 0.999 else 0.045
    for other, score, _ in candidates[1:]:
        if np.linalg.norm((other - M) @ center) > 4 and peak - score < margin:
            second = peak
            break
    return M, peak, second


def locate(board: Frame, piece: Frame, cell_width=None) -> dict:
    missing = {"status": "unmatched"}
    if min(board.gray.shape) < 16 or min(piece.gray.shape) < 16:
        return missing
    if cv.meanStdDev(piece.gray, mask=piece.mask)[1].item() < 5:
        return missing
    fit = local_fit(board, piece)
    h, w = piece.gray.shape
    center = np.array([w / 2, h / 2, 1.0])
    chosen = None
    inliers = 0
    if fit:
        M, count = fit
        check = scan(board, piece, M)
        if check:
            W, peak, second = check
            distance = np.linalg.norm((W - M) @ center)
            if distance <= max(5, 0.05 * max(h, w) * np.linalg.norm(M[:, 0])) and peak >= 0.42:
                chosen, inliers = check, count
    if not chosen:
        chosen = _global_search(board, piece, cell_width)
    if not chosen:
        return missing
    M, peak, second = chosen
    if peak - second < 0.045:
        return {"status": "ambiguous"}
    M /= board.scale
    outline = np.float32([[0, 0], [w, 0], [w, h], [0, h]])
    if piece.mask is not None:
        contours, _ = cv.findContours(piece.mask, cv.RETR_EXTERNAL, cv.CHAIN_APPROX_SIMPLE)
        outline = cv.approxPolyDP(max(contours, key=cv.contourArea), 1.0, True).reshape(-1, 2)
    xy = M @ center
    transform = M.copy()
    transform[:, :2] *= piece.scale
    return {
        "status": "found",
        "center": np.round(xy, 1).tolist(),
        "inliers": inliers,
        "transform": transform.tolist(),
        "correlation": round(peak, 3),
        "angle": round(math.degrees(math.atan2(-M[1, 0], M[0, 0])), 1),
        "outline": np.round(outline @ M[:, :2].T + M[:, 2], 1).tolist(),
    }
