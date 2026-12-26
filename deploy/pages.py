"""Create a verified GitHub Pages snapshot in a new directory, without publishing."""

import argparse
from pathlib import Path

from bundle import ROOT, stage


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("snapshot", type=Path, help="要新建的输出目录")
    parser.add_argument("--dist", type=Path, default=ROOT / "dist")
    args = parser.parse_args()
    dest = args.snapshot.resolve()
    if dest.exists() or dest.is_relative_to(args.dist.resolve()):
        parser.error("请指定 dist 之外尚未使用的目录。")
    stage(args.dist, dest, pages=True)
    print(f"已生成 GitHub Pages 本机快照 {dest}。未上传。")


if __name__ == "__main__":
    main()
