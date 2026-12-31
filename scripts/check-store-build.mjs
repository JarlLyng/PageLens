// Checks the store build in dist-store/ before it is zipped (npm run
// package:store, and so the publish workflow too). Fails the build when:
//
// - the manifest asks for `debugger`: the store build must not (deep scan is
//   left out of it, and the permission means a slower review);
// - the Safari build has a background script: Safari on iPhone doesn't start it
//   again after Safari has been closed, so the popup does the work there;
// - an icon the manifest names is missing or is not the size it claims;
// - the 128 px icon has artwork in its outer 16 px. Chrome asks for the
//   artwork in the middle 96 with transparent padding around it (#137,
//   developer.chrome.com/docs/webstore/images).
//
// Dependency-free: reads the PNGs with node:zlib.

import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { inflateSync } from 'node:zlib'

// A folder can be passed to check another build: node scripts/check-store-build.mjs <dir>
const DIR = resolve(
  process.argv[2] ?? resolve(import.meta.dirname, '..', 'dist-store'),
)
const PADDING_128 = 16

const problems = []
const manifest = JSON.parse(readFileSync(resolve(DIR, 'manifest.json'), 'utf8'))

if (manifest.permissions?.includes('debugger')) {
  problems.push('manifest.json asks for the debugger permission.')
}

if (manifest.browser_specific_settings?.safari && manifest.background) {
  problems.push('manifest.json has a background script in the Safari build.')
}

/** Width, height and RGBA rows of an 8-bit, non-interlaced PNG. */
function readPng(path) {
  const buf = readFileSync(path)
  let pos = 8
  let width, height, colorType, bitDepth, interlace
  const idat = []
  while (pos < buf.length) {
    const len = buf.readUInt32BE(pos)
    const type = buf.toString('ascii', pos + 4, pos + 8)
    const data = buf.subarray(pos + 8, pos + 8 + len)
    if (type === 'IHDR') {
      width = data.readUInt32BE(0)
      height = data.readUInt32BE(4)
      bitDepth = data[8]
      colorType = data[9]
      interlace = data[12]
    } else if (type === 'IDAT') {
      idat.push(data)
    }
    pos += 12 + len
  }
  const channels = { 6: 4, 2: 3, 4: 2, 0: 1 }[colorType]
  if (bitDepth !== 8 || interlace !== 0 || !channels) {
    return { width, height, alphaAt: null }
  }
  const raw = inflateSync(Buffer.concat(idat))
  const stride = width * channels
  const pixels = Buffer.alloc(height * stride)
  for (let y = 0; y < height; y++) {
    const filter = raw[y * (stride + 1)]
    const line = raw.subarray(y * (stride + 1) + 1, (y + 1) * (stride + 1))
    for (let x = 0; x < stride; x++) {
      const a = x >= channels ? pixels[y * stride + x - channels] : 0
      const b = y > 0 ? pixels[(y - 1) * stride + x] : 0
      const c =
        x >= channels && y > 0 ? pixels[(y - 1) * stride + x - channels] : 0
      const p = a + b - c
      const pa = Math.abs(p - a)
      const pb = Math.abs(p - b)
      const pc = Math.abs(p - c)
      const paeth = pa <= pb && pa <= pc ? a : pb <= pc ? b : c
      const predictor = [0, a, b, (a + b) >> 1, paeth][filter]
      pixels[y * stride + x] = (line[x] + predictor) & 0xff
    }
  }
  const hasAlpha = colorType === 6 || colorType === 4
  return {
    width,
    height,
    alphaAt: (x, y) =>
      hasAlpha ? pixels[y * stride + x * channels + channels - 1] : 255,
  }
}

for (const [size, file] of Object.entries(manifest.icons ?? {})) {
  let png
  try {
    png = readPng(resolve(DIR, file))
  } catch {
    problems.push(`${file} (named for ${size} px) is missing or unreadable.`)
    continue
  }
  if (png.width !== Number(size) || png.height !== Number(size)) {
    problems.push(`${file} is ${png.width}×${png.height}, not ${size}×${size}.`)
  }
  if (Number(size) === 128) {
    if (!png.alphaAt) {
      problems.push(`${file}: not an 8-bit PNG this check can read.`)
      continue
    }
    let opaque = 0
    for (let y = 0; y < 128; y++) {
      for (let x = 0; x < 128; x++) {
        const inside =
          x >= PADDING_128 &&
          x < 128 - PADDING_128 &&
          y >= PADDING_128 &&
          y < 128 - PADDING_128
        if (!inside && png.alphaAt(x, y) > 0) opaque++
      }
    }
    if (opaque > 0) {
      problems.push(
        `${file} has ${opaque} visible pixels in its outer ${PADDING_128} px; ` +
          `Chrome asks for the artwork in the middle 96.`,
      )
    }
  }
}

if (problems.length) {
  console.error('Store build check failed:')
  for (const p of problems) console.error(`  - ${p}`)
  process.exit(1)
}
console.log('Store build check: no debugger permission, icons as Chrome asks.')
