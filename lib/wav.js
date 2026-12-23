import { open, writeFile } from 'node:fs/promises'
import path from 'node:path'

const MAX_META_CHUNK = 64 * 1024 * 1024
const STD_SPEAKER_ORDER = [
  0x0001, 0x0002, 0x0004, 0x0008, 0x0010, 0x0020, 0x0040, 0x0080,
  0x0100, 0x0200, 0x0400, 0x0800, 0x1000, 0x2000, 0x4000, 0x8000,
  0x10000, 0x20000,
]

function readU64(buf, offset) {
  return Number(buf.readBigUInt64LE(offset))
}

function cstr(buf, offset, length) {
  const slice = buf.subarray(offset, offset + length)
  const nul = slice.indexOf(0)
  return slice.subarray(0, nul >= 0 ? nul : slice.length).toString('latin1').trim()
}

async function readAt(handle, offset, length) {
  const buf = Buffer.alloc(length)
  if (length === 0) return buf
  const { bytesRead } = await handle.read(buf, 0, length, offset)
  return bytesRead === length ? buf : buf.subarray(0, bytesRead)
}

function parseFmt(buf) {
  if (buf.length < 16) throw new Error('WAV 的 fmt chunk 不完整')
  const formatTag = buf.readUInt16LE(0)
  const channels = buf.readUInt16LE(2)
  const sampleRate = buf.readUInt32LE(4)
  const byteRate = buf.readUInt32LE(8)
  const blockAlign = buf.readUInt16LE(12)
  const bitsPerSample = buf.readUInt16LE(14)
  let formatCode = formatTag
  let validBits = bitsPerSample
  let channelMask = null
  let extensible = false
  if (formatTag === 0xFFFE && buf.length >= 40) {
    extensible = true
    validBits = buf.readUInt16LE(18)
    channelMask = buf.readUInt32LE(20)
    formatCode = buf.readUInt16LE(24)
  }
  const formatName = formatCode === 1 ? 'PCM' : formatCode === 3 ? 'IEEE Float' : `0x${formatCode.toString(16)}`
  return {
    formatTag,
    formatCode,
    formatName,
    extensible,
    channels,
    sampleRate,
    byteRate,
    blockAlign,
    bitsPerSample,
    validBits,
    channelMask,
  }
}

function parseBext(buf) {
  if (buf.length < 348) return { present: true, complete: false }
  const timeRefLow = buf.readUInt32LE(338)
  const timeRefHigh = buf.readUInt32LE(342)
  return {
    present: true,
    complete: true,
    description: cstr(buf, 0, 256),
    originator: cstr(buf, 256, 32),
    originatorReference: cstr(buf, 288, 32),
    originationDate: cstr(buf, 320, 10),
    originationTime: cstr(buf, 330, 8),
    timeReference: timeRefHigh * 4294967296 + timeRefLow,
    version: buf.length >= 348 ? buf.readUInt16LE(346) : null,
  }
}

function parseChna(buf) {
  if (buf.length < 4) return { numTracks: 0, numUIDs: 0, entries: [] }
  const numTracks = buf.readUInt16LE(0)
  const numUIDs = buf.readUInt16LE(2)
  const count = Math.floor((buf.length - 4) / 40)
  const entries = []
  for (let i = 0; i < count; i += 1) {
    const o = 4 + i * 40
    if (o + 40 > buf.length) break
    const trackIndex = buf.readUInt16LE(o)
    if (trackIndex === 0) continue
    const uid = cstr(buf, o + 2, 12)
    const trackRef = cstr(buf, o + 14, 14)
    const packRef = cstr(buf, o + 28, 11)
    entries.push({ trackIndex, uid, trackRef, packRef })
  }
  entries.sort((a, b) => a.trackIndex - b.trackIndex)
  return { numTracks, numUIDs, entries }
}

