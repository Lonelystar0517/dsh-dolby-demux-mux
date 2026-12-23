import { spawn } from 'node:child_process'
import { constants as fsConstants } from 'node:fs'
import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { parseMp4 } from './mp4.js'

const LIB_DIR = path.dirname(fileURLToPath(import.meta.url))
const PKG_ROOT = path.resolve(LIB_DIR, '..')
const BUNDLED_BIN_DIR = path.join(PKG_ROOT, 'bin')

const BIN_NAMES = {
  muxer: 'mp4muxer',
  demuxer: 'mp4demuxer',
}

const VERSION_CACHE = new Map()
const LOG_LIMIT = 40_000
const AUDIO_EXTENSIONS = {
  ec3: ['.ec3'],
  aac: ['.aac', '.adts'],
}

function clip(text, limit = LOG_LIMIT) {
  const value = String(text ?? '')
  if (value.length <= limit) return value
  return `${value.slice(0, 1_000)}\n…（中间内容已省略）…\n${value.slice(-(limit - 1_000))}`
}

function combinedLog(result) {
  const parts = []
  if (result.stdout) parts.push(result.stdout)
  if (result.stderr) parts.push(result.stderr)
  return clip(parts.join('\n').trim())
}

function toolFailure(prefix, result) {
  const detail = clip([result.stderr, result.stdout].filter(Boolean).join('\n').trim())
  const exit = result.signal ? `signal ${result.signal}` : `exit ${result.code}`
  return new Error(`${prefix}（${exit}）${detail ? `\n${detail}` : ''}`)
}

export function runProcess(command, args, options = {}) {
  const { cwd, timeoutMs = 30 * 60 * 1000 } = options
  return new Promise((resolve, reject) => {
    let settled = false
    const finish = (fn, value) => {
      if (settled) return
      settled = true
      clearTimeout(timer)
      fn(value)
    }
    let child
    try {
      child = spawn(command, args, {
        cwd,
        shell: false,
        env: {
          PATH: process.env.PATH || '/usr/bin:/bin:/usr/sbin:/sbin',
          HOME: process.env.HOME || os.homedir(),
          TMPDIR: process.env.TMPDIR || os.tmpdir(),
          LANG: process.env.LANG || 'en_US.UTF-8',
        },
        stdio: ['ignore', 'pipe', 'pipe'],
      })
    } catch (error) {
      reject(new Error(`无法启动 ${path.basename(command)}：${error instanceof Error ? error.message : String(error)}`))
      return
    }
    let stdout = ''
    let stderr = ''
    let timedOut = false
    const timer = setTimeout(() => {
      timedOut = true
      child.kill('SIGKILL')
    }, timeoutMs)
    // Keep a rolling tail so summaries printed at the very end of a long log
    // are never lost (for example ffmpeg ebur128's summary after video stats).
    const CAPTURE_LIMIT = 512 * 1024
    const appendCapped = (current, chunk) => {
      const next = current + chunk
      return next.length > CAPTURE_LIMIT ? next.slice(-CAPTURE_LIMIT) : next
    }
    child.stdout.setEncoding('utf8')
    child.stderr.setEncoding('utf8')
    child.stdout.on('data', chunk => {
      stdout = appendCapped(stdout, chunk)
    })
    child.stderr.on('data', chunk => {
      stderr = appendCapped(stderr, chunk)
    })
    child.on('error', error => {
      finish(reject, new Error(`无法启动 ${path.basename(command)}：${error.message}`))
    })
    child.on('close', (code, signal) => {
      if (timedOut) {
        finish(reject, new Error(`${path.basename(command)} 运行超时，已终止`))
        return
      }
      finish(resolve, {
        code,
        signal,
        stdout: clip(stdout.trim()),
        stderr: clip(stderr.trim()),
      })
    })
  })
}

