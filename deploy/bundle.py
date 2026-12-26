"""Copy a verified public snapshot instead of publishing an arbitrary directory."""

import hashlib
import json
import re
import stat
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
from browser.build import BROWSER, PACKAGE, RUNTIME_HASHES
from puzzle_locator.samples import FILES, get_sample

UI_FILES = {
    "analysis.mjs",
    "app.js",
    "canvas.js",
    "icons.js",
    "i18n.js",
    "ui-text.js",
    "panel-text.js",
    "dialog-text.js",
    "photo-text.js",
    "messages.js",
    "index.html",
    "logo.svg",
    "photos.js",
    "store.js",
    "style.css",
    "classic.css",
    "theme.js",
    "workspace.js",
    "panels.js",
    "preview.js",
    "region.js",
    "projection.js",
    "leaders.js",
}
# The public photographs in the original repository. Do not silently publish
# a personal image dropped into a fixture path.
PHOTOS = {
    "board": "ff6cd216be526ce7fd9b50bb63a2a404d6e048cc70ad457898f9deef026d0856",
    "windows": "bc0679aaafa11479e6ae8135b7bb710430c9055149a3ce58547c905f7ff00825",
    "single": "b5a5f4e311295bbf7596ad10052727dae55d7fa00fb1f53284f0ed59d74cf654",
    "corner": "dbd6b3d0bb95b5bb05f7e28a22a6a8e529f3ca05a7c6038ced76643bfca139df",
    "left": "6ddd41e80bf584eff9c2f418b1e0605c72041132ccd5d574c3a24d7f954a4325",
    "right": "35b88002ba1ae26b438b1938714cacf9150fc5b358ace8940c42f7163c847cca",
    "title": "1fc277925d354c0d79f20d3044304c6084195c626e76653561a8da00ed941b80",
}
LICENSE = "8edbf4e44cb1ff12237f9252d3b83e8c51a8053f1d0e3a8b490d3b82c0f69c9e"
SECRET = re.compile(
    rb"-----BEGIN [A-Z ]*PRIVATE KEY-----|github_pat_|gh[pousr]_[A-Za-z0-9]{30,}|"
    rb"AccountKey=|[?&]sig=|Authorization:\s*Bearer|data:image/(?:png|jpeg|webp);base64,"
    rb"|(?:password|api_key|access_token|client_secret)\s*[:=]\s*['\"][^'\"]+",
    re.IGNORECASE,
)


def sha(data):
    return hashlib.sha256(data).hexdigest()


def code_files():
    for name in UI_FILES:
        source = PACKAGE / "static" / name
        if not source.is_file():
            raise SystemExit(f"缺少公开界面源文件 {name}")
        yield name, source.read_bytes()
    for name in ("engine.js", "worker.js"):
        yield name, (BROWSER / name).read_bytes()
    solver = {
        name: (PACKAGE / name).read_text(encoding="utf-8")
        for name in (
            "__init__.py",
            "images.py",
            "matching.py",
            "registration.py",
            "pipeline.py",
            "segmentation.py",
        )
    }
    solver["runner.py"] = (BROWSER / "runner.py").read_text(encoding="utf-8")
    yield "solver.json", json.dumps(solver, ensure_ascii=False).encode()


def manifest(dist):
    from browser.build import service_worker

    expected = {}
    for name, source in code_files():
        if SECRET.search(source):
            raise SystemExit(f"{name} 含疑似凭据或内嵌图片，已停止")
        expected[name] = sha(source)
    for name, digest in PHOTOS.items():
        if sha(FILES[name].read_bytes()) != digest:
            raise SystemExit("公开样图原件已改变，拒绝上传")
    for key in (*PHOTOS, "tower", "moon", "city"):
        data, mime = get_sample(key)
        suffix = ".jpg" if mime == "image/jpeg" else ".png"
        expected[f"sample/{key}{suffix}"] = sha(data)
    runtime = dict(RUNTIME_HASHES)
    lock = (dist / "runtime/pyodide-lock.json").read_bytes()
    if sha(lock) != runtime["pyodide-lock.json"]:
        raise SystemExit("浏览器运行时清单校验失败")
    packages = json.loads(lock)["packages"]
    for name in ("numpy", "pillow", "opencv-python"):
        item = packages[name]
        runtime[item["file_name"]] = item["sha256"]
    runtime["LICENSE.txt"] = LICENSE
    expected.update({f"runtime/{name}": digest for name, digest in runtime.items()})
    worker = service_worker(expected)
    if SECRET.search(worker):
        raise SystemExit("离线缓存模块含疑似敏感内容")
    expected["service-worker.js"] = sha(worker)
    return expected


def stage(dist, site, *, pages=False):
    if not dist.is_dir():
        raise SystemExit("未找到静态目录，请先运行 python browser/build.py")
    paths = set()
    total = 0
    for folder in (dist, dist / "sample", dist / "runtime"):
        if not folder.is_dir() or folder.resolve() != folder.absolute():
            raise SystemExit("需要完整的本地构建目录，不支持链接或重定向目录")
        for file in folder.iterdir():
            if file in (dist / "sample", dist / "runtime"):
                continue
            info = file.lstat()
            if not stat.S_ISREG(info.st_mode) or file.is_symlink():
                raise SystemExit("发现预期之外的目录或链接")
            total += info.st_size
            paths.add(file.relative_to(dist).as_posix())
    cfg = Path(__file__).with_name("staticwebapp.config.json").read_bytes()
    if total + len(cfg) > 250_000_000 or len(paths) + 1 > 15_000:
        raise SystemExit("静态目录超出 Free 单环境配额")
    expected = manifest(dist)
    if paths - expected.keys():
        raise SystemExit("静态目录含未获准公开的文件，请用干净目录重新构建")
    site.mkdir()
    for name, digest in expected.items():
        if name not in paths:
            raise SystemExit(f"缺少 {name}，请重新构建")
        data = (dist / name).read_bytes()
        if sha(data) != digest:
            raise SystemExit(f"{name} 与公开构建内容不符，请重新构建")
        target = site / name
        target.parent.mkdir(exist_ok=True)
        target.write_bytes(data)
    if SECRET.search(cfg):
        raise SystemExit("Azure 配置中含疑似敏感内容")
    # Skip Jekyll and preserve hashed bytes across Windows checkouts on Pages.
    metadata = (
        {".nojekyll": b"", ".gitattributes": b"* -text\n"}
        if pages
        else {"staticwebapp.config.json": cfg}
    )
    for name, content in metadata.items():
        (site / name).write_bytes(content)
        total += len(content)
    print(f"已核对 {len(paths) + len(metadata)} 个公开文件，合计 {total / 1_000_000:.2f} MB。")
