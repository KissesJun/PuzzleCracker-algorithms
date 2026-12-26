import { locale, translator } from './i18n.js';

export const ui = translator({
  拼图破解器: ['Puzzle Cracker', 'パズルクラッカー'],
  拼图破解器首页: ['Puzzle Cracker home', 'パズルクラッカーのホーム'],
  '拍下拼片，即可定位行列。照片在设备上处理。': [
    'Find the row and column of a puzzle piece using reference photos. Images stay on this device.',
    '写真からピースの行と列を特定します。写真は端末内で処理されます。',
  ],
  切换拼图: ['Switch puzzle', 'パズルを切り替え'],
  正在读取本机记录: ['Opening history…', '履歴を読み込み中…'],
  本地保存完成: ['Saved locally', '端末に保存済み'],
  仅本次会话可用: ['Not saved', '未保存'],
  修改颜色: ['Change color', '色を変更'],
  完成: ['Done', '完了'],
  预设颜色: ['Preset colors', 'プリセットカラー'],
  自定义颜色: ['Custom color', '色を指定'],
  自定义: ['Custom', 'カスタム'],
  十六进制颜色值: ['Hex color', '16進カラーコード'],
  恢复默认: ['Reset', '初期色に戻す'],
  语言: ['Language', '言語'],
  使用帮助: ['Help', '使い方'],
  新建拼图: ['New puzzle', '新規作成'],
  拼图全景: ['Puzzle overview', 'パズル全体'],
  定位: ['Locate', '位置'],
  底图: ['Photos', '参照写真'],
  调整片数与网格: ['Puzzle size and grid', 'ピース数とグリッド'],
  显示网格: ['Show grid', 'グリッドを表示'],
  网格: ['Grid', 'マス目'],
  '整图、网格和匹配位置': ['Puzzle, grid and matches', '全体画像・マス目・照合位置'],
  缩小: ['Zoom out', '縮小'],
  还原比例: ['Reset zoom', '倍率を戻す'],
  放大: ['Zoom in', '拡大'],
  适应画布: ['Fit to view', '全体表示'],
  松开以上传拼片: ['Drop pieces here', 'ピースをここにドロップ'],
  松开以添加补拍图: ['Drop photos here', '追加写真をここにドロップ'],
  本次定位: ['Selected piece', '選択中のピース'],
  拼片历史: ['History', '履歴'],
  匹配统计: ['Stats', '照合統計'],
  '{n} 片': ['{n} pcs', '{n} ピース'],
  单片位置: ['Selected only', '選択のみ'],
  全部位置: ['Show all', '全位置'],
  '{n} 张补图': ['{n} photos', '追加写真 {n} 枚'],
  主图: ['Main', '全体'],
  仅主图: ['Main only', '全体のみ'],
  仅看主图: ['Main only', '全体のみ'],
  恢复叠加: ['Show layers', '重ねて表示'],
  '已定位 {n} / {total} · {rate}': [
    '{n} / {total} matched · {rate}',
    '{n} / {total} 特定 · {rate}',
  ],
  移除整个拼图: ['Remove puzzle', 'パズルを削除'],
  '该拼图的所有照片和记录将从当前浏览器移除。': [
    'Remove all photos and history for this puzzle from this browser?',
    'このパズルの写真と履歴をこのブラウザからすべて削除しますか？',
  ],
  移除补拍图: ['Remove photo', '追加写真を削除'],
  '将使用其余底图重新计算推荐位置。': [
    'Matches will be recalculated using the remaining photos.',
    '残りの写真で位置を再計算します。',
  ],
  经典蓝: ['Classic blue', 'クラシックブルー'],
  松石青: ['Teal', 'ティール'],
  橄榄绿: ['Olive', 'オリーブ'],
  紫罗兰: ['Violet', 'バイオレット'],
  玫瑰红: ['Rose', 'ローズ'],
  琥珀橙: ['Amber', 'アンバー'],
  石墨灰: ['Graphite', 'グラファイト'],
  仅本次生效: ['Session only', '今回のみ'],
  关: ['Off', '切'],
  开: ['On', '入'],
});

export function localizeControls() {
  document.documentElement.lang = locale;
  document.title = ui('拼图破解器');
  document.querySelector('meta[name="description"]').content =
    ui('拍下拼片，即可定位行列。照片在设备上处理。');
  for (const node of document.querySelectorAll('[data-text]'))
    node.textContent = ui(node.dataset.text);
  for (const node of document.querySelectorAll('[data-label]')) {
    const text = ui(node.dataset.label);
    node.setAttribute('aria-label', text);
    if (node.matches('button, select, a')) node.title = text;
  }
  document.getElementById('language').value = locale;
  document.getElementById('langBadge').textContent = { en: 'EN', ja: 'JA', 'zh-CN': '中' }[locale];
  const slider = document.querySelector('#grid .switch');
  slider.dataset.on = ui('开');
  slider.dataset.off = ui('关');
}
