# Setup, Install and Run Guide

Step by step, from a clean machine to a running game. About 5 minutes.

> **Tested on:** macOS with Laravel Herd, PHP 8.5. The Windows and Linux steps use standard PHP tooling but were not run on those systems.

---

## 1. What you need

| Requirement | Why | Check |
|-------------|-----|-------|
| **PHP 8.1 or newer** | the code uses `match`, `never`, first-class callables | `php -v` |
| PHP extensions: `pdo_sqlite`, `openssl`, `json`, `session` | database, calling the Banana API over HTTPS, JSON, login sessions | `php -m` |
| **Internet connection** | every puzzle is fetched live from the Banana API | open <https://marcconrad.com/uob/banana/api.php?out=json> in a browser; you should see `{ "question": ..., "solution": ... }` |
| A modern browser | the front-end uses ES modules | Chrome, Edge, Firefox, Safari |

No Composer, no Node.js, no database server and no build step are needed.

---

## 2. Install PHP (skip if `php -v` already shows 8.1+)

**macOS, easiest: [Laravel Herd](https://herd.laravel.com)**: download, install, done. It ships PHP with every extension needed and serves your sites automatically.

**macOS without Herd**
```bash
brew install php
```

**Ubuntu / Debian**
```bash
sudo apt update
sudo apt install php-cli php-sqlite3
```

**Windows**
1. Download the PHP *Thread Safe* zip from <https://windows.php.net/download>, unzip it to `C:\php`, and add `C:\php` to your `PATH`.
2. Copy `php.ini-development` to `php.ini` in that folder.
3. Open `php.ini` and remove the leading `;` from these lines:
   ```
   extension=openssl
   extension=pdo_sqlite
   extension=sqlite3
   ```
4. Open a new terminal and run `php -v`.

### Verify

```bash
php -v          # first line should say PHP 8.1 or higher
php -m          # the list must include: json, openssl, pdo_sqlite, session
```

On macOS/Linux you can filter it: `php -m | grep -E "pdo_sqlite|openssl"` should print two lines.

---

## 3. Get the project

**From this folder:** the project is already at `~/Herd/game`.

**From Git:** if you have pushed it to a remote:
```bash
git clone <your-repo-url> game
cd game
```

**From a copy:** copy the whole `game` folder to the new machine (you don't need `storage/game.sqlite`; it's created automatically).

Check the contents. You should see `public/`, `src/`, `storage/`, `tests/`, `README.md`, `SETUP.md`:
```bash
cd game
ls
```

---

## 4. Run it

Pick **one** option.

### Option A: Laravel Herd (recommended on macOS/Windows)

1. Keep the project inside your Herd folder (`~/Herd/game`). Herd serves every folder in it automatically.
2. Open **<http://game.test>**.

If you get a 404 or Herd doesn't know the site: open a terminal in the project folder and run `herd link game`, then reload.

Herd uses the `public/` folder as the web root on its own. Nothing else to configure.

### Option B: PHP's built-in server (any OS, no extra software)

From the project folder:
```bash
php -S localhost:8000 -t public
```
Open **<http://localhost:8000>**. Leave the terminal window open while you play; press `Ctrl+C` to stop.

> `-t public` matters. It makes `public/` the web root, so the `src/` and `storage/` folders (your code and the user database) can't be downloaded from the browser. Never serve the project root.

**Port already in use?** Pick another: `php -S localhost:8080 -t public`.

### Option C: Apache / Nginx / XAMPP

Point the virtual host's document root at the **`public/`** folder (not the project root). No rewrite rules are needed; the only endpoint is `api.php`. Make sure `storage/` is writable by the web server user.

---

## 5. First run: check it works

1. Open the game. You should see the **Log in or register** form.
2. **Register** with any username (3-20 letters/digits/underscore) and a password of 6+ characters.
3. Pick **Easy** and press **Start game**. A banana puzzle image should appear with a countdown.
4. Press a digit **0-9** (button or keyboard). You get ✅ or ❌ feedback and the next puzzle loads.
5. Your score is saved after every answer. Lose all 3 lives and press **Back to menu** to see it on the **Leaderboard** (a refresh resumes the running game instead of showing the menu).

First run creates `storage/game.sqlite` automatically. You don't set up any database.

### Quick command-line check (optional)

With the server running (Option B on port 8000):
```bash
curl "http://localhost:8000/api.php?action=me"
# → {"user":null}

curl "http://localhost:8000/api.php?action=leaderboard"
# → []   (empty until someone plays)
```

---

## 6. Run the tests

```bash
php tests/smoke.php
```

Expected: 14 lines starting with `PASS`, then `All checks passed`. The tests need no internet and don't touch your real database.

---

## 7. Everyday commands

| I want to… | Command |
|------------|---------|
| Start the game (no Herd) | `php -S localhost:8000 -t public` |
| Stop it | `Ctrl+C` in that terminal |
| Run the tests | `php tests/smoke.php` |
| See all users and scores | `sqlite3 storage/game.sqlite "select * from users; select * from scores;"` |
| Reset everything (users + scores) | `rm storage/game.sqlite` (recreated empty on next request) |
| See the history of the project | `git log --oneline` |

---

## 8. Troubleshooting

| Symptom | Cause and fix |
|---------|---------------|
| `php: command not found` | PHP isn't installed or not on your `PATH`. Redo section 2 and open a **new** terminal. |
| `could not find driver` | `pdo_sqlite` is missing. Install `php-sqlite3` (Linux) or uncomment `extension=pdo_sqlite` in `php.ini` (Windows). |
| "Banana API is unavailable" | No internet, or the puzzle service is down. Check the URL from section 1 in a browser. The game retries 5 times, then asks you to refresh. |
| Register gives "Server error" | `storage/` isn't writable. Run `chmod -R u+rwX storage` (macOS/Linux). |
| Blank page or 404 on `game.test` | Project isn't in the Herd folder. Run `herd link game` in the project folder. |
| `Address already in use` | Another program uses the port. Use a different one, e.g. `-S localhost:8080`. |
| Puzzle image doesn't appear | The image loads straight from `sanfoh.com`. Check your connection and any ad-blocker. |
| Stuck in a game you want to leave | Refresh resumes the running game. Lose the remaining lives, or reset with `rm storage/game.sqlite`. |
| Login fails after resetting the database | Users were deleted with the database. Register again. |
