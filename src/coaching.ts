import type { Move } from './catalog'
import type { Profile } from './model'

// A short cue for the player, a common mistake, and simpler alternatives.
export const coaching: Record<Move, [string, string, ...Move[]]> = {
  chestStretch: [
    'Elbows gently back. Breathe freely.',
    'Lower your arms if your shoulders feel pinched.',
    'roll',
  ],
  backStretch: [
    'Reach forward. Spread your shoulder blades.',
    'Relax your neck and avoid shrugging.',
    'roll',
  ],
  shoulderStretch: [
    'Guide one arm across your chest.',
    'Support above the elbow. Don’t force the joint.',
    'roll',
  ],
  sideStretch: [
    'Slide your hand down your outer thigh.',
    'Keep your hips still. Don’t twist or bounce.',
    'warm',
  ],
  hamStretch: [
    'Heel forward, toes up. Hinge gently.',
    'Keep your back long and avoid locking your knee.',
    'prep',
  ],
  quadStretch: [
    'Hold the wall. Ease one heel toward your seat.',
    'Skip if you cannot reach comfortably. Don’t pull hard.',
    'prep',
  ],
  calfStretch: [
    'Hands on wall. Keep your back heel down.',
    'Keep both feet facing forward. Don’t bounce.',
    'prep',
  ],
  hipStretch: [
    'Hold behind your thigh. Ease your knee in.',
    'Keep your head down and avoid pressing on the knee.',
    'march',
  ],
  diamond: [
    'Keep elbows close and press evenly.',
    'Use a wider grip if the close position feels uncomfortable.',
    'wall',
    'slide',
  ],
  kneel: [
    'Keep a straight line to your knees.',
    'Avoid lifting your hips or holding your breath.',
    'brace',
    'reach',
  ],
  hang: [
    'Keep your feet supported.',
    'Avoid suddenly loading your shoulders or losing your grip.',
    'squeeze',
    'slide',
  ],
  negative: [
    'Step up, then lower slowly.',
    'Do not jump to the bar. Keep your feet supported if you cannot control the descent.',
    'squeeze',
    'slide',
  ],
  pullup: [
    'Pull down with your elbows.',
    'Avoid swinging or dropping from the bar.',
    'squeeze',
    'slide',
  ],
  march: [
    'Step softly and let your arms swing.',
    'Avoid stamping or forcing high knees.',
    'prep',
    'roll',
  ],
  prep: ['Tap your heel and roll your shoulders.', 'Don’t lock the supporting knee.', 'march', 'roll'],
  warm: [
    'Step out and reach forward. Change sides.',
    'Keep steps small enough to stay balanced.',
    'march',
    'prep',
  ],
  cool: [
    'Slow your steps and let your breathing settle.',
    'Keep moving gently instead of stopping abruptly.',
    'march',
    'roll',
  ],
  sit: [
    'Lean forward slightly. Stand up, then sit slowly.',
    'Keep your feet down. Avoid dropping into the chair.',
    'hinge',
    'calf',
  ],
  squat: [
    'Send hips back and keep heels down.',
    'Avoid letting your knees cave inward.',
    'sit',
    'hinge',
  ],
  pulse: ['Lower for three counts, then stand tall.', 'Don’t bounce at the bottom.', 'squat', 'sit'],
  goblet: [
    'Hug the weight close. Sit your hips back.',
    'Don’t let the weight pull your chest down.',
    'squat',
    'sit',
  ],
  wall: [
    'Bend your elbows. Press away in one line.',
    'Avoid sagging hips. Step closer to lighten the load.',
    'slide',
    'squeeze',
  ],
  push: [
    'Lower chest and hips together. Press up.',
    'Avoid shrugging or letting your hips drop.',
    'knee',
    'wall',
  ],
  knee: [
    'Keep your shoulders, hips and knees aligned.',
    'Don’t bend at the hips or flare your elbows out.',
    'wall',
    'slide',
  ],
  press: [
    'Press above your chest. Lower slowly.',
    'Don’t bounce your elbows off the floor.',
    'wall',
    'slide',
  ],
  hinge: [
    'Soften knees and push hips straight back.',
    'Keep your spine long. Avoid rounding to reach lower.',
    'kick',
    'calf',
  ],
  deadlift: [
    'Slide weights close to your legs. Stand tall.',
    'Keep your neck in line with your back.',
    'hinge',
    'kick',
  ],
  row: [
    'Pull toward your ribs. Lower with control.',
    'Keep your torso still. Don’t jerk the weights.',
    'squeeze',
    'slide',
  ],
  squeeze: [
    'Pull your elbows back to form a W.',
    'Keep shoulders away from your ears.',
    'roll',
    'slide',
  ],
  curl: [
    'Curl with thumbs up. Keep elbows close.',
    'Don’t swing your torso to lift the weights.',
    'squeeze',
    'roll',
  ],
  calf: [
    'Rise on your toes, then lower slowly.',
    'Hold the support. Keep ankles from rolling out.',
    'balance',
    'march',
  ],
  lift: [
    'Hold on. Lift one leg sideways and return.',
    'Keep toes forward and avoid leaning to the side.',
    'balance',
    'march',
  ],
  bridge: [
    'Press through your heels to lift your hips.',
    'Stop before your lower back arches.',
    'kick',
    'hinge',
  ],
  split: [
    'Step back and bend gently. Switch legs.',
    'Keep your front heel planted. Avoid a narrow stance.',
    'sit',
    'lift',
  ],
  taps: [
    'Step out and sweep arms up, then switch.',
    'Stay grounded. Keep your shoulders relaxed.',
    'warm',
    'march',
  ],
  stride: [
    'Lift one knee and swing the opposite arm.',
    'Avoid leaning backward to lift your knees higher.',
    'march',
    'prep',
  ],
  skate: [
    'Step sideways. Tap the other foot behind.',
    'Avoid twisting the standing knee or jumping.',
    'warm',
    'march',
  ],
  box: [
    'Alternate light punches. Return to guard.',
    'Don’t snap your elbows straight.',
    'squeeze',
    'roll',
  ],
  reach: [
    'Bring one knee toward your opposite hand.',
    'Stay tall. Don’t pull your head toward your knee.',
    'march',
    'balance',
  ],
  crunch: [
    'Bring one knee toward the same elbow.',
    'Avoid pulling on your neck or forcing contact.',
    'reach',
    'march',
  ],
  bug: [
    'Lower the opposite arm and heel. Switch.',
    'Shorten your reach if your back begins to arch.',
    'brace',
    'reach',
  ],
  dog: [
    'Reach the opposite arm and leg. Switch.',
    'Keep hips level. Don’t lift the leg above your back.',
    'kick',
    'reach',
  ],
  plank: [
    'Keep your hips level. Breathe steadily.',
    'Avoid holding your breath or letting your back sag.',
    'brace',
    'reach',
  ],
  brace: [
    'Lean on your forearms. Hold a straight line.',
    'Don’t let your waist sink toward the wall.',
    'slide',
    'squeeze',
  ],
  balance: [
    'Hold on. Tap one foot forward and back.',
    'Keep the standing knee soft. Don’t rush the switch.',
    'prep',
    'march',
  ],
  roll: [
    'Lift, roll back and lower your shoulders.',
    'Keep your chin level. Don’t circle your head.',
    'prep',
    'march',
  ],
  slide: [
    'Slide your forearms up the wall and lower.',
    'Avoid arching your back or shrugging.',
    'roll',
    'squeeze',
  ],
  kick: [
    'Hold on. Move one leg back and switch.',
    'Keep your trunk upright. Avoid arching your back.',
    'balance',
    'march',
  ],
}

