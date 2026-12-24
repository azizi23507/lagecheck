# Metrics: performance, accessibility and usability

Measured on 23 Dec 2026 on the live app, https://getlagecheck.duckdns.org, before and after three fixes: compression, loading the map after the page, and loading the model at startup. Unless marked "before", all numbers are from after the fixes. On 24 Dec 2026 we changed when the map starts on phones and repeated the measurement with a slowed-down phone; the numbers marked "slowed down" and "measured" are from that day. The accessibility results are newer than the rest too: they come from the same version with the accessibility fixes, tested in local Docker. The raw summaries are in [docs/metrics/](metrics/), written by `frontend/scripts/measure.mjs` (`npm run metrics`).

| What | Tool | Pages |
|---|---|---|
| Performance, SEO, best practices | Lighthouse 13.9.1, Chrome 159, median of 3 runs | Check: start page and result (café, Leopoldstraße 50) |
| Accessibility | axe-core 4.14.1, Chromium 161 | Check (start and result), Compare, Match and Report, in English and German, at 1440 and 375 px |
| Keyboard | Playwright, Chromium 161 | Check, from the start page to the result |
| API times | Node.js 24, one request at a time | `/score`, `/compare` (3 addresses), `/match`, `/heatmap` |
| Build size | Vite production build | JavaScript and CSS |
| Server memory | `docker stats` on the live server | the three containers |

All requests used our saved demo addresses. This was not a load test: the numbers say nothing about many users at the same time. They come from one computer and one internet connection, so other places will see other times.

## Before and after

| | Before | After the three fixes | Map starts with the result (phones) |
|---|---|---|---|
| **Performance score, slowed-down phone:** start / result | 27 / 26 | 50 / 56 | **90** / 57 |
| **TBT, slowed-down phone:** start / result | 2,053 / 2,760 ms | 2,385 / 2,582 ms | **117** / 2,352 ms |
| **LCP, slowed-down phone:** start / result | 11.1 s / 10.6 s | **3.2 s / 2.6 s** | 2.9 s / 2.4 s |
| Performance score, desktop, measured: start / result | 65 / 59 | 64 / 61 | 75 / 68 |
| LCP, desktop, measured: start / result | 1.1 s / 1.5 s | 1.0 s / 1.5 s | 0.8 s / 1.1 s |
| Performance score, default settings, mobile: start / result | 66 / 64 | 69 / 67 | not repeated |
| Performance score, default settings, desktop: start / result | 69 / 55 | 72 / 68 | not repeated |
| **JavaScript sent, all files** | 1,881 kB | **544 kB** | the same; on a phone's start page 95 kB |
| JavaScript needed before the page shows | 1,368 kB | 95 kB | the same |
| `/score` answer sent | 24.3 kB | 4.6 kB | the same |
| **First `/match` after a start, local Docker** | 7.3 s | **0.2 s** | the same |

- The big gain of the three fixes is on slow connections: the first content shows about 8 seconds earlier. On a fast desktop little changes; differences of a few points are normal between runs.
- **The three fixes did not shorten the blocking time (TBT).** The map code did the same work as before, only after the first content.
- **Starting the map with the first result fixes this for the start page on phones, not for the result page.** The work is not gone: on a slow phone, the page still blocks for about 2 seconds after the first result has been drawn. The change on the result page is within the normal differences between runs.
- Desktop still starts the map at once. Its better numbers on 24 Dec are not from this change.
- The first `/match` is fast once the model has loaded in the background, about 8 seconds after the start. A `/match` that comes earlier waits for it. On live, the first `/match` we sent after the update took 0.8 s, including a new connection. We have no live number from before the fix.

**What we tried for the map on phones** (local Docker, slowed-down phone, median of 3 runs, TBT start / result):

| Variant | TBT | Kept |
|---|---|---|
| As before: start at once | 1,845 / 2,405 ms | |
| Start when the map scrolls into view | 1,802 / 2,384 ms | no: the map is already on the first screen, so it starts at once |
| Start after the result, when the browser is idle; without a result, not at all | 113 / 2,301 ms | yes, for phones |

