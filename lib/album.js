import fs from 'node:fs/promises'
import path from 'node:path'
import { parseWav } from './wav.js'
import { runPreflight } from './preflight.js'
import { stemKey, isBinauralName } from './names.js'

const MAX_DEPTH = 4
const MAX_WAVS = 300
const MAX_TRACKS = 100
const DEFAULT_CUTOFF_HZ = 300

function requireAbsolute(value, label) {
  if (typeof value !== 'string' || value.trim() === '') throw new Error(`${label}不能为空`)
  if (value.includes('\0')) throw new Error(`${label}包含非法字符`)
  if (!path.isAbsolute(value)) throw new Error(`${label}必须是绝对路径`)
  return path.normalize(value)
}

function naturalCompare(a, b) {
  const re = /(\d+)|(\D+)/g
  const aa = String(a).match(re) || []
  const bb = String(b).match(re) || []
  const len = Math.max(aa.length, bb.length)
  for (let i = 0; i < len; i += 1) {
    if (aa[i] === undefined) return -1
    if (bb[i] === undefined) return 1
    const na = Number(aa[i])
    const nb = Number(bb[i])
    if (!Number.isNaN(na) && !Number.isNaN(nb)) {
      if (na !== nb) return na - nb
    } else if (aa[i] !== bb[i]) {
      return aa[i] < bb[i] ? -1 : 1
    }
  }
  return 0
}

async function scanWavs(root) {
  const wavs = []
  let visitedFiles = 0
  let truncated = false
  const walk = async (dir, depth) => {
    let entries
    try {
      entries = await fs.readdir(dir, { withFileTypes: true })
    } catch {
      return
    }
    entries.sort((a, b) => naturalCompare(a.name, b.name))
    for (const entry of entries) {
      if (entry.name.startsWith('.')) continue
      const full = path.join(dir, entry.name)
      if (entry.isDirectory()) {
        if (depth < MAX_DEPTH) await walk(full, depth + 1)
        continue
      }
      if (!entry.isFile()) continue
      if (!/\.wav$/i.test(entry.name)) continue
      if (visitedFiles >= MAX_WAVS) {
        truncated = true
        return
      }
      visitedFiles += 1
      wavs.push(full)
    }
  }
  await walk(root, 0)
  return { wavs, truncated }
}

function buildAlbumReport(result) {
  const lines = []
  const summary = result.summary
  lines.push('苹果音乐专辑交付预检报告（预检工具，不是 Apple 官方 QC）')
  lines.push(`生成时间：${result.generatedAt}`)
  lines.push(`工具：dsh-dolby-demux-mux v${result.tool.version}`)
  lines.push(`专辑目录：${result.folder}`)
  lines.push(`曲目数（ADM BWF）：${result.tracks.length}；扫描 WAV：${result.scannedWavs}${result.scanTruncated ? '（已达扫描上限）' : ''}`)
  lines.push('')
  lines.push(`总结：${summary.overall.toUpperCase()} — PASS ${summary.pass}，WARN ${summary.warn}，FAIL ${summary.fail} 首曲目；单项 FAIL ${summary.checkFail}，WARN ${summary.checkWarn}`)
  lines.push('说明：本报告为交付前预检，不等同于 Apple 官方 QC；LFE 截止频率与各曲目自动检查结果见下。')
  lines.push('')
  lines.push('【专辑级检查】')
  for (const check of result.albumChecks) {
    lines.push(`[${String(check.status).toUpperCase()}] ${check.title}`)
    if (check.detail) for (const part of String(check.detail).split('\n')) lines.push(`    ${part}`)
  }
  lines.push('')
  lines.push('【曲目汇总】')
  for (const track of result.tracks) {
    const lfeText = track.lfeStatus ? String(track.lfeStatus).toUpperCase() : 'N/A'
    const stereoText = track.stereoMatched ? '已配对' : '未配对'
    const loud = track.loudness && track.loudness.available
      ? `${track.loudness.integratedLufs === null ? 'N/A' : track.loudness.integratedLufs} LUFS / ${track.loudness.truePeakDbfs === null ? 'N/A' : track.loudness.truePeakDbfs} dBTP${track.loudness.sourcePath ? `（来源：${path.basename(track.loudness.sourcePath)}）` : ''}`
      : `未自动测量${track.loudness && track.loudness.note ? `（${track.loudness.note}）` : ''}`
    lines.push(`${String(track.index + 1).padStart(2, '0')}. [${track.overall.toUpperCase()}] ${track.relativePath}`)
    lines.push(`    格式：${track.bitsPerSample}-bit / ${track.sampleRate} Hz / ${track.channels} 声道 / ${Number(track.duration).toFixed(3)} s；LFE：${lfeText}；响度：${loud}；立体声参考：${stereoText}`)
    if (track.stereoPath) lines.push(`    立体声参考：${track.stereoPath}`)
    if (track.issues.length === 0) {
      lines.push('    无 FAIL/WARN 自动检查项。')
    } else {
      for (const issue of track.issues) {
        lines.push(`    [${String(issue.status).toUpperCase()}] ${issue.title}`)
        if (issue.detail) lines.push(`        ${issue.detail}`)
      }
    }
  }
  if (result.albumChecks.some(check => check.status === 'warn' || check.status === 'fail')) {
    lines.push('')
  }
  lines.push('【人工确认项（Apple 规范中无法自动判定的部分）】')
  lines.push('- 非上混 / 非立体声重录；人声、乐器完整；explicit / clean 与对应版本一致')
  lines.push('- 同项目所有曲目帧率一致（Dolby 建议 24 fps 时间码）')
  lines.push('- 如需无缝衔接：曲目边界与立体声版本差 ≤ 0.5 秒且尾部无额外静音；初始交付包含 audio.2_0 立体声源')
  lines.push('- 最终以 Apple 官方 QC / 分发平台结果为准')
  lines.push('')
  lines.push('规范依据：')
  lines.push('- https://help.apple.com/itc/videoaudioassetguide/en.lproj/itcf946aaace.html')
  lines.push('- https://help.apple.com/itc/musicstyleguide/en.lproj/itc8fb0fdaf2.html')
  lines.push('- https://professionalsupport.dolby.com/s/article/How-Should-I-Route-LFE-in-a-Dolby-Atmos-Music-Mix')
  return lines.join('\n')
}

