const SVG_NS = 'http://www.w3.org/2000/svg';
let serial = 0;

function svg(tag, attributes) {
  const node = document.createElementNS(SVG_NS, tag);
  for (const [key, value] of Object.entries(attributes)) node.setAttribute(key, value);
  return node;
}

// The label centers and the canvas DOMRect are both in CSS pixels. Device
// pixel ratio only affects the map's backing store, never these coordinates.
function route(start, end, layout, index, count) {
  const { x, y } = start;
  const { x: tx, y: ty } = end;
  const lane = count === 1 ? 0.5 : index / (count - 1);
  if (!layout.stacked) {
    // Allow the longer links to arch around neighboring labels on the map.
    const dx = tx - x;
    const lift = Math.min(48, dx * 0.12) * (ty > y ? 1 : -1);
    return `M ${x} ${y} C ${x + dx * 0.35} ${y + lift}, ${tx - dx * 0.32} ${ty}, ${tx} ${ty}`;
  }
  // On narrow layouts, descend through the left padding of the card so the
  // lines never run across the heading, description or other thumbnails.
  const rail = layout.left - 7 - lane * 10;
  const nearTools = layout.tools && x > layout.tools.left - 8;
  const edge = nearTools ? layout.tools.top - 18 : layout.bottom + 3;
  const turn = Math.max(y, edge + lane * 8);
  const r = Math.max(0, Math.min(14, (x - rail) / 3, (turn - y) / 2));
  return `M ${x} ${y} V ${turn - r} Q ${x} ${turn} ${x - r} ${turn}
    H ${rail + r} Q ${rail} ${turn} ${rail} ${turn + r}
    V ${ty - 10} Q ${rail} ${ty} ${rail + 10} ${ty} H ${tx}`;
}

export class ViewLeaders {
  constructor() {
    this.maskId = `view-leader-clearance-${++serial}`;
    this.overlay = svg('svg', {
      class: 'view-leaders',
      'aria-hidden': 'true',
      focusable: 'false',
      fill: 'none',
      'stroke-linecap': 'round',
      'stroke-linejoin': 'round',
    });
    this.overlay.style.cssText =
      'display:none;position:fixed;inset:0;width:100%;height:100%;overflow:hidden;pointer-events:none;z-index:3';
    document.body.append(this.overlay);
    this.schedule = () => {
      if (!this.frame && this.anchors?.length) {
        this.frame = requestAnimationFrame(() => {
          this.frame = null;
          this.draw();
        });
      }
    };
    this.observer = new ResizeObserver(this.schedule);
    // Capture also sees scroll events from the independently scrolling view list.
    window.addEventListener('scroll', this.schedule, { capture: true, passive: true });
    window.addEventListener('resize', this.schedule);
  }

  update(canvas, anchors) {
    if (this.canvas !== canvas) {
      this.observer.disconnect();
      this.canvas = canvas;
      this.observer.observe(canvas);
    }
    this.anchors = anchors;
    if (!anchors.length) {
      this.overlay.style.display = 'none';
      this.overlay.replaceChildren();
      return;
    }
    // Sidebar markup may be replaced immediately after the canvas redraws.
    this.schedule();
  }

  draw() {
    const list = document.querySelector('#sidebar .viewList');
    if (!this.anchors.length || !list || !this.canvas.isConnected) {
      this.overlay.style.display = 'none';
      return;
    }
    const board = this.canvas.getBoundingClientRect();
    const bounds = list.getBoundingClientRect();
    const stacked = bounds.left < board.right;
    const targets = new Map();
    for (const button of list.querySelectorAll('button.view[data-view]')) {
      const image = button.querySelector('img')?.getBoundingClientRect();
      if (!image?.width) continue;
      const y = image.top + image.height / 2;
      if (y < bounds.top || y > bounds.bottom) continue;
      targets.set(button.dataset.view, { x: image.left - 1, y });
    }
    const links = this.anchors.filter((a) => targets.has(String(a.id)));
    const tools = document.getElementById('mapTools')?.getBoundingClientRect();
    const layout = { stacked, left: bounds.left, bottom: board.bottom, tools };
    // Clip crossings behind the map controls and all other badges. No extra
    // connector paths are needed when the user zooms or pans the board.
    const mask = svg('mask', { id: this.maskId, maskUnits: 'userSpaceOnUse' });
    mask.append(svg('rect', { width: '100%', height: '100%', fill: 'white' }));
    if (tools?.width) {
      mask.append(
        svg('rect', {
          x: tools.left - 2,
          y: tools.top - 2,
          width: tools.width + 4,
          height: tools.height + 4,
          rx: 12,
          fill: 'black',
        }),
      );
    }
    for (const { x, y } of this.anchors) {
      mask.append(
        svg('rect', {
          x: board.left + x - 30,
          y: board.top + y - 15,
          width: 60,
          height: 30,
          rx: 8,
          fill: 'black',
        }),
      );
    }
    const content = svg('g', { mask: `url(#${this.maskId})` });
    for (const [index, anchor] of links.entries()) {
      const { id, x, y, color } = anchor;
      const start = {
        x: board.left + x + (stacked ? 0 : 35),
        y: board.top + y + (stacked ? 17 : 0),
      };
      const end = targets.get(String(id));
      const group = svg('g', { 'data-view': id });
      group.style.filter = 'drop-shadow(0 1px 1.2px #062432aa)';
      group.append(
        svg('path', {
          d: route(start, end, layout, index, links.length),
          stroke: color,
          'stroke-width': 2.5,
        }),
      );
      for (const point of [start, end]) {
        group.append(
          svg('circle', {
            cx: point.x,
            cy: point.y,
            r: point === start ? 3.5 : 4.5,
            fill: color,
            stroke: 'white',
            'stroke-width': 1.6,
          }),
        );
      }
      content.append(group);
    }
    this.overlay.replaceChildren(mask, content);
    this.overlay.style.display = links.length ? 'block' : 'none';
  }
}
