# Puzzle Cracker · Jigsaw Puzzle Piece Finder

**English** · [简体中文](README.zh-CN.md "拼图破解器") · [日本語](README.ja.md "パズルクラッカー")

**Puzzle Cracker finds where a loose jigsaw piece belongs.** Give it a picture of the finished puzzle and a photo of one piece. It marks the matching area, estimates the row and column, and shows how far to rotate the piece. The web app runs on your phone or computer without an account.

**[Try the live demo](https://kissesjun.github.io/PuzzleCracker-algorithms/)** · [Azure mirror](https://delightful-tree-0d95ea51e.3.azurestaticapps.net/) · [Run locally](#run-locally)

![Puzzle Cracker locating Tokyo Tower at row 11, column 31 on a 1,000-piece jigsaw, with five pieces in history](readme/screenshots/jigsaw-piece-finder-en.jpg)

In the **Tokyo Night** demo, Piece 01 is a rectangular crop of Tokyo Tower. Its center falls in **row 11, column 31**. Select **Piece 02** in **History** to try a photo of a physical piece. Use the globe next to the palette to switch between English, Japanese and Chinese.

## How do I find a puzzle piece from a photo?

1. Choose **New puzzle** and take or select a straight-on photo of the box artwork. Crop out the packaging and table.
2. Enter the piece count. For a landscape puzzle, the starting grid is **25 columns × 20 rows** for 500 pieces or **40 × 25** for 1,000. Tap the piece count to correct the grid. Row 1, column 1 is the top-left corner.
3. Choose **Camera** or **Add pieces**. Use one piece per photo, with a plain background and a little space around the edges. You can select several files at once.
4. Tap a piece to highlight its position. Open **Details** for the center coordinates, rotation and evidence from each reference photo.

When the background is unclear, the app searches the whole photo. **Set area** limits the search to a rectangle you draw. **Undo cutout** keeps the complete photo or selected rectangle.

| Detected outline | Original (hold 0.2 s) |
| :---: | :---: |
| <img src="readme/screenshots/mobile-piece-en.jpg" width="245" alt="Phone view of the cutout of Piece 02 at row 14, column 9"> | <img src="readme/screenshots/mobile-original-en.jpg" width="245" alt="Original photo of Piece 02 at the same scale while held"> |

## Can I use several reference photos?

Yes. Under **Photos**, choose **Add photo** to add a close-up or another shot with different lighting. Include enough shared detail to align it with the full picture. Colored outlines and lines show where each photo fits. Unaligned photos stay in the list and do not contribute to a match.

![Two overlapping reference photos mapped onto the same puzzle, with lines connecting each area to its thumbnail](readme/screenshots/reference-photos-en.jpg)

Try **Piece 05**. The full image alone lacks enough detail, but the right-hand photo suggests **row 11, column 38**. Select **Main only** to compare the two views.

## What does the match score mean?

The score out of 100 combines image similarity, local feature matches, alignment quality and agreement across photos. **A score of 86 does not mean an 86% chance of being correct.** Use **Details** to confirm or reject a placement. **Stats** separates the share of pieces with a match from the accuracy of placements you checked.

Repeated patterns, glare and plain sky can leave several plausible locations or none. Try a closer reference photo that includes distinctive nearby details.

## Do my photos leave my device?

The hosted app processes photos in a browser worker using OpenCV and WebAssembly. The Windows version sends them only to a Python service on your own computer. Photos and outlines live in IndexedDB. Project history, grid settings, language and color preferences use localStorage.

- Keep using the **same browser and site**. GitHub Pages, Azure and localhost each have separate histories. Clearing site data removes them.
- The first web visit loads about 30 MB. After caching completes, supported browsers can reopen the app offline.
- JPEG, PNG and WebP files can be up to 20 MB and 32 megapixels each. HEIC works when the browser can decode it.

## How matching works

[The matcher](puzzle_locator/matching.py) uses SIFT and RANSAC to estimate scale, position and rotation, then compares the piece against the full image using normalized correlation. [Photo registration](puzzle_locator/registration.py) maps each extra view into the main image. [The browser](puzzle_locator/static/analysis.mjs) groups nearby candidates and withholds a single recommendation when strong matches conflict.

### Reproducible benchmark

The [single-image benchmark](tests/benchmark.py) generates rotated, resized and relit cutouts from a 1,000 × 684 reference image. A correct center must fall within 5 pixels. These results apply to the test images. Lighting, focus and pattern detail affect performance on real photos.

| Test set | Result with Python 3.12.10 and OpenCV 4.14.0 |
| --- | --- |
| 18 cutouts with known centers | 15 correct, 3 unplaced, 0 misplaced |
| 9 unrelated cutouts | 9 rejected, 0 false matches |
| Center error for the 15 placements | 0.21 px mean, 0.71 px maximum |

All three misses came from the same patch of plain sky at different crop sizes. Run `python tests/benchmark.py --json` to inspect each case.

## Run locally

On Windows, install Python 3.11 or later, [download the source ZIP](https://github.com/KissesJun/PuzzleCracker-algorithms/archive/refs/heads/master.zip) and extract it. Double-click [start.bat](start.bat) in the extracted folder. It installs any missing dependencies in a project environment and opens [the local app](http://127.0.0.1:8766/).

For a manual setup, run these commands from the repository root in a Python virtual environment.

```sh
python -m pip install -r requirements.txt
python -m puzzle_locator --open
```

The full test suite also requires Node.js 22.7 or later and Microsoft Edge. Keep the local app running and open another terminal in the same environment. The static build checks the web bundle without publishing it.

```sh
python -m pip install playwright
python tests/check.py --static --ui http://127.0.0.1:8766/
```

[Browser build (Chinese)](browser/README.md) · [Azure deployment (Chinese)](deploy/README.md) · [Regression tests](tests/)

<details>
<summary>Original AKAZE command-line example</summary>

The original [Plan A script](PlanA_search_feature/AKAZE_method.py) draws feature matches between two images. From the repository root with OpenCV 4.x, create a new output directory and run it.

```sh
mkdir legacy-results
python PlanA_search_feature/AKAZE_method.py puzzleCases/fully/full_puzzle3.jpg puzzleCases/fully/full_puzzle3_corner_part.jpg legacy-results 0.78
```

[Original panorama](readme/full_combine.jpg) · [Piece photo](readme/input.jpg) · [Match lines](readme/output.jpg) · [Alignment](readme/mapping_example.jpg)

</details>
