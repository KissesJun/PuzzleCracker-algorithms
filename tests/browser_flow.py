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


def check_appearance(page: Page, width: int):
    """Recolor the classic controls without changing the puzzle or the photographs."""
    loc = page.locator
    toggle = loc("#appearance")
    picker = loc("#colorPicker")
    default, teal, custom = "#215995", "#15766f", "#7c3982"
    paint = {}
    selected = loc("#history .chosen").get_attribute("data-key")
    history = loc("#history [data-key]").all_text_contents()
    result = loc("#sidebar .where, #sidebar .subline, #sidebar .scores").all_text_contents()
    assert selected and len(history) == 5 and len(result) == 3

    def photo_hashes():
        # Reload creates new blob URLs. Compare the original bytes of all five photos.
        return loc("#history .thumb img").evaluate_all(
            """images => Promise.all(images.map(async img => {
                if (!img.src.startsWith('blob:')) throw Error('Expected a local image');
                const bytes = await (await fetch(img.src)).arrayBuffer();
                return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', bytes)));
            }))"""
        )

    originals = photo_hashes()

    def verify(color, zoomed=True):
        expect(loc("html")).to_have_attribute("data-theme", "classic")
        expect(loc("html")).to_have_attribute("data-color", color)
        expect(toggle).to_be_visible()
        expect(toggle).to_have_attribute("aria-label", "修改颜色")
        expect(toggle).to_be_in_viewport()
        if zoomed:
            expect(loc("#zoom")).to_have_text("300%")
        expect(loc("#history .chosen")).to_have_attribute("data-key", selected)
        expect(loc("#sidebar .preview img")).to_have_attribute("alt", "蓝色单片")
        source = loc("#history .chosen .thumb img").get_attribute("src")
        expect(loc("#sidebar .preview img")).to_have_attribute("src", source)
        expect(loc("#history .thumb img")).to_have_count(5)
        assert photo_hashes() == originals
        # A global hue filter would recolor the board and invalidate visual comparisons.
        filters = loc("#map, #sidebar .preview img, #history .thumb img").evaluate_all(
            """nodes => nodes.flatMap(node => {
                const filters = [];
                for (; node; node = node.parentElement) filters.push(getComputedStyle(node).filter);
                return filters;
            })"""
        )
        assert not any("hue-rotate" in value for value in filters), filters
        expect(loc("#pieceCount")).to_have_text("5")
        expect(loc("#viewCount")).to_have_text("3")
        expect(loc("#rates")).to_contain_text("5 / 5")
        expect(loc("#history [data-key]")).to_have_text(history)
        expect(loc("#sidebar .where, #sidebar .subline, #sidebar .scores")).to_have_text(result)
        content, viewport = page.evaluate(
            "() => [document.documentElement.scrollWidth, innerWidth]"
        )
        assert content <= viewport == width, (color, content, viewport)
        primary = loc("#sidebar .primary")
        expect(primary).to_have_css("box-shadow", re.compile("inset"))
        expect(loc(".toolbar")).to_have_css("background-image", re.compile("repeating-linear-gradient"))
        gradient = primary.evaluate("el => getComputedStyle(el).backgroundImage")
        assert "linear-gradient(" in gradient, gradient
        assert paint.setdefault(color, gradient) == gradient, color
        assert len(set(paint.values())) == len(paint), "The button paint did not change"
        for selector, limit in ((".card", 12), (".primary", 8)):
            page.wait_for_function(
                """([selector, limit]) => {
                    const items = [...document.querySelectorAll(selector)]
                        .filter(el => el.getClientRects().length);
                    return items.length > 0 && items.every(el => {
                        const css = getComputedStyle(el);
                        return ['TopLeft', 'TopRight', 'BottomLeft', 'BottomRight'].every(corner =>
                            css['border' + corner + 'Radius'].split(' ').every(value =>
                                value.endsWith('px') && parseFloat(value) <= limit));
                    });
                }""",
                arg=[selector, limit],
                timeout=5000,
            )

    def open_picker():
        toggle.click()
        expect(picker).to_be_visible()
        bounds = picker.bounding_box()
        assert 0 <= bounds["x"] and bounds["x"] + bounds["width"] <= width, bounds

    def focus():
        loc('[data-do="focus"]').click()
        expect(loc("#zoom")).to_have_text("300%")

    def reload_color(color):
        expect(picker).to_be_hidden()
        verify(color)
        page.reload(wait_until="domcontentloaded")
        wait_for_results(page, 5)
        toggle.scroll_into_view_if_needed()
        verify(color, zoomed=False)

    # Selecting piece 05 scrolls the history into view on short displays.
    page.mouse.move(0, 0)
    toggle.scroll_into_view_if_needed()
    verify(default, zoomed=False)
    focus()
    open_picker()
    picker.locator(f'button[data-color="{teal}"]').click()
    verify(teal)
    page.keyboard.press("Escape")
    reload_color(teal)

    focus()
    open_picker()
    field = loc("#customColor")
    expect(field).to_have_attribute("type", "color")
    field.evaluate(
        """(input, value) => {
            input.value = value;
            input.dispatchEvent(new Event('input', {bubbles: true}));
            input.dispatchEvent(new Event('change', {bubbles: true}));
        }""",
        custom,
    )
    verify(custom)
    loc("#doneColor").click()
    reload_color(custom)

    focus()
    open_picker()
    page.mouse.click(2, 2)
    expect(picker).to_be_hidden()
    verify(custom)
    open_picker()
    loc("#resetColor").click()
    verify(default)
    loc("#doneColor").click()
    reload_color(default)
    print(f"Color picker, persistence, material and matching state passed at {width}px", flush=True)


