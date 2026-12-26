"""Deterministic single-view localization benchmark. No network or files written.

From the repository root: python tests/benchmark.py [--json]
This measures generated cutouts of known provenance, not camera-photo accuracy.
"""

import argparse
import json
import math
import statistics
import sys
from pathlib import Path
from time import perf_counter

import cv2 as cv
import numpy as np

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
from puzzle_locator.images import decode
from puzzle_locator.matching import locate

BOARD = ROOT / "puzzleCases/fully/full_puzzle3.jpg"
TOLERANCE = 5  # pixels on the original 1000 x 684 reference
# Nominal body sizes for 40 x 25 and 25 x 20 grids, plus a larger detail.
SIZES = {"1000": (25, 27), "500": (40, 34), "detail": (112, 108)}
# Moon, plain sky, tower, windows, neon lights, and a dark foreground.
CENTERS = [(166, 85), (470, 88), (753, 264), (221, 371), (438, 497), (680, 590)]
# Rotation, scale, gain and additive light offset. Cycle the six treatments
# within each size group so the same texture sees different conditions.
TREATMENTS = [
    (0, 1.0, 1.0, 0),
    (90, 1.0, 0.77, 30),
    (31, 1.24, 0.85, 18),
    (-56, 0.80, 1.06, 5),
    (180, 1.0, 0.68, 24),
    (-17, 1.60, 1.13, 9),
]
NEGATIVES = {
    "main_image.jpg": [(270, 264), (549, 550), (756, 780)],
    "case1_avatar/main_image.jpg": [(129, 123), (215, 120), (149, 118)],
    "case2_workprofile/main_image.jpg": [(532, 166), (286, 648), (104, 315)],
}


def read(data):
    return cv.imdecode(np.frombuffer(data, np.uint8), cv.IMREAD_COLOR)


def cut(scene, xy, size, treatment):
    """Render a jigsaw with an exact known center and a transparent surround."""
    w, h = size
    x, y = xy
    r = max(3, min(w, h) // 7)
    mask = np.zeros(scene.shape[:2], np.uint8)
    left, top = x - w // 2, y - h // 2
    cv.rectangle(mask, (left, top), (left + w - 1, top + h - 1), 255, -1)
    for edge in (top, top + h - 1):
        cv.circle(mask, (x, edge), r, 255, -1)
    for edge in (left, left + w - 1):
        cv.circle(mask, (edge, y), r, 0, -1)
    angle, scale, gain, offset = treatment
    half = math.ceil(scale * (math.hypot(w, h) / 2 + r + 2))
    target = (2 * half, 2 * half)
    matrix = cv.getRotationMatrix2D(xy, angle, scale)
    matrix[:, 2] += [half - x, half - y]
    alpha = cv.warpAffine(mask, matrix, target)
    pixels = cv.convertScaleAbs(cv.warpAffine(scene, matrix, target), alpha=gain, beta=offset)
    pixels[alpha == 0] = 0
    ok, encoded = cv.imencode(".png", np.dstack((pixels, alpha)))
    if not ok:
        raise RuntimeError("Could not encode the generated test piece")
    return decode(encoded.tobytes(), 620)


def cases(scene):
    for group, (label, size) in enumerate(SIZES.items()):
        for i, center in enumerate(CENTERS):
            treatment = TREATMENTS[(i + group * 2) % len(TREATMENTS)]
            yield label, i, scene, center, size, treatment
    for idx, (name, points) in enumerate(NEGATIVES.items()):
        other = read((ROOT / "testCases" / name).read_bytes())
        for i, (point, size) in enumerate(zip(points, SIZES.values())):
            yield "negative", idx * len(SIZES) + i, other, point, size, TREATMENTS[idx + i]


def evaluate():
    cv.setNumThreads(4)
    data = BOARD.read_bytes()
    board = decode(data, 2050)
    results = []
    for group, idx, scene, xy, size, treatment in cases(read(data)):
        expected = None if group == "negative" else xy
        piece = cut(scene, xy, size, treatment)
        cv.setRNGSeed(43)
        start = perf_counter()
        # Supply the expected cell width for both true and unrelated cutouts.
        result = locate(board, piece, cell_width=size[0] if size[0] <= 40 else None)
        elapsed = perf_counter() - start
        found = result.get("center")
        distance = math.dist(expected, found) if expected and found else None
        if expected:
            label = "miss" if found is None else "correct" if distance <= TOLERANCE else "wrong"
        else:
            label = "false_positive" if found else "rejected"
        angle, scale, gain, offset = treatment
        results.append(
            {
                "group": group,
                "index": idx,
                "size": size,
                "angle": angle,
                "scale": scale,
                "gain": gain,
                "offset": offset,
                "expected": expected,
                "center": found,
                "status": result["status"],
                "outcome": label,
                "error_px": distance,
                "correlation": result.get("correlation"),
                "inliers": result.get("inliers"),
                "seconds": elapsed,
            }
        )
    return results


def summarize(rows):
    labels = [row["outcome"] for row in rows]
    errors = [r["error_px"] for r in rows if r["error_px"] is not None]
    count = {
        key: labels.count(key) for key in ("correct", "wrong", "miss", "false_positive", "rejected")
    }
    positives = count["correct"] + count["wrong"] + count["miss"]
    negatives = count["false_positive"] + count["rejected"]
    return dict(
        **count,
        total=len(rows),
        positives=positives,
        negatives=negatives,
        located=len(errors) + count["false_positive"],
        recall=count["correct"] / positives if positives else None,
        mean_error_px=statistics.mean(errors) if errors else None,
        max_error_px=max(errors, default=None),
        match_seconds=sum(r["seconds"] for r in rows),
    )


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "--json", action="store_true", help="include each case and its ground truth"
    )
    args = parser.parse_args()
    rows = evaluate()
    total = summarize(rows)
    groups = {key: summarize([r for r in rows if r["group"] == key]) for key in SIZES}
    if args.json:
        print(
            json.dumps(
                {
                    "opencv": cv.__version__,
                    "tolerance_px": TOLERANCE,
                    "summary": total,
                    "groups": groups,
                    "cases": rows,
                },
                indent=2,
            )
        )
        return
    print(f"OpenCV {cv.__version__}, center tolerance {TOLERANCE} px")
    for key, group in groups.items():
        print(
            f"{key:>6}  {group['correct']}/{group['positives']} correct, "
            f"{group['miss']} missed, {group['wrong']} misplaced"
        )
    print(
        f"Located {total['located']}/{total['total']} inputs. "
        f"Recall {total['correct']}/{total['positives']} ({total['recall']:.1%}). "
        f"False positives {total['false_positive']}/{total['negatives']}."
    )
    if total["mean_error_px"] is not None:
        print(
            f"Center error across returned positive cases: mean {total['mean_error_px']:.2f} px, "
            f"max {total['max_error_px']:.2f} px."
        )
    seconds = total["match_seconds"]
    print(f"Matcher only: {seconds:.2f} s total, {seconds / len(rows):.3f} s per input.")


if __name__ == "__main__":
    main()
