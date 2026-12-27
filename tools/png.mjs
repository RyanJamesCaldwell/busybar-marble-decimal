import { PNG } from 'pngjs'
import { readFileSync, writeFileSync } from 'node:fs'
export const read = (path) => PNG.sync.read(readFileSync(path))
export const write = (path, png, gray = false) =>
  writeFileSync(path, PNG.sync.write(png, gray ? { colorType: 0 } : {}))
export function blank(width, height, rgb = 0) {
  const p = new PNG({ width, height })
  for (let i = 0; i < p.data.length; i += 4) p.data.writeUInt32BE(rgb * 256 + 255, i)
  return p
}
export function pixels(src, width, height, colors) {
  const p = blank(width, height)
  for (let i = 0; i < width * height; i++)
    p.data.writeUInt32BE(parseInt(colors[src[i]], 16) * 256 + 255, i * 4)
  return p
}
export function paste(dest, p, x, y, scale = 1) {
  for (let j = 0; j < p.height * scale; j++)
    for (let i = 0; i < p.width * scale; i++)
      dest.data.writeUInt32BE(
        p.data.readUInt32BE((Math.floor(j / scale) * p.width + Math.floor(i / scale)) * 4),
        4 * ((j + y) * dest.width + i + x),
      )
  return dest
}
export const zoom = (p, n) => paste(blank(p.width * n, p.height * n), p, 0, 0, n)
