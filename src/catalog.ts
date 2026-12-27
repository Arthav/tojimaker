export const builds = {
  lean: { name: 'Lean', focus: 'Cardio & endurance' },
  athletic: { name: 'Athletic', focus: 'Strength & agility' },
  power: { name: 'Power', focus: 'Muscle & strength' },
} as const
export type Build = keyof typeof builds
export const buildKeys = Object.keys(builds) as Build[]

// Both libraries accept common spellings such as "push ups", "push-ups" and "pushups".
const searchKey = (value: string) => value.toLowerCase().replace(/[\s\p{Dash_Punctuation}]+/gu, '')
export function matchesSearch(query: string, ...fields: string[]) {
  const key = searchKey(query)
  const singular = key.length > 3 ? key.replace(/(ss|ch|sh|x)es$/, '$1').replace(/([^s])s$/, '$1') : key
  return searchKey(fields.join(' ')).includes(singular)
}

export const portrait = (build: Build, style: number, avatar = false) =>
  '/art/' + build + style + (avatar ? '-avatar' : '') + '.webp'

export const moves = {
  march: [
    'Easy march',
    'Start with small, quiet steps in place. Let your arms swing loosely. Gradually pick up the pace.',
  ],
  prep: [
    'Heel taps & rolls',
    'Tap one heel forward at a time. Keep your supporting knee soft. Add slow shoulder rolls when ready.',
  ],
  warm: [
    'Step & reach',
    'Step gently to the side, reach forward, then bring your feet together. Switch sides and gradually widen your steps.',
  ],
  cool: [
    'Slow walk',
    'Walk at an easy pace and gradually slow down. Relax your shoulders and let your breathing settle. Take longer if you need it.',
  ],
  sit: [
    'Chair stand',
    'Set a sturdy, non-rolling chair against a wall. Plant both feet, lean slightly forward and stand. Sit back down slowly, using your hands for support as needed.',
  ],
  squat: [
    'Bodyweight squat',
    'Stand with feet about shoulder-width apart. Send hips back, knees following toes. Keep heels down and stand tall from a comfortable depth.',
  ],
  pulse: [
    'Tempo squat',
    'Keep your chest up. Lower for three counts, tracking knees over toes, then press through both feet to stand. Work in a comfortable range.',
  ],
  goblet: [
    'Goblet squat',
    'Hold one light dumbbell close to your chest. Sit your hips back, knees tracking over toes. Push the floor away to stand.',
  ],
  wall: [
    'Wall push-up',
    'Place palms on a solid wall at chest height. Keep a straight line from head to heels. Bend elbows to bring your chest toward the wall, then press away.',
  ],
  push: [
    'Push-up',
    'Place hands just outside shoulder width. Brace your trunk and lower your chest with elbows angled slightly back. Press up. Lower knees if needed.',
  ],
  knee: [
    'Knee push-up',
    'With knees padded, keep shoulders, hips and knees in line. Bend elbows slightly back, lower your chest and press evenly through your palms.',
  ],
  press: [
    'Dumbbell floor press',
    'Lie on your back, knees bent, with light dumbbells over your chest. Lower until upper arms gently touch the floor. Press smoothly up.',
  ],
  hinge: [
    'Hip hinge',
    'Soften your knees. Keeping your back long, send hips backward until you feel tension in the backs of your thighs. Squeeze your glutes to stand.',
  ],
  deadlift: [
    'Dumbbell hinge',
    'Hold light weights near your thighs. Soften your knees and shift hips back. Slide weights close to your legs and return to standing with a long spine.',
  ],
  row: [
    'Dumbbell row',
    'Hinge at your hips, keeping a long spine. Draw light weights toward your lower ribs, elbows close to your sides. Lower with control.',
  ],
  squeeze: [
    'Standing W pulls',
    'Stand tall and reach arms forward. Draw elbows gently back to make a W. Squeeze shoulder blades together without shrugging, then reach again.',
  ],
  curl: [
    'Hammer curl',
    'Stand tall with light dumbbells by your sides, palms facing in. Keep elbows close to your body. Curl up slowly without swinging, then lower.',
  ],
  calf: [
    'Calf raise',
    'Rest fingertips on a stable support. Rise onto the balls of both feet, hold briefly, then lower your heels slowly.',
  ],
  lift: [
    'Side leg lift',
    'Hold a stable support. Keep hips level as you lift one straight leg slightly to the side. Lower with control, alternating sides.',
  ],
  bridge: [
    'Glute bridge',
    'Lie on your back with knees bent, feet flat. Press through your heels and lift hips without arching. Pause and lower slowly.',
  ],
  split: [
    'Reverse lunge',
    'Step back with one foot, bend both knees within a comfortable range and keep the front foot planted. Return to standing and alternate sides.',
  ],
  taps: [
    'Step jacks',
    'Step one foot out to the side as you sweep both arms upward to a comfortable height. Step in and lower your arms. Alternate sides.',
  ],
  stride: [
    'Power march',
    'Stand tall, lift alternate knees and pump your arms. Land gently, keeping a rhythm that lets you speak in sentences.',
  ],
  skate: [
    'Skater steps',
    'Take a wide step sideways and tap the other foot behind you. Bend your knees slightly. Shift across to the other side without jumping.',
  ],
  box: [
    'Shadow boxing',
    'Keep a soft bend in your knees. Alternate light straight punches at chest height. Stop short of locking the elbows, returning hands to guard.',
  ],
  reach: [
    'Cross-body knees',
    'Lift one knee toward the opposite hand. Stand tall as you lower it. Alternate slowly, holding a stable support if needed.',
  ],
  crunch: [
    'Standing side crunch',
    'Stand tall, bring your right knee gently toward the right elbow, then lower. Alternate sides, keeping the movement small and controlled.',
  ],
  bug: [
    'Dead bug',
    'Lie on your back, knees above hips and arms up. Slowly lower one heel and the opposite arm without arching your back. Return and switch.',
  ],
  dog: [
    'Bird dog',
    'Start on hands and knees. Reach one leg back and the opposite arm forward. Keep hips level. Return to center before changing sides.',
  ],
  plank: [
    'Forearm plank',
    'Stack shoulders over elbows, support yourself on knees or toes and brace gently. Keep hips level and breathe. Rest whenever form starts to slip.',
  ],
  brace: [
    'Wall plank',
    'Set forearms against a wall and step back slightly. Keep your head, hips and heels aligned. Brace gently and breathe steadily.',
  ],
  balance: [
    'Supported toe taps',
    'Hold a steady support, shift your weight to one leg and tap the other foot forward and back. Repeat on the other side.',
  ],
  roll: [
    'Shoulder rolls',
    'Stand comfortably and circle both shoulders slowly up, back and down. Change direction halfway. Keep the motion easy.',
  ],
  slide: [
    'Wall slides',
    'Face a wall, resting your forearms against it. Stand tall and slowly slide your arms upward within a comfortable range. Lower without shrugging.',
  ],
  kick: [
    'Standing hip extension',
    'Hold a stable support. Keeping your torso upright, extend one leg slightly behind you. Avoid arching your back. Lower and switch sides.',
  ],
  chestStretch: [
    'Chest stretch',
    'Stand tall. Lift your bent arms to a comfortable height. Ease your elbows back and gently draw your shoulder blades together. Hold without arching your back.',
  ],
  backStretch: [
    'Upper back stretch',
    'Stand tall with soft knees. Bring your hands together in front of your chest. Reach forward gently, letting your shoulder blades spread. Keep your neck relaxed.',
  ],
  shoulderStretch: [
    'Shoulder stretch',
    'Bring one arm across your chest. Support the upper arm with the other hand and draw it gently closer. Keep the shoulder down. Repeat on the other side.',
  ],
  sideStretch: [
    'Side stretch',
    'Stand with your feet hip-width apart. Slowly slide one hand down the outside of your thigh. Stop at a gentle stretch along the other side of your waist. Return upright and switch sides.',
  ],
  hamStretch: [
    'Hamstring stretch',
    'Place one heel a small step ahead, toes up. Soften your supporting knee. Tip forward from your hips until you feel a gentle stretch behind the front thigh. Stand up slowly and switch legs.',
  ],
  quadStretch: [
    'Standing thigh stretch',
    'Keep one hand on a wall. Bend the opposite knee and hold the ankle behind you if you can comfortably reach it. Keep knees close and hips level. Release slowly and switch legs.',
  ],
  calfStretch: [
    'Calf stretch',
    'Rest your hands on a wall. Step one foot back, pointing your toes forward. Gently bend the front knee while the back heel stays down. Switch legs.',
  ],
  hipStretch: [
    'Knee to chest stretch',
    'Lie on your back with both knees bent. Keep one foot planted and hold behind the opposite thigh. Gently draw that knee toward your chest. Ease the leg down and switch sides.',
  ],
  // Practice-only variations never enter a scheduled workout or a swap.
  diamond: [
    'Diamond push-up',
    'Bring your hands under your chest with thumbs and index fingers forming a diamond. Keep a straight line from head to heels. Lower with elbows close, then press up with control.',
  ],
  kneel: [
    'Knee plank',
    'Rest your forearms and knees on a mat. Place elbows under shoulders. Keep shoulders, hips and knees in line and breathe steadily.',
  ],
  hang: [
    'Assisted hang',
    'Use a secure overhead bar you can reach with both feet on the ground. Wrap your thumbs around the bar. Keep your feet planted and your shoulders engaged as you gently let your arms take some weight.',
  ],
  negative: [
    'Negative pull-up',
    'Use a fixed bar and stable platform. Step up to start with your chin over the bar and both hands gripping securely. Lift your feet clear and lower slowly until your arms straighten. Return to the platform between reps.',
  ],
  pullup: [
    'Pull-up',
    'Take a secure overhand grip on a fixed bar, thumbs wrapped. Brace your trunk and draw your elbows down toward your sides. Lift your chin above the bar without reaching your neck forward. Lower slowly.',
  ],
} as const
export type Move = keyof typeof moves

