# TojiMaker

A mobile-first fitness web app for adults. Choose a build to set your training focus. **Switch artwork** changes your character without changing the workout. The arena takes on your build’s color, and Home shows the character and outfit you’ve equipped. The opening is silent and respects reduced motion.

First-time setup starts with five questions. Choose a build, a starting point, a training focus, equipment and movement limits, then a weekly schedule. **Returning** starts you with easier strength targets and shorter intervals after a break. **Keep it varied** follows your build’s usual rotation. Choose a particular focus to train it first and every third scheduled session after that. Your player name is optional.

**Fitness assessment** opens automatically before the first plan preview, including during quick setup. Try a short set at each available level of push-ups, squats, core and pull-ups. Confirm a fixed bar for pull-ups. Choose **Comfortable** after completing the displayed reps or hold with control. Stop at the last comfortable level or choose **Too hard**. If the first step is too hard, your plan uses an alternative. You can skip one activity or the whole assessment. Skipped activities keep their existing plan settings.

On **Your starting levels**, enter the reps or seconds you can comfortably manage in one set of each variation. For goblet squats, use the weight you tested. A recent effort is enough. Leave a field blank to use the short trial. Retaking one activity clears its estimate and leaves the others intact. In guided setup, results stay in the tab until you save your plan. The app records the trial as practice. Your estimate earns no workout credit, XP, personal records or level-ups.

For example, enter 20 comfortable knee push-ups and a 20-minute full-body circuit starts with **2 sets of 12**. The app starts at 60% rounded down, within 1–20 bodyweight reps, 1–12 weighted reps or 10–45 seconds. Each exercise starts with one set. A capacity of at least twice the short trial allows two sets, and four times the trial allows three, within the session’s time budget. Lighter sessions can reduce those targets. These are starting rules for the app.

After the first workout, logged sets and feedback determine the next targets. Meeting every target for an exercise on a Too easy day or two consecutive qualifying days can add a set if time allows. When adding a set, the app holds reps or time steady. Hard sessions can reduce both. **Skills** keeps your assessed capacity separate from your latest logged result.

Review your actual first workout, including exercises, sets, reps, time, equipment and rest intervals. Use **Back** to change an answer before saving. **Adjust individual movements**, program length and **Track weight** are optional. Unsaved weight entries clear on refresh. See [the research behind setup](docs/onboarding-research.md).

Choose **Import backup** to move existing progress or **Explore first** to browse. Until you save a plan, setup reopens when you return. You can dismiss it and use **Personalize myself** at the top of Home later. **Set up & start** asks four questions before you review your session. Choose **All plan settings** there for the full setup. After saving, use **Personalize myself** to edit your plan or **Profile & data → Guided setup** to repeat the questions between sessions.

On **Home**, start or resume today's workout at the top. The daily quest previews the XP available for completing your workout, including any consistency bonus. Tap the level bar below it to see your quests. Use **Daily check-in** for weight, calories, water and walking. **View program** shows your training phases, **Change build** switches your focus, and **Weekly plan** opens the next seven days in Workouts.

[Opening screen](docs/awakening.png) · [Training focus](docs/focus.png) · [Plan preview](docs/onboarding.png) · [Phone preview](docs/phone.png) · [Desktop preview](docs/desktop.png) · [Workout library](docs/library.png)

<p>
  <img src="docs/strength-plan.png" width="30%" alt="Personalized sets and reps before a workout">
  <img src="docs/strength-log.png" width="30%" alt="Goblet squat with the last result and editable reps and weight">
  <img src="docs/strength-rest.png" width="30%" alt="Automatic rest with the next set and weight">
</p>

## Run locally

Use Node.js 22.18+ or 24 and npm. Run these commands from the directory containing `package.json`.

```sh
npm ci
npm run dev
```

Use the local address printed by Vite. To check the production build with its offline support, run `npm run build` and `npm run preview`. On HTTPS or localhost, the service worker caches the app first and downloads media in the background, two files at a time. The full offline package is about 25 MB, including 17 MB of silent videos and posters. Wait for installation to finish before going offline. Once the cache is ready, reopening or refreshing the app uses the new build. Open workouts continue without a forced reload.

