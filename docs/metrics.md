# Metrics: performance, accessibility and usability

Measured on Dec 24, 2026 on the live app with Munich and Berlin, https://getlagecheck.duckdns.org. The sections "Before and after: three fixes" and "Map on phones" are the history of the old design, from Dec 23 and 24. The raw summaries are in [docs/metrics/](metrics/), written by `frontend/scripts/measure.mjs` (`npm run metrics`).

| What | Tool | Pages |
|---|---|---|
| Performance, SEO, best practices | Lighthouse 13.9.1, Chrome 159, median of 3 runs | Home, and the result in Check (café, Leopoldstraße 50) |
| Accessibility | axe-core 4.14.1, Chromium 161 | 12 pages (home, Find a location, result, Compare, Match, both reports, For brokers, How it works, Pricing, About, Legal), in English and German, at 1440 and 375 px |
| Keyboard | Playwright, Chromium 161 | From the home page over Find a location to the result |
| API times | Node.js 24, one request at a time | `/score`, `/compare` (3 addresses), `/match`, `/heatmap` |
| Build size | Vite production build | JavaScript and CSS |
| Server memory | `docker stats` on the live server | the three containers |

All requests used our saved demo addresses. This was not a load test: the numbers say nothing about many users at the same time. They come from one computer and one internet connection, so other places will see other times.

## New design

The app got a new design with a 3D city on the home page, a 3D map and more pages. Later the same day came animations, a second city and a page of its own for the address. All columns are from the live app.

| | Old design | New design | With animations and two cities |
|---|---|---|---|
| Performance score, slowed-down phone: home / result | **85** / 67 | 81 / **71** | 81 / 62 (see below) |
| LCP, slowed-down phone: home / result | **3.2 s** / 4.5 s | 3.6 s / **4.2 s** | 3.5 s / 5.7 s (see below) |
| TBT, slowed-down phone: home / result | 97 / 483 ms | **72** / **363** ms | 100 / 367 ms |
| CLS, slowed-down phone: home / result | 0 / 0 | 0 / 0 | 0 / 0 |
| Performance score, desktop, measured: home / result | 68 / 63 | 79 / **68** | **93** / 53 (see below) |
| Sent on a phone before the map: home / result | **190 / 195 kB** | 242 / 212 kB | 247 / 217 kB |
| Main script, with gzip | **94 kB** | 107 kB | 111 kB |

- **The lower score of the result page comes mostly from the counting number.** The score now counts up for 1.3 seconds, and Lighthouse takes the finished number as the largest content. The result itself does not appear later: on a slowed-down phone it is on the page after 2.8 s with the counting and 2.9 s without it (median of 3 runs each); the LCP is 4.2 s and 2.8 s. So people wait 1.3 seconds longer for the final number, but not for the reasons. For anyone who has animations switched off in their system, the number is there at once.
- **A second city costs almost nothing on the page:** 4 kB more script, the animations included. The data of a city only loads when someone chooses it.
- **The home page appears about 0.4 seconds later on a slow phone than in the old design.** The new font (90 kB) loads early on purpose, so the page does not jump, and the main script is a bit larger. After that the page blocks less.
- A first version of the home page had a score of only 60 in local Docker: the page jumped when the font arrived (CLS 0.18), and the browser laid out the whole long page at once (TBT 607 ms). Now the font loads early, the lower sections are laid out when they come near the screen, and the picture with 100 stores is one drawing instead of 100.
- The space for a result is kept free on all screens, so nothing jumps when it arrives.
- On a desktop the 3D map loads with the result, and its code still blocks the page for about a second.
- **Without WebGL** the pages still work: the city, the tower and the map are missing, but the score, the reasons and the numbers are there.

### Moving the map

Pictures per second while the 3D map moves, on a simulated slow phone (375 px, 3 pixels per point, processor 4 times slower, local build, median of 3 runs, Dec 24, 2026):

| | Before | After |
|---|---|---|
| Turn | 10 | **27** |
| Zoom in | 8 | **25** |
| Move sideways | 18 | **32** |