// A slot describes the same movement pattern at several abilities and with different equipment.
export const patterns = {
  legs: ['sit', 'squat', 'pulse', 'goblet'],
  chest: ['wall', 'knee', 'push', 'press'],
  posterior: ['hinge', 'hinge', 'hinge', 'deadlift'],
  back: ['squeeze', 'squeeze', 'squeeze', 'row'],
  arms: ['wall', 'wall', 'push', 'curl'],
  hips: ['lift', 'bridge', 'split'],
  abs: ['brace', 'bug', 'plank'],
  core: ['reach', 'dog', 'bug'],
  speed: ['march', 'stride', 'skate'],
  lateral: ['balance', 'skate', 'split'],
  punch: ['box'],
  heels: ['calf'],
  side: ['crunch'],
  cardio: ['taps'],
  easy: ['balance'],
  shoulders: ['roll'],
  step: ['warm'],
  pull: ['squeeze'],
  toe: ['prep'],
} as const satisfies Record<string, readonly Move[]>
export type Pattern = keyof typeof patterns
export const standing: Partial<Record<Move, Move>> = {
  knee: 'wall',
  push: 'wall',
  press: 'wall',
  bridge: 'lift',
  dog: 'reach',
  bug: 'reach',
  plank: 'brace',
}

export const workouts = {
  ignition: {
    name: 'Full Body',
    title: 'Ignition',
    type: 'athletic',
    patterns: ['legs', 'chest', 'speed', 'back', 'core'],
  },
  rush: {
    name: 'Cardio',
    title: 'Rush',
    type: 'lean',
    patterns: ['speed', 'punch', 'cardio', 'side', 'heels'],
  },
  forge: {
    name: 'Strength',
    title: 'Forge',
    type: 'power',
    patterns: ['legs', 'back', 'posterior', 'chest', 'abs'],
  },
  upper: {
    name: 'Upper Body',
    title: 'Force',
    type: 'power',
    patterns: ['chest', 'back', 'punch', 'arms', 'core'],
  },
  core: {
    name: 'Core',
    title: 'Control',
    type: 'athletic',
    patterns: ['side', 'posterior', 'core', 'hips', 'abs'],
  },
  legs: {
    name: 'Lower Body',
    title: 'Drive',
    type: 'power',
    patterns: ['legs', 'heels', 'posterior', 'hips', 'lateral'],
  },
  tempo: {
    name: 'Steady',
    title: 'Tempo',
    type: 'lean',
    patterns: ['cardio', 'punch', 'lateral', 'heels', 'speed'],
  },
  flow: {
    name: 'Recovery',
    title: 'Flow',
    type: 'lean',
    patterns: ['toe', 'shoulders', 'easy', 'pull', 'step'],
  },
} as const satisfies Record<string, { name: string; title: string; type: Build; patterns: Pattern[] }>
export type Workout = keyof typeof workouts
// A priority changes the rotation independently of the selected character.
export const priorities = {
  upper: 'Upper body',
  legs: 'Lower body',
  core: 'Core',
  rush: 'Cardio',
} as const satisfies Partial<Record<Workout, string>>
export type Priority = keyof typeof priorities
export const workoutKeys = Object.keys(workouts) as Workout[]
export const workoutName = (id: Workout) => workouts[id].name + ' ' + workouts[id].title
const covers: Partial<Record<Workout, string>> = { ignition: 'hero', rush: 'run', forge: 'strong' }
export const banner = (id: Workout) => '/art/' + (covers[id] ?? id) + '.webp'

export const rotations: Record<Build, Workout[]> = {
  lean: ['rush', 'ignition', 'tempo', 'forge', 'rush', 'core'],
  athletic: ['ignition', 'rush', 'forge', 'core', 'tempo', 'upper'],
  power: ['forge', 'upper', 'legs', 'core', 'forge', 'tempo'],
}
