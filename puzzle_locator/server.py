"""Loopback-only UI and image processing. Uploaded bytes never go to disk."""

import json
import re
from http.client import HTTPConnection, HTTPException
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Semaphore

import cv2 as cv

from .images import MAX_BYTES, decode
from .pipeline import match_photo
from .registration import register
from .samples import get_sample

HOST = "127.0.0.1"
HEALTH = {"status": "ok", "app": "puzzle-locator"}
STATIC = Path(__file__).resolve().parent / "static"
TYPES = {
    ".html": "text/html; charset=utf-8",
    ".css": "text/css; charset=utf-8",
    ".js": "text/javascript; charset=utf-8",
    ".mjs": "text/javascript; charset=utf-8",
    ".svg": "image/svg+xml",
}


class LocalServer(ThreadingHTTPServer):
    allow_reuse_address = False
    # Several browser tabs can request the entire ES module graph at once.
    # Windows rejects excess connections when the default listen queue fills.
    # Image processing remains serialized by the separate semaphore below.
    request_queue_size = 64

    def __init__(self, port):
        cv.setNumThreads(4)
        self.slot = Semaphore(1)
        super().__init__((HOST, port), Handler)


class Handler(BaseHTTPRequestHandler):
    timeout = 30

    def log_message(self, *args):
        # Do not log file names or user input.
        pass

    def _send(self, code, raw, mime):
        self.send_response(code)
        self.send_header("Content-Type", mime)
        self.send_header("Content-Length", str(len(raw)))
        self.send_header("Cache-Control", "no-store")
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("X-Frame-Options", "DENY")
        self.send_header("Cross-Origin-Resource-Policy", "same-origin")
        self.end_headers()
        self.wfile.write(raw)

    def _json(self, code, data):
        raw = json.dumps(data, ensure_ascii=False, allow_nan=False).encode()
        self._send(code, raw, "application/json; charset=utf-8")

    def _error(self, code, message):
        self._json(code, {"error": message})

    def _local(self):
        host = self.headers.get("Host")
        port = self.server.server_port
        suffix = "" if port == 80 else f":{port}"
        origin = self.headers.get("Origin")
        if host not in (f"{HOST}{suffix}", f"localhost{suffix}") or origin not in (
            None,
            f"http://{host}",
        ):
            self._error(403, "请在本机页面操作")
            return False
        return True

    def do_GET(self):
        if not self._local():
            return
        path = self.path.partition("?")[0]
        if path == "/api/health":
            return self._json(200, HEALTH)
        if path.startswith("/sample/"):
            try:
                data, mime = get_sample(path.removeprefix("/sample/"))
            except (KeyError, FileNotFoundError):
                return self._error(404, "没有找到这个示例")
            return self._send(200, data, mime)
        if path == "/":
            path = "/index.html"
        if re.fullmatch(r"/(?:[\w-]+/)*[\w.-]+\.\w+", path):
            file = (STATIC / path[1:]).resolve()
            if file.is_relative_to(STATIC) and file.suffix in TYPES and file.is_file():
                return self._send(200, file.read_bytes(), TYPES[file.suffix])
        self._error(404, "没有找到这个页面")

    def _length(self, header):
        values = self.headers.get_all(header, [])
        if len(values) != 1 or not re.fullmatch("[0-9]{1,15}", values[0]):
            raise ValueError("图片数据长度无效")
        return int(values[0])

    def _read_image(self, length):
        data = self.rfile.read(length)
        if len(data) != length:
            raise ValueError("图片传输不完整，请重试")
        return data

    def do_POST(self):
        if not self._local():
            return
        if self.path not in ("/api/locate", "/api/register"):
            return self._error(404, "未知操作")
        if self.headers.get_content_type() != "application/octet-stream":
            return self._error(415, "请发送二进制图片")
        if "Transfer-Encoding" in self.headers:
            return self._error(400, "请提供完整图片长度")
        try:
            total = self._length("Content-Length")
            first = self._length("X-Board-Bytes")
            if not 0 < first < total:
                return self._error(400, "需要两张图片")
            if max(first, total - first) > MAX_BYTES:
                return self._error(413, "单张图片不能超过 20 MB")
            # Queue before reading the body. Large SIFT pyramids stay serial.
            with self.server.slot:
                board = decode(self._read_image(first), 2050)
                other = self._read_image(total - first)
                if self.path == "/api/register":
                    result = register(board, decode(other, 2050))
                else:
                    width = float(self.headers.get("X-Cell-Width", "0"))
                    if not 0 <= width <= 16000:
                        raise ValueError("网格宽度无效")
                    use_frame = self.headers.get("X-Use-Frame") == "1"
                    result = match_photo(board, other, width, use_frame=use_frame)
            self._json(200, result)
        except ValueError as exc:
            self._error(400, str(exc))
        except (cv.error, MemoryError):
            self._error(422, "图片无法分析，请尝试缩小图片或重新拍摄")
        except TimeoutError:
            self._error(408, "传输超时，请重试")


def is_running(port):
    """Check the specific service before reusing a busy local port."""
    conn = HTTPConnection(HOST, port, timeout=2)
    try:
        conn.request("GET", "/api/health")
        reply = conn.getresponse()
        return reply.status == 200 and json.loads(reply.read(1024)) == HEALTH
    except (OSError, HTTPException, ValueError):
        return False
    finally:
        conn.close()
