import { cellAt } from './analysis.mjs';

const colors = ['#5ce7bf', '#ffca5b', '#68c2ff', '#f298fb', '#ff9876'];
const clamp = (n, min, max) => Math.min(max, Math.max(min, n));

export class BoardMap {
  constructor(canvas, select) {
    this.canvas = canvas;
    this.c = canvas.getContext('2d');
    this.select = select;
    this.scale = 1;
    this.dx = this.dy = 0;
    this.photo = new Image();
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
    this.draw();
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
    if (!this.model || !this.photo.complete || !this.photo.naturalWidth) return;
    const { board, grid, showGrid, selection, all, pieces, views } = this.model;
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
    const label = (x, y, text, bg, fg = '#14232a') => {
      c.font = 'bold 13px "Segoe UI","Microsoft YaHei",sans-serif';
      const len = c.measureText(text).width + 22;
      x = clamp(x, Math.max(0, ox) + len / 2 + 4, Math.min(w, ox + W) - len / 2 - 4);
      y = clamp(y, Math.max(0, oy) + 18, Math.min(h, oy + H) - 18);
      c.save();
      c.beginPath();
      c.roundRect(x - len / 2, y - 15, len, 30, 8);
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
    if (selection?.status === 'found' && !views && !all) {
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
    if (views) {
      for (const [i, v] of views.entries()) {
        if (i === 0 || v.alignment?.status !== 'aligned') continue;
        const color = colors[(i - 1) % colors.length];
        const path = shape(v.alignment.outline);
        c.fillStyle = color + '30';
        c.fill(path);
        c.strokeStyle = color;
        c.lineWidth = 3;
        c.stroke(path);
        let [x, y] = pt(v.alignment.outline.reduce(([a, b], [u, v]) => [a + u / 4, b + v / 4], [0, 0]));
        label(x, y, '补拍 ' + i, color);
      }
    } else if (all) {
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
      const above = top > Math.max(0, oy) + 54;
      const anchor = above ? top : bottom;
      const ly = above ? anchor - 33 : anchor + 33;
      if (ly > 0 && ly < h) {
        c.strokeStyle = '#ffda55';
        c.lineWidth = 2;
        c.beginPath();
        c.moveTo(x, anchor);
        c.lineTo(x, ly);
        c.stroke();
        label(x, ly, `${row} 行 · ${col} 列`, '#ffda55');
      }
    }
  }
}
