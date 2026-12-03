# Tazko

A self-hosted board app where teams track work as cards on boards, for several companies on one server.

## Overview

Tazko helps a team plan and follow its work. Work is written on cards, cards sit in lists, lists make up a board, and boards are grouped in projects.

One server can host several companies. Each company's data lives in its own SQLite file, so companies never share tables.

People sign in with Google, and only by invite. Permissions are checked on the server for every request:

- **Company:** owner or member.
- **Project:** owner, member or observer. An observer can read but not change anything.
- **Board:** a board can be restricted to chosen people.

## Features

Working now:

- **Sign-in and companies:** Google sign-in by invite (invites last 14 days); company owners and members; a company switcher; a super admin console at `/admin` to create, suspend and delete companies and to manage people.
- **Projects:** each person sees only their own projects; project invites; project settings; restricted boards that unlisted members cannot see.
- **Boards, lists and cards:** create, rename, archive with Undo, and restore; star and close boards; drag and drop cards and lists.
- **The card dialog:**
  - Title, done, and a rich-text description, which the server cleans before storing.
  - Due date, cover colour, labels and people.
  - Checklists with their progress, and comments.
  - The card's tile on the board shows these as well.

Planned ([docs/milestones/](docs/milestones/)):

- **M2:** archived items, activity log, search and filters, card, list and board menus, personal settings, zen mode.
- **M3:** live updates and attachments.
- **M4:** table, calendar and dashboard views, and templates.
- **M5:** richer cards.
- **M6:** public API, webhooks and email.

The screens follow the prototype in [design/tazko-prototype.html](design/tazko-prototype.html), in light and dark. [CHANGELOG.md](CHANGELOG.md) lists every change.

## Tech Stack

| Technology                               | Purpose                                                                                                                |
| ---------------------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| Python 3.12+, FastAPI, uvicorn           | Backend JSON and WebSocket API                                                                                         |
| Pydantic, pydantic-settings              | Request and response schemas, settings from `TAZKO_*` variables                                                        |
| SQLite (standard-library `sqlite3`)      | Storage: `control.db` for people and companies, plus one `tazko.db` per company. Migrations run when a file is opened. |
| PyJWT, nh3                               | Google ID token checks; cleaning description HTML                                                                      |
| uv                                       | Python packages and virtual environment                                                                                |
| React 19, TypeScript, Vite, React Router | Web app                                                                                                                |
| Tailwind CSS 4                           | Styling, from the design tokens in `design/tokens.css`                                                                 |
| pytest, ruff, mypy                       | Backend tests, lint and strict type checks                                                                             |
| vitest, Testing Library, ESLint          | Frontend tests and lint                                                                                                |
| Playwright                               | End-to-end tests across the web app and the API                                                                        |
| Cloudflare Tunnel, Cloudflare Pages      | Production: the API behind a tunnel, the web app as a static site ([deploy/README.md](deploy/README.md))               |

## Project Structure

```text
tazko/
├── backend/                 # the API (Python package "tazko")
│   ├── src/tazko/
│   │   ├── core/            # settings, errors, cookies, dependencies
│   │   ├── db/              # databases, migrations runner, events, backups
│   │   ├── migrations/      # control/ and tenant/ SQL files
│   │   ├── modules/         # one folder per feature: router, schemas, service, repository
│   │   ├── main.py          # app factory
│   │   └── cli.py           # the `tazko` command
│   ├── tests/               # unit/ and integration/ (pytest)
│   └── pyproject.toml
├── frontend/                # the web app
│   └── src/
│       ├── app/             # shell, router, providers, styles
│       ├── pages/           # one folder per screen
│       ├── features/        # one folder per feature: components, api.ts, hooks
│       └── shared/          # API client, i18n strings, UI pieces
├── tests/e2e/               # Playwright tests and the stand-in Google
├── design/                  # UI prototype and design tokens (read-only)
├── docs/                    # build plan, decisions, milestones, status
├── deploy/                  # release scripts for the server and for Pages
├── scripts/ci.sh            # every check CI runs
├── .env.example             # every backend setting
└── README.md
```

## Prerequisites

