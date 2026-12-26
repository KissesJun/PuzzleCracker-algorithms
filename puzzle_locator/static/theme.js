// Read the paint before the first frame. Never change the board, images, or project data.
(() => {
  const key = 'puzzle-locator.color';
  const presets = new Map([
    ['#215995', '经典蓝'],
    ['#15766f', '松石青'],
    ['#52722e', '橄榄绿'],
    ['#7451a3', '紫罗兰'],
    ['#a53e61', '玫瑰红'],
    ['#aa591d', '琥珀橙'],
    ['#46505b', '石墨灰'],
  ]);
  const original = '#215995';
  const root = document.documentElement;
  const valid = (hex) => /^#[0-9a-f]{6}$/.test(hex);
  // Light colors need a darker midtone behind white text. Preserve their
  // original value in the picker and use it for the enamel highlights.
  function shade(hex) {
    const rgb = hex
      .slice(1)
      .match(/../g)
      .map((byte) => parseInt(byte, 16));
    const light = ([r, g, b]) => 0.2126 * r + 0.7152 * g + 0.0722 * b;
    const luminance = light(rgb.map((channel) => (channel / 255) ** 2.2));
    const scale = Math.min(1, Math.sqrt(0.125 / Math.max(luminance, 0.001)));
    return 'rgb(' + rgb.map((v) => Math.round(v * scale)).join(' ') + ')';
  }
  function apply(hex) {
    root.dataset.color = hex;
    root.style.setProperty('--paint', hex);
    root.style.setProperty('--tone', shade(hex));
  }
  let saved;
  try {
    saved = localStorage.getItem(key);
  } catch {
    // Private browsing can disable site storage.
  }
  apply(valid(saved) ? saved : original);

  document.addEventListener('DOMContentLoaded', () => {
    const get = (id) => document.getElementById(id);
    const toggle = get('appearance');
    const panel = get('colorPicker');
    const swatches = get('swatches');
    const native = get('customColor');
    const field = get('hexColor');
    const done = get('doneColor');

    function select(hex, persist = true) {
      if (!valid(hex)) return;
      apply(hex);
      if (native.value !== hex) native.value = hex;
      if (document.activeElement !== field) field.value = hex.toUpperCase();
      get('colorName').textContent = presets.get(hex) || '自定义';
      for (const choice of swatches.children) {
        choice.setAttribute('aria-pressed', String(hex === choice.dataset.color));
      }
      if (persist) {
        try {
          localStorage.setItem(key, hex);
        } catch {
          get('colorName').textContent = '仅本次生效';
        }
      }
    }
    for (const [hex, name] of presets) {
      const chip = document.createElement('button');
      chip.dataset.color = hex;
      chip.style.setProperty('--chip', hex);
      chip.title = name;
      chip.setAttribute('aria-label', name);
      chip.addEventListener('click', () => select(hex));
      swatches.append(chip);
    }
    select(root.dataset.color, false);
    function position() {
      if (panel.hidden) return;
      const rect = toggle.parentElement.getBoundingClientRect();
      const midpoint = rect.left + rect.width / 2;
      const max = document.documentElement.clientWidth - panel.offsetWidth - 10;
      const x = Math.max(10, Math.min(max, midpoint - panel.offsetWidth / 2));
      panel.style.left = x - rect.left + 'px';
      panel.style.setProperty('--tip', midpoint - x + 'px');
    }
    function show(open, focus = false) {
      panel.hidden = !open;
      toggle.setAttribute('aria-expanded', String(open));
      if (open) {
        position();
        (swatches.querySelector('[aria-pressed="true"]') || native).focus({ preventScroll: true });
      } else if (focus) toggle.focus({ preventScroll: true });
    }
    toggle.addEventListener('click', () => show(panel.hidden));
    window.addEventListener('resize', position);
    window.addEventListener('load', position);
    if (typeof ResizeObserver === 'function') {
      new ResizeObserver(position).observe(toggle.closest('.header'));
    }
    get('resetColor').addEventListener('click', () => select(original));
    done.addEventListener('click', () => show(false, true));
    for (const event of ['input', 'change']) {
      native.addEventListener(event, () => select(native.value.toLowerCase()));
    }
    field.addEventListener('focus', () => field.select());
    field.addEventListener('input', () => {
      const hex = '#' + field.value.trim().replace(/^#/, '').toLowerCase();
      field.setAttribute('aria-invalid', String(!valid(hex)));
      if (valid(hex)) select(hex);
    });
    field.addEventListener('blur', () => {
      field.value = root.dataset.color.toUpperCase();
      field.removeAttribute('aria-invalid');
    });
    field.addEventListener('keydown', (event) => {
      if (event.key === 'Enter') field.blur();
    });
    document.addEventListener('keydown', (event) => {
      if (event.key === 'Escape' && !panel.hidden) {
        event.preventDefault();
        show(false, true);
      }
    });
    for (const event of ['pointerdown', 'focusin']) {
      document.addEventListener(event, (e) => {
        if (!panel.hidden && !toggle.parentElement.contains(e.target)) show(false);
      });
    }
  });
})();
