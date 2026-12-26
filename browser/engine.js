// Same interface as the desktop server. Only static program files are fetched.
export const samplePath = (key) =>
  './sample/' + key + (['tower', 'moon', 'city'].includes(key) ? '.png' : '.jpg');

let worker;
let idle;
let queue = Promise.resolve();

function notify(phase, message) {
  window.dispatchEvent(new CustomEvent('puzzle-engine', { detail: { phase, message } }));
}

async function offlineCache() {
  const sw = navigator.serviceWorker;
  if (!sw) return false;
  const registration = await sw.register(new URL('./service-worker.js', import.meta.url));
  if (sw.controller) return true;
  // Await clients.claim() so the first analysis uses the local bundle, too.
  return new Promise((resolve) => {
    const installing = registration.installing;
    const timer = setTimeout(() => finish(false), 60000);
    function finish(ready) {
      clearTimeout(timer);
      sw.removeEventListener('controllerchange', controlled);
      installing?.removeEventListener('statechange', changed);
      resolve(ready);
    }
    function controlled() {
      finish(Boolean(sw.controller));
    }
    function changed() {
      if (installing?.state === 'redundant') finish(false);
    }
    sw.addEventListener('controllerchange', controlled);
    installing?.addEventListener('statechange', changed);
    changed();
  });
}

const cache =
  typeof window !== 'undefined' &&
  offlineCache()
    .catch(() => false)
    .then((ready) => {
      if (ready) notify('offline', '离线资源已就绪');
      else notify('online-only', '浏览器未能缓存资源，请保持网络连接');
    });

function release() {
  worker?.terminate();
  worker = undefined;
}

async function solve(action, first, second, cellWidth, useFrame) {
  clearTimeout(idle);
  if (!worker) notify('loading', '正在启动本地引擎，首次需下载约 30 MB');
  await cache;
  worker ??= new Worker(new URL('./worker.js', import.meta.url), { type: 'module' });
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => fail('分析超时，请尝试缩小图片。'), 180000);
    function fail(message) {
      clearTimeout(timer);
      release();
      reject(new Error(message));
    }
    worker.onerror = worker.onmessageerror = () => fail('浏览器未能启动定位引擎，请刷新后重试。');
    worker.onmessage = ({ data }) => {
      if (data.ready) return notify('ready', '引擎已就绪，正在分析图片');
      clearTimeout(timer);
      if (data.fatal) return fail(data.error);
      idle = setTimeout(release, 90000);
      if (data.error) reject(new Error(data.error));
      else resolve(data);
    };
    const compact = navigator.deviceMemory <= 4 || navigator.maxTouchPoints > 0;
    const limit = compact ? 1000 : action === 'register' ? 1360 : 1600;
    worker.postMessage({ action, first, second, limit, cellWidth, useFrame });
  });
}

export async function analyze(action, firstBlob, secondBlob, cellWidth = 0, useFrame = false) {
  if (!['locate', 'register'].includes(action)) throw new Error('未知操作');
  if (!firstBlob?.size || !secondBlob?.size) throw new Error('需要两张图片');
  if (Math.max(firstBlob.size, secondBlob.size) > 20 * 1024 * 1024) {
    throw new Error('单张图片不能超过 20 MB');
  }
  // One worker and one SIFT pyramid at a time, including during batch imports.
  const result = queue.then(() => solve(action, firstBlob, secondBlob, cellWidth, useFrame));
  queue = result.catch(() => {});
  return result;
}
