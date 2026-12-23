import { getStatus, demux, mux, pickPath, openLocation } from './lib/dolby.js'
import { runPreflight, auditionLfeSnippet, savePreflightReport } from './lib/preflight.js'
import { createLfeFixPreview } from './lib/lfe-fix.js'
import { runAlbumPreflight, saveAlbumReport } from './lib/album.js'

export const name = 'dolby-demux-mux'
export const inject = ['webServer', 'connection', 'tools']

const PREFIX = '/api/dolby-demux-mux'
const MAX_BODY = 256 * 1024

class HttpError extends Error {
  constructor(status, message) {
    super(message)
    this.status = status
  }
}

function sendJson(res, status, payload) {
  res.statusCode = status
  res.setHeader('content-type', 'application/json; charset=utf-8')
  res.setHeader('cache-control', 'no-store')
  res.end(JSON.stringify(payload))
}

async function readBody(req) {
  const chunks = []
  let size = 0
  for await (const chunk of req) {
    size += chunk.length
    if (size > MAX_BODY) {
      req.resume()
      return null
    }
    chunks.push(chunk)
  }
  return Buffer.concat(chunks, size).toString('utf8')
}

function jsonRoute(ctx, method, handler) {
  // DSH 0.3+ performs HTTP route admission in ctx.webServer using the route's
  // auth policy (required by default) and removed connection.requestRejection().
  // Older DSH releases still need that helper, so call it only when present.
  return async (req, res) => {
    if (typeof ctx.connection?.requestRejection === 'function') {
      const rejection = ctx.connection.requestRejection(req)
      if (rejection !== undefined) {
        res.statusCode = rejection
        res.end()
        return
      }
    }
    if (req.method !== method) {
      res.statusCode = 405
      res.setHeader('allow', method)
      res.end()
      return
    }
    try {
      let body
      if (method === 'POST') {
        const essence = String(req.headers['content-type'] || '').split(';', 1)[0].trim().toLowerCase()
        if (essence !== 'application/json') {
          throw new HttpError(415, 'content-type 必须是 application/json')
        }
        const text = await readBody(req)
        if (text === null) throw new HttpError(413, '请求体过大')
        try {
          body = JSON.parse(text)
        } catch {
          throw new HttpError(400, '请求体不是合法 JSON')
        }
        if (typeof body !== 'object' || body === null || Array.isArray(body)) {
          throw new HttpError(400, '请求体必须是 JSON 对象')
        }
      }
      const payload = await handler(body, req)
      sendJson(res, 200, payload)
    } catch (error) {
      const status = error instanceof HttpError ? error.status : 400
      sendJson(res, status, {
        ok: false,
        error: error instanceof Error ? error.message : String(error),
      })
    }
  }
}

const tool = {
  name: 'dolby_mp4',
  description:
    'Split an MP4 (for example a Dolby Renderer export made from ADM) into its elementary streams, or mux an elementary H.264/H.265 video with ordered audio tracks (EC3/AAC) into an MP4 using bundled mp4demuxer / mp4muxer binaries from the open-source projects DolbyLaboratories/dlb_mp4base and DolbyLaboratories/dlb_mp4demux. The audio track order in the output MP4 follows the audios array order. The frame_rate is required for mux to keep the video duration correct; use the fps reported by demux.',
  parameters: {
    type: 'object',
    properties: {
      action: {
        type: 'string',
        enum: ['status', 'demux', 'mux'],
        description: 'status checks the bundled Dolby tools; demux splits an MP4; mux combines a video elementary stream and ordered audio tracks.',
      },
      input: { type: 'string', description: 'Absolute path to the source MP4 file (demux).' },
      output_folder: {
        type: 'string',
        description: 'Absolute path to the folder receiving the extracted tracks, named after the source MP4 with only the extension changed, e.g. source.ec3 / source.h264 (demux).',
      },
      video: { type: 'string', description: 'Absolute path to the H.264/H.265 elementary stream (mux).' },
      audios: {
        type: 'array',
        description: 'Audio tracks in the desired output order. Example: [{codec:"aac",path:"/abs/ref.aac"},{codec:"ec3",path:"/abs/out_1.ec3"}].',
        items: {
          type: 'object',
          properties: {
            codec: { type: 'string', enum: ['aac', 'ec3'], description: 'Audio codec of this track.' },
            path: { type: 'string', description: 'Absolute path to the .aac/.adts or .ec3 elementary stream.' },
          },
          required: ['codec', 'path'],
          additionalProperties: false,
        },
      },
      output: { type: 'string', description: 'Absolute path to the output .mp4 file (mux).' },
      frame_rate: { type: 'string', description: 'Source video frame rate such as "24", "25", "29.97", or "30000/1001". Required for mux.' },
      overwrite: { type: 'boolean', description: 'Overwrite the output MP4 if it already exists (default false).' },
    },
    required: ['action'],
    additionalProperties: false,
  },
  output: {
    schema: { type: 'object', additionalProperties: true },
    render: (_args, value) => [
      { type: 'text', text: typeof value === 'string' ? value : JSON.stringify(value, null, 2) },
    ],
  },
  async execute(args) {
    const action = args?.action
    if (action === 'status') return getStatus()
    if (action === 'demux') {
      return demux({ input: args.input, outputFolder: args.output_folder })
    }
    if (action === 'mux') {
      return mux({
        video: args.video,
        audios: args.audios,
        output: args.output,
        frameRate: args.frame_rate,
        overwrite: Boolean(args.overwrite),
      })
    }
    throw new Error('action 必须是 status、demux 或 mux')
  },
}

