import { spawn } from 'node:child_process'
import { constants as fsConstants } from 'node:fs'
import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { runProcess } from './dolby.js'
import { stemKey, isStereoOrBinauralName, isLikelyMultichannelRenderName } from './names.js'
import {
  LFE_THRESHOLDS,
  analyzeAdmXml,
  analyzeLfeChannel,
  audioHasSignal,
  extractChannelSnippet,
  parseWav,
  resolveChannelMap,
} from './wav.js'

const PKG_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const DEFAULT_LFE_CUTOFF_HZ = 300
const LAYOUT_BY_CHANNELS = new Map([
  [2, 'stereo'],
  [6, '5.1'],
  [8, '7.1'],
  [10, '5.1.4'],
  [12, '7.1.4'],
])
const RENDERED_COMPANION_EXTENSIONS = new Set(['.mp4', '.mov', '.m4a', '.m4v'])

/**
 * For Object-based ADM files, overall loudness can only be measured on a
 * rendered mix (Dolby recommends the Renderer's 5.1 loudness re-render), not
 * by summing raw ADM tracks. Look for a rendered companion in the same folder.
 * Stereo/binaural renders are never used as the loudness reference.
 */
async function findRenderedCompanion(admPath) {
  const dir = path.dirname(admPath)
  const admStem = path.basename(admPath, path.extname(admPath))
  const admKey = stemKey(admStem)
  let entries
  try {
    entries = await fs.readdir(dir, { withFileTypes: true })
  } catch {
    return null
  }
  const candidates = []
  for (const entry of entries) {
    if (!entry.isFile() || entry.name.startsWith('.')) continue
    const ext = path.extname(entry.name).toLowerCase()
    if (!RENDERED_COMPANION_EXTENSIONS.has(ext)) continue
    if (isStereoOrBinauralName(entry.name)) continue
    const stem = path.basename(entry.name, ext)
    if (stem === admStem) return path.join(dir, entry.name)
    if (stemKey(stem) === admKey) candidates.push(path.join(dir, entry.name))
  }
  if (candidates.length === 1) return candidates[0]
  if (candidates.length > 1) {
    const preferred = candidates.filter(candidate => isLikelyMultichannelRenderName(candidate))
    if (preferred.length === 1) return preferred[0]
  }
  return null
}
const GROUP_ORDER = [
  '文件与格式',
  'ADM 元数据',
  'LFE 全频内容（Apple 10.10）',
  '响度与真峰值',
  '与立体声参考同步',
  '人工确认项',
]

function requireAbsolute(value, label) {
  if (typeof value !== 'string' || value.trim() === '') throw new Error(`${label}不能为空`)
  if (value.includes('\0')) throw new Error(`${label}包含非法字符`)
  if (!path.isAbsolute(value)) throw new Error(`${label}必须是绝对路径`)
  return path.normalize(value)
}

async function requireFile(target, label) {
  const st = await fs.stat(target).catch(() => null)
  if (!st) throw new Error(`${label}不存在：${target}`)
  if (!st.isFile()) throw new Error(`${label}不是文件：${target}`)
  return st
}

function round(value, digits = 2) {
  if (!Number.isFinite(value)) return null
  const factor = 10 ** digits
  const result = Math.round(value * factor) / factor
  return Object.is(result, -0) ? 0 : result
}

