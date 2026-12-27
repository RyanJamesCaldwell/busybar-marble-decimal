// Civil minutes. The same code drives live time, the demonstration and proof frames.
export const hours = (m: number) => Math.floor(m / 60) % 12 || 12
export const tens = (m: number) => Math.floor((m % 60) / 10)
export const ones = (m: number) => m % 10
export const next = (m: number, step: number) => (m + step + 1440) % 1440

// Socket 0 is nearest the exit. A larger gap splits the ones into five and four.
// The final receiving socket on each minute rail is only occupied during a tip.
export function socket(row: number, i: number) {
  return row === 0 ? 48 - i * 4 - (i >= 5 ? 2 : 0) : row === 1 ? 8 + i * 6 : 50 - i * 4
}
export const gate = (row: number) => (row === 0 ? 52 : row === 1 ? 6 : 53)

const RISE = 780,
  TOP = 2380,
  MIDDLE = 6400,
  EMPTY = 5300,
  RESET = 9600,
  FALL = 320,
  RELEASE = 180,
  RELOAD = 320
// The right-hand return passes the hour outlet before the hours drain.
// Wait for the tail of that train to clear the left outlet before tipping tens.
export function duration(target: number) {
  if (target % 10) return 3040
  if (target % 60) return 7500
  return hours(target) === 1 ? 12300 : 9050
}

export type Ball = {
  x: number
  y: number
  row: number
  layer: number
  rolling: boolean
  id: number
}
export type Pose = {
  balls: Ball[]
  count: number
  tilt: number[]
  lift: number
  hatch: boolean
}
export function newPose(): Pose {
  const balls: Ball[] = []
  for (let i = 0; i < 27; i++) balls.push({ x: 0, y: 0, row: 0, layer: 0, rolling: false, id: 0 })
  return { balls, count: 0, tilt: [0, 0, 0], lift: 11, hatch: false }
}
const unit = (t: number) => Math.max(0, Math.min(1, t))
const smooth = (t: number) => {
  const u = unit(t)
  return u * u * (3 - 2 * u)
}
const roll = (t: number) => {
  const u = unit(t)
  return u * (0.72 + 0.28 * u)
}
function put(p: Pose, id: number, row: number, x: number, y: number, layer = 0, rolling = false) {
  const b = p.balls[p.count++]
  b.id = id
  b.row = row
  b.x = x
  b.y = y
  b.layer = layer
  b.rolling = rolling
}
export function bed(p: Pose, row: number, x: number) {
  const slope =
    row === 0
      ? 1.12 * unit((x - 25) / 27)
      : row === 1
        ? 1.2 - 2 * unit((x - 6) / 46)
        : 1.45 * unit((x - 6) / 47) - 1.08
  return 1 + row * 5 + p.tilt[row] * slope
}

// IDs travel with the ball, including when a leader takes the next rail.
// Leave from the actual gate, recede into a thin downpipe, then turn left
// under the rails. The reservoir covers the last two columns of the return.
function leave(p: Pose, row: number, id: number, leader: boolean, t: number) {
  const x = gate(row),
    y = bed(p, row, x)
  if (leader && row !== 2) {
    if (t < FALL) put(p, id, row, x, y + (6 + row * 5 - y) * roll(t / FALL), 0, true)
    return
  }
  const throat = row === 0 ? 54 : row === 1 ? 4 : 53
  const transit = row === 0 ? 560 : row === 1 ? 340 : 160
  if (t < transit) {
    const v = y + (15 - y) * (t / transit)
    put(p, id, row, x + (throat - x) * unit(t / 100), v, t < 42 ? 1 : 3, true)
  } else {
    const back = throat - (t - transit) / 40
    if (back >= 2) put(p, id, row, back, 15, 2, true)
  }
}

function fill(p: Pose, row: number, n: number) {
  for (let i = 0; i < n; i++) put(p, row * 12 + i, row, socket(row, i), 1 + row * 5)
}
function spill(p: Pose, row: number, n: number, t: number, lastId: number) {
  const front = socket(row, 0),
    exit = gate(row),
    dir = row === 1 ? -1 : 1
  // A detent holds the followers until the transferred ball has landed.
  const running = row === 2 ? t : Math.max(0, t - FALL)
  const tail = (row === 2 ? 0 : FALL) + Math.abs(front - socket(row, n - 1)) * 45
  p.tilt[row] = smooth((t + 560) / 360) * (1 - smooth((t - tail - 120) / 360))
  const motion = (exit - front) * roll((t + RELEASE) / RELEASE) + (dir * Math.max(0, running)) / 45
  for (let i = 0; i < n; i++) {
    const home = socket(row, i)
    const age = i === 0 ? t : running - Math.abs(front - home) * 45
    const id = i === n - 1 ? lastId : row * 12 + i
    if (age >= 0) leave(p, row, id, i === 0, age)
    else {
      const x = home + motion
      put(p, id, row, x, bed(p, row, Math.round(x)), 0, motion !== 0)
    }
  }
}
// Receive from the previous gate even when this is the ball that triggers
// another carry. Never jump directly into a full tipping tray.
function receive(p: Pose, row: number, n: number, t: number) {
  if (t < 0) return
  const start = gate(row - 1),
    distance = socket(row, n) - start
  const u = roll(t / (220 + Math.abs(distance) * 30))
  put(p, (row - 1) * 12, row, start + distance * u, row * 5 + 1, 0, u < 1)
}

export function pose(p: Pose, target: number, age = -1) {
  p.count = 0
  p.tilt[0] = p.tilt[1] = p.tilt[2] = 0
  p.lift = 11
  p.hatch = false
  if (target < 0) return
  const end = duration(target)
  if (age < 0 || age >= end) {
    fill(p, 0, ones(target))
    fill(p, 1, tens(target))
    fill(p, 2, hours(target))
    put(p, 37, -1, 2, 11)
    return
  }
  const prev = next(target, -1)
  const m = ones(prev),
    tensBefore = tens(prev),
    h = hours(prev)
  const carry = m === 9,
    hour = carry && tensBefore === 5,
    reset = hour && h === 12
  const mid = reset ? RESET : MIDDLE
  p.lift = 11 - 10 * (smooth(age / RISE) - smooth((age - 1320) / 860))
  const reload = age - end + RELOAD
  p.hatch = reload >= -70 && reload < 260
  if (reload >= 0) {
    const y = 15 - 4 * smooth(reload / 280)
    put(p, 37, -1, 2, y, y >= 14.5 ? 2 : 0)
  }
  if (carry && age >= TOP - 560) spill(p, 0, 10, age - TOP, 36)
  else {
    fill(p, 0, m)
    const distance = socket(0, m) - 2
    const u = roll((age - RISE) / (480 + distance * 30))
    put(p, 36, age < RISE ? -1 : 0, 2 + distance * u, age < RISE ? p.lift : 1, 0, u > 0 && u < 1)
  }
  if (hour && age >= mid - 560) spill(p, 1, 6, age - mid, 0)
  else {
    fill(p, 1, tensBefore)
    if (carry) receive(p, 1, tensBefore, age - TOP - FALL)
  }
  if (reset) spill(p, 2, 12, age - EMPTY, 35)
  else fill(p, 2, h)
  if (hour) receive(p, 2, reset ? 0 : h, age - mid - FALL)
}
