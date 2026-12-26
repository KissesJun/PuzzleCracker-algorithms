import { loadPyodide } from './runtime/pyodide.mjs';

export async function initialize(
  indexURL = new URL('./runtime/', import.meta.url).href,
  sources = fetch(new URL('./solver.json', import.meta.url)).then((response) => response.json()),
) {
  const [py, source] = await Promise.all([
    loadPyodide({ indexURL, packageBaseUrl: indexURL, packages: ['opencv-python', 'pillow'] }),
    sources,
  ]);
  // This is Pyodide's in-memory filesystem. Only program files are written here.
  py.FS.mkdir('puzzle_locator');
  for (const [name, text] of Object.entries(source)) {
    py.FS.writeFile('puzzle_locator/' + name, text);
  }
  return py.runPython('from puzzle_locator.runner import analyze\nanalyze');
}

let run;
async function handle({ data: { action, first, second, limit, cellWidth, useFrame } }) {
  try {
    if (!run) {
      run = await initialize();
      self.postMessage({ ready: true });
    }
    const a = new Uint8Array(await first.arrayBuffer());
    const b = new Uint8Array(await second.arrayBuffer());
    self.postMessage(JSON.parse(run(action, a, b, limit, cellWidth, useFrame)));
  } catch {
    const error = run
      ? '浏览器分析失败，请缩小图片后重试。'
      : '无法加载定位引擎，请检查网络后重试。';
    self.postMessage({ error, fatal: true });
  }
}

if (typeof self !== 'undefined') self.onmessage = handle;
