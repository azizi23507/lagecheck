# Metrics: performance, accessibility and usability

Measured on Dec 24, 2026 on the [live app](https://getlagecheck.duckdns.org) with Munich and Berlin. Raw numbers: [docs/metrics/](metrics/), written by `npm run metrics` in `frontend/`.

**In short:** the API answers fast, the page does not jump while loading, and axe finds no accessibility problems. The weak point is a slow phone: the first content takes 3 to 4 seconds.

## Performance

Lighthouse, median of 3 runs. "Result" is the score page for a café at Leopoldstraße 50.

| Score (0 to 100) | Performance | Accessibility | Best practices | SEO |
|---|---|---|---|---|
| Home, phone | 93 | 100 | 100 | 100 |
| Home, desktop | 81 | 100 | 100 | 100 |
| Result, phone | 96 | 100 | 100 | 100 |
| Result, desktop | 67 | 100 | 100 | 100 |

These phone scores are estimates by Lighthouse and look better than reality. So we also slowed the network and the processor down for real:

| Slow phone (slow 4G, processor 4 times slower) | Good is | Home | Result |
|---|---|---|---|
| Performance score | 90 or more | 81 | 62 |
| First content visible (FCP) | up to 1.8 s | 3.5 s | 3.2 s |
| Largest content visible (LCP) | up to 2.5 s | 3.5 s | 5.7 s |
| Page blocked by scripts (TBT) | up to 200 ms | 100 ms | 367 ms |
| Page jumps (CLS) | up to 0.1 | 0 | 0 |

- The 5.7 s include 1.3 s in which the score number counts up. The reasons below it do not wait for that.
- The 3D map is the heaviest part. On a desktop it blocks the result page for about a second. On a phone it only starts when someone scrolls to it.

## API and server

| Endpoint (live, 20 requests, one at a time) | Median | p95 |
|---|---|---|
| `/score` | 41 ms | 49 ms |
| `/compare`, 3 addresses | 55 ms | 69 ms |
| `/match` | 193 ms | 210 ms |
| `/heatmap` | 44 ms | 48 ms |

- **Sent to the browser** (gzip): main script 111 kB, CSS 20 kB, map 446 kB, loaded after the page.
- **Memory:** about 815 MB for all containers with both cities, measured in local Docker. The live server has 1.86 GB.
- This was not a load test, so it says nothing about many users at the same time.

## Accessibility

- **axe:** no problems on 12 pages, each in English and German, on desktop and phone.
- **Keyboard:** the whole way from the home page to the result works without a mouse, and the focus is always visible.
- **Contrast:** at least 4.5:1 for all text we checked.
- **Not tested yet:** a real screen reader. Automatic tests find only part of all problems.

## Usability

We test in two ways. Both end with the System Usability Scale (SUS), a score from 0 to 100; the average across many products is about 68. **Current results and how the score is calculated: [usability results](usability/README.md).**

- **Online:** a questionnaire in English and German with three short tasks, linked in the app as "Rate Lagecheck".
- **Face to face (planned with 5 people):** one of us watches, does not help, and notes whether each task was done alone, with problems or not at all:
  1. How good is the area around Leopoldstraße 50 for a café?
  2. What speaks for this address, and what against it?
  3. Which of three addresses is best for the café?
  4. Which types of business are most likely to open in an empty store there?
  5. Save the result as a PDF.