/** Return an executable path for one bundled Dolby binary. */
async function executableFor(kind) {
  const binName = BIN_NAMES[kind]
  if (!binName) throw new Error(`未知的 Dolby 工具类型：${kind}`)
  const source = path.join(BUNDLED_BIN_DIR, binName)
  try {
    await fs.access(source, fsConstants.R_OK)
  } catch {
    throw new Error(`插件缺少内置的 Dolby 工具：bin/${binName}`)
  }
  try {
    await fs.access(source, fsConstants.X_OK)
    return source
  } catch {
    // The package may have lost its executable bit (for example after unzip).
    // Copy it to a private cache and restore the bit without modifying the package.
    const cacheDir = path.join(os.tmpdir(), 'dsh-dolby-demux-mux-tools')
    await fs.mkdir(cacheDir, { recursive: true, mode: 0o700 })
    const target = path.join(cacheDir, binName)
    const [srcStat, dstStat] = await Promise.all([
      fs.stat(source),
      fs.stat(target).catch(() => null),
    ])
    if (!dstStat || dstStat.size !== srcStat.size) {
      await fs.copyFile(source, target)
    }
    await fs.chmod(target, 0o755)
    return target
  }
}

async function readVersion(kind) {
  if (VERSION_CACHE.has(kind)) return VERSION_CACHE.get(kind)
  const bin = await executableFor(kind)
  const result = await runProcess(bin, ['--version'], { timeoutMs: 15_000 })
  const text = [result.stdout, result.stderr].filter(Boolean).join('\n')
  let version = ''
  let shortVersion = ''
  let copyright = ''
  const copyrightMatch = text.match(/Copyright[^\n]*/i)
  if (copyrightMatch) copyright = copyrightMatch[0].trim()
  if (kind === 'muxer') {
    const m = text.match(/MP4muxer version:\s*(.+)/i)
    if (m) version = m[1].trim()
    const s = version.match(/v?\d+(?:\.\d+)+/i)
    if (s) shortVersion = s[0].startsWith('v') ? s[0] : `v${s[0]}`
  } else {
    const m = text.match(/mp4demuxer version\s+(.+)/i)
    if (m) version = m[1].trim()
    const s = version.match(/\d+(?:\.\d+)+/)
    if (s) shortVersion = s[0]
  }
  // These Dolby binaries can print their version on stderr and exit non-zero.
  // Trust the parsed version line; report failure only when no version was printed.
  if (!version) throw toolFailure(`${path.basename(bin)} --version 失败`, result)
  const info = { version: version || '未知', shortVersion: shortVersion || version || '未知', copyright, raw: clip(text, 4_000) }
  VERSION_CACHE.set(kind, info)
  return info
}

async function rosettaState(platform, arch) {
  if (platform !== 'darwin') return { state: 'unsupported', message: '仅支持 macOS' }
  if (arch !== 'arm64') return { state: 'native', message: '原生 x86_64 运行' }
  try {
    const result = await runProcess('/usr/bin/arch', ['-x86_64', '/usr/bin/true'], { timeoutMs: 8_000 })
    if (result.code === 0) return { state: 'available', message: 'Rosetta 2 已就绪' }
  } catch {
    // fallthrough to missing
  }
  return { state: 'missing', message: '缺少 Rosetta 2，无法运行 x86_64 的 Dolby 工具' }
}