## Host on Vercel

Import the project into Vercel with this directory as the project root. Select the Vite preset. [vercel.json](vercel.json) sets the build command to `npm run build`, output directory to `dist`, and headers for the site and service worker. Leave the install command on automatic. No environment variables, database or API keys are required. All five views use hash links, so reloading them uses the same entry document. See [Vercel's Vite guide](https://vercel.com/docs/frameworks/frontend/vite).

## Move existing progress

Localhost, previews and the public site each have separate browser storage. Opening the app at a new address leaves the original data in place.

1. On the old site, open the avatar → **Profile & data** → **Export backup**. Keep the JSON file private.
2. On the new site, export any progress you want to keep there before restoring. Restore replaces the destination's data.
3. Choose **Import backup**, check the counts and select **Restore backup**. Reload and verify your plan and journal. The backup also carries feedback, saved workouts and an unfinished session.

## How the plan works

- Lean emphasizes conditioning, Athletic alternates strength and conditioning, and Power prioritizes resistance work. These are training preferences. The art illustrates the three choices and does not predict a physical result.
- The initial routine uses the selected build, current ability, upper and lower movement limits, equipment and standing-only or no-squat preferences. Pick 1–6 training days and 15–30 minutes. Days off offer an optional recovery routine.
- Choose **Exercise guide** to search all 48 demonstrations or open a workout and tap a movement. Cards share lightweight previews. While a video loads, a still of that movement and written instructions remain visible. **Retry demo** reloads a failed clip in place. Each silent clip has replay, scrubbing, half speed and a form check. Reduced motion waits for a tap to play.
- **Adjust today only** lets you shorten a session or leave the dumbbells out. These changes keep your normal plan and cannot increase your next workout’s pace.
- Review the plan and equipment, then choose a planned session, a lighter session or a rest day. Expand **Warm-up** and **Cooldown** to see the demos. Six minutes of gradual movement lead into the workout. Afterward, take four minutes to slow down and stretch three areas trained that day. A side change has its own timer. Pause for more time, or skip a movement that feels uncomfortable.
- **Circuits** cycle through each move once per round and skip moves that have finished all their sets. When counts vary, the preview shows the sets per exercise. Bodyweight and core workouts use this format, with timed holds and logged reps. **Straight sets** group the sets of each exercise in dumbbell strength workouts. Your current equipment, ability and movement limits determine the format automatically.
- Adjust your actual reps and tap **Log set**. Log the weight of one dumbbell and count alternating reps per side. Rest starts automatically. Skip rest or add 30 seconds as needed. The next rep-based set waits for input. Practice, swaps and switching away pause the workout. Reopen an unfinished session from Home.
- **Progression** uses actual results for each exercise. For a goal of 2 × 12 knee push-ups, log 12 on the first set and 8 on the second if that’s what you did. Under the same session budget the next target becomes 2 × 8. Complete both sets and rate the workout Just right to build to 2 × 9. The app keeps the target after one set falls a single rep short, then lowers it if you miss again on another comparable training day within 28 days. Two comfortable days with every set at 12 at the same weight can earn a small, optional weight increase. See the [background on strength training](docs/strength-research.md).
- **Session feedback** lets you correct your entries in **Review sets** before saving. Choose **Too hard** and select specific exercises to ease, or leave **Whole workout** selected. Other ratings let you adjust individual exercises too. Marking an exercise hard interrupts its challenge progress. Replacing a movement in your plan is a separate choice.
- **Next targets** shows adjustments for short sets. Your summary looks ahead four weeks for the next scheduled occurrence of each exercise. Open **Why these targets?** in the workout preview to compare your last sets with the new goals. A missed target doesn’t lower your confirmed skill level.
- If you stop a timed hold early, choose **Log** with the elapsed seconds. The app keeps the actual time for planning and lowers the next timer to match, with a 10-second minimum. Short holds count as partial work. Skipping a set leaves it unlogged.
- **Cardio** uses timed circuits. **Recovery** is a single guided mobility sequence. In mixed workouts, holds and conditioning stay timed. Complete every main set or interval for credit. You can skip rest. Partial sessions keep their entries and notes. A flagged movement is replaced until restored in **Personalize myself**. Pain pauses the plan for review.
- Choose a 4-, 8- or 12-week program. Each completed training day counts once. Rest and missed days never advance the phase. Partial, lighter, swapped and recovery sessions never trigger increases. Set an optional walking goal and review the weekly totals in **Progress**.
- Weight entries support kg and lb. The chart, goal distance and weekly averages use actual entries. Weight does not determine fitness. The food diary uses manually entered calories and optional protein. Water is tracked in ml. The app does not prescribe calorie deficits or target weights.

## Beating a target

For a goal of 2 × 8, logging 12 and 12 earns 2 × 12, 12 and 10 earns 2 × 10, and 12 and 8 earns 2 × 9. This assumes a complete workout rated Just right or Too easy, comparable resistance and the same time budget. Targets stop at 20 bodyweight reps, 12 weighted reps or 8 per side. A higher rep count alone never unlocks a level.

Tap **+5s** during a timed set or cardio interval to extend it up to 45 seconds. Only elapsed work counts. Extend every round of an activity to raise its next target. Each future cardio station still lasts one minute including rest. Extra seconds cannot make up for skipping another movement. Recovery stays gentle.

## Training volume

Open **Progress** and choose **Today**, **This week**, **This month** or **All time**. Weeks start on Monday. Weekly changes compare the same weekdays in each week. **See all** opens the searchable activity list. Select a movement for daily totals, set history, best performances for that period and the next scheduled target when available. Activities with levels also show progress toward the next challenge.

Only completed workouts increase the workout count. Logged sets include partial work, practice and successful challenges. Assessments never count as volume. Reps per side count both sides. Weight lifted uses actual reps and external weight, converted to your chosen unit. Paired lifts count two dumbbells and goblet squats count one.

Workout time includes warm-up, breaks and cooldown. Hold time, main intervals and walking are tracked separately. Older timed workouts count each recorded sample once. A completed circuit can supply interval times from its plan, but the app never guesses which exercises filled an older partial or swapped session.

## Levels and quests

<p>
  <img src="docs/level-up.png" width="30%" alt="First workout reaching level 2">
  <img src="docs/rank-up.png" width="30%" alt="Reaching rank D and unlocking the Training kit">
  <img src="docs/quests.png" width="30%" alt="Daily quests and rank progress">
</p>

After you save a qualifying workout, the results show earned XP, any consistency bonus and the amount left until your next level. When you level up, the XP meter fills and crystal wings appear in your build’s color. A new rank triggers a gold burst and reveals your new outfit. Tap the unlock to see it in **Character evolution**. A pinned outfit stays equipped.

**Replay celebration** repeats the effect without changing your journal. With reduced motion enabled, you see the final result immediately. A walk that earns a new level also gets a reveal.

Open the rank badge on Home or Progress for daily quests and rank milestones. Player level is independent of exercise difficulty. The app calculates XP from saved dates in the local journal, including older backups. Reopening a summary, restoring the same history or changing the duration of a walk never stacks rewards.

| Activity | XP |
| --- | --- |
| First completed session on a date, including lighter or recovery sessions | 100 |
| First walk recorded for a date | 20 |
| Every third distinct workout day | 50 extra |

Level 1 takes 100 XP. Each next level costs 25 XP more, with excess carrying over. Ranks E, D, C, B, A and S unlock at levels 1, 4, 8, 12, 18 and 25. Leveling continues beyond S. Missed days never reset XP. Partial workouts, pain reports, weigh-ins and food logs earn no XP. Removing a walk also removes the XP associated with that date.

## Skills, records and character evolution

<p>
  <img src="docs/skills.png" width="30%" alt="Skill tree with available and locked steps">
  <img src="docs/evolution.png" width="30%" alt="Previewing the Eclipse outfit">
  <img src="docs/record.png" width="30%" alt="New chair stand record in the workout summary">
</p>

**Skills** tracks separate levels for push-ups, squats, core and pull-ups. For example, push-ups go from wall (1) to knee (2), standard (3) and diamond (4). Each exercise guide on these paths shows the variation’s level.

Each workout uses your highest confirmed variation in the matching exercise slot. Without a confirmation, **Training level** uses the main variation from your latest measured regular workout in the last 28 days. Lighter sessions, swaps and reported movement difficulties are excluded. Otherwise your profile supplies the starting exercises. Selecting a fixed bar in Skills enables assisted hangs in pulling slots. Movement limits, equipment, substitutions and easier days take priority. Short sessions still have fewer slots. Changing levels never rewrites a session already underway.

Between workouts, open **Skills** to assess a skipped activity or retake an individual assessment. A retake can raise or lower that level and restarts challenge progress for that activity. Earlier records and all other levels stay intact. You can also choose **Mark comfortable** on an available step. Your highest confirmed step since the last assessment becomes your level. An easier session won’t lower it. Training holds pause practice. To undo a manual milestone, start with the highest confirmed step on that path.

**Level-up challenges** appear on Home, in Skills and in the latest qualifying workout summary. Meet every set target for the current variation on two distinct days in the last 28 days. Repetition sets need at least 10 reps each, or 3 for negative pull-ups. Holds require the full timer. Rate both workouts Just right or Too easy. Incomplete, lighter, swapped, painful or difficult attempts interrupt the run. Skills shows progress toward the next trial.

Accept when ready. Try one set of the next move and enter the actual result. The goal is three reps, one rep for negative or full pull-ups, or ten seconds for holds. Enter the weight for a goblet squat. Confirm pain-free control to promote. You can defer, or record a miss and qualify again after another successful day. Reporting pain pauses training.

**Starting a new level** uses the set you just performed. Choose **Comfortable** to use that number, **At my limit** for a smaller starting target, or **Could do more** to estimate a comfortable total for one set at the same weight. Check the first scheduled target before saving. You can use the same check when confirming a higher step manually in Skills. A retake that raises your level uses the comfortable capacity from the assessment.

The first normal workout starts at about 60% of your capacity, rounded down, with two reps for a comfortable three. A capacity of twice the trial minimum allows two sets if the workout has room. For example, 3 comfortable regular push-ups starts at 1 × 2, 8 at 2 × 4 and 12 at 2 × 7. **At my limit** starts with one set at half the actual result, rounded down. Targets stay within 1–20 reps, 1–12 weighted reps or 10–45 seconds. Your subsequent sets and feedback guide progression.

The estimate never earns extra reps, records or XP. The actual challenge or manual set is saved once. Earlier workouts, personal bests and easier variations stay in your journal, including when you earn a level again. Only training since the new check counts toward your next challenge on that path.

These thresholds are app defaults. For technique and gradual progression, see [Mayo Clinic’s guidance](https://www.mayoclinic.org/healthy-lifestyle/fitness/in-depth/weight-training/art-20045842). The app relies on your feedback to assess control.

**Wall push-up endurance** counts 50 total reps across completed workouts. It’s independent of promotions. Practice entries and challenges stay separate from workout credit, character XP and streaks. Backups retain milestones and retry dates.

Open **Personal records** in Skills or Progress for the monthly report, exercise charts and set history. Your first result sets a baseline. A higher rep count at the same resistance or a heavier weight at the same reps earns a record. Strength records compare the best matching set from each session. Timed circuits still require matching intervals. Practice has its own comparisons. Partial sessions, pain reports, unmeasured holds and dumbbell sets missing reps or weight are excluded. Resistance comparisons use tenths of a pound so a switch between 5 kg and 11 lb keeps the same history.

Tap the character in Skills or open **Level & quests → Character evolution**. Rank E starts with Starter. D unlocks Training kit, C unlocks Night runner, B unlocks Storm aura, A unlocks Vanguard and S unlocks Eclipse. Auto-equip is on initially. Equipping an older look pins it until you enable auto-equip again. All six characters have their own portraits. Reduced motion disables the animated effects.

**Sound effects** start at 45% after interaction. The speaker button mutes or restores them. Adjust volume in **Profile & data**. The setting stays in this browser and syncs across tabs independently of backups. The controls still work without Web Audio.

## Storage and safety

This is a single-profile app for each browser and site origin. There are no accounts, cloud backups, analytics or health-data API calls. The journal and session state use local storage. Other people with access to the browser profile can read them. Clearing site data or closing a private browsing session can erase progress. In **Profile & data** users can export, import or delete their data. Exported JSON is unencrypted, so keep it private. Restoring a backup replaces the current profile and journal.

The existing `tojimaker.v1` storage key and backup format are retained. During a workout, ordinary timer ticks save a small `tojimaker.v1.clock` checkpoint tied to the last saved active session. Stage changes, exercise edits and journal updates save a complete snapshot and clear the checkpoint. Reloads and other tabs validate the checkpoint before applying it. A missing, corrupt or mismatched checkpoint leaves the last complete snapshot usable. Use **Export backup** to get a single file with the latest timer progress. Reading only the main storage key can miss ticks since the last full save.

New fields are optional. A zero-second completion from an older release keeps its notes and becomes a partial log.

Voice and vibration are off by default. When enabled, voice uses the browser speech engine, preferring an installed English voice. Some devices need a network connection for speech. Only built-in exercise names and instructions are spoken. Vibration and screen wake lock depend on browser support.

Training rules and animations are general fitness guidance and have not been clinically evaluated. The in-app safety screen links to [NHS warm-up and safety guidance](https://www.nhs.uk/live-well/exercise/how-to-warm-up-before-exercising/), [CDC adult activity guidelines](https://www.cdc.gov/physical-activity-basics/guidelines/adults.html) and [CDC healthy weight guidance](https://www.cdc.gov/healthy-weight-growth/losing-weight/index.html). Exercise cues also draw on the [NHS strength guide](https://www.nhs.uk/live-well/exercise/strength-exercises/).

## Verification

```sh
npm test
npm run build
npm run test:e2e
```

The browser suite serves the built project on local ports 4193 and 4194 and launches silent headless Chrome. Chrome must be installed. It checks profile choices, full and partial workouts, swaps, holds, all 48 videos offline, seeking, skill progression, records, rank unlocks, sound cues, local data and backup transfers, tab synchronization, screen widths from 320 to 1440 pixels, simulated phone insets and automated accessibility rules. Mobile layouts are simulated in Chromium. Voice and vibration are mocked during the cue test. Interface sounds use the real Web Audio API with browser output muted.

## Local workout analytics

The browser loads [src/analytics.wasm](src/analytics.wasm) asynchronously. [Rust](rust/src/lib.rs) compares sets and tracks previous records, groups readings by exercise and calculates training volume. The [adaptive planner](rust/src/planner.rs) selects exercise variants, work duration, format, rounds and sustained cardio intervals. The [strength engine](rust/src/strength.rs) allocates sets and determines the next reps, timers, resistance and reason for each target.

TypeScript owns the exercise catalog, skill and equipment restrictions, substitutions, warm-ups, cooldowns, calendar, journal validation and unit conversion. The planner sends numeric observations to Rust in batches. Both paths use the same recent history and skip older skill evidence outside the planning window. The Skills view still counts the entire journal. Plan generation uses TypeScript while the module loads, when WebAssembly is unavailable or after a runtime trap. The offline cache includes the compiled module. Existing sessions resume from their saved plan.

The usual site build uses the supplied binary. To change the Rust code, put Cargo on your PATH and run these commands from the project root. The module was built with Rust 1.92.0 and has no crate dependencies.

```sh
rustup target add wasm32-unknown-unknown
npm run build:wasm
npm test
npm run test:wasm
npm run build
npm run test:e2e
npm run bench
npm run bench:planning
```

Keep the Rust source, lockfile and rebuilt `src/analytics.wasm` together. Custom hosts with a Content Security Policy should allow the same-origin module and WebAssembly compilation as in [vercel.json](vercel.json).

[The benchmark](scripts/benchmark.mjs) uses isolated headless Chrome and synthetic 100- and 1,000-workout journals. It reports median time per call across 31 alternating rounds after eight warm-ups. Analytics timings include preparing inputs, transferring numeric data and rebuilding the complete result. Module initialization is reported separately. Timer timings compare the original whole-journal save with the checkpoint path. They measure synchronous work in the browser, excluding physical disk flushes, React rendering and page startup.

Three runs on Windows with Chrome 160.0.8195.44 gave the following median times in milliseconds. The last column shows the range of paired speedups across those runs. For analytics the baseline is TypeScript and the updated path uses Rust/WASM. The timer change is entirely in TypeScript.

| Workouts | Operation | Baseline (ms) | Updated (ms) | Speedup range |
| ---: | --- | ---: | ---: | ---: |
| 100 | Timer save | 0.375 | 0.011 | 32–34× |
| 100 | Personal records | 0.842 | 0.633 | 1.27–1.33× |
| 100 | All-time volume | 0.575 | 0.558 | 1.01–1.03× |
| 1,000 | Timer save | 6.200 | 0.010 | 557–620× |
| 1,000 | Personal records | 7.650 | 5.600 | 1.35–1.40× |
| 1,000 | All-time volume | 5.300 | 5.150 | 1.03–1.06× |

The largest journal measured 1,287,967 characters and the corresponding checkpoint measured 810. These measurements used the earlier 23,188-byte module before adding the planner. Absolute times varied with host load. The small differences for volume may be imperceptible. These results cover synthetic strength histories on a desktop browser. They do not predict frame rates or phone performance.

### Adaptive planning and progression

`npm run test:wasm` loads the compiled module before running the existing engine, strength and circuit suites. [Direct parity tests](tests/planning.test.ts) compare complete plans, lighter alternatives, same-day attempts, reassessments, missing sets, exercise-specific difficulty, load changes and cardio carryover. They surface module traps separately from the fallback checks.

`npm run bench:planning` compares optimized TypeScript and WASM in headless Chrome. Each journal contains ten logged sets per workout. The adaptive plan measurement includes skill selection, the Forge workout, warm-up and cooldown selection, and strength progression. The strength measurement isolates the five targets for an existing plan. These timings overlap.

For the initial comparison, the same browser also loaded the original TypeScript planner from Git revision `be35275`. Each of three Chrome 160.0.8195.44 runs rotated the three implementations through eight warm-up and 31 measured rounds. The table shows the median of the three per-run medians in milliseconds per call, including the WASM input and output work. The standalone command measures the two current implementations.

| Workouts | Operation | Original TS | Optimized TS | Rust/WASM |
| ---: | --- | ---: | ---: | ---: |
| 100 | Adaptive plan | 0.4833 | 0.0967 | 0.1000 |
| 100 | Strength targets | 0.0600 | 0.0193 | 0.0167 |
| 1,000 | Adaptive plan | 3.3667 | 0.1080 | 0.1000 |
| 1,000 | Strength targets | 0.3000 | 0.0340 | 0.0320 |

Most of the improvement came from bounding skill-history checks, finding the latest, prior-day and most recent measured attempts without sorting, and reusing set validation within one plan. These changes benefit both implementations. The difference between them was under 0.01 ms at each median. The combined module is 30,592 bytes (12.90 kB gzipped) and took 1.0–1.2 ms to initialize after fetching. These desktop measurements exclude rendering and device-specific startup costs.

## Rebuild the demonstrations

The original 2D exercise poses are in [scripts/pose.mjs](scripts/pose.mjs) and the character, equipment and scene renderer is in [scripts/illustrate.mjs](scripts/illustrate.mjs). The background uses `public/art/moon-gate.webp` from the [arena artwork](ARTWORK.md). The release includes ready-to-play files under `public/demos`. A normal site build needs no video encoder.

Run `node scripts/clips.mjs review` to inspect pose sheets in `.review/poses`. To render fresh clips, install FFmpeg with libx264 on the path or set `FFMPEG_PATH` to its executable. Run `node scripts/clips.mjs build` for all movements or `node scripts/clips.mjs build sit wall` for selected movement IDs. Each silent H.264 loop streams directly to FFmpeg at 840 × 504 and 25 fps with a WebP preview. Rerun the production build and offline tests after editing.

Run `node scripts/clips.mjs badges` for the 14 skill icons and `node scripts/evolution.mjs` for the portraits. The [art notes](design/evolution.md) include the source sheets and prompts. To rebuild the audio sprite and cue offsets from the original Sound effects, run `python scripts/effects.py design/originals/interface.wav` with NumPy and SoundFile installed.

The new form cues draw on the [ACE pull-up guide](https://www.acefitness.org/resources/everyone/exercise-library/191/pull-ups/), [assisted hangs](https://redefiningstrength.com/exercises/machine-assisted-pull-ups/), [negative pull-ups](https://www.healthline.com/health/negative-pull-ups), [diamond push-ups](https://www.acefitness.org/about-ace/press-room/in-the-news/8284/what-muscles-do-pushups-work-tips-how-to-do-them-correctly-healthnews/) and [Mayo Clinic’s modified plank](https://www.mayoclinic.org/healthy-lifestyle/fitness/in-depth/core-strength/art-20546851).

## Maintenance

| File | Purpose |
| --- | --- |
| [src/catalog.ts](src/catalog.ts) | Exercise instructions, movements, workout templates and rotations |
| [src/engine.ts](src/engine.ts) | Plan selection, timekeeping, adaptation and journal calculations |
| [src/volume.ts](src/volume.ts), [src/TrainingStats.tsx](src/TrainingStats.tsx) | Volume totals, weekly comparisons and activity charts |
| [src/strength.ts](src/strength.ts), [src/SetControls.tsx](src/SetControls.tsx), [src/setReview.ts](src/setReview.ts) | Exercise targets, set logging, next scheduled targets and explanations based on actual performance |
| [src/model.ts](src/model.ts) | Local data, versioning and import validation |
| [src/Profile.tsx](src/Profile.tsx) | Body and training preferences |
| [src/SetupQuestion.tsx](src/SetupQuestion.tsx), [src/setupDraft.ts](src/setupDraft.ts) | Shared setup questions, progress, navigation and draft storage |
| [src/AssessmentSheet.tsx](src/AssessmentSheet.tsx), [src/assessment.ts](src/assessment.ts) | First-time assessment, individual retakes and starting levels for the preview and saved plan |
| [src/Onboarding.tsx](src/Onboarding.tsx), [src/journey.css](src/journey.css) | First-open questions and personalized preview |
| [src/MediaImage.tsx](src/MediaImage.tsx), [vite.config.ts](vite.config.ts) | Opening portraits and shared thumbnails generated from the original artwork at build time |
| [src/Awakening.tsx](src/Awakening.tsx), [src/awakening.css](src/awakening.css) | Arena, character artwork, build colors and motion |
| [src/experience.ts](src/experience.ts), [src/Level.tsx](src/Level.tsx), [src/level.css](src/level.css) | Experience calculation, quest status, rank and level rewards |
| [src/Victory.tsx](src/Victory.tsx), [src/victory.css](src/victory.css) | Workout and walk results, level and rank reveals, outfit preview and replay |
| [src/chapters.css](src/chapters.css) | Shared styling for training, journal, quests and progress |
| [src/progression.ts](src/progression.ts), [src/Skills.tsx](src/Skills.tsx), [src/Records.tsx](src/Records.tsx), [src/skills.css](src/skills.css) | Exercise selection, milestones, rank portraits, practice logs and personal records |
| [src/readiness.ts](src/readiness.ts), [src/Challenges.tsx](src/Challenges.tsx) | Training-day checks, level-up trials and wall push-up endurance |
| [src/sound.tsx](src/sound.tsx), [src/cues.json](src/cues.json) | Interaction sounds, device volume and mute |
| [src/Session.tsx](src/Session.tsx), [src/Guide.tsx](src/Guide.tsx), [src/coaching.ts](src/coaching.ts) | Player, demos, cues and substitutions |
| [src/Feedback.tsx](src/Feedback.tsx), [src/Program.tsx](src/Program.tsx) | Feedback, walking, program progress and workout summary |
| [src/Home.tsx](src/Home.tsx) | Dashboard and build selection |
| [src/styles.css](src/styles.css), [src/features.css](src/features.css), [src/mobile.css](src/mobile.css), [src/coach.css](src/coach.css) | Theme, screens and responsive layout |
| [scripts/offline.mjs](scripts/offline.mjs) | Production app cache |
| [ARTWORK.md](ARTWORK.md) | Original art prompts and WebP export steps |
| [public/licenses.txt](public/licenses.txt) | Redistributed library and font notices |
