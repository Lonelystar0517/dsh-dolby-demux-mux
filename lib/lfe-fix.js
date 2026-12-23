import fs from 'node:fs/promises'
import path from 'node:path'
import { analyzeAdmXml, analyzeLfeChannel, parseWav, resolveChannelMap } from './wav.js'

const DEFAULT_LOWPASS_HZ = 120
const DEFAULT_HIGHPASS_HZ = 20
const DEFAULT_CHECK_CUTOFF_HZ = 300

function round(value, digits = 2) {
  if (!Number.isFinite(value)) return null
  const factor = 10 ** digits
  const result = Math.round(value * factor) / factor
  return Object.is(result, -0) ? 0 : result
}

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

function makeLowpass(fs, cutoffHz, q) {
  const w0 = 2 * Math.PI * cutoffHz / fs
  const cos = Math.cos(w0)
  const sin = Math.sin(w0)
  const alpha = sin / (2 * q)
  const a0 = 1 + alpha
  return {
    b0: ((1 - cos) / 2) / a0,
    b1: (1 - cos) / a0,
    b2: ((1 - cos) / 2) / a0,
    a1: (-2 * cos) / a0,
    a2: (1 - alpha) / a0,
  }
}

function makeHighpass(fs, cutoffHz, q) {
  const w0 = 2 * Math.PI * cutoffHz / fs
  const cos = Math.cos(w0)
  const sin = Math.sin(w0)
  const alpha = sin / (2 * q)
  const a0 = 1 + alpha
  return {
    b0: ((1 + cos) / 2) / a0,
    b1: (-(1 + cos)) / a0,
    b2: ((1 + cos) / 2) / a0,
    a1: (-2 * cos) / a0,
    a2: (1 - alpha) / a0,
  }
}

function applyStageZeroPhase(samples, coeff) {
  const n = samples.length
  if (n === 0) return
  let z1 = 0
  let z2 = 0
  for (let i = 0; i < n; i += 1) {
    const x = samples[i]
    const y = coeff.b0 * x + z1
    z1 = coeff.b1 * x - coeff.a1 * y + z2
    z2 = coeff.b2 * x - coeff.a2 * y
    samples[i] = y
  }
  z1 = 0
  z2 = 0
  for (let i = n - 1; i >= 0; i -= 1) {
    const x = samples[i]
    const y = coeff.b0 * x + z1
    z1 = coeff.b1 * x - coeff.a1 * y + z2
    z2 = coeff.b2 * x - coeff.a2 * y
    samples[i] = y
  }
}

/**
 * Zero-phase low-pass + high-pass using forward/backward biquad passes with
 * reflected edge padding. 4th-order Butterworth low-pass (two biquads) run
 * forward and backward gives zero phase shift and a steep low-pass skirt.
 */
function filterLfeSamples(input, sampleRate, lowpassHz, highpassHz) {
  const n = input.length
  if (n === 0) return input
  const pad = Math.min(n - 1, sampleRate)
  const padded = new Float32Array(n + pad * 2)
  for (let i = 0; i < pad; i += 1) padded[i] = input[pad - i]
  padded.set(input, pad)
  for (let i = 0; i < pad; i += 1) padded[pad + n + i] = input[n - 2 - i]

  const lp1 = makeLowpass(sampleRate, lowpassHz, 0.5411961001461969)
  const lp2 = makeLowpass(sampleRate, lowpassHz, 1.3065629648763766)
  applyStageZeroPhase(padded, lp1)
  applyStageZeroPhase(padded, lp2)
  if (highpassHz > 0) {
    const hp = makeHighpass(sampleRate, highpassHz, Math.SQRT1_2)
    applyStageZeroPhase(padded, hp)
  }
  return padded.slice(pad, pad + n)
}

function readSample(buf, off, bits) {
  if (bits === 16) return buf.readInt16LE(off) / 32768
  if (bits === 24) {
    const v = buf[off] | (buf[off + 1] << 8) | (buf[off + 2] << 16)
    return (v & 0x800000 ? v - 0x1000000 : v) / 8388608
  }
  if (bits === 32) return buf.readInt32LE(off) / 2147483648
  throw new Error(`不支持的 PCM 位深：${bits}`)
}