/**
 * Scan an album folder, pair ADM BWF files with stereo reference WAVs, and run
 * the Apple Music preflight for every track.
 */
export async function runAlbumPreflight({ folder, cutoffHz } = {}) {
  const root = requireAbsolute(folder, '专辑文件夹')
  const st = await fs.stat(root).catch(() => null)
  if (!st) throw new Error(`专辑文件夹不存在：${root}`)
  if (!st.isDirectory()) throw new Error(`不是文件夹：${root}`)
  let cutoff = DEFAULT_CUTOFF_HZ
  if (cutoffHz !== undefined && cutoffHz !== null && cutoffHz !== '') {
    cutoff = Number(cutoffHz)
    if (!Number.isFinite(cutoff) || cutoff < 40 || cutoff > 1000) {
      throw new Error('LFE 检测截止频率需在 40–1000 Hz 之间')
    }
  }
  const generatedAt = new Date().toLocaleString('zh-CN', { hour12: false })
  const { wavs, truncated } = await scanWavs(root)
  if (wavs.length === 0) throw new Error('文件夹中没有找到 WAV 文件')
  if (truncated) {
    // The scan cap is a safety limit; keep working with what was found.
  }

  const admFiles = []
  const stereoFiles = []
  const unreadable = []
  const otherWavs = []
  for (const file of wavs) {
    if (/_LFE_FIXED\.wav$/i.test(file)) continue
    let header
    try {
      header = await parseWav(file)
    } catch (error) {
      unreadable.push({ path: file, error: error instanceof Error ? error.message : String(error) })
      continue
    }
    if (header.hasAxml) admFiles.push({ path: file, header })
    else if (header.fmt.channels === 2 && !isBinauralName(file)) stereoFiles.push({ path: file, header })
    else otherWavs.push({ path: file })
  }
  if (admFiles.length === 0) {
    throw new Error('文件夹中没有找到 ADM BWF（含 axml 的 WAV）；普通多声道 WAV 不会被当作 ADM BWF 预检')
  }
  if (admFiles.length > MAX_TRACKS) {
    throw new Error(`ADM BWF 曲目过多（${admFiles.length} 首），一次最多处理 ${MAX_TRACKS} 首`)
  }

  const stereoByDir = new Map()
  for (const ref of stereoFiles) {
    const dir = path.dirname(ref.path)
    if (!stereoByDir.has(dir)) stereoByDir.set(dir, [])
    stereoByDir.get(dir).push(ref)
  }

  const usedStereo = new Set()
  const tracks = []
  admFiles.sort((a, b) => naturalCompare(path.relative(root, a.path), path.relative(root, b.path)))

  for (let i = 0; i < admFiles.length; i += 1) {
    const adm = admFiles[i]
    const dir = path.dirname(adm.path)
    const admStem = path.basename(adm.path, path.extname(adm.path))
    const refs = stereoByDir.get(dir) || []
    const admKey = stemKey(admStem)
    let candidates = refs.filter(ref => {
      const refStem = path.basename(ref.path, path.extname(ref.path))
      return stemKey(refStem) === admKey
    })
    if (candidates.length > 1) {
      const explicit = candidates.filter(ref => /2ch|stereo|reference|ref|立体声|参考/i.test(path.basename(ref.path)))
      if (explicit.length === 1) candidates = explicit
    }
    let stereoPath = null
    let pairingNote = ''
    if (candidates.length === 1) {
      stereoPath = candidates[0].path
      usedStereo.add(stereoPath)
    } else if (candidates.length > 1) {
      pairingNote = `同目录有 ${candidates.length} 个立体声参考候选，无法唯一配对，未自动检查同步`
    } else {
      pairingNote = '同一目录未找到按文件名可配对的 2 声道立体声参考'
    }

    let preflight
    try {
      preflight = await runPreflight({ adm: adm.path, stereo: stereoPath || undefined, cutoffHz: cutoff })
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error)
      const issues = [{ status: 'fail', id: 'track.error', title: '预检执行失败', detail: message }]
      tracks.push({
        index: i,
        name: path.basename(adm.path),
        relativePath: path.relative(root, adm.path),
        path: adm.path,
        directory: dir,
        stereoPath: null,
        stereoMatched: false,
        pairingNote,
        summary: { pass: 0, warn: 0, fail: 1, info: 0, manual: 0, overall: 'fail' },
        overall: 'fail',
        lfeStatus: null,
        lfeChannelIndices: [],
        lfeSegmentCount: 0,
        duration: adm.header.duration,
        sampleRate: adm.header.fmt.sampleRate,
        bitsPerSample: adm.header.fmt.bitsPerSample,
        channels: adm.header.fmt.channels,
        loudness: { available: false, judged: false, integratedLufs: null, truePeakDbfs: null },
        issues,
        error: message,
      })
      continue
    }

    const issues = preflight.checks
      .filter(check => ['fail', 'warn', 'unknown'].includes(check.status))
      .map(check => ({ status: check.status, id: check.id, title: check.title, detail: check.detail }))
    const lfeChecks = preflight.checks.filter(check => String(check.id).startsWith('lfe.channel.'))
    const lfeSegmentCount = lfeChecks.reduce((sum, check) => sum + (Array.isArray(check.segments) ? check.segments.length : 0), 0)
    const track = {
      index: i,
      name: path.basename(adm.path),
      relativePath: path.relative(root, adm.path),
      path: adm.path,
      directory: dir,
      stereoPath: preflight.stereo?.path || null,
      stereoMatched: Boolean(preflight.stereo?.path),
      pairingNote,
      summary: preflight.summary,
      overall: preflight.summary.overall,
      lfeStatus: preflight.lfe.status,
      lfeChannelIndices: preflight.lfe.channelIndices,
      lfeSegmentCount,
      duration: preflight.file.duration,
      sampleRate: preflight.file.sampleRate,
      bitsPerSample: preflight.file.bitsPerSample,
      channels: preflight.file.channels,
      loudness: {
        available: preflight.loudness.available,
        judged: preflight.loudness.judged,
        integratedLufs: preflight.loudness.integratedLufs,
        truePeakDbfs: preflight.loudness.truePeakDbfs,
        sourcePath: preflight.loudness.sourcePath,
        sourceKind: preflight.loudness.sourceKind,
        note: preflight.loudness.note,
      },
      issues,
    }
    tracks.push(track)
  }

  const albumChecks = []
  const rates = [...new Set(tracks.map(track => track.sampleRate).filter(Boolean))]
  const bits = [...new Set(tracks.map(track => track.bitsPerSample).filter(Boolean))]
  albumChecks.push({
    id: 'album.formatConsistency',
    status: rates.length <= 1 && bits.length <= 1 ? 'pass' : 'warn',
    title: '专辑内 ADM 文件采样率/位深一致',
    detail: rates.length <= 1 && bits.length <= 1
      ? `所有 ADM 曲目均为 ${bits[0] ?? '?'}-bit / ${rates[0] ?? '?'} Hz。`
      : `采样率：${rates.join(' / ')} Hz；位深：${bits.join(' / ')} bit。存在不一致，请确认专辑交付规格。`,
  })
  const missingStereo = tracks.filter(track => !track.stereoMatched && !/_LFE_FIXED\.wav$/i.test(track.name))
  albumChecks.push({
    id: 'album.stereoPairing',
    status: missingStereo.length === 0 ? 'pass' : 'warn',
    title: '每首曲目均配对到 2.0 立体声参考',
    detail: missingStereo.length === 0
      ? `已为全部 ${tracks.length} 首 ADM 曲目找到立体声参考（按同目录文件名配对）。`
      : `${missingStereo.length} 首未配对立体声参考：${missingStereo.map(track => track.relativePath).join('；')}。未配对曲目不会自动检查时长同步。`,
  })
  const noLoudness = tracks.filter(track =>
    !track.loudness || !track.loudness.available ||
    track.loudness.integratedLufs === null || track.loudness.truePeakDbfs === null)
  albumChecks.push({
    id: 'album.loudnessCoverage',
    status: noLoudness.length === 0 ? 'pass' : 'warn',
    title: '整体响度/真峰值自动测量覆盖',
    detail: noLoudness.length === 0
      ? `全部 ${tracks.length} 首曲目均已获得响度/真峰值参考测量（来自同目录渲染成品或 ADM 固定布局直接测量）。`
      : `${noLoudness.length} 首未能自动测量响度/真峰值：${noLoudness.map(track => track.relativePath).join('；')}。请为这些曲目提供同目录渲染参考文件，或在 Renderer 的 5.1 Loudness 表/分发平台确认。`,
  })
  const unusedStereo = stereoFiles.filter(ref => !usedStereo.has(ref.path))
  if (unusedStereo.length > 0) {
    albumChecks.push({
      id: 'album.unusedStereo',
      status: 'info',
      title: '未配对的 2 声道 WAV',
      detail: `${unusedStereo.length} 个 2 声道 WAV 未配对到 ADM 曲目：${unusedStereo.map(ref => path.relative(root, ref.path)).join('；')}`,
    })
  }
  if (unreadable.length > 0) {
    albumChecks.push({
      id: 'album.unreadable',
      status: 'warn',
      title: '有 WAV 文件无法解析',
      detail: unreadable.map(item => `${path.relative(root, item.path)}：${item.error}`).join('\n'),
    })
  }
  if (otherWavs.length > 0) {
    albumChecks.push({
      id: 'album.otherWavs',
      status: 'info',
      title: '其他未参与预检的 WAV',
      detail: `${otherWavs.length} 个非 ADM、非 2 声道的 WAV 未参与本次预检：${otherWavs.map(item => path.relative(root, item.path)).join('；')}`,
    })
  }

  const summary = {
    overall: 'pass',
    tracks: tracks.length,
    pass: 0,
    warn: 0,
    fail: 0,
    checkFail: 0,
    checkWarn: 0,
  }
  for (const track of tracks) {
    if (track.overall === 'fail') summary.fail += 1
    else if (track.overall === 'warn') summary.warn += 1
    else summary.pass += 1
    for (const issue of track.issues) {
      if (issue.status === 'fail') summary.checkFail += 1
      else if (issue.status === 'warn' || issue.status === 'unknown') summary.checkWarn += 1
    }
  }
  if (albumChecks.some(check => check.status === 'fail')) summary.overall = 'fail'
  else if (summary.fail > 0) summary.overall = 'fail'
  else if (summary.warn > 0 || albumChecks.some(check => check.status === 'warn')) summary.overall = 'warn'

  const result = {
    ok: true,
    generatedAt,
    folder: root,
    tool: { name: 'dsh-dolby-demux-mux', version: await pluginVersion() },
    cutoffHz: cutoff,
    scannedWavs: wavs.length,
    scanTruncated: truncated,
    tracks,
    albumChecks,
    unreadable,
    summary,
  }
  result.report = buildAlbumReport(result)
  return result
}

async function pluginVersion() {
  try {
    const pkg = JSON.parse(await fs.readFile(new URL('../package.json', import.meta.url), 'utf8'))
    return pkg.version || 'unknown'
  } catch {
    return 'unknown'
  }
}

export async function saveAlbumReport({ folder, report } = {}) {
  const root = requireAbsolute(folder, '专辑文件夹')
  const st = await fs.stat(root).catch(() => null)
  if (!st || !st.isDirectory()) throw new Error(`专辑文件夹不存在：${root}`)
  if (typeof report !== 'string' || report.trim() === '') throw new Error('报告内容为空')
  if (report.length > 512 * 1024) throw new Error('报告内容过大')
  const reportPath = path.join(root, 'AppleMusic_Album_QC.txt')
  await fs.writeFile(reportPath, report, 'utf8')
  return { ok: true, path: reportPath }
}