What made the difference: the names next to the tower move without React; dots, names and streets are 3 map layers instead of 17; our own points are in 5 map tiles instead of 29; the free space for icons and names is looked for every 0.2 s, not for every picture; street names start at zoom 15.5; at most 2 pixels per point. Switching off edge smoothing saved nothing, so it stayed on.

## Before and after: three fixes (old design)

| | Before | After the three fixes | Phones: map starts with the result | Phones: result before the map |
|---|---|---|---|---|
| **Performance score, slowed-down phone:** start / result | 27 / 26 | 50 / 56 | **90** / 57 | 85 / **67** |
| **TBT, slowed-down phone:** start / result | 2,053 / 2,760 ms | 2,385 / 2,582 ms | **117** / 2,352 ms | 97 / **483** ms |
| **LCP, slowed-down phone:** start / result | 11.1 s / 10.6 s | **3.2 s / 2.6 s** | 2.9 s / 2.4 s | 3.2 s / 4.5 s (see below) |
| CLS, slowed-down phone: result | | 0.037 | 0.041 | **0** |
| Performance score, desktop, measured: start / result | 65 / 59 | 64 / 61 | 75 / 68 | 68 / 63 |
| LCP, desktop, measured: start / result | 1.1 s / 1.5 s | 1.0 s / 1.5 s | 0.8 s / 1.1 s | 0.9 s / 1.2 s |
| Performance score, default settings, mobile: start / result | 66 / 64 | 69 / 67 | not repeated | not repeated |
| Performance score, default settings, desktop: start / result | 69 / 55 | 72 / 68 | not repeated | not repeated |
| **JavaScript sent, all files** | 1,881 kB | **544 kB** | the same; on a phone's start page 95 kB | the same; on a phone 95 kB until someone scrolls to the map |
| JavaScript needed before the page shows | 1,368 kB | 95 kB | the same | the same |
| `/score` answer sent | 24.3 kB | 4.6 kB | the same | the same |
| **First `/match` after a start, local Docker** | 7.3 s | **0.2 s** | the same | the same |

- The big gain of the three fixes is on slow connections: the first content shows about 8 seconds earlier. On a fast desktop little changes; differences of a few points are normal between runs.
- **The three fixes did not shorten the blocking time (TBT).** The map code did the same work as before, only after the first content.
- **Starting the map with the first result fixed this for the start page on phones, not for the result page.**
- **Showing the result before the map fixed the result page.** On phones the order is now form, result, map, and the map starts when someone scrolls near it or taps "Show on map". The work is not gone: on a slow phone, the page still blocks for about 2 seconds at that moment, but no longer while people read their score.
- **The higher LCP on the result page is not a slower page.** Before, Lighthouse took the line with the sources as the largest content, which shows before the result. Now that line is further down, and Lighthouse takes the result itself. The score appears at the same time as before: after 3.5 s on a slowed-down phone in local Docker, median of 5 runs each.
- The desktop layout did not change. The desktop numbers go up and down between the measurements, most likely because of the computer they ran on.
- The first `/match` is fast once the model has loaded in the background, about 8 seconds after the start. A `/match` that comes earlier waits for it. On live, the first `/match` we sent after the update took 0.8 s, including a new connection. We have no live number from before the fix.

### Map on phones

What we tried (local Docker, slowed-down phone, median of 3 runs, TBT start / result):

| Variant | TBT | Kept |
|---|---|---|
| As before: start at once | 1,845 / 2,405 ms | |
| Start when the map scrolls into view | 1,802 / 2,384 ms | no: the map is already on the first screen, so it starts at once |
| Start after the result, when the browser is idle; without a result, not at all | 113 / 2,301 ms | yes, for phones |

After that, the same comparison for the order on the page: result after the map 193 / 3,604 ms, result before the map 197 / 517 ms. The computer was slower in this comparison, so only compare numbers from the same one. A first version made the page jump (CLS 0.45), because the result pushed the empty map box down. Now the box is hidden until there is a result, and space for the result is kept free.