function writeSample(buf, off, bits, value) {
  const v = Math.max(-1, Math.min(1, value))
  if (bits === 16) {
    let i = Math.round(v * 32767)
    i = Math.max(-32768, Math.min(32767, i))
    buf.writeInt16LE(i, off)
  } else if (bits === 24) {
    let i = Math.round(v * 8388607)
    i = Math.max(-8388608, Math.min(8388607, i))
    const u = i & 0xFFFFFF
    buf[off] = u & 0xFF
    buf[off + 1] = (u >> 8) & 0xFF
    buf[off + 2] = (u >> 16) & 0xFF
  } else if (bits === 32) {
    let i = Math.round(v * 2147483647)
    i = Math.max(-2147483648, Math.min(2147483647, i))
    buf.writeInt32LE(i, off)
  } else {
    throw new Error(`不支持的 PCM 位深：${bits}`)
  }
}

async function readChannelSamples(filePath, header, channelIndex) {
  const { sampleRate, blockAlign, bitsPerSample, formatCode } = header.fmt
  if (formatCode !== 1 || ![16, 24, 32].includes(bitsPerSample)) {
    throw new Error(`仅支持 16/24/32-bit PCM WAV（当前 ${header.fmt.formatName} / ${bitsPerSample}-bit）`)
  }
  const bytesPerSample = bitsPerSample / 8
  const frames = Math.min(header.frames, Math.floor(header.dataSize / blockAlign))
  const out = new Float32Array(frames)
  const handle = await fs.open(filePath, 'r')
  try {
    const framesPerBlock = Math.max(1, Math.min(sampleRate * 4, Math.floor((4 * 1024 * 1024) / Math.max(1, blockAlign))))
    const buffer = Buffer.allocUnsafe(framesPerBlock * blockAlign)
    let pos = 0
    while (pos < frames) {
      const wantFrames = Math.min(framesPerBlock, frames - pos)
      const { bytesRead } = await handle.read(buffer, 0, wantFrames * blockAlign, header.dataOffset + pos * blockAlign)
      const got = Math.floor(bytesRead / blockAlign)
      if (got === 0) break
      for (let f = 0; f < got; f += 1) {
        out[pos + f] = readSample(buffer, f * blockAlign + channelIndex * bytesPerSample, bitsPerSample)
      }
      pos += got
    }
    return out
  } finally {
    await handle.close()
  }
}

async function writeChannelSamples(filePath, header, channelSamples) {
  const { blockAlign, bitsPerSample } = header.fmt
  const bytesPerSample = bitsPerSample / 8
  const frames = Math.min(header.frames, Math.floor(header.dataSize / blockAlign))
  const handle = await fs.open(filePath, 'r+')
  try {
    const framesPerBlock = Math.max(1, Math.min(header.fmt.sampleRate * 4, Math.floor((4 * 1024 * 1024) / Math.max(1, blockAlign))))
    const buffer = Buffer.allocUnsafe(framesPerBlock * blockAlign)
    let pos = 0
    while (pos < frames) {
      const wantFrames = Math.min(framesPerBlock, frames - pos)
      const { bytesRead } = await handle.read(buffer, 0, wantFrames * blockAlign, header.dataOffset + pos * blockAlign)
      const got = Math.floor(bytesRead / blockAlign)
      if (got === 0) break
      for (const [channelIndex, samples] of channelSamples) {
        for (let f = 0; f < got; f += 1) {
          const frame = pos + f
          if (frame >= samples.length) break
          writeSample(buffer, f * blockAlign + channelIndex * bytesPerSample, bitsPerSample, samples[frame])
        }
      }
      await handle.write(buffer, 0, got * blockAlign, header.dataOffset + pos * blockAlign)
      pos += got
    }
  } finally {
    await handle.close()
  }
}

function summarizeBeforeAfter(analysis) {
  if (!analysis) return null
  const totalRiskSec = round((analysis.segments || []).reduce((sum, seg) => sum + (seg.durationSec || 0), 0), 3)
  return {
    status: analysis.status,
    cutoffHz: analysis.cutoffHz,
    segmentCount: analysis.segmentCount,
    totalRiskSec,
    warmupSec: analysis.warmupSec ?? null,
    segments: analysis.segments,
    metrics: analysis.metrics,
  }
}

