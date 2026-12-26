"""Small pieces need a scale hint, and similar rotations must be compared."""

import unittest

import cv2 as cv
import numpy as np
from benchmark import BOARD, CENTERS, SIZES, TREATMENTS, cut, read

from puzzle_locator.images import decode
from puzzle_locator.matching import locate
from puzzle_locator.pipeline import match_photo
from puzzle_locator.samples import get_sample


class GridMatchingTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        data = BOARD.read_bytes()
        cls.board = decode(data, 2050)
        cls.scene = read(data)

    def test_recheck_all_rotations_of_moon(self):
        piece = cut(self.scene, CENTERS[0], SIZES["detail"], TREATMENTS[4])
        result = locate(self.board, piece)
        self.assertEqual(result["status"], "found")
        self.assertAlmostEqual(result["center"][0], CENTERS[0][0], delta=2)
        self.assertAlmostEqual(result["center"][1], CENTERS[0][1], delta=2)

    def test_rotation_and_grid_scale_for_small_piece(self):
        piece = cut(self.scene, CENTERS[2], SIZES["1000"], TREATMENTS[2])
        result = locate(self.board, piece, cell_width=self.scene.shape[1] / 40)
        self.assertEqual(result["status"], "found")
        self.assertAlmostEqual(result["center"][0], CENTERS[2][0], delta=2)
        self.assertAlmostEqual(result["center"][1], CENTERS[2][1], delta=2)

    def test_real_photo_uses_projected_silhouette(self):
        result = match_photo(self.board, get_sample("windows")[0], 25)
        self.assertEqual(result["status"], "found")
        self.assertGreater(len(result["segment"]), 20)
        self.assertEqual(len(result["segment"]), len(result["outline"]))
        self.assertAlmostEqual(result["center"][0], 221, delta=5)
        self.assertAlmostEqual(result["center"][1], 371, delta=5)

    def test_busy_crop_and_internal_transparency_keep_the_whole_rectangle(self):
        crop = self.scene[210:370, 650:850]
        alpha = np.full(crop.shape[:2], 255, np.uint8)
        for interior_hole in (False, True):
            with self.subTest(interior_hole=interior_hole):
                if interior_hole:
                    alpha[62:88, 80:113] = 0
                data = cv.imencode(".png", np.dstack((crop, alpha)))[1].tobytes()
                self.assertIsNone(decode(data, 620).mask)
                result = match_photo(self.board, data, 25)
                self.assertIsNone(result["segment"])
                self.assertEqual(result["status"], "found")
                self.assertEqual(len(result["outline"]), 4)
                np.testing.assert_allclose(result["center"], [750, 290], atol=2)


if __name__ == "__main__":
    unittest.main()
