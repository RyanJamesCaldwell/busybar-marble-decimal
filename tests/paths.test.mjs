import test from 'node:test'
import assert from 'node:assert/strict'
import { newPose, pose, duration, bed } from '../src/movement.ts'
import { paint, indices } from '../src/front.ts'

// Independent masks, checked against real raster output below. IDs persist
// through the gate, receiving bed and return, including the incoming lift.
const masks = [
  [-73, -72, -71, -1, 0, 1, 71, 72, 73],
  [-72, -1, 0, 1, 72],
  [-73, -72, -1, 0],
  [-72, 0],
]
test('masks match every ball sprite and each rolling facet', () => {
  const p = newPose()
  paint(p, 0, false, false, 0)
  const empty = indices()
  p.count = 1
  for (let layer = 0; layer < 4; layer++)
    for (const row of [-1, 0, 1, 2])
      for (const rolling of [false, true]) {
        const y = layer === 2 ? 15 : 7
        Object.assign(p.balls[0], { x: 18, y, row, layer, rolling })
        paint(p, 0, false, false, 0)
        const pixels = [],
          panel = indices()
        for (let i = 0; i < panel.length; i++)
          if (panel[i] !== empty[i]) pixels.push(i - 18 - y * 72)
        assert.deepEqual(pixels, masks[layer])
      }
})

test('all 1440 movements every millisecond, swept ball pixels, continuity and conservation', () => {
  const p = newPose(),
    pool = p.balls.slice()
  const stamp = new Int32Array(1152),
    owner = new Int8Array(1152)
  const seen = new Int32Array(38),
    left = new Int32Array(38)
  const x0 = new Float64Array(38),
    y0 = new Float64Array(38)
  let frame = 1,
    peak = 0,
    returned = 0
  for (let m = 0; m < 1440; m++) {
    const end = duration(m)
    let exits = 0
    frame += 2
    seen.fill(0)
    left.fill(0)
    for (let t = 0; t < end; t++) {
      pose(p, m, t)
      frame++
      peak = Math.max(peak, p.count)
      for (let i = 0; i < p.count; i++) {
        const b = p.balls[i],
          id = b.id
        const x = Math.round(b.x),
          y = Math.round(b.y)
        if (seen[id] === frame - 1) {
          if (Math.abs(b.x - x0[id]) > 0.05 || Math.abs(b.y - y0[id]) > 0.05)
            throw Error('jump ' + JSON.stringify({ m, t, b, from: [x0[id], y0[id]] }))
        } else if (t && (seen[id] || id !== 37 || x !== 2 || y !== 15))
          throw Error('new or duplicate ball ' + JSON.stringify({ m, t, b }))
        seen[id] = frame
        x0[id] = b.x
        y0[id] = b.y
        if (b.row === -1 && y >= 12 && !p.hatch) throw Error('closed lift floor')
        if (b.row >= 0 && b.layer === 2 && x === 2 && !left[id]) {
          left[id] = 1
          exits++
        }
        // The union with the previous millisecond is stricter than testing
        // one instant. Two IDs may never use the same pixel in that sweep.
        for (const offset of masks[b.layer]) {
          const idx = y * 72 + x + offset
          if (
            idx < 0 ||
            idx >= 1152 ||
            idx % 72 >= 55 ||
            (stamp[idx] >= frame - 1 && owner[idx] !== id)
          )
            throw Error('swept pixel ' + JSON.stringify({ m, t, idx, b, other: owner[idx] }))
          stamp[idx] = frame
          owner[idx] = id
        }
      }
      for (let id = 0; id < 38; id++)
        if (seen[id] === frame - 1 && (!left[id] || y0[id] !== 15 || Math.round(x0[id]) !== 2))
          throw Error('vanished ball ' + JSON.stringify({ m, t, id }))
    }
    const reset = m % 720 === 60
    assert.equal(exits, (m % 10 ? 0 : 9) + (m % 60 ? 0 : 5) + (reset ? 12 : 0))
    returned += exits
    assert.equal(p.count, (m % 10) + (Math.trunc(m / 10) % 6) + (Math.trunc(m / 60) % 12 || 12) + 1)
  }
  assert.equal(peak, 27)
  assert.equal(returned, 1440)
  for (let i = 0; i < pool.length; i++) assert.equal(pool[i], p.balls[i])
  console.log(
    'Checked',
    frame - 1 - 2880,
    'poses,',
    returned,
    'returns, peak',
    peak,
    'of',
    pool.length,
  )
})

test('lift outlet, gate clearance, landing and six-tens interlock at device scale', () => {
  const p = newPose()
  const at = (id) => p.balls.slice(0, p.count).find((b) => b.id === id)
  for (const m of [481, 487, 490, 530, 540, 720, 780]) {
    const middle = m === 780 ? 9600 : 6400
    for (let t = 0; t < duration(m); t++) {
      pose(p, m, t)
      const incoming = at(36)
      if (incoming?.layer === 0 && incoming.x >= 2.5 && incoming.x < 5.5 && incoming.y === 1) {
        assert.ok(Math.round(p.lift) <= 2)
      }
      for (let i = 0; i < p.count; i++) {
        const b = p.balls[i]
        if (b.layer || b.row < 0) continue
        const x = Math.round(b.x)
        if (p.tilt[b.row] < 0.65) {
          const stop = [50, 6, 52][b.row]
          assert.ok(Math.abs(x - stop) > 1)
        }
        if (x >= 6 && Math.abs(x - [52, 6, 53][b.row]) > 1)
          assert.equal(Math.round(b.y), Math.round(bed(p, b.row, x)))
      }
      if (m % 10 === 0 && t >= 2380 && t < 2700) {
        assert.equal(at(0).x, 52)
        assert.equal(at(0).row, 0)
        assert.equal(p.tilt[0], 1)
      }
      if (m % 60 === 0) {
        if (t === 2700) assert.deepEqual([at(0).x, at(0).y, at(0).row], [52, 6, 1])
        if (t === middle - 560) assert.deepEqual([at(0).x, at(0).y], [38, 6])
        if (t < middle - 560) assert.equal(p.tilt[1], 0)
        if (t === middle + 320) assert.deepEqual([at(12).x, at(12).y, at(12).row], [6, 11, 2])
        if (m === 780 && t >= middle)
          assert.ok(!p.balls.slice(0, p.count).some((b) => b.id >= 24 && b.id < 36))
      }
    }
  }
})
