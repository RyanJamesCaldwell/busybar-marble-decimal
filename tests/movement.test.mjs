import test from 'node:test'
import assert from 'node:assert/strict'
import { newPose, pose, hours, tens, ones, duration, next } from '../src/movement.ts'
import { digits, ink, indices, xpm, paint } from '../src/front.ts'
import { clock, sample, input } from '../src/clock.ts'
import { back } from '../src/back.ts'
import { read } from '../tools/png.mjs'

const base = new Date(2026, 0, 4).getTime()
const d = (minute, ms = 0) => new Date(base + minute * 60000 + ms)
const pad = (n) => String(n).padStart(2, '0')
const wheel = (delta) => ({
  key: 'encoder',
  action: delta > 0 ? 'clockwise' : 'counterclockwise',
  delta,
})
function settled(p, m) {
  const expected = [m % 10, Math.trunc(m / 10) % 6, Math.trunc(m / 60) % 12 || 12]
  const counts = [0, 0, 0]
  assert.equal(p.lift, 11)
  assert.deepEqual(p.tilt, [0, 0, 0])
  assert.deepEqual([p.balls[p.count - 1].x, p.balls[p.count - 1].row], [2, -1])
  for (const b of p.balls.slice(0, p.count - 1)) {
    assert.equal(b.layer, 0)
    const r = [1, 6, 11].indexOf(b.y)
    assert.ok(r >= 0)
    const i = counts[r]++
    assert.equal(b.row, r)
    assert.equal(b.x, [48 - 4 * i - (i >= 5 ? 2 : 0), 8 + 6 * i, 50 - 4 * i][r])
  }
  assert.deepEqual(counts, expected)
  assert.deepEqual([ones(m), tens(m), hours(m)], expected)
}
test('each of 1,440 civil transitions, first launches, midnight, noon, and two interlocks', () => {
  const p = newPose(),
    c = clock()
  let ten = 0,
    hour = 0,
    reset = 0
  for (let i = 1; i <= 1440; i++) {
    const m = i % 1440
    const cold = clock()
    sample(cold, d(i, 33))
    assert.deepEqual([cold.shown, cold.age, cold.demo], [m, -1, false])
    sample(c, d(i, -470))
    sample(c, d(i, 84))
    assert.deepEqual([c.live, c.shown, c.age], [m, m, 84])
    const h = Math.floor(m / 60)
    assert.equal(digits(m, false), pad(h) + ':' + pad(m % 60))
    assert.equal(digits(m, true), pad(h % 12 || 12) + ':' + pad(m % 60))
    pose(p, m, 0)
    assert.deepEqual(
      [p.balls.find((b) => b.id === 36).x, p.balls.find((b) => b.id === 36).y],
      [2, 11],
    )
    const prev = (i + 1439) % 1440
    assert.equal(p.count, ones(prev) + tens(prev) + hours(prev) + 1)
    pose(p, m, 2360)
    if (p.tilt[0]) ten++
    pose(p, m, 5300)
    if (p.tilt[2]) reset++
    pose(p, m, m % 720 === 60 ? 9600 : 6400)
    if (p.tilt[1]) hour++
    pose(p, m, duration(m) - 1)
    paint(p, m, false, false, 0)
    const last = indices()
    pose(p, m, duration(m))
    settled(p, m)
    paint(p, m, false, false, 0)
    assert.deepEqual(indices(), last)
    assert.equal(next(prev, 1), m)
  }
  assert.deepEqual([ten, hour, reset], [144, 24, 2])
})
test('front XPM, rear asset boundaries, icons and stable IDs', () => {
  const p = newPose(),
    c = clock(),
    sizes = new Map()
  assert.ok(ink.length <= 32)
  for (let m = 0; m < 1440; m++) {
    c.shown = m
    c.live = m
    for (const mode of [0, 1, 2, 3, 4, 5, 6, 7]) {
      c.half = !!(mode & 1)
      c.guide = !!(mode & 2)
      c.demo = !!(mode & 4)
      pose(p, m, Math.floor((duration(m) * mode) / 8))
      paint(p, m, c.half, c.demo, 59)
      const rows = xpm().trim().split('\n')
      assert.deepEqual(rows.slice(0, 2), ['! XPM2', '72 16 ' + ink.length + ' 1'])
      assert.equal(rows.length, ink.length + 18)
      assert.ok(rows.slice(-16).every((s) => s.length === 72))
      assert.ok(indices().every((i) => i < ink.length))
      const items = back(c)
      assert.ok(items.length <= 12)
      assert.equal(new Set(items.map((a) => a.id)).size, items.length)
      for (const a of items) {
        if (!sizes.has(a.path)) sizes.set(a.path, read('src/' + a.path))
        const { width, height } = sizes.get(a.path)
        assert.ok(a.x >= 0 && a.y >= 0 && a.x + width <= 148 && a.y + height <= 80)
      }
    }
  }
  for (const [file, n] of [
    ['front_8x8', 8],
    ['back_11x11', 11],
  ]) {
    const { width, height } = read('src/appmeta/icon_' + file + '.png')
    assert.deepEqual([width, height], [n, n])
  }
})
test('device time wins after gaps, corrections, timezone changes, invalid time and a paused demo', () => {
  const c = clock()
  sample(c, d(719, 59999))
  sample(c, d(720, 33))
  assert.equal(c.age, 33)
  sample(c, d(720, 2511))
  assert.equal(c.age, -1)
  sample(c, d(748, 7))
  assert.deepEqual([c.age, c.live], [-1, 748])
  sample(c, d(700))
  input(c, wheel(1))
  assert.equal(c.demo, true)
  sample(c, d(701, 600))
  assert.deepEqual([c.shown, c.demo, c.age], [701, false, -1])
  sample(c, new Date(NaN))
  input(c, wheel(-1))
  assert.deepEqual([c.shown, c.demo, digits(c.shown, false)], [-1, false, '--:--'])
  sample(c, d(120))
  assert.equal(c.shown, 120)
  const zone = process.env.TZ
  process.env.TZ = 'America/New_York'
  for (const [utc, expected] of [
    ['2026-03-08T07:00:00Z', 180],
    ['2026-11-01T06:00:00Z', 60],
  ]) {
    const t = Date.parse(utc)
    sample(c, new Date(t - 300))
    sample(c, new Date(t))
    assert.deepEqual([c.live, c.shown, c.age], [expected, expected, -1])
  }
  process.env.TZ = 'Asia/Kathmandu'
  sample(c, new Date('2026-11-01T06:00:00.300Z'))
  assert.deepEqual([c.shown, c.age], [705, -1])
  if (zone === undefined) delete process.env.TZ
  else process.env.TZ = zone
})
test('demo cues, expiry, detents in both directions, short/long separation and Start', () => {
  for (const delta of [1, -1]) {
    const c = clock()
    sample(c, d(789))
    input(c, wheel(delta))
    assert.equal(c.shown, delta > 0 ? 719 : 779)
    sample(c, d(789, 1599))
    sample(c, d(789, 1615))
    assert.deepEqual([c.shown, c.age, c.demo, c.live], [delta > 0 ? 720 : 780, 15, true, 789])
    for (let t = 2000; t <= 30000; t += 1000) sample(c, d(789, t))
    assert.deepEqual([c.shown, c.demo, c.age], [789, false, -1])
    input(c, wheel(delta))
    for (let j = 0; j < 2880; j++) input(c, wheel(delta))
    sample(c, d(789, 30005))
    assert.equal(c.shown, delta > 0 ? 719 : 779)
    for (const action of ['press', 'repeat', 'release']) input(c, { key: 'ok', action })
    assert.deepEqual([c.guide, c.half], [false, false])
    input(c, { key: 'ok', action: 'long' })
    input(c, { key: 'ok', action: 'short' })
    assert.deepEqual([c.guide, c.half], [true, true])
    input(c, { key: 'start', action: 'short' })
    assert.deepEqual([c.shown, c.demo, c.guide, c.age], [789, false, false, -1])
  }
})

