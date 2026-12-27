# A shorter route to a personal first workout

**Design recommendation** — Ask about the outcome the player wants, what feels manageable today, and when and how they can train. Preview the actual first session and show which choice shaped it. Keep the anime character, optional tracking and reward sequence independent of the player’s ability.

## What existing apps do

This comparison uses the companies’ own descriptions of their products. It covers documented behavior only. We did not test competitor accounts or measure their conversion rates.

| First-party source | Documented behavior | Implication for TojiMaker |
| --- | --- | --- |
| [Hevy Trainer, Onboarding and Making Changes](https://www.hevyapp.com/features/workout-plan-generator/) | Hevy distinguishes experience, goal, available equipment, frequency, duration and muscle focus. Its preview shows exercise count and estimated time. A swap can apply to one workout or future sessions. | Let a player choose an explicit training focus. Show how it changes the upcoming workout and keep permanent changes distinct from a single swap. |
| [Fitbod, Getting Started](https://help.fitbod.me/hc/en-us/articles/30721771750039-Getting-Started-with-Fitbod-A-New-User-s-Guide) | Fitbod uses experience to set initial intensity and adapts recommendations to logged performance. | Let starting ability determine the initial interval. Preserve feedback when someone changes a name or a preferred training focus. |
| [Runna, How Does Runna Build Your Training Plan Around Your Current Fitness?](https://support.runna.com/en/articles/15231838-how-does-runna-build-your-training-plan-around-your-current-fitness) | New and returning runners answer questions about recent activity. Race plans use different inputs such as mileage and finish times. | Give beginners concrete examples of movements they can already do. Offer a conservative starting point when uncertain. Ask for detail only where it changes the plan. |
| [Freeletics, Adapt your Bodyweight training session](https://help.freeletics.com/hc/en-us/articles/360003933780-Adapt-your-Bodyweight-training-session) | On eligible sessions the player can adjust time, equipment, space, noise or difficulty for that day. Options vary by program. | Keep the setup focused on a typical week. Let a player handle a busy day at workout time without rebuilding the profile. |

## What the evidence supports

- [Bergevi et al., JMIR Human Factors, 2022](https://humanfactors.jmir.org/2022/2/e34278) synthesized 23 studies with 769 adults. Participants valued services that adapted to them, were manageable and worked reliably. Repetitive manual entry was a barrier. These are reported preferences across activity and diet services. They cannot establish how many onboarding screens improve retention.
- [Peng et al., 2022, results and Table 2](https://pmc.ncbi.nlm.nih.gov/articles/PMC9223740/) pooled 35 randomized trials of planning interventions. Physical activity improved on average, with a standardized mean difference of 0.35 (95% CI 0.25–0.44). The five online-only trials had an inconclusive estimate of 0.14 (95% CI −0.02–0.31). Let people choose realistic training days and see the next date. Treat any effect on workout completion as a hypothesis to test.
- The [GOV.UK Service Manual on form structure](https://www.gov.uk/service-manual/design/form-structure) recommends identifying the use of each answer and branching around irrelevant questions. For this app, keep optional weight tracking separate from decisions about the first workout.

## Applying this to TojiMaker

The starting version, `386a601`, couples the build to a workout rotation in [the planner](../src/engine.ts). The [setup questions](../src/SetupQuestion.tsx) already cover movement limits, equipment and scheduling. The [preview](../src/Onboarding.tsx) already lists the five main moves. The opportunity is to make the connection between answers and exercises obvious.

| Decision | What the player should see |
| --- | --- |
| What do I want to work on? | One clear priority reflected in workout selection. Keep the choice of artwork available. |
| What can I do comfortably now? | Recognizable movement examples and a work/rest interval that reflects the answer. Avoid requiring a physical test. |
| What can I use or need to avoid? | Actual movement substitutions. For example, avoiding squats should change a beginner’s chair stand when the first full-body workout includes one. Show any wall or chair the final plan requires. |
| What fits my week? | Minutes, selected days and the next actual training date. Keep program length and weight tracking editable without requiring extra data entry. |
| What do I do next? | One prominent next action, with a direct way to revise the plan before committing. Keep the exercise name and written cue available while media loads. |

The [exercise player](../src/Guide.tsx) already had a video poster. The poster could be late too. [web.dev’s video guidance](https://web.dev/learn/performance/video-performance) describes lightweight previews and warns about competing downloads. [Chrome’s precaching guidance](https://developer.chrome.com/docs/workbox/precaching-dos-and-donts) highlights bandwidth costs. Prioritize the active screen and test both an uncached visit with delayed media and repeat visits offline.

## What changed

Five main screens lead to a preview. Choosing **Returning** gives a new player a starting interval of 20 seconds of work and 40 seconds of rest. The default beginner interval is 25 seconds of work and 35 seconds of rest. The player can see the actual intervals and equipment before saving. These are product settings in the existing workout generator. The research does not establish an optimal duration or screen count.

For example, an Athletic build normally starts with Full Body Ignition. Choosing **Upper body** instead makes Upper Body Force the first and fourth scheduled sessions. Other sessions keep cycling through the build’s other workouts. Choosing **Standing exercises only** constrains the movements in those workouts. **Adjust today only** shortens a workout or removes dumbbells without rewriting next week’s settings.

<p>
  <img alt="Player selecting an upper body focus" width="30%" src="focus.png">
  <img alt="Personalized plan with standing exercises and 20-second work intervals" width="30%" src="onboarding.png">
</p>

## Loading checks

Compared with build `386a601` in silent headless Chrome. Each column uses the median of three fresh visits with a 390 × 844 viewport, 1.6 Mbps download, 150 ms simulated latency, gzip for text assets, reduced motion and service workers disabled to isolate the initial visit. The local test server also held individual media responses for 120 ms. Times are lab measurements and will vary by device and network.

| Opening screen | Before | Updated |
| --- | ---: | ---: |
| Browser-reported first contentful paint | 1.98 s | 0.40 s |
| Build controls present on an animation frame | 1.45 s | 1.55 s |
| Full-resolution portraits loaded | 1.98 s | 2.29 s |
| Subresource transfer through network idle | 1.27 MB | 0.70 MB |

The launch screen supplies the earlier first paint. Controls and full portraits still take time. Each card now shows its own lightweight portrait while the large file arrives. The separate offline installation still downloads about 25 MB. Two low-priority downloads at a time keep the remaining library from filling the request queue.

In a separate run with movement files held indefinitely, opening the guide and selecting **Wall push-up** caused 26 demo requests before the change and two afterward. The new guide uses a shared set of thumbnails. The full-size requests are for the active poster and video. The pose and written instructions remain visible during the delay. [Media tests](../tests/media.spec.ts) also simulate an outright failure, retry the video and check for muted playback.

<p>
  <img alt="Previous wall push-up screen with a blank player while media was delayed" width="36%" src="demo-delay-before.png">
  <img alt="Updated wall push-up screen with the exercise still visible during the same delay" width="36%" src="demo-delay-after.png">
</p>

For a separate upgrade check, a fresh browser installed the previous build, saved a plan and logged water. After updating the service worker, the browser went offline and reloaded. The saved profile and journal matched their original values, the editor opened the five-step flow, and all five exercise previews loaded after changing the training focus.

## What still needs a user study

Compare two players with identical artwork and different goals. Ask each to explain their first session, point to a choice that changed it, and change one preference without restarting. Then delay the media requests and confirm they can still identify the exercise, read the cue and pause. Record time to the first usable plan, unnecessary taps and any blank states. Automated layout and playback checks cannot establish whether a person understood the plan.
