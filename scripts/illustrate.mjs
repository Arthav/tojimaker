import { createCanvas, Path2D } from '@napi-rs/canvas'
import { pose } from './pose.mjs'
const ink = '#120f19',
  skin = '#ffcc9f',
  gold = '#fff2d2',
  blush = '#c46757',
  tone = '#ec9672',
  shadow = '#814853',
  dark = '#1e2030',
  shade = '#3e425c',
  mist = '#9297b1',
  white = '#fffdf3',
  red = '#fc3926'
const paths = new Map()
function stage(ctx) {
  const c = ctx
  const path = (d, fill, stroke = null, width = 1) => {
    if (!paths.has(d)) paths.set(d, new Path2D(d))
    const p = paths.get(d)
    if (fill) {
      c.fillStyle = fill
      c.fill(p)
    }
    if (stroke) {
      c.strokeStyle = stroke
      c.lineWidth = width
      c.stroke(p)
    }
  }
  const line = (d, color = ink, width = 0.75) => path(d, null, color, width)
  const oval = (x, y, w, h, color, stroke = null, thickness = 1) => {
    c.beginPath()
    c.ellipse(x, y, w, h, 0, 0, Math.PI * 2)
    c.fillStyle = color
    c.fill()
    if (stroke) {
      c.strokeStyle = stroke
      c.lineWidth = thickness
      c.stroke()
    }
  }
  const rect = (x, y, w, h, color) => {
    c.fillStyle = color
    c.fillRect(x, y, w, h)
  }
  function group([x, y], rot, fn, sx = 1, sy = 1) {
    c.save()
    c.translate(x, y)
    c.rotate((rot * Math.PI) / 180)
    c.scale(sx, sy)
    fn()
    c.restore()
  }
  function bone(a, b, fn, len = 28) {
    const dx = b[0] - a[0],
      dy = b[1] - a[1]
    group(a, (Math.atan2(-dx, dy) * 180) / Math.PI, fn, 1, Math.hypot(dx, dy) / len)
  }
  function background() {
    const g = c.createLinearGradient(0, 0, 0, 208)
    g.addColorStop(0, '#161625')
    g.addColorStop(0.68, '#504254')
    g.addColorStop(1, '#252635')
    c.fillStyle = g
    c.fillRect(-180, 0, 360, 216)
    oval(-20, 104, 83, 83, '#b6282a')
    oval(-20, 105, 79, 79, '#e14032')
    oval(-20, 105, 74, 74, '#d03730')
    path(
      'M-180 55L-106 48L-156 58L-77 53L-180 67ZM48 67L180 44V56L110 62L151 61ZM-180 111L-65 98L-141 113L-80 108L-180 127ZM12 137L180 102V117L92 125L119 125Z',
      '#fff2d02a',
    )
    path(
      'M-180 111L-157 92L-144 110L-127 100L-78 131L-66 122L-32 140L47 133L115 87L124 92L151 68L180 102V185H-180Z',
      '#2c293a',
    )
    path(
      'M88 116L115 87L105 104L117 101L111 109L146 76L151 68L163 84L150 77L143 89L137 86L122 108L126 99Z',
      '#686074',
    )
    path(
      'M-180 107L-142 126L-130 124L-68 148L-20 153L84 138L137 113L155 119L180 106V187H-180Z',
      '#191824',
    )
    for (const x of [-150, -135, -103, -76, -61, 82, 96, 132, 160]) {
      const y = 136 + (Math.abs(x) % 13)
      rect(x, y, 17, 39, '#13121c')
      for (let j = 0; j < 3; j++) rect(x + 3, y + 5 + j * 5, 2, 1.2, '#f16948b0')
    }
    for (const x of [-141, -102, 108, 154])
      group(
        [x, 127],
        0,
        () => {
          path('M0 -37L-2 -18L-7 -8L-6 -8L-14 6L-8 4L-18 19H18L8 5L14 6L6 -7L8 -6L2 -17Z', '#191724')
        },
        0.72,
        0.9,
      )
    for (const x of [-118, 110])
      group([x, 0], 0, () => {
        path('M-3 168V72L0 54L3 72V168Z', '#191723')
        path('M-3 100L-12 89L-2 95M3 111L15 99L2 105M-1 82L-9 75L0 79', '#191723')
      })
    rect(-180, 163, 360, 1, '#78616b')
    rect(-180, 165, 360, 51, '#272637')
    for (let i = -4; i <= 4; i++) group([i * 33, 165], -i * 12, () => rect(0, 0, 0.65, 83, '#454054'))
    for (const y of [171, 182, 201]) rect(-180, y, 360, 0.65, '#514656')
    path('M-105 186H105L139 206H-139Z', '#14141f', '#676678', 0.7)
    path('M-139 206H139V208H-139Z', '#07070c')
    path('M-92 188H-63L-73 190H-98ZM92 188H62L73 190H98Z', '#ff5c46')
    for (let i = 0; i < 31; i++) {
      const x = ((i * 89) % 350) - 173,
        y = 20 + ((i * 53) % 137)
      group([x, y], -28, () => rect(0, 0, i % 4 === 0 ? 3.4 : 1.6, 0.75, i % 3 ? '#ff975a' : '#ffcaa4'))
    }
  }
  function head(front, t, supine) {
    // Headband tails follow behind the turn.
    if (!front && !supine)
      group([-9, -4], -15 + 6 * Math.sin(t * 2 * Math.PI), () => {
        path('M2 1Q-11 -5 -23 2L-18 3L-23 7Q-12 1 1 5L-15 11L-11 12L-13 15L4 4Z', red, ink, 0.9)
        line('M-3 2L-16 3M0 4L-8 9', '#9e1521', 1)
      })
    if (front) {
      path('M-12 -4L-11 7L-7 13L0 17L8 12L12 4V-9L-9 -11Z', skin, ink, 1.15)
      path('M-12 -1L-9 9L-2 15L-5 9L-3 1L2 5L8 -6Z', tone)
      for (const s of [-1, 1])
        group(
          [0, 0],
          0,
          () => {
            path('M10 1Q15 -2 13 5L10 8', tone, ink, 0.7)
            path('M1 3L9 1L7 5L3 5Z', white, ink, 0.6)
            oval(5, 3.25, 1.6, 1.85, ink)
            oval(5.6, 2.7, 0.45, 0.45, white)
            line('M1 2L8 -.6L10 -.5', ink, 1.05)
            line('M7 6L9 5', blush, 0.45)
          },
          s,
          1,
        )
      line('M0 5L-1 8L1 8M-3 11L2 10.5L4 11', ink, 0.65)
    } else {
      path('M-11 -5L-8 6L0 13L8 15L11 11L11 8L14 7L11 2L11 -6L1 -13Z', skin, ink, 1.2)
      path('M-8 5L-6 -5L12 -6L8 0L6 5L4 1L1 9L-2 6L2 13Z', tone)
      path('M3 2L10 1L9 4L6 5Z', white, ink, 0.65)
      oval(8, 3, 1.18, 1.65, ink)
      oval(8.4, 2.7, 0.4, 0.4, white)
      line('M2 -.2L10 1M8 10L11 10M7 6L5 6.7', ink, 0.8)
      path('M-6 1C-10 -3 -13 6 -6 7L-4 5', tone, ink, 0.75)
      line('M-7 5L-8 2L-6 3', blush)
    }
    path(
      'M-12 0L-16 5L-15 -3L-20 -2L-15 -9L-21 -12L-12 -13L-16 -20L-7 -17L-6 -24L-1 -20L6 -25L5 -19L16 -22L12 -16L21 -15L14 -10L18 -7L11 -5L9 -1L6 -6L-3 -1L-1 -6L-8 3L-9 -4Z',
      '#12121e',
      ink,
      1.15,
    )
    path(
      'M-16 -11L-9 -10L-12 -16L-4 -11L-5 -19L-1 -15L4 -21L1 -13L11 -18L6 -12L15 -14L8 -8L9 -11L1 -8L3 -12L-4 -8L-5 -10L-8 -7Z',
      '#44465b',
    )
    path('M-14 -16L-7 -12L-12 -13ZM0 -17L4 -22L2 -17ZM9 -13L15 -15L11 -13Z', '#9293ab')
    path('M-14 -7Q-1 -6 11 -9L12 -5Q0 -2 -12 -3Z', red, ink, 0.65)
    line('M-9 -6L8 -7', '#ffaf78', 0.6)
    path('M-11 -12L-6 -10L-4 -1L-9 -5L-11 2ZM1 -12L2 2L7 -8L5 -5L9 -11Z', ink)
    line('M-17 -13L-12 -13L-15 -19M7 -20L14 -21', '#ffb792', 0.8)
  }
  function torso(p, t) {
    const [x, y] = p.shoulder,
      [u, v] = p.hip
    // The face can stay level while the spine tilts.
    const a = (Math.atan2(x - u, v - y) * 180) / Math.PI
    group([x, y], a, () => {
      path('M-7 5L-6 -14L6 -15L8 4Z', tone, ink, 1.2)
      path('M-6 -10L7 -13L7 -7L2 -1Z', shadow)
      if (p.front) {
        path('M-7 -3L-18 0L-21 14L-15 30L-15 47L16 47L14 32L21 15L18 0L7 -3Q0 6 -7 -3Z', white, ink, 1.8)
        path(
          'M-16 2L-14 13L-4 17L1 15L14 13L11 17L-2 22L-8 20L-4 29L7 32L-10 34L11 41L-13 39L-16 23Z',
          mist,
        )
        path('M18 4L19 19L14 29L15 42L10 37L11 32L6 34L12 26Z', shade)
        path('M-18 0L-9 6L-13 5L-15 13ZM18 0L9 6L14 5L14 13Z', red)
        path('M-8 -2Q0 6 8 -2L5 3L0 6L-6 3Z', ink)
        path('M4 8L9 7L6 10L10 10L3 15L5 11L2 11Z', red)
        line('M-12 29L-6 31M-11 20L0 25M-2 43L11 39', shade, 0.8)
      } else {
        path(
          'M-6 -2L-14 2L-15 15L-11 27L-13 44L-5 49L13 46L12 35L15 23L17 15L11 1L6 -3Z',
          white,
          ink,
          1.8,
        )
        path(
          'M-12 4L-7 10L-1 17L15 19L7 22L11 25L3 24L8 32L-4 31L12 44L6 43L-12 38L-10 26L-15 15Z',
          mist,
        )
        path('M-9 0Q-1 1 4 12L-2 26L-10 35L-12 21L-15 14Z', dark)
        path('M-14 4L-9 20L-10 38L-6 27L-6 35L-11 43L-14 42L-11 23L-15 15Z', red)
        path('M5 -3L12 0L14 6L11 4Z', red)
        line('M3 26L11 28M-6 34L4 37M-3 43L6 42', shade, 0.8)
      }
      path('M-15 43L15 43L15 50L10 57L-9 57L-16 53Z', dark, ink, 1.6)
      path('M-14 44L14 44L13 47L-14 46Z', red)
      line('M-4 46L2 49L4 46M0 48L-3 55M2 49L4 54', white, 0.65)
    })
    const r = p.face * (Math.PI / 180)
    const cx = x + Math.sin(r) * 20,
      cy = y - Math.cos(r) * 20
    group([cx, cy], p.face, () => head(p.front, t, p.face === -90), 0.94, 0.94)
  }
  function leg({ a, b, c: foot, shoe, dir }, far, front) {
    bone(
      a,
      b,
      () => {
        path('M-11 1L-12 10L-6 41Q0 48 6 41L12 11L10 1Z', dark, ink, 1.4)
        path('M-5 27L9 17L5 36L0 41L-4 39L-2 34Z', shade)
        path(
          'M-10 -4Q-15 1 -13 14L-15 24L-12 22L-10 30L11 26L14 18L12 16L12 6L8 -2Z',
          '#242739',
          ink,
          1.35,
        )
        path('M-11 1L-5 5L7 3L-5 12L-9 23L5 14L-1 24L-10 26L-12 18Z', '#50546b')
        path('M-12 4L-11 24L-4 18L-10 29L-14 24Z', red)
        path('M-9 28L11 23L11 26L-9 30Z', white)
        line('M-7 5L1 6M-3 16L10 8M-1 36L5 32', ink, 0.8)
      },
      42,
    )
    bone(
      b,
      foot,
      () => {
        path('M-6 -2Q-9 10 -7 17L-4 28L-4 40L4 41L7 13L6 0L1 -3Z', dark, ink, 1.5)
        path('M-3 2L3 6L2 18L-1 30L-5 13Z', shade)
        path('M-5 28L5 26L4 41H-5Z', white, ink, 0.7)
        path('M-5 31L4 29V32L-4 34Z', red)
        line('M-3 8L2 10M-4 14L-1 22', mist, 0.7)
      },
      42,
    )
    group(
      foot,
      shoe,
      () => {
        path('M-5 -3L3 -2L11 2Q17 2 16 7L12 8H-6L-7 4Z', red, ink, 1.2)
        path('M-5 -2L-2 4L7 0L4 5L-5 6Z', dark)
        path('M-7 5L7 6L16 4L16 7L10 8H-6Z', white, ink, 0.7)
        line('M4 0L2 2M6 1L4 3M8 2L6 4', white, 0.7)
      },
      dir * (front ? 0.72 : 1),
      1,
    )
    if (far) {
      bone(a, b, () => path('M-10 -1H10L6 41H-5Z', '#0a0b1b55'), 42)
    }
  }
  function arm({ a, b, c: end, hand }, far) {
    const main = far ? tone : skin,
      side = far ? shadow : blush
    bone(a, b, () => {
      path('M-7 8Q-10 0 -5 -5Q-1 -9 5 -6Q11 -1 8 9Q10 18 5 27L-5 28L-7 19L-8 17Z', main, ink, 1.35)
      path('M-7 3Q-6 -5 1 -6L6 -3L1 -3L-3 3L0 8L-3 11L2 21L0 17L4 26L-5 28L-7 16Z', side)
      path('M1 -4Q7 -4 6 5L3 7L4 1L0 -2ZM5 10L7 14L6 20L4 22Z', far ? skin : gold)
      line('M-5 9L-1 11L2 9M-6 13L-4 17M3 24L6 21', shadow, 0.7)
    })
    bone(b, end, () => {
      path('M-5 -1Q-9 6 -5 14L-3 27H4L5 18Q10 4 5 0L1 -3', main, ink, 1.1)
      path('M-6 1L-2 3L-1 10L1 6L-1 21L-4 18Z', side)
      path('M-5 16L6 15L5 26H-4Z', dark, ink, 0.8)
      line('M-4 19L5 17M-4 22L5 20', red, 1.4)
      line('M-3 25L4 23', white, 1)
    })
    const deg =
      hand === 'wall' || hand === 'hook'
        ? 180
        : hand === 'palm' || hand === 'grip'
          ? -85
          : (Math.atan2(b[0] - end[0], end[1] - b[1]) * 180) / Math.PI
    group(end, deg, () => {
      if (['wall', 'open', 'palm'].includes(hand)) {
        path('M-3 -1L4 -1L5 5L3 12L1 13L-3 11L-4 7L-6 4L-5 2Z', main, ink, 1)
        line('M-4 3L-2 6M-2 8L-1 11M.5 8V12M3 7L2 11', shadow, 0.65)
      } else {
        path('M-4 -1L3 -1L6 3L4 8L0 9L-5 6L-6 2Z', main, ink, 1)
        path('M-5 2L0 5L5 4L4 8L0 9L-5 6Z', side)
        line('M-4 1L0 4L3 3M-2 5L-3 7M1 6L0 8', ink, 0.7)
      }
    })
    if (hand === 'bell')
      group(end, 0, () => {
        path('M-9 -4L-4 -9L5 -9L10 -4L10 5L5 10H-4L-9 5Z', shade, ink, 1.6)
        path('M-7 -4L-4 -7H4L8 -4L4 7H-5Z', dark, ink, 1)
        oval(0, 0, 3.3, 3.3, red, ink, 1)
        line('M-9 2V-4L-4 -9H5', white, 0.9)
      })
  }
  function props(p) {
    if (['hang', 'negative', 'pullup'].includes(p.prop)) {
      const y = p.prop === 'hang' ? 11 : 3
      for (const x of [-77, 77]) {
        rect(x - 5, y - 5, 10, 202 - y, ink)
        rect(x - 3, y - 4, 6, 200 - y, shade)
        rect(x - 2, y - 4, 1.5, 200 - y, mist)
        rect(x - 10, 195, 20, 5, ink)
        rect(x - 6, y - 4, 12, 9, red)
      }
      rect(-82, y - 3, 164, 6, ink)
      rect(-81, y - 2, 162, 3.5, mist)
      rect(-81, y - 2, 162, 1.2, white)
      for (const x of [-43, 25]) rect(x, y - 3, 18, 6, shade)
      if (p.prop === 'negative') {
        path('M26 141H57L61 200H23Z', shade, ink, 1.6)
        rect(25, 139, 34, 6, red)
        rect(25, 139, 34, 1.5, white)
      }
    }
    if (p.prop === 'diamond') {
      // Overhead inset makes the narrow grip legible in a side-on clip.
      oval(-92, 112, 26, 26, dark, white, 1)
      for (const s of [-1, 1])
        group(
          [-92, 112],
          0,
          () => {
            path(
              'M6 14L4 8L0 5Q-1 2 2 2L7 4L8 -2L0 -13Q0 -16 3 -15L11 -6L7 -15Q8 -18 10 -15L15 -6L13 -12Q14 -15 16 -12L19 -4L19 -9Q21 -11 22 -7L21 1L15 11L13 16Z',
              skin,
              ink,
              0.8,
            )
            path('M4 12L14 15L12 21L2 18Z', red, ink, 0.8)
          },
          s,
          1,
        )
    }
    if (p.prop === 'chair') {
      rect(-68, 81, 6, 115, dark)
      rect(-68, 81, 7, 57, '#8b8d9b')
      rect(-63, 157, 52, 7, dark)
      rect(-66, 153, 56, 7, '#ff6b49')
      for (const x of [-63, -18]) {
        rect(x, 160, 6, 40, '#878498')
        rect(x, 193, 7, 7, ink)
      }
      rect(-62, 174, 46, 4, '#878498')
    }
    if (p.prop === 'wall') {
      rect(47, 10, 11, 190, '#b8b5bf')
      rect(48, 10, 3, 190, white)
      rect(54, 15, 1.5, 185, '#e3312a')
      for (let i = 0; i < 10; i++) rect(58, 10 + i * 19, 6, 1.4, mist)
    }
    if (p.prop === 'support' || p.prop === 'bar') {
      const x = p.prop === 'bar' ? -44 : 25,
        y = p.prop === 'bar' ? 98 : 94
      rect(x, y, 88, 6, '#9898a6')
      rect(x, y + 1, 88, 1.5, white)
      for (const n of [x + 1, x + 80]) {
        rect(n, y + 6, 6, 200 - y - 6, '#70758a')
        rect(n, y + 6, 1, 200 - y - 6, white)
        rect(n - 2, 196, 10, 4, ink)
      }
    }
  }
  return {
    background,
    draw(p, t, badge = false) {
      if (!badge) oval(0, 201, p.floor ? 133 : 58, 5, '#070611aa')
      group(
        [p.offset * p.scale, 200 * (1 - p.scale)],
        0,
        () => {
          if (p.prop !== 'bar') props(p)
          if (!p.front) arm(p.arms[0], true)
          leg(p.legs[0], !p.front, p.front)
          leg(p.legs[1], false, p.front)
          torso(p, t)
          if (p.prop === 'negative' || p.prop === 'pullup') {
            // The bar is in front of the chest but behind the chin at the top.
            rect(-48, 0, 96, 6, ink)
            rect(-48, 1, 96, 2, mist)
          }
          if (p.prop === 'bar') props(p)
          if (p.front) arm(p.arms[0], false)
          arm(p.arms[1], false)
        },
        p.scale,
        p.scale,
      )
    },
  }
}
// Frame each native pose directly for small badges. The wide video poster would crop off limbs.
export function badge(move, t) {
  const p = pose(move, t)
  const side = p.floor ? 300 : 224
  const canvas = createCanvas(220, 220)
  const c = canvas.getContext('2d')
  c.lineJoin = c.lineCap = 'round'
  c.translate(110, 110)
  c.scale(220 / side, 220 / side)
  c.translate(0, p.floor ? -151 : -109)
  if (p.prop === 'diamond') p.prop = ''
  stage(c).draw(p, t, true)
  return canvas
}

export function renderer(width = 840) {
  const height = width * 0.6
  const backdrop = createCanvas(width, height)
  const bg = backdrop.getContext('2d')
  bg.scale(width / 360, width / 360)
  bg.translate(180, 0)
  stage(bg).background()
  const canvas = createCanvas(width, height)
  const c = canvas.getContext('2d')
  c.lineJoin = 'round'
  c.lineCap = 'round'
  const actor = stage(c)
  return (move, t) => {
    c.drawImage(backdrop, 0, 0)
    c.save()
    c.scale(width / 360, width / 360)
    c.translate(180, 0)
    actor.draw(pose(move, t), t)
    if (move === 'negative') {
      // Reset the demonstration without showing an unassisted ascent.
      c.fillStyle = 'rgba(15,15,25,' + Math.max(0, 1 - Math.min(t, 1 - t) * 14) + ')'
      c.fillRect(-180, 0, 360, 216)
    }
    c.restore()
    return canvas
  }
}