export function substitutions(move: Move, p: Profile, used: Move[] = []): Move[] {
  const safe: Move[] = [
    'march',
    'roll',
    'prep',
    'squeeze',
    'warm',
    'balance',
    'slide',
    'calf',
    'kick',
    'lift',
    'brace',
    'reach',
  ]
  const choices = Array.from(new Set([...(coaching[move].slice(2) as Move[]), ...safe])).filter((m) => {
    if (m === move || used.includes(m)) return false
    if (m === 'squat' && (p.gentle || p.lower === 0 || p.level === 'Beginner')) return false
    if (m === 'sit' && p.gentle) return false
    if (m === 'knee' && (p.standing || p.gentle || p.upper === 0 || p.level === 'Beginner')) return false
    return true
  })
  const preferred = choices.filter((m) => !p.easier?.includes(m))
  return preferred.length ? preferred : choices
}
export const movementGroups: Record<string, Move[]> = {
  'Warm-up & mobility': ['march', 'prep', 'warm', 'roll', 'slide', 'cool'],
  'Cooldown stretches': [
    'chestStretch',
    'shoulderStretch',
    'backStretch',
    'sideStretch',
    'hipStretch',
    'hamStretch',
    'quadStretch',
    'calfStretch',
  ],
  'Upper body': ['wall', 'knee', 'push', 'diamond', 'press', 'squeeze', 'row', 'curl'],
  'Pull-up bar': ['hang', 'negative', 'pullup'],
  'Lower body': [
    'sit',
    'squat',
    'pulse',
    'goblet',
    'hinge',
    'deadlift',
    'split',
    'calf',
    'kick',
    'lift',
    'bridge',
  ],
  'Core & balance': ['brace', 'kneel', 'plank', 'dog', 'bug', 'reach', 'crunch', 'balance'],
  Cardio: ['taps', 'stride', 'skate', 'box'],
}
