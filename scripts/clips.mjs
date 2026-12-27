import { createCanvas } from '@napi-rs/canvas'
import { mkdirSync, writeFileSync } from 'node:fs'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { renderer, badge } from './illustrate.mjs'
import { durations } from './pose.mjs'
const args = process.argv.slice(2)
const fn = args[0]
const selected = args.length > 1 ? args.slice(1) : Object.keys(durations)
if (fn === 'badges') {
  mkdirSync('public/skills', { recursive: true })
  const poses = {
    wall: 0.35,
    knee: 0.05,
    push: 0.12,
    diamond: 0.39,
    sit: 0,
    squat: 0.5,
    pulse: 0.31,
    goblet: 0.28,
    brace: 0.1,
    kneel: 0.1,
    plank: 0.1,
    hang: 0.5,
    negative: 0.43,
    pullup: 0.49,
  }
  for (const [move, t] of Object.entries(poses)) {
    writeFileSync('public/skills/' + move + '.webp', badge(move, t).toBuffer('image/webp', 93))
  }
} else if (fn === 'review') {
  mkdirSync('.review/poses', { recursive: true })
  const frame = renderer(480)
  for (let n = 0; n < selected.length; n += 7) {
    const group = selected.slice(n, n + 7)
    const page = createCanvas(5 * 255, group.length * 170)
    const c = page.getContext('2d')
    c.fillStyle = '#09090a'
    c.fillRect(0, 0, page.width, page.height)
    c.font = '13px Arial'
    c.fillStyle = 'white'
    group.forEach((m, k) => {
      c.fillText(m, 6, k * 170 + 13)
      for (const [i, t] of [0, 0.125, 0.25, 0.5, 0.75].entries())
        c.drawImage(frame(m, t), i * 255, k * 170 + 17, 254, 152)
    })
    writeFileSync('.review/poses/' + n + '.png', page.toBuffer('image/png'))
  }
} else if (fn === 'build') {
  const frame = renderer(840)
  const fps = 25
  mkdirSync('public/demos', { recursive: true })
  for (const m of selected) {
    const len = Math.round(durations[m] * fps)
    if (!len) throw Error('Unknown move ' + m)
    const to = 'public/demos/' + m
    writeFileSync(to + '.webp', frame(m, 0.25).toBuffer('image/webp', 89))
    const proc = spawn(
      process.env.FFMPEG_PATH || 'ffmpeg',
      [
        '-loglevel',
        'error',
        '-y',
        '-f',
        'rawvideo',
        '-pix_fmt',
        'rgba',
        '-s:v',
        '840x504',
        '-r',
        String(fps),
        '-i',
        'pipe:0',
        '-an',
        '-vcodec',
        'libx264',
        '-threads',
        '3',
        '-pix_fmt',
        'yuv420p',
        '-crf',
        '17',
        '-preset',
        'veryfast',
        '-movflags',
        '+faststart',
        to + '.mp4',
      ],
      { windowsHide: true, stdio: ['pipe', 'ignore', 'inherit'] },
    )
    const done = once(proc, 'close')
    for (let j = 0; j < len; j++) {
      const pixels = frame(m, j / len).data()
      if (!proc.stdin.write(Buffer.from(pixels))) await once(proc.stdin, 'drain')
    }
    proc.stdin.end()
    if ((await done)[0] !== 0) throw Error('Failed ' + m)
    console.log(m, len)
  }
} else
  console.log(
    'Usage: node scripts/clips.mjs badges|review|build [move names]. Set FFMPEG_PATH for a custom encoder.',
  )
