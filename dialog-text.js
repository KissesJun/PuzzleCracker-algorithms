import { translator } from './i18n.js';

export const dtext = translator({
  关闭: ['Close', '閉じる'],
  取消: ['Cancel', 'キャンセル'],
  确认移除: ['Remove', '削除する'],
  新建拼图: ['New puzzle', '新しいパズル'],
  选择整张拼图: ['Choose full image', '全体画像を選ぶ'],
  'JPG、PNG 或 WebP · 单张最多 20 MB': [
    'JPG, PNG or WebP · Up to 20 MB',
    'JPG・PNG・WebP、1枚20 MBまで',
  ],
  拍摄整图: ['Take a photo', '全体を撮影'],
  拼图名称: ['Puzzle name', 'パズル名'],
  '例如，冬日街景': ['e.g. Winter street', '例　冬の街並み'],
  拼图总片数: ['Piece count', 'ピース数'],
  '{n} 片': ['{n}', '{n}'],
  '按整图比例估算行列，创建后可以手动调整。': [
    'The image proportions help estimate the grid. You can adjust it later.',
    '画像の縦横比から行と列を推定します。作成後に調整できます。',
  ],
  开始定位: ['Start matching', '照合を開始'],
  '估算为 {cols} 列 × {rows} 行，共 {count} 格。可手动调整。': [
    'Estimated grid of {cols} columns × {rows} rows ({count} cells). You can adjust it later.',
    '推定は{cols}列 × {rows}行、計{count}マスです。後で調整できます。',
  ],
  更换整图: ['Change image', '画像を変更'],
  '请先选择整图。': ['Choose a full image first.', '先に全体画像を選んでください。'],
  我的拼图: ['My puzzles', 'マイパズル'],
  片数与网格: ['Pieces and grid', 'ピース数とグリッド'],
  '列数 · 横向': ['Columns', '列数（横）'],
  '行数 · 纵向': ['Rows', '行数（縦）'],
  '修改总片数会重新估算行列。不同品牌的网格可能不同，请以实物为准。行列从整图左上角开始，按拼片中心定位。':
    [
      'Changing the piece count updates the grid estimate. Check the actual layout, which varies by brand. Rows and columns start at the top left. Each piece is located by its center.',
      'ピース数を変えると行と列を再計算します。メーカーによって配置が異なるため、実物に合わせてください。左上から行と列を数え、ピースの中心で位置を決めます。',
    ],
  应用网格: ['Apply grid', 'グリッドを適用'],
  '当前共 {n} 格。': ['The grid has {n} cells.', '合計{n}マスです。'],
  '当前共 {n} 格，与输入片数不同，将采用实际行列。': [
    'The grid has {n} cells. This differs from the piece count. The grid will use the rows and columns you entered.',
    '合計{n}マスです。ピース数と異なるため、指定した行数と列数を優先します。',
  ],
  '{n} 条记录': ['History ({n})', '{n}件'],
  移除拼图: ['Remove puzzle', 'パズルを削除'],
  载入新示例: ['Load demo', 'デモを開く'],
  重新匹配: ['Match again', '再照合'],
  查看原图: ['View original', '元の画像を見る'],
  移除这条记录: ['Remove entry', 'この記録を削除'],
  匹配统计: ['Match stats', '照合統計'],
  匹配详情: ['Match details', '照合の詳細'],
  移除拼片: ['Remove piece', 'ピースを削除'],
  '同时移除本机的这张照片与匹配记录。': [
    'This removes the photo and its match history from this device.',
    'この端末から写真と照合記録を削除します。',
  ],
  使用帮助: ['Help', '使い方'],
  '1. 选择整图': ['1. Choose a full image', '1. 全体画像を選ぶ'],
  '点“新建拼图”，尽量只保留完整画面，裁去包装、桌面和白边。输入片数，点击片数可校正行列。': [
    'Select New puzzle. Crop out packaging, the table and white borders, keeping the entire picture. Enter the piece count. Tap the count later to adjust the grid.',
    '「新しいパズル」を選びます。絵柄全体を残して、箱や机、余白を切り取ります。ピース数を入力します。後からピース数をタップして行と列を調整できます。',
  ],
  '2. 上传或拍摄拼片': ['2. Add piece photos', '2. ピースの写真を追加する'],
  '用纯色背景，留一圈空隙并避开反光。支持一次选多张，每张一块。长按对比原图，轻点标记位置。背景不明确时使用整张照片。识别的边界有误时点“取消抠图”，可按原图或整个选框重新搜索。点“框选范围”可限制取图区域，框外内容不参与搜索。':
    [
      'Photograph one piece per image on a plain background. Leave a margin and avoid glare. You can select several photos at once. Hold a preview to see the original or tap to mark its location. If the background is unclear, the full photo is used. If the outline is wrong, turn off the cutout to search the full photo or the selected area. Draw a box to exclude everything outside it.',
      '無地の背景にピースを1つ置き、周囲に余白を残して反射を避けて撮影します。複数の写真を一度に選べます。プレビューを長押しすると元の画像、タップすると位置が表示されます。背景が不明瞭な場合は写真全体を使います。輪郭が違う場合は切り抜きを解除し、写真全体または選択範囲で再検索します。枠を指定すると枠外は検索から除かれます。',
    ],
  '3. 查看底图': ['3. Compare reference photos', '3. 参照画像を比べる'],
  '示例包含一张主图和左右两张补图。彩色边框和连线标明每张补图的覆盖范围。选择历史拼片会叠加支持本次定位的补图及拼片原像素。点“仅看主图”可对照。自己补拍时请保持足够的重叠区域，系统会自动对齐并重新检查历史。':
    [
      'The demo includes a main image and photos of the left and right sides. Colored outlines and lines show where each photo fits. Select a piece in history to overlay the original piece and supporting photos. Switch to the main image alone to compare. Make sure additional photos overlap the main image so the app can align them and recheck your history.',
      'デモには全体画像と左右の追加写真があります。色付きの枠と線で各写真の範囲を示します。履歴からピースを選ぶと、元のピースと位置が一致した写真を重ねて表示します。全体画像だけの表示に切り替えて比較できます。全体画像と重なる範囲を十分に残して写真を追加すると、自動で位置を合わせて履歴を再照合します。',
    ],
  本机保存: ['Local storage', '端末への保存'],
  '历史与图片仅保存在当前浏览器的站点数据中。清除数据、更换浏览器、设备或网址后不会自动同步。': [
    'Photos and history stay in this browser’s site data. Clearing that data deletes them. They do not sync across browsers, devices or site addresses.',
    '履歴と写真はこのブラウザのサイトデータにのみ保存されます。データを消去すると失われます。別のブラウザ、端末、URLには同期されません。',
  ],
});
