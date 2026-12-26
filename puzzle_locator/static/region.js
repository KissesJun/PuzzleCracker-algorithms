// The drawing surface always has the aspect ratio of the oriented original.
// Only the overlay changes. No cropped or downsampled image is saved here.
const template = `
  <h2 id="region-title">框选搜索范围</h2>
  <p>在原图上拖动划框，松开后可重新画。框内是最大搜索范围，未识别到可靠轮廓时会使用整个框。</p>
  <div class="region-stage">
    <div class="region-photo">
      <img alt="未抠图的原始照片" draggable="false">
      <div class="region-box" hidden></div>
    </div>
  </div>
  <div class="region-controls">
    <output aria-live="polite"></output>
    <button type="button" class="outline" data-region="reset">恢复整图</button>
  </div>
  <details>
    <summary>精确调整像素范围</summary>
    <div class="region-numbers">
      <label>左上角 X<input type="number" name="x" min="0" inputmode="numeric"></label>
      <label>左上角 Y<input type="number" name="y" min="0" inputmode="numeric"></label>
      <label>宽度<input type="number" name="width" min="16" inputmode="numeric"></label>
      <label>高度<input type="number" name="height" min="16" inputmode="numeric"></label>
    </div>
  </details>
  <div class="region-buttons">
    <button type="button" class="outline" data-region="cancel">取消</button>
    <button type="button" class="primary" data-region="apply">确认范围</button>
  </div>`;

export function chooseRegion({ src, width, height, region }) {
  return new Promise((resolve) => {
    const dialog = document.createElement('dialog');
    dialog.className = 'region-editor';
    dialog.setAttribute('aria-labelledby', 'region-title');
    dialog.innerHTML = template;
    const find = (selector) => dialog.querySelector(selector);
    const photo = find('.region-photo');
    const box = find('.region-box');
    const output = find('output');
    const apply = find('[data-region=apply]');
    const fields = [...dialog.querySelectorAll('input')];
    const full = { x: 0, y: 0, width, height };
    let selection = region ?? null;
    let drag = null;
    let result;

    function display(rect, updateFields = true) {
      selection = rect;
      const current = rect ?? full;
      const { x, y, width: w, height: h } = current;
      const valid =
        [x, y, w, h].every(Number.isSafeInteger) &&
        x >= 0 &&
        y >= 0 &&
        w >= 16 &&
        h >= 16 &&
        x + w <= width &&
        y + h <= height;
      if (updateFields) {
        for (const field of fields) field.value = current[field.name];
      }
      apply.disabled = !valid || !!drag;
      output.classList.toggle('invalid', !valid);
      output.textContent = valid
        ? `${rect ? '框选' : '整图'} · ${w} × ${h} 像素`
        : '宽高至少 16 像素，坐标须为整数且不能越界。';
      box.hidden = !rect || !valid;
      if (!box.hidden) {
        Object.assign(box.style, {
          left: (100 * x) / width + '%',
          top: (100 * y) / height + '%',
          width: (100 * w) / width + '%',
          height: (100 * h) / height + '%',
        });
      }
    }

    function point(event) {
      const bounds = photo.getBoundingClientRect();
      const pixel = (v, max) => Math.max(0, Math.min(max, Math.round(v * max)));
      return {
        x: pixel((event.clientX - bounds.left) / bounds.width, width),
        y: pixel((event.clientY - bounds.top) / bounds.height, height),
      };
    }

    function redraw(event, released) {
      if (event.pointerId !== drag?.id) return;
      const end = point(event);
      const { x, y } = drag;
      if (released) drag = null;
      display({
        x: Math.min(x, end.x),
        y: Math.min(y, end.y),
        width: Math.abs(end.x - x),
        height: Math.abs(end.y - y),
      });
    }

    photo.style.setProperty('--ratio', width / height);
    find('img').src = src;
    photo.oncontextmenu = (event) => event.preventDefault();
    photo.onpointerdown = (event) => {
      if (drag || !event.isPrimary || event.button !== 0) return;
      photo.setPointerCapture(event.pointerId);
      drag = { id: event.pointerId, ...point(event), previous: selection };
      apply.disabled = true;
    };
    photo.onpointermove = (event) => redraw(event, false);
    photo.onpointerup = (event) => redraw(event, true);
    photo.onpointercancel = photo.onlostpointercapture = (event) => {
      if (event.pointerId !== drag?.id) return;
      const { previous } = drag;
      drag = null;
      display(previous);
    };
    for (const field of fields) {
      field.oninput = () =>
        display(Object.fromEntries(fields.map((f) => [f.name, f.valueAsNumber])), false);
    }
    dialog.onclick = (event) => event.stopPropagation();
    find('[data-region=reset]').onclick = () => display(null);
    find('[data-region=cancel]').onclick = () => dialog.close();
    apply.onclick = () => {
      if (apply.disabled) return;
      result = selection;
      dialog.close();
    };
    dialog.onclose = () => {
      dialog.remove();
      resolve(result);
    };
    display(selection);
    document.body.append(dialog);
    dialog.showModal();
  });
}
