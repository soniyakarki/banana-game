import { api } from './api.js';
import { countdown } from './timer.js';

const $ = (id) => document.getElementById(id);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const screens = ['auth', 'menu', 'play', 'over'];
const show = (name) => screens.forEach((s) => ($(s).hidden = s !== name));

let stopTimer = () => {};
let locked = true; // ignore input while an answer is being checked

// ---------- screens ----------

async function enterApp(user) {
  $('username').textContent = user;
  $('user-bar').hidden = false;
  const state = await api('game_state');
  state.active ? renderRound(state) : openMenu(); // resume a game after a refresh
}

async function openMenu() {
  show('menu');
  const rows = await api('leaderboard');
  $('board').replaceChildren(...rows.map((r, i) => {
    const tr = document.createElement('tr');
    [i + 1, r.username, r.score, r.difficulty].forEach((v) => (tr.insertCell().textContent = v));
    return tr;
  }));
}

function renderRound(r) {
  show('play');
  stopTimer();
  $('puzzle').src = r.question;
  $('score').textContent = r.score;
  $('lives').textContent = '🍌'.repeat(r.lives);
  $('feedback').textContent = '';
  locked = false;
  stopTimer = countdown(r.remaining, (left) => {
    $('time').textContent = Math.ceil(left);
    $('bar').style.width = `${(left / r.time) * 100}%`;
  }, () => submit(null));
}

async function nextRound() {
  for (let attempt = 0; attempt < 5; attempt++) {
    try {
      return renderRound(await api('game_state'));
    } catch (e) {
      $('feedback').textContent = `${e.message}, retrying…`;
      await sleep(2000);
    }
  }
  $('feedback').textContent = 'Banana API unreachable. Refresh to resume your game.';
}

// ---------- gameplay ----------

async function submit(guess) {
  if (locked) return;
  locked = true;
  stopTimer();
  try {
    const r = await api('game_answer', { guess });
    $('score').textContent = r.score;
    $('lives').textContent = '🍌'.repeat(Math.max(0, r.lives));
    $('feedback').textContent = r.correct ? `✅ Correct! +${r.points}`
      : guess === null ? `⏰ Time's up! It was ${r.solution}`
      : `❌ Wrong, it was ${r.solution}`;
    await sleep(1200);
    if (r.over) {
      $('final').textContent = r.score;
      show('over');
    } else {
      await nextRound();
    }
  } catch (e) {
    $('feedback').textContent = `${e.message}. Refresh to resume.`;
  }
}

// ---------- events ----------

for (let digit = 0; digit <= 9; digit++) {
  const b = document.createElement('button');
  b.textContent = digit;
  b.addEventListener('click', () => submit(digit));
  $('pad').append(b);
}

document.addEventListener('keydown', (e) => {
  if (!$('play').hidden && /^[0-9]$/.test(e.key)) submit(Number(e.key));
});

$('auth-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  try {
    const { user } = await api(e.submitter.value, Object.fromEntries(new FormData(e.target)));
    e.target.reset();
    $('auth-msg').textContent = '';
    enterApp(user);
  } catch (err) {
    $('auth-msg').textContent = err.message;
  }
});

$('start').addEventListener('click', async () => {
  try {
    $('menu-msg').textContent = '';
    const difficulty = document.querySelector('input[name=level]:checked').value;
    renderRound(await api('game_start', { difficulty }));
  } catch (err) {
    $('menu-msg').textContent = err.message;
  }
});

$('again').addEventListener('click', openMenu);
$('logout').addEventListener('click', async () => {
  await api('logout', {});
  location.reload();
});

// ---------- boot ----------

api('me').then(({ user }) => (user ? enterApp(user) : show('auth')));