def assert_full_frame(page: Page):
    preview = page.locator("#sidebar .preview")
    photo = preview.locator("img")
    thumb = page.locator("#history .chosen .thumb img")
    expect(page.locator("#sidebar .pressHint")).to_contain_text("使用整张照片搜索")
    expect(thumb).to_have_attribute("src", re.compile(r"^blob:"))
    source = thumb.get_attribute("src")

    def check_display():
        expect(photo).to_have_attribute("src", source)
        expect(photo).to_have_css("mask-image", "none")
        expect(photo).to_have_css("clip-path", "none")
        expect(photo).to_have_css("object-fit", "contain")

    check_display()
    # Even without a CSS mask, a source PNG could already be cut into a jigsaw.
    # Check every pixel in these small fixtures, including the corners.
    opaque = photo.evaluate(
        """async img => {
            await img.decode();
            const canvas = document.createElement('canvas');
            canvas.width = img.naturalWidth;
            canvas.height = img.naturalHeight;
            const ctx = canvas.getContext('2d');
            ctx.drawImage(img, 0, 0);
            const {data} = ctx.getImageData(0, 0, canvas.width, canvas.height);
            for (let i = 3; i < data.length; i += 4) if (data[i] !== 255) return false;
            return true;
        }"""
    )
    assert opaque, "The full-frame source contains transparent pixels"
    preview.hover()
    before = photo.bounding_box()
    page.mouse.down()
    try:
        # A plain rectangle need not enter a special UI state. Hold beyond
        # the 300 ms gesture threshold and verify that nothing is masked.
        page.wait_for_timeout(450)
        check_display()
        assert photo.bounding_box() == before
    finally:
        page.mouse.up()
    check_display()
    expect(page.locator("#dialog")).not_to_be_visible()


def check_rectangular_samples(page: Page):
    items = page.locator("#history [data-key]")
    for index, name in [(0, "东京铁塔"), (2, "街区灯火")]:
        items.nth(index).click()
        expect(page.locator("#sidebar .preview img")).to_have_attribute("alt", name)
        assert_full_frame(page)


def assert_center(page: Page, x: int, y: int, tolerance: int):
    # Different camera perspectives can move the fused center a pixel or two.
    location = page.locator("#sidebar .subline")
    expect(location).to_be_visible()
    text = location.inner_text()
    match = re.search(r"X (\d+)\s+Y (\d+)", text)
    assert match, text
    px, py = map(int, match.groups())
    assert abs(px - x) <= tolerance and abs(py - y) <= tolerance, text


