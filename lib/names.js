// Shared, deliberately conservative filename matching for companion files.
// Token-based matching tolerates different placement of delivery labels such as
// ADM / EC3 (e.g. "Song_FINAL_261216_ADM.wav" vs "Song_FINAL_EC3_261216.mp4").
const NOISE_TOKENS = new Set([
  'adm', 'ec3', 'master', 'mastered', 'binaural', 'stereo', 'reference', 'ref',
  '2ch', '立体声', '参考', '环绕声', '全景声', 'atmos',
])

function basenameNoExt(filePath) {
  const name = String(filePath).split('/').pop() || String(filePath)
  const dot = name.lastIndexOf('.')
  return dot > 0 ? name.slice(0, dot) : name
}

/** Normalise a filename stem to an order-preserving token key. */
export function stemKey(stemOrPath) {
  const stem = basenameNoExt(stemOrPath)
  const normalized = stem.normalize('NFKC').toLowerCase().replace(/2\.0/g, '2ch')
  const tokens = normalized.split(/[\s._\-()\[\]【】]+/u).filter(Boolean)
  const kept = tokens.filter(token => !NOISE_TOKENS.has(token))
  return (kept.length > 0 ? kept : tokens).join('|')
}

/** A stereo/binaural render is not a valid multichannel loudness reference. */
export function isStereoOrBinauralName(name) {
  return /binaural|stereo|2ch|2\.0|立体声|双耳/i.test(basenameNoExt(name))
}

export function isBinauralName(name) {
  return /binaural|双耳/i.test(basenameNoExt(name))
}

export function isLikelyMultichannelRenderName(name) {
  return !isStereoOrBinauralName(name) && /ec3|atmos|render|5\.1|7\.1|surround|环绕|全景/i.test(basenameNoExt(name))
}

export { basenameNoExt }
