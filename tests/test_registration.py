import json
import unittest
from pathlib import Path

import cv2 as cv
import numpy as np

from puzzle_locator.matching import Frame
from puzzle_locator.registration import register

CASES = Path(__file__).resolve().parents[1] / "puzzleCases" / "fully"


def _photo(name, downsample=1):
    # The two phone photos in this repository use EXIF orientation.
    image = cv.imdecode(
        np.fromfile(CASES / name, dtype=np.uint8),
        cv.IMREAD_GRAYSCALE if downsample == 1 else cv.IMREAD_REDUCED_GRAYSCALE_4,
    )
    return Frame(image, None, 1 / downsample)


class RegistrationTests(unittest.TestCase):
    def test_two_real_views(self):
        board = _photo("full_combine.jpg", 4)
        for name, xmin in [("full_left.JPG", 0), ("full_right.JPG", 3033)]:
            with self.subTest(view=name):
                result = register(board, _photo(name, 4))
                self.assertEqual(result["status"], "aligned")
                self.assertGreater(result["inliers"], 100)
                self.assertTrue(0.7 < result["quality"] <= 1)
                expected = [[xmin, 0], [xmin + 3024, 0], [xmin + 3024, 4032], [xmin, 4032]]
                np.testing.assert_allclose(result["outline"], expected, atol=12)

    def test_perspective_exposure_and_different_scales(self):
        image = _photo("full_puzzle3.jpg").gray
        corners = np.float32([[220, 90], [826, 105], [880, 534], [181, 555]])
        rect = np.float32([[0, 0], [700, 0], [700, 460], [0, 460]])
        photo = cv.warpPerspective(image, cv.getPerspectiveTransform(corners, rect), (700, 460))
        photo = cv.convertScaleAbs(photo, alpha=0.65, beta=42)
        board = Frame(cv.resize(image, (800, 547), interpolation=cv.INTER_AREA), None, 0.8)
        view = Frame(cv.resize(photo, (350, 230), interpolation=cv.INTER_AREA), None, 0.5)
        result = register(board, view)
        self.assertEqual(result["status"], "aligned")
        json.dumps(result, allow_nan=False)
        actual = cv.perspectiveTransform(rect[None], np.asarray(result["matrix"]))[0]
        np.testing.assert_allclose(actual, corners, atol=3)
        np.testing.assert_allclose(result["outline"], corners, atol=3)

    def test_reject_unreliable_views(self):
        board = _photo("full_puzzle3.jpg")
        tile = board.gray[224:480, 256:512]
        repeated = Frame(np.tile(tile, (2, 2)), None, 1)
        blank = Frame(np.full_like(tile, 200), None, 1)
        unrelated = Frame(
            np.random.default_rng(7).integers(0, 256, tile.shape, dtype=np.uint8), None, 1
        )
        self.assertEqual(register(board, blank)["status"], "unmatched")
        self.assertEqual(register(board, unrelated)["status"], "unmatched")
        self.assertEqual(register(repeated, Frame(tile, None, 1))["status"], "unmatched")
