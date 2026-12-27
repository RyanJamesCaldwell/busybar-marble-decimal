import { hours, tens, ones } from './movement.ts'
import { digits } from './front.ts'
import type { Clock } from './clock.ts'
export type Plate = {
  id: string
  type: 'image'
  display: 'back'
  x: number
  y: number
  z_index: number
  path: string
}

// The live register, including the LIVE mark, stays put during a demonstration.
export function back(c: Clock) {
  const out: Plate[] = []
  function add(file: string, x: number, y: number, z = 1) {
    out.push({
      id: 'b' + out.length,
      type: 'image',
      display: 'back',
      x,
      y,
      z_index: z,
      path: 'images/' + file + '.png',
    })
  }
  add('plate', 0, 0, 0)
  const t = digits(c.live, c.half)
  for (let i = 0; i < 5; i++)
    if (i !== 2) add('n' + (t[i] === '-' ? 10 : t[i]), 4 + i * 26 - (i > 2 ? 12 : 0), 16)
  add('unit' + (c.live < 0 ? '-' : c.half ? (c.live >= 720 ? 'pm' : 'am') : '24h'), 123, 16)
  if (c.guide || c.live < 0) add(c.demo ? 'help1' : 'help0', 0, 49)
  else if (c.demo) {
    add('demo', 0, 49)
    const d = digits(c.shown, c.half)
    for (let i = 0; i < 5; i++) add('small' + (i === 2 ? 'c' : d[i]), 38 + i * 7, 54, 2)
  } else {
    add('r0-' + ones(c.live), 0, 49)
    add('r1-' + tens(c.live), 48, 49)
    add('r2-' + hours(c.live), 94, 49)
  }
  return out
}