/** Parse RIFF/RF64 WAVE headers and metadata chunks without loading the PCM payload. */
export async function parseWav(filePath) {
  const handle = await open(filePath, 'r')
  try {
    const st = await handle.stat()
    if (st.size < 12) throw new Error('文件太小，不是有效的 WAV')
    const riff = await readAt(handle, 0, 12)
    const riffId = riff.toString('latin1', 0, 4)
    const waveId = riff.toString('latin1', 8, 12)
    if ((riffId !== 'RIFF' && riffId !== 'RF64') || waveId !== 'WAVE') {
      throw new Error('不是 RIFF/WAVE 或 RF64/WAVE 文件')
    }
    const container = riffId
    let offset = 12
    let fmt = null
    let dataOffset = null
    let dataSize = null
    let ds64 = null
    let bextBuf = null
    let axmlText = null
    let chnaBuf = null
    const chunks = []

    while (offset + 8 <= st.size) {
      const head = await readAt(handle, offset, 8)
      if (head.length < 8) break
      const id = head.toString('latin1', 0, 4)
      const size = head.readUInt32LE(4)
      const bodyStart = offset + 8
      chunks.push({ id, size, offset: bodyStart })
      if (id === 'ds64' && size >= 28) {
        const body = await readAt(handle, bodyStart, Math.min(size, 64))
        if (body.length >= 28) {
          ds64 = {
            riffSize: readU64(body, 0),
            dataSize: readU64(body, 8),
            sampleCount: readU64(body, 16),
          }
        }
      }
      if (id === 'data') {
        dataOffset = bodyStart
        if (container === 'RF64' && size === 0xFFFFFFFF && ds64) dataSize = ds64.dataSize
        else dataSize = size
        if (!Number.isFinite(dataSize) || dataSize < 0) throw new Error('WAV data chunk 大小无效')
        offset = bodyStart + dataSize + (dataSize % 2)
        continue
      }
      if (id === 'fmt ' && size <= 4096) {
        fmt = parseFmt(await readAt(handle, bodyStart, size))
      } else if (id === 'bext') {
        bextBuf = await readAt(handle, bodyStart, Math.min(size, 602))
      } else if (id === 'axml') {
        if (size > MAX_META_CHUNK) throw new Error('axml chunk 过大')
        axmlText = (await readAt(handle, bodyStart, size)).toString('utf8').replace(/^\uFEFF/, '')
      } else if (id === 'chna') {
        if (size > MAX_META_CHUNK) throw new Error('chna chunk 过大')
        chnaBuf = await readAt(handle, bodyStart, size)
      }
      offset = bodyStart + size + (size % 2)
    }

    if (!fmt) throw new Error('WAV 缺少 fmt chunk')
    if (dataOffset === null || dataSize === null) throw new Error('WAV 缺少 data chunk')
    if (dataOffset + dataSize > st.size) {
      // Some writers leave a stale size; clamp only when the file is clearly shorter.
      dataSize = Math.max(0, st.size - dataOffset)
    }
    const frames = fmt.blockAlign > 0 ? Math.floor(dataSize / fmt.blockAlign) : 0
    const duration = fmt.sampleRate > 0 ? frames / fmt.sampleRate : 0
    const bext = bextBuf ? parseBext(bextBuf) : null
    const chna = chnaBuf ? parseChna(chnaBuf) : null

    return {
      path: filePath,
      name: path.basename(filePath),
      size: st.size,
      container,
      fmt,
      frames,
      duration,
      dataOffset,
      dataSize,
      chunks,
      bext,
      chna,
      axmlText,
      isRf64: container === 'RF64',
      hasAxml: axmlText !== null,
      hasChna: chnaBuf !== null,
    }
  } finally {
    await handle.close()
  }
}

// ---------------------------------------------------------------------------
// Minimal XML tree parser (just enough for ADM axml; no external dependency)
// ---------------------------------------------------------------------------

function decodeEntities(text) {
  return String(text).replace(/&(#x[0-9a-fA-F]+|#\d+|amp|lt|gt|quot|apos);/g, (match, entity) => {
    if (entity === 'amp') return '&'
    if (entity === 'lt') return '<'
    if (entity === 'gt') return '>'
    if (entity === 'quot') return '"'
    if (entity === 'apos') return "'"
    if (entity.startsWith('#x') || entity.startsWith('#X')) {
      const code = parseInt(entity.slice(2), 16)
      return Number.isFinite(code) ? String.fromCodePoint(code) : match
    }
    if (entity.startsWith('#')) {
      const code = parseInt(entity.slice(1), 10)
      return Number.isFinite(code) ? String.fromCodePoint(code) : match
    }
    return match
  })
}

function localName(name) {
  const colon = name.indexOf(':')
  return colon >= 0 ? name.slice(colon + 1) : name
}

