# Contributing

Thank you for helping with Lagecheck. By contributing you agree that your code is published under the [MIT License](LICENSE). Please also follow our [Code of Conduct](CODE_OF_CONDUCT.md).

## Run and test

`docker compose up --build` starts the whole app. Before every push, run `pytest -q` in `backend/` and `npm run build` in `frontend/`.

A new text in the app needs a German and an English version; `npm run check:strings` checks that.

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

- [README.md](README.md): what Lagecheck is and how it is built
- [docs/api.md](docs/api.md): the API between backend and frontend
- [docs/deploy.md](docs/deploy.md): environments, server, updates and CI
- [data/README.md](data/README.md): what each data file is and where it comes from
- [analysis/README.md](analysis/README.md): the tests behind the score and the model
