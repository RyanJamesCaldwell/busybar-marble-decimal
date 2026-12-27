import test from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdtempSync, rmSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { newPose, pose, duration } from '../src/movement.ts'
import { paint, xpm } from '../src/front.ts'

const app = 'dev.ryanjamescaldwell.decimal'
const flush = () => new Promise((resolve) => setImmediate(resolve))
const key = (key, action = 'short') => ({ key, action })
const turn = (delta) => ({
  key: 'encoder',
  action: delta > 0 ? 'clockwise' : 'counterclockwise',
  delta,
})

// Run the actual scripts from the SDK archive. The only network primitive is
// a closed fake that records and rejects anything outside the display API.
test('offline SDK package: single flight, recovery, interruptions, exit and rerun', async (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'marble-test-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  execFileSync('tar', ['-xzf', 'dist/' + app + '.tgz', '-C', dir])
  const entry = pathToFileURL(join(dir, app, 'scripts/main.js')).href
  const RealDate = Date,
    origin = new RealDate(2026, 0, 11, 11, 59, 59, 700).getTime()
  let ms = origin,
    seq = 0,
    handler,
    displayRequests = 0,
    pending = 0,
    peak = 0,
    fail = 0,
    lost = false,
    day = false,
    repeats = 0,
    hold = false,
    release
  const timers = new Map(),
    display = new Map(),
    calls = new Set(),
    errors = []
  const log = console.error
  const old = { Date, fetch, setTimeout, clearTimeout }
  t.after(() => {
    Object.assign(globalThis, old)
    delete globalThis.listen
    console.error = log
  })
  console.error = (...a) => errors.push(a.join(' '))
  globalThis.Date = class extends RealDate {
    constructor(...a) {
      super(...(a.length ? a : [ms]))
    }
    static now() {
      return ms
    }
  }
  globalThis.listen = (name, fn) => {
    assert.equal(name, 'input')
    assert.equal(handler, undefined)
    handler = fn
    return () => {
      handler = undefined
    }
  }
  globalThis.setTimeout = (cb, delay) => {
    timers.set(++seq, { cb, delay })
    return seq
  }
  globalThis.clearTimeout = (id) => timers.delete(id)
  globalThis.fetch = async (request) => {
    const { url, method } = request
    calls.add(method + ' ' + url)
    if (url === 'http://localhost/api/version') return Response.json({ api_semver: '27.16.0' })
    if (url === 'http://localhost/api/time')
      return Response.json({
        timestamp:
          new RealDate(ms - new RealDate(ms).getTimezoneOffset() * 60000)
            .toISOString()
            .slice(0, 19) + 'Z',
      })
    assert.equal(url, 'http://localhost/api/display/draw')
    const msg = await request.json()
    assert.equal(msg.application_name, app)
    displayRequests++
    peak = Math.max(peak, ++pending)
    try {
      if (hold)
        await new Promise((resolve) => {
          release = resolve
        })
      if (fail) {
        fail--
        throw Error('display unavailable')
      }
      if (method === 'DELETE') for (const id of msg.element_ids) display.delete(id)
      else {
        assert.equal(method, 'POST')
        assert.equal(msg.priority, 50)
        for (const item of msg.elements) {
          if (day && item.id === 'movement' && display.get(item.id)?.data === item.data) repeats++
          display.set(item.id, item)
        }
        if (lost) {
          lost = false
          throw Error('lost response')
        }
      }
      return Response.json({ success: true })
    } finally {
      pending--
    }
  }
  const p = newPose()
  function expectFront(m, sec, age = -1, demo = false, half = false) {
    pose(p, m, age)
    paint(p, m, half, demo, sec)
    assert.equal(
      display.get('movement')?.data === xpm(),
      true,
      'unexpected front at ' + ms + ' ' + errors,
    )
  }
  async function advance(jump) {
    assert.equal(timers.size, 1)
    const [id, event] = [...timers][0]
    timers.delete(id)
    ms += jump ?? event.delay
    event.cb()
    await flush()
    return event.delay
  }
  await import(entry)
  await flush()
  expectFront(719, 59)
  assert.equal(await advance(), 300)
  expectFront(720, 0, 0)
  for (let j = 0; j < 200 && ms < origin + 10200; j++) await advance()
  expectFront(720, 10)
  assert.ok(displayRequests > 40)
  // A slow fetch across 100 wheel events must not create a second writer.
  hold = true
  handler(turn(1))
  await flush()
  assert.equal(pending, 1)
  for (let i = 0; i < 100; i++) handler(turn(1))
  assert.equal(pending, 1)
  hold = false
  release()
  await flush()
  await advance()
  assert.equal(display.get('b6').path, 'images/demo.png')
  handler(key('start'))
  await flush()
  expectFront(720, 10)
  assert.equal(display.size, 10)
  handler(key('ok', 'press'))
  handler(key('ok', 'short'))
  handler(key('ok', 'release'))
  await flush()
  assert.equal(display.get('b6').path, 'images/help0.png')
  assert.equal(display.size, 8)
  handler(key('ok', 'long'))
  await flush()
  expectFront(720, 10, -1, false, true)
  handler(key('start'))
  await flush()
  fail = 2
  await advance(3 * 60000)
  assert.equal(await advance(), 500)
  assert.equal(await advance(), 1000)
  expectFront(723, new RealDate(ms).getSeconds(), -1, false, true)
  assert.equal(errors.length, 1)
  assert.ok(errors[0].includes('display unavailable'))
  // The bar applied a demo draw but the acknowledgement was lost.
  lost = true
  handler(turn(1))
  await flush()
  assert.ok(display.has('b11'))
  handler(key('start'))
  assert.equal(await advance(), 500)
  assert.equal(display.size, 10)
  assert.equal(display.get('b6').path, 'images/r0-3.png')
  assert.equal(errors.length, 2)
  await advance(-8 * 60000)
  expectFront(715, new RealDate(ms).getSeconds(), -1, false, true)
  handler(key('back', 'press'))
  assert.equal(typeof handler, 'function')
  handler(key('back'))
  await advance()
  assert.equal(handler, undefined)
  assert.equal(timers.size, 0)
  display.clear()
  await import(entry + '?relaunch')
  await flush()
  expectFront(715, new RealDate(ms).getSeconds())
  hold = true
  handler(turn(-1))
  await flush()
  handler(key('back'))
  hold = false
  release()
  await flush()
  await advance()
  assert.equal(timers.size, 0)
  assert.equal(handler, undefined)
  assert.equal(pending, 0)
  // Run the SDK entry point on its own timer schedule for a full civil
  // day. Every observed front, including suppressed writes, must match.
  day = true
  display.clear()
  ms = new RealDate(2026, 0, 11, 0, 0, 0).getTime()
  const start = ms
  await import(entry + '?day')
  await flush()
  let samples = 0,
    edges = 0
  while (ms - start < 86400000) {
    assert.ok((await advance()) > 0)
    const m = Math.floor((ms - start) / 60000) % 1440
    const age = (ms - start) % 60000
    expectFront(m, Math.floor(age / 1000), ms - start >= 60000 && age < duration(m) ? age : -1)
    samples++
    if (age === 0) {
      edges++
      assert.equal(display.get('b6').path, 'images/r0-' + (m % 10) + '.png')
      assert.equal(display.get('b7').path, 'images/r1-' + (Math.floor(m / 10) % 6) + '.png')
      assert.equal(display.get('b8').path, 'images/r2-' + (Math.floor(m / 60) % 12 || 12) + '.png')
    }
  }
  assert.equal(edges, 1440)
  assert.equal(repeats, 0)
  handler(key('back'))
  await advance()
  assert.equal(timers.size, 0)
  assert.equal(handler, undefined)
  assert.equal(errors.length, 2)
  console.log('SDK day:', samples, 'scheduled samples,', edges, 'edges, no duplicate front writes')
  assert.equal(peak, 1)
  assert.deepEqual([...calls].sort(), [
    'DELETE http://localhost/api/display/draw',
    'GET http://localhost/api/time',
    'GET http://localhost/api/version',
    'POST http://localhost/api/display/draw',
  ])
})
