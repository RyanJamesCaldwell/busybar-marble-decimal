import test from 'node:test'
import assert from 'node:assert/strict'
import { calibration, synchronize } from '../src/time.ts'
import { sample, clock } from '../src/clock.ts'

test('local time endpoint unavailable, retries and recovering a nine-second lag', async (t) => {
  const RealDate = Date
  let ms = +new RealDate(2026, 0, 4, 23, 59, 42),
    reads = 0
  const sync = calibration(),
    c = clock()
  globalThis.Date = class extends RealDate {
    constructor(...a) {
      super(...(a.length ? a : [ms]))
    }
    static now() {
      return ms
    }
  }
  t.after(() => {
    globalThis.Date = RealDate
  })
  const read = async () => {
    reads++
    if (reads === 1 || reads === 3) throw Error('virtual clock unavailable')
    return new RealDate(ms + 9000 - new RealDate(ms).getTimezoneOffset() * 60000).toISOString()
  }
  for (let sec = 0; sec <= 24; sec++) {
    sample(c, await synchronize(sync, read), sync.skew)
    if (sec < 5) assert.equal(sync.skew, 0)
    else assert.equal(sync.skew, 9000)
    assert.equal(c.live, sec < 9 ? 1439 : 0)
    if (sec === 9) assert.equal(c.age, 0)
    ms += 1000
  }
  assert.equal(reads, 4)
  ms += 47 * 60000
  sample(c, await synchronize(sync, read), sync.skew)
  assert.equal(c.live, 47)
  assert.equal(c.age, -1)
  assert.equal(reads, 5)
})
