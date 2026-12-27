import { bed, gate, socket, type Pose } from './movement.ts'
// Indices 1–5 are the blued-steel chassis, 6–13 copper and brass,
// 14–19 steel, 21 ivory, 22–26 sea glass and 27–31 honey glass.
export const ink = [
  '030609',
  '090f18',
  '101c29',
  '1b2a39',
  '304356',
  '53697a',
  '261a18',
  '43271d',
  '713f27',
  'a05d31',
  'c18344',
  'ebbc73',
  'ffe6b1',
  '744631',
  '203958',
  '315787',
  '558ac1',
  '89bde5',
  'c5e4ee',
  'fffbee',
  '87a1b6',
  'f9d69a',
  '15394b',
  '286278',
  '409db5',
  '76d2dc',
  'bcebf1',
  '503226',
  '925238',
  'cc8346',
  'f8b963',
  'ffe2a3',
]
const keys = 'abcdefghijklmnopqrstuvwxyzABCDEF'
let header = '! XPM2\n72 16 ' + ink.length + ' 1\n'
for (let i = 0; i < ink.length; i++) header += keys[i] + ' c #' + ink[i] + '\n'

// Store the XPM characters directly. This avoids a thousand string
// appends per refresh in JerryScript. Keep the two small static backgrounds
// and row views for reuse, independent of the number of elapsed minutes.
const codes = new Uint8Array(ink.length)
for (let i = 0; i < codes.length; i++) codes[i] = keys.charCodeAt(i)
const panel = new Uint8Array(72 * 16)
const lines: Uint8Array[] = []
for (let i = 0; i < panel.length; i += 72) lines.push(panel.subarray(i, i + 72))

// Used only by the offline preview and proof tools.
export function indices() {
  return panel.map((n) => codes.indexOf(n))
}
function dot(x: number, y: number, c: number) {
  if (x >= 0 && x < 72 && y >= 0 && y < 16) panel[72 * y + x] = codes[c]
}
function bar(a: number, b: number, y: number, c: number) {
  for (let x = a; x <= b; x++) dot(x, y, c)
}
export function xpm() {
  let data = header
  for (let i = 0; i < 16; i++) data += String.fromCharCode(...lines[i]) + '\n'
  return data
}

const alphabet = '0123456789:DEMOAPH-'
const glyphs = [
  '75557',
  '26227',
  '71747',
  '71717',
  '55711',
  '74717',
  '74757',
  '71122',
  '75757',
  '75717',
  '02020',
  '65556',
  '74647',
  '57755',
  '75557',
  '25755',
  '75744',
  '55755',
  '00700',
]
export function type(s: string, x: number, y: number, c: number) {
  for (let k = 0; k < s.length; k++) {
    if (s[k] === ':') x--
    if (s[k] === 'M') {
      for (let h = 0; h < 5; h++) {
        dot(x, y + h, c)
        dot(x + 4, y + h, c)
      }
      dot(x + 1, y + 1, c)
      dot(x + 2, y + 2, c)
      dot(x + 3, y + 1, c)
      x += 6
      continue
    }
    const g = glyphs[alphabet.indexOf(s[k])]
    for (let i = 0; i < 5; i++)
      for (let j = 0; j < 3; j++) if (+g[i] & (4 >> j)) dot(x + j, y + i, c)
    x += s[k] === ':' ? 3 : 4
  }
}
export function digits(m: number, half: boolean) {
  if (m < 0) return '--:--'
  let h = Math.floor(m / 60)
  if (half) h = h % 12 || 12
  return (h < 10 ? '0' : '') + h + ':' + (m % 60 < 10 ? '0' : '') + (m % 60)
}
export function face(m: number, half: boolean, demo: boolean, seconds: number) {
  bar(56, 70, 0, 6)
  if (!demo) {
    bar(56, 70, 15, 6)
    dot(55, 11, 7)
    dot(71, 11, 7)
  }
  for (let i = 0; i < 15; i += 2) dot(56 + i, 0, i % 6 ? 8 : 10)
  if (!demo) dot(56 + Math.floor(seconds / 4), 0, 12)
  type(digits(m, half), 55, 3, 21)
  if (demo) type('DEMO', 55, 10, 10)
  else if (m >= 0) type(!half ? '24H' : m >= 720 ? 'PM' : 'AM', half ? 59 : 58, 10, 10)
}

