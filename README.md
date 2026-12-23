# 杜比拆封工具（DSH 插件）

在 DeepSeek Harness 左侧栏打开「杜比拆封工具」，使用开源项目 `DolbyLaboratories/dlb_mp4base` 与 `DolbyLaboratories/dlb_mp4demux` 提供的 `mp4demuxer` / `mp4muxer` 预编译二进制完成：

1. **拆 EC3**：输入 Dolby Renderer 导入 ADM 后导出的 MP4，拆出 EC3、H.264、AAC 等轨道；
2. **封装 MP4**：选择 H.264 视频和按顺序排列的音频轨（AAC / EC3），封装后输出 MP4。音轨顺序与界面一致，例如「音轨 1 = AAC，音轨 2 = EC3」；
3. **苹果音乐 QC**：对 ADM BWF 做提交 Apple Music 前的交付预检，重点检查 LFE 全频内容（Apple Style Guide §10.10）、24-bit LPCM / 48–96 kHz、ADM axml/chna、整体响度与真峰值（需本机有 ffmpeg）、与立体声参考的时长同步，并生成可复制/可保存的预检报告；
4. **LFE 修复助手**：在预检发现 LFE 全频内容时，生成一份不覆盖原文件的 LFE 低通预览副本（默认 20 Hz 高通 + 120 Hz 低通，零相位 4 阶 Butterworth 低通），保留 ADM 元数据和其他声道，支持修复前后片段试听对比；
5. **专辑批量 QC**：扫描专辑文件夹中的 ADM BWF，按同目录文件名配对 2.0 立体声参考，逐首预检并汇总专辑级问题与报告。

## 安装

需要 **macOS**（插件内置的 `mp4muxer` / `mp4demuxer` 为 x86_64 Mach-O；Apple Silicon 需先安装 Rosetta 2：`softwareupdate --install-rosetta --agree-to-license`）。

- 已适配 DSH 0.3.x（含 0.3.0-rc 预发布版），同时兼容 DSH 0.2.x；
- **插件市场安装（推荐）**：在 DSH 左侧栏打开「插件市场」，搜索 `dsh-dolby-demux-mux` 或「杜比拆封工具」，点击「安装」并启用；
- **命令行安装**：`dsh plugin add dsh-dolby-demux-mux`（安装了 npm 包后可用），或 `dsh plugin add github:Lonelystar0517/dsh-dolby-demux-mux` 直接从 GitHub 仓库安装；
- 从本地源码安装：在 DSH 的 **插件** 页添加插件目录 `dsh-dolby-demux-mux`；
- 安装并启用后，刷新 DSH 页面，左侧栏出现 **杜比拆封工具**；如果未出现入口，可刷新页面或重启 DSH。
- 插件内置上述开源项目的 macOS 预编译工具（x86_64，Apple Silicon 需要 Rosetta 2）与两份 BSD-3 许可全文。

## 使用

### 拆 EC3

1. 在「① 拆 EC3」页选择 Renderer 导出的 MP4，输出文件夹会自动填成旁边的 `*_拆封` 文件夹；
2. 点击「开始拆分」，页面按轨道列出 H.264 / AAC / EC3；拆出的文件名与输入视频同名，只改变扩展名（例如输入 `成片.mp4`，输出 `成片.ec3`、`成片.h264`、`成片.aac`）；同一扩展名有多条轨道时，第 2 条起加 `_2`、`_3` 后缀；如果源 MP4 没有某类轨道，就不会列出；
3. 点击「用于封装 →」会把视频、音轨和自动识别到的源视频帧率带到封装页。

> 本插件不负责把 ADM 导入 Renderer，也不负责编码 AAC；它只负责对已有的 MP4 拆壳与装壳。

### 封装 MP4

1. 选择 `.h264` 视频文件；
2. 填写「音轨 1」「音轨 2（可选）」的类型（AAC / EC3）与文件，顺序就是输出 MP4 的音频轨顺序，可用「交换音轨顺序」调整；
3. 填写视频帧率（必须与源视频一致；从拆包页带入时会自动填好），否则封装后画面时长会不对；
4. 选择输出 `.mp4` 位置，点击「开始封装 MP4」。

