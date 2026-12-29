# Deployment

## Environments

| | Where | Start | URL | Used for |
|---|---|---|---|---|
| **dev** | each laptop | `docker compose up --build` | http://localhost:5173 | writing code |
| **stage** | a GitHub Codespace on any branch | starts by itself (`.devcontainer/`) | the forwarded port 5173 | trying a change before it goes live |
| **live** | AWS Lightsail | runs all the time | https://getlagecheck.duckdns.org | everyone |

## Architecture of live

```mermaid
flowchart TD
    B[Browser] -->|"HTTPS, ports 80 and 443"| C["Caddy<br/>certificate from Let's Encrypt"]
    subgraph S[Lightsail server]
        C -->|"127.0.0.1:5173"| F["frontend: nginx<br/>serves the React app"]
        subgraph D[Docker Compose]
            F -->|"/api/"| A["backend: FastAPI"]
            A --> P[("db: PostGIS<br/>geocoding cache,<br/>waiting answers")]
        end
    end
```

- Caddy runs directly on the server and renews the HTTPS certificate by itself. Its config is `deploy/Caddyfile`.
- frontend and backend only listen on 127.0.0.1, and db only inside Docker. The app can only be reached through Caddy.
- The database holds the geocoding cache, and answers from "Rate Lagecheck" only until GitHub has taken them, so there is nothing to back up. Without it the app still works, and `/api/health` shows `"db": "off"`.

## The server

- AWS Lightsail in Frankfurt (eu-central-1): Ubuntu 24.04, 2 GB RAM, 2 vCPU, 60 GB disk. 12 USD a month, paid from the AWS Free Tier credit.
- A static IP with the free DuckDNS name `getlagecheck.duckdns.org`. Only ports 22, 80 and 443 are open.
- Docker with Compose, Git and Caddy from the Ubuntu packages
- 2 GB swap, as a reserve when the app is built
- After a reboot the app starts by itself: all three containers have `restart: unless-stopped` in `docker-compose.yml`, and Docker and Caddy start with the system (the default of the Ubuntu packages)
- A read-only GitHub deploy key, so the server can pull but not push
- A second SSH key in `~/.ssh/authorized_keys`, only for GitHub Actions. It is restricted: it can start `deploy/deploy.sh` and nothing else, with no shell and no port forwarding
- `.env` from `.env.example` with a random `POSTGRES_PASSWORD`, set before the first start, because the database keeps the password it was created with

## Update and rollback

- **Update:** automatic. After CI has passed on `main`, `.github/workflows/deploy.yml` starts `deploy/deploy.sh` on the server over SSH. The script pulls `main`, builds and starts the app, waits up to 120 seconds until `/api/health` reports the database as `ok`, and deletes old images. If CI fails, nothing is deployed. If the app is not healthy, the workflow fails and shows the backend's last log lines.
- **By hand:** `gh workflow run deploy.yml`, or as a fallback on the server: `cd ~/lagecheck && git pull && docker compose up -d --build`
- **Rollback:** `git revert <commit>` and push; this goes through CI and is deployed like any change. Faster, on the server: `git checkout <last working commit> && docker compose up -d --build`. Automatic deploys then fail on purpose until `git checkout main`, so they don't undo the rollback.

One deploy runs at a time. If `main` already has a newer commit when CI finishes, that deploy is skipped, because the server always takes the newest `main`: the newer commit is deployed after its own CI run.

## Usability answers

An answer from the page "Rate Lagecheck" goes: browser → `/api/rating` → database → GitHub workflow `.github/workflows/usability.yml` → [`docs/usability/`](usability/). The workflow adds a row to the Excel file with `analysis/usability_results.py`, writes the page next to it and commits both to `main`, about a minute after the answer. These commits start no CI and no deploy.

- The server needs `RATING_GITHUB_KEY` in its `.env`: a fine-grained GitHub token for this repository only, with the single permission "Actions: read and write". It can start workflows but not change files. Without it (dev, stage) answers stay in the database.
- If GitHub does not answer, the answer waits in the table `rating_waiting` and goes along with the next one, or with the next start of the backend.
- If the workflow itself fails, "Re-run jobs" on GitHub adds the same answers again; each answer is only added once.

## CI

GitHub Actions (`.github/workflows/ci.yml`) runs three jobs on every push and pull request. When they pass on `main`, the deploy starts.

- `backend-tests`: the backend tests with pytest
- `frontend-build`: all texts exist in German and English, and the React app builds
- `docker-map-check`: starts the whole app with Docker Compose, checks the database connection, saves a test answer of the rating page in it, and checks in a real browser that the map draws without errors

## Secrets

`.env`, the SSH keys and the DuckDNS token never go into git, and not into this file either.

`RATING_GITHUB_KEY` is only in the server's `.env`. When it expires, create a new token and change the line there, then `docker compose up -d`.

The deploy workflow uses four GitHub Actions secrets: `LIGHTSAIL_HOST`, `LIGHTSAIL_USER`, `LIGHTSAIL_SSH_KEY` (the private half of the restricted key, stored only there) and `LIGHTSAIL_KNOWN_HOSTS` (the server's host key, so the workflow only connects to the right server). To replace the key, make a new pair, update the secret and exchange the line in `authorized_keys`.