import { correction, wallMs } from '../src/time.ts'
test('API truth with a slow JS clock, fast clock, different timezone, malformed and late replies', () => {
  const start = d(1439, 51000)
  const skew = correction(start, start, '2026-01-05T00:00:00-05:00', 0)
  assert.equal(skew, 9000)
  const c = clock()
  sample(c, new Date(+start - 100), skew)
  sample(c, start, skew)
  assert.deepEqual([c.live, c.age], [0, 0])
  assert.equal(correction(start, new Date(+start + 80), '2026-01-05T00:00:00-05:00', skew), skew)
  assert.equal(correction(start, start, '2026-01-04T23:59:42-05:00', 0), -9000)
  assert.equal(correction(start, start, '2026-01-05T05:30:00+05:30', 0), 9000 + 330 * 60000)
  assert.equal(wallMs(start, skew), Date.UTC(2026, 0, 5))
  for (const bad of ['', '2026-02-31T12:00:00Z', '2026-01-01T25:00:00Z', 'clock unavailable'])
    assert.ok(isNaN(correction(start, start, bad, 0)))
  assert.ok(isNaN(correction(start, new Date(+start + 2000), '2026-01-05T00:00:00Z', 0)))
})

test('86,401 successive live samples maintain absolute phase across a full day', () => {
  const c = clock()
  for (let s = 0; s <= 86400; s++) {
    const lag = (s * 37) % 200
    sample(c, d(0, s * 1000 + lag))
    const m = Math.floor(s / 60) % 1440
    assert.equal(c.live, m)
    assert.equal(c.shown, m)
    const offset = (s % 60) * 1000 + lag
    assert.equal(c.age, s >= 60 && offset < duration(m) ? offset : -1)
  }
})
