// Local server transport. The static build replaces this module with a Web Worker.
export async function analyze(action, first, second, cellWidth = 0, useFrame = false) {
  let response;
  try {
    response = await fetch('/api/' + action, {
      method: 'POST',
      body: new Blob([first, second]),
      headers: {
        'Content-Type': 'application/octet-stream',
        'X-Board-Bytes': first.size,
        'X-Cell-Width': cellWidth,
        'X-Use-Frame': useFrame ? '1' : '0',
      },
    });
  } catch {
    throw new Error('本机服务未连接，请重新运行 start.bat。');
  }
  const result = await response.json();
  if (!response.ok) throw new Error(result.error || '照片处理失败');
  return result;
}
export const samplePath = (key) => '/sample/' + key;
