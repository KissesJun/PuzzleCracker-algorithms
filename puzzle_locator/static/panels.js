import { cellAt, reviewKey, reviewStats, footprint } from './analysis.mjs';
import { icon } from './icons.js';
import { cellName, displayName, locale, viewName } from './i18n.js';
import { t } from './panel-text.js';

export const esc = (text) =>
  String(text)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
export const number = (n) => String(n).padStart(2, '0');
export const camera =
  '<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M3 7h4l2-3h6l2 3h4v13H3z" stroke-linejoin="round"/><circle cx="12" cy="13" r="4"/></svg>';
export const percent = (a, b) => (b ? Math.round((100 * a) / b) + '%' : '—');

const status = {
  found: '已定位',
  unmatched: '未找到',
  ambiguous: '位置不唯一',
  error: '处理失败',
  pending: '定位中',
};
const reasons = {
  unmatched: '请裁去背景或补拍局部。',
  ambiguous: '请补拍周围图案再试。',
  error: '请检查照片后重试。',
};
function uploads(views) {
  return `<div class="actions"><button data-do="upload" class="primary">${icon(views ? 'layers' : 'upload')}${t(views ? '添加补拍图' : '上传拼片')}</button>
    <button data-do="camera" class="outline">${camera}${t('拍照')}</button></div>`;
}
function cellMarkup({ row, col }) {
  const r = `<strong>${row}</strong>`;
  const c = `<strong>${col}</strong>`;
  if (locale === 'en') return `Row ${r}<b></b>Col ${c}`;
  if (locale === 'ja') return `${r} 行 <b></b>${c} 列`;
  return `第 ${r} 行 <b></b>第 ${c} 列`;
}
function rotation(angle) {
  return angle
    ? t(angle > 0 ? '逆时针 {n}°' : '顺时针 {n}°', { n: Math.abs(angle) })
    : t('无需旋转');
}
function previewAction(action, glyph, label) {
  return `<button class="link" data-do="${action}" title="${label}" aria-label="${label}">${icon(glyph)}<span>${label}</span></button>`;
}

function locationPanel(ws, r, areaButton) {
  // Surface the action the user needs. Keep pixel measurements and the
  // per-photo evidence in Details instead of repeating them on every piece.
  const cell = cellAt(r.center, ws.board, ws.current.grid);
  const angle = Math.round(r.angle);
  return `<div class="location">
      <div class="where" aria-label="${cellName(cell)}">${cellMarkup(cell)}</div>
      <div class="subline">
        ${angle ? `<span class="turn" title="${rotation(angle)}" aria-label="${rotation(angle)}">${angle > 0 ? '↶' : '↷'} ${Math.abs(angle)}°</span>` : ''}
        ${previewAction('focus', 'target', t('放大查看'))}
        ${areaButton}
      </div>
    </div>
    <div class="scores">
      <div class="row"><span>${t('推荐分')} <strong>${r.score}<small> / 100</small></strong></span>
        <button class="link" data-do="detail" aria-label="${t('匹配详情')}">${t('详情')} ${icon('right')}</button>
      </div>
      <div class="meter"><i style="width:${r.score}%"></i></div>
    </div>`;
}
function noMatch(r) {
  const title = t(r.status === 'unmatched' ? '未找到可靠位置' : status[r.status]);
  return `<div class="empty"><h3>${title}</h3>
    ${
      r.status === 'pending'
        ? ''
        : `<p>${t(reasons[r.status])}</p>
      <div class="alternatives"><button class="link" data-do="goViews">${t('查看底图')}</button>
      <button class="link" data-do="detail">${t('匹配详情')} ${icon('right')}</button></div>`
    }
    </div>`;
}
export function piecePanel(ws, piece, index) {
  if (!piece)
    return `<h2>${icon('puzzle')}${t('拼片')}</h2><div class="empty"><div class="big">${icon('puzzle')}</div><h3>${t('上传第一块拼片')}</h3><p>${t('每张一块，可多选。')}</p></div>${uploads(false)}`;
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
  const source = piece.segment ? 'cutout' : piece.region ? 'region' : 'full';
  const areaButton = previewAction('region', 'focus', t(piece.region ? '调整搜索框' : '框选范围'));
  const inlineArea =
    source === 'full' && !piece.useFrame && r.status === 'found' && !Math.round(r.angle);
  return `<div class="panelHead"><h2>${t('拼片')} <span>#${number(index + 1)}</span></h2>
    <span class="pill ${caution ? 'caution' : r.status}">${r.status === 'found' && !caution ? icon('check') : ''}${t(label)}</span>
    <button data-do="options" aria-label="${t('拼片选项')}" title="${t('拼片选项')}" class="icon">${icon('dots')}</button></div>
    <button class="preview" data-source="${source}"><img src="${ws.urls.get(piece.id)}" alt="${esc(displayName(piece, ws.current))}"><span>${icon('expand')}</span></button>
    ${
      inlineArea
        ? ''
        : `<div class="pressHint">
      ${piece.segment || piece.region ? `<span>${t('按住看原图')}</span>` : ''}
      ${piece.segment || piece.useFrame ? `<button class="link" data-do="cutout">${t(piece.useFrame ? '自动抠图' : '取消抠图')}</button>` : ''}
      ${areaButton}</div>`
    }
    ${r.status === 'found' ? locationPanel(ws, r, inlineArea ? areaButton : '') : noMatch(r)}${uploads(false)}`;
}

