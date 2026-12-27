# Strength training built around completed sets

The workout screen shows one set at a time. The player can confirm the target or enter the actual reps and weight. The next workout uses those sets to suggest a target for each movement. XP has no influence on the prescription.

## How existing apps handle a set

These are documented product behaviors from the companies’ own help pages. They do not establish which design produces better training outcomes.

| Source | What the app does | Design implication |
| --- | --- | --- |
| [Hevy, previous workout values](https://www.hevyapp.com/features/track-exercises/) | Shows previous results by exercise and set. Tapping a result copies it. A new set without a previous result stays blank. | Put the last comparable set beside the current target. Distinguish a suggested value from a confirmed result. |
| [Strong, set logging](https://help.strongapp.io/article/229-my-first-workout) and [rest timer](https://help.strongapp.io/article/231-rest-timer) | The player enters reps and weight and checks off each set. Rest starts automatically and can be extended or skipped. | Give each set one primary action. Finishing rest should never count as finishing another set. |
| [Fitbod, adapting recommendations](https://help.fitbod.me/hc/en-us/articles/43492523917207-How-does-Fitbod-adapt-as-I-get-stronger) | Recent reps, loads and sets inform its strength estimate. Recommendations can ease after a break. | Base changes on recent performance and show why a target changed. A new player needs a way to select a manageable starting weight. |
| [Fitbod, circuits](https://help.fitbod.me/hc/en-us/articles/360006427813-Circuits-Supersets) | Groups three or more exercises into rounds, with brief rests between movements. | Preview the movements once, show the round count and cue the next movement after each rest. |

## What the evidence supports

- **Starting dose.** The [CDC’s adult activity guide](https://www.cdc.gov/physical-activity-basics/adding-adults/what-counts.html) gives 8–12 repetitions as a general example, with at least one set and additional benefits from two or three. Different movements can need different targets. The [NHS strength guide](https://www.nhs.uk/live-well/exercise/strength-exercises/) illustrates wall press-ups with three sets of 5–10 repetitions.
- **Training goals.** The [2026 ACSM position stand](https://pubmed.ncbi.nlm.nih.gov/41843416/) and [ACSM summary](https://acsm.org/resistance-training-guidelines-update-2026/) emphasize working all major muscle groups at least twice weekly. For strength, heavier resistance and two or three sets per exercise improved outcomes. For muscle growth, higher weekly volume, around ten sets per muscle group, was beneficial. These are distinct goals. Ten sets is not a beginner minimum. The review found no consistent need to reach failure.
- **Reps and resistance.** [Chaves et al. (2024)](https://pubmed.ncbi.nlm.nih.gov/38286426/) randomized the legs of 39 untrained young adults to increasing reps or increasing load over ten weeks. Both approaches improved strength and muscle size. [Plotkin et al. (2022)](https://pubmed.ncbi.nlm.nih.gov/36199287/) also found both strategies viable in an eight-week lower-body trial with experienced lifters. Neither trial establishes a universal formula for choosing the next dumbbell.
- **When to increase weight.** The [American Heart Association’s scientific statement](https://pmc.ncbi.nlm.nih.gov/articles/PMC11209834/) describes one option. After exceeding a target by two reps in two consecutive sessions, a 2–10% increase can be considered. Simply reaching the top of a range twice is a different rule. Moving from 2 kg to 3 kg is a 50% jump, even if those are adjacent dumbbells.
- **Rest.** [Singer et al. (2024)](https://www.frontiersin.org/journals/sports-and-active-living/articles/10.3389/fspor.2024.1429789/full) found a possible small muscle-growth advantage above 60 seconds in nine studies, with substantial uncertainty and no clear added advantage above 90 seconds for that outcome. This does not set a maximum rest time for strength work. The [AHA statement](https://pmc.ncbi.nlm.nih.gov/articles/PMC11209834/) discusses longer rests with heavy loads.
- **Bodyweight work.** [Kikuchi and Nakazato (2017)](https://pubmed.ncbi.nlm.nih.gov/29541130/) observed similar gains from push-ups and low-load bench press over eight weeks in 18 young men when they matched resistance by adjusting push-up position. The result depends on the variation and the population. It does not establish a direct conversion between wall, knee and floor push-ups or between those movements and dumbbell loads.

## What TojiMaker implements

The exercise names, cues, variations and eight workout templates come from [the local catalog](../src/catalog.ts) and [coaching library](../src/coaching.ts). The [engine](../src/engine.ts) applies equipment, ability and movement limits. [Strength progression](../src/strength.ts) uses that player’s own journal. The product comparisons above informed the interaction design. No service supplies or evaluates a player’s individual workout.

### Choosing the format

The engine applies the player's movement limits, equipment and substitutions before choosing the format. A [2021 systematic review of circuit training](https://pubmed.ncbi.nlm.nih.gov/33924785/) found improvements in strength and cardiorespiratory fitness across varied programs. The following scheduling decisions are TojiMaker defaults. The research does not establish an optimal app sequence or rest timer for an individual.

- Bodyweight sessions and Core use circuits. Log one set of each movement before repeating the sequence. Each movement still progresses from its own results across all rounds.
- Full Body, Strength, Upper Body and Lower Body use straight sets when the selected movements include dumbbells. Finish one exercise before changing stations. Extra sets go to rep-based lifts first. The timer allows 90 seconds between sets of an exercise and 30 seconds to change exercises.
- Rush and Tempo use one to four rounds of timed intervals. Recovery Flow uses a single mobility sequence. In mixed sessions, conditioning and holds retain their own timers. Lifts wait for input.

| Approximate session | Circuit | Between moves / rounds | Straight sets |
| --- | --- | --- | --- |
| 15 min | 2 rounds of 3 moves | 15s / 45s | 5 sets, one each |
| 20 min | 2 rounds of 5 moves | 25s / 60s | 8 sets, three moves repeated |
| 25 min | 3 rounds of 5 moves | 25s / 60s | 10 sets, two each |
| 30 min | 3 rounds of 5 moves | 40s / 90s | 12 sets, two moves get a third set |

These durations include warm-up and cooldown. Rep speed, transitions and optional extra rest affect actual duration. A lighter strength day caps the circuit at two rounds. Short straight-set workouts switch to one bodyweight pass on a lighter day. Once a session starts, the order stays fixed. Swapping changes the remaining work for that exercise and updates the cooldown. Older in-progress sessions retain their saved order and timers. A short weekly schedule may fall below recommended frequency or volume for some muscle groups.

### Preparation and recovery

[Movement selection](../src/routine.ts) uses the actual exercises. For example, an upper-body push and pull session prepares the shoulders with rolls and standing W pulls, then stretches the chest, upper back and shoulders. A leg session can use heel taps and hip hinges, then stretch the thighs, hamstrings and calves. Standing-only sessions stay upright. A floor stretch only appears if the main workout already uses the floor.

- **Warm-up.** Three minutes of easy movement lead into two 90-second dynamic movements. The [NHS warm-up guide](https://www.nhs.uk/live-well/exercise/how-to-warm-up-before-exercising/) gives a six-minute example that begins by marching. The app changes the opening if marching has been flagged.
- **Cooldown.** Walk slowly, then follow three gentle stretches. The [NHS stretching guide](https://www.nhs.uk/live-well/exercise/how-to-stretch-after-exercising/) illustrates lower-body holds of 15–20 seconds. The [Mayo Clinic guide](https://www.mayoclinic.org/healthy-lifestyle/adult-health/multimedia/shoulder-stretches/vid-20084699) illustrates upper-body stretches. The player cues each side separately for 20 seconds and gives bilateral holds 30 seconds.
- **Adjust the time.** Four minutes is the in-app cooldown budget, including about two minutes of easy walking. The [American Heart Association](https://www.heart.org/en/healthy-living/exercise-and-physical-activity/fitness-basics/warm-up-cool-down) suggests slowing the walking pace over 5–10 minutes. Pause the timer and continue gently as needed before stretching. Breathe normally, avoid bouncing and stop if you feel pain or feel unwell.

Warm-up, rest and cooldown never count as completed sets. A skipped main set leaves a gap, even if all the stretch timers finish.

### How the next target is chosen

These are general adult fitness app defaults. The studies above support the broad training principles and do not establish the exact cutoffs.

1. Start with eight reps, five per side on alternating moves or 25 seconds on timed movements. Returning players start more gently. The player supplies the first weight in kg or lb for one dumbbell. The app carries the most recent weight forward within that exercise. A player can correct entries in **Review sets** before saving.
2. Look up the most recent attempt at the same variation, including attempts in other workouts. For a comfortable, complete session with at least as many sets as the new target, use the lowest rep count across all sets. If every set meets the goal, suggest one rep above that lowest count, capped at 12, or eight per side. All sets of a loaded exercise must use the same weight. An easy, completed hold can gain five seconds up to 45 seconds.
3. After two comfortable training dates at 12 or more reps on every planned set at the same load, suggest an optional increase near 5%, rounded to half-kilogram or one-pound increments. Skip increases over 10%. Restart at eight reps with the suggested weight. This is an editable suggestion. The app does not know which weights are physically available.
4. Repeat a target after a one-rep miss. A larger miss or a hard rating reduces the target and clears the suggested load. A gap over 28 days calls for an easier return. Partial workouts, substitutions, flagged exercises and deliberately light sessions cannot earn an increase. Reporting pain pauses training for review.
5. A personal record compares the best matching set from each workout. Progression checks **every** planned set. Older timed workouts retain their original timers and records. An optional representative set from an older workout cannot substitute for a set-by-set log.

### A 15-minute circuit

An unrestricted beginner starting Full Body Ignition without weights gets a short circuit. The player sees each exercise once on the preview.

<p>
  <img src="circuit-plan.png" width="31%" alt="The three exercises that repeat in each of two rounds">
  <img src="circuit-round.png" width="31%" alt="Logging chair stands at the beginning of round two">
  <img src="cooldown-stretch.png" width="31%" alt="Thigh stretch with the timer for the first side">
</p>

| Phase | What the player does |
| --- | --- |
| Warm-up | Easy march for 3 minutes, heel taps and rolls for 90 seconds, then shoulder rolls for 90 seconds |
| Round 1 | 8 chair stands, 8 wall push-ups, 8 standing W pulls |
| Round break | Rest for 45 seconds |
| Round 2 | Repeat those three moves, logging the actual reps again |
| Cooldown | Walk slowly, stretch each thigh for 20 seconds, then hold chest and upper back stretches for 30 seconds each |

The player gets 15 seconds between moves. The last set goes directly into the slow walk. If chair stands go well but the second wall push-up set falls short, the chair stand target can still increase independently.

### A straight-set example

A player targets two sets of eight on both moves, then rates the workout **Just right**.

| Exercise | Actual result | Next target |
| --- | --- | --- |
| Goblet squat | 8 and 8 at 10 kg | 2 × 9 at 10 kg |
| Dumbbell row | 8 and 7 with 5 kg in each hand | 2 × 8 with 5 kg in each hand |

See the [circuit engine tests](../tests/circuits.test.ts) and [player tests](../tests/circuits.spec.ts) for round order, movement limits, stretch timers and resuming. The [strength tests](../tests/strength.test.ts) and [logging tests](../tests/strength.spec.ts) cover progression, corrections, backups and awards.
