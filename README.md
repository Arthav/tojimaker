# TojiMaker

A mobile-first fitness web app for adults. The first visit asks about training goals, current ability, equipment, movement limits and preferred schedule. Review the first workout before saving. Choose **Explore first** to defer setup or **Import backup** to move existing progress. Returning users can open **Profile & data → Guided setup** between sessions.

[Phone preview](docs/phone.png) · [Desktop preview](docs/desktop.png) · [Workout library](docs/library.png)

<p>
  <img src="docs/guide.png" width="30%" alt="Searchable illustrated exercise guide">
  <img src="docs/workout.png" width="30%" alt="Timed chair stand with instructions">
  <img src="docs/rest.png" width="30%" alt="Wall push-up preview during rest">
</p>

## Run locally

Use Node.js 22.18+ or 24 and npm. Run these commands from the directory containing `package.json`.

```sh
npm ci
npm run dev
```

Use the local address printed by Vite. To check the production build with its offline support, run `npm run build` and `npm run preview`. After the first successful production load on HTTPS or localhost, the service worker caches the entire app, including about 10 MB of silent videos and posters. Once the cache is ready, reopening or refreshing the app uses the new build. Open workouts continue without a forced reload.

## Host on Vercel

Import the project into Vercel with this directory as the project root. Select the Vite preset. [vercel.json](vercel.json) sets the build command to `npm run build`, output directory to `dist`, and headers for the site and service worker. Leave the install command on automatic. No environment variables, database or API keys are required. All four views use hash links, so reloading them uses the same entry document. See [Vercel's Vite guide](https://vercel.com/docs/frameworks/frontend/vite).

## Move existing progress

Localhost, previews and the public site each have separate browser storage. Opening the app at a new address leaves the original data in place.

1. On the old site, open the avatar → **Profile & data** → **Export backup**. Keep the JSON file private.
2. On the new site, export any progress you want to keep there before restoring. Restore replaces the destination's data.
3. Choose **Import backup**, check the counts and select **Restore backup**. Reload and verify your plan and journal. The backup also carries feedback, saved workouts and an unfinished session.

## How the plan works

- Lean emphasizes conditioning, Athletic alternates strength and conditioning, and Power prioritizes resistance work. These are training preferences. The art illustrates the three choices and does not predict a physical result.
- The initial routine uses the selected build, current ability, upper and lower movement limits, equipment and standing-only or no-squat preferences. Pick 1–6 training days and 15–30 minutes. Days off offer an optional recovery routine.
- Choose **Exercise guide** to search all 35 demonstrations or open a workout and tap a movement. Each silent clip has replay, scrubbing, half speed, written instructions and a form check. Reduced motion waits for a tap to play.
- Review equipment, movement limits and safety before starting. Choose the planned session, a lighter session or a rest day. A five-second countdown leads into three warm-up movements, a circuit of five moves and a cooldown. Each work and rest pair lasts one minute. Rest shows the next move. Practice and swaps pause the timer. Switching away also pauses it. Reopen an unfinished session from Home.
- Completion requires the full timed main exercises. Skipping rest is fine. Partials preserve notes and active time without earning a streak. Reps and resistance are optional. A flagged movement is substituted in future plans until restored in **Personalize**. Reporting pain holds the plan for review.
- Choose a 4-, 8- or 12-week program. Each completed training day counts once. Rest and missed days never advance the phase. Comfortable progress can add five seconds of work per minute within limits. Partial, lighter, swapped and recovery sessions never raise the pace. Set an optional walking goal and review the weekly totals in **Progress**.
- Weight entries support kg and lb. The chart, goal distance and weekly averages use actual entries. Weight does not determine fitness. The food diary uses manually entered calories and optional protein. Water is tracked in ml. The app does not prescribe calorie deficits or target weights.

## Levels and quests

<p>
  <img src="docs/onboarding.png" width="30%" alt="First visit with three training goals">
  <img src="docs/level-up.png" width="30%" alt="First workout reaching level 2">
  <img src="docs/quests.png" width="30%" alt="Daily quests and rank progress">
</p>

Open the rank badge on Home or Progress for daily quests and rank milestones. Player level is independent of exercise difficulty. The app calculates XP from saved dates in the local journal, including older backups. Reopening a summary, restoring the same history or changing the duration of a walk never stacks rewards.

| Activity | XP |
| --- | --- |
| First completed session on a date, including lighter or recovery sessions | 100 |
| First walk recorded for a date | 20 |
| Every third distinct workout day | 50 extra |

Level 1 takes 100 XP. Each next level costs 25 XP more, with excess carrying over. Ranks E, D, C, B, A and S unlock at levels 1, 4, 8, 12, 18 and 25. Leveling continues beyond S. Missed days never reset XP. Partial workouts, pain reports, weigh-ins and food logs earn no XP. Removing a walk also removes the XP associated with that date.

## Storage and safety

This is a single-profile app for each browser and site origin. There are no accounts, cloud backups, analytics or health-data API calls. The journal and session state use local storage. Other people with access to the browser profile can read them. Clearing site data or closing a private browsing session can erase progress. In **Profile & data** users can export, import or delete their data. Exported JSON is unencrypted, so keep it private. Restoring a backup replaces the current profile and journal.

The existing `tojimaker.v1` storage key and backup format are retained. New fields are optional. A zero-second completion from an older release keeps its notes and becomes a partial log.

Voice and vibration are off by default. When enabled, voice uses the browser speech engine, preferring an installed English voice. Some devices need a network connection for speech. Only built-in exercise names and instructions are spoken. Vibration and screen wake lock depend on browser support.

Training rules and animations are general fitness guidance and have not been clinically evaluated. The in-app safety screen links to [NHS warm-up and safety guidance](https://www.nhs.uk/live-well/exercise/how-to-warm-up-before-exercising/), [CDC adult activity guidelines](https://www.cdc.gov/physical-activity-basics/guidelines/adults.html) and [CDC healthy weight guidance](https://www.cdc.gov/healthy-weight-growth/losing-weight/index.html). Exercise cues also draw on the [NHS strength guide](https://www.nhs.uk/live-well/exercise/strength-exercises/).

## Verification

```sh
npm test
npm run build
npm run test:e2e
```

The browser suite serves the built project on local ports 4193 and 4194 and launches silent headless Chrome. Chrome must be installed. It checks profile choices, full and partial workouts, swaps, holds, all 35 videos offline, seeking, local data and backup transfers, tab synchronization, screen widths from 320 to 1440 pixels, simulated phone insets and automated accessibility rules. Mobile layouts are simulated in Chromium. Voice and vibration are mocked during the cue test.

## Rebuild the demonstrations

The original 2D exercise poses are in [scripts/pose.mjs](scripts/pose.mjs) and the character, equipment and scene renderer is in [scripts/illustrate.mjs](scripts/illustrate.mjs). The release includes ready-to-play files under `public/demos`. A normal site build needs no video encoder.

Run `node scripts/clips.mjs review` to inspect pose sheets in `.review/poses`. To render fresh clips, install FFmpeg with libx264 on the path or set `FFMPEG_PATH` to its executable. Run `node scripts/clips.mjs build` for all movements or `node scripts/clips.mjs build sit wall` for selected movement IDs. Each silent H.264 loop streams directly to FFmpeg at 840 × 504 and 25 fps with a WebP preview. Rerun the production build and offline tests after editing.

## Maintenance

| File | Purpose |
| --- | --- |
| [src/catalog.ts](src/catalog.ts) | Exercise instructions, movements, workout templates and rotations |
| [src/engine.ts](src/engine.ts) | Plan selection, timekeeping, adaptation and journal calculations |
| [src/model.ts](src/model.ts) | Local data, versioning and import validation |
| [src/Profile.tsx](src/Profile.tsx) | Body and training preferences |
| [src/Onboarding.tsx](src/Onboarding.tsx), [src/journey.css](src/journey.css) | First-open questions and personalized preview |
| [src/experience.ts](src/experience.ts), [src/Level.tsx](src/Level.tsx), [src/level.css](src/level.css) | Experience calculation, quest status, rank and level rewards |
| [src/Session.tsx](src/Session.tsx), [src/Guide.tsx](src/Guide.tsx), [src/coaching.ts](src/coaching.ts) | Player, demos, cues and substitutions |
| [src/Feedback.tsx](src/Feedback.tsx), [src/Program.tsx](src/Program.tsx) | Feedback, walking, program progress and workout summary |
| [src/Home.tsx](src/Home.tsx) | Dashboard and build selection |
| [src/styles.css](src/styles.css), [src/features.css](src/features.css), [src/mobile.css](src/mobile.css), [src/coach.css](src/coach.css) | Theme, screens and responsive layout |
| [scripts/offline.mjs](scripts/offline.mjs) | Production app cache |
| [ARTWORK.md](ARTWORK.md) | Original art prompts and WebP export steps |
| [public/licenses.txt](public/licenses.txt) | Redistributed library and font notices |