export function viewsPanel(ws, activeView) {
  const p = ws.current;
  const n = p.views.filter((v) => v.alignment?.status === 'aligned').length;
  return `<h2>${t('底图范围')} <span>${p.views.length}</span></h2><p>${t('主图 1 张 · 已对齐 {n} 张', { n })}</p>
    <div class="viewList">${p.views
      .map((v, i) => {
        const aligned = v.alignment?.status === 'aligned';
        const description = !i
          ? `${t('完整画面')} · ${v.width} × ${v.height}`
          : aligned
            ? t('覆盖约 {coverage}% · {quality} 分', {
                coverage: Math.round(100 * footprint(v.alignment.outline, ws.board).coverage),
                quality: Math.round(v.alignment.quality * 100),
              })
            : t('未对齐 · 不参与匹配');
        const title = viewName(i) + ' · ' + displayName(v, p);
        return `<div class="viewRow ${activeView === v.id ? 'chosen' : ''}">
        <button class="view" data-view="${v.id}" title="${esc(title)}"><img src="${ws.urls.get(v.id)}" alt=""><span><b>${esc(title)}</b><small class="${i && !aligned ? 'warning' : ''}">${description}</small></span></button>
        <button aria-label="${t('查看底图')}" data-inspect="${v.id}" class="icon">${icon('expand')}</button>
        ${i ? `<button class="icon" data-remove="${v.id}" aria-label="${t('移除补拍图')}">${icon('trash')}</button>` : ''}</div>`;
      })
      .join('')}</div>
    ${p.views.length > 1 ? `<p>${t('点补图单独查看，点主图显示全部。')}</p>` : ''}
    ${p.demo && !['左侧实拍', '右侧实拍'].every((name) => p.views.some((v) => v.name === name)) ? `<button data-do="supplement" class="outline trial">${t('试用左右两张实拍补图')}</button>` : ''}
    ${uploads(true)}`;
}

export function history(ws, pieces) {
  return (
    pieces
      .map((p, i) => {
        const found = p.result.status === 'found';
        const text = found
          ? cellName(cellAt(p.result.center, ws.board, ws.current.grid))
          : t(status[p.result.status]);
        return `<button class="historyItem ${ws.current.selected === p.id ? 'chosen' : ''}" data-key="${p.id}">
      <span class="thumb"><img loading="lazy" src="${ws.urls.get(p.id)}" alt=""></span>
      <span><b>${t('拼片')} ${number(i + 1)}</b><small class="${found ? '' : 'warning'}">${text}</small></span></button>`;
      })
      .join('') +
    `<button class="moreItem" data-do="pieceUpload" aria-label="${t('继续添加拼片')}">${icon('plus')}</button>`
  );
}

