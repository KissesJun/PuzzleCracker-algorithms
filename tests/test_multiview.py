"""Check the bundled multi-photo workflow against independent full-size coordinates."""

import unittest
from pathlib import Path

import cv2 as cv
import numpy as np

from puzzle_locator.images import decode
from puzzle_locator.matching import locate
from puzzle_locator.registration import register
from puzzle_locator.samples import get_sample

ROOT = Path(__file__).resolve().parents[1]
BOARD_LIMIT, PIECE_LIMIT = 2050, 620


def project(center, alignment):
    matrix = np.asarray(alignment["matrix"], dtype=np.float64)
    return cv.perspectiveTransform(np.float64([[center]]), matrix)[0, 0]


class MultiViewTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.board = decode(get_sample("board")[0], BOARD_LIMIT)
        cls.single = decode(get_sample("single")[0], PIECE_LIMIT)

    def setUp(self):
        cv.setRNGSeed(43)

    def test_single_piece_from_right_photo_matches_full_size_reference(self):
        # The 1000px overview can lack sufficient detail. A direct hit, if any,
        # must agree with the detailed photo rather than create a second location.
        overview = locate(self.board, self.single)
        right = decode(get_sample("right")[0], BOARD_LIMIT)
        alignment = register(self.board, right)
        self.assertEqual(alignment["status"], "aligned")
        detail = locate(right, self.single)
        self.assertEqual(detail["status"], "found")
        center = project(detail["center"], alignment)
        np.testing.assert_allclose(center, [939, 286], atol=4)
        if overview["status"] == "found":
            np.testing.assert_allclose(overview["center"], center, atol=5)

        # full_combine joins two camera views. Register the right view locally
        # instead of applying a single homography across the stitched seam.
        full = decode((ROOT / "readme" / "full_combine.jpg").read_bytes(), BOARD_LIMIT)
        reference = locate(full, self.single)
        self.assertEqual(reference["status"], "found")
        np.testing.assert_allclose(reference["center"], [5562, 1702], atol=12)
        to_full = register(full, right)
        self.assertEqual(to_full["status"], "aligned")
        mapped = project(detail["center"], to_full)
        np.testing.assert_allclose(mapped, reference["center"], atol=12)

    def test_left_photo_is_aligned_but_does_not_contain_the_piece(self):
        left = decode(get_sample("left")[0], BOARD_LIMIT)
        self.assertEqual(register(self.board, left)["status"], "aligned")
        self.assertEqual(locate(left, self.single)["status"], "unmatched")

    def test_unrelated_photo_cannot_supply_a_location(self):
        path = ROOT / "testCases" / "case1_avatar" / "main_image.jpg"
        unrelated = decode(path.read_bytes(), BOARD_LIMIT)
        self.assertEqual(register(self.board, unrelated)["status"], "unmatched")
        self.assertEqual(locate(unrelated, self.single)["status"], "unmatched")

    def test_upstream_profile_crops(self):
        folder = ROOT / "testCases" / "case2_workprofile"
        board = decode((folder / "main_image.jpg").read_bytes(), BOARD_LIMIT)
        for name, expected in [("sub_image.jpg", (568, 178)), ("sub_image2.jpg", (316, 662))]:
            with self.subTest(crop=name):
                piece = decode((folder / name).read_bytes(), PIECE_LIMIT)
                result = locate(board, piece)
                self.assertEqual(result["status"], "found")
                np.testing.assert_allclose(result["center"], expected, atol=2)


if __name__ == "__main__":
    unittest.main()
