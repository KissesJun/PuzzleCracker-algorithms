"""Run with Python Playwright and Edge against a running loopback demo or static build.

    python tests/browser_flow.py --url http://127.0.0.1:8766/

The temporary context starts empty, has no camera permissions and is discarded on exit.
"""

import argparse
import re
from pathlib import Path
from urllib.parse import urlsplit

from playwright.sync_api import Page, expect, sync_playwright

ROOT = Path(__file__).resolve().parents[1]
PHOTOS = ROOT / "puzzleCases" / "fully"
PROJECT = "夜景回归测试"
ENGINE_TIMEOUT = 300_000  # Includes the first download/initialization of the WASM runtime.


def upload(page: Page, selector: str, files):
    with page.expect_file_chooser() as event:
        page.locator(selector).click()
    event.value.set_files(files)


def wait_for_results(page: Page, count: int):
    items = page.locator("#history [data-key]")
    expect(items).to_have_count(count, timeout=ENGINE_TIMEOUT)
    expect(items.filter(has_text="定位中")).to_have_count(0, timeout=ENGINE_TIMEOUT)
    expect(page.locator("#progress")).to_be_hidden(timeout=ENGINE_TIMEOUT)
    expect(items.filter(has_text="处理失败")).to_have_count(0)
    expect(page.locator("#saved")).to_contain_text("已保存在本机")


def assert_mobile_width(page: Page):
    expect(page.locator("#map")).to_be_visible()
    widths = page.evaluate("() => [document.documentElement.scrollWidth, window.innerWidth]")
    if widths[0] > widths[1] or widths[1] != 390:
        raise AssertionError(f"Unexpected document/viewport widths: {widths}")


