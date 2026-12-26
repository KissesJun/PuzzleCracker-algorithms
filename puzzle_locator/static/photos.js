import { t } from './photo-text.js';

// Keep the upload limits in sync with puzzle_locator/images.py.
const MAX_BYTES = 20 * 1024 * 1024;

function checkSize(width, height) {
  if (
    Math.min(width, height) < 16 ||
    Math.max(width, height) > 16000 ||
    width * height > 32_000_000
  ) {
    throw new Error(t('图片短边至少 16 像素，长边最多 16000 像素，总像素不超过 3200 万。'));
  }
}

function imageType(data) {
  const bytes = new Uint8Array(data);
  const view = new DataView(data);
  const tag = (i) => String.fromCharCode(...bytes.subarray(i, i + 4));
  // Check dimensions before allocating large decoder buffers when the size is
  // present in our header window. Validate the decoded image in all cases.
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    let i = 2;
    while (i + 9 <= bytes.length && bytes[i++] === 0xff) {
      const marker = bytes[i++];
      if (marker === 0xda || marker === 0xd9) break;
      if (marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker)) {
        checkSize(view.getUint16(i + 5), view.getUint16(i + 3));
        break;
      }
      i += view.getUint16(i);
    }
    return 'image/jpeg';
  }
  if (
    bytes.length >= 33 &&
    view.getUint32(0) === 0x89504e47 &&
    view.getUint32(4) === 0x0d0a1a0a &&
    tag(12) === 'IHDR'
  ) {
    checkSize(view.getUint32(16), view.getUint32(20));
    // An APNG animation control chunk must precede the first image data chunk.
    for (let i = 33; i + 12 <= bytes.length; i += view.getUint32(i) + 12) {
      if (tag(i + 4) === 'IDAT') break;
      if (tag(i + 4) === 'acTL') throw new Error(t('请使用静态图片。'));
    }
    return 'image/png';
  }
  if (tag(0) === 'RIFF' && tag(8) === 'WEBP' && ['VP8 ', 'VP8L', 'VP8X'].includes(tag(12))) {
    if (tag(12) === 'VP8X' && bytes[20] & 2) throw new Error(t('请使用静态图片。'));
    if (bytes.length >= 30) {
      if (tag(12) === 'VP8X') {
        const size = (i) => 1 + view.getUint16(i, true) + bytes[i + 2] * 65536;
        checkSize(size(24), size(27));
      } else if (tag(12) === 'VP8L') {
        const bits = view.getUint32(21, true);
        checkSize(1 + (bits & 0x3fff), 1 + ((bits >>> 14) & 0x3fff));
      } else {
        checkSize(view.getUint16(26, true) & 0x3fff, view.getUint16(28, true) & 0x3fff);
      }
    }
    return 'image/webp';
  }
  if (tag(4) === 'ftyp' && ['heic', 'heix', 'mif1', 'hevc', 'hevx'].includes(tag(8))) {
    return 'image/heic';
  }
  throw new Error(t('请选择有效的 JPG、PNG 或 WebP 图片。'));
}

async function jpeg(source, width, height) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  try {
    const context = canvas.getContext('2d', { alpha: false });
    context.drawImage(source, 0, 0, width, height);
    const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.93));
    if (!blob?.size || blob.size > MAX_BYTES) throw new Error();
    return blob;
  } catch {
    throw new Error(t('无法生成照片，请在相册中选择不超过 20 MB 的 JPG 图片。'));
  } finally {
    canvas.width = canvas.height = 0;
  }
}

// Keep the original Blob intact. Only the selected pixels go to the matcher.
export async function searchImage(src, original, region) {
  if (!region) return { blob: original, mapOutline: (points) => points };
  const photo = new Image();
  photo.src = src;
  await photo.decode();
  const { x, y, width, height } = region;
  if (
    ![x, y, width, height].every(Number.isInteger) ||
    Math.min(x, y) < 0 ||
    Math.min(width, height) < 16 ||
    x + width > photo.naturalWidth ||
    y + height > photo.naturalHeight
  ) {
    throw new Error(t('搜索框超出原图或尺寸过小，请重新框选。'));
  }
  const scale = Math.min(1, 1800 / Math.max(width, height));
  const w = Math.round(width * scale),
    h = Math.round(height * scale);
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  try {
    canvas.getContext('2d').drawImage(photo, x, y, width, height, 0, 0, w, h);
    const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
    if (!blob) throw new Error(t('无法读取选区，请缩小范围后重试。'));
    return {
      blob,
      mapOutline: (points) =>
        points?.map(([u, v]) => [x + (u * width) / w, y + (v * height) / h]) ?? null,
    };
  } finally {
    canvas.width = canvas.height = 0;
  }
}

