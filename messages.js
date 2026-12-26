import { translator } from './i18n.js';

// Desktop and browser engines use the same Chinese messages on the wire.
const t = translator({
  '本地存储空间不足，请清理浏览器空间后重试。': [
    'Your browser is low on storage. Free up space and try again.',
    'ブラウザの空き容量が不足しています。空き容量を増やしてからもう一度お試しください。',
  ],
  '无法访问本地存储，请检查浏览器的站点数据权限。': [
    'Check that your browser allows this site to store data.',
    'ブラウザでこのサイトのデータ保存が許可されているか確認してください。',
  ],
  '本地历史记录已损坏，无法读取。': [
    'The history saved on this device is damaged and cannot be opened.',
    'この端末に保存した履歴が破損しているため、読み込めません。',
  ],
  '本地历史记录格式不兼容，请检查应用版本。': [
    'This version of the app cannot read the saved history. Check for updates.',
    'このバージョンでは保存済みの履歴を読み込めません。更新がないか確認してください。',
  ],
  '缺少本机拼片轮廓，请检查浏览器站点数据。': [
    'Some piece outlines are missing. Check the site data in your browser.',
    '保存したピースの輪郭が見つかりません。ブラウザのサイトデータを確認してください。',
  ],
  '本地记录已变化，请刷新页面后再操作。': [
    'Your saved history has changed. Refresh the page before continuing.',
    '保存済みの履歴が変更されました。ページを再読み込みしてから操作してください。',
  ],
  '缺少本机照片，请检查浏览器站点数据。': [
    'Some saved photos are missing. Check the site data in your browser.',
    '保存した写真が見つかりません。ブラウザのサイトデータを確認してください。',
  ],
  '样例载入失败，请检查服务。': [
    'Could not load the example. Check that the service is available.',
    'サンプルを読み込めません。サービスが利用できるか確認してください。',
  ],
  '旧示例照片更新失败，请刷新后重试。已保留原记录。': [
    'Could not update the sample photos. Your history is intact. Refresh the page to retry.',
    'サンプル写真を更新できません。元の履歴は残っています。ページを再読み込みしてください。',
  ],
  '示例补图未能载入。': [
    'Could not load the extra sample photos.',
    'サンプルの追加写真を読み込めませんでした。',
  ],
  '示例补图未能载入。{reason}': [
    'Could not load the extra sample photos. {reason}',
    'サンプルの追加写真を読み込めませんでした。{reason}',
  ],
  '已添加过这张底图，请换一张不同的照片。': [
    'This reference photo is already in use. Choose another photo.',
    'この写真はすでに追加されています。別の写真を選んでください。',
  ],
  '正在对齐左侧实拍底图…': ['Aligning the left photo…', '左側の写真を位置合わせ中…'],
  '正在对齐右侧实拍底图…': ['Aligning the right photo…', '右側の写真を位置合わせ中…'],
  '正在定位 · {current} / {total}': [
    'Locating · {current} / {total}',
    '位置を検索中 · {current} / {total}',
  ],
  '正在处理图片，请稍后再试。': [
    'Still processing images. Try again shortly.',
    '画像を処理中です。しばらくしてからもう一度お試しください。',
  ],
  '正在对齐补拍图…': ['Aligning photo…', '追加写真の位置を調整中…'],
  '补图未能对齐，请多保留一些重叠区域。': [
    'Could not align the photo. Try again with more overlap.',
    '位置を合わせられませんでした。重なる範囲を広げて撮影してください。',
  ],
  '尚无可靠位置，请补拍或重新匹配。': [
    'No reliable match yet. Add a reference photo or try matching again.',
    '位置を特定できません。写真を追加するか、もう一度照合してください。',
  ],
  '请输入有效的片数和画幅尺寸。': [
    'Enter a valid piece count and image dimensions.',
    '正しいピース数と画像サイズを指定してください。',
  ],

  '本机服务未连接，请重新运行 start.bat。': [
    'Cannot connect to the local server. Run start.bat again.',
    'ローカルサーバーに接続できません。start.bat をもう一度実行してください。',
  ],
  照片处理失败: ['Could not process the photo.', '写真を処理できませんでした。'],
  离线资源已就绪: ['Ready to use offline.', 'オフラインで利用できます。'],
  '浏览器未能缓存资源，请保持网络连接': [
    'The browser could not save the app for offline use. Stay connected.',
    'オフライン用のデータを保存できません。ネット接続を維持してください。',
  ],
  '引擎加载中…': ['Loading engine…', 'エンジンを読み込み中…'],
  '分析超时，请尝试缩小图片。': [
    'Analysis timed out. Try a smaller image.',
    '解析がタイムアウトしました。画像を小さくしてお試しください。',
  ],
  '浏览器未能启动定位引擎，请刷新后重试。': [
    'Could not load the matching engine. Refresh the page and try again.',
    '照合エンジンを読み込めません。ページを再読み込みしてください。',
  ],
  '浏览器未能加载定位引擎，请刷新后重试。': [
    'Could not load the matching engine. Refresh the page and try again.',
    '照合エンジンを読み込めません。ページを再読み込みしてください。',
  ],
  '引擎已就绪，正在分析图片': ['Analyzing images…', '画像を解析中…'],
  '浏览器分析失败，请缩小图片后重试。': [
    'Your browser could not analyze the image. Try a smaller image.',
    'ブラウザで解析できません。画像を小さくしてもう一度お試しください。',
  ],
  '无法加载定位引擎，请检查网络后重试。': [
    'Could not load the matching engine. Check your connection and try again.',
    '照合エンジンを読み込めません。接続を確認してもう一度お試しください。',
  ],

  '请选择一张不超过 20 MB 的图片': [
    'Choose an image up to 20 MB.',
    '20 MB 以下の画像を選んでください。',
  ],
  '图片的短边至少 16 像素，长边最多 16000 像素，总像素不超过 3200 万': [
    'Each side must be 16–16,000 pixels. The image must be 32 megapixels or smaller.',
    '縦横はそれぞれ16～16,000ピクセル、画像全体は3,200万画素以下にしてください。',
  ],
  请使用静态图片: ['Use a still image.', '静止画像を選んでください。'],
  图片没有足够的可见区域: [
    'Too little of the image is visible. Choose an image with less transparency.',
    '画像の大部分が透明です。写っている部分が広い画像を選んでください。',
  ],
  '无法读取图片，请使用完好的 JPG、PNG 或 WebP 图片': [
    'Cannot read this image. Choose a valid JPG, PNG or WebP file.',
    '画像を読み込めません。正常な JPG、PNG、WebP ファイルを選んでください。',
  ],
  请在本机页面操作: [
    'Open the app on this device to continue.',
    'この端末のローカルページで操作してください。',
  ],
  没有找到这个示例: ['Example not found.', 'サンプルが見つかりません。'],
  没有找到这个页面: ['Page not found.', 'ページが見つかりません。'],
  图片数据长度无效: ['Invalid image size.', '画像データのサイズが正しくありません。'],
  '图片传输不完整，请重试': [
    'The image transfer was incomplete. Try again.',
    '画像の転送が中断されました。もう一度お試しください。',
  ],
  未知操作: ['Unknown action.', '不明な操作です。'],
  请发送二进制图片: ['Send the image as binary data.', '画像をバイナリ形式で送信してください。'],
  请提供完整图片长度: [
    'Provide the total image size in bytes.',
    '画像データ全体のバイト数を指定してください。',
  ],
  需要两张图片: ['Choose two images.', '画像を2枚選んでください。'],
  '单张图片不能超过 20 MB': [
    'Each image must be 20 MB or less.',
    '画像は1枚あたり 20 MB 以下です。',
  ],
  网格宽度无效: ['Invalid grid width.', 'グリッドの幅が正しくありません。'],
  '图片无法分析，请尝试缩小图片或重新拍摄': [
    'Cannot analyze this image. Try a smaller image or retake the photo.',
    '画像を解析できません。画像を小さくするか、写真を撮り直してください。',
  ],
  '传输超时，请重试': [
    'The transfer timed out. Try again.',
    '転送がタイムアウトしました。もう一度お試しください。',
  ],
});

export function localMessage(text) {
  if (typeof text !== 'string') return text;
  const progress = /^正在定位 · (\d+) \/ (\d+)$/.exec(text);
  if (progress) {
    const [, current, total] = progress;
    return t('正在定位 · {current} / {total}', { current, total });
  }
  // Workspace wraps one existing error when loading its optional sample photos.
  const prefix = '示例补图未能载入。';
  if (text.startsWith(prefix) && text.length > prefix.length) {
    return t('示例补图未能载入。{reason}', { reason: t(text.slice(prefix.length)) });
  }
  return t(text);
}
