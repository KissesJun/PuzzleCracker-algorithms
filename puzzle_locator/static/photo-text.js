import { translator } from './i18n.js';

export const t = translator({
  取消: ['Cancel', 'キャンセル'],
  相机照片: ['Camera photo', 'カメラで撮影した写真'],
  拍摄照片: ['Take a photo', '写真を撮る'],
  拍照: ['Capture', '撮影'],
  相机预览: ['Camera preview', 'カメラのプレビュー'],
  '请允许浏览器使用相机。': [
    'Allow your browser to use the camera.',
    'ブラウザでカメラの使用を許可してください。',
  ],
  '镜头正对拼图，避开反光和阴影。': [
    'Point the camera straight at the puzzle. Avoid glare and shadows.',
    'パズルを正面から撮影し、反射や影を避けてください。',
  ],
  '请点击拍照按钮使用相机。': [
    'Tap the camera button to take a photo.',
    '撮影ボタンを押してカメラを起動してください。',
  ],
  '当前浏览器环境无法使用相机，请使用本机地址打开或从相册选择照片。': [
    'The camera is unavailable here. Open the app on localhost or choose a saved photo.',
    'この環境ではカメラを使えません。localhost で開くか、保存済みの写真を選んでください。',
  ],
  '无法启动系统相机，请从相册选择照片。': [
    'The camera app could not open. Choose a saved photo.',
    'カメラアプリを開けません。保存済みの写真を選んでください。',
  ],
  '相机已断开，请重新拍照或从相册选择。': [
    'The camera disconnected. Try again or choose a saved photo.',
    'カメラの接続が切れました。撮り直すか、保存済みの写真を選んでください。',
  ],
  '相机权限未开启，请从相册选择照片。': [
    'Camera access is blocked. Allow access or choose a saved photo.',
    'カメラの使用を許可するか、保存済みの写真を選んでください。',
  ],
  '未检测到相机，请从相册选择照片。': [
    'No camera found. Choose a saved photo.',
    'カメラが見つかりません。保存済みの写真を選んでください。',
  ],
  '相机可能被其他应用占用，请从相册选择照片。': [
    'Another app may be using the camera. Choose a saved photo.',
    '別のアプリがカメラを使用している可能性があります。保存済みの写真を選んでください。',
  ],
  '相机无法启动，请从相册选择照片。': [
    'The camera could not start. Choose a saved photo.',
    'カメラを起動できません。保存済みの写真を選んでください。',
  ],
  '无法生成照片，请在相册中选择不超过 20 MB 的 JPG 图片。': [
    'Could not create the photo. Choose a JPG up to 20 MB.',
    '写真を作成できません。20 MB 以下の JPG 画像を選んでください。',
  ],
  '图片短边至少 16 像素，长边最多 16000 像素，总像素不超过 3200 万。': [
    'Each side must be 16–16,000 pixels. The image must be 32 megapixels or smaller.',
    '縦横はそれぞれ16～16,000ピクセル、画像全体は3,200万画素以下にしてください。',
  ],
  '请使用静态图片。': ['Choose a still image.', '静止画を選んでください。'],
  '请选择有效的 JPG、PNG 或 WebP 图片。': [
    'Choose a valid JPG, PNG or WebP image.',
    '有効な JPG、PNG、WebP 画像を選んでください。',
  ],
  '请选择非空且不超过 20 MB 的图片。': [
    'Choose a non-empty image file up to 20 MB.',
    '空のファイルは使えません。20 MB 以下の画像を選んでください。',
  ],
  '文件类型与图片内容不符，请重新选择图片。': [
    'The file type does not match the image. Choose another file.',
    'ファイルの種類と画像の形式が一致しません。別の画像を選んでください。',
  ],
  '此浏览器无法读取 HEIC 照片，请先在相册中导出为 JPG。': [
    'This browser cannot open HEIC photos. Export the photo as a JPG first.',
    'このブラウザでは HEIC 画像を開けません。JPG 形式で書き出してからお試しください。',
  ],
  '图片损坏或浏览器无法读取，请重新选择。': [
    'This image is damaged or unsupported. Choose another image.',
    '画像が破損しているか、このブラウザでは開けません。別の画像を選んでください。',
  ],
  '搜索框超出原图或尺寸过小，请重新框选。': [
    'The selection is too small or outside the photo. Draw a new box.',
    '選択範囲が小さすぎるか、画像からはみ出しています。選択し直してください。',
  ],
  '无法读取选区，请缩小范围后重试。': [
    'Could not read the selection. Try a smaller area.',
    '選択範囲を読み込めません。範囲を狭めてお試しください。',
  ],
  框选搜索范围: ['Select search area', '検索範囲を選択'],
  '在原图上拖动划框，松开后可重新画。框内是最大搜索范围，未识别到可靠轮廓时会使用整个框。': [
    'Drag to set the search area. Drag again to redraw it. If the piece outline is unclear, the entire selection is used.',
    'ドラッグで検索範囲を指定します。何度でも選び直せます。ピースの輪郭が不明瞭な場合は、選択範囲全体を使います。',
  ],
  未抠图的原始照片: ['Original photo with background', '背景を含む元の写真'],
  恢复整图: ['Use full photo', '写真全体に戻す'],
  精确调整像素范围: ['Adjust in pixels', 'ピクセル単位で調整'],
  '左上角 X': ['Top-left X', '左上の X 座標'],
  '左上角 Y': ['Top-left Y', '左上の Y 座標'],
  宽度: ['Width', '幅'],
  高度: ['Height', '高さ'],
  确认范围: ['Apply', '範囲を確定'],
  '整图 · {w} × {h} 像素': ['Full photo · {w} × {h} px', '写真全体 · {w} × {h} px'],
  '框选 · {w} × {h} 像素': ['Selection · {w} × {h} px', '選択範囲 · {w} × {h} px'],
  '宽高至少 16 像素，坐标须为整数且不能越界。': [
    'Use whole pixels within the photo. Width and height must each be at least 16 px.',
    '画像内の座標を整数で指定し、幅と高さをそれぞれ16ピクセル以上にしてください。',
  ],
  原图: ['Original', '元画像'],
  查看原图: ['View original', '元画像を表示'],
  '轻点标记位置，按住查看原图': [
    'Tap to mark the location. Hold to see the original.',
    'タップで位置を表示し、長押しで元画像を確認できます。',
  ],
  '轻点标记位置，按住空格或回车对比原图，Shift 加回车展开原图。': [
    'Tap to mark the location. Hold Space or Enter to compare with the original. Press Shift+Enter to open it.',
    'タップで位置を表示します。スペースキーか Enter キーを押している間は元画像が表示されます。Shift + Enter で元画像を拡大します。',
  ],
});
