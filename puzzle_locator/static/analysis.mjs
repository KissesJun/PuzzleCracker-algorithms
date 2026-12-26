// Grid sizes are estimates until the user confirms the manufacturer's layout.
export function estimateGrid(total, width, height) {
  if (!Number.isSafeInteger(total) || total < 1 || !(width > 0 && height > 0)) {
    throw new RangeError('请输入有效的片数和画幅尺寸。');
  }
  const aspect = Math.max(width / height, height / width);
  let pair = { 500: [25, 20], 1000: [40, 25] }[total];
  if (!pair) {
    let best = Infinity;
    for (let short = 1; short <= Math.ceil(Math.sqrt(total)); short++) {
      const long = Math.max(short, Math.round(total / short));
      const diff = Math.abs(long * short - total);
      // Prefer exact factors unless they produce very elongated cells.
      const cost =
        Math.abs(Math.log(long / short / aspect)) + (diff ? 0.45 + (8 * diff) / total : 0);
      if (cost < best) {
        best = cost;
        pair = [long, short];
      }
    }
  }
  const [cols, rows] = width >= height ? pair : pair.reverse();
  return { cols, rows };
}

export function cellAt([x, y], board, grid) {
  const index = (p, size, count) =>
    Math.max(1, Math.min(count, 1 + Math.floor((p * count) / size)));
  return { row: index(y, board.height, grid.rows), col: index(x, board.width, grid.cols) };
}

// Only carry a physical check forward when it refers to the same grid cell.
export function reviewKey(result, board, grid) {
  if (result.status !== 'found') return null;
  const { row, col } = cellAt(result.center, board, grid);
  return [grid.rows, grid.cols, row, col].join('/');
}

export function reviewStats(pieces, board, grid, subject = null) {
  const band = (score) => (score < 65 ? 0 : score < 85 ? 1 : 2);
  const checked = pieces.filter(
    (p) =>
      p.review &&
      p.review.key === reviewKey(p.result, board, grid) &&
      (!subject || (p.id !== subject.id && band(p.result.score) === band(subject.result.score))),
  );
  return { total: checked.length, correct: checked.filter((p) => p.review.ok).length };
}

function project([x, y], matrix) {
  if (!matrix) return [x, y];
  const [u, v, depth] = matrix.map(([a, b, c]) => a * x + b * y + c);
  return [u / depth, v / depth];
}

// Clip the photographed footprint to the real board. A camera will often
// capture a little table beyond one or more of the board's edges.
export function footprint(outline, board) {
  let points = outline;
  for (const [axis, limit, direction] of [
    [0, 0, 1],
    [1, 0, 1],
    [0, board.width, -1],
    [1, board.height, -1],
  ]) {
    const next = [];
    let a = points.at(-1);
    for (const b of points) {
      const inside = (p) => (p[axis] - limit) * direction >= 0;
      if (inside(a) !== inside(b)) {
        const t = (limit - a[axis]) / (b[axis] - a[axis]);
        next.push(a.map((n, j) => n + t * (b[j] - n)));
      }
      if (inside(b)) next.push(b);
      a = b;
    }
    points = next;
  }
  const twiceArea = points.reduce((sum, [x, y], i) => {
    const [u, v] = points.at(i - 1);
    return sum + u * y - v * x;
  }, 0);
  return { points, coverage: Math.min(1, Math.abs(twiceArea) / (2 * board.width * board.height)) };
}

function report({ viewId, match, alignment }, board) {
  const base = { viewId, score: 0, inliers: 0, correlation: 0, supports: false };
  if (!match || match.status !== 'found') return { ...base, status: match?.status || 'error' };
  if (alignment && (alignment.status !== 'aligned' || !alignment.matrix)) {
    return { ...base, status: alignment.status === 'error' ? 'error' : 'unmatched' };
  }
  const matrix = alignment?.matrix;
  const center = project(match.center, matrix);
  const outline = match.outline.map((point) => project(point, matrix));
  const [x, y] = center;
  if (
    !(x >= 0 && x <= board.width && y >= 0 && y <= board.height) ||
    outline.length < 3 ||
    !outline.every((p) => p.every(Number.isFinite))
  ) {
    return { ...base, status: 'unmatched' };
  }

  // Transform the local x-axis too. Positive angles rotate counterclockwise in a y-down image.
  const theta = ((match.angle ?? 0) * Math.PI) / 180;
  const [u, v] = project(
    [match.center[0] + Math.cos(theta), match.center[1] - Math.sin(theta)],
    matrix,
  );
  const angle = Math.round((Math.atan2(y - v, u - x) * 1800) / Math.PI) / 10;
  const { inliers = 0, correlation = 0 } = match;
  const quality = alignment?.quality ?? 1;
  const score = Math.round(
    (75 * correlation + 25 * Math.min(1, inliers / 20)) * (0.65 + 0.35 * quality),
  );
  if (!(score > 0 && score <= 100 && Number.isFinite(angle)))
    return { ...base, status: 'unmatched' };
  const frame = (match.frame ?? match.outline).map((point) => project(point, matrix));
  return { ...base, status: 'found', center, outline, frame, angle, score, inliers, correlation };
}

// Recommendation points measure evidence, not a calibrated probability of success.
export function combine(results, board, grid) {
  const reports = results.map((result) => report(result, board));
  const failed = (status) => ({ status, score: 0, support: 0, reports });
  const hits = reports.filter((r) => r.status === 'found').sort((a, b) => b.score - a.score);
  if (!hits.length) {
    if (reports.some((r) => r.status === 'ambiguous')) return failed('ambiguous');
    return failed(
      reports.length && reports.every((r) => r.status === 'error') ? 'error' : 'unmatched',
    );
  }

  // Complete-link grouping prevents chained near-neighbours from joining distinct cells.
  const close = (a, b) =>
    Math.hypot(
      ((a.center[0] - b.center[0]) * grid.cols) / board.width,
      ((a.center[1] - b.center[1]) * grid.rows) / board.height,
    ) <= 0.55;
  const groups = [];
  for (const hit of hits) {
    const group = groups.find((g) => g.every((other) => close(hit, other)));
    if (group) group.push(hit);
    else groups.push([hit]);
  }
  const rank = (group) => group[0].score + Math.min(12, 6 * (group.length - 1));
  groups.sort((a, b) => rank(b) - rank(a));
  const [winner, rival] = groups;
  if (rival && (rank(rival) >= 70 || rank(winner) - rank(rival) <= 12)) {
    return failed('ambiguous');
  }

  for (const hit of winner) hit.supports = true;
  const weight = winner.reduce((s, r) => s + r.score, 0);
  const center = [0, 1].map((i) => winner.reduce((s, r) => s + r.center[i] * r.score, 0) / weight);
  const best = winner[0];
  const reposition = (p) => p.map((v, i) => v + center[i] - best.center[i]);
  return {
    status: 'found',
    score: Math.min(100, rank(winner)),
    center,
    outline: best.outline.map(reposition),
    frame: best.frame.map(reposition),
    angle: best.angle,
    support: winner.length,
    reports,
  };
}
