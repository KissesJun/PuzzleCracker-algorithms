"""Small pieces need a scale hint, and similar rotations must be compared."""
import unittest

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


if __name__ == "__main__":
    unittest.main()
