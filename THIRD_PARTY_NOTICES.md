# 第三方组件与许可声明

本插件（`dsh-dolby-demux-mux`）的原创部分——界面、调用逻辑、预检与修复算法、脚本与文档——采用 MIT 许可，免费使用、不收费。以下第三方二进制来自公开开源仓库，其版权与许可独立于本插件；提及这些项目仅用于说明组件来源，不表示相关权利人、作者或贡献者对本插件的认可、赞助或背书。

## 1. dlb_mp4base（mp4muxer）

- 随插件文件：`bin/mp4muxer`
- 开源项目地址：<https://github.com/DolbyLaboratories/dlb_mp4base>
- 仓库内预编译文件：`bin/mp4muxer_mac`
- 版本：`v1.1.0 (build: Feb 14 2022)`
- SHA-256（随插件文件）：`d751c8bae24e7adc48d4e4a47d20396d157933d208e7913ee38a8544bb51065a`
- 版权声明：`Copyright (c) 2008-2017 Dolby Laboratories, Inc. All Rights Reserved.`
- 许可：BSD-3-Clause，全文见 `licenses/dlb_mp4base-LICENSE.txt`

## 2. dlb_mp4demux（mp4demuxer）

- 随插件文件：`bin/mp4demuxer`
- 开源项目地址：<https://github.com/DolbyLaboratories/dlb_mp4demux>
- 仓库内预编译文件：`bin/mp4demuxer_mac`
- 版本：`1.0.1 built: Mar  6 2020`
- SHA-256（随插件文件）：`f6c52e59af8cfd8964bc0f00f1364213bc03c99d3869fb1f33f70b22f91f3c05`
- 版权声明：`Copyright (c) 2008-2017 Dolby Laboratories, Inc. All Rights Reserved.`
- 许可：BSD-3-Clause，全文见 `licenses/dlb_mp4demux-LICENSE.txt`

随插件分发的两个二进制取自上述开源项目仓库的 `bin/` 目录，仅重命名为 `mp4muxer` / `mp4demuxer`，未修改程序内容。两个仓库已在 2026 年标记为停止维护，具体状态以仓库页面为准。

## 3. BSD-3-Clause 许可条件摘要

BSD-3-Clause 许可允许以源代码和二进制形式再分发（包括商业使用），但要求：保留版权声明、许可条件与免责声明；以二进制形式再分发时，须在随附文档或材料中重现上述内容；未经书面许可，不得使用版权持有人或其贡献者的名称来背书或推广本插件。完整条款以 `licenses/` 下的原始许可文本为准。

## 4. 商标与非背书声明

“Dolby”“Dolby Atmos”等是 Dolby Laboratories 的商标。本插件仅在说明所处理的音频格式以及内置开源组件的来源时使用这些名称；本插件与 Dolby Laboratories 无隶属、合作、赞助或背书关系，也未使用其 Logo 或商标图样。插件图标为本插件原创的蓝青渐变圆形底 + 白色音频波形图形，未使用 Dolby 商标图样或双 D 造型。