// The highlights stay fixed under a light from the upper left.
// A darker facet rolls on the equator while a ball travels.
export function bead(x: number, y: number, turn = 0, row = 2) {
  const base = row === 0 ? 22 : row === 1 ? 27 : 14
  // The loaded cage sits outside the count. Keep it behind smoked glass.
  const waiting = row < 0
  dot(x, y - 1, waiting ? 17 : 19)
  dot(x - 1, y, waiting ? 16 : base + (turn ? 3 : 4))
  dot(x, y, waiting ? 15 : base + (turn ? 4 : 3))
  dot(x + 1, y, waiting ? 14 : base + 2)
  dot(x, y + 1, waiting ? 4 : base + 1)
  dot(x - 1, y - 1, waiting ? 3 : 5)
  dot(x + 1, y - 1, 4)
  dot(x - 1, y + 1, base)
  dot(x + 1, y + 1, 3)
}
export function chassis(width: number) {
  panel.fill(codes[0])
  // Two recessed bridge plates, with the return pipe below the third bed.
  for (let x = 5; x <= width; x++) {
    const brace = x === 6 || x === width - 1 || x === 29
    for (let y = 0; y < 15; y++) {
      dot(x, y, brace ? 3 : y % 5 === 4 ? 2 : 1)
    }
    dot(x, 15, x % 8 === 0 ? 3 : 2)
  }
  for (let y = 0; y < 16; y++) {
    dot(0, y, y % 4 === 0 ? 10 : 7)
    dot(4, y, y % 4 === 0 ? 9 : 6)
    dot(2, y, y % 2 ? 3 : 2)
    if (y >= 3 && width === 53) dot(54, y, y % 5 === 3 ? 7 : 2)
  }
  bar(0, 4, 0, 8)
  dot(2, 0, 11)
}
export function cage(y: number, hatch = false) {
  for (let j = y - 1; j <= y + 2; j++) {
    dot(0, j, 9)
    dot(4, j, 8)
  }
  if (!hatch) {
    bar(0, 4, y + 2, 9)
    dot(1, y + 2, 11)
  }
  dot(0, y + 1, 12)
  dot(4, y + 1, 10)
  if (y <= 2) {
    for (let i = 0; i <= 2; i++) dot(4, i, 1)
    bar(4, 5, 3, 10)
  }
}
function rail(p: Pose, row: number) {
  const exit = gate(row)
  const open = p.tilt[row] >= 0.65
  const pin = row === 0 ? 25 : row === 1 ? 30 : 20
  let i = row === 0 ? 8 : row === 1 ? 0 : 11
  for (let x = 6; x <= 53; x++) {
    const y = Math.round(bed(p, row, x))
    const pocket = i >= 0 && i < (row === 1 ? 5 : 12) && x === socket(row, i)
    if (pocket) i += row === 1 ? 1 : -1
    if (open && Math.abs(x - exit) <= 1) continue
    const glint = (x + row * 7) % 23
    const color = glint < 2 ? 10 : glint < 9 ? 9 : 8
    const marker = x === pin || (row === 2 && x === 36)
    dot(x, y + 2, marker ? 11 : pocket ? 8 : color)
    if (y + 3 <= 13) dot(x, y + 3, pocket ? 7 : 6)
    if (pocket) dot(x, y + 1, 4)
  }
  const v = Math.round(bed(p, row, exit))
  if (!open) {
    const stop = socket(row, 0) + (row === 1 ? -2 : 2)
    dot(stop, v + 1, 10)
    dot(stop, v, 8)
  } else {
    const mouth = row === 1 ? 4 : 54
    dot(mouth, v, 9)
    dot(mouth, v + 1, 11)
  }
}
chassis(53)
const background = panel.slice()
// The beams stand still during a spill, including at full tilt.
const beams = new Uint8Array(panel.length)
const lastTilt = [-1, -1, -1]
export function paint(p: Pose, minute: number, half: boolean, demo: boolean, seconds: number) {
  if (p.tilt[0] === lastTilt[0] && p.tilt[1] === lastTilt[1] && p.tilt[2] === lastTilt[2]) {
    panel.set(beams)
  } else {
    panel.set(background)
    for (let i = 0; i < 3; i++) {
      rail(p, i)
      lastTilt[i] = p.tilt[i]
    }
    beams.set(panel)
  }
  const y = Math.round(p.lift)
  cage(y, p.hatch)
  for (let i = 0; i < p.count; i++) {
    const b = p.balls[i],
      x = Math.round(b.x),
      y = Math.round(b.y)
    if (b.layer === 0) bead(x, y, b.rolling ? (x >> 1) & 1 : 0, b.row)
    else if (b.layer === 1) {
      dot(x, y - 1, 16)
      dot(x - 1, y, 15)
      dot(x, y, 17)
      dot(x + 1, y, 14)
      dot(x, y + 1, 14)
    } else if (b.layer === 2) {
      dot(x - 1, 14, 17)
      dot(x, 14, 16)
      dot(x - 1, 15, 15)
      dot(x, 15, 14)
    } else {
      dot(x, y - 1, 15)
      dot(x, y, 17)
    }
  }
  face(minute, half, demo, seconds)
}
