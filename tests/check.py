"""Run the repeatable project checks. Optional suites require Node or Edge."""
import argparse
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]


def run(*args):
    print(">", *args, flush=True)
    subprocess.run(list(args), cwd=ROOT, check=True)


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--static", action="store_true", help="build and test the WebAssembly site")
    parser.add_argument("--ui", metavar="URL", help="check the running local workspace in Edge")
    args = parser.parse_args()
    python = sys.executable
    for folder in ("tests", "deploy"):
        run(python, "-m", "unittest", "discover", "-s", folder, "-v")
    run(python, "tests/benchmark.py")
    suites = [
        "tests/analysis.test.mjs", "tests/store.test.mjs",
        "tests/projection.test.mjs", "tests/i18n.test.mjs",
    ]
    if args.static:
        run(python, "browser/build.py")
        run(python, "deploy/publish.py")
        suites.append("browser/wasm.test.mjs")
    run("node", "--test", *suites)
    if args.ui:
        run(python, "tests/browser_flow.py", "--url", args.ui)


if __name__ == "__main__":
    main()
