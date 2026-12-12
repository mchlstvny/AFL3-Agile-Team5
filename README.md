# CEdX prototype (AFL3 Team 5)

A small, standalone prototype of the UC Student Portal (CEdX) for trying out Favorites.

**Target users:** Students using the UC Student Portal (CEdX).

**Implementation scope:** A two-sprint Favorites prototype focused on making frequently accessed pages easier to save, find, organize, and remove.

The broader Product Requirements Document (PRD) addresses navigation and service findability. The current implementation slice focuses only on six Favorites-related requirements.

This prototype uses **mock data only**: no real student accounts, no real CEdX data, and no integration with the real portal.

## Project documentation

- **Product Requirements Document:** [docs/PRD.md](docs/PRD.md)
- **Jira Project:** [AFL3 Project](https://mstevany.atlassian.net/jira/software/projects/AFL3/summary)
- **Jira Scrum Board:** [AFL3 Board](https://mstevany.atlassian.net/jira/software/projects/AFL3/boards/37)
- **Figma Design:** [CEdX Favorites Prototype](https://www.figma.com/design/YpTttxJeVgn59ZM4fODTLd/Team-5-Agile-Cedx)
- **GitHub Releases:** [Releases and Release Notes](https://github.com/mchlstvny/AFL3-Agile-Team5/releases)

Release notes will be available through GitHub Releases when a version is published.

## Two-sprint implementation scope

The Favorites implementation is divided into two sprints.

| Sprint | Focus | Jira Stories |
|---|---|---|
| **Sprint 1 — Favorites Foundation & Saving** | Add and display favorite pages | AFL3-8, AFL3-9, AFL3-10 |
| **Sprint 2 — Favorites Management & UX** | Suggest, remove, and reorder favorite pages | AFL3-16, AFL3-21, AFL3-22 |

Other requirements documented in the PRD remain outside this two-sprint implementation slice.

## Implemented features

This version has:

- **Login**: a Go backend with one demo account.
- **AFL3-8, Favorite button on every page**: a star in the header band of every service page.
  It saves the page to My Favorites, shows a toast (View / Undo), and keeps the saved state after a reload.
- **AFL3-9, Add pages without opening them**: a star on every page row of the Main Menu (☰).
  It appears on hover or keyboard focus, saves or removes the page without leaving the menu,
  and stays filled while the page is saved. The page's own star shows the same state.
- **AFL3-10, Favorites at the top of the Main Menu**: a My Favorites card above the Main Menu's groups
  with the first three favorites, in Favorite Menu order. A newly saved page shows up straight away while
  fewer than three are saved; with more, "See all N favorites" opens the Favorite Menu.
  With nothing saved, the card says how to add a page.
- **AFL3-22, Reorder favorites**: in the Favorite Menu (★), drag a row to a new place, or use the
  handle at its left (click it, or Tab to it and press Enter) for Move up / Move down / Move to top /
  Move to bottom. The moved row is highlighted, a toast offers Undo, and the order is saved per student,
  so it stays after a reload and the My Favorites card in the Main Menu follows it.
- **AFL3-16, Suggest adding a page**: every time a page that isn't in My Favorites opens, the star in
  its header band spins twice and a few amber specks fall off the bottom of the screen. Nothing is saved
  until the student clicks the star. With reduced motion turned on, a still amber ring and dot show
  around the star for 2 seconds instead.
- **AFL3-21, Remove pages without opening them**: in the Main Menu (☰), a saved page's row always shows
  a filled star. Selecting it (click, or Tab to it and press Enter or Space) removes the page without
  opening it: it leaves the My Favorites card and the Favorite Menu (★) straight away, and that page's own
  star shows it as not saved. The star in a page's header band removes it too, with Undo in the toast.
  When nothing is left, the Favorite Menu and the My Favorites card each say how to add a page.

## Run it

You need Go 1.27.5 (as specified in `backend/go.mod`). Node.js 22+ is needed to run the frontend tests.

From the repository root:

```sh
cd backend
go run .
```

Open <http://localhost:8080>.

The first run creates `backend/cedx.db` (SQLite, ignored by Git) with the demo user.

**Demo account:** username `bima01`. Obtain the demo password from the project team. Do not commit passwords or credentials to this repository.

The database stores a bcrypt hash rather than the plaintext password.

Settings (environment variables):

| Variable | Default | Meaning |
|---|---|---|
| `ADDR` | `127.0.0.1:8080` | Address to listen on |
| `DB_PATH` | `cedx.db` | SQLite database file |
| `STATIC_DIR` | `../frontend/public` | Folder with the frontend files |
| `COOKIE_SECURE` | `auto` | `true`, `false` or `auto` (Secure cookie when the request came over HTTPS) |

## Test

Run these commands from the repository root:

**Backend formatting, vetting, and tests:**

```sh
(cd backend && gofmt -l . && go vet ./... && go test ./...)
```

The `gofmt -l .` command should produce no file names when formatting is correct.

**Frontend dependency installation and tests:**

```sh
(cd frontend && npm ci && npm test)
```

GitHub Actions CI runs automated quality checks on pull requests, including:

- Go formatting, vetting, tests, and `govulncheck`.
- Frontend tests and applicable dependency checks.
- Repository hygiene and secret scanning.
- Pull Request title validation for Jira issue keys.

The CI workflow is defined in `.github/workflows/ci.yml`.

## How it fits together

One Go server serves both the JSON API and the static frontend, from the same origin.

| Path | What it is |
|---|---|
| `backend/main.go` | Settings, startup, graceful shutdown |
| `backend/db` | SQLite store with one table: `users(username, password_hash)` |
| `backend/auth` | Login, sessions, failed-login limits |
| `backend/server` | Routes, security headers, static files, login-only pages |
| `frontend/public` | HTML, CSS and plain JS modules (no build step) |
| `frontend/test` | Tests with `node:test` and jsdom |
| `docs/PRD.md` | Product requirements, priorities, scope, and Jira traceability |
| `.github/workflows/ci.yml` | GitHub Actions CI configuration |

### API endpoints

| Request | Response |
|---|---|
| `POST /api/login` with `{"username": "...", "password": "..."}` | `200 {"username"}` and a session cookie; `401` wrong username or password; `429` too many attempts |
| `POST /api/logout` | `204`, session ended |
| `GET /api/me` | `200 {"username"}`, or `401` when not signed in |
| `GET /health` | `ok` |

Favorites are kept in the browser (`localStorage`, one list per user). The backend only handles login.

New users start with the three favorites from the Figma design.

## Security notes

- **SQL injection:** only parameterized queries; usernames must match `^[A-Za-z0-9._-]{3,32}$`; `STRICT` table.
- **XSS:** the frontend never uses `innerHTML` (text is set with `textContent`). A strict Content-Security-Policy
  with Trusted Types blocks inline scripts and HTML injection sinks. The API only returns JSON.
- **Passwords:** bcrypt (cost 12). An unknown user and a wrong password get the same answer and similar timing.
- **Brute force:** after 5 failed attempts for a username, or 20 from one IP, within 15 minutes, login answers `429`.
- **Sessions:** random token in an `HttpOnly`, `SameSite=Strict` cookie; ends after 8 hours or on logout.
- **CSRF:** cross-origin requests are rejected, and `POST` bodies must be JSON.
- **Pages:** every page except the login page needs a session. Only files in `frontend/public` are served.

## Risks and limitations

- **Mock data only:** the prototype does not connect to real CEdX services or student accounts.
- **Browser-based Favorites:** Favorites are stored in `localStorage`, not in the backend database. They are not synchronized across browsers or devices.
- **In-memory sessions:** sessions and login attempt limits are reset when the server restarts, signing everyone out.
- **Deployment limitations:** the prototype is intended for local testing and evaluation, not public production deployment.
- **HTTPS requirement:** run the application behind HTTPS and set `COOKIE_SECURE=true` if it is ever deployed online.
- **Limited feature scope:** improvements to search, User Guides, AI assistant behavior, and other broader PRD requirements are not implemented in this Favorites slice.