/**
 * Create a non-destructive LFE low-pass preview copy of an ADM BWF file.
 * The source file is never modified; all non-LFE channels and all metadata chunks
 * (bext/axml/chna/fmt/data layout) are preserved by copying the original first.
 */
export async function createLfeFixPreview({
  adm,
  output,
  lowpassHz = DEFAULT_LOWPASS_HZ,
  highpassHz = DEFAULT_HIGHPASS_HZ,
  checkCutoffHz = DEFAULT_CHECK_CUTOFF_HZ,
} = {}) {
  const admPath = requireAbsolute(adm, 'ADM BWF 文件')
  await requireFile(admPath, 'ADM BWF 文件')
  const lowpass = Number(lowpassHz)
  const highpass = Number(highpassHz)
  if (!Number.isFinite(lowpass) || lowpass < 60 || lowpass > 300) {
    throw new Error('LFE 低通截止频率需在 60–300 Hz 之间（推荐 120 Hz）')
  }
  if (!Number.isFinite(highpass) || highpass < 0 || highpass > 80) {
    throw new Error('LFE 高通截止频率需在 0–80 Hz 之间（推荐 20 Hz；0 表示不加重高通）')
  }
  // Validate before copying the source: an invalid check cutoff must not
  // leave an unfiltered copy behind under the _LFE_FIXED name.
  const checkCutoff = Number(checkCutoffHz)
  if (!Number.isFinite(checkCutoff) || checkCutoff < 40 || checkCutoff > 1000) {
    throw new Error('LFE 检测截止频率需在 40–1000 Hz 之间')
  }
  const header = await parseWav(admPath)
  if (header.fmt.formatCode !== 1 || ![16, 24, 32].includes(header.fmt.bitsPerSample)) {
    throw new Error('仅支持 16/24/32-bit PCM WAV 的 LFE 修复预览')
  }
  if (!header.hasAxml) throw new Error('输入文件缺少 axml，不是 ADM BWF，无法确认 LFE 声道')
  let admInfo
  try {
    admInfo = analyzeAdmXml(header.axmlText)
  } catch (error) {
    throw new Error(`ADM axml 解析失败：${error instanceof Error ? error.message : String(error)}`)
  }
  const channelMap = resolveChannelMap(header, admInfo)
  if (channelMap.lfeTracks.length === 0) throw new Error('未能定位 LFE 声道，无法生成 LFE 修复预览')
  if (channelMap.confidence !== 'high') {
    throw new Error('LFE 声道不是通过 chna+ADM 精确定位，置信度不足，已拒绝自动修复；请先确认 ADM 的 chna 轨道映射')
  }
  const lfeChannels = [...new Set(channelMap.lfeChannelIndices)].sort((a, b) => a - b)
  const dir = path.dirname(admPath)
  const stem = path.basename(admPath, path.extname(admPath))
  const outputPath = output
    ? requireAbsolute(output, '修复预览输出路径')
    : path.join(dir, `${stem}_LFE_FIXED.wav`)
  if (outputPath === admPath) throw new Error('修复预览输出不能覆盖原始 ADM BWF 文件')
  await fs.mkdir(path.dirname(outputPath), { recursive: true })
  await fs.copyFile(admPath, outputPath)

  let before = []
  let beforeStatus
  let filteredByChannel = []
  try {
  for (const ch of lfeChannels) {
    const analysis = await analyzeLfeChannel({
      filePath: admPath,
      header,
      channelIndex: ch,
      cutoffHz: checkCutoff,
      excludeChannels: lfeChannels,
    })
    analysis.warmupSec = Math.min(0.5, header.duration / 10)
    analysis.totalRiskSec = round(analysis.segments.reduce((sum, seg) => sum + (seg.durationSec || 0), 0), 3)
    analysis.truncatedNote = analysis.segmentsTruncated ? `风险片段较多，仅返回前 ${analysis.segments.length} 个。` : null
    before.push(analysis)
  }
  beforeStatus = worstStatus(before.map(item => item.status))

  filteredByChannel = []
  for (const ch of lfeChannels) {
    const samples = await readChannelSamples(admPath, header, ch)
    const filtered = filterLfeSamples(samples, header.fmt.sampleRate, lowpass, highpass)
    filteredByChannel.push([ch, filtered])
  }
  await writeChannelSamples(outputPath, header, filteredByChannel)
  } catch (error) {
    await fs.rm(outputPath, { force: true }).catch(() => {})
    throw error
  }

  const outHeader = await parseWav(outputPath)
  const outAdm = outHeader.axmlText ? analyzeAdmXml(outHeader.axmlText) : null
  const outMap = resolveChannelMap(outHeader, outAdm)
  const warnings = []
  const sourceStat = await fs.stat(admPath)
  const outputStat = await fs.stat(outputPath)
  if (sourceStat.size !== outputStat.size) warnings.push('修复预览文件大小与源文件不一致，请检查输出。')
  if (outHeader.axmlText !== header.axmlText) warnings.push('修复预览的 axml 元数据与源文件不一致，请检查输出。')
  if (JSON.stringify(outHeader.chna) !== JSON.stringify(header.chna)) warnings.push('修复预览的 chna 轨道映射与源文件不一致，请检查输出。')
  if (JSON.stringify(outMap.lfeChannelIndices) !== JSON.stringify(channelMap.lfeChannelIndices)) warnings.push('修复预览的 LFE 声道位置与源文件不一致，请检查输出。')

  const after = []
  for (const ch of lfeChannels) {
    const analysis = await analyzeLfeChannel({
      filePath: outputPath,
      header: outHeader,
      channelIndex: ch,
      cutoffHz: checkCutoff,
      excludeChannels: lfeChannels,
    })
    analysis.warmupSec = Math.min(0.5, outHeader.duration / 10)
    analysis.totalRiskSec = round(analysis.segments.reduce((sum, seg) => sum + (seg.durationSec || 0), 0), 3)
    analysis.truncatedNote = analysis.segmentsTruncated ? `风险片段较多，仅返回前 ${analysis.segments.length} 个。` : null
    after.push(analysis)
  }
  const afterStatus = worstStatus(after.map(item => item.status))

  for (const item of before) {
    const corr = item.metrics?.maxCorrelation
    if (corr && Math.abs(corr.r) >= 0.85) {
      warnings.push(`修复前 LFE 与前 120 秒第 ${corr.channelNumber} 个声道高度相关（r=${corr.r}），疑似整轨误路由。低通只能降低高频，请先检查 DAW 路由，不要只依赖修复预览。`)
    }
  }
  if (afterStatus !== 'pass') {
    warnings.push(`修复预览在当前 ${checkCutoffHz} Hz 预检阈值下仍为 ${String(afterStatus).toUpperCase()}，请检查低通设置或原始 LFE 路由。`)
  }

  const worstBefore = before
    .flatMap(analysis => analysis.segments.map(seg => ({ ...seg, channelIndex: seg.channelIndex ?? analysis.channelIndex })))
    .sort((a, b) => {
      if (a.severity !== b.severity) return a.severity === 'fail' ? -1 : 1
      return (b.hpRmsDbfs ?? -999) - (a.hpRmsDbfs ?? -999)
    })[0] || null

  return {
    ok: true,
    source: admPath,
    output: outputPath,
    lowpassHz: lowpass,
    highpassHz: highpass,
    checkCutoffHz: checkCutoff,
    lfeChannels,
    beforeStatus,
    afterStatus,
    before: before.map(summarizeBeforeAfter),
    after: after.map(summarizeBeforeAfter),
    worstSegment: worstBefore,
    warnings,
    method: '零相位 4 阶 Butterworth 低通（正反向各一次，等效 8 阶衰减）+ 零相位 2 阶高通；仅处理 LFE 声道；反射边界填充；仅写入修复预览副本',
  }
}

function worstStatus(statuses) {
  if (statuses.includes('fail')) return 'fail'
  if (statuses.includes('warn')) return 'warn'
  if (statuses.includes('unknown')) return 'unknown'
  return 'pass'
}

export const LFE_FIX_DEFAULTS = {
  lowpassHz: DEFAULT_LOWPASS_HZ,
  highpassHz: DEFAULT_HIGHPASS_HZ,
  checkCutoffHz: DEFAULT_CHECK_CUTOFF_HZ,
}
