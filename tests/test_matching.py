"""Offline regression tests. From the project root run python -m unittest discover -s tests -v."""

import unittest
from pathlib import Path

import cv2 as cv
import numpy as np

from puzzle_locator.images import decode
from puzzle_locator.matching import locate

ROOT = Path(__file__).resolve().parents[1]
EXAMPLE = ROOT / "readme"
PHOTOS = ROOT / "puzzleCases" / "fully"
BOARD_LIMIT, PIECE_LIMIT = 2050, 620


def from_pixels(pixels, limit=PIECE_LIMIT):
    ok, png = cv.imencode(".png", pixels)
    if not ok:
        raise AssertionError("Could not encode test pixels")
    return decode(png.tobytes(), limit)


def cut_piece(scene, center, angle, scale):
    """Create a symmetric jigsaw with a known source center and rotation."""
    x, y = center
    crop = scene[y - 100 : y + 100, x - 100 : x + 100]
    mask = np.zeros((200, 200), np.uint8)
    cv.rectangle(mask, (24, 24), (176, 176), 255, -1)
    for offset in (24, 176):
        cv.circle(mask, (offset, 100), 20, 255, -1)
        cv.circle(mask, (100, offset), 20, 0, -1)
    transform = cv.getRotationMatrix2D((100, 100), angle, scale)
    transform[:, 2] += 50
    rgba = cv.warpAffine(np.dstack((crop, mask)), transform, (300, 300))
    # Hidden pixels must not influence either the location or its outline.
    rgba[rgba[:, :, 3] == 0, :3] = [48, 215, 134]
    return from_pixels(rgba)


class MatchingTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        data = (PHOTOS / "full_puzzle3.jpg").read_bytes()
        cls.city = cv.imdecode(np.frombuffer(data, np.uint8), cv.IMREAD_COLOR)
        cls.board = decode(data, BOARD_LIMIT)

    def setUp(self):
        cv.setRNGSeed(43)

    def assert_location(self, result, center, angle, tolerance=3):
        self.assertEqual(result["status"], "found")
        np.testing.assert_allclose(result["center"], center, atol=tolerance, rtol=0)
        error = (result["angle"] - angle + 180) % 360 - 180
        self.assertAlmostEqual(error, 0, delta=3)
        self.assertGreater(result["correlation"], 0)
        self.assertLessEqual(result["correlation"], 1)
        self.assertGreaterEqual(len(result["outline"]), 3)
        self.assertTrue(np.isfinite(result["outline"]).all())

    def test_original_photo_in_full_resolution_coordinates(self):
        board = decode((EXAMPLE / "full_combine.jpg").read_bytes(), BOARD_LIMIT)
        piece = decode((EXAMPLE / "input.jpg").read_bytes(), PIECE_LIMIT)
        result = locate(board, piece)
        self.assert_location(result, (1358, 2223), 89, tolerance=20)
        self.assertGreater(result["inliers"], 0)

    def test_bottom_left_corner(self):
        data = (PHOTOS / "full_puzzle3_corner_part.jpg").read_bytes()
        self.assert_location(locate(self.board, decode(data, PIECE_LIMIT)), (45, 637), 0)

    def test_photographed_piece_against_small_version_of_same_scene(self):
        piece = decode((EXAMPLE / "input.jpg").read_bytes(), PIECE_LIMIT)
        self.assert_location(locate(self.board, piece), (221, 371), 89, tolerance=6)

    def test_transparent_piece_rotated_and_rescaled(self):
        center = (746, 318)
        for angle, scale in ((31, 1.23), (-54, 0.76)):
            with self.subTest(angle=angle, scale=scale):
                piece = cut_piece(self.city, center, angle, scale)
                result = locate(self.board, piece)
                self.assert_location(result, center, -angle)
                self.assertGreater(result["inliers"], 0)
                self.assertGreater(len(result["outline"]), 4)
                offsets = np.asarray(result["outline"]) - center
                np.testing.assert_allclose(np.abs(offsets).max(axis=0), [96, 76], atol=4)

    def test_lower_contrast_and_changed_lighting(self):
        crop = self.city[230:390, 380:560]
        piece = from_pixels(cv.convertScaleAbs(crop, alpha=0.65, beta=48))
        self.assert_location(locate(self.board, piece), (470, 310), 0)

    def test_repeated_region_is_ambiguous(self):
        tile = self.city[180:440, 580:910]
        board = from_pixels(np.tile(tile, (2, 2, 1)), BOARD_LIMIT)
        piece = from_pixels(tile[62:186, 94:247])
        self.assertEqual(locate(board, piece)["status"], "ambiguous")

    def test_unrelated_graphic(self):
        graphic = np.full((168, 220, 3), 235, np.uint8)
        cv.circle(graphic, (82, 90), 60, (32, 51, 193), 7)
        cv.line(graphic, (21, 139), (189, 104), (19, 94, 55), 5)
        cv.putText(graphic, "TEST", (50, 90), cv.FONT_HERSHEY_SIMPLEX, 1.5, (0, 0, 0), 3)
        self.assertEqual(locate(self.board, from_pixels(graphic))["status"], "unmatched")

    def test_solid_piece(self):
        piece = from_pixels(np.full((180, 180, 3), 127, np.uint8))
        self.assertEqual(locate(self.board, piece)["status"], "unmatched")

    def test_invalid_input(self):
        for data in (b"", b"not an image", b"\x89PNG\r\n\x1a\n"):
            with self.subTest(data=data), self.assertRaises(ValueError):
                decode(data, PIECE_LIMIT)

    def test_tiny_and_invisible_images(self):
        for shape in ((15, 90, 3), (160, 180, 4)):
            with self.subTest(shape=shape), self.assertRaises(ValueError):
                from_pixels(np.zeros(shape, np.uint8))


if __name__ == "__main__":
    unittest.main()