> `.adts` 音频文件可直接选择为 AAC，工具会自动兼容；拆包拆出的 `.adts` 会自动改为 `.aac`。

### ③ 苹果音乐 QC（ADM BWF 预检）

1. 选择需要提交 Apple Music 的 **ADM BWF（.wav）** 文件；
2. 可选选择同曲目的 **2.0 立体声参考 WAV**，用于时长差检查（Apple 要求 ≤ 50 ms）；
3. LFE 检测截止频率默认 **300 Hz**，可改成更低（更严格）或更高（更宽松）；
4. 如 ADM 含 Objects 或声道布局非标准，可在「响度参考文件（可选）」中手动指定 Renderer 导出的渲染成品（MP4/MOV/M4A/WAV/EC3）；留空时自动查找同目录渲染成品（自动排除 binaural/stereo/2CH 文件名）；
5. 点击「开始苹果音乐预检」，查看总体 PASS / WARN / FAIL 和分组检查项；
6. 如果 LFE 有风险片段，可按时间码定位，点击「试听 LFE 片段」用 macOS 自带 `afplay` 播放提取出的 LFE 片段（最多 10 秒）；
7. 可「复制报告」或「保存报告到 ADM 同目录」生成 `*_AppleMusic_QC.txt`。

预检覆盖：

- 文件格式：PCM、24-bit、48 kHz 或 96 kHz、非整轨静音、BWF bext；
- ADM 元数据：`axml` 可解析、`chna` 轨道映射、是否含 Objects；
- **LFE 全频内容**：通过 `chna + ADM` 精确定位 LFE 声道（WAV 第 4 声道等），用 24 dB/oct 高通检测器按 100 ms 窗口分析高于截止频率的能量，列出风险时间段、峰值/RMS、与其它声道的相关性（提示误路由）；
- 整体响度 ≤ -18 LKFS、真峰值 ≤ -1 dBTP（需本机有 ffmpeg；无 Objects 且声道数为 2/6/8/10/12 时直接测 ADM 固定布局；含 Objects 或布局非标准时，优先测同目录渲染成品或手动指定的响度参考文件，并标注测量来源；找不到参考文件时提示人工确认）；
- 与立体声参考时长差 ≤ 50 ms、立体声参考为 2 声道；
- Apple 规范中无法自动判定的项目（非上混、内容完整、explicit/clean 一致、项目帧率一致、audio.2_0 立体声源等）列为「人工确认项」。

### LFE 修复助手（预览副本）

在「③ 苹果音乐 QC」的预检结果中，如果 LFE 状态为 FAIL 或 WARN，会出现 **LFE 修复助手**：

- 默认低通 120 Hz + 高通 20 Hz（低通可在 60–300 Hz 调整；高通固定 20 Hz）；
- 只处理 LFE 声道，其他声道逐字节保留；复制原始文件后仅回写 LFE 采样，`axml` / `chna` / `bext` / 数据布局保持原样；
- 输出为源文件同目录的 `<源文件名>_LFE_FIXED.wav`，**绝不覆盖原始 ADM BWF**；
- 生成后自动对比修复前/后 LFE 预检状态、指标和风险时间段，可分别「试听修复前片段」「试听修复后片段」，也可「在 Finder 中显示」；
- 如果预检发现 LFE 与其它声道高度相关（疑似整轨误路由），会明确警告：低通只能降低高频，不能修正路由，请先回 DAW 检查。

> 修复预览是辅助工具，最终请回 DAW 复核并以 Apple 官方 QC 为准。

### ④ 专辑批量 QC

