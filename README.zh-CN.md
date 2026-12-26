# 拼图破解器 · 拍照定位拼图碎片

[English](readme.md "Puzzle Cracker") · **简体中文** · [日本語](README.ja.md "パズルクラッカー")

**拼图破解器（Puzzle Cracker）可以用照片找出一块拼图在整幅图中的位置。** 选一张完整图案，再拍一张单块拼片。应用会在整图上标出匹配区域，给出参考行列和旋转方向。手机和电脑都能直接打开网页版，无需注册。

**[打开在线演示](https://kissesjun.github.io/PuzzleCracker-algorithms/)** · [Azure 备用入口](https://delightful-tree-0d95ea51e.3.azurestaticapps.net/) · [本机运行](#本机运行)

![拼图破解器在 1000 片东京夜景拼图上标出东京铁塔的位置，中心在第 11 行第 31 列，下方显示 5 条拼片历史](readme/screenshots/jigsaw-piece-finder-zh-cn.jpg)

首次打开默认显示英文。点调色板右侧的地球图标，选择 **中文**。在「东京夜景」demo 里，**拼片 01** 是从整图中截取的东京铁塔，中心落在**第 11 行、第 31 列**。点「拼片历史」中的 **拼片 02**，就能看到实物拼片的定位效果。

## 如何用手机拍照定位一块拼图？

1. 点 **新建拼图**，选择或正对盒面拍摄完整图案，裁掉包装边框和桌面。
2. 输入拼图总片数。横版 **500 片**默认按 **25 列 × 20 行**估算，**1000 片**默认按 **40 列 × 25 行**估算。点片数可以按实物校正。左上角是第 1 行、第 1 列。
3. 点 **拍照** 或 **上传拼片**。每张照片拍一块，用纯色背景，四周留一点空隙。可以一次选择多张照片。
4. 轻点拼片，在整图上查看细边框标出的位置。打开 **详情**，查看中心像素坐标、旋转角度和各张底图的匹配结果。

背景难以辨认时，应用会用整张照片搜索。点 **框选范围** 可以限制搜索区域。若自动识别的边界有误，点 **取消抠图**，即可用完整照片或整个选框重新定位。

| 自动提取的轮廓 | 按住 0.2 秒看原图 |
| :---: | :---: |
| <img src="readme/screenshots/mobile-piece-zh-cn.jpg" width="245" alt="手机上显示拼片 02 的轮廓，定位在第 14 行第 9 列"> | <img src="readme/screenshots/mobile-original-zh-cn.jpg" width="245" alt="长按后按相同比例显示拼片 02 的原始照片，松手后恢复轮廓"> |

## 整图不清楚，可以用多张局部照片补充吗？

可以。在 **底图** 中点 **添加补拍图**，补充局部特写或不同光线下拍摄的同一幅图。补图要与主图保留足够多的共同细节。对齐后，彩色边框和连线会标出每张补图的覆盖范围。未能对齐的照片会留在列表中，不参与定位。

![两张实拍补图经过透视校正后叠到东京夜景主图上，彩色连线分别指向左侧和右侧照片](readme/screenshots/reference-photos-zh-cn.jpg)

试着选中蓝色的 **拼片 05**。仅靠主图找不到足够的细节，右侧实拍补图给出的候选位置是**第 11 行、第 38 列**。点 **仅看主图** 可以对照补拍前后的差别。

## 推荐分能当作匹配成功率吗？

推荐分衡量匹配证据的强弱，满分 100 分。它综合考虑图案相似度、局部特征、底图对齐质量和多张照片的一致性。**86 分不代表有 86% 的把握。** 在 **详情** 中按实物标记位置是否正确。**匹配统计** 会分别列出系统给出位置的比例和人工复核的正确率。

纯色天空、重复纹理和反光容易让系统找不到唯一位置。可以补拍更清晰的局部，并保留周围容易辨认的图案。

## 照片会上传到服务器吗？

网页版通过浏览器中的 Web Worker、OpenCV 和 WebAssembly 处理照片，照片留在设备上。Windows 本机版只将照片交给本机的 Python 服务。照片和轮廓保存在 IndexedDB，项目历史、网格、语言和配色保存在 localStorage。

- **固定使用同一个浏览器和网址**。GitHub Pages、Azure 和本机地址各有独立的历史记录。清除站点数据会移除记录。
- 网页首次加载约 30 MB 的程序和示例。浏览器支持离线缓存且缓存完成后，可以断网重开。
- 支持 JPEG、PNG、WebP，单张不超过 20 MB 和 3200 万像素。浏览器能解码 HEIC 时也可直接使用。

## 拼图定位算法如何工作？

[图像匹配模块](puzzle_locator/matching.py)用 SIFT 局部特征和 RANSAC 估计位置、比例与旋转角，再用归一化相关性在整图中核对候选位置。[底图配准模块](puzzle_locator/registration.py)把不同角度的补图映射到主图坐标系。[多图融合模块](puzzle_locator/static/analysis.mjs)将位置相近的匹配结果归为一组。多组强证据互相冲突时，应用会提示位置不唯一。

### 可复现的定位测试

[单底图基准脚本](tests/benchmark.py)从 1000 × 684 像素的参考图生成裁片，改变旋转角度、大小和亮度。中心误差在 5 像素以内算作正确。以下数据只覆盖这组测试，实际拍摄效果还会受到光线、清晰度和图案的影响。

| 测试项目 | Python 3.12.10 和 OpenCV 4.14.0 的结果 |
| --- | --- |
| 18 个已知中心的裁片 | 15 个正确，3 个未定位，0 个错位 |
| 9 个不相关裁片 | 9 个正确拒绝，0 个误报 |
| 15 个成功定位的中心误差 | 平均 0.21 像素，最大 0.71 像素 |

3 个未定位的裁片都来自同一片缺少纹理的天空，裁片大小各不相同。运行 `python tests/benchmark.py --json` 可以查看每个样本的真实位置和计算结果。

## 本机运行

在 Windows 上安装 Python 3.11 或更高版本，[下载项目压缩包](https://github.com/KissesJun/PuzzleCracker-algorithms/archive/refs/heads/master.zip)并解压。双击解压目录中的 [start.bat](start.bat)，脚本会按需创建独立环境、安装依赖并打开[本机工作台](http://127.0.0.1:8766/)。

手动启动时，在仓库根目录的 Python 虚拟环境里运行以下命令。

```sh
python -m pip install -r requirements.txt
python -m puzzle_locator --open
```

完整测试还需要 Node.js 22.7 或更高版本以及 Microsoft Edge。保持本机服务运行，在另一个终端进入同一环境后执行以下命令。静态版检查只会构建和验证网页，不会发布。

```sh
python -m pip install playwright
python tests/check.py --static --ui http://127.0.0.1:8766/
```

[浏览器版构建](browser/README.md) · [Azure 部署](deploy/README.md) · [回归测试](tests/)

<details>
<summary>原始 AKAZE 命令行示例</summary>

原项目的 [Plan A 脚本](PlanA_search_feature/AKAZE_method.py)可以绘制两张图片之间的特征匹配连线。使用 OpenCV 4.x，在仓库根目录新建输出目录并运行。

```sh
mkdir legacy-results
python PlanA_search_feature/AKAZE_method.py puzzleCases/fully/full_puzzle3.jpg puzzleCases/fully/full_puzzle3_corner_part.jpg legacy-results 0.78
```

[原始全景图](readme/full_combine.jpg) · [拼片照片](readme/input.jpg) · [匹配连线](readme/output.jpg) · [对齐示意](readme/mapping_example.jpg)

</details>
