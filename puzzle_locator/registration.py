"""Project an extra photograph onto a reference board in original pixel units."""

import cv2 as cv
import numpy as np

from .matching import Frame


def _reduce(frame: Frame) -> Frame:
    # Registration only needs large structures. Bound both SIFT pyramid sizes.
    s = min(1.0, 1360 / max(frame.gray.shape))
    if s == 1:
        return frame
    gray = cv.resize(frame.gray, None, fx=s, fy=s, interpolation=cv.INTER_AREA)
    mask = (
        None
        if frame.mask is None
        else cv.resize(frame.mask, gray.shape[::-1], interpolation=cv.INTER_NEAREST)
    )
    return Frame(gray, mask, frame.scale * s)


def _corners(frame: Frame) -> np.ndarray:
    h, w = frame.gray.shape
    return np.float32([[0, 0], [w, 0], [w, h], [0, h]])


def _valid_projection(board: Frame, corners: np.ndarray, matrix: np.ndarray):
    # Reject horizon crossings, mirror images, extreme perspective and mostly
    # off-board projections before using the homography to warp any pixels.
    depths = corners @ matrix[2, :2] + matrix[2, 2]
    if not np.isfinite(matrix).all() or depths.min() <= depths.max() / 3:
        return None
    outline = cv.perspectiveTransform(corners[None], matrix)[0]
    area = cv.contourArea(outline, oriented=True)
    if not 0.002 < area / board.gray.size < 6 or not cv.isContourConvex(outline):
        return None
    overlap, _ = cv.intersectConvexConvex(_corners(board), outline)
    if overlap < 0.25 * area:
        return None
    return outline


def _agreement(board: Frame, view: Frame, matrix: np.ndarray) -> float:
    """Check the whole visible overlap, including areas between keypoints."""
    size = view.gray.shape[::-1]
    flags = cv.WARP_INVERSE_MAP
    warped = cv.warpPerspective(board.gray, matrix, size, flags=flags | cv.INTER_LINEAR)
    mask = board.mask if board.mask is not None else np.ones_like(board.gray)
    visible = cv.warpPerspective(mask, matrix, size, flags=flags | cv.INTER_NEAREST) > 0
    if view.mask is not None:
        visible &= view.mask > 0
    sample = visible[::3, ::3]
    a = warped[::3, ::3][sample].astype(np.float32)
    b = view.gray[::3, ::3][sample].astype(np.float32)
    if a.size < 100 or min(a.std(), b.std()) < 4:
        return 0.0
    return float(np.corrcoef(a, b)[0, 1])


def register(board: Frame, view: Frame) -> dict:
    """Map an EXIF-oriented view to the board. Refuse unsupported placements."""
    missing = {"status": "unmatched"}
    if min(*board.gray.shape, *view.gray.shape) < 32:
        return missing
    board, view = _reduce(board), _reduce(view)
    detector = cv.SIFT_create(5000, contrastThreshold=0.03)
    a, train = detector.detectAndCompute(board.gray, board.mask)
    b, query = detector.detectAndCompute(view.gray, view.mask)
    if min(len(a), len(b)) < 12:
        return missing

    # Exact nearest neighbours keep duplicate patterns tied. Each target pixel
    # can vote only once, even if SIFT returned several directions at that site.
    pairs = cv.BFMatcher(cv.NORM_L2).knnMatch(query, train, k=2)
    unique = {}
    for m, n in pairs:
        if m.distance < 0.73 * n.distance:
            key = tuple(round(v) for v in a[m.trainIdx].pt)
            if key not in unique or m.distance < unique[key].distance:
                unique[key] = m
    if len(unique) < 12:
        return missing
    src = np.float32([b[m.queryIdx].pt for m in unique.values()])
    dst = np.float32([a[m.trainIdx].pt for m in unique.values()])
    matrix, ok = cv.findHomography(src, dst, cv.RANSAC, 3.0, maxIters=5000)
    if matrix is None:
        return missing
    outline = _valid_projection(board, _corners(view), matrix)
    if outline is None:
        return missing
    inside = ok.ravel().astype(bool)
    count = int(inside.sum())
    fraction = count / len(src)
    if count < 12 or fraction < 0.25:
        return missing
    spread = cv.contourArea(cv.convexHull(src[inside])) / view.gray.size
    if spread < 0.07:
        return missing
    agreement = _agreement(board, view, matrix)
    if agreement < 0.30:
        return missing

    # A relative ranking heuristic, not a calibrated probability.
    quality = (
        0.35 * fraction + 0.30 * agreement + 0.20 * min(1, count / 80) + 0.15 * min(1, spread / 0.5)
    )
    original = np.diag([1 / board.scale, 1 / board.scale, 1]) @ matrix
    original = original @ np.diag([view.scale, view.scale, 1])
    return {
        "status": "aligned",
        "matrix": original.tolist(),
        "outline": np.round(outline.astype(float) / board.scale, 1).tolist(),
        "inliers": count,
        "quality": round(quality, 3),
    }
