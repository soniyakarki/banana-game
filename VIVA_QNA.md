# Viva Prep: Banana Count

Every answer below is grounded in the actual code. Open the named file while you rehearse so you can point at it. **Adjust anything that clashes with your module brief or marking scheme.**

---

## A. Your 2-minute demo (do this first, in this order)

1. Open the game, **register** a user. Say: *"Auth is server-side with hashed passwords and a session."*
2. Show the **leaderboard**, then pick **Hard** and press **Start**.
3. Open browser **DevTools → Network**, click `game_state`/`game_start`. Say: *"The response has the image URL and time left, but no solution. The answer is only kept on the server."*
4. Solve one puzzle (banana = same digit everywhere), press the digit on your **keyboard**. Show the score and lives update.
5. Let the timer run out once. Say: *"A timeout counts as a wrong answer, and the server enforces the time limit, not the browser."*
6. **Refresh mid-game.** Say: *"The game resumes with the timer still running, because the state is in the server session."*
7. Finish the game → show your score on the leaderboard.
8. In a terminal run `php tests/smoke.php` → 14 PASS.

---

## B. The idea and the API

**Q1. What does your game do?**
A timed puzzle game. The Banana API gives an image of equations where a banana hides one digit (0-9). The player works out the digit before the timer ends. Three lives, three difficulty levels, a leaderboard.

**Q2. What is the Banana API?**
A public web service (marcconrad.com) that returns a JSON object with two fields: `question`, the URL of a puzzle image, and `solution`, the correct digit. My call is `GET https://marcconrad.com/uob/banana/api.php?out=json`.

**Q3. How does the puzzle work?**
The banana replaces the same digit everywhere in the grid. Solve any equation containing it. Example from my testing: `7🍌7 − 215 = 572`, so `7🍌7 = 787` and the banana is 8.

**Q4. What is interoperability and where do you show it?**
Two independently built systems exchanging data through an agreed format. Mine is HTTP + JSON: `Banana.php` (my PHP server) consumes the Banana service, and my own `api.php` exposes JSON endpoints to my JavaScript front-end. Two interfaces, one standard format.

**Q5. Why does your server call the Banana API instead of the browser?**
Three reasons. (1) **Anti-cheat:** the response contains the solution. If the browser fetched it, any player could read it in DevTools. (2) **Validation and failure handling:** I check the response shape and `https://` URL and use an 8-second timeout, so a bad upstream response can't break the front-end. (3) The server can enforce timing, because it knows when the puzzle was issued.

**Q6. What happens if the Banana API is down?**
`Banana::fetch()` throws a `RuntimeException`, `api.php` turns it into HTTP **502** with a readable message, and the front-end retries up to 5 times, 2 seconds apart. If it still fails, the player is told to refresh, and the game resumes from the session.

**Q7. Does the game depend on the Banana service staying the same?**
Yes. That is the main external risk. I isolated it in one class (`Banana.php`), so a change in the API only touches one file. A further improvement would be caching a few puzzles ahead of time.

---

## C. Architecture and design

**Q8. Describe your architecture.**
Three layers. **Front-end** (`public/`): HTML, CSS and ES modules. **API/router** (`public/api.php`): thin, parses input, checks login and HTTP method, maps exceptions to status codes. **Domain/services** (`src/`): `Game` (rules), `Auth` (users), `Banana` (external client), `Db` (storage). Business rules never live in the router or in the browser.

**Q9. Why PHP with no framework?**
The game has about eight endpoints. A framework would add hundreds of files for no benefit, and I can explain every line. I used PHP because I run Laravel Herd. If the project grew (teams, payments, queues), I would move to Laravel.

**Q10. Why SQLite?**
Zero configuration: one file, no server to install, and it supports transactions and constraints (`UNIQUE` username). It's right for a single-server game. I access it through **PDO**, so moving to MySQL means changing the connection and a couple of SQL types (`AUTOINCREMENT`).

**Q11. Why vanilla JavaScript instead of React/Vue?**
The UI has four screens and one timer. Native ES modules (`import`/`export`) are enough and need no build step, so the project runs by just opening it. It's split by responsibility: `api.js` (network), `timer.js` (countdown), `main.js` (screens and events).