- Git
- Python 3.12 or newer
- [uv](https://docs.astral.sh/uv/getting-started/installation/)
- Node.js 22 or newer, with npm
- On Windows: Git Bash, to run `scripts/ci.sh`
- For sign-in, either nothing (the stand-in Google that ships in the repo) or an OAuth web client from Google Cloud

## Installation

1. Clone the repository.

   ```bash
   git clone https://github.com/trungtranngoc-agilityio/tazko.git
   cd tazko
   ```

2. Install the backend packages. uv makes the virtual environment in `backend/.venv` by itself.

   ```bash
   uv sync --project backend
   ```

3. Install the web app packages.

   ```bash
   npm --prefix frontend install
   ```

4. Install the repo-level tools: Playwright and the stand-in Google.

   ```bash
   npm install
   ```

## Configuration

The backend reads `TAZKO_*` environment variables, or a `.env` file in the folder you start it from. Create `.env` in the repository root. `.env.example` lists every setting. `.env` is in `.gitignore`: never commit it.

For your machine, with the stand-in Google, use the values below. They are test values the stand-in accepts, not secrets.

```bash
TAZKO_ENV=development
TAZKO_DATA_DIR=./data
TAZKO_PUBLIC_URL=http://localhost:5173
TAZKO_WEB_ORIGIN=http://localhost:5173
TAZKO_GOOGLE_URL=http://127.0.0.1:8792
TAZKO_GOOGLE_CLIENT_ID=e2e-client
TAZKO_GOOGLE_CLIENT_SECRET=e2e-secret
```

To sign in with a real Google client instead:

1. Add `http://localhost:5173/auth/google/callback` as an authorized redirect URI of your OAuth web client.
2. Remove the `TAZKO_GOOGLE_URL` line.
3. Put in your own client id and secret.

| Variable                                                                                          | Required      | What it is                                                                                                                   |
| ------------------------------------------------------------------------------------------------- | ------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| `TAZKO_ENV`                                                                                       | yes           | `development` on your machine. The default, `production`, refuses to start without https addresses and a real Google client. |
| `TAZKO_DATA_DIR`                                                                                  | yes           | Folder for the databases, company files and signing secret                                                                   |
| `TAZKO_PUBLIC_URL`                                                                                | yes           | Address the sign-in returns to. Set it to the web app's address, so the cookie lands where the app runs.                     |
| `TAZKO_WEB_ORIGIN`                                                                                | yes           | The only origin the API accepts calls and writes from                                                                        |
| `TAZKO_GOOGLE_CLIENT_ID`, `TAZKO_GOOGLE_CLIENT_SECRET`                                            | yes           | The Google sign-in client                                                                                                    |
| `TAZKO_GOOGLE_URL`                                                                                | stand-in only | Address of the stand-in Google. Refused in production.                                                                       |
| `TAZKO_HOST`, `TAZKO_PORT`                                                                        | no            | API address. The defaults, `127.0.0.1` and `8791`, are what the web app expects.                                             |
| `TAZKO_LOG`                                                                                       | no            | `DEBUG`, `INFO` (the default), `WARNING` or `ERROR`                                                                          |
| `TAZKO_SECRET`                                                                                    | no            | Signs cookies. When empty, a random `secret` file is made in the data folder.                                                |
| `TAZKO_SMTP_HOST`, `TAZKO_SMTP_PORT`, `TAZKO_SMTP_USER`, `TAZKO_SMTP_PASSWORD`, `TAZKO_MAIL_FROM` | no            | Email. It stays off unless `TAZKO_SMTP_HOST` is set.                                                                         |

The web app needs no variables in development. `VITE_API_URL` is set only when building it for production.

## Usage

### First run

1. **Create the data folder and your super admin account.** Sign-in accepts only people who already exist, so create the first one yourself, with the email you will sign in with.

   ```bash
   mkdir data
   uv run --project backend tazko admin --email you@example.com
   ```

2. **Start three processes, each in its own terminal at the repository root.**

   ```bash
   node tests/e2e/fake-google.mjs              # stand-in Google on http://127.0.0.1:8792 (skip it with a real Google client)
   ```

   ```bash
   uv run --project backend tazko serve        # API on http://127.0.0.1:8791
   ```

   ```bash
   npm --prefix frontend run dev               # web app on http://localhost:5173
   ```

3. **Sign in and add data.** There is no demo data to import, so a new data folder starts empty.
   1. Open http://localhost:5173 and sign in with the email from step 1. With the stand-in Google, type that email on its page.
   2. Open `/admin` and create a company, with your own email as its first owner. That sends you an invite, so sign out and sign in again to join.
   3. In the company, open Manage projects. Create a project and a board, then add lists and cards.
   4. To see other roles, invite more emails. With the stand-in Google you can sign in as any of them.

Do not copy production data to your machine. It holds real people's work, and its `secret` file signs real sessions.

### Addresses

| Address                      | What                                                   |
| ---------------------------- | ------------------------------------------------------ |
| http://localhost:5173        | The web app. Use this one in the browser.              |
| http://localhost:5173/admin  | Super admin console                                    |
| http://127.0.0.1:8791/health | API health check                                       |
| http://127.0.0.1:8792        | The stand-in Google's sign-in page, when it is running |

In development, the web server forwards `/api`, `/auth`, `/admin/api`, `/ws`, `/health` and `/cli` to the API, so the browser sees one origin.

### Use another port

The web app listens on 5173 by default. To use another port, for example 3000:

1. Start the web app on that port. `--strictPort` stops it with an error if the port is taken, instead of moving to the next free one:

   ```bash
   npm --prefix frontend run dev -- --port 3000 --strictPort
   ```

2. Point the API at the new address in `.env`, then restart `tazko serve`:

   ```bash
   TAZKO_PUBLIC_URL=http://localhost:3000
   TAZKO_WEB_ORIGIN=http://localhost:3000
   ```

   Without this, sign-in sends you back to 5173 and the API refuses every change, because it accepts changes only from `TAZKO_WEB_ORIGIN`.

3. With a real Google client, add `http://localhost:3000/auth/google/callback` to its authorized redirect URIs. The stand-in Google needs nothing.

The API stays on 8791. The e2e tests always use 5173 and set their own addresses, so stop your web app before `npx playwright test`.

### Local data: export, import, reset

All local data is in `./data`:

- `control.db`
- `orgs/<slug>/`, one folder per company
- `trash/`, which holds deleted companies
- `secret`

**Export.** This works while the API is running. It writes a dated snapshot, and `check` then verifies the newest one.

```bash
uv run --project backend tazko backup --to ./backups
uv run --project backend tazko check --data ./backups
```

The snapshot is written to `./backups/<time>/`. Snapshots older than 30 days are removed; change that with `--keep-days`. To take your data to another machine, copy that folder. It contains the `secret` file, so keep it private.

**Import.**

1. Stop the API.
2. Run `uv run --project backend tazko check --data ./backups/<time>`.
3. Rename `data` to `data.old`.
4. Copy `./backups/<time>` to `./data`.
5. Start the API.

An older version of the code cannot open a snapshot made by a newer one, so pull the latest code first.

**Reset.** Stop the API, delete `./data`, and start again from "First run".

### Other commands

| Command                       | What it does                                                   |
| ----------------------------- | -------------------------------------------------------------- |
| `tazko admin --email <email>` | Creates a super admin, or gives the flag to an existing person |
| `tazko backup --to <folder>`  | Writes a snapshot of every database and file folder            |
| `tazko check --data <folder>` | Checks a data folder, a snapshot or a backup folder            |
| `tazko purge-trash`           | Removes deleted companies older than 30 days from `trash/`     |

Run them as `uv run --project backend tazko <command>`. `uv run --project backend tazko --help` lists every option.

## API Documentation

The API serves only the web app for now; the public API is planned for M6. The interactive API docs pages are turned off on purpose, so they do not show on the public server. The contract is described here and in [.claude/rules/api-design.md](.claude/rules/api-design.md).

- Every route is under `/api/orgs/{slug}/...`, where `{slug}` names the company. The console is under `/admin/api`, sign-in under `/auth`.
- A session cookie signs the browser in. Writes must come from `TAZKO_WEB_ORIGIN`.
- Errors look like `{"error": {"code": "CARD_ARCHIVED", "message": "...", "details": []}}`.
- A restricted board, or another company's data, answers 404, never 403.

| Method                        | Endpoint                                                     | What it does                                                 |
| ----------------------------- | ------------------------------------------------------------ | ------------------------------------------------------------ |
| GET                           | `/health`                                                    | Health check                                                 |
| GET                           | `/auth/google/start`                                         | Start Google sign-in                                         |
| POST                          | `/auth/signout`                                              | Sign out                                                     |
| GET                           | `/api/me`                                                    | The signed-in person                                         |
| GET                           | `/api/orgs`                                                  | The companies the person belongs to                          |
| GET, POST, DELETE             | `/api/orgs/{slug}/invites`                                   | Company invites (owners)                                     |
| GET, PATCH, DELETE            | `/api/orgs/{slug}/members`                                   | Company members (owners)                                     |
| GET, POST, PATCH, DELETE      | `/api/orgs/{slug}/projects`                                  | Projects, their settings and their members (`/{id}/members`) |
| GET, POST, PATCH              | `/api/orgs/{slug}/projects/{id}/boards`                      | Boards; also `/access` (restrict) and `/star`                |
| GET, POST, PATCH, PUT         | `.../boards/{id}/lists`                                      | Lists with their cards, and moving a list (`/position`)      |
| GET, POST, PATCH, PUT         | `.../boards/{id}/cards/{card_id}`                            | A card's details, changes and moves; its labels and people   |
| GET, POST, PATCH, DELETE      | `.../boards/{id}/labels`                                     | Board labels                                                 |
| GET, POST, PATCH, PUT, DELETE | `.../cards/{card_id}/checklists`, `.../checklist-items/{id}` | Checklists and their items                                   |
| GET, POST, PATCH, DELETE      | `.../cards/{card_id}/comments`, `.../comments/{id}`          | Comments, newest first a page at a time                      |
| GET, POST, PATCH, DELETE      | `/admin/api/...`                                             | Super admin console: companies, people, invites, audit log   |

## Testing

| Command                       | Runs                                                                                                                                                      |
| ----------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `bash scripts/ci.sh`          | Every check CI runs except e2e: lint, types, backend and frontend tests, the backend coverage floor (92%), the web app size budget and the license checks |
| `cd backend && uv run pytest` | Backend tests                                                                                                                                             |
| `npm --prefix frontend test`  | Frontend tests                                                                                                                                            |
| `npx playwright test`         | End-to-end tests, in light and dark. The first time, run `npx playwright install chromium` first.                                                         |

Playwright starts its own stand-in Google, API (with data in `.e2e-data/`) and web server. Stop yours first, because they use the same ports.

## Contributing

1. Read [docs/status.md](docs/status.md) to see where the work stands, then pick a task from [docs/milestones/](docs/milestones/).
2. Cut a branch from `dev` named for its kind and purpose, for example `feature/card-comments` or `fix/session-expiry` (see [.claude/rules/git-workflow.md](.claude/rules/git-workflow.md)).
3. Write the test first and watch it fail, then write the code.
4. Run `bash scripts/ci.sh`; it must be green.
5. Commit with one Conventional Commit line, for example `feat(cards): delete an archived card`.
6. Open a pull request into `dev`, filling in [.github/pull_request_template.md](.github/pull_request_template.md). The owner reviews and merges it.

Write every judgment call down in [docs/decisions.md](docs/decisions.md). Every UI string goes in `frontend/src/shared/i18n`.

## Deployment

The API and the web app are released separately, and either can be rolled back alone. See [deploy/README.md](deploy/README.md).

## License

No license has been chosen yet, and the repository has no `LICENSE` file. Until the owner adds one, the code is not licensed for use outside this project. Dependencies must use a permissive license (MIT, Apache-2.0, BSD or ISC, with a few listed exceptions); `scripts/ci.sh` checks this.

## Contact

Open an issue in [the GitHub repository](https://github.com/trungtranngoc-agilityio/tazko/issues).
