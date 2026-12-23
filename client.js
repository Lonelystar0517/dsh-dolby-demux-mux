window.__ModuleLoader__.load({
  id: 'dsh-dolby-demux-mux',
  factory(require) {
    const React = require('react')
    const h = React.createElement
    const { useCallback, useEffect, useRef, useState } = React

    const NS = 'dolby-demux-mux'
    const PANEL_ID = 'dolby-demux-mux'
    const API_BASE = 'api/dolby-demux-mux'

    const zh = {
      entry: '杜比拆封工具',
      title: '杜比拆封工具',
      subtitle: 'Dolby Renderer 导出的 MP4 → 拆出 EC3 / H.264 / AAC → 按音轨顺序封装 MP4',
      'stat.heading': '内置工具与运行环境',
      'status.refresh': '刷新状态',
      'status.loading': '正在检查内置工具与运行环境…',
      'status.muxer': 'mp4muxer',
      'status.demuxer': 'mp4demuxer',
      'stat.kernel': '内置工具',
      'stat.kernelSub': '开源项目预编译版 · BSD-3 许可',
      'stat.env': '运行环境',
      'stat.envSubRosetta': 'Rosetta 2 已就绪',
      'stat.envSubNative': '原生运行',
      'stat.envSubMissing': '缺少 Rosetta 2',
      'stat.legal': '许可与版权',
      'stat.legalValue': '插件 MIT · 组件 BSD-3',
      'stat.legalSub': '免费使用，不收费',
      'tab.demux': '① 拆 EC3',
      'tab.mux': '② 封装 MP4',
      'pick.title.mp4': '选择 Dolby Renderer 导出的 MP4',
      'pick.title.folder': '选择输出文件夹',
      'pick.title.save': '选择输出 MP4 位置',
      'btn.choose': '选择…',
      'btn.copyPath': '复制路径',
      'btn.copied': '已复制',
      'btn.openFolder': '打开输出文件夹',
      'btn.reveal': '在 Finder 中显示',
      'demux.heading': '拆 EC3（同时拆出 H.264 / AAC）',
      'demux.desc': '输入 Dolby Renderer 导入 ADM 后导出的 MP4，用内置 mp4demuxer 拆出源文件中实际存在的全部轨道。',
      'demux.input': '1. 输入 MP4 文件',
      'demux.inputPh': '选择或粘贴 Renderer 导出的 MP4 绝对路径',
      'demux.output': '2. 输出文件夹',
      'demux.outputPh': '例如 /Users/you/Desktop/交付/拆封输出',
      'demux.outputHint': '默认生成在输入文件旁边的“_拆封”文件夹；拆出的文件名与输入视频同名，只改变扩展名（例如 成片.ec3、成片.h264）；同名文件会被覆盖。',
      'demux.start': '开始拆分',
      'demux.busy': '正在拆分…',
      'demux.done': '拆分完成',
      'demux.srcFps': '源视频帧率',
      'demux.fpsUnknown': '未能自动识别，封装时请手动填写帧率',
      'demux.useForMux': '用于封装 →',
      'demux.openFolder': '打开输出文件夹',
      'demux.empty': '没有发现新的输出轨道，请检查日志。',
      'demux.noVideo': '拆分结果里没有找到 H.264 / H.265 视频轨，无法自动填入封装页。',
      'mux.heading': '封装 MP4（视频 + 按顺序排列的音轨）',
      'mux.desc': '视频固定为第一轨，音频按下面的顺序写入。例如：音轨 1 选 AAC，音轨 2 选 EC3。',
      'mux.video': '1. 视频文件（H.264）',
      'mux.videoPh': '选择或粘贴 .h264 文件绝对路径',
      'mux.audios': '2. 音频轨道（按顺序排列）',
      'mux.track1': '音轨 1',
      'mux.track2': '音轨 2（可选）',
      'mux.swap': '交换音轨顺序',
      'mux.audioPh': '选择或粘贴音频文件绝对路径',
      'mux.trackHint': '留空的轨道不会写入输出 MP4；需要单音轨时只填“音轨 1”。',
      'mux.fps': '3. 视频帧率（必须与源视频一致）',
      'mux.fpsPh': '例如 24、25、29.97、23.976',
      'mux.fpsHint': '拆包后会自动带出源视频帧率；手动选择 H.264 时请填写正确帧率，否则画面时长会不对。',
      'mux.output': '4. 输出 MP4',
      'mux.outputPh': '例如 /Users/you/Desktop/交付/成片.mp4',
      'mux.overwrite': '覆盖已有文件',
      'mux.start': '开始封装 MP4',
      'mux.busy': '正在封装…',
      'mux.done': '封装完成',
      'mux.tracksTitle': '输出轨道顺序（已读取输出文件核对）',
      'mux.videoTrack': '视频',
      'mux.audioTrack': '音轨',
      'mux.noTracks': '无法读取输出文件轨道信息，请用播放器或 MediaInfo 再确认。',
      'codec.aac': 'AAC 立体声/参考音轨',
      'codec.ec3': 'EC3 杜比音轨',
      'kind.ec3': 'EC3 杜比音轨',
      'kind.aac': 'AAC 音轨',
      'kind.h264': 'H.264 视频',
      'kind.h265': 'H.265 视频',
      'kind.ac3': 'AC-3 音轨',
      'kind.ac4': 'AC-4 音轨',
      'kind.other': '其他轨道',
      'log.show': '查看工具日志',
      'log.none': '（工具没有输出日志）',
      'err.needInput': '请先选择或填写输入 MP4 文件',
      'err.needVideo': '请先选择或填写视频文件',
      'err.needFps': '请填写视频帧率（例如 24、25 或 29.97）',
      'err.needAudio': '至少需要填写一条音频轨（音轨 1 或音轨 2）',
      'err.copy': '复制路径失败，请手动选择文本复制',
      'err.runtime': '内置工具或运行环境尚未就绪，请先查看上方状态提示。',
      'common.dismiss': '关闭',
      'legal.title': '版权与许可说明',
      'legal.dolbyTitle': '内置开源组件（非本插件所有）',
      'legal.dolbyText': 'mp4muxer 与 mp4demuxer 来自开源项目 DolbyLaboratories/dlb_mp4base 与 DolbyLaboratories/dlb_mp4demux，按 BSD-3-Clause 许可随插件分发；原始许可全文见插件 licenses 目录。',
      'legal.dolbyCopyright': 'Copyright (c) 2008-2017 Dolby Laboratories, Inc. All Rights Reserved.',
      'legal.sourceLabel': '开源项目：',
      'legal.licenseFiles': '本插件仅调用上述开源项目的二进制，不修改、不重新授权其代码。',
      'legal.pluginTitle': '本插件（原创部分）',
      'legal.pluginText': '界面、调用逻辑与文档采用 MIT 许可，免费使用、不收费。',
      'legal.trademark': '“Dolby”“Dolby Atmos”是 Dolby Laboratories 的商标，仅用于说明处理的音频格式；本插件与 Dolby Laboratories 无隶属、合作或背书关系，也不使用其 Logo 或商标图样。',
      'tab.apple': '③ 苹果音乐 QC',
      'pick.title.adm': '选择 ADM BWF 文件',
      'pick.title.stereo': '选择立体声参考 WAV',
      'pick.title.loudnessRef': '选择响度参考文件（渲染成品）',
      'qc.heading': '苹果音乐交付预检（ADM BWF）',
      'qc.desc': '按 Apple Immersive Audio Source Profile 与 Apple Music Style Guide §10 做交付前预检，重点检查 LFE 全频内容、格式、响度与真峰值、立体声参考同步。结果为预检提示，不替代 Apple 官方 QC。',
      'qc.adm': '1. ADM BWF 文件',
      'qc.admPh': '选择或粘贴 ADM BWF（.wav）绝对路径',
      'qc.stereo': '2. 立体声参考 WAV（可选）',
      'qc.stereoPh': '选择或粘贴 2.0 立体声参考 WAV 绝对路径；用于时长/同步检查',
      'qc.cutoff': '3. LFE 检测截止频率（Hz）',
      'qc.cutoffHint': '默认 300Hz：检测 LFE 中高于该频率的内容。阈值越低越严格，也更容易受低通滤波泄漏影响而提示；Dolby 建议 LFE 低通起点为 120Hz（20Hz 高通）。',
      'qc.loudnessRef': '4. 响度参考文件（可选）',
      'qc.loudnessRefPh': '留空时自动查找同目录渲染成品；也可选择 Renderer 导出的 MP4/MOV/M4A/WAV',
      'qc.loudnessRefHint': 'ADM 含 Objects 或声道布局非标准时，工具优先用同目录的渲染成品（自动排除 binaural/stereo/2CH）测量响度/真峰值；也可以在这里手动指定参考文件（如 Renderer 导出的 5.1 渲染音频）。',
      'qc.start': '开始苹果音乐预检',
      'qc.busy': '正在预检（大文件可能需要一些时间）…',
      'qc.reportTitle': '预检报告',
      'qc.reportCopy': '复制报告',
      'qc.reportCopied': '已复制报告',
      'qc.reportSave': '保存报告到 ADM 同目录',
      'qc.reportSaved': '报告已保存：',
      'qc.reportView': '查看完整报告文本',
      'qc.summary': '总体结果',
      'qc.summaryPass': '通过',
      'qc.summaryWarn': '有警告',
      'qc.summaryFail': '未通过',
      'qc.counts': 'PASS / WARN / FAIL / 人工确认',
      'qc.manualRemain': '自动项已通过；仍有以下人工确认项需要自行核对，最终以 Apple 官方 QC 为准。',
      'qc.sPass': 'PASS',
      'qc.sWarn': 'WARN',
      'qc.sFail': 'FAIL',
      'qc.sInfo': 'INFO',
      'qc.sManual': '人工确认',
      'qc.sUnknown': '未完成',
      'qc.audition': '试听 LFE 片段',
      'qc.auditioning': '正在准备试听…',
      'qc.playNote': '已用 macOS afplay 播放提取的 LFE 片段（最多 10 秒）。',
      'qc.auditionFile': '试听片段已生成：',
      'qc.error.needAdm': '请先选择或填写 ADM BWF 文件',
      'qc.error.cutoff': 'LFE 检测截止频率需在 40–1000 Hz 之间',
      'qc.copyFail': '复制报告失败，请手动选择报告文本复制',
      'qc.reportTitleShort': '苹果音乐预检',
      'fix.title': 'LFE 修复助手（预览副本）',
      'fix.desc': '生成一份不覆盖原文件的 LFE 低通预览副本：默认 20 Hz 高通 + 120 Hz 低通，只处理 LFE 声道，保留 ADM 元数据和其他声道。',
      'fix.lowpass': '低通截止（Hz）',
      'fix.lowpassHint': 'Dolby 建议起点 120 Hz（可设 60–300 Hz）；高通固定 20 Hz。',
      'fix.button': '生成 LFE 修复预览',
      'fix.busy': '正在生成修复预览…',
      'fix.done': 'LFE 修复预览已生成',
      'fix.before': '修复前',
      'fix.after': '修复后',
      'fix.auditionBefore': '试听修复前片段',
      'fix.auditionAfter': '试听修复后片段',
      'fix.reveal': '在 Finder 中显示',
      'fix.error.cutoff': 'LFE 低通截止频率需在 60–300 Hz 之间',
      'fix.error.needPreflight': '请先完成苹果音乐预检并定位到 LFE 声道',
      'fix.note': '修复预览只降低 LFE 高频，不会修正路由错误；请在 DAW 中复核后再用于正式交付，最终以 Apple 官方 QC 为准。',
      'tab.album': '④ 专辑批量 QC',
      'pick.title.album': '选择专辑文件夹',
      'album.heading': '专辑级批量预检',
      'album.desc': '扫描文件夹中的 ADM BWF，按同目录文件名自动配对 2.0 立体声参考，逐首执行苹果音乐预检并汇总专辑级问题。',
      'album.folder': '1. 专辑文件夹',
      'album.folderPh': '选择或粘贴专辑文件夹绝对路径',
      'album.cutoff': '2. LFE 检测截止频率（Hz）',
      'album.start': '开始专辑预检',
      'album.busy': '正在逐首预检（可能需要一些时间）…',
      'album.summary': '专辑结果',
      'album.albumChecks': '专辑级检查',
      'album.trackList': '曲目列表',
      'album.stereoYes': '立体声参考已配对',
      'album.stereoNo': '无立体声参考',
      'album.lfe': 'LFE',
      'album.loudness': '响度 / 真峰值',
      'album.noIssues': '无 FAIL/WARN 自动检查项',
      'album.issues': '问题',
      'album.copyReport': '复制专辑报告',
      'album.copied': '已复制专辑报告',
      'album.saveReport': '保存专辑报告到专辑目录',
      'album.saved': '专辑报告已保存：',
      'album.reportView': '查看完整专辑报告',
      'album.error.needFolder': '请先选择或填写专辑文件夹',
      'album.error.cutoff': 'LFE 检测截止频率需在 40–1000 Hz 之间',
    }

    const en = {
      entry: 'Dolby demux & mux',
      title: 'Dolby demux & mux tool',
      subtitle: 'MP4 exported by Dolby Renderer → split out EC3 / H.264 / AAC → remux with ordered audio tracks',
      'stat.heading': 'Bundled tools and runtime',
      'status.refresh': 'Refresh',
      'status.loading': 'Checking the bundled tools and runtime…',
      'status.muxer': 'mp4muxer',
      'status.demuxer': 'mp4demuxer',
      'stat.kernel': 'Bundled tools',
      'stat.kernelSub': 'Open-source prebuilt binaries · BSD-3',
      'stat.env': 'Runtime',
      'stat.envSubRosetta': 'Rosetta 2 is ready',
      'stat.envSubNative': 'Native execution',
      'stat.envSubMissing': 'Rosetta 2 missing',
      'stat.legal': 'License and copyright',
      'stat.legalValue': 'Plugin MIT · tools BSD-3',
      'stat.legalSub': 'Free to use',
      'tab.demux': '① Split EC3',
      'tab.mux': '② Mux MP4',
      'pick.title.mp4': 'Choose the MP4 exported by Dolby Renderer',
      'pick.title.folder': 'Choose output folder',
      'pick.title.save': 'Choose output MP4 location',
      'btn.choose': 'Choose…',
      'btn.copyPath': 'Copy path',
      'btn.copied': 'Copied',
      'btn.openFolder': 'Open output folder',
      'btn.reveal': 'Reveal in Finder',
      'demux.heading': 'Split EC3 (and extract H.264 / AAC at the same time)',
      'demux.desc': 'Choose the MP4 exported by Dolby Renderer after importing ADM; the bundled mp4demuxer extracts every track that actually exists in the source file.',
      'demux.input': '1. Source MP4 file',
      'demux.inputPh': 'Choose or paste the absolute path of the Renderer MP4',
      'demux.output': '2. Output folder',
      'demux.outputPh': 'For example /Users/you/Desktop/delivery/demux',
      'demux.outputHint': 'Defaults to a "_拆封" folder next to the source; extracted files use the source name with only the extension changed (for example final.ec3, final.h264); existing files with the same names are overwritten.',
      'demux.start': 'Start split',
      'demux.busy': 'Splitting…',
      'demux.done': 'Split complete',
      'demux.srcFps': 'Source video frame rate',
      'demux.fpsUnknown': 'Could not detect it automatically; enter the frame rate manually when muxing',
      'demux.useForMux': 'Use for muxing →',
      'demux.openFolder': 'Open output folder',
      'demux.empty': 'No new output tracks were found. Check the log.',
      'demux.noVideo': 'No H.264 / H.265 video track was found in the split result.',
      'mux.heading': 'Mux MP4 (video + ordered audio tracks)',
      'mux.desc': 'Video is always the first track; audio follows the order below. For example: track 1 = AAC, track 2 = EC3.',
      'mux.video': '1. Video file (H.264)',
      'mux.videoPh': 'Choose or paste the absolute path of a .h264 file',
      'mux.audios': '2. Audio tracks (in output order)',
      'mux.track1': 'Track 1',
      'mux.track2': 'Track 2 (optional)',
      'mux.swap': 'Swap track order',
      'mux.audioPh': 'Choose or paste the absolute path of an audio file',
      'mux.trackHint': 'A track left blank is not written to the MP4; for a single audio track fill only "Track 1".',
      'mux.fps': '3. Video frame rate (must match the source video)',
      'mux.fpsPh': 'For example 24, 25, 29.97, 23.976',
      'mux.fpsHint': 'Filled automatically after splitting; when choosing an H.264 file manually, enter the correct frame rate or the video duration will be wrong.',
      'mux.output': '4. Output MP4',
      'mux.outputPh': 'For example /Users/you/Desktop/delivery/final.mp4',
      'mux.overwrite': 'Overwrite existing file',
      'mux.start': 'Start muxing',
      'mux.busy': 'Muxing…',
      'mux.done': 'Mux complete',
      'mux.tracksTitle': 'Output track order (read back from the output file)',
      'mux.videoTrack': 'Video',
      'mux.audioTrack': 'Audio',
      'mux.noTracks': 'Could not read the output track list; verify with a player or MediaInfo.',
      'codec.aac': 'AAC stereo / reference audio',
      'codec.ec3': 'EC3 Dolby audio',
      'kind.ec3': 'EC3 Dolby audio',
      'kind.aac': 'AAC audio',
      'kind.h264': 'H.264 video',
      'kind.h265': 'H.265 video',
      'kind.ac3': 'AC-3 audio',
      'kind.ac4': 'AC-4 audio',
      'kind.other': 'Other track',
      'log.show': 'Show tool log',
      'log.none': '(the tool produced no log output)',
      'err.needInput': 'Choose or enter the source MP4 file first',
      'err.needVideo': 'Choose or enter the video file first',
      'err.needFps': 'Enter the video frame rate (for example 24, 25, or 29.97)',
      'err.needAudio': 'Fill in at least one audio track (Track 1 or Track 2)',
      'err.copy': 'Could not copy the path; select and copy it manually',
      'err.runtime': 'The bundled tools or runtime are not ready; check the status above first.',
      'common.dismiss': 'Dismiss',
      'legal.title': 'Copyright and license',
      'legal.dolbyTitle': 'Bundled open-source components (not owned by this plugin)',
      'legal.dolbyText': 'mp4muxer and mp4demuxer come from the open-source projects DolbyLaboratories/dlb_mp4base and DolbyLaboratories/dlb_mp4demux, and are distributed under BSD-3-Clause; full license texts are in the plugin licenses folder.',
      'legal.dolbyCopyright': 'Copyright (c) 2008-2017 Dolby Laboratories, Inc. All Rights Reserved.',
      'legal.sourceLabel': 'Open-source projects: ',
      'legal.licenseFiles': 'This plugin only invokes the binaries from those open-source projects; it does not modify or relicense their code.',
      'legal.pluginTitle': 'This plugin (original parts)',
      'legal.pluginText': 'The UI, calling logic, and documentation are MIT-licensed and free to use.',
      'legal.trademark': '"Dolby" and "Dolby Atmos" are trademarks of Dolby Laboratories, used only to describe the audio formats handled here; this plugin is not affiliated with, sponsored by, or endorsed by Dolby Laboratories, and does not use its logos.',
      'tab.apple': '③ Apple Music QC',
      'pick.title.adm': 'Choose the ADM BWF file',
      'pick.title.stereo': 'Choose the stereo reference WAV',
      'pick.title.loudnessRef': 'Choose the loudness reference file (rendered mix)',
      'qc.heading': 'Apple Music delivery preflight (ADM BWF)',
      'qc.desc': 'Preflight against the Apple Immersive Audio Source Profile and Apple Music Style Guide §10, focusing on LFE full-frequency content, format, loudness and true peak, and stereo-reference sync. This is an advisory pre-check, not Apple official QC.',
      'qc.adm': '1. ADM BWF file',
      'qc.admPh': 'Choose or paste the absolute path of the ADM BWF (.wav)',
      'qc.stereo': '2. Stereo reference WAV (optional)',
      'qc.stereoPh': 'Choose or paste the absolute path of the 2.0 stereo reference WAV for duration/sync checks',
      'qc.cutoff': '3. LFE detector cutoff (Hz)',
      'qc.cutoffHint': 'Default 300 Hz: checks LFE content above this frequency. Lower is stricter and more sensitive to low-pass filter leakage; Dolby suggests starting LFE low-pass at 120 Hz (20 Hz high-pass).',
      'qc.loudnessRef': '4. Loudness reference file (optional)',
      'qc.loudnessRefPh': 'Leave blank to auto-detect a rendered file in the same folder; or choose a Renderer-exported MP4/MOV/M4A/WAV',
      'qc.loudnessRefHint': 'For Object-based ADMs or non-standard layouts, the tool prefers a rendered file in the same folder (binaural/stereo/2CH files are ignored) to measure loudness/true peak. You can also specify one manually (e.g. a Renderer-exported 5.1 render).',
      'qc.start': 'Start Apple Music preflight',
      'qc.busy': 'Running preflight (large files may take a while)…',
      'qc.reportTitle': 'Preflight report',
      'qc.reportCopy': 'Copy report',
      'qc.reportCopied': 'Report copied',
      'qc.reportSave': 'Save report next to the ADM',
      'qc.reportSaved': 'Report saved: ',
      'qc.reportView': 'View full report text',
      'qc.summary': 'Overall result',
      'qc.summaryPass': 'Passed',
      'qc.summaryWarn': 'Warnings',
      'qc.summaryFail': 'Failed',
      'qc.counts': 'PASS / WARN / FAIL / manual',
      'qc.manualRemain': 'Automated checks passed; the manual items below still need your confirmation. The final authority is Apple official QC.',
      'qc.sPass': 'PASS',
      'qc.sWarn': 'WARN',
      'qc.sFail': 'FAIL',
      'qc.sInfo': 'INFO',
      'qc.sManual': 'Manual',
      'qc.sUnknown': 'Incomplete',
      'qc.audition': 'Audition LFE clip',
      'qc.auditioning': 'Preparing clip…',
      'qc.playNote': 'Playing the extracted LFE clip with macOS afplay (up to 10 seconds).',
      'qc.auditionFile': 'Audition clip created: ',
      'qc.error.needAdm': 'Choose or enter the ADM BWF file first',
      'qc.error.cutoff': 'LFE cutoff must be between 40 and 1000 Hz',
      'qc.copyFail': 'Could not copy the report; select and copy the report text manually',
      'qc.reportTitleShort': 'Apple Music preflight',
      'fix.title': 'LFE fix assistant (preview copy)',
      'fix.desc': 'Creates a non-destructive low-pass preview copy: 20 Hz high-pass + 120 Hz low-pass by default, processing only the LFE channel while preserving ADM metadata and all other channels.',
      'fix.lowpass': 'Low-pass cutoff (Hz)',
      'fix.lowpassHint': 'Dolby starting point is 120 Hz (range 60–300 Hz); high-pass is fixed at 20 Hz.',
      'fix.button': 'Create LFE fix preview',
      'fix.busy': 'Creating fix preview…',
      'fix.done': 'LFE fix preview created',
      'fix.before': 'Before fix',
      'fix.after': 'After fix',
      'fix.auditionBefore': 'Audition before',
      'fix.auditionAfter': 'Audition after',
      'fix.reveal': 'Reveal in Finder',
      'fix.error.cutoff': 'LFE low-pass cutoff must be between 60 and 300 Hz',
      'fix.error.needPreflight': 'Run the Apple Music preflight and locate an LFE channel first',
      'fix.note': 'The preview only attenuates LFE high frequencies and cannot correct routing errors. Review it in your DAW before delivery; Apple official QC remains the final authority.',
      'tab.album': '④ Album batch QC',
      'pick.title.album': 'Choose the album folder',
      'album.heading': 'Album-level batch preflight',
      'album.desc': 'Scans a folder for ADM BWF files, pairs 2.0 stereo references by filename in the same directory, runs the Apple Music preflight per track, and summarizes album-level issues.',
      'album.folder': '1. Album folder',
      'album.folderPh': 'Choose or paste the absolute path of the album folder',
      'album.cutoff': '2. LFE detector cutoff (Hz)',
      'album.start': 'Start album preflight',
      'album.busy': 'Running preflight track by track (may take a while)…',
      'album.summary': 'Album result',
      'album.albumChecks': 'Album-level checks',
      'album.trackList': 'Tracks',
      'album.stereoYes': 'Stereo reference paired',
      'album.stereoNo': 'No stereo reference',
      'album.lfe': 'LFE',
      'album.loudness': 'Loudness / true peak',
      'album.noIssues': 'No FAIL/WARN automated issues',
      'album.issues': 'Issues',
      'album.copyReport': 'Copy album report',
      'album.copied': 'Album report copied',
      'album.saveReport': 'Save album report to album folder',
      'album.saved': 'Album report saved: ',
      'album.reportView': 'View full album report',
      'album.error.needFolder': 'Choose or enter the album folder first',
      'album.error.cutoff': 'LFE cutoff must be between 40 and 1000 Hz',
    }

    const CSS = `
.ddm-root{box-sizing:border-box;height:100%;overflow:auto;background:var(--dsw-alias-bg-base);color:var(--dsw-alias-label-primary);font-family:inherit;-webkit-font-smoothing:antialiased;}
.ddm-page{box-sizing:border-box;max-width:940px;margin:0 auto;padding:28px 24px 56px;display:flex;flex-direction:column;gap:16px;}
.ddm-head{display:flex;align-items:flex-start;gap:14px;min-width:0;}
.ddm-logo{flex:none;width:42px;height:42px;display:flex;align-items:center;justify-content:center;}
.ddm-headtext{min-width:0;flex:1;}
.ddm-h1{margin:0;font-size:22px;line-height:1.3;font-weight:650;}
.ddm-sub{margin:5px 0 0;font-size:13px;line-height:1.55;color:var(--dsw-alias-label-secondary);}
.ddm-card{box-sizing:border-box;border:1px solid var(--dsw-alias-border-l2);border-radius:12px;background:var(--dsw-alias-bg-layer-1);padding:16px 18px;min-width:0;}
.ddm-status-head{display:flex;align-items:center;justify-content:space-between;gap:10px;margin-bottom:12px;}
.ddm-kicker{font-size:12px;font-weight:650;color:var(--dsw-alias-label-secondary);letter-spacing:.02em;}
.ddm-btn{box-sizing:border-box;display:inline-flex;align-items:center;justify-content:center;gap:6px;height:34px;padding:0 14px;border-radius:8px;border:1px solid var(--dsw-alias-border-l2);background:var(--dsw-alias-bg-layer-2);color:var(--dsw-alias-label-primary);font:inherit;font-size:13px;font-weight:550;line-height:1;cursor:pointer;white-space:nowrap;transition:background-color .15s ease,border-color .15s ease,opacity .15s ease;}
.ddm-btn:hover:not(:disabled){border-color:var(--dsw-alias-label-secondary);background:color-mix(in srgb,var(--dsw-alias-bg-layer-2) 68%,var(--dsw-alias-bg-base));}
.ddm-btn:active:not(:disabled){opacity:.85;}
.ddm-btn:focus-visible{outline:2px solid var(--dsw-alias-brand-primary);outline-offset:2px;}
.ddm-btn:disabled{opacity:.48;cursor:default;}
.ddm-btn-small{height:28px;padding:0 10px;font-size:12px;border-radius:7px;}
.ddm-btn-primary{border-color:var(--dsw-alias-brand-primary);background:var(--dsw-alias-brand-primary);color:var(--dsw-alias-label-primary-foreground,#fff);}
.ddm-btn-primary:hover:not(:disabled){border-color:var(--dsw-alias-brand-primary);background:color-mix(in srgb,var(--dsw-alias-brand-primary) 86%,var(--dsw-alias-label-primary));}
.ddm-status-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px;}
.ddm-stat{min-width:0;border:1px solid var(--dsw-alias-border-l1);border-radius:10px;background:var(--dsw-alias-bg-layer-2);padding:10px 12px;display:flex;flex-direction:column;gap:4px;}
.ddm-stat-label{font-size:11.5px;color:var(--dsw-alias-label-secondary);line-height:1.4;}
.ddm-stat-value{font-size:13px;font-weight:650;line-height:1.4;overflow-wrap:anywhere;}
.ddm-stat-sub{font-size:11.5px;line-height:1.45;color:var(--dsw-alias-label-secondary);overflow-wrap:anywhere;}
.ddm-tabs{display:flex;gap:6px;padding:4px;border:1px solid var(--dsw-alias-border-l2);border-radius:11px;background:var(--dsw-alias-bg-layer-2);}
.ddm-tab{flex:1;min-width:0;height:36px;border:0;border-radius:7px;background:transparent;color:var(--dsw-alias-label-secondary);font:inherit;font-size:13px;font-weight:600;cursor:pointer;transition:background-color .15s ease,color .15s ease;}
.ddm-tab:hover{color:var(--dsw-alias-label-primary);}
.ddm-tab:focus-visible{outline:2px solid var(--dsw-alias-brand-primary);outline-offset:-2px;}
.ddm-tab[data-active="true"]{background:var(--dsw-alias-bg-layer-1);color:var(--dsw-alias-label-primary);box-shadow:0 1px 4px color-mix(in srgb,var(--dsw-alias-label-primary) 10%,transparent);}
.ddm-section-head{display:flex;flex-direction:column;gap:5px;margin-bottom:14px;}
.ddm-section-title{margin:0;font-size:15px;font-weight:650;line-height:1.4;}
.ddm-section-desc{margin:0;font-size:12.5px;line-height:1.6;color:var(--dsw-alias-label-secondary);}
.ddm-form{display:flex;flex-direction:column;gap:14px;}
.ddm-field{display:flex;flex-direction:column;gap:6px;min-width:0;}
.ddm-label{display:flex;align-items:center;gap:8px;font-size:12.5px;font-weight:600;line-height:1.4;}
.ddm-hint{margin:0;font-size:11.5px;line-height:1.55;color:var(--dsw-alias-label-secondary);}
.ddm-path-row{display:flex;align-items:center;gap:8px;min-width:0;}
.ddm-input{box-sizing:border-box;flex:1;min-width:0;height:34px;padding:0 10px;border-radius:8px;border:1px solid var(--dsw-alias-border-l2);background:var(--dsw-alias-bg-layer-2);color:var(--dsw-alias-label-primary);font:inherit;font-size:13px;line-height:1.2;}
.ddm-input::placeholder{color:var(--dsw-alias-label-secondary);opacity:.68;}
.ddm-input:focus{outline:2px solid var(--dsw-alias-brand-primary);outline-offset:-1px;border-color:var(--dsw-alias-brand-primary);}
.ddm-input:disabled{opacity:.55;}
.ddm-select{box-sizing:border-box;flex:none;height:34px;padding:0 8px;border-radius:8px;border:1px solid var(--dsw-alias-border-l2);background:var(--dsw-alias-bg-layer-1);color:var(--dsw-alias-label-primary);font:inherit;font-size:12.5px;width:176px;}
.ddm-select:focus{outline:2px solid var(--dsw-alias-brand-primary);outline-offset:-1px;}
.ddm-tracks{display:flex;flex-direction:column;gap:8px;}
.ddm-track{display:grid;grid-template-columns:64px 176px minmax(0,1fr) auto;align-items:center;gap:8px;padding:8px;border:1px solid var(--dsw-alias-border-l1);border-radius:10px;background:var(--dsw-alias-bg-layer-2);}
.ddm-track-tag{font-size:12px;font-weight:650;color:var(--dsw-alias-label-secondary);white-space:nowrap;}
.ddm-track .ddm-select,.ddm-track .ddm-input{background:var(--dsw-alias-bg-layer-1);}
.ddm-inline{display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;}
.ddm-check{display:inline-flex;align-items:center;gap:7px;font-size:12.5px;line-height:1.4;color:var(--dsw-alias-label-primary);cursor:pointer;user-select:none;}
.ddm-check input{width:15px;height:15px;margin:0;accent-color:var(--dsw-alias-brand-primary);}
.ddm-actions{display:flex;align-items:center;gap:8px;flex-wrap:wrap;padding-top:2px;}
.ddm-alert{padding:10px 12px;border-radius:9px;border:1px solid color-mix(in srgb,var(--dsw-alias-state-error-primary) 45%,var(--dsw-alias-border-l2));background:color-mix(in srgb,var(--dsw-alias-state-error-primary) 10%,transparent);color:var(--dsw-alias-label-primary);font-size:12.5px;line-height:1.6;white-space:pre-wrap;overflow-wrap:anywhere;word-break:break-word;}
.ddm-alert-warn{border-color:color-mix(in srgb,var(--dsw-alias-state-warn-primary) 45%,var(--dsw-alias-border-l2));background:color-mix(in srgb,var(--dsw-alias-state-warn-primary) 10%,transparent);}
.ddm-alert-head{display:flex;align-items:center;justify-content:space-between;gap:10px;margin-bottom:4px;font-weight:650;}
.ddm-result{display:flex;flex-direction:column;gap:10px;margin-top:14px;padding:14px;border:1px solid color-mix(in srgb,var(--dsw-alias-state-success-primary) 38%,var(--dsw-alias-border-l2));border-radius:10px;background:color-mix(in srgb,var(--dsw-alias-state-success-primary) 7%,var(--dsw-alias-bg-layer-1));}
.ddm-result-head{display:flex;align-items:center;gap:8px;flex-wrap:wrap;}
.ddm-result-title{font-size:13.5px;font-weight:650;}
.ddm-result-path{font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;font-size:11.5px;line-height:1.5;color:var(--dsw-alias-label-secondary);overflow-wrap:anywhere;word-break:break-all;}
.ddm-file{display:flex;align-items:center;gap:8px;min-width:0;padding:8px 0;border-top:1px solid var(--dsw-alias-border-l1);}
.ddm-file:first-child{border-top:0;padding-top:0;}
.ddm-file-main{display:flex;flex-direction:column;gap:2px;min-width:0;flex:1;}
.ddm-file-name{font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;font-size:12px;line-height:1.45;overflow-wrap:anywhere;}
.ddm-file-meta{font-size:11.5px;line-height:1.4;color:var(--dsw-alias-label-secondary);overflow-wrap:anywhere;}
.ddm-badge{display:inline-flex;align-items:center;height:21px;padding:0 8px;border-radius:999px;border:1px solid var(--dsw-alias-border-l2);background:var(--dsw-alias-bg-layer-2);font-size:11px;font-weight:600;line-height:1;white-space:nowrap;}
.ddm-badge-brand{border-color:color-mix(in srgb,var(--dsw-alias-brand-primary) 45%,var(--dsw-alias-border-l2));background:color-mix(in srgb,var(--dsw-alias-brand-primary) 14%,transparent);}
.ddm-badge-success{border-color:color-mix(in srgb,var(--dsw-alias-state-success-primary) 45%,var(--dsw-alias-border-l2));background:color-mix(in srgb,var(--dsw-alias-state-success-primary) 14%,transparent);}
.ddm-badge-warn{border-color:color-mix(in srgb,var(--dsw-alias-state-warn-primary) 45%,var(--dsw-alias-border-l2));background:color-mix(in srgb,var(--dsw-alias-state-warn-primary) 14%,transparent);}
.ddm-badge-error{border-color:color-mix(in srgb,var(--dsw-alias-state-error-primary) 45%,var(--dsw-alias-border-l2));background:color-mix(in srgb,var(--dsw-alias-state-error-primary) 14%,transparent);}
.ddm-verify{display:flex;flex-direction:column;gap:6px;}
.ddm-verify-row{display:flex;align-items:center;gap:8px;flex-wrap:wrap;font-size:12px;line-height:1.5;}
.ddm-verify-idx{font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;font-size:11px;color:var(--dsw-alias-label-secondary);min-width:18px;}
.ddm-details{border:1px solid var(--dsw-alias-border-l1);border-radius:9px;background:var(--dsw-alias-bg-layer-2);overflow:hidden;}
.ddm-details summary{cursor:pointer;padding:8px 10px;font-size:12px;font-weight:550;color:var(--dsw-alias-label-secondary);user-select:none;}
.ddm-details summary:focus-visible{outline:2px solid var(--dsw-alias-brand-primary);outline-offset:-2px;}
.ddm-log{margin:0;padding:10px 12px;border-top:1px solid var(--dsw-alias-border-l1);font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;font-size:11.5px;line-height:1.55;color:var(--dsw-alias-label-primary);white-space:pre-wrap;overflow-wrap:anywhere;max-height:220px;overflow:auto;}
.ddm-legal{padding:14px 18px;display:flex;flex-direction:column;gap:10px;}
.ddm-legal-title{font-size:13px;font-weight:650;}
.ddm-legal-grid{display:grid;grid-template-columns:1fr 1fr;gap:16px;}
.ddm-legal-col{min-width:0;display:flex;flex-direction:column;gap:5px;}
.ddm-legal-h{font-size:12px;font-weight:650;}
.ddm-legal-p{margin:0;font-size:11.5px;line-height:1.65;color:var(--dsw-alias-label-secondary);overflow-wrap:anywhere;}
.ddm-legal a{color:var(--dsw-alias-brand-primary);text-decoration:none;}
.ddm-legal a:hover{text-decoration:underline;}
.ddm-input-short{flex:none;width:120px;}
.ddm-qc-summary{display:flex;flex-direction:column;gap:8px;}
.ddm-qc-summary-head{display:flex;align-items:center;gap:8px;flex-wrap:wrap;}
.ddm-qc-summary-title{font-size:13.5px;font-weight:650;}
.ddm-qc-counts{display:flex;gap:6px;flex-wrap:wrap;}
.ddm-qc-summary-line{font-size:12px;line-height:1.6;color:var(--dsw-alias-label-secondary);overflow-wrap:anywhere;}
.ddm-qc-group{display:flex;flex-direction:column;gap:8px;margin-top:12px;}
.ddm-qc-group-title{font-size:12px;font-weight:650;color:var(--dsw-alias-label-secondary);letter-spacing:.02em;margin-top:4px;}
.ddm-qc-check{border:1px solid var(--dsw-alias-border-l1);border-radius:9px;background:var(--dsw-alias-bg-layer-2);padding:10px 12px;display:flex;flex-direction:column;gap:6px;}
.ddm-qc-check-head{display:flex;align-items:flex-start;gap:8px;flex-wrap:wrap;}
.ddm-qc-check-title{font-size:12.5px;font-weight:600;line-height:1.45;flex:1;min-width:180px;overflow-wrap:anywhere;}
.ddm-qc-detail{font-size:12px;line-height:1.65;color:var(--dsw-alias-label-secondary);white-space:pre-wrap;overflow-wrap:anywhere;}
.ddm-segs{display:flex;flex-direction:column;gap:6px;margin-top:2px;}
.ddm-seg{display:flex;align-items:center;gap:8px;flex-wrap:wrap;padding:6px 8px;border:1px solid var(--dsw-alias-border-l1);border-radius:7px;background:var(--dsw-alias-bg-layer-1);}
.ddm-seg-time{font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;font-size:11.5px;white-space:nowrap;}
.ddm-seg-meta{font-size:11.5px;line-height:1.45;color:var(--dsw-alias-label-secondary);flex:1;min-width:160px;overflow-wrap:anywhere;}
.ddm-fixbox{display:flex;flex-direction:column;gap:10px;padding:14px;border:1px solid var(--dsw-alias-border-l2);border-radius:10px;background:var(--dsw-alias-bg-layer-2);}
.ddm-fix-title{font-size:13px;font-weight:650;}
.ddm-fix-result{display:flex;flex-direction:column;gap:8px;padding:10px 12px;border:1px solid var(--dsw-alias-border-l1);border-radius:9px;background:var(--dsw-alias-bg-layer-1);}
.ddm-fix-status{display:flex;align-items:center;gap:8px;flex-wrap:wrap;font-size:12px;line-height:1.5;}
.ddm-album-list{display:flex;flex-direction:column;gap:8px;}
.ddm-album-row{display:flex;flex-direction:column;gap:6px;padding:10px 12px;border:1px solid var(--dsw-alias-border-l1);border-radius:9px;background:var(--dsw-alias-bg-layer-2);}
.ddm-album-head{display:flex;align-items:center;gap:8px;flex-wrap:wrap;}
.ddm-album-name{font-size:12.5px;font-weight:650;line-height:1.45;overflow-wrap:anywhere;flex:1;min-width:160px;}
.ddm-album-meta{font-size:11.5px;line-height:1.55;color:var(--dsw-alias-label-secondary);overflow-wrap:anywhere;}
.ddm-issue{border-top:1px solid var(--dsw-alias-border-l1);padding-top:6px;margin-top:6px;display:flex;flex-direction:column;gap:3px;font-size:11.5px;line-height:1.55;}
.ddm-issue:first-child{border-top:0;padding-top:0;margin-top:0;}
.ddm-issue-title{font-weight:600;color:var(--dsw-alias-label-primary);}
@media (max-width:760px){.ddm-status-grid{grid-template-columns:1fr;}.ddm-legal-grid{grid-template-columns:1fr;}.ddm-track{grid-template-columns:1fr;}}
@media (max-width:560px){.ddm-page{padding:20px 14px 44px;}.ddm-path-row{flex-wrap:wrap;}.ddm-path-row .ddm-input{flex-basis:100%;}}
`

    function fmtSize(bytes) {
      if (typeof bytes !== 'number' || !Number.isFinite(bytes)) return ''
      if (bytes < 1024) return `${bytes} B`
      if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
      if (bytes < 1024 * 1024 * 1024) return `${(bytes / 1024 / 1024).toFixed(1)} MB`
      return `${(bytes / 1024 / 1024 / 1024).toFixed(2)} GB`
    }

    function fmtTime(seconds) {
      const total = Math.max(0, Number(seconds) || 0)
      const minutes = Math.floor(total / 60)
      const secs = total - minutes * 60
      return `${String(minutes).padStart(2, '0')}:${secs.toFixed(3).padStart(6, '0')}`
    }

    function qcTone(status) {
      if (status === 'pass') return 'success'
      if (status === 'fail') return 'error'
      if (status === 'warn' || status === 'unknown') return 'warn'
      if (status === 'manual') return 'brand'
      return ''
    }

    function qcLabel(t, status) {
      if (status === 'pass') return t('qc.sPass')
      if (status === 'fail') return t('qc.sFail')
      if (status === 'warn') return t('qc.sWarn')
      if (status === 'manual') return t('qc.sManual')
      if (status === 'unknown') return t('qc.sUnknown')
      return t('qc.sInfo')
    }

    function splitPath(value) {
      const normalized = String(value || '').replace(/\\/g, '/')
      const slash = normalized.lastIndexOf('/')
      if (slash < 0) return { dir: '', base: normalized }
      return { dir: normalized.slice(0, slash) || '/', base: normalized.slice(slash + 1) }
    }

    function stripExt(name) {
      const dot = name.lastIndexOf('.')
      return dot > 0 ? name.slice(0, dot) : name
    }

    function defaultDemuxOut(input) {
      const { dir, base } = splitPath(input)
      const stem = stripExt(base)
      if (!stem) return ''
      return (dir === '/' ? '' : dir) + '/' + stem + '_拆封'
    }

    async function api(route, options) {
      const opts = options || {}
      const init = { method: opts.method || 'GET', headers: {} }
      if (opts.body !== undefined) {
        init.headers['content-type'] = 'application/json'
        init.body = JSON.stringify(opts.body)
      }
      const res = await fetch(`${API_BASE}/${route}`, init)
      let payload = null
      try {
        payload = await res.json()
      } catch {
        payload = null
      }
      if (!res.ok) {
        throw new Error(payload && payload.error ? payload.error : `请求失败（HTTP ${res.status}）`)
      }
      if (!payload || typeof payload !== 'object') throw new Error('返回数据格式不正确')
      return payload
    }

    function DolbyMark(props) {
      const size = props.size || 18
      return h('svg', {
        width: size,
        height: size,
        viewBox: '0 0 36 36',
        'aria-hidden': true,
        style: { display: 'block', flex: 'none' },
      },
      h('defs', null,
        h('linearGradient', { id: 'ddm-logo-grad', x1: '0', y1: '0', x2: '1', y2: '1' },
          h('stop', { offset: '0', stopColor: '#22d3ee' }),
          h('stop', { offset: '1', stopColor: '#2563eb' }))),
      h('circle', { cx: 18, cy: 18, r: 16, fill: 'url(#ddm-logo-grad)' }),
      h('g', { fill: '#ffffff' },
        h('rect', { x: 8.1, y: 14.4, width: 2.6, height: 7.2, rx: 1.3 }),
        h('rect', { x: 12.4, y: 11.4, width: 2.6, height: 13.2, rx: 1.3 }),
        h('rect', { x: 16.7, y: 9.6, width: 2.6, height: 16.8, rx: 1.3 }),
        h('rect', { x: 21.0, y: 12.1, width: 2.6, height: 11.8, rx: 1.3 }),
        h('rect', { x: 25.3, y: 14.4, width: 2.6, height: 7.2, rx: 1.3 })))
    }

    function Badge(props) {
      return h('span', { className: `ddm-badge ${props.tone ? `ddm-badge-${props.tone}` : ''}` }, props.children)
    }

    function StatCard(props) {
      return h('div', { className: 'ddm-stat', title: props.title || undefined },
        h('span', { className: 'ddm-stat-label' }, props.label),
        h('span', { className: 'ddm-stat-value' }, props.value),
        h('span', { className: 'ddm-stat-sub' }, props.sub))
    }

    function kindLabel(t, kind) {
      if (kind === 'ec3' || kind === 'aac' || kind === 'h264' || kind === 'h265' || kind === 'ac3' || kind === 'ac4') {
        return t(`kind.${kind}`)
      }
      return t('kind.other')
    }

    function kindTone(kind) {
      if (kind === 'ec3') return 'brand'
      if (kind === 'aac') return 'success'
      if (kind === 'h264' || kind === 'h265') return ''
      return 'warn'
    }

    function codecLabel(t, codec) {
      return codec === 'aac' ? t('codec.aac') : t('codec.ec3')
    }

    function LogDetails(props) {
      const t = props.t
      const log = props.log || ''
      return h('details', { className: 'ddm-details' },
        h('summary', null, t('log.show')),
        h('pre', { className: 'ddm-log' }, log || t('log.none')))
    }

    function FileRow(props) {
      const t = props.t
      const file = props.file
      return h('div', { className: 'ddm-file' },
        h(Badge, { tone: kindTone(file.kind) }, kindLabel(t, file.kind)),
        h('div', { className: 'ddm-file-main' },
          h('span', { className: 'ddm-file-name' }, file.name),
          h('span', { className: 'ddm-file-meta' }, fmtSize(file.size))),
        h('button', {
          type: 'button',
          className: 'ddm-btn ddm-btn-small',
          onClick: () => props.onCopy(file.path),
        }, props.copied === file.path ? t('btn.copied') : t('btn.copyPath')))
    }

    function TrackRow(props) {
      const t = props.t
      const track = props.track
      return h('div', { className: 'ddm-track' },
        h('span', { className: 'ddm-track-tag' }, props.label),
        h('select', {
          className: 'ddm-select',
          value: track.codec,
          disabled: props.disabled,
          'aria-label': props.label + ' codec',
          onChange: event => props.onChange({ ...track, codec: event.target.value }),
        },
        h('option', { value: 'aac' }, codecLabel(t, 'aac')),
        h('option', { value: 'ec3' }, codecLabel(t, 'ec3'))),
        h('input', {
          className: 'ddm-input',
          type: 'text',
          value: track.path,
          disabled: props.disabled,
          placeholder: t('mux.audioPh'),
          'aria-label': props.label + ' path',
          onChange: event => props.onChange({ ...track, path: event.target.value }),
        }),
        h('button', {
          type: 'button',
          className: 'ddm-btn ddm-btn-small',
          disabled: props.disabled,
          onClick: () => props.onPick(props.label),
        }, t('btn.choose')))
    }

    function DolbyPage(props) {
      const t = props.t
      const rootRef = useRef(null)
      const copyTimer = useRef(null)
      const [status, setStatus] = useState({ phase: 'loading', data: null, error: '' })
      const [tab, setTab] = useState('demux')
      const [uiError, setUiError] = useState('')
      const [copied, setCopied] = useState('')

      const [demuxInput, setDemuxInput] = useState('')
      const [demuxOut, setDemuxOut] = useState('')
      const [demuxBusy, setDemuxBusy] = useState(false)
      const [demuxError, setDemuxError] = useState('')
      const [demuxResult, setDemuxResult] = useState(null)

      const [videoPath, setVideoPath] = useState('')
      const [frameRate, setFrameRate] = useState('')
      const [audio1, setAudio1] = useState({ codec: 'aac', path: '' })
      const [audio2, setAudio2] = useState({ codec: 'ec3', path: '' })
      const [muxOutput, setMuxOutput] = useState('')
      const [overwrite, setOverwrite] = useState(false)
      const [muxBusy, setMuxBusy] = useState(false)
      const [muxError, setMuxError] = useState('')
      const [muxResult, setMuxResult] = useState(null)

      const [admPath, setAdmPath] = useState('')
      const [stereoPath, setStereoPath] = useState('')
      const [loudnessRef, setLoudnessRef] = useState('')
      const [cutoffHz, setCutoffHz] = useState('300')
      const [qcBusy, setQcBusy] = useState(false)
      const [qcError, setQcError] = useState('')
      const [qcResult, setQcResult] = useState(null)
      const [qcNotice, setQcNotice] = useState('')
      const [qcAuditioning, setQcAuditioning] = useState('')
      const [qcReportCopied, setQcReportCopied] = useState(false)
      const [qcReportPath, setQcReportPath] = useState('')

      const [fixLowpass, setFixLowpass] = useState('120')
      const [fixBusy, setFixBusy] = useState(false)
      const [fixError, setFixError] = useState('')
      const [fixResult, setFixResult] = useState(null)
      const [fixNotice, setFixNotice] = useState('')
      const [fixAuditioning, setFixAuditioning] = useState('')

      const [albumFolder, setAlbumFolder] = useState('')
      const [albumCutoff, setAlbumCutoff] = useState('300')
      const [albumBusy, setAlbumBusy] = useState(false)
      const [albumError, setAlbumError] = useState('')
      const [albumResult, setAlbumResult] = useState(null)
      const [albumReportCopied, setAlbumReportCopied] = useState(false)
      const [albumReportPath, setAlbumReportPath] = useState('')

      const loadStatus = useCallback(() => {
        setStatus({ phase: 'loading', data: null, error: '' })
        api('status')
          .then(data => setStatus({ phase: 'ready', data, error: '' }))
          .catch(error => setStatus({ phase: 'error', data: null, error: error.message }))
      }, [])

      useEffect(() => {
        loadStatus()
        return () => {
          if (copyTimer.current) clearTimeout(copyTimer.current)
        }
      }, [loadStatus])

      const runtimeReady = status.phase === 'ready' && Boolean(status.data) && status.data.ok === true

      const copyPath = useCallback(path => {
        if (!navigator.clipboard || !navigator.clipboard.writeText) {
          setUiError(t('err.copy'))
          return
        }
        navigator.clipboard.writeText(path)
          .then(() => {
            setCopied(path)
            if (copyTimer.current) clearTimeout(copyTimer.current)
            copyTimer.current = setTimeout(() => setCopied(''), 1800)
          })
          .catch(() => setUiError(t('err.copy')))
      }, [t])

      const openTarget = useCallback((path, setter) => {
        api('open', { method: 'POST', body: { path } })
          .catch(error => (setter || setUiError)(error.message))
      }, [])

      const chooseFile = useCallback((kind, title, defaultName, onPicked) => {
        setUiError('')
        api('pick', { method: 'POST', body: { kind, title, defaultName: defaultName || '' } })
          .then(result => {
            if (result.path) onPicked(result.path)
          })
          .catch(error => setUiError(error.message))
      }, [])

      const goTab = useCallback(next => {
        setTab(next)
        if (rootRef.current) rootRef.current.scrollTop = 0
      }, [])

      const handlePickDemuxInput = useCallback(() => {
        chooseFile('file', t('pick.title.mp4'), '', path => {
          setDemuxInput(path)
          setDemuxOut(prev => {
            const auto = defaultDemuxOut(path)
            if (!prev || /_拆封$/.test(prev)) return auto
            return prev
          })
          setDemuxError('')
          setDemuxResult(null)
        })
      }, [chooseFile, t])

      const startDemux = useCallback(() => {
        const input = demuxInput.trim()
        if (!input) {
          setDemuxError(t('err.needInput'))
          return
        }
        if (!runtimeReady) {
          setDemuxError(t('err.runtime'))
          return
        }
        const outputFolder = demuxOut.trim() || defaultDemuxOut(input)
        if (!demuxOut.trim()) setDemuxOut(outputFolder)
        setDemuxBusy(true)
        setDemuxError('')
        setDemuxResult(null)
        api('demux', { method: 'POST', body: { input, outputFolder } })
          .then(result => setDemuxResult(result))
          .catch(error => setDemuxError(error.message))
          .finally(() => setDemuxBusy(false))
      }, [demuxInput, demuxOut, runtimeReady, t])

      const useForMux = useCallback(result => {
        const files = result.files || []
        const video = files.find(file => file.kind === 'h264' || file.kind === 'h265')
        const ec3 = files.find(file => file.kind === 'ec3')
        const aac = files.find(file => file.kind === 'aac')
        if (!video) {
          setUiError(t('demux.noVideo'))
          return
        }
        setVideoPath(video.path)
        if (aac && ec3) {
          setAudio1({ codec: 'aac', path: aac.path })
          setAudio2({ codec: 'ec3', path: ec3.path })
        } else if (ec3) {
          setAudio1({ codec: 'ec3', path: ec3.path })
          setAudio2({ codec: 'aac', path: '' })
        } else if (aac) {
          setAudio1({ codec: 'aac', path: aac.path })
          setAudio2({ codec: 'ec3', path: '' })
        } else {
          setAudio1({ codec: 'ec3', path: '' })
          setAudio2({ codec: 'aac', path: '' })
        }
        setFrameRate(result.videoFps && result.videoFps.value ? result.videoFps.value : '')
        const source = result.input || ''
        if (source) {
          const { dir, base } = splitPath(source)
          const stem = stripExt(base)
          if (stem) setMuxOutput((dir === '/' ? '' : dir) + '/' + stem + '_封装.mp4')
        }
        setMuxError('')
        setMuxResult(null)
        goTab('mux')
      }, [goTab, t])

      const pickVideo = useCallback(() => {
        chooseFile('file', t('mux.video'), '', path => {
          setVideoPath(path)
          setMuxError('')
          setMuxResult(null)
          setMuxOutput(prev => {
            if (prev) return prev
            const { dir, base } = splitPath(path)
            const stem = stripExt(base)
            return stem ? (dir === '/' ? '' : dir) + '/' + stem + '_封装.mp4' : prev
          })
        })
      }, [chooseFile, t])

      const pickAudio = useCallback((which, label) => {
        chooseFile('file', label, '', path => {
          if (which === 1) setAudio1(prev => ({ ...prev, path }))
          else setAudio2(prev => ({ ...prev, path }))
          setMuxError('')
          setMuxResult(null)
        })
      }, [chooseFile])

      const pickMuxOutput = useCallback(() => {
        chooseFile('save', t('pick.title.save'), 'output.mp4', path => {
          const next = /\.mp4$/i.test(path) ? path : `${path}.mp4`
          setMuxOutput(next)
          setMuxError('')
          setMuxResult(null)
        })
      }, [chooseFile, t])

      const swapTracks = useCallback(() => {
        setAudio1(audio2)
        setAudio2(audio1)
        setMuxError('')
        setMuxResult(null)
      }, [audio1, audio2])

      const startMux = useCallback(() => {
        const video = videoPath.trim()
        if (!video) {
          setMuxError(t('err.needVideo'))
          return
        }
        const rate = frameRate.trim()
        if (!rate) {
          setMuxError(t('err.needFps'))
          return
        }
        if (!runtimeReady) {
          setMuxError(t('err.runtime'))
          return
        }
        const audios = []
        if (audio1.path.trim()) audios.push({ codec: audio1.codec, path: audio1.path.trim() })
        if (audio2.path.trim()) audios.push({ codec: audio2.codec, path: audio2.path.trim() })
        if (audios.length === 0) {
          setMuxError(t('err.needAudio'))
          return
        }
        let output = muxOutput.trim()
        if (!output) {
          const { dir, base } = splitPath(video)
          const stem = stripExt(base)
          output = dir !== '' ? (dir === '/' ? '' : dir) + '/' + stem + '_封装.mp4' : ''
          if (output) setMuxOutput(output)
        }
        setMuxBusy(true)
        setMuxError('')
        setMuxResult(null)
        api('mux', { method: 'POST', body: { video, audios, output, frameRate: rate, overwrite } })
          .then(result => setMuxResult(result))
          .catch(error => setMuxError(error.message))
          .finally(() => setMuxBusy(false))
      }, [audio1, audio2, frameRate, muxOutput, overwrite, runtimeReady, t, videoPath])

      const pickAdmFile = useCallback(() => {
        chooseFile('file', t('pick.title.adm'), '', path => {
          setAdmPath(path)
          setLoudnessRef('')
          setQcError('')
          setQcResult(null)
          setQcNotice('')
          setQcReportCopied(false)
          setQcReportPath('')
          setFixResult(null)
          setFixError('')
          setFixNotice('')
        })
      }, [chooseFile, t])

      const pickStereoFile = useCallback(() => {
        chooseFile('file', t('pick.title.stereo'), '', path => {
          setStereoPath(path)
          setQcError('')
          setQcResult(null)
          setQcNotice('')
          setQcReportCopied(false)
          setQcReportPath('')
          setFixResult(null)
          setFixError('')
          setFixNotice('')
        })
      }, [chooseFile, t])

      const pickLoudnessRefFile = useCallback(() => {
        chooseFile('file', t('pick.title.loudnessRef'), '', path => {
          setLoudnessRef(path)
          setQcError('')
          setQcResult(null)
          setQcNotice('')
          setQcReportCopied(false)
          setQcReportPath('')
          setFixResult(null)
          setFixError('')
          setFixNotice('')
        })
      }, [chooseFile, t])

      const startPreflight = useCallback(() => {
        const adm = admPath.trim()
        if (!adm) {
          setQcError(t('qc.error.needAdm'))
          return
        }
        const cutoff = Number((cutoffHz || '300').trim())
        if (!Number.isFinite(cutoff) || cutoff < 40 || cutoff > 1000) {
          setQcError(t('qc.error.cutoff'))
          return
        }
        setQcBusy(true)
        setQcError('')
        setQcNotice('')
        setQcResult(null)
        setQcReportCopied(false)
        setQcReportPath('')
        setFixResult(null)
        setFixError('')
        setFixNotice('')
        api('preflight', {
          method: 'POST',
          body: {
            adm,
            stereo: stereoPath.trim() || undefined,
            loudnessRef: loudnessRef.trim() || undefined,
            cutoffHz: cutoff,
          },
        })
          .then(result => setQcResult(result))
          .catch(error => setQcError(error.message))
          .finally(() => setQcBusy(false))
      }, [admPath, stereoPath, loudnessRef, cutoffHz, t])

      const copyQcReport = useCallback(() => {
        if (!qcResult || !qcResult.report) return
        if (!navigator.clipboard || !navigator.clipboard.writeText) {
          setQcError(t('qc.copyFail'))
          return
        }
        navigator.clipboard.writeText(qcResult.report)
          .then(() => setQcReportCopied(true))
          .catch(() => setQcError(t('qc.copyFail')))
      }, [qcResult, t])

      const saveQcReport = useCallback(() => {
        if (!qcResult) return
        setQcError('')
        api('save-report', { method: 'POST', body: { adm: qcResult.file.path, report: qcResult.report } })
          .then(result => setQcReportPath(result.path))
          .catch(error => setQcError(error.message))
      }, [qcResult])

      const auditionSegment = useCallback((seg, channelIndex) => {
        if (!qcResult) return
        const key = `${channelIndex}-${seg.startSec}-${seg.endSec}`
        setQcAuditioning(key)
        setQcNotice('')
        setQcError('')
        api('audition', {
          method: 'POST',
          body: {
            path: qcResult.file.path,
            channelIndex,
            startSec: seg.startSec,
            endSec: seg.endSec,
          },
        })
          .then(result => {
            setQcNotice(result.playing ? t('qc.playNote') : `${t('qc.auditionFile')}${result.tempPath}`)
          })
          .catch(error => setQcError(error.message))
          .finally(() => setQcAuditioning(''))
      }, [qcResult, t])

      const startLfeFix = useCallback(() => {
        if (!qcResult) {
          setFixError(t('fix.error.needPreflight'))
          return
        }
        const lp = Number((fixLowpass || '120').trim())
        if (!Number.isFinite(lp) || lp < 60 || lp > 300) {
          setFixError(t('fix.error.cutoff'))
          return
        }
        if (!qcResult.channelMap || qcResult.channelMap.confidence !== 'high' || !qcResult.lfe || qcResult.lfe.channelIndices.length === 0) {
          setFixError(t('fix.error.needPreflight'))
          return
        }
        setFixBusy(true)
        setFixError('')
        setFixNotice('')
        setFixResult(null)
        api('lfe-fix', {
          method: 'POST',
          body: {
            adm: qcResult.file.path,
            lowpassHz: lp,
            highpassHz: 20,
            checkCutoffHz: qcResult.lfe.cutoffHz,
          },
        })
          .then(result => setFixResult(result))
          .catch(error => setFixError(error.message))
          .finally(() => setFixBusy(false))
      }, [qcResult, fixLowpass, t])

      const auditionFixClip = useCallback(which => {
        if (!fixResult || !fixResult.worstSegment) return
        const seg = fixResult.worstSegment
        const channelIndex = seg.channelIndex !== undefined ? seg.channelIndex : fixResult.lfeChannels[0]
        const path = which === 'before' ? fixResult.source : fixResult.output
        setFixAuditioning(which)
        setFixNotice('')
        setFixError('')
        api('audition', {
          method: 'POST',
          body: { path, channelIndex, startSec: seg.startSec, endSec: seg.endSec },
        })
          .then(result => {
            setFixNotice(result.playing ? t('qc.playNote') : `${t('qc.auditionFile')}${result.tempPath}`)
          })
          .catch(error => setFixError(error.message))
          .finally(() => setFixAuditioning(''))
      }, [fixResult, t])

      const pickAlbumFolder = useCallback(() => {
        chooseFile('folder', t('pick.title.album'), '', path => {
          setAlbumFolder(path)
          setAlbumError('')
          setAlbumResult(null)
          setAlbumReportCopied(false)
          setAlbumReportPath('')
        })
      }, [chooseFile, t])

      const startAlbum = useCallback(() => {
        const folder = albumFolder.trim()
        if (!folder) {
          setAlbumError(t('album.error.needFolder'))
          return
        }
        const cutoff = Number((albumCutoff || '300').trim())
        if (!Number.isFinite(cutoff) || cutoff < 40 || cutoff > 1000) {
          setAlbumError(t('album.error.cutoff'))
          return
        }
        setAlbumBusy(true)
        setAlbumError('')
        setAlbumResult(null)
        setAlbumReportCopied(false)
        setAlbumReportPath('')
        api('batch-preflight', { method: 'POST', body: { folder, cutoffHz: cutoff } })
          .then(result => setAlbumResult(result))
          .catch(error => setAlbumError(error.message))
          .finally(() => setAlbumBusy(false))
      }, [albumFolder, albumCutoff, t])

      const copyAlbumReport = useCallback(() => {
        if (!albumResult || !albumResult.report) return
        if (!navigator.clipboard || !navigator.clipboard.writeText) {
          setAlbumError(t('qc.copyFail'))
          return
        }
        navigator.clipboard.writeText(albumResult.report)
          .then(() => setAlbumReportCopied(true))
          .catch(() => setAlbumError(t('qc.copyFail')))
      }, [albumResult, t])

      const saveAlbumReportToDisk = useCallback(() => {
        if (!albumResult) return
        setAlbumError('')
        api('save-album-report', { method: 'POST', body: { folder: albumResult.folder, report: albumResult.report } })
          .then(result => setAlbumReportPath(result.path))
          .catch(error => setAlbumError(error.message))
      }, [albumResult])

      const renderFixBox = () => {
        if (!qcResult) return null
        const lfeStatus = qcResult.lfe ? qcResult.lfe.status : null
        const canFix = (lfeStatus === 'fail' || lfeStatus === 'warn') &&
          qcResult.channelMap && qcResult.channelMap.confidence === 'high' &&
          qcResult.lfe.channelIndices.length > 0
        if (!canFix && !fixResult) return null
        const fr = fixResult
        return h('div', { className: 'ddm-fixbox' },
          h('div', { className: 'ddm-section-head', style: { marginBottom: 0 } },
            h('div', { className: 'ddm-fix-title' }, t('fix.title')),
            h('p', { className: 'ddm-section-desc' }, t('fix.desc'))),
          h('div', { className: 'ddm-field' },
            h('label', { className: 'ddm-label', htmlFor: 'ddm-fix-lowpass' }, t('fix.lowpass')),
            h('div', { className: 'ddm-path-row' },
              h('input', {
                id: 'ddm-fix-lowpass',
                className: 'ddm-input ddm-input-short',
                type: 'text',
                value: fixLowpass,
                disabled: fixBusy,
                inputMode: 'numeric',
                onChange: event => {
                  setFixLowpass(event.target.value)
                  setFixError('')
                },
              }),
              h('button', {
                type: 'button',
                className: 'ddm-btn ddm-btn-primary',
                disabled: fixBusy,
                onClick: startLfeFix,
              }, fixBusy ? t('fix.busy') : t('fix.button'))),
            h('p', { className: 'ddm-hint' }, t('fix.lowpassHint'))),
          fixError ? h('div', { className: 'ddm-alert', role: 'alert' }, fixError) : null,
          fr ? h('div', { className: 'ddm-fix-result' },
            h('div', { className: 'ddm-result-head' },
              h('span', { className: 'ddm-result-title' }, t('fix.done')),
              h(Badge, { tone: 'success' }, 'OK')),
            h('div', { className: 'ddm-result-path' }, fr.output),
            h('div', { className: 'ddm-fix-status' },
              h('span', null, `${t('fix.before')}:`),
              h(Badge, { tone: qcTone(fr.beforeStatus) }, qcLabel(t, fr.beforeStatus)),
              h('span', null, `→ ${t('fix.after')}:`),
              h(Badge, { tone: qcTone(fr.afterStatus) }, qcLabel(t, fr.afterStatus)),
              h('span', { className: 'ddm-hint' }, `${fr.lowpassHz} Hz LP / ${fr.highpassHz} Hz HP`)),
            fr.warnings && fr.warnings.length > 0
              ? h('div', { className: 'ddm-alert ddm-alert-warn', role: 'status' }, fr.warnings.join('\n'))
              : null,
            fixNotice ? h('div', { className: 'ddm-qc-summary-line' }, fixNotice) : null,
            h('div', { className: 'ddm-actions' },
              h('button', {
                type: 'button',
                className: 'ddm-btn ddm-btn-small',
                disabled: !fr.worstSegment || fixAuditioning === 'before',
                onClick: () => auditionFixClip('before'),
              }, fixAuditioning === 'before' ? t('qc.auditioning') : t('fix.auditionBefore')),
              h('button', {
                type: 'button',
                className: 'ddm-btn ddm-btn-small',
                disabled: !fr.worstSegment || fixAuditioning === 'after',
                onClick: () => auditionFixClip('after'),
              }, fixAuditioning === 'after' ? t('qc.auditioning') : t('fix.auditionAfter')),
              h('button', {
                type: 'button',
                className: 'ddm-btn ddm-btn-small',
                onClick: () => openTarget(fr.output, setFixError),
              }, t('fix.reveal'))),
            h('p', { className: 'ddm-hint' }, t('fix.note'))) : null)
      }

      const renderAlbum = () => {
        const result = albumResult
        const summary = result ? result.summary : null
        let summaryTone = 'success'
        let summaryText = t('qc.summaryPass')
        if (summary) {
          if (summary.overall === 'fail') {
            summaryTone = 'error'
            summaryText = t('qc.summaryFail')
          } else if (summary.overall === 'warn') {
            summaryTone = 'warn'
            summaryText = t('qc.summaryWarn')
          }
        }
        return h('section', { className: 'ddm-card' },
          h('div', { className: 'ddm-section-head' },
            h('h2', { className: 'ddm-section-title' }, t('album.heading')),
            h('p', { className: 'ddm-section-desc' }, t('album.desc'))),
          h('div', { className: 'ddm-form' },
            h('div', { className: 'ddm-field' },
              h('label', { className: 'ddm-label', htmlFor: 'ddm-album-folder' }, t('album.folder')),
              h('div', { className: 'ddm-path-row' },
                h('input', {
                  id: 'ddm-album-folder',
                  className: 'ddm-input',
                  type: 'text',
                  value: albumFolder,
                  disabled: albumBusy,
                  placeholder: t('album.folderPh'),
                  onChange: event => {
                    setAlbumFolder(event.target.value)
                    setAlbumError('')
                    setAlbumResult(null)
                  },
                }),
                h('button', { type: 'button', className: 'ddm-btn', disabled: albumBusy, onClick: pickAlbumFolder }, t('btn.choose')))),
            h('div', { className: 'ddm-field' },
              h('label', { className: 'ddm-label', htmlFor: 'ddm-album-cutoff' }, t('album.cutoff')),
              h('div', { className: 'ddm-path-row' },
                h('input', {
                  id: 'ddm-album-cutoff',
                  className: 'ddm-input ddm-input-short',
                  type: 'text',
                  value: albumCutoff,
                  disabled: albumBusy,
                  inputMode: 'numeric',
                  onChange: event => {
                    setAlbumCutoff(event.target.value)
                    setAlbumError('')
                    setAlbumResult(null)
                    setAlbumReportCopied(false)
                    setAlbumReportPath('')
                  },
                }))),
            h('div', { className: 'ddm-actions' },
              h('button', {
                type: 'button',
                className: 'ddm-btn ddm-btn-primary',
                disabled: albumBusy,
                onClick: startAlbum,
              }, albumBusy ? t('album.busy') : t('album.start')))),
          albumError ? h('div', { className: 'ddm-alert', role: 'alert', style: { marginTop: '12px' } }, albumError) : null,
          result ? h('div', { className: 'ddm-result', style: { marginTop: '14px' } },
            h('div', { className: 'ddm-qc-summary' },
              h('div', { className: 'ddm-qc-summary-head' },
                h('span', { className: 'ddm-qc-summary-title' }, t('album.summary')),
                h(Badge, { tone: summaryTone }, summaryText),
                h('div', { className: 'ddm-qc-counts' },
                  h(Badge, { tone: 'success' }, `PASS ${summary.pass}`),
                  h(Badge, { tone: summary.warn > 0 ? 'warn' : '' }, `WARN ${summary.warn}`),
                  h(Badge, { tone: summary.fail > 0 ? 'error' : '' }, `FAIL ${summary.fail}`),
                  h(Badge, { tone: summary.checkFail > 0 ? 'error' : '' }, `单项 FAIL ${summary.checkFail}`),
                  h(Badge, { tone: summary.checkWarn > 0 ? 'warn' : '' }, `单项 WARN ${summary.checkWarn}`))),
              h('div', { className: 'ddm-qc-summary-line' },
                `${result.folder} · ${result.tracks.length} 首 ADM BWF · 扫描 WAV ${result.scannedWavs} · LFE ${result.cutoffHz} Hz`),
              h('div', { className: 'ddm-actions' },
                h('button', { type: 'button', className: 'ddm-btn ddm-btn-primary', onClick: copyAlbumReport },
                  albumReportCopied ? t('album.copied') : t('album.copyReport')),
                h('button', { type: 'button', className: 'ddm-btn', onClick: saveAlbumReportToDisk }, t('album.saveReport'))),
              albumReportPath ? h('div', { className: 'ddm-qc-summary-line' }, `${t('album.saved')}${albumReportPath}`) : null,
              h('details', { className: 'ddm-details' },
                h('summary', null, t('album.reportView')),
                h('pre', { className: 'ddm-log' }, result.report))),
            h('div', { className: 'ddm-qc-group' },
              h('div', { className: 'ddm-qc-group-title' }, t('album.albumChecks')),
              result.albumChecks.map((check, idx) => h('div', { className: 'ddm-qc-check', key: check.id || idx },
                h('div', { className: 'ddm-qc-check-head' },
                  h(Badge, { tone: qcTone(check.status) }, qcLabel(t, check.status)),
                  h('span', { className: 'ddm-qc-check-title' }, check.title)),
                check.detail ? h('div', { className: 'ddm-qc-detail' }, check.detail) : null))),
            h('div', { className: 'ddm-qc-group' },
              h('div', { className: 'ddm-qc-group-title' }, t('album.trackList')),
              h('div', { className: 'ddm-album-list' },
                result.tracks.map(track => h('div', { className: 'ddm-album-row', key: track.path },
                  h('div', { className: 'ddm-album-head' },
                    h(Badge, { tone: qcTone(track.overall) }, qcLabel(t, track.overall)),
                    h('span', { className: 'ddm-album-name' }, track.relativePath),
                    h(Badge, {
                      tone: track.lfeStatus === 'pass' ? 'success' : track.lfeStatus === 'fail' ? 'error' : track.lfeStatus ? 'warn' : '',
                    }, `LFE ${track.lfeStatus ? String(track.lfeStatus).toUpperCase() : 'N/A'}`),
                    h(Badge, { tone: track.stereoMatched ? 'success' : 'warn' }, track.stereoMatched ? t('album.stereoYes') : t('album.stereoNo'))),
                  h('div', { className: 'ddm-album-meta' },
                    `${track.bitsPerSample}-bit · ${track.sampleRate} Hz · ${track.channels} 声道 · ${Number(track.duration).toFixed(3)} s · ${t('album.loudness')}: ${
                      track.loudness && track.loudness.available
                        ? `${track.loudness.integratedLufs === null ? 'N/A' : track.loudness.integratedLufs} LUFS / ${track.loudness.truePeakDbfs === null ? 'N/A' : track.loudness.truePeakDbfs} dBTP${track.loudness.sourcePath ? `（${String(track.loudness.sourcePath).split('/').pop()}）` : ''}`
                        : '—'
                    }`),
                  track.issues.length > 0
                    ? h('details', { className: 'ddm-details' },
                      h('summary', null, `${t('album.issues')} (${track.issues.length})`),
                      h('div', { className: 'ddm-log', style: { fontFamily: 'inherit' } },
                        track.issues.map((issue, idx) => h('div', { className: 'ddm-issue', key: `${issue.id}-${idx}` },
                          h('span', { className: 'ddm-issue-title' }, `${String(issue.status).toUpperCase()}: ${issue.title}`),
                          issue.detail ? h('span', { className: 'ddm-qc-detail' }, issue.detail) : null))))
                    : h('span', { className: 'ddm-hint' }, t('album.noIssues'))))))
            ) : null)
      }

      const renderQc = () => {
        const result = qcResult
        const summary = result ? result.summary : null
        let summaryTone = 'success'
        let summaryText = t('qc.summaryPass')
        if (summary) {
          if (summary.overall === 'fail') {
            summaryTone = 'error'
            summaryText = t('qc.summaryFail')
          } else if (summary.overall === 'warn') {
            summaryTone = 'warn'
            summaryText = t('qc.summaryWarn')
          }
        }
        const groups = []
        if (result) {
          for (const check of result.checks) {
            let group = groups.find(item => item.name === check.group)
            if (!group) {
              group = { name: check.group, checks: [] }
              groups.push(group)
            }
            group.checks.push(check)
          }
        }
        return h('section', { className: 'ddm-card' },
          h('div', { className: 'ddm-section-head' },
            h('h2', { className: 'ddm-section-title' }, t('qc.heading')),
            h('p', { className: 'ddm-section-desc' }, t('qc.desc'))),
          h('div', { className: 'ddm-form' },
            h('div', { className: 'ddm-field' },
              h('label', { className: 'ddm-label', htmlFor: 'ddm-adm-path' }, t('qc.adm')),
              h('div', { className: 'ddm-path-row' },
                h('input', {
                  id: 'ddm-adm-path',
                  className: 'ddm-input',
                  type: 'text',
                  value: admPath,
                  disabled: qcBusy,
                  placeholder: t('qc.admPh'),
                  onChange: event => {
                    setAdmPath(event.target.value)
                    setLoudnessRef('')
                    setQcError('')
                    setQcResult(null)
                  },
                }),
                h('button', { type: 'button', className: 'ddm-btn', disabled: qcBusy, onClick: pickAdmFile }, t('btn.choose')))),
            h('div', { className: 'ddm-field' },
              h('label', { className: 'ddm-label', htmlFor: 'ddm-stereo-path' }, t('qc.stereo')),
              h('div', { className: 'ddm-path-row' },
                h('input', {
                  id: 'ddm-stereo-path',
                  className: 'ddm-input',
                  type: 'text',
                  value: stereoPath,
                  disabled: qcBusy,
                  placeholder: t('qc.stereoPh'),
                  onChange: event => {
                    setStereoPath(event.target.value)
                    setQcError('')
                    setQcResult(null)
                  },
                }),
                h('button', { type: 'button', className: 'ddm-btn', disabled: qcBusy, onClick: pickStereoFile }, t('btn.choose')))),
            h('div', { className: 'ddm-field' },
              h('label', { className: 'ddm-label', htmlFor: 'ddm-cutoff' }, t('qc.cutoff')),
              h('div', { className: 'ddm-path-row' },
                h('input', {
                  id: 'ddm-cutoff',
                  className: 'ddm-input ddm-input-short',
                  type: 'text',
                  value: cutoffHz,
                  disabled: qcBusy,
                  inputMode: 'numeric',
                  onChange: event => {
                    setCutoffHz(event.target.value)
                    setQcError('')
                    setQcResult(null)
                    setQcReportCopied(false)
                    setQcReportPath('')
                  },
                })),
              h('p', { className: 'ddm-hint' }, t('qc.cutoffHint'))),
            h('div', { className: 'ddm-field' },
              h('label', { className: 'ddm-label', htmlFor: 'ddm-loudness-ref' }, t('qc.loudnessRef')),
              h('div', { className: 'ddm-path-row' },
                h('input', {
                  id: 'ddm-loudness-ref',
                  className: 'ddm-input',
                  type: 'text',
                  value: loudnessRef,
                  disabled: qcBusy,
                  placeholder: t('qc.loudnessRefPh'),
                  onChange: event => {
                    setLoudnessRef(event.target.value)
                    setQcError('')
                    setQcResult(null)
                    setQcReportCopied(false)
                    setQcReportPath('')
                  },
                }),
                h('button', { type: 'button', className: 'ddm-btn', disabled: qcBusy, onClick: pickLoudnessRefFile }, t('btn.choose'))),
              h('p', { className: 'ddm-hint' }, t('qc.loudnessRefHint'))),
            h('div', { className: 'ddm-actions' },
              h('button', {
                type: 'button',
                className: 'ddm-btn ddm-btn-primary',
                disabled: qcBusy,
                onClick: startPreflight,
              }, qcBusy ? t('qc.busy') : t('qc.start')))),
          qcError ? h('div', { className: 'ddm-alert', role: 'alert', style: { marginTop: '12px' } }, qcError) : null,
          result ? h('div', { className: 'ddm-result', style: { marginTop: '14px' } },
            h('div', { className: 'ddm-qc-summary' },
              h('div', { className: 'ddm-qc-summary-head' },
                h('span', { className: 'ddm-qc-summary-title' }, t('qc.summary')),
                h(Badge, { tone: summaryTone }, summaryText),
                h('div', { className: 'ddm-qc-counts' },
                  h(Badge, { tone: 'success' }, `PASS ${summary.pass}`),
                  h(Badge, { tone: summary.warn > 0 ? 'warn' : '' }, `WARN ${summary.warn}`),
                  h(Badge, { tone: summary.fail > 0 ? 'error' : '' }, `FAIL ${summary.fail}`),
                  h(Badge, { tone: 'brand' }, `${t('qc.sManual')} ${summary.manual}`))),
              h('div', { className: 'ddm-qc-summary-line' },
                `${result.file.name} · ${result.file.bitsPerSample}-bit / ${result.file.sampleRate} Hz / ${result.file.channels} 声道 / ${fmtTime(result.file.duration)} · LFE ${result.lfe.cutoffHz} Hz`),
              summary.fail === 0 && summary.warn === 0 && summary.manual > 0
                ? h('div', { className: 'ddm-qc-summary-line' }, t('qc.manualRemain'))
                : null,
              qcNotice ? h('div', { className: 'ddm-qc-summary-line' }, qcNotice) : null,
              h('div', { className: 'ddm-actions' },
                h('button', { type: 'button', className: 'ddm-btn ddm-btn-primary', onClick: copyQcReport },
                  qcReportCopied ? t('qc.reportCopied') : t('qc.reportCopy')),
                h('button', { type: 'button', className: 'ddm-btn', onClick: saveQcReport }, t('qc.reportSave'))),
              qcReportPath ? h('div', { className: 'ddm-qc-summary-line' }, `${t('qc.reportSaved')}${qcReportPath}`) : null,
              h('details', { className: 'ddm-details' },
                h('summary', null, t('qc.reportView')),
                h('pre', { className: 'ddm-log' }, result.report))),
            renderFixBox(),
            groups.map(group => h('div', { className: 'ddm-qc-group', key: group.name },
              h('div', { className: 'ddm-qc-group-title' }, group.name),
              group.checks.map(check => h('div', { className: 'ddm-qc-check', key: check.id },
                h('div', { className: 'ddm-qc-check-head' },
                  h(Badge, { tone: qcTone(check.status) }, qcLabel(t, check.status)),
                  h('span', { className: 'ddm-qc-check-title' }, check.title)),
                check.detail ? h('div', { className: 'ddm-qc-detail' }, check.detail) : null,
                check.segments && check.segments.length > 0
                  ? h('div', { className: 'ddm-segs' },
                    check.segments.map((seg, idx) => {
                      const ch = seg.channelIndex !== undefined ? seg.channelIndex : check.channelIndex
                      const key = `${ch}-${seg.startSec}-${seg.endSec}`
                      return h('div', { className: 'ddm-seg', key: `${key}-${idx}` },
                        h(Badge, { tone: seg.severity === 'fail' ? 'error' : 'warn' }, String(seg.severity).toUpperCase()),
                        h('span', { className: 'ddm-seg-time' }, `${fmtTime(seg.startSec)} – ${fmtTime(seg.endSec)}`),
                        h('span', { className: 'ddm-seg-meta' },
                          `${Number(seg.durationSec).toFixed(2)} s · HP RMS ${seg.hpRmsDbfs !== null && seg.hpRmsDbfs !== undefined ? Number(seg.hpRmsDbfs).toFixed(2) : '—'} dBFS · ${seg.ratioDb !== null && seg.ratioDb !== undefined ? Number(seg.ratioDb).toFixed(2) : '—'} dB`),
                        h('button', {
                          type: 'button',
                          className: 'ddm-btn ddm-btn-small',
                          disabled: qcAuditioning === key,
                          onClick: () => auditionSegment(seg, ch),
                        }, qcAuditioning === key ? t('qc.auditioning') : t('qc.audition')))
                    }))
                  : null
              ))
            ))
          ) : null)
      }

      const renderDemux = () => {
        const result = demuxResult
        const files = result && Array.isArray(result.files) ? result.files : []
        return h('section', { className: 'ddm-card' },
          h('div', { className: 'ddm-section-head' },
            h('h2', { className: 'ddm-section-title' }, t('demux.heading')),
            h('p', { className: 'ddm-section-desc' }, t('demux.desc'))),
          h('div', { className: 'ddm-form' },
            h('div', { className: 'ddm-field' },
              h('label', { className: 'ddm-label', htmlFor: 'ddm-demux-input' }, t('demux.input')),
              h('div', { className: 'ddm-path-row' },
                h('input', {
                  id: 'ddm-demux-input',
                  className: 'ddm-input',
                  type: 'text',
                  value: demuxInput,
                  disabled: demuxBusy,
                  placeholder: t('demux.inputPh'),
                  onChange: event => {
                    setDemuxInput(event.target.value)
                    setDemuxError('')
                    setDemuxResult(null)
                  },
                  onBlur: () => {
                    if (demuxInput.trim() && !demuxOut.trim()) setDemuxOut(defaultDemuxOut(demuxInput.trim()))
                  },
                }),
                h('button', { type: 'button', className: 'ddm-btn', disabled: demuxBusy, onClick: handlePickDemuxInput }, t('btn.choose')))),
            h('div', { className: 'ddm-field' },
              h('label', { className: 'ddm-label', htmlFor: 'ddm-demux-out' }, t('demux.output')),
              h('div', { className: 'ddm-path-row' },
                h('input', {
                  id: 'ddm-demux-out',
                  className: 'ddm-input',
                  type: 'text',
                  value: demuxOut,
                  disabled: demuxBusy,
                  placeholder: t('demux.outputPh'),
                  onChange: event => {
                    setDemuxOut(event.target.value)
                    setDemuxError('')
                    setDemuxResult(null)
                  },
                }),
                h('button', {
                  type: 'button',
                  className: 'ddm-btn',
                  disabled: demuxBusy,
                  onClick: () => chooseFile('folder', t('pick.title.folder'), '', path => {
                    setDemuxOut(path)
                    setDemuxError('')
                    setDemuxResult(null)
                  }),
                }, t('btn.choose'))),
              h('p', { className: 'ddm-hint' }, t('demux.outputHint'))),
            h('div', { className: 'ddm-actions' },
              h('button', {
                type: 'button',
                className: 'ddm-btn ddm-btn-primary',
                disabled: demuxBusy || !runtimeReady,
                onClick: startDemux,
              }, demuxBusy ? t('demux.busy') : t('demux.start')))),
          demuxError ? h('div', { className: 'ddm-alert', role: 'alert', style: { marginTop: '12px' } }, demuxError) : null,
          result ? h('div', { className: 'ddm-result' },
            h('div', { className: 'ddm-result-head' },
              h('span', { className: 'ddm-result-title' }, t('demux.done')),
              h(Badge, { tone: 'success' }, 'OK'),
              h('span', { className: 'ddm-result-path', style: { flexBasis: '100%' } }, result.outputFolder)),
            h('div', { className: 'ddm-verify-row' },
              h('span', { className: 'ddm-verify-idx' }, 'FPS'),
              h('span', null, `${t('demux.srcFps')}: `),
              h(Badge, { tone: result.videoFps ? 'brand' : 'warn' }, result.videoFps ? `${result.videoFps.label} fps` : t('demux.fpsUnknown'))),
            files.length > 0
              ? h('div', null, files.map(file => h(FileRow, { key: file.path, t, file, copied, onCopy: copyPath })))
              : h('p', { className: 'ddm-hint' }, t('demux.empty')),
            result.warnings && result.warnings.length > 0
              ? h('div', { className: 'ddm-alert ddm-alert-warn', role: 'status' }, result.warnings.join('\n'))
              : null,
            h('div', { className: 'ddm-actions' },
              h('button', {
                type: 'button',
                className: 'ddm-btn ddm-btn-primary',
                disabled: !files.some(file => file.kind === 'h264' || file.kind === 'h265'),
                onClick: () => useForMux(result),
              }, t('demux.useForMux')),
              h('button', {
                type: 'button',
                className: 'ddm-btn',
                onClick: () => openTarget(result.outputFolder, setDemuxError),
              }, t('demux.openFolder'))),
            h(LogDetails, { t, log: result.log })) : null)
      }

      const renderMux = () => {
        const result = muxResult
        const tracks = result && Array.isArray(result.tracks) ? result.tracks : []
        return h('section', { className: 'ddm-card' },
          h('div', { className: 'ddm-section-head' },
            h('h2', { className: 'ddm-section-title' }, t('mux.heading')),
            h('p', { className: 'ddm-section-desc' }, t('mux.desc'))),
          h('div', { className: 'ddm-form' },
            h('div', { className: 'ddm-field' },
              h('label', { className: 'ddm-label', htmlFor: 'ddm-video' }, t('mux.video')),
              h('div', { className: 'ddm-path-row' },
                h('input', {
                  id: 'ddm-video',
                  className: 'ddm-input',
                  type: 'text',
                  value: videoPath,
                  disabled: muxBusy,
                  placeholder: t('mux.videoPh'),
                  onChange: event => {
                    setVideoPath(event.target.value)
                    setMuxError('')
                    setMuxResult(null)
                  },
                }),
                h('button', { type: 'button', className: 'ddm-btn', disabled: muxBusy, onClick: pickVideo }, t('btn.choose')))),
            h('div', { className: 'ddm-field' },
              h('div', { className: 'ddm-inline' },
                h('span', { className: 'ddm-label' }, t('mux.audios')),
                h('button', { type: 'button', className: 'ddm-btn ddm-btn-small', disabled: muxBusy, onClick: swapTracks }, t('mux.swap'))),
              h('div', { className: 'ddm-tracks' },
                h(TrackRow, {
                  t,
                  label: t('mux.track1'),
                  track: audio1,
                  disabled: muxBusy,
                  onChange: track => { setAudio1(track); setMuxError(''); setMuxResult(null) },
                  onPick: label => pickAudio(1, label),
                }),
                h(TrackRow, {
                  t,
                  label: t('mux.track2'),
                  track: audio2,
                  disabled: muxBusy,
                  onChange: track => { setAudio2(track); setMuxError(''); setMuxResult(null) },
                  onPick: label => pickAudio(2, label),
                })),
              h('p', { className: 'ddm-hint' }, t('mux.trackHint'))),
            h('div', { className: 'ddm-field' },
              h('label', { className: 'ddm-label', htmlFor: 'ddm-fps' }, t('mux.fps')),
              h('div', { className: 'ddm-path-row' },
                h('input', {
                  id: 'ddm-fps',
                  className: 'ddm-input',
                  type: 'text',
                  list: 'ddm-fps-options',
                  value: frameRate,
                  disabled: muxBusy,
                  placeholder: t('mux.fpsPh'),
                  onChange: event => {
                    setFrameRate(event.target.value)
                    setMuxError('')
                    setMuxResult(null)
                  },
                }),
                h('datalist', { id: 'ddm-fps-options' },
                  ['23.976', '24', '25', '29.97', '30', '50', '59.94', '60'].map(value => h('option', { key: value, value })))),
              h('p', { className: 'ddm-hint' }, t('mux.fpsHint'))),
            h('div', { className: 'ddm-field' },
              h('label', { className: 'ddm-label', htmlFor: 'ddm-mux-output' }, t('mux.output')),
              h('div', { className: 'ddm-path-row' },
                h('input', {
                  id: 'ddm-mux-output',
                  className: 'ddm-input',
                  type: 'text',
                  value: muxOutput,
                  disabled: muxBusy,
                  placeholder: t('mux.outputPh'),
                  onChange: event => {
                    setMuxOutput(event.target.value)
                    setMuxError('')
                    setMuxResult(null)
                  },
                }),
                h('button', { type: 'button', className: 'ddm-btn', disabled: muxBusy, onClick: pickMuxOutput }, t('btn.choose'))),
              h('label', { className: 'ddm-check' },
                h('input', {
                  type: 'checkbox',
                  checked: overwrite,
                  disabled: muxBusy,
                  onChange: event => setOverwrite(event.target.checked),
                }),
                t('mux.overwrite'))),
            h('div', { className: 'ddm-actions' },
              h('button', {
                type: 'button',
                className: 'ddm-btn ddm-btn-primary',
                disabled: muxBusy || !runtimeReady,
                onClick: startMux,
              }, muxBusy ? t('mux.busy') : t('mux.start')))),
          muxError ? h('div', { className: 'ddm-alert', role: 'alert', style: { marginTop: '12px' } }, muxError) : null,
          result ? h('div', { className: 'ddm-result' },
            h('div', { className: 'ddm-result-head' },
              h('span', { className: 'ddm-result-title' }, t('mux.done')),
              h(Badge, { tone: 'success' }, 'OK'),
              h('span', { className: 'ddm-result-path', style: { flexBasis: '100%' } }, `${result.output} · ${fmtSize(result.size)}`)),
            tracks.length > 0
              ? h('div', { className: 'ddm-verify' },
                h('span', { className: 'ddm-hint' }, t('mux.tracksTitle')),
                (() => {
                  let audioIndex = 0
                  return tracks.map((track, index) => {
                    let role = t('kind.other')
                    if (track.kind === 'video') role = t('mux.videoTrack')
                    else if (track.kind === 'audio') {
                      audioIndex += 1
                      role = `${t('mux.audioTrack')} ${audioIndex}`
                    }
                    const tone = track.codec === 'EC3 (E-AC-3)' ? 'brand' : track.codec === 'AAC' ? 'success' : ''
                    return h('div', { className: 'ddm-verify-row', key: index },
                      h('span', { className: 'ddm-verify-idx' }, String(index + 1)),
                      h('span', null, role),
                      h(Badge, { tone }, track.codec))
                  })
                })())
              : h('p', { className: 'ddm-hint' }, t('mux.noTracks')),
            h('div', { className: 'ddm-actions' },
              h('button', {
                type: 'button',
                className: 'ddm-btn ddm-btn-primary',
                onClick: () => openTarget(result.output, setMuxError),
              }, t('btn.reveal')),
              h('button', {
                type: 'button',
                className: 'ddm-btn',
                onClick: () => copyPath(result.output),
              }, copied === result.output ? t('btn.copied') : t('btn.copyPath'))),
            h(LogDetails, { t, log: result.log })) : null)
      }

      let kernelValue = status.phase === 'loading' ? t('status.loading') : '—'
      if (status.phase === 'ready' && status.data) {
        const tools = status.data.tools || {}
        const parts = []
        if (tools.muxer) parts.push(`mp4muxer ${tools.muxer.shortVersion}`)
        if (tools.demuxer) parts.push(`mp4demuxer ${tools.demuxer.shortVersion}`)
        kernelValue = parts.length > 0 ? parts.join(' · ') : '—'
      }
      let envValue = '—'
      let envSub = ''
      if (status.phase === 'ready' && status.data) {
        envValue = `${status.data.platform === 'darwin' ? 'macOS' : status.data.platform} · ${status.data.arch}`
        const state = status.data.rosetta ? status.data.rosetta.state : ''
        envSub = state === 'available' ? t('stat.envSubRosetta') : state === 'native' ? t('stat.envSubNative') : state === 'missing' ? t('stat.envSubMissing') : ''
      }
      const kernelTitle = status.phase === 'ready' && status.data && status.data.tools && status.data.tools.muxer
        ? `${status.data.tools.muxer.version} / ${status.data.tools.demuxer ? status.data.tools.demuxer.version : ''}`
        : undefined

      const statusAlert = status.phase === 'error'
        ? status.error
        : (status.phase === 'ready' && status.data && !status.data.ok ? (status.data.error || t('status.loading')) : '')

      return h('div', { className: 'ddm-root', ref: rootRef },
        h('style', null, CSS),
        h('div', { className: 'ddm-page' },
          h('div', { className: 'ddm-head' },
            h('div', { className: 'ddm-logo' }, h(DolbyMark, { size: 40 })),
            h('div', { className: 'ddm-headtext' },
              h('h1', { className: 'ddm-h1' }, t('title')),
              h('p', { className: 'ddm-sub' }, t('subtitle')))),
          h('section', { className: 'ddm-card' },
            h('div', { className: 'ddm-status-head' },
              h('span', { className: 'ddm-kicker' }, t('stat.heading')),
              h('button', {
                type: 'button',
                className: 'ddm-btn ddm-btn-small',
                disabled: status.phase === 'loading',
                onClick: loadStatus,
              }, t('status.refresh'))),
            h('div', { className: 'ddm-status-grid' },
              h(StatCard, {
                label: t('stat.kernel'),
                value: kernelValue,
                sub: t('stat.kernelSub'),
                title: kernelTitle,
              }),
              h(StatCard, {
                label: t('stat.env'),
                value: envValue,
                sub: envSub,
              }),
              h(StatCard, {
                label: t('stat.legal'),
                value: t('stat.legalValue'),
                sub: t('stat.legalSub'),
              })),
            statusAlert ? h('div', { className: 'ddm-alert', role: 'alert', style: { marginTop: '12px' } }, statusAlert) : null),
          uiError ? h('div', { className: 'ddm-alert', role: 'alert' },
            h('div', { className: 'ddm-alert-head' },
              h('span', null, uiError),
              h('button', {
                type: 'button',
                className: 'ddm-btn ddm-btn-small',
                onClick: () => setUiError(''),
              }, t('common.dismiss')))) : null,
          h('div', { className: 'ddm-tabs', role: 'tablist' },
            h('button', {
              type: 'button',
              role: 'tab',
              className: 'ddm-tab',
              'aria-selected': tab === 'demux',
              'data-active': tab === 'demux' ? 'true' : 'false',
              onClick: () => goTab('demux'),
            }, t('tab.demux')),
            h('button', {
              type: 'button',
              role: 'tab',
              className: 'ddm-tab',
              'aria-selected': tab === 'mux',
              'data-active': tab === 'mux' ? 'true' : 'false',
              onClick: () => goTab('mux'),
            }, t('tab.mux')),
            h('button', {
              type: 'button',
              role: 'tab',
              className: 'ddm-tab',
              'aria-selected': tab === 'apple',
              'data-active': tab === 'apple' ? 'true' : 'false',
              onClick: () => goTab('apple'),
            }, t('tab.apple')),
            h('button', {
              type: 'button',
              role: 'tab',
              className: 'ddm-tab',
              'aria-selected': tab === 'album',
              'data-active': tab === 'album' ? 'true' : 'false',
              onClick: () => goTab('album'),
            }, t('tab.album'))),
          tab === 'demux' ? renderDemux() : tab === 'mux' ? renderMux() : tab === 'apple' ? renderQc() : renderAlbum(),
          h('section', { className: 'ddm-card ddm-legal' },
            h('span', { className: 'ddm-legal-title' }, t('legal.title')),
            h('div', { className: 'ddm-legal-grid' },
              h('div', { className: 'ddm-legal-col' },
                h('span', { className: 'ddm-legal-h' }, t('legal.dolbyTitle')),
                h('p', { className: 'ddm-legal-p' }, t('legal.dolbyText')),
                h('p', { className: 'ddm-legal-p' }, t('legal.dolbyCopyright')),
                h('p', { className: 'ddm-legal-p' },
                  t('legal.sourceLabel'),
                  h('a', { href: 'https://github.com/DolbyLaboratories/dlb_mp4base', target: '_blank', rel: 'noreferrer' }, 'dlb_mp4base'),
                  ' · ',
                  h('a', { href: 'https://github.com/DolbyLaboratories/dlb_mp4demux', target: '_blank', rel: 'noreferrer' }, 'dlb_mp4demux')),
                h('p', { className: 'ddm-legal-p' }, t('legal.licenseFiles'))),
              h('div', { className: 'ddm-legal-col' },
                h('span', { className: 'ddm-legal-h' }, t('legal.pluginTitle')),
                h('p', { className: 'ddm-legal-p' }, t('legal.pluginText')),
                h('p', { className: 'ddm-legal-p' }, t('legal.trademark')))))))
    }

    function SidebarIcon(props) {
      return h('span', {
        style: { display: 'inline-flex', alignItems: 'center', justifyContent: 'center' },
      }, h(DolbyMark, { size: typeof props.size === 'number' ? props.size : 18 }))
    }

    function apply(ctx) {
      ctx.effect(() => ctx.locale.register(NS, { zh, en }), 'dolby-demux-mux: dictionaries')
      const t = ctx.locale.bind(NS)
      function Page(props) {
        const slotT = props && typeof props.t === 'function' ? props.t : t
        return h(DolbyPage, { t: slotT })
      }
      ctx.slots.inject('main', () => ctx.slots.inject('sidebar.panellist', () => {
        const stopMain = ctx.slots.register({ name: 'main', key: PANEL_ID, locale: NS }, Page)
        let stopEntry
        try {
          stopEntry = ctx.slots.register({
            name: 'sidebar.panellist',
            id: PANEL_ID,
            order: 35,
            label: () => t('entry'),
            locale: NS,
          }, SidebarIcon)
        } catch (error) {
          stopMain()
          throw error
        }
        return () => {
          if (typeof stopEntry === 'function') stopEntry()
          if (typeof stopMain === 'function') stopMain()
        }
      }))
    }

    return {
      name: 'dolby-demux-mux',
      inject: ['slots', 'locale'],
      apply,
    }
  },
})