def check_demo_views(page: Page):
    loc = page.locator
    expect(loc("#viewCount")).to_have_text("3")
    expect(loc("#rates")).to_contain_text("5 / 5")
    loc("#views").click()
    views = loc("#sidebar [data-view]")
    expect(views).to_have_count(3)
    expect(views.first).to_contain_text("主图")
    expect(views.filter(has_text="覆盖约")).to_have_count(2)
    expect(loc("svg.view-leaders")).to_be_visible()
    leaders = loc("svg.view-leaders g[data-view] > path")
    expect(leaders.nth(1)).to_be_attached()
    # Move the left photograph out of the visible area. No marker or leader for it
    # should linger at the edge of the visible right-hand photo.
    for _ in range(4):
        loc("#more").click()
    rect = loc("#map").bounding_box()
    y = rect["y"] + rect["height"] * 0.66
    page.mouse.move(rect["x"] + rect["width"] * 0.9, y)
    page.mouse.down()
    page.mouse.move(rect["x"] + rect["width"] * 0.1, y, steps=5)
    page.mouse.up()
    expect(leaders).to_have_count(1)
    expect(loc("svg.view-leaders g[data-view]")).to_have_attribute(
        "data-view", views.nth(2).get_attribute("data-view")
    )
    loc("#fit").click()
    expect(leaders).to_have_count(2)
    # Toggle each actual photo, then restore both projected footprints.
    for index in (1, 2):
        view_id = views.nth(index).get_attribute("data-view")
        views.nth(index).locator("img").click()
        expect(leaders).to_have_count(1)
        expect(loc("svg.view-leaders g[data-view]")).to_have_attribute("data-view", view_id)
        expect(loc("#sidebar .viewRow.chosen")).to_have_count(1)
        views.first.locator("img").click()
        expect(leaders.nth(1)).to_be_attached()
    loc("#history [data-key]").nth(4).click()
    expect(loc("#sidebar .preview img")).to_have_attribute("alt", "蓝色单片")
    expect(loc("#overlayInfo")).to_be_visible()
    expect(loc("#overlayInfo")).to_contain_text("右侧实拍")
    expect(loc("#sidebar .where strong")).to_have_text(["11", "38"])
    assert_center(page, 939, 286, 2)


def check_overlay_pixels(page: Page):
    """Compare interior pixels away from labels, outlines, controls and grid borders."""
    canvas = page.locator("#map")
    toggle = page.locator("#overlayInfo")
    sample_js = """canvas => {
        const ctx = canvas.getContext('2d');
        const {width:w, height:h} = canvas;
        const k = Math.min(w / 1000, h / 684);
        return [0.19, 0.81].map(x => {
            const u = Math.round(w / 2 + (x - 0.5) * k * 1000);
            const v = Math.round(h / 2 + k * 180);
            const data = ctx.getImageData(u-14, v-14, 28, 28).data;
            return Array.from(data).filter((_, i) => i % 4 !== 3);
        });
    }"""
    for index, name, side in ((0, "右侧实拍", 1), (1, "左侧实拍", 0)):
        page.locator("#history [data-key]").nth(index).click()
        expect(toggle).to_contain_text(name)
        toggle.click()
        expect(toggle).to_have_attribute("aria-pressed", "false")
        original = canvas.evaluate(sample_js)
        toggle.click()
        expect(toggle).to_have_attribute("aria-pressed", "true")
        # Image.decode and the next canvas draw can finish after render().
        page.wait_for_function(
            """([baseline, index]) => {
                const data = ("""
            + sample_js
            + """)(document.querySelector('#map'))[index];
                return data.reduce((s, x, i) => s + Math.abs(x - baseline[i]), 0) > data.length;
            }""",
            arg=[original[side], side],
        )
        projected = canvas.evaluate(sample_js)
        assert projected[1 - side] == original[1 - side], "Unrelated side was altered"


def check_cutout_toggle(page: Page):
    button = page.locator('[data-do="cutout"]')
    photo = page.locator("#sidebar .preview img")
    expect(button).to_have_text("取消抠图")
    button.click()
    for refresh in (False, True):
        if refresh:
            page.reload(wait_until="domcontentloaded")
        wait_for_results(page, 5)
        expect(photo).to_have_attribute("alt", "实拍窗格")
        expect(button).to_have_text("自动抠图")
        expect(page.locator("#sidebar .pressHint")).to_contain_text("使用整张照片搜索")
        expect(photo).to_have_css("mask-image", "none")
        original = page.locator("#history .chosen .thumb img").get_attribute("src")
        expect(photo).to_have_attribute("src", original)
    button.click()
    wait_for_results(page, 5)
    expect(button).to_have_text("取消抠图")
    expect(photo).to_have_css("mask-image", re.compile(r"data:image/svg\+xml"))


