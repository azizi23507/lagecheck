# Contributing

Thank you for helping with Lagecheck. By contributing you agree that your code is published under the [MIT License](LICENSE). Please also follow our [Code of Conduct](CODE_OF_CONDUCT.md).

## Run it

You need Docker.

    cp .env.example .env
    docker compose up --build

Then open http://localhost:5173. How to run the parts without Docker is in [README.md](README.md) and [frontend/README.md](frontend/README.md).

## Test it

Run both before every push:

    cd backend && pip install -r requirements.txt && pytest -q
    cd frontend && npm install && npm run build

If you changed texts in the app, also run `npm run check:strings`: every text needs a German and an English version.

## Workflow

- **Team:** push directly to `main`. Use a branch only when a change is big or risky, and merge it back when it works.
- **Everyone else:** fork the repository and open a pull request. For bigger changes, open an issue first.
- `main` always works. After a push, check that CI passes and fix it right away if it fails.
- Never commit `.env`, keys or large data files.

## Code style

- Plain, simple code. Comments in English.
- Keep the functions in `backend/app/scoring.py` pure and tested.
- If the API format changes, update `docs/api.md` and the mock files in `frontend/public/mock/` in the same change.
- New data source: add it with its licence to [DATA_LICENSE.md](DATA_LICENSE.md).

## Where the documentation is

- [README.md](README.md): overview and how to run it
- [CLAUDE.md](CLAUDE.md): project brief with the score, the model, the data and the code layout
- [docs/api.md](docs/api.md): the API between backend and frontend
- [docs/deploy.md](docs/deploy.md): environments, server and updates
- [data/README.md](data/README.md): where the data comes from and how to rebuild it
- [analysis/README.md](analysis/README.md): the tests behind the score and the model
