"""Start the puzzle workbench with python -m puzzle_locator [--open]."""

import argparse
import webbrowser

from .server import HOST, LocalServer, is_running


def main():
    parser = argparse.ArgumentParser(description="本机拼图定位工作台")
    parser.add_argument("--port", type=int, default=8766, help="本机端口，默认 8766")
    parser.add_argument("--open", action="store_true", help="自动打开浏览器")
    args = parser.parse_args()
    if not 1 <= args.port <= 65535:
        parser.error("端口应在 1 至 65535 之间")
    url = f"http://{HOST}:{args.port}/"
    try:
        server = LocalServer(args.port)
    except OSError:
        if args.open and is_running(args.port):
            print(f"正在使用已启动的服务 {url}")
            webbrowser.open(url)
            return
        parser.error(f"无法使用端口 {args.port}，请用 --port 指定其他端口")

    with server:
        print(f"拼图定位工作台 {url}  按 Ctrl+C 停止服务", flush=True)
        if args.open:
            webbrowser.open(url)
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            pass


if __name__ == "__main__":
    main()
