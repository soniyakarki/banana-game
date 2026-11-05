# 🍌 Banana Count

A web game built on the **Banana API** (Marc Conrad's puzzle service). Each round shows a grid of equations in which a banana stands for one hidden digit (0-9). Work out the digit, press it, and beat the clock. Three wrong answers end the game and your score goes on the leaderboard.

**Stack:** PHP 8.1+ (no framework) · SQLite (PDO) · vanilla JavaScript (ES modules) · runs on Laravel Herd or PHP's built-in server.

---

## 1. Run it

> New to the project or on another machine? Follow **[SETUP.md](SETUP.md)**, the full install and run guide (PHP install, Herd, built-in server, first-run check, troubleshooting). The short version is below.

You need PHP 8.1+ with the `pdo_sqlite`, `openssl`, `json` and `session` extensions (Herd's PHP has them) and an internet connection (the puzzles come from the live Banana API).

### Option A: Laravel Herd (what this project was tested on)

The folder lives in `~/Herd/game`, so Herd already serves it:

```
http://game.test
```

Herd uses `public/` as the web root automatically. If the site doesn't open, run `herd link game` inside the project folder.

### Option B: PHP built-in server (works anywhere)

```bash
cd game
php -S localhost:8000 -t public
```

Then open <http://localhost:8000>.

### Reset everything

Delete `storage/game.sqlite`. It is recreated empty on the next request.

---

## 2. How to play

1. **Register** (username 3-20 letters/digits/underscore, password 6+ characters), or **log in**.
2. Pick a **difficulty** and press **Start game**.
3. Look at the puzzle. The banana is the same missing digit everywhere it appears. Solve the equations to find it.
   *Example: `7🍌7 − 215 = 572` → `7🍌7 = 787` → the banana is **8**.*
4. Click the digit button, or press **0-9** on your keyboard, before the timer bar runs out.
5. You have **3 lives** (🍌🍌🍌). A wrong answer or a timeout costs one. Your score is saved after every answer, so the leaderboard updates live. At zero lives the game ends.
6. Refreshing the page mid-game **resumes** your game and the running timer.

### Scoring

| Level  | Time per puzzle | Multiplier | Max per puzzle |
|--------|-----------------|------------|----------------|
| Easy   | 30 s            | ×1         | 40             |
| Medium | 20 s            | ×2         | 60             |
| Hard   | 10 s            | ×3         | 60             |

Points for a correct answer = `(10 + whole seconds left) × multiplier`. A timeout or wrong answer scores 0.

---

## 3. How it works

```
 Browser (public/)                         Server (PHP)                      External
┌──────────────────────┐   JSON / HTTP   ┌──────────────────────────┐      ┌──────────────┐
│ index.html           │  ───────────▶   │ public/api.php (router)  │      │  Banana API  │
│ assets/main.js  (UI) │                 │   ├─ src/Auth.php        │      │ marcconrad   │
│ assets/api.js (fetch)│  ◀───────────   │   ├─ src/Game.php  ──────┼─────▶│ .com/uob/    │
│ assets/timer.js      │                 │   ├─ src/Banana.php ─────┼─HTTPS▶│ banana/api   │
└──────────────────────┘                 │   └─ src/Db.php ──▶ SQLite│      └──────────────┘
                                         └──────────────────────────┘
```

**Key design decision: the server is the referee.** The browser never talks to the Banana API. `Banana.php` fetches the puzzle server-side and `Game.php` keeps the solution, lives, score and the question's start time in the PHP session. The browser only receives the image URL and the time remaining, so a player cannot read the answer from the network tab, edit their score, or stretch the timer.

### Request flow for one round

1. `game_start` → server fetches a puzzle from the Banana API, stores `{solution, started}` in the session, returns `{question (image URL), remaining, lives, score}`.
2. Player answers → `game_answer {guess}` → server checks the digit and the elapsed time, updates score/lives, returns `{correct, solution, points, score, lives, over}`.
3. If the game isn't over, the browser calls `game_state`, which fetches the next puzzle. The same call resumes a game after a refresh.
4. After every answer the running score is saved to the `scores` table (one row per game), so the leaderboard is live and a player who leaves mid-game still ranks. When lives hit 0 the session game is cleared.

---

## 4. Project structure

```
game/
├── public/                 ← web root (the only folder the browser can reach)
│   ├── index.html          single page: login, menu, play, game-over screens
│   ├── api.php             JSON endpoint: routing, validation, error → HTTP status
│   └── assets/
│       ├── main.js         screens, events (click, keydown, submit), game flow
│       ├── api.js          one fetch wrapper for every API call
│       ├── timer.js        countdown helper
│       └── style.css
├── src/                    ← server logic, not web-accessible
│   ├── Banana.php          Banana API client (timeout, response validation)
│   ├── Game.php            rules: lives, timer, scoring, leaderboard
│   ├── Auth.php            register / login (password hashing)
│   └── Db.php              SQLite connection + schema
├── storage/game.sqlite     ← created at runtime (users, scores)
└── tests/smoke.php         ← 14 checks, no framework, no network
```

---

## 5. API reference

All calls go to `api.php?action=<name>`. POST bodies must be JSON with `Content-Type: application/json`.

| Action        | Method | Login? | Body                      | Returns |
|---------------|--------|--------|---------------------------|---------|
| `register`    | POST   | no     | `{username, password}`    | `{user}` |
| `login`       | POST   | no     | `{username, password}`    | `{user}` |
| `logout`      | POST   | no     | `{}`                      | `{user: null}` |
| `me`          | GET    | no     | none | `{user}` or `{user: null}` |
| `leaderboard` | GET    | no     | none | top 10 `[{username, score, difficulty}]` |
| `game_start`  | POST   | yes    | `{difficulty}`            | current round (see below) |
| `game_state`  | GET    | yes    | none | `{active: false}` or current round |
| `game_answer` | POST   | yes    | `{guess}` (`null` = timeout) | `{correct, solution, points, score, lives, over}` |

Current round = `{active, question, time, remaining, lives, score}`.

**Status codes:** 401 not logged in · 405 wrong method · 415 not JSON · 422 validation error (message shown to player) · 502 Banana API unreachable · 500 unexpected error.

The upstream call is `GET https://marcconrad.com/uob/banana/api.php?out=json` → `{"question": "<image url>", "solution": <digit>}`.

---

## 6. Tests

```bash
php tests/smoke.php
```

Runs 14 checks against the real `Auth` and `Game` classes with a fake puzzle source and an in-memory database (no network, no files touched): login/registration rules, solution never leaks, scoring, double-answer blocked, late answers rejected, game-over, and the leaderboard updating mid-game.

---

## 7. Troubleshooting

| Problem | Fix |
|---------|-----|
| "Banana API is unavailable" | The puzzle service or your internet is down. The game retries 5 times; refresh later to resume the same game. |
| Blank/404 page on Herd | Run `herd link game` in the project folder, then open `http://game.test`. |
| "attempt to write a readonly database" / 500 on register | `storage/` must be writable by PHP: `chmod -R u+rwX storage`. |
| `could not find driver` | Enable `pdo_sqlite` in your PHP build. |
| Puzzle image doesn't show | The image is loaded from `sanfoh.com` directly; check your connection or ad-blocker. |

---

## 8. Known limits (deliberate, to keep the code small)

- No login rate-limiting (add a per-IP attempt counter before public deployment).
- Difficulty settings live in `Game.php` and are repeated as labels in `index.html`.
- The clock starts on the server when the puzzle is fetched, so image load time counts against the player. The 2 s grace period absorbs this.
- Sessions use PHP's file handler. Behind a load balancer, move them to Redis or the database.
