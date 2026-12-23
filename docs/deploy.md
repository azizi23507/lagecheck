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
            A --> P[("db: PostGIS<br/>geocoding cache")]
        end
    end
```

- Caddy runs directly on the server and renews the HTTPS certificate by itself. Its config is `deploy/Caddyfile`.
- frontend and backend only listen on 127.0.0.1, and db only inside Docker. The app can only be reached through Caddy.
- The database only holds the geocoding cache, so there is nothing to back up. Without it the app still works, and `/api/health` shows `"db": "off"`.

## The server

- AWS Lightsail in Frankfurt (eu-central-1): Ubuntu 24.04, 2 GB RAM, 2 vCPU, 60 GB disk. 12 USD a month, paid from the AWS Free Tier credit.
- A static IP with the free DuckDNS name `getlagecheck.duckdns.org`. Only ports 22, 80 and 443 are open.
- Docker with Compose, Git and Caddy from the Ubuntu packages
- 2 GB swap, as a reserve when the app is built
- A read-only GitHub deploy key, so the server can pull but not push
- `.env` from `.env.example` with a random `POSTGRES_PASSWORD`, set before the first start, because the database keeps the password it was created with

## Update and rollback

- **Update:** `cd ~/lagecheck && git pull && docker compose up -d --build`
- **Rollback:** `git checkout <last working commit> && docker compose up -d --build`; later back with `git checkout main` and a normal update

## CI

GitHub Actions (`.github/workflows/ci.yml`) runs three jobs on every push and pull request. It does not deploy.

- `backend-tests`: the backend tests with pytest
- `frontend-build`: all texts exist in German and English, and the React app builds
- `docker-map-check`: starts the whole app with Docker Compose, checks the database connection, and checks in a real browser that the map draws without errors

## Secrets

`.env`, the SSH keys and the DuckDNS token never go into git, and not into this file either.