const preflightTool = {
  name: 'dolby_adm_qc',
  description:
    'Run a local Apple Music delivery preflight on an ADM BWF master (Apple Music Style Guide §10 / Immersive Audio Source Profile): checks 24-bit LPCM / 48-96 kHz, ADM axml/chna, LFE full-frequency content with time segments, loudness and true peak (ffmpeg ebur128 when available; for Object-based ADMs it uses a same-folder rendered companion or the optional loudness_ref, never a sum of raw ADM tracks), and stereo-reference duration sync. Returns structured checks plus a Chinese text report. This is an advisory pre-check, not Apple official QC.',
  parameters: {
    type: 'object',
    properties: {
      adm: { type: 'string', description: 'Absolute path to the ADM BWF (.wav) file to preflight.' },
      stereo: { type: 'string', description: 'Optional absolute path to the 2.0 stereo reference WAV for duration/sync checks.' },
      loudness_ref: {
        type: 'string',
        description: 'Optional absolute path to a rendered reference (MP4/MOV/M4A/WAV/EC3) used to measure loudness/true peak when the ADM contains Objects or has a non-standard layout.',
      },
      cutoff_hz: {
        type: 'number',
        description: 'LFE high-frequency detector cutoff in Hz (default 300, range 40-1000). Lower is stricter but more sensitive to low-pass filter leakage.',
      },
    },
    required: ['adm'],
    additionalProperties: false,
  },
  output: {
    schema: { type: 'object', additionalProperties: true },
    render: (_args, value) => [
      { type: 'text', text: typeof value === 'string' ? value : JSON.stringify(value, null, 2) },
    ],
  },
  async execute(args) {
    return runPreflight({ adm: args.adm, stereo: args.stereo, cutoffHz: args.cutoff_hz, loudnessRef: args.loudness_ref })
  },
}

const lfeFixTool = {
  name: 'dolby_lfe_fix',
  description:
    'Create a non-destructive LFE low-pass preview copy of an ADM BWF file (public Dolby Support guidance starting point: 20 Hz high-pass + 120 Hz low-pass). Preserves all non-LFE channels and ADM metadata chunks, writes <source>_LFE_FIXED.wav beside the source, never overwrites the original, and reports before/after LFE pre-check status. This is a preview assistant; validate the result in the DAW and against Apple official QC.',
  parameters: {
    type: 'object',
    properties: {
      adm: { type: 'string', description: 'Absolute path to the ADM BWF (.wav) file.' },
      lowpass_hz: { type: 'number', description: 'LFE low-pass cutoff in Hz, default 120, range 60-300.' },
      highpass_hz: { type: 'number', description: 'LFE high-pass cutoff in Hz, default 20, range 0-80 (0 disables).' },
      check_cutoff_hz: { type: 'number', description: 'High-frequency detector cutoff used for before/after LFE checks, default 300, range 40-1000.' },
    },
    required: ['adm'],
    additionalProperties: false,
  },
  output: {
    schema: { type: 'object', additionalProperties: true },
    render: (_args, value) => [
      { type: 'text', text: typeof value === 'string' ? value : JSON.stringify(value, null, 2) },
    ],
  },
  async execute(args) {
    return createLfeFixPreview({
      adm: args.adm,
      lowpassHz: args.lowpass_hz,
      highpassHz: args.highpass_hz,
      checkCutoffHz: args.check_cutoff_hz,
    })
  },
}

