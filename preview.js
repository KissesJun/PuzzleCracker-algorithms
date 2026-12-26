import { t } from './photo-text.js';

const HOLD_MS = 200;
const MARGIN = 8;

function cutout(width, height, outline, region) {
  const margin = outline ? MARGIN : 0;
  if (region && !outline) {
    const { x, y, width: w, height: h } = region;
    outline = [
      [x, y],
      [x + w, y],
      [x + w, y + h],
      [x, y + h],
    ];
  }
  if (
    ![width, height].every((n) => Number.isFinite(n) && n > 0) ||
    !Array.isArray(outline) ||
    outline.length < 3 ||
    !outline.every((p) => Array.isArray(p) && p.length === 2 && p.every(Number.isFinite))
  ) {
    return '';
  }
  // The SVG's viewBox is the full EXIF-oriented photo, including all margins.
  // A centered stroke contributes half its width outside the polygon.
  const points = outline.map(([x, y]) => x + ',' + y).join(' ');
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}">
    ${region ? `<clipPath id="bounds"><rect x="${region.x}" y="${region.y}" width="${region.width}" height="${region.height}"/></clipPath>` : ''}
    <polygon points="${points}" fill="white" stroke="white" ${region ? 'clip-path="url(#bounds)"' : ''}
      stroke-width="${2 * margin}" stroke-linejoin="round"/>
  </svg>`;
  return `url("data:image/svg+xml,${encodeURIComponent(svg)}")`;
}

export function bindPreview(button, { width, height, outline, region, onTap, onOriginal }) {
  const image = button.querySelector('img');
  const expand = button.querySelector('span');
  image.draggable = false;
  expand.title = t('查看原图');
  button.dataset.originalLabel = t('原图');
  button.title = t('轻点标记位置，按住查看原图');
  button.setAttribute(
    'aria-description',
    t('轻点标记位置，按住空格或回车对比原图，Shift 加回车展开原图。'),
  );
  button.setAttribute('aria-keyshortcuts', 'Shift+Enter');
  const mask = cutout(width, height, outline, region);
  // Keep one image and one cached vector mask. A second, opaque mask layer
  // reveals the uncropped photo without resizing, decoding or moving it.
  image.style.mask = mask
    ? `${mask} center / contain no-repeat, linear-gradient(white, white) center / 0 0 no-repeat`
    : '';

  let press = null;
  let suppressClick = false;
  function finish(cancelled = false) {
    if (!press) return;
    const { timer, held, key, events } = press;
    press = null;
    clearTimeout(timer);
    events.abort();
    if (mask) image.style.maskSize = 'contain, 0 0';
    button.classList.remove('show-original');
    suppressClick = held || cancelled;
    if (key && !suppressClick) onTap();
  }
  const cancel = () => finish(true);
  function begin(event, key = null) {
    const events = new AbortController();
    const { signal } = events;
    const timer = setTimeout(() => {
      if (!button.isConnected) return cancel();
      press.held = true;
      if (mask) image.style.maskSize = 'contain, 100% 100%';
      button.classList.add('show-original');
    }, HOLD_MS);
    press = {
      id: event.pointerId,
      x: event.clientX,
      y: event.clientY,
      held: false,
      key,
      timer,
      events,
    };
    window.addEventListener('blur', cancel, { signal });
    document.addEventListener('visibilitychange', cancel, { signal });
    // A new match can re-render the sidebar during a press. End the
    // gesture even when its old button has already left the document.
    if (key) {
      window.addEventListener(
        'keyup',
        (e) => {
          if (e.key !== key) return;
          e.preventDefault();
          finish(!button.isConnected);
        },
        { capture: true, signal },
      );
    } else {
      window.addEventListener(
        'pointerup',
        (e) => {
          if (e.pointerId === press.id) finish();
        },
        { capture: true, signal },
      );
      window.addEventListener(
        'pointercancel',
        (e) => {
          if (e.pointerId === press.id) cancel();
        },
        { capture: true, signal },
      );
    }
  }
  button.onpointerdown = (event) => {
    if (press || !event.isPrimary || event.button !== 0) return;
    suppressClick = false;
    if (expand.contains(event.target)) return;
    begin(event);
    button.setPointerCapture(event.pointerId);
  };
  button.onpointermove = (event) => {
    if (press?.id !== event.pointerId || press.held) return;
    if (Math.hypot(event.clientX - press.x, event.clientY - press.y) > 10) cancel();
  };
  button.onlostpointercapture = (event) => {
    if (event.pointerId === press?.id) cancel();
  };
  button.onblur = cancel;
  button.oncontextmenu = (event) => event.preventDefault();
  button.ondragstart = (event) => event.preventDefault();
  button.onkeydown = (event) => {
    if (event.key === 'Escape') return cancel();
    if (![' ', 'Enter'].includes(event.key)) return;
    event.preventDefault();
    if (event.repeat || press) return;
    if (event.shiftKey && event.key === 'Enter') return onOriginal();
    begin(event, event.key);
  };
  button.onclick = (event) => {
    event.preventDefault();
    event.stopPropagation();
    if (press || (suppressClick && event.detail)) return;
    if (expand.contains(event.target)) onOriginal();
    else onTap();
  };
}
