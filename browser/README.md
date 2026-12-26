# 浏览器本地定位

网页通过 Web Worker 在本机运行 [Pyodide](https://pyodide.org/en/stable/usage/packages-in-pyodide.html) 和仓库里的 Python 定位代码。服务器只分发程序和公开示例。用户选择的图片以 Blob 传入 Worker，在内存中解码，不发往服务器。

## 运行与测试

在仓库根目录执行下列命令。已安装桌面版依赖时可直接开始构建。首次构建需联网下载固定版本的运行库，脚本自动核对 SHA-256。Node.js 22.7 以上仅用于回归测试，无需安装 npm 包。

```powershell
python -m pip install -r requirements.txt
python browser/build.py
node --test tests/analysis.test.mjs tests/i18n.test.mjs browser/wasm.test.mjs
python -m http.server 8866 --bind 127.0.0.1 --directory dist
```

打开 [本机静态预览](http://127.0.0.1:8866/)。可将构建结果部署在 HTTPS 域名根目录或项目子目录。保留网址末尾的 `/`，确保服务器以 JavaScript 类型返回 `.mjs`，以 `application/wasm` 返回 `.wasm`。请勿将源代码目录、个人照片或密钥放入 `dist`。

## 更新 GitHub Pages

在仓库根目录执行 `python tests/check.py --static`。构建和公开文件检查通过后，用 `python deploy/pages.py <新目录>` 生成独立快照，包含 `.nojekyll` 和完整的离线运行库。脚本只生成本机文件。发布分支是 `gh-pages`，Pages 来源为该分支的根目录。用普通提交将快照同步到该分支，保证换行与原始字节一致，否则浏览器的完整性检查会失败。不要推送本地相册、凭据或源码目录。Azure 使用相同构建，按 [发布说明](../deploy/README.md) 单独更新。

## 离线检查

1. 初次打开时保持联网，等浏览器缓存约 30 MB 的程序和示例。支持 Service Worker 且存储空间充足的浏览器才可离线重开。
2. 等示例定位完成，在终端按 Ctrl+C 关闭预览服务。在同一个浏览器中普通刷新原网址。
3. 打开历史拼片，尝试重新匹配或导入新的拼片。用浏览器的网络面板检查，定位期间不会提交照片。

浏览器按站点保存照片和历史。更换浏览器、网址或端口会切换存储空间。清除站点数据会同时删除缓存、照片和历史。发布新版后，浏览器会核对并复用相同的程序文件，只下载缺少或有变化的部分。安装完成后刷新即可使用新版本，当前页面不会被强制刷新。更新未完成时保留原有离线版本。

## 性能与资源

触屏或低内存设备把分析底图的长边限制为 1000 像素，其他设备定位时为 1600 像素，补拍配准时为 1360 像素。返回的位置已换算至原始图片坐标。低分辨率可能遗漏微小纹理，可补拍局部，或使用桌面版。引擎串行处理任务，空闲 90 秒后释放 Worker。

运行库和许可文本在构建后位于 `dist/runtime/`。Pyodide 和 CPython 的许可见 `LICENSE.txt`，其余依赖的许可随各自的 wheel 文件分发。
