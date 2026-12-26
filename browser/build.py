"""Build a self-contained static client. No photos are sent to an API."""

import base64
import hashlib
import json
import shutil
import sys
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from urllib.request import urlopen

BROWSER = Path(__file__).resolve().parent
ROOT = BROWSER.parent
PACKAGE = ROOT / "puzzle_locator"
DIST = ROOT / "dist"
RUNTIME = DIST / "runtime"
sys.path.insert(0, str(ROOT))
from puzzle_locator.samples import FILES, get_sample

VERSION = "0.29.4"
BASE = f"https://cdn.jsdelivr.net/pyodide/v{VERSION}/full/"
# Pin both the runtime and the lockfile that carries the package checksums.
RUNTIME_HASHES = {
    "pyodide-lock.json": "14d2c2dba101277999e17135e653d8f15389ad1437f53eae213bf0c3cdff723d",
    "pyodide.mjs": "8fdfed5eaf81bde14bcdeaeea11f2672675b2362248f8537446b6fda5e4a4751",
    "pyodide.asm.js": "fe75e97ef2c7a10c41f23b96344c553c7c1c62821bb206080dbb24941c06d5f3",
    "pyodide.asm.wasm": "10090fe41e019ae669d512e1f747021a8db2aaab0f6dd6f85fa9368c55d681e3",
    "python_stdlib.zip": "92cb24faa546818f3ef4050fd5bd2b6487bd2042efed2113af141d035f30efb4",
}
LICENSES = {
    f"pyodide/pyodide/{VERSION}": "1f256ecad192880510e84ad60474eab7589218784b9a50bc7ceee34c2b91f1d5",
    "python/cpython/v3.13.2": "78b12c3a81360b357002334f0e70ea0e92eebf7a9b358805c03c48484945f3bb",
}


def fetch(url, checksum):
    with urlopen(url, timeout=90) as response:
        data = response.read()
    if hashlib.sha256(data).hexdigest() != checksum:
        raise ValueError(f"Unexpected SHA-256 for {url}")
    return data


def install(name, checksum):
    path = RUNTIME / name
    if not path.exists() or hashlib.sha256(path.read_bytes()).hexdigest() != checksum:
        path.write_bytes(fetch(BASE + name, checksum))
    return path


def install_runtime():
    RUNTIME.mkdir(exist_ok=True)
    files = dict(RUNTIME_HASHES)
    lockfile = install("pyodide-lock.json", files.pop("pyodide-lock.json"))
    packages = json.loads(lockfile.read_bytes())["packages"]
    for name in ("opencv-python", "numpy", "pillow"):
        package = packages[name]
        files[package["file_name"]] = package["sha256"]
    with ThreadPoolExecutor(max_workers=4) as pool:
        list(pool.map(install, files, files.values()))
    notices = RUNTIME / "LICENSE.txt"
    if not notices.exists():
        parts = []
        for source, checksum in LICENSES.items():
            repo, tag = source.rsplit("/", 1)
            parts.append(f"Source: https://github.com/{repo}/tree/{tag}".encode())
            parts.append(fetch(f"https://raw.githubusercontent.com/{source}/LICENSE", checksum))
        notices.write_bytes(b"\n\n".join(parts))


def service_worker(files: dict[str, str]) -> bytes:
    """Make the cache name and integrity metadata reproducible for deployment checks."""
    script = (BROWSER / "service-worker.js").read_bytes()
    integrity = {
        path: "sha256-" + base64.b64encode(bytes.fromhex(digest)).decode()
        for path, digest in files.items()
    }
    manifest = json.dumps(integrity, sort_keys=True, indent=2).encode()
    version = hashlib.sha256(manifest + script).hexdigest()[:20]
    return (
        f"const VERSION = '{version}';\n".encode() + b"const FILES = " + manifest + b";\n" + script
    )


def build():
    shutil.copytree(PACKAGE / "static", DIST, dirs_exist_ok=True)
    for name in ("engine.js", "worker.js"):
        shutil.copyfile(BROWSER / name, DIST / name)
    sources = {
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
    sources["runner.py"] = (BROWSER / "runner.py").read_text(encoding="utf-8")
    (DIST / "solver.json").write_text(json.dumps(sources, ensure_ascii=False), encoding="utf-8")
    samples = DIST / "sample"
    samples.mkdir(exist_ok=True)
    # Only remove the two obsolete generated files if they are unchanged.
    for name, digest in {
        "tower-source.jpg": "aaeef30064f76fb5f9005f8d157e72618d96e50a1e6edbf1af3345a1ef5649e5",
        "city-source.jpg": "f214f97bd55d7b48a2a6b7f4aeea335a48f6108ab1610c1fc237d02f8bb9914b",
    }.items():
        path = samples / name
        if (
            path.is_file()
            and not path.is_symlink()
            and hashlib.sha256(path.read_bytes()).hexdigest() == digest
        ):
            path.unlink()
    for name in (*FILES, "tower", "moon", "city"):
        data, mime = get_sample(name)
        ext = ".png" if mime == "image/png" else ".jpg"
        (samples / (name + ext)).write_bytes(data)
    install_runtime()
    files = {
        p.relative_to(DIST).as_posix(): hashlib.sha256(p.read_bytes()).hexdigest()
        for p in DIST.rglob("*")
        if p.is_file() and p.name != "service-worker.js"
    }
    (DIST / "service-worker.js").write_bytes(service_worker(files))
    print(f"Browser client ready: {DIST}")


if __name__ == "__main__":
    build()