Three smaller ideas were in the test builds too and are not kept, because the result page did not get clearly faster with them: opening the map directly at the address, skipping MapLibre's check of the map style, and a faster way to draw the icons.

## Performance

**Lighthouse scores** (0 to 100, default settings)

| Page | Mode | Performance | Accessibility | Best practices | SEO |
|---|---|---|---|---|---|
| Start | mobile | 69 | 100 | 100 | 92 |
| Start | desktop | 72 | 100 | 100 | 92 |
| Result | mobile | 67 | 100 | 100 | 92 |
| Result | desktop | 68 | 100 | 100 | 92 |

**Loading times**

| Page | Mode | Method | FCP | LCP | TBT | CLS |
|---|---|---|---|---|---|---|
| Start | mobile | calculated | 1.1 s | 1.1 s | 3,101 ms | 0 |
| Start | mobile | **slowed down** | **2.9 s** | **2.9 s** | 117 ms | 0 |
| Start | desktop | calculated | 0.4 s | 0.4 s | 723 ms | 0 |
| Start | desktop | measured | 0.8 s | 0.8 s | 510 ms | 0 |
| Result | mobile | calculated | 1.0 s | 1.0 s | 3,823 ms | 0.007 |
| Result | mobile | **slowed down** | **2.4 s** | **2.4 s** | 2,352 ms | 0.041 |
| Result | desktop | calculated | 0.4 s | 1.1 s | 803 ms | 0.015 |
| Result | desktop | measured | 0.6 s | 1.1 s | 695 ms | 0.013 |

FCP: first content visible. LCP: largest content visible (good: up to 2.5 s). TBT: time the page is blocked by scripts (good: up to 200 ms). CLS: how much the page jumps (good: up to 0.1).

The calculated rows and the scores above are from 23 Dec, before the change of the map start.

*Calculated* is the Lighthouse default: it loads the page fast and estimates the times on a slow network. For this app its FCP and LCP are too good, because nothing shows until the main script has arrived. So we also measured with network and processor really slowed down (slow 4G, processor 4 times slower). For desktop this method does not slow anything down. With it the mobile performance score is 90 (start) and 57 (result), and the desktop score 75 and 68.

On the result page on a phone, the LCP is a line of text that shows before the score. The score follows when the API answers: in one of the slowed-down runs the answer arrived after 3.2 s, before the fixes after 11.5 s.

**Build size**

| Part | Raw | With gzip |
|---|---|---|
| Main script (React, our code) | 293 kB | 94 kB |
| MapLibre, loaded after the page | 1,099 kB | 298 kB |
| MapLibre worker, loaded with the map | 512 kB | 148 kB |
| CSS | 91 kB | 15 kB |

nginx in the frontend container compresses these files and the API answers with gzip.

**API response times** in ms

| Endpoint | Live: first request | Live: median | Live: p95 | Local Docker: first request | Local Docker: median | Local Docker: p95 |
|---|---|---|---|---|---|---|
| `/score` | 253 | 44 | 53 | 166 | 11 | 12 |
| `/compare` | 167 | 49 | 62 | | | |
| `/match` | 408 | 189 | 201 | 246 | 238 | 269 |
| `/heatmap` | 185 | 38 | 46 | | | |

Median and p95 are from 20 requests on an open connection. The first request opens a new connection. The live server was already running with its data in memory; the local app had just been started, and its model had already loaded in the background.

**Server memory**

| Container | Memory |
|---|---|
| backend, model loaded | 540 MB |
| database | 30 MB |
| frontend | 5 MB |
| **Total** | **about 575 MB of 1.86 GB (31 %)** |

Measured with `docker stats` 30 seconds after a restart, on the live server: AWS Lightsail with 2 GB RAM and 2 GB swap. Caddy and the system run outside the containers and are not included.

## Accessibility

axe finds no problems any more on the 20 pages it checks (5 pages, 2 languages, 2 screen sizes). The first measurement had four findings, all fixed:

| Impact | Finding | Where | Fix |
|---|---|---|---|
| serious | Screen readers could miss the fit ("Strong", "Good", ...) (`aria-prohibited-attr`) | Match | The visible word is now read out |
| serious | The DE and EN buttons had names without the visible text, a problem for voice control (`label-content-name-mismatch`) | all pages | They are named "DE, Deutsch" and "EN, English" |
| serious | Some browsers could not scroll the result panel with the keyboard (`scrollable-region-focusable`) | Match, 1440 px | The panel can be focused on Check, Compare and Match, and has a name |
| moderate | A heading level was skipped (`heading-order`) | Report | "Location report" is the h1, the address the h2 |

axe cannot decide some cases (`needsReview` in `accessibility.json`). We checked them by hand:

- **Letters in the Compare pins:** white on teal had only 4.1:1, and the pins not selected were half see-through. Now 4.7:1 and 9.5:1 (needed: 4.5:1).
- **Map sources at the bottom of the map:** at least 5.8:1, also over the dark markers.
- **Buttons A, B, C in Compare:** their names contain the letter ("Show A, ...").
- **S-Bahn icon:** white on green has 4.3:1. That is enough for an icon (3:1), and its name is next to it in the legend.
- **Report on a phone:** the map covered the first reason. Fixed.

**Keyboard only:** the whole flow works: reach the address field (8 × Tab), type, pick a suggestion, choose a business type, start the check, read and scroll the result. The focus is visible at all 13 stops. A link "Skip the map" leads from the form straight to the result: 1 × Tab and Enter instead of 15 × Tab. The result panel is a live region, so screen readers should announce it.

Automatic tests find only part of all problems. We have not tested with a real screen reader yet.

## In short

**Good:** the API answers fast, also right after a restart once the model has loaded, the server has memory to spare, the layout hardly moves while loading, the app can be used without a mouse, and axe finds no problems.

**Weak:** on a slow phone the first content still takes about 3 seconds, and after the first result the map code blocks the page for about 2 seconds. Nobody has tried the app with a real screen reader yet.

## Fixes, by impact

**Done**, with the results under "Before and after":

- Compress the files and the API answers (gzip in `frontend/nginx.conf`, so it works in all three environments)
- Load the map after the page
- Load the model in the background when the backend starts
- The accessibility findings (see "Accessibility"), and a link that skips the map
- A real `robots.txt`. The SEO points in the table above are from before; with the file, both pages get 100 on live
- On phones, start the map only when there is a result

**Still to do:**

1. **Shorten the blocking time on the result page on phones.** For example, show the result above the map, so the map can start when someone scrolls to it. Needs a test first.
2. **Test with a real screen reader** (NVDA on Windows, VoiceOver on an iPhone).

## Usability test (planned)

**Not done yet: there are no results so far.** We plan a test with 5 people from our interviews. Each person does 5 tasks on their own phone or laptop and thinks aloud, while one of us watches and does not help.

1. "You want to open a café at Leopoldstraße 50. How good is the area for it?"
   Done when the person names the score and can say what it is compared with.
2. "What speaks for this address, and what against it?"
   Done when the person names one reason for each.
3. "You could also rent at Herzogstraße 61 or Siegfriedstraße 11. Which of the three areas is best for your café?"
   Done when the person uses Compare and gives an answer that fits the result.
4. "You own an empty shop at Leopoldstraße 50 that used to be a café. Which types of business are most likely to open there?"
   Done when the person uses Match, sets the previous use and names one of the top 3.
5. "Save the result for your café as a PDF, to show it to your bank."
   Done when the person opens the report and reaches the print dialog.

For each task we note: done alone, done with problems or not done, the time, and where the person got stuck. Afterwards everyone fills in the **System Usability Scale** (SUS): 10 statements, rated from 1 to 5, which give a score from 0 to 100. The average across many products is about 68. With 5 people the test finds the biggest problems, but the SUS score is only a rough indication.