def exercise(page: Page, url: str):
    page.goto(url, wait_until="domcontentloaded", timeout=ENGINE_TIMEOUT)
    loc = page.locator
    wait_for_results(page, 5)
    expect(loc("#projects")).to_contain_text("东京夜景")
    expect(loc("#sidebar .subline")).to_contain_text(re.compile(r"X 760\s+Y 280"))
    print("Initial sample located", flush=True)

    # A held photograph must change only its mask, not the size or position.
    loc("#history [data-key]").nth(1).click()
    photo = loc(".preview img")
    preview = loc(".preview")
    preview.hover()
    before = photo.bounding_box()
    assert "mask" in (photo.get_attribute("style") or "")
    clipped = preview.screenshot()
    page.mouse.down()
    try:
        expect(preview).to_have_class(re.compile("show-original"))
        assert photo.bounding_box() == before
        assert preview.screenshot() != clipped
    finally:
        page.mouse.up()
    expect(preview).not_to_have_class(re.compile("show-original"))
    assert photo.bounding_box() == before
    preview.click()
    expect(loc("#dialog")).not_to_be_visible()
    loc('[data-do="detail"]').click()
    loc('[data-review="yes"]').click()
    expect(loc('[data-review="yes"]')).to_have_attribute("aria-pressed", "true")
    loc('#dialog [data-do="close"]').click()
    page.reload(wait_until="domcontentloaded")
    wait_for_results(page, 5)
    expect(loc("#sidebar .pill")).to_have_text("已核实")
    print("Cut-out, hold, release, tap and physical review passed", flush=True)

    loc("#new").click()
    # A real non-image from the repository with a misleading filename and MIME.
    invalid = {
        "name": "invalid.jpg",
        "mimeType": "image/jpeg",
        "buffer": (ROOT / "readme.md").read_bytes(),
    }
    upload(page, "#pickBoard", invalid)
    expect(loc("#formError")).to_contain_text("图片")
    upload(page, "#pickBoard", PHOTOS / "full_puzzle3.jpg")
    expect(loc("#pickBoard img")).to_be_visible()
    expect(loc("#formError")).to_be_empty()
    loc("#name").fill(PROJECT)
    loc('[data-total="500"]').click()
    expect(loc("#estimate")).to_contain_text("25 列 × 20 行")
    loc("#createForm [type=submit]").click()
    expect(loc("#projects")).to_contain_text(PROJECT)
    expect(loc("#gridConfig")).to_contain_text("500 片")
    expect(loc("#gridConfig")).to_contain_text("25 × 20")
    expect(loc("#pieceCount")).to_have_text("0")

    loc("#gridConfig").click()
    loc("#cols").fill("20")
    loc("#rows").fill("25")
    expect(loc("#gridInfo")).to_contain_text("500 格")
    loc("#gridForm [type=submit]").click()
    expect(loc("#gridConfig")).to_contain_text("20 × 25")
    loc("#grid").click()
    expect(loc("#grid")).to_have_attribute("aria-pressed", "false")
    loc("#grid").click()
    expect(loc("#grid")).to_have_attribute("aria-pressed", "true")
    print("Invalid image rejected, board uploaded, preset and manual grid saved", flush=True)

    upload(
        page,
        '[data-do="upload"]',
        [
            PHOTOS / "full_puzzle3_corner_part.jpg",
            ROOT / "testCases" / "case1_avatar" / "main_image.jpg",
            ROOT / "readme" / "input.jpg",
        ],
    )
    wait_for_results(page, 3)
    expect(loc("#rates")).to_contain_text("2 / 3")
    expect(loc("#sidebar .where strong")).to_have_text(["24", "1"])
    loc('[data-do="focus"]').click()
    expect(loc("#zoom")).to_have_text("300%")
    loc("#fit").click()
    expect(loc("#zoom")).to_have_text("100%")
    items = loc("#history [data-key]")
    items.nth(1).click()
    expect(loc("#sidebar")).to_contain_text("未找到可靠位置")
    items.nth(2).click()
    expect(loc("#sidebar .where strong")).to_have_text(["14", "5"])
    expect(loc("#history .chosen")).to_contain_text("拼片 03")
    loc("#stats").click()
    expect(loc("#dialog .summary")).to_contain_text("67%")
    expect(loc("#dialog .summary")).to_contain_text("2 / 3")
    loc('#dialog [data-do="close"]').click()
    page.reload(wait_until="domcontentloaded")
    wait_for_results(page, 3)
    expect(loc("#history .chosen")).to_contain_text("拼片 03")
    expect(loc("#gridConfig")).to_contain_text("20 × 25")
    expect(loc("#sidebar .preview img")).to_have_attribute("alt", "input.jpg")
    expect(loc("#sidebar .where strong")).to_have_text(["14", "5"])
    print("Batch, negative case, zoom, statistics and history after reload passed", flush=True)

    page.set_viewport_size({"width": 390, "height": 844})
    assert_mobile_width(page)
    loc("#projects").click()
    loc("[data-project]").filter(has_text="东京夜景").click()
    wait_for_results(page, 5)
    expect(loc("#projects")).to_contain_text("东京夜景")
    loc("#views").click()
    loc('[data-do="supplement"]').click()
    expect(loc("#viewCount")).to_have_text("3", timeout=ENGINE_TIMEOUT)
    expect(loc("#sidebar .preview img")).to_have_attribute(
        "alt", "蓝色单片", timeout=ENGINE_TIMEOUT
    )
    wait_for_results(page, 5)
    expect(loc("#sidebar .where strong")).to_have_text(["11", "38"])
    expect(loc("#sidebar .pill")).to_have_text("建议复核")
    expect(loc("#sidebar .subline")).to_contain_text(re.compile(r"X 93[89]\s+Y 28[56]"))
    assert_mobile_width(page)
    loc("#stats").click()
    expect(loc("#dialog .report")).to_have_count(3)
    expect(loc("#dialog .report").filter(has_text="未对齐")).to_have_count(0)
    expect(loc("#dialog .summary")).to_contain_text("5 / 5")
    loc('#dialog [data-do="close"]').click()
    loc("#projects").click()
    loc("[data-project]").filter(has_text=PROJECT).click()
    wait_for_results(page, 3)
    expect(loc("#history .chosen")).to_contain_text("拼片 03")
    expect(loc("#viewCount")).to_have_text("1")
    assert_mobile_width(page)
    print(
        "390px layout, project switching, extra views, blue piece and statistics passed", flush=True
    )


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--url", default="http://127.0.0.1:8766/")
    url = parser.parse_args().url
    parsed = urlsplit(url)
    if parsed.scheme not in {"http", "https"} or parsed.hostname not in {
        "127.0.0.1",
        "localhost",
        "::1",
    }:
        parser.error("Use the loopback URL of a local demo.")
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(channel="msedge", headless=True)
        context = browser.new_context(viewport={"width": 1440, "height": 950}, locale="zh-CN")
        page = context.new_page()
        errors = []
        page.on("pageerror", lambda error: errors.append(str(error)))
        try:
            exercise(page, url)
        finally:
            context.close()
            browser.close()
            for message in errors:
                print(f"pageerror: {message}")
        if errors:
            raise AssertionError(f"{len(errors)} unhandled page error(s)")
        print("PASS: no unhandled page errors")


if __name__ == "__main__":
    main()