def remove_demo_views(page: Page):
    loc = page.locator
    loc("#views").click()
    for remaining in (2, 1):
        loc("#sidebar [data-remove]").last.click()
        loc("#confirm").click()
        expect(loc("#viewCount")).to_have_text(str(remaining))
        # Removal can have no analysis jobs. Check the committed state before reload.
        page.wait_for_function(
            """count => {
              const {state} = JSON.parse(localStorage.getItem('puzzle-locator.workspace'));
              return state.projects.find(p => p.id === state.active).views.length === count;
            }""",
            arg=remaining,
        )
    page.reload(wait_until="domcontentloaded")
    wait_for_results(page, 5)
    expect(loc("#viewCount")).to_have_text("1")
    loc("#views").click()
    expect(loc("#sidebar [data-view]")).to_have_count(1)
    expect(loc('[data-do="supplement"]')).to_be_visible()


def exercise(page: Page, url: str):
    page.goto(url, wait_until="domcontentloaded", timeout=ENGINE_TIMEOUT)
    loc = page.locator
    expect(loc("#viewCount")).to_have_text("3", timeout=ENGINE_TIMEOUT)
    wait_for_results(page, 5)
    expect(loc("#projects")).to_contain_text("东京夜景")
    assert_center(page, 760, 280, 1)
    check_demo_views(page)
    check_appearance(page, 1440)
    check_overlay_pixels(page)
    check_rectangular_samples(page)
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
    check_cutout_toggle(page)
    loc('[data-do="detail"]').click()
    loc('[data-review="yes"]').click()
    expect(loc('[data-review="yes"]')).to_have_attribute("aria-pressed", "true")
    loc('#dialog [data-do="close"]').click()
    page.reload(wait_until="domcontentloaded")
    wait_for_results(page, 5)
    expect(loc("#sidebar .pill")).to_have_text("已核实")
    check_rectangular_samples(page)
    print("Cut-out, hold, release, tap and physical review passed", flush=True)

    # The real corner crop has a busy background. The whole rectangle is
    # searched unless the user deliberately limits the query.
    loc("#history [data-key]").nth(3).click()
    expect(loc(".pressHint")).to_contain_text("使用整张照片搜索")
    loc('[data-do="region"]').click()
    loc(".region-editor summary").click()
    fields = loc(".region-numbers input")
    for i, value in enumerate([10, 12, 60, 64]):
        fields.nth(i).fill(str(value))
    expect(loc(".region-controls output")).to_contain_text("60 × 64")
    loc('[data-region="apply"]').click()
    wait_for_results(page, 5)
    expect(loc(".pressHint")).to_contain_text("按整框搜索")
    assert_center(page, 40, 632, 2)
    page.reload(wait_until="domcontentloaded")
    wait_for_results(page, 5)
    loc('[data-do="region"]').click()
    expect(loc(".region-controls output")).to_contain_text("60 × 64")
    loc('[data-region="reset"]').click()
    loc('[data-region="apply"]').click()
    wait_for_results(page, 5)
    expect(loc(".pressHint")).to_contain_text("使用整张照片搜索")
    print("Manual selection, full-frame fallback, persistence and reset passed", flush=True)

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
    assert_full_frame(page)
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
    check_rectangular_samples(page)
    check_demo_views(page)
    check_appearance(page, 390)
    assert_mobile_width(page)
    print("Full frames and view projections passed on desktop and at 390px", flush=True)
    remove_demo_views(page)
    loc('[data-do="supplement"]').click()
    expect(loc("#viewCount")).to_have_text("3", timeout=ENGINE_TIMEOUT)
    expect(loc("#sidebar .preview img")).to_have_attribute(
        "alt", "蓝色单片", timeout=ENGINE_TIMEOUT
    )
    wait_for_results(page, 5)
    expect(loc("#sidebar .where strong")).to_have_text(["11", "38"])
    expect(loc("#sidebar .pill")).to_have_text("建议复核")
    assert_center(page, 939, 286, 2)
    expect(loc("#overlayInfo")).to_contain_text("右侧实拍")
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