export async function prepare(blob, name) {
  if (!(blob instanceof Blob) || !blob.size || blob.size > MAX_BYTES) {
    throw new Error(t('请选择非空且不超过 20 MB 的图片。'));
  }
  const type = imageType(await blob.slice(0, 256 * 1024).arrayBuffer());
  const declared = blob.type
    .split(';')[0]
    .toLowerCase()
    .replace(/^image\/jpg$/, 'image/jpeg')
    .replace(/^image\/heif$/, 'image/heic');
  if (declared && declared !== 'application/octet-stream' && declared !== type) {
    throw new Error(t('文件类型与图片内容不符，请重新选择图片。'));
  }
  name = name || blob.name || t('相机照片');
  if (!declared || declared === 'application/octet-stream') blob = blob.slice(0, blob.size, type);
  // Image dimensions include EXIF orientation. For common formats keep the
  // original bytes so the server can apply the same orientation exactly once.
  const photo = new Image();
  const url = URL.createObjectURL(blob);
  try {
    photo.src = url;
    try {
      await photo.decode();
    } catch {
      throw new Error(
        type === 'image/heic'
          ? t('此浏览器无法读取 HEIC 照片，请先在相册中导出为 JPG。')
          : t('图片损坏或浏览器无法读取，请重新选择。'),
      );
    }
    const { naturalWidth: width, naturalHeight: height } = photo;
    checkSize(width, height);
    if (type === 'image/heic') {
      blob = await jpeg(photo, width, height);
      name = name.replace(/\.hei[cf]$/i, '') + '.jpg';
    }
    return { blob, width, height, name };
  } finally {
    URL.revokeObjectURL(url);
  }
}

function nativeCapture() {
  return new Promise((resolve, reject) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'image/*';
    input.setAttribute('capture', 'environment');
    input.hidden = true;
    document.body.append(input);
    let timer;
    function finish() {
      clearTimeout(timer);
      window.removeEventListener('focus', onFocus);
      input.remove();
      resolve(input.files?.[0] || null);
    }
    // Older mobile pickers may omit "cancel". Let "change" arrive first.
    const onFocus = () => {
      timer = setTimeout(finish, 1200);
    };
    if (!('oncancel' in input)) window.addEventListener('focus', onFocus, { once: true });
    input.onchange = input.oncancel = finish;
    try {
      input.click();
    } catch {
      reject(new Error(t('无法启动系统相机，请从相册选择照片。')));
      finish();
    }
  });
}

function preview() {
  return `
  <section><strong id="cameraTitle">${t('拍摄照片')}</strong><button type="button" class="outline">${t('取消')}</button></section>
  <video muted playsinline aria-label="${t('相机预览')}"></video>
  <section><small role="status">${t('请允许浏览器使用相机。')}</small>
    <button type="button" class="shutter primary" disabled>${t('拍照')}</button></section>`;
}

function desktopCapture() {
  return new Promise((resolve, reject) => {
    const dialog = document.createElement('dialog');
    dialog.className = 'photo-preview';
    dialog.setAttribute('aria-labelledby', 'cameraTitle');
    dialog.innerHTML = preview();
    dialog.onclick = (event) => event.stopPropagation();
    const video = dialog.querySelector('video');
    const shutter = dialog.querySelector('.shutter');
    const status = dialog.querySelector('small');
    const stop = (stream) => stream?.getTracks().forEach((track) => track.stop());
    let finished = false;
    let stream;
    function finish(blob, error) {
      if (finished) return;
      finished = true;
      window.removeEventListener('pagehide', cancel);
      document.removeEventListener('visibilitychange', onVisibility);
      stop(stream);
      video.srcObject = null;
      if (dialog.open) dialog.close();
      dialog.remove();
      if (error) reject(error);
      else resolve(blob);
    }
    const cancel = () => finish(null);
    const onVisibility = () => {
      if (document.hidden) cancel();
    };
    dialog.querySelector('button').onclick = dialog.oncancel = dialog.onclose = cancel;
    shutter.onclick = async () => {
      shutter.disabled = true;
      try {
        checkSize(video.videoWidth, video.videoHeight);
        finish(await jpeg(video, video.videoWidth, video.videoHeight));
      } catch (error) {
        finish(null, error);
      }
    };
    document.body.append(dialog);
    window.addEventListener('pagehide', cancel);
    document.addEventListener('visibilitychange', onVisibility);
    async function open() {
      try {
        dialog.showModal();
        stream = await navigator.mediaDevices.getUserMedia({
          audio: false,
          video: { facingMode: { ideal: 'environment' }, width: { ideal: 1920 } },
        });
        // The user can close the dialog while permission is pending.
        if (finished) return stop(stream);
        video.srcObject = stream;
        stream.getVideoTracks()[0].onended = () =>
          finish(null, new Error(t('相机已断开，请重新拍照或从相册选择。')));
        await video.play();
        status.textContent = t('镜头正对拼图，避开反光和阴影。');
        shutter.disabled = false;
      } catch (error) {
        const cause =
          {
            NotAllowedError: '相机权限未开启，请从相册选择照片。',
            NotFoundError: '未检测到相机，请从相册选择照片。',
            NotReadableError: '相机可能被其他应用占用，请从相册选择照片。',
          }[error.name] || '相机无法启动，请从相册选择照片。';
        finish(null, new Error(t(cause)));
      }
    }
    open();
  });
}

export async function takePhoto() {
  if (navigator.userActivation && !navigator.userActivation.isActive) {
    throw new Error(t('请点击拍照按钮使用相机。'));
  }
  if (
    /Android|iPhone|iPad|iPod/i.test(navigator.userAgent) ||
    (navigator.maxTouchPoints > 1 && matchMedia('(pointer: coarse)').matches)
  ) {
    return nativeCapture();
  }
  if (!navigator.mediaDevices?.getUserMedia) {
    throw new Error(t('当前浏览器环境无法使用相机，请使用本机地址打开或从相册选择照片。'));
  }
  return desktopCapture();
}
