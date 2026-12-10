# CEdX prototype (AFL3 Team 5)

A small, standalone prototype of the UC Student Portal (CEdX) for trying out Favorites.
It uses **mock data only**: no real student accounts, no real CEdX data, no link to the real portal.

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

You need Go (version in `backend/go.mod`). Node 22+ is only needed to run the frontend tests.

```sh
cd backend
go run .
```

Open <http://localhost:8080>. The first run creates `backend/cedx.db` (SQLite, ignored by git) with the demo user.

**Demo account:** username `bima01`. The password is shared with the team in the pull request / Jira, not in this repo:
the database only stores a bcrypt hash of it.

Settings (environment variables):

| Variable | Default | Meaning |
|---|---|---|
| `ADDR` | `127.0.0.1:8080` | Address to listen on |
| `DB_PATH` | `cedx.db` | SQLite database file |
| `STATIC_DIR` | `../frontend/public` | Folder with the frontend files |
| `COOKIE_SECURE` | `auto` | `true`, `false` or `auto` (Secure cookie when the request came over HTTPS) |

## Test

```sh
cd backend && gofmt -l . && go vet ./... && go test ./...
cd frontend && npm ci && npm test
```

CI runs these checks (plus `govulncheck`) on every pull request.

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

Limits of the prototype: sessions and login limits live in memory, so restarting the server signs everyone out.
Run it behind HTTPS (and set `COOKIE_SECURE=true`) if it is ever put online.
