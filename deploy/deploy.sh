#!/usr/bin/env bash
# Updates the live app on the server to the newest main.
# GitHub Actions starts it over SSH after CI has passed (.github/workflows/deploy.yml);
# the SSH key of GitHub Actions can run only this script.
set -euo pipefail

# Everything is in a function, so bash has read the whole file before git pull may replace it.
main() {
  cd /home/ubuntu/lagecheck

  git pull --ff-only
  echo "deploying $(git log -1 --format='%h %s')"
  docker compose up -d --build

  # Wait up to 120 seconds until the app answers and is connected to the database.
  local health="" end=$((SECONDS + 120))
  until [[ "$health" == *'"db":"ok"'* ]]; do
    if ((SECONDS >= end)); then
      echo "ERROR: the app is not healthy after 120 seconds. Last answer: ${health:-none}"
      docker compose ps
      # Without the request lines: they contain the addresses people looked up, and this log is public.
      docker compose logs --tail 200 backend | grep -v ' HTTP/1' | tail -50 || true
      exit 1
    fi
    sleep 2
    health=$(curl -fs --max-time 5 127.0.0.1:5173/api/health || true)
  done
  echo "the app is healthy: $health"

  # Delete the old images that the new build replaced.
  docker image prune -f
}

main
exit
