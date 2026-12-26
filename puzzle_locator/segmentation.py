"""Estimate the silhouette of one photographed piece or connected group."""

from io import BytesIO

import cv2 as cv
import numpy as np
from PIL import Image, ImageOps

from .images import MAX_BYTES, MAX_PIXELS, has_clear_background

LIMIT = 700


def _from_solid_background(rgb):
    # Estimate luminance and chroma separately. A dark cast shadow normally
    # changes luminance much more than the two chroma channels.
    colors = cv.GaussianBlur(cv.cvtColor(rgb, cv.COLOR_RGB2YCrCb), (5, 5), 0.85)
    short = min(colors.shape[:2])
    width = max(2, round(short * 0.014))
    edges = (colors[:width], colors[-width:], colors[:, :width], colors[:, -width:])
    strips = [edge.reshape(-1, 3) for edge in edges]
    rim = np.concatenate(strips)
    background = np.median(rim, axis=0).astype(np.float32)
    mad = np.median(np.abs(rim - background), axis=0)
    if np.any(mad > [8, 2, 2]):
        return None
    # Check each edge independently so one long or high-contrast side cannot
    # be hidden by pooling all border pixels. Also reject within-edge gradients.
    for strip in strips:
        similar = (np.abs(strip - background) <= [24, 7, 7]).all(axis=1)
        if similar.mean() < 0.94:
            return None
    if np.any(np.ptp([np.median(s, axis=0) for s in strips], axis=0) > [19, 4, 4]):
        return None
    patches = [
        np.median(part.reshape(-1, 3), axis=0)
        for i, edge in enumerate(edges)
        for part in np.array_split(edge, 6, axis=1 if i < 2 else 0)
    ]
    if np.any(np.ptp(patches, axis=0) > [30, 6, 6]):
        return None
    dy, dr, db = np.maximum(5.2 * mad, [24, 4, 4])
    y, cr, cb = cv.split(colors)
    mask = np.uint8(
        (y > background[0] + dy)
        | (y < background[0] - max(86, 1.6 * dy))
        | (np.abs(cr - background[1]) > dr)
        | (np.abs(cb - background[2]) > db)
    )
    # Opening removes speckle on the table. Closing bridges narrow seams
    # between joined pieces without replacing the outline with a convex hull.
    for operation, radius in (
        (cv.MORPH_OPEN, max(1, round(short / 275))),
        (cv.MORPH_CLOSE, max(2, round(short / 85))),
    ):
        size = 2 * radius + 1
        kernel = cv.getStructuringElement(cv.MORPH_ELLIPSE, (size, size))
        mask = cv.morphologyEx(mask, operation, kernel)
    contour = _silhouette(mask, False)
    if contour is None:
        return None
    # A clean picture frame alone is not enough. The area between the
    # frame and the silhouette must also look like the sampled background.
    outside = np.ones_like(mask)
    cv.fillPoly(outside, [contour], 0)
    margin = 2 * max(1, round(short / 90)) + 1
    outside = cv.erode(outside, np.ones((margin, margin), np.uint8))
    pixels = colors[outside != 0]
    if not len(pixels) or (np.abs(pixels - background) <= [27, 7, 7]).all(axis=1).mean() < 0.97:
        return None
    return contour


def _silhouette(mask, alpha):
    contours, _ = cv.findContours(mask, cv.RETR_EXTERNAL, cv.CHAIN_APPROX_SIMPLE)
    if not contours:
        return None
    contour = max(contours, key=cv.contourArea)
    area = cv.contourArea(contour)
    if area < 16 or sum(map(cv.contourArea, contours)) > 1.08 * area:
        return None
    if alpha:
        return cv.approxPolyDP(contour, 0.45, True)
    if not 0.035 < area / mask.size < 0.86:
        return None
    # Reject near-rectangles, scattered textures and incomplete subjects.
    hull = cv.contourArea(cv.convexHull(contour))
    if not 0.48 < area / hull < 0.94 or cv.arcLength(contour, True) > 10 * np.sqrt(area):
        return None
    border = mask[0].sum() + mask[-1].sum() + mask[:, 0].sum() + mask[:, -1].sum()
    if border > 0.07 * min(mask.shape):
        return None
    return cv.approxPolyDP(contour, max(0.7, max(mask.shape) / 420), True)


def segment(data: bytes) -> dict:
    """Return an unpadded polygon in EXIF-oriented original pixels, or abstain."""
    original = {"status": "original"}
    if not 0 < len(data) <= MAX_BYTES:
        return original
    try:
        with Image.open(BytesIO(data), formats=["JPEG", "PNG", "WEBP"]) as source:
            w, h = source.size
            if (
                min(w, h) < 16
                or max(w, h) > 16000
                or w * h > MAX_PIXELS
                or getattr(source, "is_animated", False)
            ):
                return original
            if source.getexif().get(274) in (5, 6, 7, 8):
                w, h = h, w
            if source.format == "JPEG":
                source.draft("RGB", (LIMIT, LIMIT))
            source.thumbnail((LIMIT, LIMIT), Image.Resampling.LANCZOS)
            image = ImageOps.exif_transpose(source)
            if min(image.size) < 16:
                return original
            mask = None
            if "A" in image.getbands() or "transparency" in image.info:
                opacity = np.asarray(image.convert("RGBA").getchannel("A"))
                if opacity.min() < 128:
                    if not has_clear_background(opacity):
                        return original
                    mask = np.uint8(opacity >= 128)
            if mask is not None:
                contour = _silhouette(mask, True)
            else:
                contour = _from_solid_background(np.asarray(image.convert("RGB")))
            if contour is None or len(contour) < 3:
                return original
            points = (contour.reshape(-1, 2) + 0.5) * [w / image.width, h / image.height]
            return {"status": "segmented", "outline": points.round(1).tolist()}
    except (OSError, ValueError, SyntaxError, Image.DecompressionBombError, cv.error):
        return original
