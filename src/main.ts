import { calibration, synchronize } from './time.ts'
import { device } from '@shared/device'
import type { DisplayDrawParams } from '@busy-app/busy-lib'
import manifest from './appmeta/manifest.json'
import { clock, input, sample } from './clock.ts'
import { pose, newPose } from './movement.ts'
import { paint, xpm } from './front.ts'
import { back, type Plate } from './back.ts'

const APP = manifest.id
function main() {
  const sync = calibration()
  const readTime = async () => (await device.TimeGet()).timestamp
  const c = clock(),
    p = newPose()
  let stopped = false,
    busy = false,
    dirty = false
  let timer = 0,
    retry = 0,
    previous = '',
    backKey = '',
    plates: Plate[] = [],
    lastTick = -1
  function schedule(ms: number) {
    if (timer) clearTimeout(timer)
    if (!stopped)
      timer = setTimeout(() => {
        timer = 0
        wake()
      }, ms)
  }
  async function draw() {
    const now = await synchronize(sync, readTime)
    if (stopped) return
    sample(c, now, sync.skew)
    const key = [c.live, c.half, c.demo ? c.shown : -1, c.guide].join('/')
    const elements: DisplayDrawParams['elements'] = []
    let data = previous
    const tick = c.demo ? -1 : Math.floor(c.seconds / 4)
    if (key !== backKey || c.age >= 0 || dirty || tick !== lastTick) {
      pose(p, c.shown, c.age)
      paint(p, c.shown, c.half, c.demo, c.seconds)
      data = xpm()
      if (data !== previous)
        elements.push({ type: 'xpmbitmap', id: 'movement', display: 'front', data })
    }
    const updated = key === backKey ? plates : back(c)
    if (updated !== plates) {
      for (let i = 0; i < updated.length; i++) {
        const old = backKey ? plates[i] : undefined,
          item = updated[i]
        if (!old || old.path !== item.path || old.x !== item.x || old.y !== item.y)
          elements.push(item)
      }
    }
    dirty = false
    if (plates.length > updated.length) {
      await device.DisplayClear({
        application_name: APP,
        element_ids: plates.slice(updated.length).map((a) => a.id),
      })
    }
    if (stopped) return
    // Draw may have reached the panel even if its reply is lost. Retain
    // the possible IDs so a mode change during backoff can remove them.
    plates = updated
    if (elements.length) await device.DisplayDraw({ application_name: APP, priority: 50, elements })
    lastTick = tick
    previous = data
    backKey = key
  }
  function finish() {
    busy = false
    if (stopped) return
    const now = Date.now()
    let wait = isFinite(now) ? 1000 - ((now + sync.skew) % 1000) : 1000
    if (c.age >= 0) {
      dirty = true // Includes the settled pose after the final animated frame.
      wait = Math.min(wait, Math.max(8, 56 - (now - c.last)))
    }
    if (c.cue > now) wait = Math.min(wait, c.cue - now)
    if (c.expires > now) wait = Math.min(wait, c.expires - now)
    schedule(retry || (dirty && c.age < 0 ? 1 : wait))
  }
  function wake() {
    if (stopped) return
    if (busy) {
      dirty = true
      return
    }
    busy = true
    void draw().then(
      () => {
        retry = 0
        finish()
      },
      (err: unknown) => {
        if (!retry) console.error(APP, String(err))
        retry = Math.min(8000, retry ? retry * 2 : 500)
        previous = backKey = ''
        finish()
      },
    )
  }
  const unbind = listen('input', (e) => {
    if (stopped) return
    if (e.key === 'back' && e.action === 'short') {
      stopped = true
      if (timer) clearTimeout(timer)
      setTimeout(unbind, 0)
    } else if (
      e.key === 'encoder' ||
      e.action === 'short' ||
      (e.key === 'ok' && e.action === 'long')
    ) {
      sample(c, new Date(), sync.skew)
      input(c, e)
      dirty = true
      if (!retry) wake()
    }
  })
  wake()
}
main()