**Q12. What design principles did you apply?**
- **Separation of concerns:** UI, routing, rules and storage are separate files.
- **Dependency injection:** `Game` receives its database (`PDO`) and its puzzle source (a closure) in the constructor. That is how my tests replace the real API with a fake one.
- **Server-authoritative state:** the client displays; the server decides.
- **Thin controller:** `api.php` has no game logic.

**Q13. Where is the game state stored?**
In the PHP session on the server (`$_SESSION['game']`): user, difficulty, lives, score, rounds, the current image URL, and `{solution, started}` for the current puzzle. The running score is also saved to the database after every answer (one `scores` row per game), so the leaderboard is live and survives a player quitting.

**Q14. Is your design RESTful?**
Partially. It uses HTTP methods correctly (GET reads, POST changes state), JSON, and proper status codes. It isn't fully REST because I use one endpoint with an `?action=` parameter instead of resource URLs like `/games/1/answers`. I chose that because it works the same on Herd and PHP's built-in server without URL-rewrite rules.

---

## D. Game logic

**Q15. How is the score calculated?**
`(10 + whole seconds left) × multiplier`. Easy ×1 (30 s), Medium ×2 (20 s), Hard ×3 (10 s). Faster answers and harder levels earn more. A wrong answer or timeout scores 0 and costs a life. The formula is in `Game::answer()`.

**Q16. How do you stop a player cheating with the timer?**
The server stores the moment the puzzle was issued (`microtime(true)`) and recomputes the elapsed time when the answer arrives. If `time left < -2 s` (a 2-second network grace), even a correct digit counts as wrong. I tested this: moving the start time back 100 seconds makes a correct answer fail.

**Q17. Why a 2-second grace period?**
The clock starts when the server fetches the puzzle, but the player only sees it after the image loads and the response travels back. Without grace, a slow connection would punish honest players.

**Q18. Can a player answer the same puzzle twice, or send many answers at once?**
No. `answer()` sets `round = null` immediately, so a second answer throws "No active question". PHP's default file sessions also lock per user, so two simultaneous requests from the same player run one after another.

**Q19. How does the game end?**
When lives reach 0. `answer()` has already saved the score (`save()` runs after every answer), so it just clears the session game and returns `over: true`. The browser shows the game-over screen.

**Q20. What happens when the timer reaches zero in the browser?**
`countdown()` calls its `onEnd` callback, which submits `guess: null`. The server records it as a wrong answer and reveals the solution.

**Q21. How does refresh-resume work?**
On load, the browser calls `game_state`. If a game is active in the session, the server returns the current puzzle plus the **remaining** seconds (computed from the stored start time). The browser restarts its countdown from that number.

---

## E. Security

**Q22. How do you store passwords?**
`password_hash()` with `PASSWORD_DEFAULT` (bcrypt at present, salted and slow by design) and `password_verify()` to check. Plain-text passwords are never stored or logged.

**Q23. How do you prevent SQL injection?**
Every query that uses user input is a **PDO prepared statement** with bound parameters (see `Auth.php` and the score insert). Input is never concatenated into SQL.

**Q24. How do you prevent XSS?**
The front-end writes user-controlled text (usernames on the leaderboard) with `textContent`/`insertCell().textContent`, never `innerHTML`. Usernames are also restricted by a regex to letters, digits and underscore.

**Q25. How do you prevent CSRF?**
State-changing calls must be POST with `Content-Type: application/json`. A cross-site HTML form can't send that content type without a CORS preflight, which my server doesn't allow. The session cookie is also `SameSite=Lax` and `HttpOnly`. For a production app I would add a CSRF token as well.

**Q26. What is session fixation and how do you handle it?**
An attacker plants a known session ID on a victim, who then logs in. I call `session_regenerate_id(true)` on login and register, so the ID changes at the moment of authentication.

**Q27. What is *not* secure yet? (Be honest, examiners like this.)**
No rate limiting on login (brute force is possible), no CSRF token, the unknown-user login path is slightly faster than the wrong-password path (a timing leak), and no HTTPS enforcement outside Herd's secure option. All are noted in the code or README and easy to add.

**Q28. Can someone download your database over the web?**
No. The web root is `public/`; `src/` and `storage/` sit outside it. I checked that requests for those paths return Herd's fallback page, not the files.

---

## F. Front-end and events

**Q29. Where is event-driven programming in your project?**
Everywhere in `main.js`: `click` on digit buttons, `keydown` for keyboard 0-9, `submit` on the login form, `click` for start, logout and back-to-menu, and timer events from `setInterval` (every 100 ms) plus a callback when the countdown ends. The code reacts to events; nothing polls in a loop.

