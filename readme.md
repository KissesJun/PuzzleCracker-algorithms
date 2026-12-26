
# Puzzle Cracker · 拼图破解器

[GitHub Pages](https://kissesjun.github.io/PuzzleCracker-algorithms/) · [Azure](https://delightful-tree-0d95ea51e.3.azurestaticapps.net/) · [浏览器版构建](browser/README.md) · [Azure 发布](deploy/README.md)

选一张完整参考图，再拍一张拼片。工作台在整图上画出轮廓，给出中心像素、所在行列和建议旋转角。可以继续添加参考图、批量导入拼片、回看历史。

## 快速体验

首次打开默认英文。点顶栏调色板右边的地球图标可以切换 **English、日本語、中文**。点调色板选择预设色、自定义取色或输入六位十六进制色值。**恢复默认** 可还原经典蓝。语言和颜色会在当前浏览器中保存，切换时保留照片、缩放和历史。GitHub Pages、Azure 和本机地址各自保存数据，请固定使用同一入口和浏览器。

1. 首次打开会计算东京夜景 demo。在 **底图 3** 查看一张主图和两张实拍补图。系统把补图按透视关系投影到主图，彩色框及连线对应各自的缩略图。点击一张补图单独查看，点击主图恢复全部范围。覆盖率按在主图内的面积计算，有重叠时总和可大于 100%。
2. 在 **拼片历史** 切换 01、02，观察右侧和左侧补图随定位改变。只有支持这个位置的照片参与局部叠加。拼片会按匹配得到的角度、大小和位置贴到画面上。点 **仅看主图** 可隐藏照片叠层，点 **恢复叠加** 可对照。点 **全部位置** 再选编号可跳回对应拼片。
3. 按住 **拼片 02** 约 0.2 秒对比实拍原图，松开返回抠图。轻点预览在整图上显示细轮廓。点右下角的展开图标可单独看原图。
4. 选择 **拼片 05**。低分辨率主图不足以找到这一块，右侧实拍能提供额外细节。蓝色单片应在第 11 行、第 38 列附近，证据较弱时请对照实物。手动移除的示例补图可用 **试用左右两张实拍补图** 恢复。

示例 01 铁塔和 03 街区是仓库整图中的 168 × 168 像素矩形区域，完整保留四角，供测试普通局部照片匹配。示例 02 窗格和 05 蓝色单片是仓库里的实拍照片。位置由同一匹配流程算出。

## 用自己的拼图

- 点 **新建拼图**，选择或拍摄正对整幅画面的照片。裁去包装、桌面与边框。输入片数，横版 1000 片默认 40 列 × 25 行，500 片默认 25 列 × 20 行。行列从左上角的第 1 行、第 1 列开始。网格按片数和画幅估算，请点片数按实物校正。实际片数与等分网格可能不同。
- 选 **上传拼片** 或 **拍照**，每张照片放一块，也可一次选择多张。尽量用单色背景，留一圈空隙，避开反光。支持 JPG、PNG 和 WebP，单张不超过 20 MB、3200 万像素，短边至少 16 像素，长边最多 16000 像素。手机浏览器可解码的 HEIC 会先在本机转为 JPG。
- 背景不明确时，系统会按整张照片搜索。点 **框选范围** 可以拖出最大搜索框，也可以输入原图像素坐标。框外内容不会参与定位。点击 **调整搜索框 → 恢复整图 → 确认范围** 即可撤销，原始照片始终保留。只有明确的外部透明区域或四边和外围一致的纯色背景才用于抠图。发现轮廓有误时，点 **取消抠图**，整张照片或选定范围会重新参与匹配。该选项按拼片保存，点 **自动抠图** 可恢复。
- 在 **底图** 添加同一画面的网络参考图文件、整幅重拍或局部特写。补图必须能直接与主图找到足够重叠的图案。没有通过几何与亮度检查的照片会标记为未对齐。可以删除单张补图，余下结果会重新汇总。
- 选中拼片后直接看行列、旋转提示和推荐分。点 **详情** 查看像素坐标、各张底图的分数和位置，也可记录实物复核结果。**匹配统计** 分开显示命中率与人工复核正确率。命中指系统给出单一位置。推荐度按归一化相关性、局部特征和多图一致性评分，不能作为正确概率。相近分段至少积累 5 条其他复核后才展示历史正确率。
- 记录保存在当前浏览器。localStorage 存项目、网格与历史摘要，IndexedDB 存照片与轮廓。更换设备、浏览器、域名或端口不会自动同步。清理站点数据会移除历史，请自行保留原始照片。没有接入账号服务。

## Windows 本机启动

准备 Python 3.11 或更新版本。双击仓库根目录的 **start.bat**，浏览器会打开 [本机工作台](http://127.0.0.1:8766/)。本机已有兼容依赖时直接使用，否则脚本首次联网在项目的 `.puzzle-venv` 内安装依赖。关掉服务器窗口或按 Ctrl+C 停止。再次双击继续使用，端口上已有本应用时会复用它。

手动启动可在仓库根目录运行以下 PowerShell 命令。

```powershell
python -m venv .puzzle-venv
.\.puzzle-venv\Scripts\python.exe -m pip install -r requirements.txt
.\.puzzle-venv\Scripts\python.exe -m puzzle_locator --open
```

本机版只监听 127.0.0.1，照片通过回环接口交给本机 Python 计算。手机请打开在线 HTTPS 地址。在线版首次加载约 30 MB，之后在本机 Web Worker 中运行 OpenCV。支持 Service Worker 且空间充足时可以离线重开。发布新版后请先关掉旧标签页再打开。

## 流程与限制

原始 Plan A 通过 AKAZE、FLANN 和单应矩阵画匹配连线。Plan B 试验了网格平均颜色，Plan C 是切块实验。原文件和素材均保留。新入口在 `puzzle_locator` 下，WebAssembly 和桌面共用 Python 算法。

1. 解码时校正相机方向。透明图沿 Alpha 通道取轮廓，实拍图根据边缘背景的亮度和色度分割。预览沿轮廓外扩 8 个原图像素，保持原比例。无法可靠分割时保留整张照片。
2. 用多尺度 SIFT 匹配，RANSAC 估计旋转、平移和缩放。将候选模板在全图扫描，检查相关性、次峰及几何一致性。局部证据不足时尝试多个方向和网格尺度。重复、纯色、强透视、遮挡或过小的拼片可能无法定位。
3. 补拍图用单应矩阵映射到主图。对投影中心按网格距离分组，融合支持同一位置的证据，强冲突时提示位置不唯一。主图存在拼接接缝或透视畸变时，估算格子可能偏移。

## 固定回归测试

使用已安装 `requirements.txt` 的 Python，另装 Node.js 22.7 或更新版本。在需要检查界面时启动本机服务，并安装 Edge 和 Python Playwright。

```powershell
python tests/check.py
python tests/benchmark.py --json
python -m pip install playwright
python tests/check.py --static --ui http://127.0.0.1:8766/
```

`--static` 会构建并预检网页、运行 WebAssembly 测试，不会发布。`--ui` 使用独立 Edge 上下文，测试上传、网格、长按、历史、批量匹配、补图和 390 像素布局。没有调用实体摄像头。固定基准包含 18 个已知位置裁片和 9 个无关裁片，中心误差容限是整图上的 5 像素。该基准不能代表所有实拍场景。

## 原始 AKAZE 命令行示例

推荐 OpenCV 4.x。OpenCV 5.1 中没有原脚本使用的 `AKAZE_create`。运行旧入口前请先创建输出目录。

```powershell
New-Item -ItemType Directory -Force legacy-results
python PlanA_search_feature/AKAZE_method.py puzzleCases/fully/full_puzzle3.jpg puzzleCases/fully/full_puzzle3_corner_part.jpg legacy-results 0.78
```

## Find the answer of the puzzle
## Step 1: upload and define the main image
First of all, combine all the parts of the puzzle pictures.
You can take the picture separately and combine them together.

The important thing is that the features of the picture should be clear.
![img](readme/full_combine.jpg)

## Step 2: upload the sub image
![img](readme/input.jpg)

## Step 3: run the code
```bash
python PlanA_search_feature/AKAZE_method.py main_image_path sub_image_path save_folder 0.78
```
You will get the mapping result in the save_folder.

![img](readme/output.jpg)

### Really mapping angle
Its seems clearly than original image.
![img](readme/mapping_example.jpg)

