# TojiMaker

A mobile-first fitness web app for adults. The interface, training rules, exercise cues, journal, artwork and fonts run locally in the browser. Choose **Personalize** to set up a plan, or tap **Start workout** to do it before the first session.

[Phone preview](docs/phone.png) · [Desktop preview](docs/desktop.png) · [Workout library](docs/library.png)

## Run locally

Use Node.js 22.18+ or 24 and npm. Run these commands from the directory containing `package.json`.

```sh
npm ci
npm run dev
```

Use the local address printed by Vite. To check the production build with its offline support, run `npm run build` and `npm run preview`. The service worker runs on HTTPS or localhost after the first successful production load. An update takes effect when older tabs close and the app reopens.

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
- The player guides three warm-up movements, five circuit movements and a cooldown. Work and rest share a one-minute block. Users can pause, complete a stage early, skip a rest or end a workout early. Logged minutes count time with the timer running. Switching away pauses the timer. Reopen an unfinished session from Home.
- Feedback adjusts subsequent work intervals by five seconds per step within limits, keeping total session time predictable. Difficult sessions can also lead to simpler movements. A partial session or easy recovery cannot raise the intensity. Reporting pain puts the plan on hold until the user deliberately reviews and resumes it.
- Weight entries support kg and lb. The chart, goal distance and weekly averages use actual entries. Weight does not determine fitness. The food diary uses manually entered calories and optional protein. Water is tracked in ml. The app does not prescribe calorie deficits or target weights.

## Storage and safety

This is a single-profile app for each browser and site origin. There are no accounts, cloud backups, analytics or health-data API calls. The journal and session state use local storage. Other people with access to the browser profile can read them. Clearing site data or closing a private browsing session can erase progress. In **Profile & data** users can export, import or delete their data. Exported JSON is unencrypted, so keep it private. Restoring a backup replaces the current profile and journal.

Training rules are general fitness guidance and have not been clinically evaluated. The in-app safety screen links to [NHS warm-up and safety guidance](https://www.nhs.uk/live-well/exercise/how-to-warm-up-before-exercising/), [CDC adult activity guidelines](https://www.cdc.gov/physical-activity-basics/guidelines/adults.html) and [CDC healthy weight guidance](https://www.cdc.gov/healthy-weight-growth/losing-weight/index.html). Exercise cues also draw on the [NHS strength guide](https://www.nhs.uk/live-well/exercise/strength-exercises/).

## Verification

```sh
npm test
npm run build
npm run test:e2e
```

The browser suite serves the built project on local port 4193 and launches silent headless Chrome. Chrome must be installed. It checks profile choices, timer recovery, feedback, holds, offline journal changes, backup validation, tab synchronization, screen widths from 320 to 1440 pixels, simulated phone insets and automated accessibility rules. Mobile layouts are simulated in Chromium.

## Maintenance

| File | Purpose |
| --- | --- |
| [src/catalog.ts](src/catalog.ts) | Exercise instructions, movements, workout templates and rotations |
| [src/engine.ts](src/engine.ts) | Plan selection, timekeeping, adaptation and journal calculations |
| [src/model.ts](src/model.ts) | Local data, versioning and import validation |
| [src/Profile.tsx](src/Profile.tsx) | Body and training preferences |
| [src/Session.tsx](src/Session.tsx) | Guided workout and feedback |
| [src/Home.tsx](src/Home.tsx) | Dashboard and build selection |
| [src/styles.css](src/styles.css), [src/features.css](src/features.css), [src/mobile.css](src/mobile.css) | Theme, screens and responsive layout |
| [scripts/offline.mjs](scripts/offline.mjs) | Production app cache |
| [ARTWORK.md](ARTWORK.md) | Original art prompts and WebP export steps |
| [public/licenses.txt](public/licenses.txt) | Redistributed library and font notices |
