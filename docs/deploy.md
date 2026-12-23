# Deployment

## The three environments

| | Where | How to start | URL | Who uses it |
|---|---|---|---|---|
| **dev** | each laptop | `docker compose up --build` | http://localhost:5173 | whoever is writing code |
| **stage** | a GitHub Codespace on any branch | see below | the link of port 5173 in the Codespace | whoever checks a pull request before merging |
| **live** | AWS Lightsail | runs all the time | https://getlagecheck.duckdns.org | everyone |

**Start a stage:** on GitHub, open the pull request (or switch to its branch), then **Code > Codespaces > Create codespace**. It builds and starts the app by itself (`.devcontainer/devcontainer.json`). The first start takes several minutes. Then open port 5173, "Lagecheck app", in the **Ports** tab.

- The link is private: only the person who started the Codespace can open it. To show it to the team, right-click the port in the **Ports** tab and set its visibility to public.
- After new commits, run `git pull && docker compose up -d --build` in the Codespace terminal.
- Delete the Codespace after the merge. It uses the free monthly Codespaces hours of the person who started it.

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

- **Caddy** runs directly on the server, not in Docker. It gets and renews the HTTPS certificate by itself. Its config is `deploy/Caddyfile`.
- **frontend** and **backend** only listen on 127.0.0.1, and **db** only inside Docker. From the internet, the app can only be reached through Caddy.

## The server

- AWS Lightsail in Frankfurt (eu-central-1), Ubuntu 24.04, 2 GB RAM, 2 vCPU, 60 GB disk, plus 2 GB swap
- A static IP. The free DuckDNS name `getlagecheck.duckdns.org` points to it.
- Firewall: only ports 22 (SSH), 80 and 443 are open
- 12 USD a month, paid from the AWS Free Tier credit

## First setup

Before you start, in the Lightsail console: attach a static IP and open ports 22, 80 and 443. On duckdns.org: point the name to the static IP. Then connect with SSH as `ubuntu` and run these steps on the server.

1. Install the programs, and allow `ubuntu` to use Docker:

       sudo apt update
       sudo apt install -y docker.io docker-compose-v2 git caddy
       sudo usermod -aG docker ubuntu

   Log out and in again, so the last line takes effect.

2. Add 2 GB swap, as a reserve when the app is built:

       sudo fallocate -l 2G /swapfile
       sudo chmod 600 /swapfile
       sudo mkswap /swapfile
       sudo swapon /swapfile
       echo '/swapfile none swap sw 0 0' | sudo tee -a /etc/fstab

3. Create a key that can only read this repository:

       ssh-keygen -t ed25519 -f ~/.ssh/github_deploy -N ""
       cat ~/.ssh/github_deploy.pub

   Add the printed line on GitHub under **Settings > Deploy keys > Add deploy key**. Leave "Allow write access" off. Then tell SSH to use this key for GitHub:

       cat >> ~/.ssh/config <<'EOF'
       Host github.com
           IdentityFile ~/.ssh/github_deploy
           IdentitiesOnly yes
       EOF
       chmod 600 ~/.ssh/config

4. Clone the repository:

       git clone git@github.com:azizi23507/lagecheck.git ~/lagecheck
       cd ~/lagecheck

5. Create `.env` with a random database password. Do this before the first start: the database keeps the password it was created with.

       cp .env.example .env
       sed -i "s/^POSTGRES_PASSWORD=.*/POSTGRES_PASSWORD=$(openssl rand -hex 16)/" .env
       chmod 600 .env

6. Build and start the app:

       docker compose up -d --build

7. Put Caddy in front:

       sudo cp deploy/Caddyfile /etc/caddy/Caddyfile
       sudo systemctl reload caddy

8. Run the checks below, then open https://getlagecheck.duckdns.org.

## Update after a merge

    cd ~/lagecheck && git pull && docker compose up -d --build

If `deploy/Caddyfile` changed, repeat step 7 too.

## Rollback

Find the last version that worked, check it out and start it again:

    cd ~/lagecheck
    git log --first-parent --oneline -5
    git checkout <commit>
    docker compose up -d --build

`git pull` does not work in this state. Once `main` is fixed, go back to it:

    git checkout main && git pull && docker compose up -d --build

## Checks

    docker compose ps                        # all three services are "Up", db is "healthy"
    curl 127.0.0.1:5173/api/health           # {"status":"ok","db":"ok"}
    free -h                                  # memory and swap

If something is wrong, look at the logs: `docker compose logs --tail 100` for the app, `sudo journalctl -u caddy -n 50` for Caddy and the certificate.

If `db` is `"off"`, the app still works, but found addresses are forgotten on a restart. A common cause is a `POSTGRES_PASSWORD` that was changed after the first start.

## CI

GitHub Actions (`.github/workflows/ci.yml`) runs three jobs on every push and pull request:

- `backend-tests`: the backend tests with pytest
- `frontend-build`: all texts exist in German and English, and the React app builds
- `docker-map-check`: starts the whole app with Docker Compose, checks that the database is connected and that the map draws in a real browser without errors

Only merge when all three pass. CI does not deploy anything.

## Secrets

These never go into git, and not into this file either:

- `.env` (the database password)
- the SSH keys: the Lightsail key and `~/.ssh/github_deploy`
- the DuckDNS token

## Data

The database only holds the geocoding cache, so losing it is harmless: addresses are looked up again. The map tables and the model are files in git. So there is nothing to back up on the server.

## Next step

Planned, not built yet: a GitHub Action that updates live automatically after each merge into `main`.
