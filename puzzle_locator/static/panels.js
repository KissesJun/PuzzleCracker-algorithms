import { cellAt, reviewKey, reviewStats, footprint } from './analysis.mjs';
import { icon } from './icons.js';

export const esc = (text) =>
  String(text)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
export const number = (n) => String(n).padStart(2, '0');
export const status = {
  found: '已定位',
  unmatched: '未找到',
  ambiguous: '位置不唯一',
  error: '处理失败',
  pending: '定位中',
};
export const camera =
  '<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M3 7h4l2-3h6l2 3h4v13H3z" stroke-linejoin="round"/><circle cx="12" cy="13" r="4"/></svg>';
export const percent = (a, b) => (b ? Math.round((100 * a) / b) + '%' : '—');
export const cellName = ({ row, col }) => `${row} 行 · ${col} 列`;
const reasons = {
  pending: '正在对比整图和局部特征，请稍候。',
  unmatched: '请裁掉多余背景，或添加一张更清晰的局部底图再试。',
  ambiguous: '有多个相近的位置。请补拍带有周围图案的照片再试。',
  error: '请确认图片完整并检查服务，再重新匹配。',
};
function uploads(views) {
  return `<div class="actions"><button data-do="upload" class="primary">${icon(views ? 'layers' : 'upload')}${views ? '添加补拍图' : '上传拼片'}</button>
    <button data-do="camera" class="outline" aria-label="拍照">${camera}拍照</button></div>`;
}
export function piecePanel(ws, piece, index) {
  if (!piece)
    return `<h2>${icon('puzzle')}当前拼片</h2><div class="empty"><div class="big">${icon('puzzle')}</div><h3>上传第一块拼片</h3><p>正对拼片拍照，尽量填满画面。<br>也可以一次选择多张图片。</p></div>${uploads(false)}`;
  const r = piece.result;
  const review =
    piece.review?.key === reviewKey(r, ws.board, ws.current.grid) ? piece.review : null;
  const caution = r.status === 'found' && (review ? !review.ok : r.score < 65);
  const label = review
    ? review.ok
      ? '已核实'
      : '已标为有误'
    : caution
      ? '建议复核'
      : status[r.status];
  let info;
  if (r.status === 'found') {
    const { row, col } = cellAt(r.center, ws.board, ws.current.grid);
    const [x, y] = r.center.map(Math.round);
    const angle = Math.round(r.angle);
    const rotation = !angle
      ? '无需旋转'
      : (angle > 0 ? '逆时针' : '顺时针') + Math.abs(angle) + '°';
    info = `<div class="location">
        <div class="row"><span>中心位置</span><button data-do="focus" class="link">${icon('target')}放大查看</button></div>
        <div class="where">第 <strong>${row}</strong> 行 <b></b> 第 <strong>${col}</strong> 列</div>
        <div class="subline"><span>X ${x}　Y ${y} px</span><span>${icon('rotate')}${rotation}</span></div>
      </div>
      <div class="scores">
        <div class="row"><span>综合推荐度</span><strong>${r.score}<small> / 100</small></strong></div>
        <div class="meter"><i style="width:${r.score}%"></i></div>
        <div class="row"><small>${r.support} / ${r.reports.length} 张底图支持此位置</small><button class="link" data-do="detail">匹配详情 ${icon('right')}</button></div>
      </div>`;
  } else {
    info = `<div class="empty"><h3>${r.status === 'unmatched' ? '未找到可靠位置' : status[r.status]}</h3><p>${reasons[r.status]}</p>
      ${r.status !== 'pending' ? `<button class="link" data-do="goViews">查看底图 ${icon('right')}</button><button class="link" data-do="detail">匹配详情 ${icon('right')}</button>` : ''}</div>`;
  }
  return `<div class="panelHead"><h2>当前拼片 <span>#${number(index + 1)}</span></h2>
    <span class="pill ${caution ? 'caution' : r.status}">${r.status === 'found' && !caution ? icon('check') : ''}${label}</span>
    <button data-do="options" aria-label="拼片选项" title="拼片选项" class="icon">${icon('dots')}</button></div>
    <button class="preview"><img src="${ws.urls.get(piece.id)}" alt="${esc(piece.name)}"><span>${icon('expand')}</span></button>
    <div class="pressHint"><span>${piece.segment ? '轻点标记 · 长按看原图' : piece.region ? '按整框搜索 · 长按看原图' : '使用整张照片搜索'}</span>
      ${piece.segment || piece.useFrame ? `<button class="link" data-do="cutout">${piece.useFrame ? '自动抠图' : '取消抠图'}</button>` : ''}
      <button class="link" data-do="region">${icon('focus')}${piece.region ? '调整搜索框' : '框选范围'}</button></div>
    ${info}${uploads(false)}`;
}