1. 选择专辑文件夹（递归扫描最多 4 层、最多 300 个 WAV，跳过隐藏文件和 `*_LFE_FIXED.wav`）；
2. 工具识别含 `axml` 的 WAV 为 ADM BWF；同目录下 2 声道 WAV 会按文件名关键词配对为立体声参考（忽略 `_ADM`、`_EC3`、`_2CH`、`_mastered` 等后缀/中间词的位置差异；binaural 文件不参与配对）；无法唯一配对时不会乱配，而是提示未配对；
3. 逐首执行苹果音乐预检，生成「专辑级检查 + 曲目列表」汇总：每首的 PASS/WARN/FAIL、LFE 状态、响度/真峰值、立体声参考配对情况、FAIL/WARN 问题明细；
4. 可复制专辑报告，或保存为专辑目录下的 `AppleMusic_Album_QC.txt`。

专辑级自动检查包括：所有 ADM 曲目采样率/位深是否一致、是否每首都配对到 2.0 立体声参考、响度/真峰值自动测量覆盖情况；另有无法解析的 WAV、未配对的 2 声道 WAV 提示。帧率一致等无法自动判定的项目仍在报告中列为人工确认。

> 说明：苹果音乐 QC 是**交付前预检提示**，不是 Apple 官方 QC，也不替代分发平台的检测；LFE 判定阈值（默认 300 Hz 截止 + 能量/占比阈值）是为了提前发现常见全频内容问题，最终以 Apple 官方 QC 为准。ADM 含 Objects 时，原始轨道不能直接代表渲染结果，不能直接求和测量；工具会在同目录查找同名/关键词匹配的渲染成品（MP4/MOV/M4A，排除 binaural/stereo/2CH），并对其音频测量响度/真峰值（标注测量来源），未找到时提示人工确认（Dolby Support 文档建议用 Renderer 的 5.1 loudness re-render 测量）。

## 常见问题

- **缺少 Rosetta 2**：在终端执行 `softwareupdate --install-rosetta --agree-to-license` 后重试；
- **双击解压后工具没有执行权限**：插件会自动复制到临时目录并补上执行权限，无需手动 chmod；
- **系统选择框打不开 / 被系统拦截**：直接在路径输入框粘贴绝对路径即可；
- **输出文件已存在**：勾选「覆盖已有文件」再试；
- **源 MP4 没有 AAC 轨道**：拆包结果里只会有实际存在的轨道；需要双音轨时请另外提供 `.aac` 文件。
- **苹果音乐 QC 的响度/真峰值显示未检查或“需人工确认”**：需要本机安装 `ffmpeg`（插件不内置、不分发 ffmpeg；macOS 可用 `brew install ffmpeg` 安装）；含 Objects 的 ADM 还需要一个渲染参考文件（同目录 MP4/MOV/M4A，或手动在「响度参考文件」里选择），否则不会用原始轨道求和伪造数值。没有 ffmpeg 时 LFE 与格式检查仍可正常使用。
- **苹果音乐 QC 报 LFE 全频内容**：按 Apple Music Style Guide §10.10，请回 DAW 给 LFE 加低通（Dolby 建议起点 20 Hz 高通 + 120 Hz 低通，约 18–24 dB/oct）后重新导出；如果同时提示 LFE 与其它声道高度相关，请先检查是否存在整轨误路由进 LFE。

## 版权与许可

- **内置开源组件**：`mp4muxer` 与 `mp4demuxer` 来自开源项目 `DolbyLaboratories/dlb_mp4base` 与 `DolbyLaboratories/dlb_mp4demux`，版权归各自版权持有人所有，按 BSD-3-Clause 许可随插件分发；项目地址、版本与校验值见 [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md)，许可全文见 `licenses/`；
- **本插件**：界面、调用逻辑、预检与修复算法及文档采用 MIT 许可，免费使用、不收费；
- **商标与非背书**：Dolby、Dolby Atmos 是 Dolby Laboratories 的商标，仅用于说明处理格式与组件来源；本插件与 Dolby Laboratories 无隶属、合作、赞助或背书关系，也不使用其 Logo 或商标图样。

给同行分发时，请保留本 README、`LICENSE`、`THIRD_PARTY_NOTICES.md` 与 `licenses/` 下的两份原始许可文本。
