import json
import unittest
from io import BytesIO
from pathlib import Path

import cv2 as cv
import numpy as np
from PIL import Image, ImageDraw

from puzzle_locator.segmentation import segment

ROOT = Path(__file__).resolve().parents[1]


def encode(image, fmt="PNG", **options):
    buf = BytesIO()
    image.save(buf, fmt, **options)
    return buf.getvalue()


class SegmentationTests(unittest.TestCase):
    def polygon(self, data):
        result = segment(data)
        self.assertEqual(result["status"], "segmented")
        json.dumps(result, allow_nan=False)
        points = np.float32(result["outline"])
        self.assertGreaterEqual(len(points), 3)
        return points

    def test_photographed_piece_and_joined_group(self):
        cases = [
            (
                "puzzleCases/pieces2/0126 (3).JPG",
                (1500, 1727),
                0.43,
                [(720, 160), (840, 1480), (310, 1050)],
                [(350, 755), (1130, 735)],
            ),
            (
                "readme/input.jpg",
                (2810, 1816),
                0.59,
                [(675, 1670), (1450, 125), (2590, 570)],
                [(1440, 1500), (2170, 340)],
            ),
        ]
        for name, (w, h), fraction, inside, outside in cases:
            with self.subTest(image=name):
                outline = self.polygon((ROOT / name).read_bytes())
                self.assertAlmostEqual(cv.contourArea(outline) / (w * h), fraction, delta=0.035)
                for p in inside:
                    self.assertGreater(cv.pointPolygonTest(outline, p, False), 0)
                for p in outside:
                    self.assertLess(cv.pointPolygonTest(outline, p, False), 0)

    def test_alpha_ignores_rgb_and_uses_oriented_coordinates(self):
        img = Image.new("RGBA", (220, 100), (100, 100, 100, 0))
        draw = ImageDraw.Draw(img)
        draw.rectangle((20, 25, 179, 69), fill=(100, 100, 100, 255))
        exif = Image.Exif()
        exif[274] = 6
        points = self.polygon(encode(img, exif=exif))
        np.testing.assert_allclose(points.min(axis=0), [30, 20], atol=1)
        np.testing.assert_allclose(points.max(axis=0), [75, 180], atol=1)

    def test_reject_unreliable_images(self):
        img = Image.new("RGB", (320, 260), "white")
        self.assertEqual(segment(encode(img)), {"status": "original"})
        draw = ImageDraw.Draw(img)
        draw.rectangle((32, 48, 268, 215), fill="navy")
        self.assertEqual(segment(encode(img, "JPEG")), {"status": "original"})
        crop = ROOT / "puzzleCases/fully/full_puzzle3_corner_part.jpg"
        self.assertEqual(segment(crop.read_bytes()), {"status": "original"})
        self.assertEqual(segment(b"bad"), {"status": "original"})

    def test_transparency_must_reach_the_exterior(self):
        for style in ("isolated", "hole", "thin-frame", "semi-transparent"):
            with self.subTest(style=style):
                image = Image.new("RGBA", (330, 250), "blue")
                draw = ImageDraw.Draw(image)
                if style == "isolated":
                    draw.point([(0, 0), (20, 30), (12, 0)], fill=0)
                elif style == "semi-transparent":
                    draw.rectangle((0, 0, 329, 249), outline=(0, 0, 0, 100), width=40)
                else:
                    draw.ellipse((85, 30, 260, 200), fill=0)
                    if style == "thin-frame":
                        draw.rectangle((0, 0, 329, 249), outline=0, width=1)
                self.assertEqual(segment(encode(image)), {"status": "original"})

    def test_solid_sides_and_exterior_required(self):
        # Keep the same strong puzzle silhouette in each image. Only its
        # surroundings change, so a detector relying on shape alone fails.
        for style in ("plain", "gradient", "different-edge", "pattern", "frame"):
            with self.subTest(style=style):
                pixels = np.full((240, 420, 3), 204, np.uint8)
                if style == "gradient":
                    pixels[:] = np.linspace(184, 224, 420, dtype=np.uint8)[None, :, None]
                elif style == "different-edge":
                    pixels[-18:] = 174
                elif style == "pattern":
                    pixels[::8] = 140
                elif style == "frame":
                    pixels[12:-12, 12:-12] = 152
                image = Image.fromarray(pixels)
                draw = ImageDraw.Draw(image)
                draw.rectangle((100, 66, 310, 186), fill="blue")
                draw.ellipse((165, 22, 235, 98), fill="blue")
                draw.ellipse((275, 94, 345, 156), fill=(204, 204, 204))
                expected = "segmented" if style == "plain" else "original"
                self.assertEqual(segment(encode(image))["status"], expected)

    def test_full_photo_is_not_a_piece(self):
        photo = ROOT / "puzzleCases/fully/full_puzzle3.jpg"
        self.assertEqual(segment(photo.read_bytes()), {"status": "original"})

    def test_large_jpeg_in_original_pixels(self):
        img = Image.new("RGB", (2200, 1600), "white")
        draw = ImageDraw.Draw(img)
        draw.rectangle((500, 400, 1699, 1350), fill="darkblue")
        draw.ellipse((875, 100, 1325, 550), fill="darkblue")
        draw.ellipse((1420, 650, 1830, 1060), fill="white")
        points = self.polygon(encode(img, "JPEG", quality=93))
        np.testing.assert_allclose(points.min(axis=0), [500, 100], atol=12)
        np.testing.assert_allclose(points.max(axis=0), [1700, 1350], atol=12)
        self.assertLess(cv.pointPolygonTest(points, (1530, 850), False), 0)
