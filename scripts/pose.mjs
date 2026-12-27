// Original two-dimensional key poses in stage coordinates. Origin is above the centre of the mat.
// A pair of linked bones meets each fixed contact point through the bend on the given side.
const rad = Math.PI / 180
const wave = (t) => (1 - Math.cos(t * 2 * Math.PI)) / 2
const l = (a, b, f) => a + (b - a) * f
const add = ([x, y], a, b) => [x + a, y + b]
const mix = (a, b, f) => [l(a[0], b[0], f), l(a[1], b[1], f)]
const polar = ([x, y], angle, length) => [
  x + Math.sin(angle * rad) * length,
  y - Math.cos(angle * rad) * length,
]
function joint(a, b, length, bend) {
  const x = b[0] - a[0],
    y = b[1] - a[1],
    r = Math.hypot(x, y) || 1
  const h = (bend * Math.sqrt(Math.max(0, length * length - (r * r) / 4))) / r
  return [(a[0] + b[0]) / 2 + y * h, (a[1] + b[1]) / 2 - x * h]
}
export const durations = {
  march: 1.6,
  prep: 3.6,
  warm: 3.8,
  cool: 2.5,
  chestStretch: 5,
  backStretch: 5,
  shoulderStretch: 5,
  sideStretch: 5,
  quadStretch: 5,
  hamStretch: 5,
  calfStretch: 5,
  hipStretch: 5,
  sit: 4.2,
  squat: 3.6,
  pulse: 5.2,
  goblet: 3.8,
  wall: 3.4,
  push: 3.8,
  knee: 3.8,
  press: 3.8,
  hinge: 3.8,
  deadlift: 4,
  row: 3.6,
  squeeze: 3.8,
  curl: 3.4,
  calf: 3.2,
  lift: 5.2,
  bridge: 4,
  split: 6,
  taps: 3.4,
  stride: 1.4,
  skate: 3.4,
  box: 2.2,
  reach: 4,
  crunch: 4.6,
  bug: 6,
  dog: 6,
  plank: 4,
  brace: 4,
  balance: 5.2,
  roll: 5.6,
  slide: 4,
  kick: 5.4,
  kneel: 4,
  diamond: 4,
  hang: 4.4,
  negative: 5.6,
  pullup: 4.8,
}
export function pose(m, t) {
  const angle = t * Math.PI * 2,
    w = wave(t),
    b = Math.sin(angle),
    breath = Math.sin(angle * 2) * 0.55
  const side = t < 0.5 ? -1 : 1,
    step = wave(t * 2),
    lift = Math.sin(step * Math.PI)
  const p = {
    hip: [0, 110],
    shoulder: [0, 61],
    face: 0,
    front: false,
    scale: 1,
    legs: [],
    arms: [],
    offset: 0,
    prop: '',
    floor: false,
  }
  function body(hip, tilt = 0, face = tilt * 0.5) {
    p.hip = hip
    p.shoulder = polar(hip, tilt, 49)
    p.face = face
  }
  function leg(hip, ankle, knee = null, shoe = 0, dir = 1) {
    p.legs.push({ a: hip, b: knee ?? joint(hip, ankle, 41.6, 1), c: ankle, shoe, dir })
  }
  function arm(a, c, b = null, hand = 'fist', bend = -1) {
    p.arms.push({ a, b: b ?? joint(a, c, 27.5, bend), c, hand })
  }
  const both = (fn) => {
    fn(-1)
    fn(1)
  }
  const foot = (s, x = 0, y = 192) => [x - s * 4, y + s * 1.5]
  const armsOut = (h) =>
    both((s) => {
      const a = add(p.shoulder, -s * 2, s * 1.5)
      arm(a, add(a, 52, -h - s * 2), null, 'open')
    })
  const frontLegs = (s, ankle) => {
    const a = add(p.hip, 9 * s, 0)
    leg(a, ankle, add(mix(a, ankle, 0.5), s * 2, -1), 0, s)
  }
  const rail = ['calf', 'lift', 'kick', 'balance'].includes(m)
  // These are held poses. Only breathing moves during the timer, and the player
  // mirrors the demonstration when the second side begins.
  if (m === 'hipStretch') {
    p.floor = true
    body([10, 184], -90, -90)
    const knee = [-15, 151 - breath]
    leg([10, 184], [64, 192], joint([10, 184], [64, 192], 42, 1))
    leg([10, 184], [25, 152 - breath], knee, -70)
    both((s) => {
      const a = add(p.shoulder, s * 2, s)
      const grip = add(knee, 10 + s * 2, 16)
      arm(a, grip, joint(a, grip, 27, -1), 'grip')
    })
  } else if (m === 'quadStretch') {
    p.prop = 'wall'
    body([-4, 110], -1, 0)
    leg([-3, 110], [0, 192])
    leg([-6, 110], [-30, 115], [-10, 151], 114)
    arm(add(p.shoulder, 2, 1), [42.5, 73], null, 'wall')
    arm(add(p.shoulder, -3, 2), [-29, 110], null, 'grip', -1)
  } else if (m === 'calfStretch') {
    p.prop = 'wall'
    p.offset = 5
    body([-15, 121], 16, 8)
    leg([-16, 121], [-58, 192], [-37, 156])
    leg([-12, 121], [10, 192])
    both((s) => arm(add(p.shoulder, s * 2, s), [42.5, 74 + s * 5], null, 'wall'))
  } else if (m === 'hamStretch') {
    body([-13, 117], 26, 21)
    leg([-15, 117], [-8, 192])
    leg([-11, 117], [26, 189], [8, 153], -30)
    both((s) => {
      const a = add(p.shoulder, 2 * s, s)
      arm(a, [2 + 5 * s, 124 + s * 2], null, 'open', -1)
    })
  } else if (m === 'backStretch') {
    body([-18, 110], 5, 10)
    both((s) => {
      leg(add(p.hip, -s * 2, s), foot(s, -18))
      const a = add(p.shoulder, 3 - s * 2, s)
      arm(a, [41, 70 + s * 2], [15, 68 + s * 2 + breath], 'open')
    })
  } else if (['chestStretch', 'shoulderStretch', 'sideStretch'].includes(m)) {
    p.front = true
    const bend = m === 'sideStretch' ? 15 : 0
    body([0, 110], bend, bend)
    both((s) => {
      frontLegs(s, [s * 17, 192])
      const a = add(p.shoulder, 18 * s, 1 + (m === 'sideStretch' ? 5 * s : 0))
      if (m === 'chestStretch') arm(a, add(a, 26 * s, -21 - breath), add(a, 26 * s, 6 - breath), 'open')
      else if (m === 'shoulderStretch') {
        if (s === -1) arm(a, [32, 70], [7, 73], 'open')
        else arm(a, [6, 76], [25, 94], 'grip')
      } else arm(a, add(a, s < 0 ? -13 : 0, 51), add(a, s < 0 ? -10 : 5, 25), 'open')
    })
  } else if (rail) {
    p.front = m === 'lift'
    const rise = m === 'calf' ? 8 * w : 0
    body([p.front ? -side * 5 * step : -11, 110 - rise], 0)
    p.prop = p.front ? 'bar' : 'support'
    both((s) => {
      const f = add(p.hip, p.front ? s * 9 : -s * 3, s)
      const active = s === side
      if (p.front) frontLegs(s, [s * (16 + (active ? 29 * step : 0)), 192 - (active ? 6 * step : 0)])
      else if (m === 'kick' && active) leg(f, polar(f, 180 + 23 * step, 82), null, 12 * step)
      else if (m === 'balance' && active) {
        const travel = Math.sin(2 * angle) * Math.sin(Math.PI * ((t * 2) % 1))
        leg(
          f,
          add(foot(s, -11), travel * 32, -4 * Math.sin(4 * angle) ** 2),
          null,
          travel < 0 ? 24 * -travel : 0,
        )
      } else leg(f, foot(s, -11 + rise * 0.43, 192 - rise), null, 31 * w * (m === 'calf' ? 1 : 0))
      const a = add(p.shoulder, p.front ? 19 * s : -s * 3, 1)
      if (p.front) arm(a, [s * 31, 98], [s * 30, 85], 'grip')
      else arm(a, [31 - s * 2, 94], null, 'grip')
    })
  } else if (['squat', 'pulse', 'goblet', 'sit'].includes(m)) {
    let f =
      m === 'pulse' ? (t < 0.72 ? wave((t / 0.72) * 0.5) : wave(0.5 + ((t - 0.72) / 0.28) * 0.5)) : w
    if (m === 'sit') f = 1 - w
    const chair = m === 'sit'
    p.prop = chair ? 'chair' : ''
    const hinge = chair ? Math.min(1, 1.3 * f + 0.38 * Math.sin(Math.PI * f)) : f
    const x = chair ? 20 : 0
    body([x - (chair ? 38 : 29) * f, 110 + (chair ? 39 : 32) * f], (chair ? 24 : 32) * hinge, 10 * hinge)
    both((s) => leg(add(p.hip, -s * 3, s), foot(s, x)))
    if (m === 'goblet')
      both((s) => {
        const a = add(p.shoulder, s * 2, s * 2)
        arm(a, add(a, 15, 4), add(a, 4, 25), s === 1 ? 'bell' : 'fist')
      })
    else armsOut(6 * f)
  } else if (m === 'hinge' || m === 'deadlift' || m === 'row') {
    const f = m === 'row' ? 1 : w
    body([-6 - 17 * f, 110 + 6 * f], 52 * f, 46 * f)
    both((s) => {
      const a = add(p.shoulder, -s * 4, s * 2)
      leg(add(p.hip, -s * 3, s), foot(s, -6))
      if (m === 'row') arm(a, add(a, -2 - 23 * w, 54 - 32 * w), add(a, -2 - 25 * w, 27 - 28 * w), 'bell')
      else arm(a, add(a, 6 - 8 * f, 53), add(a, -1 - 4 * f, 26), m === 'hinge' ? 'open' : 'bell')
    })
  } else if (m === 'split') {
    const f = Math.min(1, step * 2.4),
      down = Math.max(0, (step - 0.38) / 0.62)
    body([15 - 15 * down, 110 + 30 * down], 9 * down)
    both((s) => {
      const a = add(p.hip, -s * 3, s)
      const c = foot(
        s,
        15 - (s === side ? 52 * f : 0),
        192 - (s === side ? 10 * f + 10 * Math.sin(f * Math.PI) : 0),
      )
      leg(a, c, null, s === side ? 45 * f : 0)
      const sh = add(p.shoulder, -s * 3, s * 2)
      arm(sh, add(sh, 8, 2), add(sh, -8, 24))
    })
  } else if (['wall', 'brace', 'slide'].includes(m)) {
    p.prop = 'wall'
    const plank = m === 'brace',
      slide = m === 'slide'
    const tilt = plank ? 20 + 0.5 * w : slide ? 3 : 10 + 12 * w
    const x = plank ? -28 : slide ? 10 : -35
    body(polar([x, 192], tilt, 82), tilt, tilt)
    both((s) => {
      const a = add(p.shoulder, -s * 2, s * 2)
      leg(add(p.hip, -s * 2, s), foot(s, x), null, 0)
      if (slide) arm(a, [42, 44 - 26 * w], [42, 71 - 26 * w], 'wall')
      else if (plank) arm(a, [42, 50], [42, 77], 'wall')
      else arm(a, [42, 71 + s * 3], null, 'wall', -1)
    })
  } else if (['hang', 'negative', 'pullup'].includes(m)) {
    // Fixed hands and a two-link elbow keep contact through the whole pull.
    const supported = m === 'hang'
    const lower = m === 'negative' ? wave(Math.min(1, Math.max(0, (t - 0.12) / 0.75)) * 0.5) : 1 - w
    p.front = true
    p.prop = m
    p.scale = supported ? 0.95 : 0.77
    const bar = supported ? 8 : 3
    const drop = supported ? 52.5 + 3.5 * w : 55 * lower
    body([0, bar + drop + 49])
    both((s) => {
      const a = add(p.shoulder, s * 19, 0)
      arm(a, [s * 34, bar + 3], joint(a, [s * 34, bar + 3], 27.5, -s), 'hook')
      const h = add(p.hip, s * 9, 0)
      // Move the supported foot off the step before starting the negative.
      const off = wave(Math.min(1, t / 0.16) * 0.5)
      const f = supported
        ? [s * 14, 192]
        : m === 'negative' && s === 1
          ? add(h, 26 - 23 * off, 79 + 2 * off - 5 * Math.sin(off * Math.PI))
          : add(h, s * 3, 81)
      leg(h, f, supported ? joint(h, f, 41.6, s) : mix(h, f, 0.5), 0, s)
    })
  } else if (
    ['push', 'knee', 'diamond', 'kneel', 'plank', 'dog', 'bug', 'bridge', 'press'].includes(m)
  ) {
    p.floor = true
    p.scale = m === 'bug' || m === 'dog' ? 1.34 : 1.47
    if (['push', 'knee', 'plank', 'diamond', 'kneel'].includes(m)) {
      const knee = m === 'knee' || m === 'kneel',
        hold = m === 'plank' || m === 'kneel'
      const tilt = hold ? (knee ? 74 : 83) + 0.5 * b : (knee ? 58 : 70) + (knee ? 22 : 14) * w
      if (m === 'diamond') p.prop = 'diamond'
      const anchor = knee ? [-33, 192] : [-75, 185]
      body(polar(anchor, tilt, knee ? 42 : 82), tilt, tilt)
      both((s) => {
        const h = add(p.hip, s * 1, s * 2)
        const a = add(p.shoulder, s * 2, s * 2)
        if (knee) leg(h, [-71 + s * 3, 182 + s * 2], add(anchor, 0, s * 2), 48)
        else leg(h, add(anchor, 0, s * 2), mix(h, add(anchor, 0, s * 2), 0.5), 60)
        if (hold) arm(a, [79 + s * 3, 195], [53 + s * 3, 194], 'grip')
        else if (m === 'diamond') arm(a, [37 + s, 195], null, 'palm', -1)
        else arm(a, [knee ? 47 + s * 3 : 50 + s * 3, 195], null, 'palm', -1)
      })
    } else if (m === 'dog') {
      body([-27, 150], 90, 88)
      both((s) => {
        const active = s === side
        const h = add(p.hip, s * 3, s)
        const angle = active ? 90 * step : 0
        const k = polar(h, 180 + angle, 41)
        leg(h, polar(k, active ? 267 + 3 * step : 267, 42), k, active ? 18 * step : 0)
        const a = add(p.shoulder, s * 3, s)
        const end = polar(a, 180 - (active ? 0 : 90 * step), active ? 45 : 45 + 10 * step)
        arm(a, end, mix(a, end, 0.5), active || step < 0.15 ? 'palm' : 'open')
      })
    } else {
      const bridge = m === 'bridge',
        bug = m === 'bug'
      const angle = bridge ? -90 - 28 * w : -90
      const shoulder = [-38, 184]
      body(polar(shoulder, angle + 180, 49), angle, -90)
      if (bug) p.offset = 11
      both((s) => {
        const a = add(shoulder, s * 2, s * 2)
        const h = add(p.hip, s * 2, 0)
        if (bug) {
          const f = s === side ? step : 0
          const knee = polar(h, 31 * f, 42)
          leg(h, polar(knee, 90 + 49 * f, 42), knee, -76 + 42 * f)
          const end = polar(a, s === side ? 0 : -86 * step, 55)
          arm(a, end, mix(a, end, 0.5), 'open')
        } else {
          leg(h, foot(s, 61), joint(h, foot(s, 61), 43, 1))
          if (bridge) arm(a, add(a, 53, 8), add(a, 27, 6), 'palm')
          else
            arm(
              a,
              add(a, 2 + s * (3 + 12 * w), -54 + 30 * w),
              add(a, s * (3 + 12 * w), -27 + 29 * w),
              'bell',
            )
        }
      })
    }
  } else if (['march', 'stride', 'cool', 'prep', 'box'].includes(m)) {
    const speed = m === 'stride' ? 1 : m === 'march' ? 0.61 : 0.33
    const boxing = m === 'box',
      tap = m === 'prep'
    body([boxing ? -18 : -3, 110 + (boxing ? 4 : 0) - 1.5 * step], boxing ? 6 * step : 0)
    both((s) => {
      const f = s === side ? step : 0
      const h = add(p.hip, -s * 3, s)
      if (boxing) leg(h, foot(s, -18 + s * 17))
      else if (tap)
        leg(h, foot(s, -3 + 27 * f, 192 - 3 * f - 7 * (s === side ? lift : 0)), null, -24 * f)
      else {
        const k = polar(h, 180 - 74 * f * speed, 41)
        leg(h, polar(k, 180 + 8 * f, 41), k, 6 * f)
      }
      const a = add(
        p.shoulder,
        -s * 3 + (tap ? Math.sin(2 * angle) * 3 : 0),
        s * 2 - (tap ? step * 4 : 0),
      )
      if (boxing) arm(a, add(a, 14 + 39 * f, -5 + 4 * f), add(a, 5 + 22 * f, 20 - 16 * f))
      else {
        const elbow = polar(a, 178 - 44 * s * b * speed, 27)
        arm(a, polar(elbow, 170 - 51 * speed - 41 * s * b * speed, 25), elbow)
      }
    })
  } else {
    p.front = true
    const lateral = ['taps', 'warm', 'skate'].includes(m)
    const knee = m === 'crunch' || m === 'reach'
    const sway = lateral ? side * step * (m === 'skate' ? 28 : 20) : knee ? -side * 7 * step : 0
    body([sway, 110 + (lateral ? step * 4 : 0)], m === 'crunch' ? side * 14 * step : 0, 0)
    both((s) => {
      const f = s === side ? step : 0
      const h = add(p.hip, s * 9, 0)
      if (knee) leg(h, [s * (15 + 9 * f), 192 - 39 * f], add(h, s * (3 + 21 * f), 41 - 41 * f), 0, s)
      else if (lateral) {
        const trail = m === 'skate' && s !== side ? 43 * step : 0
        const c = [
          s * (14 + 38 * f - trail),
          192 - 8 * (s === side || m === 'skate' ? lift : 0) - trail * 0.16,
        ]
        frontLegs(s, c)
      } else frontLegs(s, [s * 17, 192])
      const a = add(
        p.shoulder,
        s * (19 + (m === 'roll' ? 3 * Math.sin(angle * 2) * (t < 0.5 ? 1 : -1) : 0)),
        m === 'roll' ? -6 * step : 1 + breath,
      )
      if (m === 'squeeze') {
        arm(a, add(a, s * (33 * w - 5), 5 - 18 * w), add(a, s * (15 * w - 1), 7 + 11 * w))
      } else if (m === 'curl') {
        const elbow = add(a, s * 2, 27)
        arm(a, add(elbow, s * (4 + 13 * Math.sin(w * Math.PI)), 26 - 50 * w), elbow, 'bell')
      } else if (m === 'taps') {
        const elbow = polar(a, s * (164 - 125 * step), 27)
        arm(a, polar(elbow, s * (174 - 150 * step), 26), elbow, 'open')
      } else if (m === 'crunch') {
        arm(a, add(a, s * 1, -13 + 16 * f), add(a, s * (17 - 4 * f), 6 + 17 * f))
      } else if (m === 'reach') {
        const reach = s === side ? 0 : step
        arm(a, add(a, s * (4 - 36 * reach), 52 - 7 * reach), add(a, s * (6 - 17 * reach), 26))
      } else if (m === 'warm') {
        arm(
          a,
          add(a, s * (10 - 8 * step) + side * 18 * step, 51 - 46 * step),
          add(a, s * 7 + side * 10 * step, 26 - 11 * step),
          'open',
        )
      } else if (m === 'skate') {
        arm(a, add(a, s * (6 - 30 * (step - f)), 48 - 23 * (step - f)), add(a, s * 9, 25))
      } else arm(a, add(a, s * 6, 53), add(a, s * 5, 27), 'open')
    })
  }
  if (!p.floor && m !== 'calf' && m !== 'wall') p.shoulder[1] += breath * 0.42
  return p
}
