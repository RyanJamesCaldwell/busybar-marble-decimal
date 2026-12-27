// /api/time carries the device's local civil fields. Date supplies sub-second
// intervals only. These can disagree after editing the clock in the emulator.
export function calibration() {
  return { skew: 0, last: NaN, offset: NaN, due: 0 }
}
type Calibration = ReturnType<typeof calibration>
export function wallMs(d: Date, skew = 0) {
  return d.getTime() - d.getTimezoneOffset() * 60000 + skew
}
export function correction(before: Date, after: Date, timestamp: string, skew: number) {
  // Read the civil component literally, without converting its offset through
  // the host timezone. Ignore incomplete, impossible or stale samples.
  if (!/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(\.\d+)?(Z|[+-]\d\d:\d\d)$/.test(timestamp)) return NaN
  const field = (i: number) => Number(timestamp.slice(i, i + 2))
  const y = Number(timestamp.slice(0, 4)),
    month = field(5) - 1,
    day = field(8)
  const hh = field(11),
    mm = field(14),
    ss = field(17)
  const civil = Date.UTC(y, month, day, hh, mm, ss)
  const check = new Date(civil)
  const latency = after.getTime() - before.getTime()
  if (
    check.getUTCFullYear() !== y ||
    check.getUTCMonth() !== month ||
    check.getUTCDate() !== day ||
    hh > 23 ||
    mm > 59 ||
    ss > 59 ||
    latency < 0 ||
    latency > 1000
  )
    return NaN
  // Preserve fractional precision when the quoted second overlaps the
  // request. Otherwise rebase directly, never integrate the error.
  if (wallMs(before, skew) < civil + 1000 && wallMs(after, skew) >= civil) return skew
  return civil - wallMs(after)
}

export async function synchronize(state: Calibration, read: () => Promise<string>) {
  const d = new Date(),
    now = d.getTime(),
    gap = now - state.last
  const jump = !(gap >= 0 && gap < 1800) || d.getTimezoneOffset() !== state.offset
  state.last = now
  state.offset = d.getTimezoneOffset()
  if (!isFinite(now)) {
    state.skew = 0
    return d
  }
  if (!jump && now < state.due) return d
  if (jump) state.skew = 0
  // Keep the last good calibration on a transient failure. The very first
  // fallback is the device's own Date. Never block display updates on retries.
  let stamp = ''
  try {
    stamp = await read()
  } catch {
    /* Schedule the next check below. */
  }
  const end = new Date()
  const value = correction(d, end, stamp, state.skew)
  if (isFinite(value)) state.skew = value
  const civil = wallMs(end, state.skew)
  const toBoundary = 60000 - (civil % 60000)
  state.due = end.getTime() + (isFinite(value) ? Math.min(15000, toBoundary) : 5000)
  return end
}