**Q30. What is asynchronous programming here?**
`fetch()` returns Promises. I use `async/await` so the UI waits for the server without freezing. Example: `submit()` awaits `game_answer`, shows feedback for 1.2 s, then awaits the next puzzle.

**Q31. How is the countdown accurate?**
`timer.js` stores an end timestamp from `performance.now()` and computes time left from it on every tick, instead of subtracting 0.1 each tick. That avoids drift when the browser throttles timers in a background tab.

**Q32. How is the UI accessible?**
Real `<button>`, `<label>`, `<form>` elements; `role="alert"` and `role="status"` for messages so screen readers announce them; alt text on the puzzle; visible focus outlines; and keyboard play (0-9).

**Q33. Is it responsive?**
Yes: a single centered column capped at 520 px with fluid widths, and a 5-column grid for the digit pad. It works on a phone-width screen.

---

## G. Testing and quality

**Q34. How did you test it?**
- **Automated:** `php tests/smoke.php` runs 14 checks on `Auth` and `Game` using an in-memory database and a fake puzzle source: login rules, no solution leak, scoring range, double-answer blocked, time-limit enforcement, game-over, leaderboard updating mid-game.
- **Manual end-to-end:** I ran the whole flow with `curl` against the real Banana API (401/405/415 errors, register, start, answer, game over, leaderboard) and then played it in a browser with no console errors.

**Q35. Why no PHPUnit?**
Thirteen checks don't justify a dependency and a config file. The tests are plain PHP with a tiny `check()` helper and exit with a non-zero code on failure. PHPUnit would be the next step if the suite grew.

**Q36. How do you handle errors?**
Domain exceptions map to HTTP codes in one place at the bottom of `api.php`: validation → 422 (message shown to the player), Banana API failure → 502, anything else → 500 with a generic message and the real error written to the server log (no stack trace leaks to the player).

---

## H. Improvements and "what if" questions

**Q37. How would you scale it to thousands of players?**
Move sessions to Redis, SQLite to MySQL/PostgreSQL, pre-fetch and cache puzzles so players don't wait on the external API, add an index on `scores(score)`, put rate limiting in front of login, and run several PHP workers behind a load balancer.

**Q38. How would you add multiplayer?**
Use WebSockets (or Server-Sent Events). Give both players the same puzzle at the same moment, and let the server award points to whoever answers correctly first.

**Q39. What would you add with more time?**
Streak bonuses, a daily challenge, per-user stats and history, hints that cost points, sound effects, a CSRF token, login rate limiting, and a proper `/games/{id}` REST design.

**Q40. What was the hardest part?**
Keeping the server authoritative while still feeling instant. The solution had to stay server-side, the timer had to be enforceable, and the game had to survive a refresh and an upstream outage, so I made `game_state` do double duty as "next question" and "resume".

**Q41. What would you do differently?**
Define the difficulty table once on the server and send it to the browser, instead of repeating the labels in `index.html`.

---

## I. Live-change cheat sheet (if the examiner says "change X now")

| Request | Where |
|---------|-------|
| Change number of lives | `Game.php` → `private const LIVES = 3;` |
| Change time per level / multiplier | `Game.php` → `LEVELS` array (and the labels in `index.html`) |
| Change the scoring formula | `Game.php` → `answer()` → `$points = ...` |
| Change grace period | `Game.php` → `GRACE` |
| Show top 20 instead of 10 | `Game.php` → `leaderboard()` → `LIMIT 10` |
| Change colors/theme | `style.css` → `:root` variables at the top |
| Change API timeout | `Banana.php` → `'timeout' => 8` |
| Add a new difficulty | Add to `LEVELS` + one `<label class="chip">` in `index.html` |
| Reset all data | Delete `storage/game.sqlite` |

---

## J. One-line answers to memorize

- **What is it?** A timed puzzle game on the Banana API.
- **Core idea?** The server is the referee; the browser is just the display.
- **Interoperability?** HTTP + JSON, both from my server to the Banana API and from my front-end to my server.
- **Security?** Hashed passwords, prepared statements, `textContent`, JSON-only POSTs, regenerated session IDs.
- **Testing?** 14 automated checks without network, plus an end-to-end run against the live API.