export function viewsPanel(ws, activeView) {
  const p = ws.current;
  const alignedCount = p.views.filter((v) => v.alignment?.status === 'aligned').length;
  return `<h2>底图覆盖范围 <span>${p.views.length}</span></h2><p>1 张主图 · ${alignedCount} 张补图已对齐</p>
    <div class="viewList">${p.views
      .map((v, i) => {
        const aligned = v.alignment?.status === 'aligned';
        const status = !i
          ? '完整画面 · ' + v.width + ' × ' + v.height
          : aligned
            ? '覆盖约 ' +
              Math.round(100 * footprint(v.alignment.outline, ws.board).coverage) +
              '% · ' +
              Math.round(v.alignment.quality * 100) +
              ' 分'
            : '未对齐 · 不参与匹配';
        const title = (i ? '补拍 ' + i : '主图') + ' · ' + v.name;
        return `<div class="viewRow ${activeView === v.id ? 'chosen' : ''}">
        <button class="view" data-view="${v.id}" title="${esc(title)}"><img src="${ws.urls.get(v.id)}" alt=""><span><b>${esc(title)}</b><small class="${i && !aligned ? 'warning' : ''}">${status}</small></span></button>
        <button aria-label="查看底图" data-inspect="${v.id}" class="icon">${icon('expand')}</button>
        ${i ? `<button class="icon" data-remove="${v.id}" aria-label="移除补拍图">${icon('trash')}</button>` : ''}</div>`;
      })
      .join('')}</div>
    <p>点击补图单独查看，点主图恢复全部。彩色框对应各张补图。补拍局部时请保留足够的重叠图案。</p>
    ${p.demo && !['左侧实拍', '右侧实拍'].every((name) => p.views.some((v) => v.name === name)) ? '<button data-do="supplement" class="outline trial">试用左右两张实拍补图</button>' : ''}
    ${uploads(true)}`;
}

export function history(ws, pieces) {
  return (
    pieces
      .map((p, i) => {
        const found = p.result.status === 'found';
        const text = found
          ? cellName(cellAt(p.result.center, ws.board, ws.current.grid))
          : status[p.result.status];
        return `<button class="historyItem ${ws.current.selected === p.id ? 'chosen' : ''}" data-key="${p.id}">
      <span class="thumb"><img loading="lazy" src="${ws.urls.get(p.id)}" alt=""></span>
      <span><b>拼片 ${number(i + 1)}</b><small class="${found ? '' : 'warning'}">${text}</small></span></button>`;
      })
      .join('') +
    `<button class="moreItem" data-do="pieceUpload" aria-label="继续添加拼片">${icon('plus')}</button>`
  );
}
export function stats(ws, pieces) {
  const done = pieces.filter((p) => p.result.status !== 'pending' && p.result.status !== 'error');
  const found = done.filter((p) => p.result.status === 'found');
  const avg = found.length
    ? Math.round(found.reduce((s, p) => s + p.result.score, 0) / found.length)
    : '—';
  const checked = reviewStats(pieces, ws.board, ws.current.grid);
  return `<div class="summary"><div>整体命中率<b>${percent(found.length, done.length)}</b></div><div>成功定位<b>${found.length} / ${done.length}</b></div><div>平均推荐度<b>${avg}</b></div></div>
    <h3>实物复核</h3>
    <p>${checked.total ? `已核实 ${checked.total} 条，其中 ${checked.correct} 条正确，正确率 ${percent(checked.correct, checked.total)}。` : '在拼片的“匹配详情”中确认实物位置，可统计实际正确率。'}</p>
    <h3>各张底图的命中率</h3>
    ${ws.current.views
      .map((v, i) => {
        const results = done
          .map((p) => p.result.reports.find((report) => report.viewId === v.id))
          .filter((m) => m && m.status !== 'error');
        const n = results.filter((r) => r.status === 'found').length;
        return `<div class="report"><img src="${ws.urls.get(v.id)}" alt=""><span>${i ? '补拍 ' + i : '主图'}</span><small>${i && v.alignment.status !== 'aligned' ? '未对齐' : n + ' / ' + results.length + ' 张'}</small><b>${percent(n, results.length)}</b></div>`;
      })
      .join('')}
    <p>命中率按已完成的记录计算，代表系统给出单一位置的比例，未经人工核验。补图未覆盖的拼片也计入该图的尝试次数。平均推荐度只统计已定位的拼片。</p>`;
}
export function detail(ws, piece, pieces) {
  const r = piece.result;
  const checked = reviewStats(pieces, ws.board, ws.current.grid, piece);
  const review =
    piece.review?.key === reviewKey(r, ws.board, ws.current.grid) ? piece.review : null;
  const band = r.score < 65 ? '0–64' : r.score < 85 ? '65–84' : '85–100';
  return `<div class="summary"><div>综合推荐度<b>${r.score} / 100</b></div><div>一致底图<b>${r.support} / ${r.reports.length}</b></div></div>
    ${
      r.status === 'found'
        ? `<h3>实物复核</h3>
    <p>${r.score < 65 ? '当前证据较弱，建议先核对实物。' : ''}同分段（${band} 分）其他记录${checked.total >= 5 ? `中，${checked.correct} / ${checked.total} 条经复核正确（${percent(checked.correct, checked.total)}），仅供参考。` : `的复核数为 ${checked.total}，不足 5 条，暂不估计正确率。`}</p>
    <div class="actions review"><button class="outline" aria-pressed="${review?.ok === true}" data-review="yes">位置正确</button>
    <button class="outline" aria-pressed="${review?.ok === false}" data-review="no">位置有误</button></div>`
        : ''
    }
    <h3>逐图匹配结果</h3>${r.reports
      .map((a) => {
        const i = ws.current.views.findIndex((v) => v.id === a.viewId);
        const location = a.center
          ? cellName(cellAt(a.center, ws.board, ws.current.grid))
          : status[a.status];
        return `<div class="report"><img src="${ws.urls.get(a.viewId)}" alt=""><span>${i ? '补拍 ' + i : '主图'} · ${location}<small>${a.center ? `相关性 ${a.correlation.toFixed(2)} · ${a.inliers} 个特征内点` : '没有可采用的位置'}</small></span><b>${a.center ? a.score + ' 分' : '—'}</b></div>`;
      })
      .join('')}
    <p>单图分数由图像相关性（75%）、局部特征支持（25%）和补图对齐质量决定。每多一张底图支持同一位置，加 6 分，最多加 12 分。高分冲突时不推荐唯一位置。</p>
    <p>推荐度用于比较证据强弱，不能当作真实正确概率。</p>`;
}
