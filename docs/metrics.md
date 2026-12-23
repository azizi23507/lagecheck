# Metrics: performance, accessibility and usability

Measured on 23 Dec 2026 on the live app, https://getlagecheck.duckdns.org. The raw summaries are in [docs/metrics/](metrics/), written by `frontend/scripts/measure.mjs` (`npm run metrics`).

| What | Tool | Pages |
|---|---|---|
| Performance, SEO, best practices | Lighthouse 13.9.1, Chrome 159, median of 3 runs | Check: start page and result (café, Leopoldstraße 50) |
| Accessibility | axe-core 4.14.1, Chromium 161 | Check (start and result), Compare, Match and Report, in English and German, at 1440 and 375 px |
| Keyboard | Playwright, Chromium 161 | Check, from the start page to the result |
| API times | Node.js 24, one request at a time | `/score`, `/compare` (3 addresses), `/match`, `/heatmap` |
| Build size | Vite production build | JavaScript and CSS |

All requests used our saved demo addresses. This was not a load test: the numbers say nothing about many users at the same time. They come from one computer and one internet connection, so other places will see other times.

## Performance

**Lighthouse scores** (0 to 100, default settings)

| Page | Mode | Performance | Accessibility | Best practices | SEO |
|---|---|---|---|---|---|
| Start | mobile | 66 | 100 | 100 | 92 |
| Start | desktop | 69 | 100 | 100 | 92 |
| Result | mobile | 64 | 100 | 100 | 92 |
| Result | desktop | 55 | 100 | 100 | 92 |

**Loading times**

| Page | Mode | Method | FCP | LCP | TBT | CLS |
|---|---|---|---|---|---|---|
| Start | mobile | calculated | 1.4 s | 1.4 s | 3,451 ms | 0 |
| Start | mobile | **slowed down** | **11.1 s** | **11.1 s** | 2,053 ms | 0 |
| Start | desktop | calculated | 0.3 s | 0.3 s | 752 ms | 0 |
| Start | desktop | measured | 1.1 s | 1.1 s | 737 ms | 0 |
| Result | mobile | calculated | 1.4 s | 1.4 s | 5,190 ms | 0 |
| Result | mobile | **slowed down** | **10.6 s** | **10.6 s** | 2,760 ms | 0.03 |
| Result | desktop | calculated | 1.6 s | 1.9 s | 812 ms | 0.013 |
| Result | desktop | measured | 0.8 s | 1.5 s | 1,157 ms | 0.013 |

FCP: first content visible. LCP: largest content visible (good: up to 2.5 s). TBT: time the page is blocked by scripts (good: up to 200 ms). CLS: how much the page jumps (good: up to 0.1).

*Calculated* is the Lighthouse default: it loads the page fast and estimates the times on a slow network. For this app its FCP and LCP are far too good, because the page stays empty until the whole script has arrived. So we measured again with network and processor really slowed down (slow 4G, processor 4 times slower). For desktop this method does not slow anything down. With it the mobile performance score is 27 (start) and 26 (result), and the desktop score 65 and 59.

**Build size**

| Part | Raw | With gzip |
|---|---|---|
| Main script (React, MapLibre, our code) | 1,368 kB | 387 kB |
| MapLibre worker | 512 kB | 148 kB |
| CSS | 90 kB | 15 kB |

The live server sends these files **without** compression, so visitors download the raw size.

**API response times** in ms

| Endpoint | Live: first request | Live: median | Live: p95 | Local Docker: first request | Local Docker: median | Local Docker: p95 |
|---|---|---|---|---|---|---|
| `/score` | 366 | 51 | 79 | 171 | 11 | 11 |
| `/compare` | 197 | 76 | 115 | | | |
| `/match` | 323 | 219 | 230 | **7,309** | 239 | 248 |
| `/heatmap` | 140 | 38 | 47 | | | |

Median and p95 are from 20 requests on an open connection. On live, the first request opens a new connection, but the server was already running with its data in memory. In local Docker the app had just been started: its first `/match` loads the model. We expect a similar wait on live after every deploy, but did not measure it there.

## Accessibility

axe found no critical problems. The findings are the same in English and German:

| Impact | Finding | Where | Elements per page |
|---|---|---|---|
| serious | The fit ("Strong", "Good", ...) has a label that screen readers may ignore, and the visible word is hidden from them (`aria-prohibited-attr`) | Match | 18 (phone: 5) |
| serious | The DE and EN buttons are named "Deutsch" and "English", which does not contain the visible text; a problem for voice control (`label-content-name-mismatch`) | all pages | 2 |
| serious | The scrolling result panel has no control inside, so some browsers cannot scroll it with the keyboard (`scrollable-region-focusable`) | Match, 1440 px | 1 |
| moderate | A heading level is skipped, h1 to h3 (`heading-order`) | Report | 1 |

axe could not decide some cases, mostly the contrast of texts and letters on the map. They are listed as `needsReview` in `accessibility.json` and still need a check by hand. Lighthouse gives accessibility 100 because it tests fewer rules and leaves some findings out of the score.

**Keyboard only:** the whole flow works: reach the address field (8 × Tab), type, pick a suggestion, choose a business type, start the check, read the result. The focus was visible at all 26 stops. From the button to the first control in the result it takes 15 × Tab, through the map and its legend. The result panel is a live region, so screen readers should announce it; we have not tested this with a real screen reader.

## In short

**Good:** the API answers fast, the layout hardly moves while loading, the app can be used without a mouse, and axe found nothing critical.

**Weak:** on a slow phone the page stays empty for about 11 seconds, and the map code blocks it for another 2 to 3 seconds. The first empty-shop ranking after a restart is slow. In that ranking, screen readers may miss the fit.

## Fixes, by impact

1. **Compress the files on the live server** (`encode zstd gzip` in `deploy/Caddyfile`). The main script takes 8.6 of the 11 seconds on the slowed-down phone and would shrink to 28 % of its size, which should save about 6 seconds. It also makes the API answers smaller.
2. **Load the map after the page.** Put MapLibre in its own file, so the form and the result show before the map. This shortens the empty page further and moves the blocking time behind the first content.
3. **Load the model when the backend starts**, not with the first `/match` (7.3 s in local Docker).
4. **Make the fit in the ranking readable for screen readers:** remove the `aria-label` and stop hiding the word.
5. **Make the Match result panel focusable** (`tabindex="0"` with a name), so it scrolls with the keyboard in every browser.
6. **Name the language buttons with their visible text**, for example "DE, Deutsch".
7. **Add a link from the form to the result**, to skip the 15 Tab stops of the map.
8. **Small ones:** use h2 instead of h3 on the report, and add a real `robots.txt` (the server now answers with the app's HTML page, which costs the SEO points).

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