function formatTime(seconds) {
  const total = Math.max(0, Number(seconds) || 0)
  const hours = Math.floor(total / 3600)
  const minutes = Math.floor((total % 3600) / 60)
  const secs = total - hours * 3600 - minutes * 60
  const secText = secs.toFixed(3).padStart(6, '0')
  if (hours > 0) return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}:${secText}`
  return `${String(minutes).padStart(2, '0')}:${secText}`
}

function formatDb(value, unit = 'dBFS') {
  if (value === null || value === undefined || !Number.isFinite(value)) return '—'
  return `${value.toFixed(2)} ${unit}`
}

async function findExecutable(name, extraDirs = []) {
  const dirs = [
    ...(process.env.PATH || '').split(path.delimiter),
    ...extraDirs,
    '/opt/homebrew/bin',
    '/usr/local/bin',
    '/usr/bin',
    '/bin',
    '/usr/sbin',
    '/sbin',
  ].filter(Boolean)
  const seen = new Set()
  for (const dir of dirs) {
    if (seen.has(dir)) continue
    seen.add(dir)
    const candidate = path.join(dir, name)
    try {
      await fs.access(candidate, fsConstants.X_OK)
      return candidate
    } catch {
      // keep looking
    }
  }
  return null
}

async function pluginVersion() {
  try {
    const pkg = JSON.parse(await fs.readFile(path.join(PKG_ROOT, 'package.json'), 'utf8'))
    return pkg.version || 'unknown'
  } catch {
    return 'unknown'
  }
}

function parseLoudnessSummary(text) {
  const integrated = text.match(/Integrated loudness:\s*\n\s*I:\s*(-?\d+(?:\.\d+)?)\s*LUFS/i)
  const truePeak = text.match(/True peak:\s*\n\s*Peak:\s*(-?\d+(?:\.\d+)?)\s*dBFS/i)
  const lra = text.match(/LRA:\s*(-?\d+(?:\.\d+)?)\s*LU/i)
  if (!integrated && !truePeak) return null
  const numeric = match => {
    if (!match) return null
    const value = Number(match[1])
    if (!Number.isFinite(value)) return null
    return Object.is(value, -0) ? 0 : value
  }
  return {
    integratedLufs: numeric(integrated),
    truePeakDbfs: numeric(truePeak),
    lra: numeric(lra),
  }
}

async function measureLoudness(ffmpeg, filePath, layout) {
  const attempts = [{ layout: null }]
  if (layout) attempts.push({ layout })
  let lastReason = ''
  for (const attempt of attempts) {
    const args = ['-hide_banner', '-nostats']
    if (attempt.layout) args.push('-channel_layout', attempt.layout)
    args.push('-i', filePath, '-filter_complex', 'ebur128=peak=true', '-f', 'null', '-')
    try {
      const result = await runProcess(ffmpeg, args, { timeoutMs: 5 * 60 * 1000 })
      const text = [result.stdout, result.stderr].filter(Boolean).join('\n')
      const parsed = parseLoudnessSummary(text)
      if (parsed && parsed.integratedLufs !== null) {
        return {
          available: true,
          ...parsed,
          lra: parsed.lra,
          layoutUsed: attempt.layout || 'auto',
          tool: 'ffmpeg ebur128',
        }
      }
      lastReason = result.code === 0
        ? 'ffmpeg 未返回响度摘要'
        : `ffmpeg 退出码 ${result.code}：${(result.stderr || result.stdout || '').split('\n').slice(-2).join(' ').trim()}`
    } catch (error) {
      lastReason = error instanceof Error ? error.message : String(error)
    }
  }
  return { available: false, reason: lastReason || 'ffmpeg 测量失败', tool: 'ffmpeg ebur128' }
}

function summarizeStatus(statuses) {
  if (statuses.includes('fail')) return 'fail'
  if (statuses.includes('warn')) return 'warn'
  if (statuses.includes('unknown')) return 'unknown'
  return 'pass'
}

function makeLfeSummaryDetail(track, analysis) {
  const m = analysis.metrics
  const totalRiskSec = analysis.segments.reduce((sum, seg) => sum + (seg.durationSec || 0), 0)
  const parts = []
  if (m.silent) {
    parts.push('LFE 声道基本静音（≤ -90 dBFS 视为静音），不含可检测的全频内容。')
  } else {
    parts.push(
      `LFE 总 RMS ${formatDb(m.lfeRmsDbfs)}，峰值 ${formatDb(m.lfePeakDbfs)}；` +
      `>${analysis.cutoffHz} Hz 高频 RMS ${formatDb(m.hpRmsDbfs)}（相对 LFE ${formatDb(m.ratioDb, 'dB')}），高频峰值 ${formatDb(m.hpPeakDbfs)}。`,
    )
    if (analysis.segmentCount === 0) {
      parts.push(`未发现超过预警阈值的高频片段（${analysis.totalWindows} 个 100 ms 窗口，前 ${analysis.warmupSec ?? 0.5} 秒为滤波器预热不参与判定）。`)
    } else {
      parts.push(
        `发现 ${analysis.segmentCount} 个风险片段，总风险时长约 ${totalRiskSec.toFixed(2)} 秒（列出 ${analysis.segments.length} 个）。` +
        (analysis.segmentsTruncated ? '片段过多，仅显示风险最高的部分。' : ''),
      )
    }
    const corr = m.maxCorrelation
    if (corr && Math.abs(corr.r) >= 0.85 && analysis.status !== 'pass') {
      parts.push(`LFE 与前 120 秒第 ${corr.channelNumber} 个 WAV 声道高度相关（r=${corr.r}），疑似整轨误送入 LFE，请先检查路由。`)
    }
    if (analysis.status === 'fail' || analysis.status === 'warn') {
      parts.push('Apple 规范要求 LFE 声道中不得存在全频内容，送入 LFE 的内容需要低通滤波（Dolby 建议起点：20 Hz 高通 + 120 Hz 低通）。请回 DAW 检查 LFE 路由/滤波后重新导出。')
    }
  }
  if (analysis.truncatedNote) parts.push(analysis.truncatedNote)
  return parts.join(' ')
}

function buildReport(result) {
  const lines = []
  const summary = result.summary
  lines.push('苹果音乐交付预检报告（预检工具，不是 Apple 官方 QC）')
  lines.push(`生成时间：${result.generatedAt}`)
  lines.push(`工具：dsh-dolby-demux-mux v${result.tool.version}`)
  if (result.tool.ffmpeg) lines.push(`响度工具：ffmpeg (${result.tool.ffmpegVersion || '已找到'})`)
  lines.push('')
  lines.push(`ADM BWF：${result.file.path}`)
  lines.push(`文件：${result.file.container}/${result.file.formatName}，${result.file.bitsPerSample}-bit，${result.file.sampleRate} Hz，${result.file.channels} 声道，时长 ${formatTime(result.file.duration)}，${result.file.size} 字节`)
  if (result.stereo && result.stereo.provided) {
    lines.push(`立体声参考：${result.stereo.path}（${result.stereo.channels ?? '?'} 声道，${result.stereo.sampleRate ?? '?'} Hz，${result.stereo.bitsPerSample ?? '?'}-bit，时长 ${formatTime(result.stereo.duration ?? 0)}）`)
  } else {
    lines.push('立体声参考：未提供')
  }
  lines.push(`LFE 检查截止频率：${result.lfe.cutoffHz} Hz（高频检测阈值；Dolby 建议 LFE 低通起点为 120 Hz，默认 300 Hz 用于降低低通滤波泄漏造成的误报）`)
  lines.push('')
  lines.push(`总结：${summary.overall.toUpperCase()} — PASS ${summary.pass}，WARN ${summary.warn}，FAIL ${summary.fail}，INFO ${summary.info}，人工确认 ${summary.manual}`)
  lines.push('说明：本报告是基于文件分析与固定阈值的交付前预检，不等同于 Apple 官方 QC 结果；Apple 官方规则中无法自动判断的项目列在“人工确认项”。')
  lines.push('')

  const groups = []
  for (const check of result.checks) {
    let group = groups.find(item => item.name === check.group)
    if (!group) {
      group = { name: check.group, checks: [] }
      groups.push(group)
    }
    group.checks.push(check)
  }
  groups.sort((a, b) => {
    const ai = GROUP_ORDER.indexOf(a.name)
    const bi = GROUP_ORDER.indexOf(b.name)
    return (ai < 0 ? 99 : ai) - (bi < 0 ? 99 : bi)
  })

  for (const group of groups) {
    lines.push(`【${group.name}】`)
    for (const check of group.checks) {
      const label = check.status === 'manual' ? '人工确认' : check.status.toUpperCase()
      lines.push(`[${label}] ${check.title}`)
      if (check.detail) {
        for (const part of String(check.detail).split('\n')) lines.push(`    ${part}`)
      }
      if (check.segments && check.segments.length > 0) {
        lines.push('    风险片段：')
        for (const seg of check.segments.slice(0, 20)) {
          lines.push(
            `    - ${formatTime(seg.startSec)} – ${formatTime(seg.endSec)}（${seg.durationSec.toFixed(2)} s，${seg.severity.toUpperCase()}）` +
            ` 高频RMS ${formatDb(seg.hpRmsDbfs)}，占比 ${formatDb(seg.ratioDb, 'dB')}，高频峰值 ${formatDb(seg.hpPeakDbfs)}`,
          )
        }
        if (check.segments.length > 20) lines.push(`    … 其余 ${check.segments.length - 20} 个片段略`)
      }
      if (check.status === 'manual') lines.push('    [ ] 已人工确认')
    }
    lines.push('')
  }

  lines.push('## 规范依据与免责声明')
  lines.push('- Apple Immersive Audio Source Profile: https://help.apple.com/itc/videoaudioassetguide/en.lproj/itcf946aaace.html')
  lines.push('- Apple Music Style Guide §10 Immersive Audio（特别是 10.10 LFE 全频内容）: https://help.apple.com/itc/musicstyleguide/en.lproj/itc8fb0fdaf2.html')
  lines.push('- Dolby Support: How Should I Route LFE in a Dolby Atmos Music Mix（LFE 高通 20 Hz / 低通 120 Hz 起点）: https://professionalsupport.dolby.com/s/article/How-Should-I-Route-LFE-in-a-Dolby-Atmos-Music-Mix')
  lines.push('- 本预检仅用于提前发现风险，不构成 Apple 官方认证，也不替代分发平台 QC；LFE 检测阈值为本工具默认值，可按需在界面调整截止频率。')
  return lines.join('\n')
}

/**
 * Run the Apple Music delivery preflight on an ADM BWF file.
 */
export async function runPreflight({ adm, stereo, cutoffHz, loudnessRef } = {}) {
  const admPath = requireAbsolute(adm, 'ADM BWF 文件')
  await requireFile(admPath, 'ADM BWF 文件')
  const stereoPath = stereo && String(stereo).trim() ? requireAbsolute(stereo, '立体声参考 WAV') : null
  if (stereoPath) await requireFile(stereoPath, '立体声参考 WAV')
  const loudnessRefPath = loudnessRef && String(loudnessRef).trim() ? requireAbsolute(loudnessRef, '响度参考文件') : null
  if (loudnessRefPath) await requireFile(loudnessRefPath, '响度参考文件')

  let cutoff = DEFAULT_LFE_CUTOFF_HZ
  if (cutoffHz !== undefined && cutoffHz !== null && cutoffHz !== '') {
    cutoff = Number(cutoffHz)
    if (!Number.isFinite(cutoff) || cutoff < 40 || cutoff > 1000) {
      throw new Error('LFE 检测截止频率需在 40–1000 Hz 之间')
    }
  }

  const generatedAt = new Date().toLocaleString('zh-CN', { hour12: false })
  const checks = []
  const addCheck = check => {
    checks.push({
      status: 'info',
      ...check,
      detail: check.detail || '',
    })
  }

  let header
  try {
    header = await parseWav(admPath)
  } catch (error) {
    throw new Error(`无法解析 ADM BWF：${error instanceof Error ? error.message : String(error)}`)
  }

  const version = await pluginVersion()
  const ffmpeg = await findExecutable('ffmpeg')
  let ffmpegVersion = null
  if (ffmpeg) {
    try {
      const v = await runProcess(ffmpeg, ['-version'], { timeoutMs: 10_000 })
      ffmpegVersion = (v.stdout || v.stderr || '').split('\n')[0].trim() || null
    } catch {
      ffmpegVersion = null
    }
  }

  // ---- Format checks -------------------------------------------------------
  let overallSignal = false
  try {
    overallSignal = await audioHasSignal(admPath, header)
  } catch {
    overallSignal = false
  }
  const formatSummary = `${header.container}/${header.fmt.formatName}，${header.fmt.channels} 声道，${header.fmt.sampleRate} Hz，${header.fmt.bitsPerSample}-bit，${header.frames} 帧，${formatTime(header.duration)}`
  addCheck({
    id: 'format.pcm',
    group: '文件与格式',
    title: 'PCM 线性音频',
    status: header.fmt.formatCode === 1 ? 'pass' : 'fail',
    detail: header.fmt.formatCode === 1 ? `${formatSummary}` : `当前格式 ${header.fmt.formatName}，不是 Apple 要求的 LPCM 线性音频。`,
  })
  addCheck({
    id: 'format.bits',
    group: '文件与格式',
    title: '24-bit 量化',
    status: header.fmt.bitsPerSample === 24 ? 'pass' : 'fail',
    detail: `当前 bit depth = ${header.fmt.bitsPerSample} bit；Apple 要求 24-bit LPCM${header.fmt.validBits && header.fmt.validBits !== header.fmt.bitsPerSample ? `（valid bits = ${header.fmt.validBits}）` : ''}。`,
  })
  addCheck({
    id: 'format.sampleRate',
    group: '文件与格式',
    title: '采样率 48 kHz 或 96 kHz',
    status: header.fmt.sampleRate === 48000 || header.fmt.sampleRate === 96000 ? 'pass' : 'fail',
    detail: `当前采样率 = ${header.fmt.sampleRate} Hz；Apple 要求 48 kHz 或 96 kHz（96 kHz 在 Apple 输出时会转换为 48 kHz）。`,
  })
  addCheck({
    id: 'format.signal',
    group: '文件与格式',
    title: '文件包含有效音频（非整轨静音）',
    status: header.frames > 0 && overallSignal ? 'pass' : 'fail',
    detail: header.frames > 0 && overallSignal ? `共 ${header.frames} 帧，时长 ${formatTime(header.duration)}。` : '文件 data chunk 为空或所有采样均为 0（Apple 不接受无音频数据的 ADM）。',
  })
  addCheck({
    id: 'format.bext',
    group: '文件与格式',
    title: 'BWF bext 元数据',
    status: header.bext && header.bext.present ? 'pass' : 'warn',
    detail: header.bext && header.bext.present
      ? `BWF bext 存在（originator：${header.bext.originator || '空'}；time reference：${header.bext.timeReference ?? '—'} samples）。`
      : '缺少 bext chunk，可能不是完整的 BWF；请确认导出格式为 BWF ADM。',
  })
  addCheck({
    id: 'format.container',
    group: '文件与格式',
    title: 'WAV 容器',
    status: 'info',
    detail: `${header.container} / WAVE${header.isRf64 ? '（RF64/BW64 大文件容器）' : ''}；总大小 ${header.size} 字节。`,
  })

  // ---- ADM metadata checks ------------------------------------------------
  let admInfo = null
  let admError = null
  if (!header.hasAxml) {
    addCheck({
      id: 'adm.axml',
      group: 'ADM 元数据',
      title: 'ADM axml 元数据',
      status: 'fail',
      detail: '文件中没有 axml chunk，不是 ADM BWF；Apple Music 要求交付 BWF ADM。',
    })
  } else {
    try {
      admInfo = analyzeAdmXml(header.axmlText)
      const c = admInfo.counts
      addCheck({
        id: 'adm.axml',
        group: 'ADM 元数据',
        title: 'ADM axml 元数据',
        status: c.channels === 0 && c.trackUIDs === 0 ? 'warn' : 'pass',
        detail: `XML 可解析；audioProgramme ${c.programmes}，audioContent ${c.contents}，audioObject ${c.objects}，audioPackFormat ${c.packs}，audioChannelFormat ${c.channels}，audioTrackFormat ${c.trackFormats}，audioTrackUID ${c.trackUIDs}。`,
      })
    } catch (error) {
      admError = error instanceof Error ? error.message : String(error)
      addCheck({
        id: 'adm.axml',
        group: 'ADM 元数据',
        title: 'ADM axml 元数据',
        status: 'fail',
        detail: `axml 存在但解析失败：${admError}`,
      })
    }
  }
  addCheck({
    id: 'adm.chna',
    group: 'ADM 元数据',
    title: 'chna 轨道映射',
    status: header.hasChna ? 'pass' : 'warn',
    detail: header.hasChna
      ? `chna 存在，包含 ${header.chna?.entries?.length ?? 0} 条有效轨道映射（numTracks=${header.chna?.numTracks ?? 0}，numUIDs=${header.chna?.numUIDs ?? 0}）。`
      : '缺少 chna chunk；LFE 声道定位将退回低置信度方式，建议从 DAW 重新导出带 chna 的 ADM BWF。',
  })
  if (admInfo && admInfo.hasObjects) {
    addCheck({
      id: 'adm.objects',
      group: 'ADM 元数据',
      title: 'ADM 含对象（Objects）',
      status: 'info',
      detail: `检测到 Objects 类型的 pack/channelFormat。含 Objects 时不能对原始 ADM 轨道求和测整体响度；本工具会尝试用同目录渲染成品或手动指定的响度参考文件作参考测量，未找到时提示人工确认。`,
    })
  }

  const channelMap = resolveChannelMap(header, admInfo)

  // ---- LFE full-frequency pre-check ---------------------------------------
  const lfeChannels = []
  const seenLfeChannels = new Set()
  let lfeOverall = 'unknown'
  if (channelMap.lfeTracks.length > 0) {
    for (const track of channelMap.lfeTracks) {
      if (seenLfeChannels.has(track.channelIndex)) continue
      seenLfeChannels.add(track.channelIndex)
      try {
        const analysis = await analyzeLfeChannel({
          filePath: admPath,
          header,
          channelIndex: track.channelIndex,
          cutoffHz: cutoff,
          excludeChannels: channelMap.lfeChannelIndices,
        })
        const totalRiskSec = analysis.segments.reduce((sum, seg) => sum + (seg.durationSec || 0), 0)
        analysis.warmupSec = Math.min(0.5, header.duration / 10)
        analysis.totalRiskSec = round(totalRiskSec, 3)
        analysis.truncatedNote = analysis.segmentsTruncated ? `风险片段较多，仅返回前 ${analysis.segments.length} 个（按风险优先）。` : null
        lfeChannels.push({ ...track, analysis })
        addCheck({
          id: `lfe.channel.${track.channelIndex}`,
          group: 'LFE 全频内容（Apple 10.10）',
          title: `LFE 声道（WAV 第 ${track.channelIndex + 1} 声道 / 轨道 ${track.trackIndex}${track.channelName ? ` / ${track.channelName}` : ''}）全频内容预检`,
          status: analysis.status,
          detail: makeLfeSummaryDetail(track, analysis),
          segments: analysis.segments,
          channelIndex: track.channelIndex,
        })
      } catch (error) {
        lfeChannels.push({
          ...track,
          analysis: { status: 'unknown', error: error instanceof Error ? error.message : String(error), segments: [], metrics: {} },
        })
        addCheck({
          id: `lfe.channel.${track.channelIndex}`,
          group: 'LFE 全频内容（Apple 10.10）',
          title: `LFE 声道（WAV 第 ${track.channelIndex + 1} 声道）全频内容预检`,
          status: 'unknown',
          detail: `无法完成 LFE 分析：${error instanceof Error ? error.message : String(error)}`,
        })
      }
    }
    lfeOverall = summarizeStatus(lfeChannels.map(item => item.analysis.status))
    if (channelMap.confidence === 'low') {
      addCheck({
        id: 'lfe.mapping.low',
        group: 'LFE 全频内容（Apple 10.10）',
        title: 'LFE 声道定位置信度较低',
        status: 'warn',
        detail: `LFE 声道不是通过 chna+ADM 精确定位，而是通过 ${channelMap.method} 推断（WAV 第 ${channelMap.lfeChannelIndices.map(i => i + 1).join('、')} 声道）。请核对声道顺序后再采信 LFE 结果。`,
      })
    }
  } else if (channelMap.method === 'none') {
    lfeOverall = 'unknown'
    addCheck({
      id: 'lfe.none',
      group: 'LFE 全频内容（Apple 10.10）',
      title: 'LFE 声道定位',
      status: 'warn',
      detail: '未能从 chna/ADM/WAVE channel mask 定位 LFE 声道，LFE 全频内容检查未完成。请确认文件为完整 ADM BWF（含 chna 与正确声道映射）。',
    })
  } else {
    lfeOverall = 'pass'
    addCheck({
      id: 'lfe.none',
      group: 'LFE 全频内容（Apple 10.10）',
      title: 'LFE 声道全频内容检查',
      status: 'pass',
      detail: 'ADM/轨道映射中未发现 LFE 声道（无 LFE 内容需要检查）。',
    })
  }

  // ---- Loudness / true peak ------------------------------------------------
  const loudness = {
    available: false,
    judged: false,
    integratedLufs: null,
    truePeakDbfs: null,
    lra: null,
    tool: 'ffmpeg ebur128',
    layout: null,
    sourcePath: null,
    sourceKind: null,
    note: '',
  }
  const channelCount = header.fmt.channels
  const layout = LAYOUT_BY_CHANNELS.get(channelCount) || null
  // Standard WAVE layouts put LFE at the 4th channel (index 3). If the ADM
  // mapping places LFE elsewhere, ffmpeg's automatic layout would mis-weight
  // loudness, so skip auto judgement instead of reporting a misleading value.
  const layoutMatchesLfe = channelCount === 2 ||
    (channelMap.lfeChannelIndices.length === 1 && channelMap.lfeChannelIndices[0] === 3)
  const addMeasuredLoudness = (measured, sourceLabel, sourceKind, caveat) => {
    loudness.available = true
    loudness.judged = measured.integratedLufs !== null && measured.truePeakDbfs !== null
    loudness.integratedLufs = measured.integratedLufs
    loudness.truePeakDbfs = measured.truePeakDbfs
    loudness.lra = measured.lra
    loudness.layout = measured.layoutUsed
    loudness.sourcePath = sourceLabel
    loudness.sourceKind = sourceKind
    loudness.note = sourceKind === 'adm-direct'
      ? `ffmpeg ebur128 直接测量 ADM 固定声道布局（通道布局：${measured.layoutUsed}）`
      : `ffmpeg ebur128 测量参考文件：${sourceLabel}`
    const sourceText = sourceKind === 'adm-direct' ? 'ADM 固定声道布局直接测量（参考值）' : `参考文件：${sourceLabel}`
    const integratedStatus = measured.integratedLufs <= -18.0 ? 'pass' : 'fail'
    const integratedMargin = round(-18.0 - measured.integratedLufs, 2)
    addCheck({
      id: 'loudness.integrated',
      group: '响度与真峰值',
      title: '整体响度 ≤ -18 LKFS（ITU-R BS.1770-4）',
      status: integratedStatus,
      detail: `实测 ${measured.integratedLufs.toFixed(1)} LUFS（ffmpeg ebur128，一位小数；${
        integratedMargin >= 0 ? `距上限还有 ${integratedMargin.toFixed(1)} dB 余量` : `超出上限 ${Math.abs(integratedMargin).toFixed(1)} dB`
      }）。测量来源：${sourceText}。Apple 要求不得超过 -18 LKFS。${caveat || ''}`,
    })
    if (measured.truePeakDbfs === null) {
      addCheck({
        id: 'loudness.truePeak',
        group: '响度与真峰值',
        title: '真峰值 ≤ -1 dBTP（ITU-R BS.1770-4）',
        status: 'warn',
        detail: `ffmpeg ebur128 未返回有限的真峰值（可能为 -inf，常见于静音或极低电平的参考文件）。测量来源：${sourceText}。请确认参考文件不是静音或损坏，并在 Renderer 或分发平台确认真峰值 ≤ -1 dBTP。`,
      })
    } else {
      const peakStatus = measured.truePeakDbfs <= -1.0 ? 'pass' : 'fail'
      const peakMargin = round(-1.0 - measured.truePeakDbfs, 2)
      addCheck({
        id: 'loudness.truePeak',
        group: '响度与真峰值',
        title: '真峰值 ≤ -1 dBTP（ITU-R BS.1770-4）',
        status: peakStatus,
        detail: `实测 ${measured.truePeakDbfs.toFixed(1)} dBTP（ffmpeg ebur128，一位小数；${
          peakMargin >= 0 ? `距上限还有 ${peakMargin.toFixed(1)} dB 余量` : `超出上限 ${Math.abs(peakMargin).toFixed(1)} dB`
        }）。测量来源：${sourceText}。Apple 要求不得超过 -1 dBTP。${caveat || ''}`,
      })
    }
    if (measured.lra !== null) {
      addCheck({
        id: 'loudness.lra',
        group: '响度与真峰值',
        title: 'Loudness Range（参考）',
        status: 'info',
        detail: `LRA = ${measured.lra.toFixed(1)} LU（仅作参考，不是 Apple 交付上限项）。`,
      })
    }
  }

  if (!ffmpeg) {
    loudness.note = '未找到 ffmpeg'
    addCheck({
      id: 'loudness.auto',
      group: '响度与真峰值',
      title: '整体响度与真峰值（未检查）',
      status: 'warn',
      detail: '未找到 ffmpeg，无法自动测量整体响度/真峰值。请安装 ffmpeg（macOS 可用 brew install ffmpeg）后重试，或在 DAW/分发平台确认：整体响度 ≤ -18 LKFS（ITU-R BS.1770-4），真峰值 ≤ -1 dBTP。',
    })
  } else {
    let externalRef = loudnessRefPath
    let externalKind = loudnessRefPath ? 'explicit-reference' : null
    if (!externalRef) {
      const companion = await findRenderedCompanion(admPath)
      if (companion) {
        externalRef = companion
        externalKind = 'rendered-companion'
      }
    }
    let handled = false
    if (externalRef) {
      const measured = await measureLoudness(ffmpeg, externalRef, null)
      if (measured.available) {
        const caveat = '该数值来自渲染成品/指定参考文件（近似 5.1 loudness re-render），不是对 ADM 原始轨道直接求和；Dolby 推荐使用 Renderer 内置 5.1 loudness re-render 复核，最终以 Apple QC 为准。'
        addMeasuredLoudness(measured, externalRef, externalKind, caveat)
        handled = true
      } else if (admInfo && admInfo.hasObjects) {
        loudness.note = `参考文件响度测量失败：${measured.reason || '未知错误'}`
        addCheck({
          id: 'loudness.auto',
          group: '响度与真峰值',
          title: '整体响度与真峰值（参考文件测量失败）',
          status: 'warn',
          detail: `找到参考文件 ${externalRef}，但 ffmpeg 测量失败：${measured.reason || '未知错误'}。请在 Renderer 内置 5.1 Loudness 表或分发平台 QC 确认：整体响度 ≤ -18 LKFS，真峰值 ≤ -1 dBTP。`,
        })
        handled = true
      } else {
        // Non-Object ADM: if the rendered reference failed, fall back to measuring the ADM layout directly.
        externalRef = null
        externalKind = null
      }
    }
    if (!handled) {
      if (admInfo && admInfo.hasObjects) {
        loudness.note = 'ADM 含对象，且未找到同目录同名渲染参考文件（MP4/MOV/M4A），跳过原始轨道自动测量'
        addCheck({
          id: 'loudness.manual',
          group: '响度与真峰值',
          title: '整体响度与真峰值（含对象，需人工确认）',
          status: 'manual',
          detail: 'ADM 含 Objects，原始 WAV 轨道不能直接代表渲染后的整体响度，因此不能对原始轨道求和测量。Dolby 推荐使用 Renderer 的 5.1 loudness re-render 测量：整体响度 ≤ -18 LKFS（ITU-R BS.1770-4），真峰值 ≤ -1 dBTP。未在同目录找到关键词匹配的渲染成品（MP4/MOV/M4A；排除 binaural/stereo/2CH）；可将渲染成品放在同目录（文件名关键词与 ADM 匹配即可），或在界面「4. 响度参考文件（可选）」中选择，或使用 loudness_ref 参数指定。',
        })
      } else if (!layout) {
        loudness.note = `不支持自动测量的声道数：${channelCount}`
        addCheck({
          id: 'loudness.auto',
          group: '响度与真峰值',
          title: '整体响度与真峰值（未检查）',
          status: 'warn',
          detail: `当前 ${channelCount} 声道不在自动测量布局范围内（支持 2 / 6 / 8 / 10 / 12 声道）；请在 Renderer 或分发平台确认整体响度 ≤ -18 LKFS、真峰值 ≤ -1 dBTP。`,
        })
      } else if (!layoutMatchesLfe) {
        loudness.note = 'LFE 声道位置与标准布局不一致，未自动测量'
        addCheck({
          id: 'loudness.auto',
          group: '响度与真峰值',
          title: '整体响度与真峰值（未自动检查）',
          status: 'warn',
          detail: `检测到的 LFE 位于 WAV 第 ${channelMap.lfeChannelIndices.map(i => i + 1).join('、') || '?'} 声道，与标准 ${layout} 布局的第 4 声道不一致；ffmpeg 自动布局会错误排除 LFE，因此未自动判定响度/真峰值。请在 Renderer 或分发平台确认整体响度 ≤ -18 LKFS、真峰值 ≤ -1 dBTP。`,
        })
      } else {
        const measured = await measureLoudness(ffmpeg, admPath, layout)
        if (measured.available) {
          addMeasuredLoudness(
            measured,
            admPath,
            'adm-direct',
            'Dolby 推荐使用 Renderer 的 5.1 loudness re-render 复核；此值为 ADM 固定声道布局的直接测量参考。',
          )
        } else {
          loudness.note = measured.reason || 'ffmpeg 测量失败'
          addCheck({
            id: 'loudness.auto',
            group: '响度与真峰值',
            title: '整体响度与真峰值（未完成）',
            status: 'warn',
            detail: `ffmpeg 响度测量失败：${loudness.note}。请在 DAW 或分发平台确认整体响度 ≤ -18 LKFS、真峰值 ≤ -1 dBTP。`,
          })
        }
      }
    }
  }

  // ---- Stereo reference sync ----------------------------------------------
  const stereoResult = {
    provided: Boolean(stereoPath),
    path: stereoPath,
    channels: null,
    sampleRate: null,
    bitsPerSample: null,
    duration: null,
    durationDiffMs: null,
    status: null,
  }
  if (stereoPath) {
    try {
      const ref = await parseWav(stereoPath)
      stereoResult.channels = ref.fmt.channels
      stereoResult.sampleRate = ref.fmt.sampleRate
      stereoResult.bitsPerSample = ref.fmt.bitsPerSample
      stereoResult.duration = round(ref.duration, 6)
      stereoResult.frames = ref.frames
      const channelOk = ref.fmt.channels === 2
      addCheck({
        id: 'stereo.channels',
        group: '与立体声参考同步',
        title: '立体声参考为 2.0（2 声道）',
        status: channelOk ? 'pass' : 'fail',
        detail: `参考文件 ${ref.fmt.channels} 声道，${ref.fmt.sampleRate} Hz，${ref.fmt.bitsPerSample}-bit，时长 ${formatTime(ref.duration)}。`,
      })
      const diffMs = (header.duration - ref.duration) * 1000
      stereoResult.durationDiffMs = round(diffMs, 1)
      const syncOk = Math.abs(diffMs) <= 50
      addCheck({
        id: 'stereo.duration',
        group: '与立体声参考同步',
        title: '与立体声参考时长差 ≤ 50 ms',
        status: syncOk ? 'pass' : 'fail',
        detail: `ADM 时长 ${header.duration.toFixed(3)} s，立体声参考 ${ref.duration.toFixed(3)} s，差值 ${diffMs >= 0 ? '+' : ''}${diffMs.toFixed(1)} ms。${
          syncOk ? '在 50 ms 容差内。' : '超过 50 ms 容差，请检查起始静音/尾部长度/剪辑边界。'
        }`,
      })
      stereoResult.status = syncOk && channelOk ? 'pass' : 'fail'
      addCheck({
        id: 'stereo.gapless',
        group: '与立体声参考同步',
        title: '无缝衔接与尾部静音（需人工确认）',
        status: 'manual',
        detail: '若专辑需要无缝衔接：每首曲目边界与立体声版本差应 ≤ 0.5 秒（48 kHz 下 24,000 samples），且尾部不得比立体声版本多出额外静音。此项需按曲目人工或逐曲确认。',
      })
    } catch (error) {
      stereoResult.status = 'fail'
      addCheck({
        id: 'stereo.parse',
        group: '与立体声参考同步',
        title: '立体声参考 WAV 解析',
        status: 'fail',
        detail: `无法读取立体声参考：${error instanceof Error ? error.message : String(error)}`,
      })
    }
  } else {
    addCheck({
      id: 'stereo.missing',
      group: '与立体声参考同步',
      title: '未提供立体声参考 WAV',
      status: 'manual',
      detail: '请人工确认：与立体声参考时长差 ≤ 50 ms；若为无缝衔接专辑，曲目边界差 ≤ 0.5 秒且尾部无额外静音；初始交付包含 audio.2_0 立体声源。',
    })
  }

  // ---- Manual Apple requirements ------------------------------------------
  addCheck({
    id: 'manual.origin',
    group: '人工确认项',
    title: '非上混 / 非立体声重录',
    status: 'manual',
    detail: '必须由多轨或分轨制作；不得由单声道、立体声算法上混，不得把立体声放进声场加混响/环境，也不得从立体声分离音轨后重录。',
  })
  addCheck({
    id: 'manual.content',
    group: '人工确认项',
    title: '内容完整且与立体声版本一致',
    status: 'manual',
    detail: '人声、乐器完整；explicit / clean 版本与对应立体声版本一致；无缺失或多余内容。Apple 10.11–10.14 中部分问题需要人工/平台审核判断。',
  })
  addCheck({
    id: 'manual.fps',
    group: '人工确认项',
    title: '同项目所有曲目帧率一致',
    status: 'manual',
    detail: 'Apple 要求同一项目所有曲目使用相同帧率；Dolby 的 Atmos Music 交付资料建议使用 24 fps 时间码。BWF 文件本身不记录项目帧率，请人工确认。',
  })
  addCheck({
    id: 'manual.stereoSource',
    group: '人工确认项',
    title: '初始交付包含 audio.2_0 立体声源',
    status: 'manual',
    detail: '首次交付需同时提供 2.0 立体声源（role: audio.2_0），并与沉浸声版本对齐；除 2.0 与沉浸声外不得重复交付同一音源。',
  })
  addCheck({
    id: 'manual.officialQc',
    group: '人工确认项',
    title: '最终以 Apple 官方 QC / 分发平台检测为准',
    status: 'manual',
    detail: '本预检只覆盖可自动化的部分检查，不能替代 Apple 的完整审核；提交前请再核对分发平台返回的最终 QC 报告。',
  })

  const summary = { pass: 0, warn: 0, fail: 0, info: 0, manual: 0, overall: 'pass' }
  for (const check of checks) {
    if (check.status === 'pass') summary.pass += 1
    else if (check.status === 'warn' || check.status === 'unknown') summary.warn += 1
    else if (check.status === 'fail') summary.fail += 1
    else if (check.status === 'manual') summary.manual += 1
    else summary.info += 1
  }
  summary.overall = summary.fail > 0 ? 'fail' : summary.warn > 0 ? 'warn' : 'pass'

  const result = {
    ok: true,
    generatedAt,
    tool: {
      name: 'dsh-dolby-demux-mux',
      version,
      ffmpeg,
      ffmpegVersion,
    },
    file: {
      path: admPath,
      name: header.name,
      size: header.size,
      container: header.container,
      formatName: header.fmt.formatName,
      formatCode: header.fmt.formatCode,
      bitsPerSample: header.fmt.bitsPerSample,
      sampleRate: header.fmt.sampleRate,
      channels: header.fmt.channels,
      blockAlign: header.fmt.blockAlign,
      frames: header.frames,
      duration: round(header.duration, 6),
      isRf64: header.isRf64,
      hasAxml: header.hasAxml,
      hasChna: header.hasChna,
      bext: header.bext ? { originator: header.bext.originator || '', timeReference: header.bext.timeReference ?? null } : null,
    },
    adm: {
      valid: Boolean(admInfo),
      error: admError,
      counts: admInfo?.counts ?? null,
      hasObjects: Boolean(admInfo?.hasObjects),
    },
    channelMap: {
      method: channelMap.method,
      confidence: channelMap.confidence,
      lfeChannelIndices: channelMap.lfeChannelIndices,
      lfeTracks: channelMap.lfeTracks.map(track => ({
        trackIndex: track.trackIndex,
        channelIndex: track.channelIndex,
        uid: track.uid,
        trackRef: track.trackRef,
        channelName: track.channelName,
        source: track.source,
      })),
    },
    lfe: {
      cutoffHz: cutoff,
      thresholds: LFE_THRESHOLDS,
      status: lfeOverall,
      channelIndices: channelMap.lfeChannelIndices,
      channels: lfeChannels.map(item => ({
        channelIndex: item.channelIndex,
        trackIndex: item.trackIndex,
        uid: item.uid,
        channelName: item.channelName,
        analysis: item.analysis,
      })),
    },
    loudness,
    stereo: stereoResult,
    checks,
    summary,
  }
  result.report = buildReport(result)
  return result
}

/** Extract and play a short LFE snippet with macOS afplay. */
export async function auditionLfeSnippet({ path: target, channelIndex, startSec, endSec } = {}) {
  const filePath = requireAbsolute(target, 'ADM BWF 文件')
  await requireFile(filePath, 'ADM BWF 文件')
  const header = await parseWav(filePath)
  const ch = Number(channelIndex)
  if (!Number.isInteger(ch) || ch < 0 || ch >= header.fmt.channels) throw new Error('声道索引超出范围')
  const start = Number(startSec)
  const end = Number(endSec)
  if (!Number.isFinite(start) || !Number.isFinite(end) || start < 0 || end <= start) throw new Error('试听片段时间范围无效')
  const duration = Math.min(end - start, 10)
  const tempPath = path.join(os.tmpdir(), `dsh-dolby-lfe-${Date.now()}-${Math.random().toString(36).slice(2, 8)}.wav`)
  const extracted = await extractChannelSnippet({
    filePath,
    header,
    channelIndex: ch,
    startSec: start,
    endSec: start + duration,
    outputPath: tempPath,
  })
  let playing = false
  const afplay = await findExecutable('afplay', ['/usr/bin'])
  if (afplay) {
    try {
      const child = spawn(afplay, [tempPath], { detached: true, stdio: 'ignore', shell: false })
      child.on('error', () => {})
      child.unref()
      playing = true
    } catch {
      playing = false
    }
  }
  return {
    ok: true,
    tempPath,
    playing,
    channelIndex: ch,
    startSec: start,
    endSec: start + extracted.durationSec,
    durationSec: round(extracted.durationSec, 3),
    sampleRate: extracted.sampleRate,
    bitsPerSample: extracted.bitsPerSample,
    note: playing ? '已用 macOS afplay 播放提取出的 LFE 片段' : '未找到 afplay，已生成试听片段文件',
  }
}

/** Save the report text next to the ADM BWF file. */
export async function savePreflightReport({ adm, report } = {}) {
  const admPath = requireAbsolute(adm, 'ADM BWF 文件')
  await requireFile(admPath, 'ADM BWF 文件')
  if (typeof report !== 'string' || report.trim() === '') throw new Error('报告内容为空')
  if (report.length > 512 * 1024) throw new Error('报告内容过大')
  const dir = path.dirname(admPath)
  const stem = path.basename(admPath, path.extname(admPath))
  const reportPath = path.join(dir, `${stem}_AppleMusic_QC.txt`)
  await fs.writeFile(reportPath, report, 'utf8')
  return { ok: true, path: reportPath }
}
