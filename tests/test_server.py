import json
import unittest
from http.client import HTTPConnection
from threading import Thread
from unittest.mock import patch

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

    def test_real_matches(self):
        board, _ = self.request("/sample/board")
        piece, mime = self.request("/sample/tower")
        self.assertEqual(mime, "image/png")
        location = self.post("/api/locate", board, piece)
        self.assertEqual(location["status"], "found")
        self.assertAlmostEqual(location["center"][0], 760, delta=1)
        self.assertAlmostEqual(location["center"][1], 280, delta=1)
        left, _ = self.request("/sample/left")
        view = self.post("/api/register", board, left)
        self.assertEqual(view["status"], "aligned")
        self.assertTrue(450 < view["outline"][1][0] < 560)

    def test_bad_uploads(self):
        path = "/api/locate"
        self.post(path, b"x", b"y", 403, Origin="https://example.org")
        self.post(path, b"x", b"y", 415, **{"Content-Type": "text/plain"})
        self.post(path, b"x", b"y", 400)
        self.post(path, b"", b"y", 400)
        self.post(path, b"x", b"y", 400, **{"X-Board-Bytes": "-1"})
        self.post(path, b"x", b"y", 413, **{"Content-Length": str(MAX_BYTES + 2)})
