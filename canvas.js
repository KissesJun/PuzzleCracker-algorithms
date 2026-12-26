import { cellAt, footprint } from './analysis.mjs';
import { cellName, viewName } from './i18n.js';
import { drawProjection } from './projection.js';
import { ViewLeaders } from './leaders.js';

const colors = ['#5ce7bf', '#ffca5b', '#68c2ff', '#f298fb', '#ff9876'];
const clamp = (n, min, max) => Math.min(max, Math.max(min, n));

// Work in canvas CSS pixels so mobile toolbar scaling and long titles are included.
function locateLabel(canvas, { x, y, top, bottom }, { lx, half, minY, maxY }) {
  const stage = canvas.getBoundingClientRect();
  const controls = [...canvas.parentElement.querySelectorAll('.floating:not([hidden])')].map(
    (el) => {
      const r = el.getBoundingClientRect();
      return {
        el,
        left: r.left - stage.left,
        right: r.right - stage.left,
        top: r.top - stage.top,
        bottom: r.bottom - stage.top,
        height: r.height,
      };
    },
  );
  const overlaps = (r, cx, cy, hw, hh) =>
    cx + hw > r.left && cx - hw < r.right && cy + hh > r.top && cy - hh < r.bottom;
  const upper = controls.filter((r) => r.top < stage.height / 2);
  const lower = controls.filter((r) => r.top >= stage.height / 2);
  const start = Math.max(0, ...upper.map((r) => r.bottom)) + 6;
  const end = Math.min(stage.height, ...lower.map((r) => r.top)) - 6;
  for (const r of controls) {
    if (!overlaps(r, x, y, 10, 10)) continue;
    // Only move a control if it would hide the actual pin. Leave room for
    // the label and keep the other toolbar row accessible.
    const next = upper.includes(r)
      ? Math.min(bottom + 53, end - r.height)
      : Math.max(top - 53 - r.height, start);
    r.el.style.translate = `0 ${next - r.top}px`;
    r.top = next;
    r.bottom = next + r.height;
  }
  const edges = controls.flatMap((r) => [r.top - 20, r.bottom + 20]);
  edges.push(minY, maxY);
  edges.sort((a, b) => Math.abs(a - y) - Math.abs(b - y));
  const choices = [top - 33, bottom + 33, ...edges].filter(
    (v) =>
      v >= minY &&
      v <= maxY &&
      Math.abs(v - y) >= 25 &&
      !controls.some((r) => overlaps(r, lx, v, half + 4, 18)),
  );
  return choices.find((v) => v <= top - 18 || v >= bottom + 18) ?? choices[0];
}

