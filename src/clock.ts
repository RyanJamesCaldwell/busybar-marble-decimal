import { wallMs } from './time.ts'
import { duration, next } from './movement.ts'

export function clock() {
  return {
    live: -1,
    shown: -1,
    seconds: 0,
    age: -1,
    guide: false,
    half: false,
    demo: false,
    last: NaN,
    offset: NaN,
    boundary: NaN,
    cue: NaN,
    expires: NaN,
  }
}
export type Clock = ReturnType<typeof clock>

function restore(c: Clock) {
  c.demo = false
  c.shown = c.live
  c.cue = c.boundary = c.expires = NaN
  c.age = -1
}

// Re-sample civil fields even while showing a demonstration. Never advance
// a live minute by counting callbacks. A discontinuity invalidates motion.
export function sample(c: Clock, d: Date, skew = 0) {
  const now = d.getTime(),
    offset = d.getTimezoneOffset()
  const wall = wallMs(d, skew)
  const live = isFinite(wall) ? ((Math.floor(wall / 60000) % 1440) + 1440) % 1440 : -1
  const elapsed = now - c.last
  const contiguous = elapsed >= 0 && elapsed < 1800 && c.offset === offset
  c.live = live
  c.seconds = live < 0 ? 0 : ((Math.floor(wall / 1000) % 60) + 60) % 60
  if (!contiguous || now >= c.expires) restore(c)
  if (c.demo) {
    if (now >= c.cue) {
      c.shown = next(c.shown, 1)
      c.boundary = c.cue
      c.cue = NaN
    }
  } else if (live !== c.shown) {
    c.boundary = live === next(c.shown, 1) ? now - (wall % 60000) : NaN
    c.shown = live
  }
  c.age = now >= c.boundary && now - c.boundary < duration(c.shown) ? now - c.boundary : -1
  c.last = now
  c.offset = offset
}

export function input(c: Clock, e: BusyInputEvent) {
  if (e.key === 'encoder' && c.live >= 0) {
    if (!c.demo) {
      c.demo = true
      c.shown = e.delta > 0 ? 719 : 779
      c.cue = c.last + 1600
      c.boundary = NaN
    } else {
      // All further detents are literal minute steps. Never queue a replay.
      c.shown = next(c.shown, e.delta)
      c.cue = NaN
      c.boundary = e.delta > 0 ? c.last : NaN
    }
    c.expires = c.last + 30000
  } else if (e.key === 'start' && e.action === 'short') {
    restore(c)
    c.guide = false
  } else if (e.key === 'ok') {
    if (e.action === 'short') c.guide = !c.guide
    if (e.action === 'long') c.half = !c.half
  }
}