function parseAttributes(raw) {
  const attrs = {}
  const re = /([^\s=/>]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g
  let m
  while ((m = re.exec(raw)) !== null) {
    attrs[m[1]] = decodeEntities(m[2] !== undefined ? m[2] : m[3])
  }
  return attrs
}

function parseXmlTree(text) {
  const source = String(text)
  let pos = 0
  let root = null
  const stack = []
  const appendText = value => {
    if (value && stack.length > 0) stack[stack.length - 1].text += value
  }
  while (pos < source.length) {
    const lt = source.indexOf('<', pos)
    if (lt < 0) {
      appendText(decodeEntities(source.slice(pos)))
      break
    }
    if (lt > pos) appendText(decodeEntities(source.slice(pos, lt)))
    if (source.startsWith('<!--', lt)) {
      const end = source.indexOf('-->', lt + 4)
      if (end < 0) throw new Error('XML 注释未闭合')
      pos = end + 3
      continue
    }
    if (source.startsWith('<![CDATA[', lt)) {
      const end = source.indexOf(']]>', lt + 9)
      if (end < 0) throw new Error('XML CDATA 未闭合')
      appendText(source.slice(lt + 9, end))
      pos = end + 3
      continue
    }
    if (source.startsWith('<?', lt)) {
      const end = source.indexOf('?>', lt + 2)
      if (end < 0) throw new Error('XML 处理指令未闭合')
      pos = end + 2
      continue
    }
    if (source.startsWith('<!', lt)) {
      const end = source.indexOf('>', lt + 2)
      if (end < 0) throw new Error('XML 声明未闭合')
      pos = end + 1
      continue
    }
    let quote = null
    let end = lt + 1
    for (; end < source.length; end += 1) {
      const ch = source[end]
      if (quote) {
        if (ch === quote) quote = null
      } else if (ch === '"' || ch === "'") {
        quote = ch
      } else if (ch === '>') {
        break
      }
    }
    if (end >= source.length) throw new Error('XML 标签未闭合')
    const raw = source.slice(lt + 1, end).trim()
    pos = end + 1
    if (raw === '') continue
    if (raw.startsWith('/')) {
      const closeName = raw.slice(1).trim()
      const node = stack.pop()
      if (!node) throw new Error('XML 出现多余的结束标签')
      if (node.name !== closeName) throw new Error(`XML 标签不匹配：${node.name} / ${closeName}`)
      if (stack.length === 0) root = node
      else stack[stack.length - 1].children.push(node)
      continue
    }
    const selfClosing = raw.endsWith('/')
    const body = selfClosing ? raw.slice(0, -1).trimEnd() : raw
    const match = body.match(/^([^\s/>]+)([\s\S]*)$/)
    if (!match) throw new Error('XML 标签格式错误')
    const node = { name: match[1], attrs: parseAttributes(match[2] || ''), children: [], text: '' }
    if (selfClosing) {
      if (stack.length === 0) root = node
      else stack[stack.length - 1].children.push(node)
    } else {
      stack.push(node)
    }
  }
  if (stack.length > 0) throw new Error('XML 存在未闭合的标签')
  if (!root) throw new Error('XML 为空')
  return root
}

function childNodes(node, name) {
  const target = localName(name)
  return node.children.filter(child => localName(child.name) === target)
}

function firstChild(node, name) {
  return childNodes(node, name)[0] || null
}

function collectText(node) {
  let out = node.text || ''
  for (const child of node.children) out += collectText(child)
  return out
}

function childText(node, name) {
  const child = firstChild(node, name)
  return child ? collectText(child).trim() : null
}

function getAttr(node, names) {
  for (const name of names) {
    if (node.attrs && node.attrs[name] !== undefined) return node.attrs[name]
  }
  return null
}

function walk(node, visit) {
  visit(node)
  for (const child of node.children) walk(child, visit)
}

function descendantsOf(node, name) {
  const target = localName(name)
  const out = []
  walk(node, current => {
    if (current !== node && localName(current.name) === target) out.push(current)
  })
  return out
}

function allElements(root, name) {
  const target = localName(name)
  const out = []
  walk(root, current => {
    if (localName(current.name) === target) out.push(current)
  })
  return out
}

/**
 * Parse and analyze an ADM axml document. Returns channel-format metadata and
 * the reference chain needed to map chna entries to ADM channel formats.
 */
export function analyzeAdmXml(xmlText) {
  const root = parseXmlTree(xmlText)
  const lfeChannelFormatIds = new Set(['AC_00010004'])
  const channelFormats = new Map()
  const packFormats = new Map()
  const streamFormats = new Map()
  const trackFormats = new Map()
  const trackUIDs = new Map()
  let hasObjects = false

  for (const node of allElements(root, 'audioChannelFormat')) {
    const id = getAttr(node, ['audioChannelFormatID', 'ID']) || ''
    const name = getAttr(node, ['audioChannelFormatName', 'name']) || ''
    const type = getAttr(node, ['type']) || ''
    const speakerLabels = descendantsOf(node, 'speakerLabel').map(child => collectText(child).trim())
    const typeLabels = descendantsOf(node, 'typeLabel').map(child => collectText(child).trim())
    const isLfe =
      /lfe/i.test(name) ||
      /^lfe/i.test(typeLabels.join(' ')) ||
      speakerLabels.some(label => /^lfe/i.test(label)) ||
      /^AC_00010004/i.test(id) ||
      /lowfrequencyeffects/i.test(name)
    if (isLfe) lfeChannelFormatIds.add(id)
    if (/object/i.test(type)) hasObjects = true
    channelFormats.set(id, { id, name, type, speakerLabels, typeLabels, isLfe })
  }

  for (const node of allElements(root, 'audioPackFormat')) {
    const id = getAttr(node, ['audioPackFormatID', 'ID']) || ''
    const name = getAttr(node, ['audioPackFormatName', 'name']) || ''
    const type = getAttr(node, ['type']) || ''
    const refs = childNodes(node, 'audioChannelFormatIDRef').map(child => collectText(child).trim()).filter(Boolean)
    packFormats.set(id, { id, name, type, channelFormatRefs: refs })
    if (/object/i.test(type) || /^AP_0003/i.test(id)) hasObjects = true
  }

  for (const node of allElements(root, 'audioStreamFormat')) {
    const id = getAttr(node, ['audioStreamFormatID', 'ID']) || ''
    const channelRefs = childNodes(node, 'audioChannelFormatIDRef').map(child => collectText(child).trim()).filter(Boolean)
    const packRefs = childNodes(node, 'audioPackFormatIDRef').map(child => collectText(child).trim()).filter(Boolean)
    const stream = {
      id,
      channelFormatRefs: channelRefs,
      packFormatRefs: packRefs,
      trackFormatRefs: childNodes(node, 'audioTrackFormatIDRef').map(child => collectText(child).trim()).filter(Boolean),
    }
    streamFormats.set(id, stream)
  }

  for (const node of allElements(root, 'audioTrackFormat')) {
    const id = getAttr(node, ['audioTrackFormatID', 'ID']) || ''
    const streamRefs = childNodes(node, 'audioStreamFormatIDRef').map(child => collectText(child).trim()).filter(Boolean)
    const packRefs = childNodes(node, 'audioPackFormatIDRef').map(child => collectText(child).trim()).filter(Boolean)
    trackFormats.set(id, { id, streamFormatRefs: streamRefs, packFormatRefs: packRefs })
  }

  for (const node of allElements(root, 'audioTrackUID')) {
    const uid = getAttr(node, ['UID', 'uid']) || ''
    if (!uid) continue
    trackUIDs.set(uid, {
      uid,
      channelFormatRefs: childNodes(node, 'audioChannelFormatIDRef').map(child => collectText(child).trim()).filter(Boolean),
      packFormatRefs: childNodes(node, 'audioPackFormatIDRef').map(child => collectText(child).trim()).filter(Boolean),
      trackFormatRefs: childNodes(node, 'audioTrackFormatIDRef').map(child => collectText(child).trim()).filter(Boolean),
    })
  }

  return {
    root,
    counts: {
      programmes: allElements(root, 'audioProgramme').length,
      contents: allElements(root, 'audioContent').length,
      objects: allElements(root, 'audioObject').length,
      packs: allElements(root, 'audioPackFormat').length,
      channels: allElements(root, 'audioChannelFormat').length,
      streams: allElements(root, 'audioStreamFormat').length,
      trackFormats: allElements(root, 'audioTrackFormat').length,
      trackUIDs: allElements(root, 'audioTrackUID').length,
    },
    hasObjects,
    lfeChannelFormatIds,
    channelFormats,
    packFormats,
    streamFormats,
    trackFormats,
    trackUIDs,
  }
}

function refsLookLikeLfe(refs, adm, trackRef) {
  if (trackRef && /^AT_00010004_/i.test(trackRef)) return true
  for (const ref of refs) {
    if (!ref) continue
    if (/^AC_00010004/i.test(ref)) return true
    if (adm && adm.lfeChannelFormatIds.has(ref)) return true
    if (adm && adm.channelFormats.get(ref)?.isLfe) return true
  }
  return false
}

function resolveEntry(entry, adm) {
  const refs = []
  const uidInfo = adm?.trackUIDs.get(entry.uid)
  if (uidInfo && uidInfo.channelFormatRefs.length > 0) refs.push(...uidInfo.channelFormatRefs)
  if (refs.length === 0 && entry.trackRef && adm) {
    const trackFormat = adm.trackFormats.get(entry.trackRef)
    if (trackFormat) {
      for (const streamRef of trackFormat.streamFormatRefs) {
        const stream = adm.streamFormats.get(streamRef)
        if (stream && stream.channelFormatRefs.length > 0) refs.push(...stream.channelFormatRefs)
      }
    }
  }
  if (refs.length === 0 && entry.trackRef && /^AT_00010004_/i.test(entry.trackRef)) refs.push('AC_00010004')
  const isLfe = refsLookLikeLfe(refs, adm, entry.trackRef)
  const firstFormat = refs.length > 0 && adm ? adm.channelFormats.get(refs[0]) : null
  return {
    isLfe,
    channelFormatRefs: refs,
    channelName: firstFormat?.name || null,
    channelFormatId: refs[0] || null,
  }
}

/**
 * Map WAV tracks (1-based) to ADM channels and locate LFE channels.
 * Primary method: chna + ADM metadata. Fallbacks are marked low confidence.
 */
export function resolveChannelMap(header, adm) {
  const channels = header.fmt.channels
  const entries = header.chna?.entries ?? []
  const tracks = []
  let method = 'none'
  let confidence = 'none'

  if (entries.length > 0) {
    method = 'chna+adm'
    confidence = 'high'
    for (const entry of entries) {
      if (entry.trackIndex < 1 || entry.trackIndex > channels) continue
      const resolved = resolveEntry(entry, adm)
      tracks.push({
        trackIndex: entry.trackIndex,
        channelIndex: entry.trackIndex - 1,
        uid: entry.uid,
        trackRef: entry.trackRef,
        packRef: entry.packRef,
        channelFormatIds: resolved.channelFormatRefs,
        channelFormatId: resolved.channelFormatId,
        channelName: resolved.channelName,
        isLfe: resolved.isLfe,
        source: 'chna',
      })
    }
  } else if (adm && adm.trackUIDs.size > 0 && adm.trackUIDs.size === channels) {
    method = 'adm-trackUID-order'
    confidence = 'low'
    let index = 0
    for (const [uid, info] of adm.trackUIDs) {
      index += 1
      const refs = info.channelFormatRefs
      const format = refs.length > 0 ? adm.channelFormats.get(refs[0]) : null
      tracks.push({
        trackIndex: index,
        channelIndex: index - 1,
        uid,
        trackRef: info.trackFormatRefs[0] || '',
        packRef: info.packFormatRefs[0] || '',
        channelFormatIds: refs,
        channelFormatId: refs[0] || null,
        channelName: format?.name || null,
        isLfe: refsLookLikeLfe(refs, adm, ''),
        source: 'adm-trackUID-order',
      })
    }
  }

  const lfeTracks = tracks.filter(track => track.isLfe)
  if (lfeTracks.length === 0 && tracks.length === 0 && header.fmt.channelMask != null && header.fmt.extensible) {
    // WAVE_FORMAT_EXTENSIBLE channel mask fallback (low confidence for ADM BWF).
    const mask = header.fmt.channelMask >>> 0
    if ((mask & 0x8) !== 0) {
      let index = 0
      for (const bit of STD_SPEAKER_ORDER) {
        if (bit === 0x8) break
        if ((mask & bit) !== 0) index += 1
      }
      if (index < channels) {
        method = 'wave-channel-mask'
        confidence = 'low'
        lfeTracks.push({
          trackIndex: index + 1,
          channelIndex: index,
          uid: null,
          trackRef: null,
          packRef: null,
          channelFormatIds: [],
          channelFormatId: null,
          channelName: 'LFE (from WAVE channel mask)',
          isLfe: true,
          source: 'wave-channel-mask',
        })
      }
    }
  }

  return {
    method,
    confidence,
    tracks,
    lfeTracks,
    lfeChannelIndices: [...new Set(lfeTracks.map(track => track.channelIndex))].sort((a, b) => a - b),
  }
}

// ---------------------------------------------------------------------------
// PCM helpers + LFE full-frequency pre-check
// ---------------------------------------------------------------------------

function toDb(amplitude) {
  return amplitude > 0 ? 20 * Math.log10(amplitude) : -Infinity
}

function round(value, digits = 2) {
  if (!Number.isFinite(value)) return null
  const factor = 10 ** digits
  const result = Math.round(value * factor) / factor
  return Object.is(result, -0) ? 0 : result
}

function sampleAt(buf, off, bits) {
  if (bits === 16) return buf.readInt16LE(off) / 32768
  if (bits === 24) {
    const v = buf[off] | (buf[off + 1] << 8) | (buf[off + 2] << 16)
    return (v & 0x800000 ? v - 0x1000000 : v) / 8388608
  }
  if (bits === 32) return buf.readInt32LE(off) / 2147483648
  throw new Error(`不支持的 PCM 位深：${bits}`)
}

function makeHpf(fs, cutoffHz) {
  const w0 = 2 * Math.PI * cutoffHz / fs
  const cos = Math.cos(w0)
  const sin = Math.sin(w0)
  const q = Math.SQRT1_2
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

export const LFE_THRESHOLDS = {
  warnHighRmsDbfs: -55,
  warnRatioDb: -30,
  failHighRmsDbfs: -40,
  failRatioDb: -18,
  silentLfeDbfs: -90,
}

/**
 * Analyze one LFE PCM channel for high-frequency (full-band) content.
 * Uses a 24 dB/oct high-pass detector at cutoffHz and 100 ms RMS windows.
 * This is an advisory pre-check; it is not Apple's official QC detector.
 */
export async function analyzeLfeChannel({
  filePath,
  header,
  channelIndex,
  cutoffHz = 300,
  windowMs = 100,
  excludeChannels = [],
  thresholds = {},
}) {
  const limits = { ...LFE_THRESHOLDS, ...thresholds }
  const { sampleRate, channels, blockAlign, bitsPerSample, formatCode } = header.fmt
  if (formatCode !== 1 || ![16, 24, 32].includes(bitsPerSample)) {
    throw new Error(`仅支持 16/24/32-bit PCM WAV 的 LFE 分析（当前 ${header.fmt.formatName} / ${bitsPerSample}-bit）`)
  }
  if (!Number.isInteger(channelIndex) || channelIndex < 0 || channelIndex >= channels) {
    throw new Error(`LFE 声道索引超出范围：${channelIndex}`)
  }
  if (!(cutoffHz >= 40 && cutoffHz <= 1000)) throw new Error('LFE 截止频率需在 40–1000 Hz 之间')
  const bytesPerSample = bitsPerSample / 8
  const totalFrames = Math.min(header.frames, Math.floor(header.dataSize / blockAlign))
  const framesPerWindow = Math.max(1, Math.round(sampleRate * windowMs / 1000))
  // Ignore the filter's own startup transient at the very beginning of the file.
  const warmupSec = Math.min(0.5, header.duration / 10)
  const hp1 = makeHpf(sampleRate, cutoffHz)
  const hp2 = makeHpf(sampleRate, cutoffHz)
  let z1a = 0, z2a = 0, z1b = 0, z2b = 0

  const excluded = new Set([channelIndex, ...excludeChannels])
  const corrChannels = []
  for (let ch = 0; ch < channels; ch += 1) if (!excluded.has(ch)) corrChannels.push(ch)
  const corrIndex = new Map(corrChannels.map((ch, i) => [ch, i]))
  const corr = {
    n: new Float64Array(corrChannels.length),
    sx: new Float64Array(corrChannels.length),
    sy: new Float64Array(corrChannels.length),
    sxx: new Float64Array(corrChannels.length),
    syy: new Float64Array(corrChannels.length),
    sxy: new Float64Array(corrChannels.length),
  }
  const corrLimitFrames = Math.min(totalFrames, sampleRate * 120)
  const corrStride = 8

  let lfeSumSq = 0
  let hpSumSq = 0
  let lfePeak = 0
  let hpPeak = 0
  let dcSum = 0
  let clipped = 0

  let winFrames = 0
  let winLfeSumSq = 0
  let winHpSumSq = 0
  let winLfePeak = 0
  let winHpPeak = 0
  let winStartFrame = 0

  const segments = []
  let current = null
  let riskyWindows = 0
  let totalWindows = 0
  let maxStoredSegments = 0

  const addRiskyWindow = (startSec, endSec, hpDb, ratioDb, hpPeakDb, severity) => {
    riskyWindows += 1
    if (current && startSec - current.endSec <= 0.5) {
      current.endSec = endSec
      current.endFrame = Math.round(endSec * sampleRate)
      current.hpRmsDbfs = Math.max(current.hpRmsDbfs, hpDb)
      current.ratioDb = Math.max(current.ratioDb, ratioDb)
      current.hpPeakDbfs = Math.max(current.hpPeakDbfs, hpPeakDb)
      current.windows += 1
      if (severity === 'fail') current.severity = 'fail'
      return
    }
    if (current) segments.push(current)
    current = {
      channelIndex,
      startSec,
      endSec,
      startFrame: Math.round(startSec * sampleRate),
      endFrame: Math.round(endSec * sampleRate),
      hpRmsDbfs: hpDb,
      ratioDb,
      hpPeakDbfs: hpPeakDb,
      severity,
      windows: 1,
    }
  }

  const finalizeWindow = () => {
    if (winFrames === 0) return
    totalWindows += 1
    const startSec = winStartFrame / sampleRate
    const endSec = (winStartFrame + winFrames) / sampleRate
    const lfeRms = Math.sqrt(winLfeSumSq / winFrames)
    const hpRms = Math.sqrt(winHpSumSq / winFrames)
    const lfeDb = toDb(lfeRms)
    const hpDb = toDb(hpRms)
    const ratioDb = lfeRms > 0 ? toDb(hpRms / lfeRms) : -Infinity
    const hpPeakDb = toDb(winHpPeak)
    if (lfeDb > limits.silentLfeDbfs && startSec >= warmupSec) {
      let severity = null
      if (hpDb > limits.failHighRmsDbfs || (ratioDb > limits.failRatioDb && hpDb > -55)) severity = 'fail'
      else if (hpDb > limits.warnHighRmsDbfs || (ratioDb > limits.warnRatioDb && hpDb > -70)) severity = 'warn'
      if (severity) addRiskyWindow(startSec, endSec, hpDb, ratioDb, hpPeakDb, severity)
    }
    winStartFrame += winFrames
    winFrames = 0
    winLfeSumSq = 0
    winHpSumSq = 0
    winLfePeak = 0
    winHpPeak = 0
  }

  const handle = await open(filePath, 'r')
  try {
    const framesPerBlock = Math.max(1, Math.min(sampleRate * 4, Math.floor((4 * 1024 * 1024) / Math.max(1, blockAlign))))
    const buffer = Buffer.allocUnsafe(framesPerBlock * blockAlign)
    let framePos = 0
    while (framePos < totalFrames) {
      const wantFrames = Math.min(framesPerBlock, totalFrames - framePos)
      const wantBytes = wantFrames * blockAlign
      const { bytesRead } = await handle.read(buffer, 0, wantBytes, header.dataOffset + framePos * blockAlign)
      if (bytesRead <= 0) break
      const gotFrames = Math.floor(bytesRead / blockAlign)
      if (gotFrames === 0) break

      for (let f = 0; f < gotFrames; f += 1) {
        const frameOffset = f * blockAlign
        const off = frameOffset + channelIndex * bytesPerSample
        const x = sampleAt(buffer, off, bitsPerSample)
        let y = hp1.b0 * x + z1a
        z1a = hp1.b1 * x - hp1.a1 * y + z2a
        z2a = hp1.b2 * x - hp1.a2 * y
        const y2 = hp2.b0 * y + z1b
        z1b = hp2.b1 * y - hp2.a1 * y2 + z2b
        z2b = hp2.b2 * y - hp2.a2 * y2
        const absX = Math.abs(x)
        const absY = Math.abs(y2)
        lfeSumSq += x * x
        hpSumSq += y2 * y2
        if (absX > lfePeak) lfePeak = absX
        if (absY > hpPeak) hpPeak = absY
        if (absX >= 0.999) clipped += 1
        dcSum += x
        winLfeSumSq += x * x
        winHpSumSq += y2 * y2
        if (absX > winLfePeak) winLfePeak = absX
        if (absY > winHpPeak) winHpPeak = absY
        winFrames += 1
        if (winFrames >= framesPerWindow) finalizeWindow()

        const globalFrame = framePos + f
        if (globalFrame < corrLimitFrames && globalFrame % corrStride === 0) {
          for (let ch = 0; ch < channels; ch += 1) {
            if (excluded.has(ch)) continue
            const idx = corrIndex.get(ch)
            const other = sampleAt(buffer, frameOffset + ch * bytesPerSample, bitsPerSample)
            corr.n[idx] += 1
            corr.sx[idx] += x
            corr.sy[idx] += other
            corr.sxx[idx] += x * x
            corr.syy[idx] += other * other
            corr.sxy[idx] += x * other
          }
        }
      }
      framePos += gotFrames
    }
  } finally {
    await handle.close()
  }
  finalizeWindow()
  if (current) segments.push(current)

  const analyzedFrames = totalFrames
  const lfeRms = Math.sqrt(lfeSumSq / Math.max(1, analyzedFrames))
  const hpRms = Math.sqrt(hpSumSq / Math.max(1, analyzedFrames))
  const lfeRmsDb = toDb(lfeRms)
  const hpRmsDb = toDb(hpRms)
  const ratioDb = lfeRms > 0 ? toDb(hpRms / lfeRms) : -Infinity
  const dcOffset = dcSum / Math.max(1, analyzedFrames)

  let maxCorrelation = null
  for (let i = 0; i < corrChannels.length; i += 1) {
    const n = corr.n[i]
    if (n < 1000) continue
    const denom = Math.sqrt((n * corr.sxx[i] - corr.sx[i] * corr.sx[i]) * (n * corr.syy[i] - corr.sy[i] * corr.sy[i]))
    if (!(denom > 0)) continue
    const r = (n * corr.sxy[i] - corr.sx[i] * corr.sy[i]) / denom
    if (!Number.isFinite(r)) continue
    if (!maxCorrelation || Math.abs(r) > Math.abs(maxCorrelation.r)) {
      maxCorrelation = { channelIndex: corrChannels[i], channelNumber: corrChannels[i] + 1, r: round(r, 3) }
    }
  }

  const failed = segments.some(segment => segment.severity === 'fail')
  const warned = segments.some(segment => segment.severity === 'warn')
  let status = 'pass'
  if (analyzedFrames === 0) status = 'unknown'
  else if (lfeRmsDb <= limits.silentLfeDbfs) status = 'pass'
  else if (failed) status = 'fail'
  else if (warned) status = 'warn'

  const cleanSegments = segments
    .map(segment => ({
      channelIndex: segment.channelIndex,
      startSec: round(segment.startSec, 3),
      endSec: round(segment.endSec, 3),
      startFrame: segment.startFrame,
      endFrame: segment.endFrame,
      durationSec: round(segment.endSec - segment.startSec, 3),
      hpRmsDbfs: round(segment.hpRmsDbfs),
      ratioDb: round(segment.ratioDb),
      hpPeakDbfs: round(segment.hpPeakDbfs),
      severity: segment.severity,
      windows: segment.windows,
    }))
    .sort((a, b) => {
      if (a.severity !== b.severity) return a.severity === 'fail' ? -1 : 1
      return a.startSec - b.startSec
    })
  maxStoredSegments = Math.min(cleanSegments.length, 50)
  const returnedSegments = cleanSegments.slice(0, maxStoredSegments).sort((a, b) => a.startSec - b.startSec)

  return {
    status,
    channelIndex,
    cutoffHz,
    windowMs,
    thresholds: { ...limits, cutoffHz },
    metrics: {
      duration: round(header.duration, 3),
      frames: analyzedFrames,
      lfeRmsDbfs: round(lfeRmsDb),
      lfePeakDbfs: round(toDb(lfePeak)),
      hpRmsDbfs: round(hpRmsDb),
      hpPeakDbfs: round(toDb(hpPeak)),
      ratioDb: round(ratioDb),
      dcOffset: round(dcOffset, 6),
      clippedSamples: clipped,
      silent: lfeRmsDb <= limits.silentLfeDbfs,
      maxCorrelation,
    },
    segments: returnedSegments,
    segmentCount: segments.length,
    riskyWindows,
    totalWindows,
    segmentsTruncated: segments.length > returnedSegments.length,
  }
}

/** Quickly check whether a WAV data chunk contains any non-zero sample. */
export async function audioHasSignal(filePath, header) {
  const handle = await open(filePath, 'r')
  try {
    const chunkSize = 1024 * 1024
    const buf = Buffer.allocUnsafe(chunkSize)
    let pos = 0
    while (pos < header.dataSize) {
      const want = Math.min(chunkSize, header.dataSize - pos)
      const { bytesRead } = await handle.read(buf, 0, want, header.dataOffset + pos)
      if (bytesRead <= 0) break
      for (let i = 0; i < bytesRead; i += 1) if (buf[i] !== 0) return true
      pos += bytesRead
    }
    return false
  } finally {
    await handle.close()
  }
}

/** Extract one channel's PCM segment into a standalone mono WAV file. */
export async function extractChannelSnippet({ filePath, header, channelIndex, startSec, endSec, outputPath }) {
  const { sampleRate, channels, blockAlign, bitsPerSample, formatCode } = header.fmt
  if (formatCode !== 1 || ![16, 24, 32].includes(bitsPerSample)) {
    throw new Error('仅支持 16/24/32-bit PCM WAV 片段导出')
  }
  if (!Number.isInteger(channelIndex) || channelIndex < 0 || channelIndex >= channels) throw new Error('声道索引超出范围')
  const startFrame = Math.max(0, Math.floor(startSec * sampleRate))
  const endFrame = Math.min(header.frames, Math.ceil(endSec * sampleRate))
  const frameCount = endFrame - startFrame
  if (!(frameCount > 0)) throw new Error('试听片段时间范围无效')
  const bytesPerSample = bitsPerSample / 8
  const dataBytes = frameCount * bytesPerSample
  const handle = await open(filePath, 'r')
  try {
    const source = Buffer.allocUnsafe(frameCount * blockAlign)
    const { bytesRead } = await handle.read(source, 0, source.length, header.dataOffset + startFrame * blockAlign)
    const gotFrames = Math.floor(bytesRead / blockAlign)
    const pcm = Buffer.alloc(gotFrames * bytesPerSample)
    for (let f = 0; f < gotFrames; f += 1) {
      const from = f * blockAlign + channelIndex * bytesPerSample
      const to = f * bytesPerSample
      source.copy(pcm, to, from, from + bytesPerSample)
    }
    const headerBuf = Buffer.alloc(44)
    headerBuf.write('RIFF', 0, 4, 'latin1')
    headerBuf.writeUInt32LE(36 + pcm.length, 4)
    headerBuf.write('WAVE', 8, 4, 'latin1')
    headerBuf.write('fmt ', 12, 4, 'latin1')
    headerBuf.writeUInt32LE(16, 16)
    headerBuf.writeUInt16LE(1, 20)
    headerBuf.writeUInt16LE(1, 22)
    headerBuf.writeUInt32LE(sampleRate, 24)
    headerBuf.writeUInt32LE(sampleRate * bytesPerSample, 28)
    headerBuf.writeUInt16LE(bytesPerSample, 32)
    headerBuf.writeUInt16LE(bitsPerSample, 34)
    headerBuf.write('data', 36, 4, 'latin1')
    headerBuf.writeUInt32LE(pcm.length, 40)
    await writeFile(outputPath, Buffer.concat([headerBuf, pcm]))
    return { outputPath, frames: gotFrames, durationSec: gotFrames / sampleRate, sampleRate, bitsPerSample }
  } finally {
    await handle.close()
  }
}
