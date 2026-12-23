import { open } from 'node:fs/promises'

/** Read one ISO-BMFF box header from a buffer slice. */
function readBoxHeader(buf, offset, end) {
  if (offset + 8 > end) return null
  let size = buf.readUInt32BE(offset)
  const type = buf.toString('latin1', offset + 4, offset + 8)
  let header = 8
  if (size === 1) {
    if (offset + 16 > end) return null
    size = Number(buf.readBigUInt64BE(offset + 8))
    header = 16
  } else if (size === 0) {
    size = end - offset
  }
  if (!Number.isFinite(size) || size < header) return null
  return {
    type,
    size,
    header,
    start: offset,
    bodyStart: offset + header,
    end: Math.min(offset + size, end),
  }
}

function* boxes(buf, start = 0, end = buf.length) {
  let offset = start
  while (offset + 8 <= end) {
    const box = readBoxHeader(buf, offset, end)
    if (!box) break
    yield box
    offset = box.end
    if (box.size <= 0) break
  }
}

function findBox(buf, type, start = 0, end = buf.length) {
  for (const box of boxes(buf, start, end)) {
    if (box.type === type) return box
  }
  return null
}

async function readMoov(filePath) {
  const handle = await open(filePath, 'r')
  try {
    const st = await handle.stat()
    const fileSize = st.size
    if (fileSize < 8) throw new Error('文件太小，不是有效的 MP4')
    const head = Buffer.alloc(16)
    let offset = 0
    while (offset + 8 <= fileSize) {
      const { bytesRead } = await handle.read(head, 0, 16, offset)
      if (bytesRead < 8) break
      let boxSize = head.readUInt32BE(0)
      const type = head.toString('latin1', 4, 8)
      let header = 8
      if (boxSize === 1) {
        if (bytesRead < 16) throw new Error('MP4 box 头部不完整')
        boxSize = Number(head.readBigUInt64BE(8))
        header = 16
      } else if (boxSize === 0) {
        boxSize = fileSize - offset
      }
      if (!Number.isFinite(boxSize) || boxSize < header) break
      if (type === 'moov') {
        if (boxSize > 128 * 1024 * 1024) throw new Error('MP4 moov 过大，无法解析')
        const body = Buffer.alloc(boxSize - header)
        if (body.length > 0) await handle.read(body, 0, body.length, offset + header)
        return body
      }
      offset += boxSize
    }
    throw new Error('未找到 moov box（可能不是标准 MP4）')
  } finally {
    await handle.close()
  }
}

function parseHdlr(buf, box) {
  if (box.bodyStart + 12 > box.end) return null
  return buf.toString('latin1', box.bodyStart + 8, box.bodyStart + 12)
}

function parseMdhd(buf, box) {
  const p = box.bodyStart
  if (p + 4 > box.end) return null
  const version = buf[p]
  if (version === 0) {
    if (p + 24 > box.end) return null
    return { timescale: buf.readUInt32BE(p + 12), duration: buf.readUInt32BE(p + 16) }
  }
  if (p + 36 > box.end) return null
  return myReadMdhdV1(buf, p)
}

function myReadMdhdV1(buf, p) {
  return {
    timescale: buf.readUInt32BE(p + 20),
    duration: Number(buf.readBigUInt64BE(p + 24)),
  }
}

function parseStsdCodec(buf, box) {
  const p = box.bodyStart
  if (p + 16 > box.end) return null
  const entryCount = buf.readUInt32BE(p + 4)
  if (entryCount < 1) return null
  return buf.toString('latin1', p + 12, p + 16)
}

function parseStts(buf, box) {
  const p = box.bodyStart
  if (p + 8 > box.end) return { count: 0, delta: 0 }
  const entryCount = buf.readUInt32BE(p + 4)
  let count = 0
  let delta = 0
  for (let i = 0; i < entryCount; i += 1) {
    const e = p + 8 + i * 8
    if (e + 8 > box.end) break
    const sampleCount = buf.readUInt32BE(e)
    const sampleDelta = buf.readUInt32BE(e + 4)
    count += sampleCount
    delta += sampleCount * sampleDelta
  }
  return { count, delta }
}