export function stats(ws, pieces) {
  const done = pieces.filter((p) => !['pending', 'error'].includes(p.result.status));
  const found = done.filter((p) => p.result.status === 'found');
  const average = found.length
    ? Math.round(found.reduce((s, p) => s + p.result.score, 0) / found.length)
    : '—';
  const checked = reviewStats(pieces, ws.board, ws.current.grid);
  return `<div class="summary"><div>${t('整体命中率')}<b>${percent(found.length, done.length)}</b></div><div>${t('成功定位')}<b>${found.length} / ${done.length}</b></div><div>${t('平均推荐度')}<b>${average}</b></div></div>
    <h3>${t('实物复核')}</h3>
    <p>${checked.total ? t('已核实 {total} 条，其中 {correct} 条正确，正确率 {rate}。', { ...checked, rate: percent(checked.correct, checked.total) }) : t('在匹配详情中核对实物可统计正确率。')}</p>
    <h3>${t('各张底图的命中率')}</h3>
    ${ws.current.views
      .map((v, i) => {
        const results = done
          .map((p) => p.result.reports.find((report) => report.viewId === v.id))
          .filter((m) => m && m.status !== 'error');
        const n = results.filter((r) => r.status === 'found').length;
        return `<div class="report"><img src="${ws.urls.get(v.id)}" alt=""><span>${viewName(i)}</span><small>${i && v.alignment?.status !== 'aligned' ? t('未对齐') : n + ' / ' + results.length}</small><b>${percent(n, results.length)}</b></div>`;
      })
      .join('')}
    <p>${t('命中率表示找到单一位置的比例。补图未覆盖的拼片也计入尝试，平均分只统计已定位拼片。')}</p>`;
}

export function detail(ws, piece, pieces) {
  const r = piece.result;
  const checked = reviewStats(pieces, ws.board, ws.current.grid, piece);
  const review =
    piece.review?.key === reviewKey(r, ws.board, ws.current.grid) ? piece.review : null;
  const band = r.score < 65 ? '0–64' : r.score < 85 ? '65–84' : '85–100';
  const summary = t(
    checked.total >= 5
      ? '同分段（{band} 分）另有 {correct} / {total} 条复核正确（{rate}）。'
      : '同分段（{band} 分）另有 {total} 条复核，满 5 条后显示正确率。',
    { ...checked, band, rate: percent(checked.correct, checked.total) },
  );
  return `<div class="summary"><div>${t('综合推荐度')}<b>${r.score} / 100</b></div><div>${t('一致底图')}<b>${r.support} / ${r.reports.length}</b></div></div>
    ${
      r.status === 'found'
        ? `<p class="coordinates">${t('中心位置')} · X ${Math.round(r.center[0])}　Y ${Math.round(r.center[1])} px · ${rotation(Math.round(r.angle))}</p>
    <h3>${t('实物复核')}</h3>
    <p>${r.score < 65 ? t('证据较弱，请先核对实物。') : ''}${summary}</p>
    <div class="actions review"><button class="outline" aria-pressed="${review?.ok === true}" data-review="yes">${t('位置正确')}</button>
    <button class="outline" aria-pressed="${review?.ok === false}" data-review="no">${t('位置有误')}</button></div>`
        : ''
    }
    <h3>${t('逐图匹配结果')}</h3>${r.reports
      .map((a) => {
        const i = ws.current.views.findIndex((v) => v.id === a.viewId);
        const location = a.center
          ? cellName(cellAt(a.center, ws.board, ws.current.grid))
          : t(status[a.status]);
        return `<div class="report"><img src="${ws.urls.get(a.viewId)}" alt=""><span>${viewName(i)} · ${location}<small>${a.center ? t('相关性 {r} · 特征内点 {n}', { r: a.correlation.toFixed(2), n: a.inliers }) : t('未采用')}</small></span><b>${a.center ? a.score + ' / 100' : '—'}</b></div>`;
      })
      .join('')}
    <details class="score-help"><summary>${t('评分方法')}</summary><p>${t('相关性占 75%，局部特征占 25%，另按对齐质量调整。每多一张底图支持同一位置加 6 分，最多加 12 分。高分冲突时不推荐唯一位置。分数不是正确概率。')}</p></details>`;
}