Three smaller ideas were in the first test builds too and are not kept, because the result page did not get clearly faster with them: opening the map directly at the address, skipping MapLibre's check of the map style, and a faster way to draw the icons.

## Performance

**Lighthouse scores** (0 to 100, default settings)

| Page | Mode | Performance | Accessibility | Best practices | SEO |
|---|---|---|---|---|---|
| Home | mobile | 93 | 100 | 100 | 100 |
| Home | desktop | 81 | 100 | 100 | 100 |
| Result | mobile | 96 | 100 | 100 | 100 |
| Result | desktop | 67 | 100 | 100 | 100 |

**Loading times**

| Page | Mode | Method | FCP | LCP | TBT | CLS |
|---|---|---|---|---|---|---|
| Home | mobile | calculated | 1.6 s | 1.6 s | 275 ms | 0 |
| Home | mobile | **slowed down** | **3.5 s** | **3.5 s** | 100 ms | 0 |
| Home | desktop | calculated | 0.3 s | 0.3 s | 439 ms | 0 |
| Home | desktop | measured | 0.8 s | 0.8 s | 177 ms | 0 |
| Result | mobile | calculated | 1.6 s | 2.3 s | 144 ms | 0 |
| Result | mobile | **slowed down** | **3.2 s** | **5.7 s** | 367 ms | 0 |
| Result | desktop | calculated | 0.3 s | 1.1 s | 916 ms | 0 |
| Result | desktop | measured | 0.7 s | 2.4 s | 1,289 ms | 0 |

FCP: first content visible. LCP: largest content visible (good: up to 2.5 s). TBT: time the page is blocked by scripts (good: up to 200 ms). CLS: how much the page jumps (good: up to 0.1).

*Calculated* is the Lighthouse default: it loads the page fast and estimates the times on a slow network. For this app its FCP and LCP are too good, because nothing shows until the main script has arrived. So we also measured with network and processor really slowed down (slow 4G, processor 4 times slower). For desktop this method does not slow anything down. With it the mobile performance score is 81 (home) and 62 (result), and the desktop score 93 and 53.

The scores go up and down between runs: the three runs for the home page on a phone had 76, 93 and 97 with the default settings, and 79, 81 and 82 slowed down. The tables show the median. On the result page, the LCP is the score number after it has counted up.

**Build size**

| Part | Raw | With gzip |
|---|---|---|
| Main script (React, our code, 3D city) | 337 kB | 111 kB |
| Information pages, For brokers, report: loaded when opened | 35 kB | 13 kB |
| MapLibre, loaded after the page | 1,099 kB | 298 kB |
| MapLibre worker, loaded with the map | 512 kB | 148 kB |
| CSS | 112 kB | 20 kB |

nginx in the frontend container compresses these files and the API answers with gzip.

**API response times** in ms

| Endpoint | First request | Median | p95 |
|---|---|---|---|
| `/score` | 361 | 41 | 49 |
| `/compare` | 144 | 55 | 69 |
| `/match` | 287 | 193 | 210 |
| `/heatmap` | 144 | 44 | 48 |

Measured on live. Median and p95 are from 20 requests on an open connection, all for Munich. The first request opens a new connection. The server was already running with its data in memory. Single requests for Berlin took 0.2 s (`/score`), 0.3 s (`/city`) and 0.5 s (`/match`), each with a new connection.

**Server memory**

| Container | Live, only Munich | Local Docker, Munich and Berlin |
|---|---|---|
| backend, models loaded | 540 MB | 710 MB |
| database | 30 MB | 90 MB |
| frontend | 5 MB | 14 MB |
| **Total** | **about 575 MB** | **about 815 MB** |

Measured with `docker stats`. The live server is an AWS Lightsail server with 1.86 GB of usable memory and 2 GB swap, so both cities need less than half of it. On live, the numbers with two cities are not measured yet. Caddy and the system run outside the containers and are not included.

## Accessibility

axe finds no problems on the 48 pages it checks (12 pages, 2 languages, 2 screen sizes). The first measurement of the old design had four findings, all fixed:

| Impact | Finding | Where | Fix |
|---|---|---|---|
| serious | Screen readers could miss the fit ("Strong", "Good", ...) (`aria-prohibited-attr`) | Match | The visible word is now read out |
| serious | The DE and EN buttons had names without the visible text, a problem for voice control (`label-content-name-mismatch`) | all pages | They are named "DE, Deutsch" and "EN, English" |
| serious | Some browsers could not scroll the result panel with the keyboard (`scrollable-region-focusable`) | Match, 1440 px | The panel can be focused on Check, Compare and Match, and has a name |
| moderate | A heading level was skipped (`heading-order`) | Report | "Location report" is the h1, the address the h2 |

axe cannot decide some cases (`needsReview` in `accessibility.json`), mostly text over a drawing or the map. We calculated the contrast of the color pairs ourselves: dark text on every background color has at least 6.8:1, the lighter text is only used on white and light gray and has at least 6.3:1, and the example text in the address field has 4.6:1 (needed: 4.5:1).

**Keyboard only:** the whole flow works: choose a business type and a city on the home page, go on to Find a location, enter the address, pick a suggestion, start the check, read and scroll the result. The focus is visible at all 24 stops. From the top of the home page it is 13 × Tab to the business type, then one each to the city and the button; "Skip to content" jumps over the navigation. The button puts the focus into the address field. The result needs 6 × Tab from the button that starts the check. It is a live region, so screen readers should announce it.

Automatic tests find only part of all problems. We have not tested with a real screen reader yet.

## In short

**Good:** the API answers fast, also right after a restart once the model has loaded, the server has memory to spare, the layout hardly moves while loading, the app can be used without a mouse, and axe finds no problems.

**Weak:** on a slow phone the first content takes 3 to 4 seconds, and the final score number is there after 4 to 6 seconds. The map code blocks the page when it starts: for about a second on a desktop, longer on a slow phone when someone scrolls to the map. Nobody has tried the app with a real screen reader yet.

## Fixes, by impact

**Done**, most with the results under "Before and after":

- Compress the files and the API answers (gzip in `frontend/nginx.conf`, so it works in all three environments)
- Load the map after the page
- Load the model in the background when the backend starts
- The accessibility findings (see "Accessibility"), and the result right after the form for keyboard users
- A real `robots.txt`.
- On phones, show the result before the map, and start the map only when someone scrolls to it

**Still to do:**

1. **Test with a real screen reader** (NVDA on Windows, VoiceOver on an iPhone).

## Usability test (planned)

**Not done yet: there are no results so far.** We plan a test with 5 people from our interviews. Each person does 5 tasks on their own phone or laptop and thinks aloud, while one of us watches and does not help.

1. "You want to open a café at Leopoldstraße 50. How good is the area for it?"
   Done when the person names the score and can say what it is compared with.
2. "What speaks for this address, and what against it?"
   Done when the person names one reason for each.
3. "You could also rent at Herzogstraße 61 or Siegfriedstraße 11. Which of the three areas is best for your café?"
   Done when the person uses Compare and gives an answer that fits the result.
4. "You own an empty store at Leopoldstraße 50 that used to be a café. Which types of business are most likely to open there?"
   Done when the person uses Match, sets the previous use and names one of the top 3.
5. "Save the result for your café as a PDF, to show it to your bank."
   Done when the person opens the report and reaches the print dialog.

For each task we note: done alone, done with problems or not done, the time, and where the person got stuck. Afterwards everyone fills in the **System Usability Scale** (SUS): 10 statements, rated from 1 to 5, which give a score from 0 to 100. The average across many products is about 68. With 5 people the test finds the biggest problems, but the SUS score is only a rough indication.

The app also has an online questionnaire, the page [Rate Lagecheck](https://getlagecheck.duckdns.org/rate) in English and German, with three short tasks, the same 10 statements and four open questions. Its SUS score is reported separately, because nobody watches these people.

**All results, updated with every answer: [usability results](usability/README.md).**