function codecInfo(fourcc) {
  const f = (fourcc ?? '').trim()
  switch (f) {
    case 'avc1':
    case 'avc3':
      return { fourcc: f, label: 'H.264' }
    case 'hvc1':
    case 'hev1':
      return { fourcc: f, label: 'H.265' }
    case 'ec-3':
      return { fourcc: f, label: 'EC3 (E-AC-3)' }
    case 'ac-3':
      return { fourcc: f, label: 'AC-3' }
    case 'mp4a':
      return { fourcc: f, label: 'AAC' }
    case 'ac-4':
      return { fourcc: f, label: 'AC-4' }
    case 'dvh1':
    case 'dvhe':
      return { fourcc: f, label: 'Dolby Vision' }
    default:
      return { fourcc: f, label: f || '未知' }
  }
}

const COMMON_FRAME_RATES = [
  { num: 24000, den: 1001, label: '23.976' },
  { num: 24, den: 1, label: '24' },
  { num: 25, den: 1, label: '25' },
  { num: 30000, den: 1001, label: '29.97' },
  { num: 30, den: 1, label: '30' },
  { num: 48, den: 1, label: '48' },
  { num: 50, den: 1, label: '50' },
  { num: 60000, den: 1001, label: '59.94' },
  { num: 60, den: 1, label: '60' },
]

function frameRateInfo(fps) {
  for (const rate of COMMON_FRAME_RATES) {
    if (Math.abs(fps - rate.num / rate.den) < 0.02) {
      return {
        value: rate.den === 1 ? String(rate.num) : `${rate.num}/${rate.den}`,
        label: rate.label,
        fps: rate.num / rate.den,
      }
    }
  }
  const rounded = Number(fps.toFixed(3))
  return { value: String(rounded), label: String(rounded), fps: rounded }
}

/**
 * Parse an unfragmented MP4's moov metadata: tracks, codecs and video frame rate.
 * Returns null-friendly fields on unsupported structures so callers can degrade gracefully.
 */
export async function parseMp4(filePath) {
  const moov = await readMoov(filePath)
  const tracks = []
  let index = 0
  for (const trak of boxes(moov)) {
    if (trak.type !== 'trak') continue
    index += 1
    const mdia = findBox(moov, 'mdia', trak.bodyStart, trak.end)
    if (!mdia) continue
    const hdlr = findBox(moov, 'hdlr', mdia.bodyStart, mdia.end)
    const mdhd = findBox(moov, 'mdhd', mdia.bodyStart, mdia.end)
    const minf = findBox(moov, 'minf', mdia.bodyStart, mdia.end)
    const stbl = minf ? findBox(moov, 'stbl', minf.bodyStart, minf.end) : null
    const stsd = stbl ? findBox(moov, 'stsd', stbl.bodyStart, stbl.end) : null
    const stts = stbl ? findBox(moov, 'stts', stbl.bodyStart, stbl.end) : null
    const tkhd = findBox(moov, 'tkhd', trak.bodyStart, trak.end)
    const handler = hdlr ? parseHdlr(moov, hdlr) : null
    const timing = mdhd ? parseMdhd(moov, mdhd) : null
    const sample = stts ? parseStts(moov, stts) : { count: 0, delta: 0 }
    const fourcc = stsd ? parseStsdCodec(moov, stsd) : null
    const kind = handler === 'vide' ? 'video' : handler === 'soun' ? 'audio' : 'other'
    const info = codecInfo(fourcc)
    let fps = null
    let frameRate = null
    if (kind === 'video' && timing?.timescale && sample.count > 0 && sample.delta > 0) {
      fps = (sample.count * timing.timescale) / sample.delta
      if (!Number.isFinite(fps) || fps <= 0 || fps > 240) fps = null
      if (fps) frameRate = frameRateInfo(fps)
    }
    let width = null
    let height = null
    if (kind === 'video' && tkhd && tkhd.end - tkhd.bodyStart >= 8) {
      const w = moov.readUInt32BE(tkhd.end - 8) / 65536
      const h = moov.readUInt32BE(tkhd.end - 4) / 65536
      if (w > 0 && h > 0) {
        width = w
        height = h
      }
    }
    const duration = timing?.timescale ? timing.duration / timing.timescale : null
    tracks.push({
      index,
      kind,
      handler,
      codec: info.label,
      codecLabel: info.label,
      codecFourcc: info.fourcc,
      timescale: timing?.timescale ?? null,
      duration,
      sampleCount: sample.count,
      fps,
      frameRate,
      width,
      height,
    })
  }
  const videoTrack = tracks.find(track => track.kind === 'video' && track.frameRate)
  let duration = 0
  for (const track of tracks) {
    if (typeof track.duration === 'number' && track.duration > duration) duration = track.duration
  }
  return {
    tracks,
    videoFps: videoTrack?.frameRate ?? null,
    duration: duration > 0 ? duration : null,
  }
}