export class BoardMap {
  constructor(canvas, select) {
    this.canvas = canvas;
    this.c = canvas.getContext('2d');
    this.select = select;
    this.scale = 1;
    this.dx = this.dy = 0;
    this.photo = new Image();
    this.textures = new Map();
    this.leaders = new ViewLeaders();
    this.photo.onload = () => this.draw();
    new ResizeObserver(() => this.draw()).observe(canvas);
    canvas.onwheel = (e) => {
      if (e.ctrlKey || this.scale > 1) {
        e.preventDefault();
        this.zoom(this.scale * (e.deltaY > 0 ? 0.8 : 1.25), e.offsetX, e.offsetY);
      }
    };
    canvas.onpointerdown = (e) => {
      canvas.setPointerCapture(e.pointerId);
      this.drag = { x: e.offsetX, y: e.offsetY, dx: this.dx, dy: this.dy };
    };
    canvas.onpointermove = (e) => {
      if (!this.drag || this.scale <= 1) return;
      this.dx = this.drag.dx + e.offsetX - this.drag.x;
      this.dy = this.drag.dy + e.offsetY - this.drag.y;
      this.draw();
    };
    canvas.onpointercancel = () => (this.drag = null);
    canvas.onpointerup = (e) => {
      const d = this.drag;
      this.drag = null;
      if (!d || Math.hypot(e.offsetX - d.x, e.offsetY - d.y) > 6) return;
      const distance = (t) => Math.hypot(t.x - e.offsetX, t.y - e.offsetY);
      const hit = this.targets
        ?.filter((t) => distance(t) < 18)
        .sort((a, b) => distance(a) - distance(b))[0];
      if (hit) this.select(hit.id);
    };
  }
  update(model) {
    if (this.model?.src !== model.src) {
      this.photo.src = model.src;
      this.scale = 1;
      this.dx = this.dy = 0;
    }
    this.model = model;
    const sources = new Set(model.layers.map((v) => v.src));
    if (model.patch) sources.add(model.patch.src);
    for (const [src, texture] of this.textures) {
      if (!sources.has(src)) {
        texture.image.onload = null;
        this.textures.delete(src);
      }
    }
    for (const src of sources) {
      if (this.textures.has(src)) continue;
      const image = new Image();
      this.textures.set(src, { image });
      image.onload = () => this.draw();
      image.src = src;
    }
    this.leaders.update(this.canvas, []);
    this.draw();
  }
  patchImage({ src, region }) {
    const texture = this.textures.get(src);
    const { image } = texture;
    if (!region || !image.complete || !image.naturalWidth) return image;
    if (texture.region !== region) {
      const { x, y, width, height } = region;
      const scale = Math.min(1, 1800 / Math.max(width, height));
      const part = document.createElement('canvas');
      part.width = Math.round(width * scale);
      part.height = Math.round(height * scale);
      part.getContext('2d').drawImage(image, x, y, width, height, 0, 0, part.width, part.height);
      texture.region = region;
      texture.part = part;
    }
    return texture.part;
  }
  zoom(level, x, y) {
    const scale = clamp(level, 1, 12);
    const px = (x ?? this.canvas.clientWidth / 2) - this.canvas.clientWidth / 2;
    const py = (y ?? this.canvas.clientHeight / 2) - this.canvas.clientHeight / 2;
    this.dx = px + ((this.dx - px) * scale) / this.scale;
    this.dy = py + ((this.dy - py) * scale) / this.scale;
    this.scale = scale;
    this.draw();
  }
  focus(center) {
    this.scale = 3;
    const { width, height } = this.model.board;
    const k = Math.min(this.canvas.clientWidth / width, this.canvas.clientHeight / height);
    this.dx = (width / 2 - center[0]) * k * this.scale;
    this.dy = (height / 2 - center[1]) * k * this.scale;
    this.draw();
  }
  mark() {
    this.scale = 1;
    this.highlight = true;
    this.draw();
    clearTimeout(this.timer);
    this.timer = setTimeout(() => {
      this.highlight = false;
      this.draw();
    }, 1800);
  }
  draw() {
    for (const button of this.canvas.parentElement.querySelectorAll('.floating')) {
      if (button.style.translate) button.style.translate = '';
    }
    if (!this.model || !this.photo.complete || !this.photo.naturalWidth) return;
    const { board, grid, showGrid, selection, all, pieces, views, layers, patch } = this.model;
    const { c, canvas } = this;
    const w = canvas.clientWidth,
      h = canvas.clientHeight;
    if (!w || !h) return;
    const ratio = Math.min(2, devicePixelRatio);
    canvas.width = Math.round(w * ratio);
    canvas.height = Math.round(h * ratio);
    canvas.style.touchAction = this.scale > 1 ? 'none' : 'pan-y';
    canvas.style.cursor = this.scale > 1 ? 'grab' : 'auto';
    document.querySelector('#zoom').textContent = Math.round(100 * this.scale) + '%';
    c.scale(ratio, ratio);
    const k = Math.min(w / board.width, h / board.height) * this.scale;
    const W = board.width * k,
      H = board.height * k;
    const mx = Math.max(0, (W - w) / 2),
      my = Math.max(0, (H - h) / 2);
    this.dx = clamp(this.dx, -mx, mx);
    this.dy = clamp(this.dy, -my, my);
    const ox = (w - W) / 2 + this.dx,
      oy = (h - H) / 2 + this.dy;
    const pt = ([x, y]) => [ox + x * k, oy + y * k];
    c.drawImage(this.photo, ox, oy, W, H);
    c.beginPath();
    c.rect(ox, oy, W, H);
    c.clip();
    this.targets = [];
    const shape = (points) => {
      const path = new Path2D();
      points.forEach((p) => path.lineTo(...pt(p)));
      path.closePath();
      return path;
    };
    const labelWidth = (text) => {
      c.font = 'bold 13px "Segoe UI","Microsoft YaHei",sans-serif';
      return c.measureText(text).width + 22;
    };
    const labelX = (x, half) =>
      clamp(x, Math.max(0, ox) + half + 4, Math.min(w, ox + W) - half - 4);
    const label = (x, y, text, bg, fg = '#14232a') => {
      const len = labelWidth(text);
      x = labelX(x, len / 2);
      y = clamp(y, Math.max(0, oy) + 18, Math.min(h, oy + H) - 18);
      c.save();
      c.beginPath();
      c.roundRect(x - len / 2, y - 15, len, 30, 4);
      c.shadowColor = '#0b142960';
      c.shadowBlur = 10;
      c.fillStyle = bg;
      c.fill();
      c.shadowBlur = 0;
      c.fillStyle = fg;
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.fillText(text, x, y + 0.5);
      c.restore();
      return { x, y };
    };
    // Project the original camera pixels. Clip the footprint only for
    // annotation, never stretch a photograph to the visible intersection.
    for (const v of layers) {
      drawProjection(
        c,
        this.textures.get(v.src).image,
        v.alignment.outline.map(pt),
        views ? 0.91 : 0.86,
      );
    }
    if (selection?.status === 'found' && !views && !all) {
      if (patch && selection.frame?.length === 4) {
        c.save();
        c.clip(shape(selection.outline));
        drawProjection(c, this.patchImage(patch), selection.frame.map(pt), 0.95);
        c.restore();
      }
      const outside = shape(selection.outline);
      outside.rect(ox, oy, W, H);
      c.fillStyle = this.highlight ? 'rgba(3,15,37,.34)' : 'rgba(3,15,37,.20)';
      c.fill(outside, 'evenodd');
    }
    if (showGrid) {
      c.beginPath();
      for (let i = 1; i < grid.cols; i++) {
        const x = ox + (i * W) / grid.cols;
        c.moveTo(x, oy);
        c.lineTo(x, oy + H);
      }
      for (let i = 1; i < grid.rows; i++) {
        const y = oy + (i * H) / grid.rows;
        c.moveTo(ox, y);
        c.lineTo(ox + W, y);
      }
      c.lineWidth = 1;
      c.strokeStyle = 'rgba(255,255,255,.26)';
      c.stroke();
    }
    const anchors = [];
    for (const [i, v] of layers.entries()) {
      if (v.points.length < 3) continue;
      const color = colors[(v.index - 1) % colors.length];
      const path = shape(v.points);
      c.save();
      if (views) {
        c.fillStyle = color + '19';
        c.fill(path);
      } else {
        c.setLineDash([6, 5]);
      }
      c.strokeStyle = views ? color : color + 'ba';
      c.lineWidth = views ? 3.6 : 1.6;
      c.stroke(path);
      c.restore();
      if (!views) continue;
      const { points: pixels, coverage } = footprint(v.points.map(pt), { width: w, height: h });
      if (!coverage) continue;
      const x = pixels.reduce((n, p) => n + p[0], 0) / pixels.length;
      const ys = pixels.map((p) => p[1]);
      const t = 0.28 + 0.42 * ((i + 1) / (layers.length + 1));
      const y = (1 - t) * Math.min(...ys) + t * Math.max(...ys);
      const pos = label(x, y, viewName(v.index), color);
      anchors.push({ id: v.id, ...pos, color });
    }
    this.leaders.update(canvas, anchors);
    if (views) return;
    if (all) {
      for (const [i, p] of pieces.entries()) {
        if (p.result.status !== 'found') continue;
        const [x, y] = pt(p.result.center);
        if (x < 0 || y < 0 || x > w || y > h) continue;
        const point = label(x, y, String(i + 1), '#ffda61');
        this.targets.push({ ...point, id: p.id });
      }
    } else if (selection?.status === 'found') {
      const path = shape(selection.outline);
      const [x, y] = pt(selection.center);
      const { row, col } = cellAt(selection.center, board, grid);
      const top = Math.min(...selection.outline.map((p) => pt(p)[1]));
      const bottom = Math.max(...selection.outline.map((p) => pt(p)[1]));
      c.save();
      c.shadowColor = '#14192b';
      c.shadowBlur = 6;
      c.strokeStyle = this.highlight ? 'rgba(255,245,183,.94)' : 'rgba(255,220,86,.84)';
      c.fillStyle = this.highlight ? 'rgba(255,230,129,.17)' : 'rgba(255,230,129,.05)';
      c.fill(path);
      c.lineJoin = 'round';
      c.lineWidth = this.highlight ? 2 : 1.6;
      c.stroke(path);
      c.beginPath();
      c.arc(x, y, 6, 0, Math.PI * 2);
      c.fillStyle = '#ffcd42';
      c.fill();
      c.lineWidth = 2.5;
      c.strokeStyle = 'white';
      c.stroke();
      c.restore();
      if (x < 0 || y < 0 || x > w || y > h) return;
      const text = cellName({ row, col });
      const half = labelWidth(text) / 2;
      const lx = labelX(x, half);
      const ly = locateLabel(
        canvas,
        { x, y, top, bottom },
        { lx, half, minY: Math.max(0, oy) + 18, maxY: Math.min(h, oy + H) - 18 },
      );
      if (ly !== undefined) {
        const anchor = ly + 15 < top ? top : ly - 15 > bottom ? bottom : y + Math.sign(ly - y) * 8;
        c.strokeStyle = '#ffda55';
        c.lineWidth = 2;
        c.beginPath();
        c.moveTo(x, anchor);
        c.lineTo(clamp(x, lx - half + 8, lx + half - 8), ly);
        c.stroke();
        label(lx, ly, text, '#ffda55');
      }
    }
  }
}
