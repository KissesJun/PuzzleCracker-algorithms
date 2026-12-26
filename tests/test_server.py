import json
import unittest
from concurrent.futures import ThreadPoolExecutor
from http.client import HTTPConnection
from io import BytesIO
from threading import Barrier, Thread
from unittest.mock import patch

from PIL import Image

from puzzle_locator.__main__ import main
from puzzle_locator.images import MAX_BYTES
from puzzle_locator.server import HOST, LocalServer, is_running


class ServerTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.server = LocalServer(0)
        cls.port = cls.server.server_port
        cls.thread = Thread(target=cls.server.serve_forever, daemon=True)
        cls.thread.start()

    @classmethod
    def tearDownClass(cls):
        cls.server.shutdown()
        cls.server.server_close()
        cls.thread.join()

    def request(self, path, body=None, expected=200, **headers):
        conn = HTTPConnection(HOST, self.port, timeout=15)
        try:
            conn.request("GET" if body is None else "POST", path, body, headers)
            response = conn.getresponse()
            raw = response.read()
            self.assertEqual(response.status, expected)
            if expected >= 400:
                self.assertTrue(json.loads(raw)["error"])
            return raw, response.getheader("Content-Type")
        finally:
            conn.close()

    def post(self, path, board, other, expected=200, **headers):
        options = {
            "Content-Type": "application/octet-stream",
            "X-Board-Bytes": str(len(board)),
            "Origin": f"http://{HOST}:{self.port}",
        }
        options.update(headers)
        raw, _ = self.request(path, board + other, expected, **options)
        return json.loads(raw)

    def test_loopback_and_static_files(self):
        self.assertTrue(is_running(self.port))
        self.assertEqual(self.server.server_address[0], HOST)
        _, mime = self.request("/analysis.mjs?v=1")
        self.assertIn("javascript", mime)
        for path in ("/../server.py", "/%2e%2e/analysis.mjs", "/sample/unknown"):
            self.request(path, expected=404)
        self.request("/", Host="bad.example", expected=403)

    def test_open_reuses_server(self):
        argv = ["puzzle_locator", "--open", "--port", str(self.port)]
        with patch("sys.argv", argv), patch("webbrowser.open") as launch, patch("builtins.print"):
            main()
            launch.assert_called_once_with(f"http://{HOST}:{self.port}/")

    def test_multiple_tabs_load_modules_together(self):
        paths = ["/", "/theme.js", "/app.js", "/canvas.js", "/preview.js", "/classic.css"] * 4
        ready = Barrier(len(paths), timeout=15)

        def load(path):
            ready.wait()
            body, mime = self.request(path)
            self.assertTrue(body)
            self.assertIn("text/", mime)

        with ThreadPoolExecutor(max_workers=len(paths)) as pool:
            list(pool.map(load, paths))

    def test_rgb_samples_are_exact_rectangles(self):
        board, _ = self.request("/sample/board")
        with Image.open(BytesIO(board)) as source:
            for name, x, y in (("tower", 760, 280), ("city", 416, 467), ("moon", 164, 89)):
                with self.subTest(sample=name):
                    piece, mime = self.request(f"/sample/{name}")
                    self.assertEqual(mime, "image/png")
                    with Image.open(BytesIO(piece)) as crop:
                        self.assertEqual(crop.mode, "RGB")
                        self.assertEqual(crop.size, (168, 168))
                        expected = source.crop((x - 84, y - 84, x + 84, y + 84))
                        self.assertEqual(crop.tobytes(), expected.tobytes())
                    location = self.post("/api/locate", board, piece)
                    self.assertEqual(location["status"], "found")
                    self.assertEqual(location["center"], [x, y])
                    self.assertIsNone(location["segment"])
                    self.assertEqual(len(location["outline"]), 4)
                    self.request(f"/sample/{name}-source", expected=404)

    def test_real_matches(self):
        board, _ = self.request("/sample/board")
        piece, _ = self.request("/sample/windows")
        location = self.post("/api/locate", board, piece)
        self.assertEqual(location["status"], "found")
        self.assertGreater(len(location["segment"]), 12)
        self.assertEqual(len(location["frame"]), 4)
        self.assertAlmostEqual(location["center"][0], 221, delta=4)
        self.assertAlmostEqual(location["center"][1], 371, delta=4)
        left, _ = self.request("/sample/left")
        view = self.post("/api/register", board, left)
        self.assertEqual(view["status"], "aligned")
        self.assertTrue(450 < view["outline"][1][0] < 560)

    def test_explicit_whole_photo_search_ignores_real_foreground(self):
        board, _ = self.request("/sample/board")
        photo, _ = self.request("/sample/windows")
        result = self.post("/api/locate", board, photo, **{"X-Use-Frame": "1"})
        self.assertIsNone(result["segment"])
        self.assertEqual(result["status"], "found")
        self.assertEqual(len(result["outline"]), 4)

    def test_bad_uploads(self):
        path = "/api/locate"
        self.post(path, b"x", b"y", 403, Origin="https://example.org")
        self.post(path, b"x", b"y", 415, **{"Content-Type": "text/plain"})
        self.post(path, b"x", b"y", 400)
        self.post(path, b"", b"y", 400)
        self.post(path, b"x", b"y", 400, **{"X-Board-Bytes": "-1"})
        self.post(path, b"x", b"y", 413, **{"Content-Length": str(MAX_BYTES + 2)})
