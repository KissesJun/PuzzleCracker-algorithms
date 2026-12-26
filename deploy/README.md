# 在 Azure 免费层发布浏览器版

浏览器版将定位引擎、界面和仓库示例放在同一个静态站点。用户选取的照片在浏览器的 Web Worker 内计算。Azure 提供页面和程序文件，浏览器首次加载运行时需要联网。线上站点和本机工作台的地址不同，各自使用独立的浏览器存储。

## 准备

在 Azure 门户里选定本项目专用的 **Static Web Apps · Free** 站点，复制“概述”中的默认 HTTPS 地址。这个站点应允许使用部署令牌。发布脚本不会创建或修改资源套餐，也不会操作 GitHub。请确保你有权替换站点的生产内容。

安装 Python 3.11 或更新版本和 Node.js。在仓库根目录打开 PowerShell。下列命令把发布工具安装到本项目的 `.venv`，可跳过已有的步骤。若已用其他虚拟环境，请使用对应的 Python 路径。

```powershell
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r deploy\requirements.txt
npm.cmd install --prefix .venv\swa @azure/static-web-apps-cli
$env:Path = "$PWD\.venv\swa\node_modules\.bin;$env:Path"
```

## 构建和本地检查

```powershell
.\.venv\Scripts\python.exe browser\build.py
.\.venv\Scripts\python.exe deploy\publish.py --dist dist
```

初次构建会下载并核验浏览器运行时。第二条命令只在本地检查，不调用 Azure。用同一套 Python 和 Pillow 构建并验证，可避免图片编码差异。

脚本核对允许公开的文件名、运行时及公开样图的 SHA-256、界面和计算源码。发现未知文件、被替换的样图、疑似凭据或超限时会停止。在发布前仍需审阅修改过的源码，自动检查不能识别所有敏感信息。不要把照片、账号、密钥或本地历史写进源码或 `dist`。

## 发布到指定站点

**以下命令会替换所选站点的生产内容。** 将示例地址换成门户显示的默认 HTTPS 地址，然后在微软窗口中登录。无需在代码、命令行或聊天中填写令牌。

```powershell
.\.venv\Scripts\python.exe deploy\publish.py --dist dist --publish --host https://example.1.azurestaticapps.net/
```

- 默认通过 [Microsoft Azure Identity 交互式登录](https://learn.microsoft.com/en-us/python/api/azure-identity/azure.identity.interactivebrowsercredential?view=azure-python) 获取内存凭据。若已有 Azure CLI 会话，可附加 `--auth cli`。
- 若账号有多个目录，可用 `--tenant` 指定 Microsoft Entra 目录 ID。若当前账号没有列举全部站点的权限，可将 `--host` 替换为 `--subscription 订阅ID --group 资源组名 --app 站点名`，直接核对指定资源。
- 脚本要求目标唯一且采用 Free 计划。只有核验通过才读取部署令牌，通过子进程环境交给 [SWA CLI](https://learn.microsoft.com/en-us/azure/static-web-apps/static-web-apps-cli-deploy)。程序只发布经过核验的临时静态目录，并附带 WebAssembly 和模块所需的 [MIME 与安全配置](https://learn.microsoft.com/en-us/azure/static-web-apps/configuration)。

## 上线核验

脚本会读取线上首页、计算入口、Worker 和算法文件，和本地构建内容逐字节比较。若提示尚未验证到新版本，先看 Azure 门户中的部署状态，等待分发完成后再刷新。打开默认 HTTPS 地址，运行示例并检查定位、补拍图和历史回看。浏览器网络面板应显示同源静态文件请求，选择个人拼片时不应出现传送照片的 POST 请求。

Free 计划单环境上限 250 MB，每站全部环境合计 500 MB、最多 15,000 个文件。订阅每月共享 100 GB 流量，超额可能暂停服务，免费层没有可用性 SLA。发布脚本只检查本次静态包，已有环境和其他站点的用量请在门户确认。详见 [Azure 官方配额](https://learn.microsoft.com/en-us/azure/static-web-apps/quotas) 和 [免费层价格说明](https://azure.microsoft.com/en-us/pricing/details/app-service/static/)。