export async function getStatus() {
  const platform = process.platform
  const arch = process.arch
  const rosetta = await rosettaState(platform, arch)
  let muxer = null
  let demuxer = null
  const errors = []
  try {
    muxer = await readVersion('muxer')
  } catch (error) {
    errors.push(error instanceof Error ? error.message : String(error))
  }
  try {
    demuxer = await readVersion('demuxer')
  } catch (error) {
    errors.push(error instanceof Error ? error.message : String(error))
  }
  if (platform !== 'darwin') errors.push('本插件第一版仅支持 macOS')
  if (rosetta.state === 'missing') errors.push('缺少 Rosetta 2。可在终端执行：softwareupdate --install-rosetta --agree-to-license')
  const ok = platform === 'darwin' && rosetta.state !== 'missing' && Boolean(muxer) && Boolean(demuxer)
  return {
    ok,
    platform,
    arch,
    rosetta,
    tools: { muxer, demuxer },
    error: errors.length > 0 ? errors.join('\n') : null,
    toolSources: {
      muxer: 'https://github.com/DolbyLaboratories/dlb_mp4base',
      demuxer: 'https://github.com/DolbyLaboratories/dlb_mp4demux',
    },
  }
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

async function requireDirectory(target, label, create = false) {
  if (create) await fs.mkdir(target, { recursive: true })
  const st = await fs.stat(target).catch(() => null)
  if (!st) throw new Error(`${label}不存在：${target}`)
  if (!st.isDirectory()) throw new Error(`${label}不是文件夹：${target}`)
  return st
}

function kindOfFile(name) {
  const ext = path.extname(name).toLowerCase()
  switch (ext) {
    case '.ec3':
      return 'ec3'
    case '.aac':
    case '.adts':
      return 'aac'
    case '.h264':
    case '.264':
    case '.avc':
      return 'h264'
    case '.h265':
    case '.265':
    case '.hevc':
      return 'h265'
    case '.ac3':
      return 'ac3'
    case '.ac4':
      return 'ac4'
    default:
      return 'other'
  }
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

export async function demux({ input, outputFolder }) {
  const inputPath = requireAbsolute(input, '输入 MP4')
  await requireFile(inputPath, '输入 MP4')
  const outDir = requireAbsolute(outputFolder, '输出文件夹')
  await requireDirectory(outDir, '输出文件夹', true)

  let sourceInfo = null
  try {
    sourceInfo = await parseMp4(inputPath)
  } catch {
    sourceInfo = null
  }

  const demuxer = await executableFor('demuxer')
  const startedAt = Date.now()
  const result = await runProcess(demuxer, [
    '--input-file', inputPath,
    '--output-folder', outDir,
  ], { timeoutMs: 30 * 60 * 1000 })
  if (result.code !== 0) throw toolFailure('拆包失败', result)

  const warnings = []
  const entries = await fs.readdir(outDir, { withFileTypes: true })
  for (const entry of entries) {
    if (!entry.isFile()) continue
    // Only rename this run's demuxer outputs (out_N.adts); never touch unrelated
    // .adts files the user may have in the chosen output folder.
    if (!/^out_\d+\.adts$/i.test(entry.name)) continue
    const from = path.join(outDir, entry.name)
    const to = path.join(outDir, entry.name.replace(/\.adts$/i, '.aac'))
    const targetExists = await fs.stat(to).then(() => true, () => false)
    if (!targetExists) {
      try {
        await fs.rename(from, to)
      } catch (error) {
        warnings.push(`无法把 ${entry.name} 重命名为 .aac：${error instanceof Error ? error.message : String(error)}`)
      }
    }
  }

  const sourceStem = path.basename(inputPath, path.extname(inputPath)) || 'out'
  const after = await fs.readdir(outDir, { withFileTypes: true })
  const produced = []
  for (const entry of after) {
    if (!entry.isFile()) continue
    if (!/^out_\d+\.[A-Za-z0-9]+$/.test(entry.name)) continue
    const full = path.join(outDir, entry.name)
    const st = await fs.stat(full).catch(() => null)
    if (!st) continue
    // Ignore stale out_N files from an older run in the same folder.
    if (st.mtimeMs < startedAt - 2_000) continue
    const ext = path.extname(entry.name).toLowerCase()
    produced.push({ from: full, oldName: entry.name, ext, size: st.size })
  }
  produced.sort((a, b) => naturalCompare(a.oldName, b.oldName))

  // Rename Dolby's generic out_N.ext outputs to <source-name>.<ext>.
  // When two tracks share the same extension, later ones get _2, _3, ...
  const usedExtCount = new Map()
  const files = []
  for (const item of produced) {
    const bareExt = item.ext.slice(1)
    const count = (usedExtCount.get(bareExt) || 0) + 1
    usedExtCount.set(bareExt, count)
    const targetName = count === 1 ? `${sourceStem}${item.ext}` : `${sourceStem}_${count}${item.ext}`
    const targetPath = path.join(outDir, targetName)
    let finalName = item.oldName
    let finalPath = item.from
    try {
      if (targetPath !== item.from) await fs.rename(item.from, targetPath)
      finalName = targetName
      finalPath = targetPath
    } catch (error) {
      warnings.push(`无法把 ${item.oldName} 重命名为 ${targetName}：${error instanceof Error ? error.message : String(error)}`)
    }
    const st = await fs.stat(finalPath).catch(() => null)
    files.push({
      name: finalName,
      path: finalPath,
      ext: bareExt,
      kind: kindOfFile(finalName),
      size: st ? st.size : item.size,
    })
  }
  files.sort((a, b) => naturalCompare(a.name, b.name))

  return {
    ok: true,
    input: inputPath,
    outputFolder: outDir,
    files,
    sourceTracks: sourceInfo?.tracks ?? [],
    videoFps: sourceInfo?.videoFps ?? null,
    duration: sourceInfo?.duration ?? null,
    warnings,
    log: combinedLog(result),
  }
}

export async function mux({ video, audios, output, frameRate, overwrite = false }) {
  const videoPath = requireAbsolute(video, '视频文件')
  await requireFile(videoPath, '视频文件')
  const videoExt = path.extname(videoPath).toLowerCase()
  if (!['.h264', '.264', '.avc', '.h265', '.265', '.hevc'].includes(videoExt)) {
    throw new Error(`视频文件扩展名必须是 .h264 / .h265 等基本流文件：${videoPath}`)
  }
  if (!Array.isArray(audios) || audios.length === 0) {
    throw new Error('至少需要一条音频轨（EC3 或 AAC）')
  }
  if (audios.length > 4) throw new Error('最多支持 4 条音频轨')

  const normalizedAudios = []
  for (let i = 0; i < audios.length; i += 1) {
    const item = audios[i] ?? {}
    const codec = item.codec === 'ec3' ? 'ec3' : item.codec === 'aac' ? 'aac' : null
    if (!codec) throw new Error(`音轨 ${i + 1} 的类型必须是 EC3 或 AAC`)
    const audioPath = requireAbsolute(item.path, `音轨 ${i + 1} 文件`)
    await requireFile(audioPath, `音轨 ${i + 1} 文件`)
    const ext = path.extname(audioPath).toLowerCase()
    if (!AUDIO_EXTENSIONS[codec].includes(ext)) {
      throw new Error(`音轨 ${i + 1} 选择了 ${codec.toUpperCase()}，但文件扩展名不匹配：${audioPath}`)
    }
    normalizedAudios.push({ codec, path: audioPath })
  }

  const outputPath = requireAbsolute(output, '输出 MP4')
  if (path.extname(outputPath).toLowerCase() !== '.mp4') {
    throw new Error(`输出文件扩展名必须是 .mp4：${outputPath}`)
  }
  const outDir = path.dirname(outputPath)
  await fs.mkdir(outDir, { recursive: true })

  const inputPaths = new Set([videoPath, ...normalizedAudios.map(item => item.path)])
  if (inputPaths.has(outputPath)) throw new Error('输出文件不能与输入文件相同')

  const exists = await fs.stat(outputPath).then(() => true, () => false)
  if (exists && !overwrite) {
    throw new Error('输出文件已存在。若要覆盖，请勾选“覆盖已有文件”。')
  }

  const rate = frameRate == null ? '' : String(frameRate).trim()
  if (rate === '') throw new Error('请填写视频帧率（例如 24、25 或 29.97）；拆包后会自动带出源视频帧率')
  if (!/^\d+(?:\.\d+)?(?:\/\d+)?$/.test(rate)) {
    throw new Error('帧率格式不正确，应为 24、25、29.97 或 30000/1001 这类数字')
  }
  const [rateNum, rateDen] = rate.split('/')
  const fpsValue = Number(rateNum) / (rateDen === undefined ? 1 : Number(rateDen))
  if (!Number.isFinite(fpsValue) || fpsValue <= 0 || fpsValue > 240) {
    throw new Error('帧率必须大于 0 且不超过 240，例如 24、25、29.97 或 30000/1001')
  }

  const muxer = await executableFor('muxer')
  const args = ['-i', videoPath, '--input-video-frame-rate', rate]
  for (const audio of normalizedAudios) args.push('-i', audio.path)
  args.push('-o', outputPath)
  if (overwrite) args.push('--overwrite')

  const workDir = await fs.mkdtemp(path.join(os.tmpdir(), 'dsh-dolby-mux-'))
  let result
  try {
    result = await runProcess(muxer, args, { cwd: workDir, timeoutMs: 30 * 60 * 1000 })
  } finally {
    await fs.rm(workDir, { recursive: true, force: true }).catch(() => {})
  }
  if (result.code !== 0) throw toolFailure('封装失败', result)

  const st = await fs.stat(outputPath).catch(() => null)
  if (!st) throw new Error('封装命令已结束，但没有找到输出文件')
  let verifiedTracks = null
  try {
    const info = await parseMp4(outputPath)
    verifiedTracks = info.tracks
  } catch {
    verifiedTracks = null
  }
  return {
    ok: true,
    output: outputPath,
    size: st.size,
    frameRate: rate,
    audios: normalizedAudios,
    tracks: verifiedTracks,
    log: combinedLog(result),
  }
}

/** Open a native macOS picker; returns {path} or {cancelled:true}. */
export async function pickPath({ kind = 'file', title = '', defaultName = '' } = {}) {
  if (process.platform !== 'darwin') {
    throw new Error('原生选择框仅支持 macOS，请直接填写路径')
  }
  const mode = kind === 'folder' ? 'folder' : kind === 'save' ? 'save' : 'file'
  const script = [
    'on run argv',
    '  set mode to item 1 of argv',
    '  set promptText to item 2 of argv',
    '  if mode is "folder" then',
    '    set chosen to choose folder with prompt promptText',
    '  else if mode is "save" then',
    '    set defaultName to item 3 of argv',
    '    set chosen to choose file name with prompt promptText default name defaultName',
    '  else',
    '    set chosen to choose file with prompt promptText',
    '  end if',
    '  return POSIX path of chosen',
    'end run',
  ].join('\n')
  const args = ['-e', script, '--', mode, String(title || ''), String(defaultName || 'output.mp4')]
  const result = await runProcess('/usr/bin/osascript', args, { timeoutMs: 10 * 60 * 1000 })
  if (result.code !== 0) {
    const message = [result.stderr, result.stdout].filter(Boolean).join('\n').trim()
    if (/User canceled|\(-128\)/i.test(message)) return { cancelled: true }
    throw new Error(`无法打开系统选择框：${message || '未知错误'}。请直接在输入框里粘贴路径。`)
  }
  const picked = result.stdout.trim()
  if (!picked) return { cancelled: true }
  return { path: picked }
}

export async function openLocation({ path: target }) {
  const targetPath = requireAbsolute(target, '路径')
  const st = await fs.stat(targetPath).catch(() => null)
  if (!st) throw new Error(`路径不存在：${targetPath}`)
  const args = st.isDirectory() ? [targetPath] : ['-R', targetPath]
  const result = await runProcess('/usr/bin/open', args, { timeoutMs: 15_000 })
  if (result.code !== 0) {
    throw new Error(`无法打开：${[result.stderr, result.stdout].filter(Boolean).join('\n').trim() || '未知错误'}`)
  }
  return { ok: true }
}