const albumTool = {
  name: 'dolby_album_qc',
  description:
    'Scan an album folder for ADM BWF files, pair 2.0 stereo reference WAVs by filename tokens in the same directory (ignoring ADM/EC3/2CH/mastered placement differences; binaural files excluded), auto-detect rendered companions for loudness/true peak, and run the Apple Music delivery preflight for every track. Returns an album summary, album-level consistency checks, per-track issues, and a Chinese album report. Advisory pre-check, not Apple official QC.',
  parameters: {
    type: 'object',
    properties: {
      folder: { type: 'string', description: 'Absolute path to the album folder to scan (recursive up to 4 levels).' },
      cutoff_hz: { type: 'number', description: 'LFE high-frequency detector cutoff in Hz, default 300, range 40-1000.' },
    },
    required: ['folder'],
    additionalProperties: false,
  },
  output: {
    schema: { type: 'object', additionalProperties: true },
    render: (_args, value) => [
      { type: 'text', text: typeof value === 'string' ? value : JSON.stringify(value, null, 2) },
    ],
  },
  async execute(args) {
    return runAlbumPreflight({ folder: args.folder, cutoffHz: args.cutoff_hz })
  },
}

export function apply(ctx) {
  const registerRoute = (route, label, handler) => {
    ctx.effect(
      () => ctx.webServer.register({ kind: 'exact', path: `${PREFIX}/${route}`, handler }),
      `dolby-demux-mux: ${label}`,
    )
  }

  registerRoute('status', 'GET status', jsonRoute(ctx, 'GET', async () => getStatus()))
  registerRoute('demux', 'POST demux', jsonRoute(ctx, 'POST', async body => demux({
    input: body.input,
    outputFolder: body.outputFolder,
  })))
  registerRoute('mux', 'POST mux', jsonRoute(ctx, 'POST', async body => mux({
    video: body.video,
    audios: body.audios,
    output: body.output,
    frameRate: body.frameRate,
    overwrite: Boolean(body.overwrite),
  })))
  registerRoute('pick', 'POST pick', jsonRoute(ctx, 'POST', async body => {
    const picked = await pickPath({ kind: body.kind, title: body.title, defaultName: body.defaultName })
    if (picked.cancelled) return { ok: true, cancelled: true }
    return { ok: true, path: picked.path }
  }))
  registerRoute('open', 'POST open', jsonRoute(ctx, 'POST', async body => {
    await openLocation({ path: body.path })
    return { ok: true }
  }))
  registerRoute('preflight', 'POST preflight', jsonRoute(ctx, 'POST', async body => runPreflight({
    adm: body.adm,
    stereo: body.stereo,
    cutoffHz: body.cutoffHz,
    loudnessRef: body.loudnessRef,
  })))
  registerRoute('audition', 'POST audition', jsonRoute(ctx, 'POST', async body => auditionLfeSnippet({
    path: body.path,
    channelIndex: body.channelIndex,
    startSec: body.startSec,
    endSec: body.endSec,
  })))
  registerRoute('save-report', 'POST save-report', jsonRoute(ctx, 'POST', async body => savePreflightReport({
    adm: body.adm,
    report: body.report,
  })))
  registerRoute('lfe-fix', 'POST lfe-fix', jsonRoute(ctx, 'POST', async body => createLfeFixPreview({
    adm: body.adm,
    lowpassHz: body.lowpassHz,
    highpassHz: body.highpassHz,
    checkCutoffHz: body.checkCutoffHz,
  })))
  registerRoute('batch-preflight', 'POST batch-preflight', jsonRoute(ctx, 'POST', async body => runAlbumPreflight({
    folder: body.folder,
    cutoffHz: body.cutoffHz,
  })))
  registerRoute('save-album-report', 'POST save-album-report', jsonRoute(ctx, 'POST', async body => saveAlbumReport({
    folder: body.folder,
    report: body.report,
  })))

  ctx.effect(() => ctx.tools.register(tool), 'dolby-demux-mux: agent tool')
  ctx.effect(() => ctx.tools.register(preflightTool), 'dolby-demux-mux: ADM QC tool')
  ctx.effect(() => ctx.tools.register(lfeFixTool), 'dolby-demux-mux: LFE fix tool')
  ctx.effect(() => ctx.tools.register(albumTool), 'dolby-demux-mux: album QC tool')
}
