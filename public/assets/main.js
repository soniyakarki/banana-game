import { api } from './api.js?v=20261203';
import { countdown } from './timer.js?v=20261203';
import { sfx, launchConfetti } from './sfx.js?v=20261203';
import { MODES, THEMES, computeGrade } from './config.js?v=20261203';
import {
  initAuroraParticles,
  initClickSpark,
  initSpotlights,
  positionSlidingPill,
  countUp,
  blurReveal,
  initMeteors,
} from './motion.js?v=20261203';

const $ = (id) => document.getElementById(id);
const screens = ['auth', 'menu', 'play', 'over'];
const show = (name) => screens.forEach((s) => ($(s).hidden = s !== name));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const RING_CIRCUMFERENCE = 97.4;

let currentUser = null;
let bestScore = 0;
let authAction = 'login';
let stopTimer = () => {};
let locked = true;
let runId = 0;
let activeMode = 'classic';
let activeDifficulty = 'easy';
let boardMode = 'all';
let lastTickSec = null;
let skipReveal = null;
let runFeed = [];
const padButtons = new Array(10);

// ---------- boot motion components ----------

initAuroraParticles($('aurora-canvas'));
initClickSpark();
initSpotlights('[data-spotlight]');

// ---------- theme & audio ----------

function applyTheme(name) {
  const theme = THEMES[name] ? name : 'midnight';
  document.documentElement.dataset.theme = theme;
  $('theme-meta').content = THEMES[theme].color;
  localStorage.setItem('banana_theme', theme);
  document.querySelectorAll('[data-theme-btn]').forEach((btn) => {
    btn.classList.toggle('is-active', btn.dataset.themeBtn === theme);
  });
}

function updateSfxButton() {
  const on = sfx.enabled;
  $('sfx-toggle').textContent = on ? '🔊' : '🔇';
  $('sfx-toggle').setAttribute('aria-pressed', String(on));
}

applyTheme(localStorage.getItem('banana_theme') || 'midnight');
updateSfxButton();

document.querySelectorAll('[data-theme-btn]').forEach((btn) => {
  btn.addEventListener('click', () => {
    applyTheme(btn.dataset.themeBtn);
    sfx.playClick();
  });
});

$('sfx-toggle').addEventListener('click', () => {
  sfx.toggle();
  updateSfxButton();
});

// ---------- help modal ----------

function toggleHelp(open) {
  $('help-modal').hidden = !open;
  if (open) sfx.playClick();
}

$('help-btn').addEventListener('click', () => toggleHelp(true));
$('help-close').addEventListener('click', () => toggleHelp(false));
$('help-modal').addEventListener('click', (e) => {
  if (e.target === $('help-modal')) toggleHelp(false);
});

// ---------- auth tabs ----------

function syncAuthTabSlider() {
  const active = $('auth-tabs')?.querySelector('.tab.is-active');
  if (active) positionSlidingPill($('auth-tabs'), active);
}

document.querySelectorAll('[data-auth-mode]').forEach((tab) => {
  tab.addEventListener('click', () => {
    authAction = tab.dataset.authMode;
    document.querySelectorAll('[data-auth-mode]').forEach((t) => t.classList.toggle('is-active', t === tab));
    syncAuthTabSlider();
    sfx.playClick();

    const isReg = authAction === 'register';
    $('auth-heading').textContent = isReg ? 'Create your account' : 'Sign in to play';
    $('auth-sub').textContent = isReg
      ? 'Pick a username (3–20 chars) and password (6+ chars) to save scores.'
      : 'Resume saved runs and post scores to mode leaderboards.';
    $('auth-submit').textContent = isReg ? 'Create Account' : 'Log in';
    $('auth-msg').textContent = '';
  });
});

// ---------- menu & leaderboard ----------

function syncSelectionUI() {
  const mode = document.querySelector('input[name="mode"]:checked')?.value || 'classic';
  const level = document.querySelector('input[name="level"]:checked')?.value || 'easy';
  const cfg = MODES[mode] || MODES.classic;

  $('diff-hint').textContent = cfg.diffHint;
  ['easy', 'medium', 'hard'].forEach((lvl) => {
    const el = document.querySelector(`[data-diff="${lvl}"]`);
    if (el) el.textContent = cfg.diffs[lvl];
  });
  const capLevel = level.charAt(0).toUpperCase() + level.slice(1);
  $('start-label').textContent = `Launch ${cfg.label} · ${capLevel}`;
}

document.querySelectorAll('input[name="mode"], input[name="level"]').forEach((input) => {
  input.addEventListener('change', () => {
    sfx.playClick();
    syncSelectionUI();
  });
});

function syncTabSlider() {
  const activeTab = $('board-tabs')?.querySelector('.tab.is-active');
  if (activeTab) positionSlidingPill($('board-tabs'), activeTab);
}

window.addEventListener('resize', () => {
  syncTabSlider();
  syncAuthTabSlider();
}, { passive: true });

function renderPodium(rows) {
  const podium = $('podium');
  if (!rows.length) {
    podium.hidden = true;
    return;
  }
  const medals = ['🥇', '🥈', '🥉'];
  podium.hidden = false;
  podium.replaceChildren(...rows.slice(0, 3).map((r, i) => {
    const card = document.createElement('div');
    card.className = `podium-slot p-${i + 1}`;
    const medal = document.createElement('span');
    medal.className = 'podium-medal';
    medal.textContent = medals[i];
    const name = document.createElement('span');
    name.className = 'podium-name';
    name.textContent = r.username;
    const score = document.createElement('span');
    score.className = 'podium-score num';
    score.textContent = String(r.score);
    card.append(medal, name, score);
    return card;
  }));
}

async function loadLeaderboard() {
  const rows = await api('leaderboard', undefined, boardMode === 'all' ? undefined : { mode: boardMode });
  renderPodium(rows);

  if (!rows.length) {
    const tr = document.createElement('tr');
    const td = tr.insertCell();
    td.colSpan = 5;
    td.className = 'empty-row';
    td.textContent = 'No scores for this mode yet — set the record!';
    $('board').replaceChildren(tr);
    return;
  }

  $('board').replaceChildren(...rows.map((r, i) => {
    const tr = document.createElement('tr');
    if (currentUser && r.username === currentUser) tr.className = 'is-me';

    const rankTd = tr.insertCell();
    const badge = document.createElement('span');
    badge.className = `rank-badge ${i < 3 ? `rank-${i + 1}` : ''}`;
    badge.textContent = String(i + 1);
    rankTd.append(badge);

    const userTd = tr.insertCell();
    userTd.textContent = r.username;

    const scoreTd = tr.insertCell();
    scoreTd.className = 'num';
    const b = document.createElement('b');
    b.textContent = String(r.score);
    scoreTd.append(b);

    const modeTd = tr.insertCell();
    const mPill = document.createElement('span');
    mPill.className = 'table-pill';
    mPill.textContent = MODES[r.mode]?.label || r.mode || 'Classic';
    modeTd.append(mPill);

    const diffTd = tr.insertCell();
    diffTd.style.textTransform = 'capitalize';
    diffTd.textContent = r.difficulty;
    return tr;
  }));
}

document.querySelectorAll('[data-board-mode]').forEach((tab) => {
  tab.addEventListener('click', () => {
    boardMode = tab.dataset.boardMode;
    document.querySelectorAll('[data-board-mode]').forEach((t) => t.classList.toggle('is-active', t === tab));
    syncTabSlider();
    sfx.playClick();
    loadLeaderboard().catch(() => {});
  });
});

async function refreshStats() {
  try {
    const stats = await api('stats');
    bestScore = stats.best_score || 0;
    $('best-val').textContent = String(bestScore);
    $('personal-best').hidden = bestScore <= 0;
    countUp($('menu-best'), bestScore, 450);
    countUp($('menu-games'), stats.games_played || 0, 450);
  } catch {
    // ignore stats errors silently
  }
}

// ---------- screens ----------

async function enterApp(user) {
  currentUser = user;
  $('username').textContent = user;
  $('avatar').textContent = user.slice(0, 1).toUpperCase();
  $('user-bar').hidden = false;
  const state = await api('game_state');
  state.active ? renderRound(state) : openMenu();
}

async function openMenu() {
  runId++;
  stopTimer();
  skipReveal = null;
  show('menu');
  syncSelectionUI();
  requestAnimationFrame(syncTabSlider);
  await Promise.all([
    loadLeaderboard().catch(() => {}),
    refreshStats().catch(() => {}),
  ]);
}

function resetPadAndReveal() {
  $('reveal').hidden = true;
  $('reveal').className = 'reveal';
  $('reveal-answer').hidden = true;
  $('reveal-next').hidden = true;
  padButtons.forEach((b) => {
    b.disabled = false;
    b.classList.remove('is-correct', 'is-wrong', 'is-dim', 'is-pressed');
  });
}

function renderRunFeed(rounds = 0, correctCnt = 0) {
  $('feed-accuracy').textContent = `${correctCnt} / ${rounds} solved`;
  const list = $('round-log');
  if (!runFeed.length) {
    const li = document.createElement('li');
    li.className = 'round-empty';
    li.textContent = 'Solve your first puzzle to start the live feed.';
    list.replaceChildren(li);
    return;
  }
  list.replaceChildren(...runFeed.slice(0, 4).map((item) => {
    const li = document.createElement('li');
    li.className = `round-item ${item.correct ? 'is-good' : 'is-bad'}`;
    const left = document.createElement('span');
    left.textContent = `#${item.round} · ${item.correct ? `Picked ${item.guess}` : item.guess === null ? 'Timeout' : `Picked ${item.guess} (Ans ${item.solution})`}`;
    const right = document.createElement('span');
    right.className = 'r-tag num';
    right.textContent = item.correct ? `+${item.points}` : item.timeDelta ? `${item.timeDelta}s` : '✕';
    li.append(left, right);
    return li;
  }));
}

function updateHudMeta(r) {
  activeMode = r.mode || activeMode;
  activeDifficulty = r.difficulty || activeDifficulty;
  $('play-mode-badge').textContent = MODES[activeMode]?.label || activeMode;
  $('play-diff-badge').textContent = activeDifficulty;

  const mult = r.streak_mult || 1;
  const multBadge = $('play-mult-badge');
  if (activeMode === 'survival' || mult > 1) {
    multBadge.textContent = `${mult.toFixed(2).replace(/\.00$/, '')}× Combo`;
    multBadge.hidden = false;
  } else {
    multBadge.hidden = true;
  }

  countUp($('score'), r.score || 0, 320);
  $('lives').textContent = r.lives === null ? '∞' : '🍌'.repeat(Math.max(0, r.lives));

  const streakEl = $('streak');
  const streak = r.streak || 0;
  streakEl.textContent = streak >= 2 ? `🔥 ${streak}` : String(streak);
  streakEl.classList.toggle('is-hot', streak >= 2);
  renderRunFeed(r.rounds || 0, r.correct_cnt || 0);
}

function triggerPop(id, text, isPenalty = false) {
  const pop = $(id);
  pop.textContent = text;
  pop.className = `${id === 'score-pop' ? 'score-pop' : 'time-pop'} ${isPenalty ? 'is-penalty' : ''}`;
  void pop.offsetWidth;
  pop.classList.add('is-active');
}

function setTimerVisuals(pct) {
  const bar = $('bar');
  const ring = $('ring-fill');
  const warn = pct <= 50 && pct > 25;
  const danger = pct <= 25;

  bar.style.width = `${pct}%`;
  bar.classList.toggle('is-warn', warn);
  bar.classList.toggle('is-danger', danger);

  ring.style.strokeDashoffset = String(RING_CIRCUMFERENCE * (1 - pct / 100));
  ring.classList.toggle('is-warn', warn);
  ring.classList.toggle('is-danger', danger);
}

function renderRound(r) {
  show('play');
  stopTimer();
  skipReveal = null;
  resetPadAndReveal();
  if ((r.rounds || 0) === 0) runFeed = [];
  updateHudMeta(r);

  const frame = $('puzzle-frame');
  const img = $('puzzle');
  frame.classList.add('is-loading');
  img.onload = () => frame.classList.remove('is-loading');
  img.onerror = () => frame.classList.remove('is-loading');
  img.src = r.question;

  locked = false;
  lastTickSec = null;

  const isTimed = r.timed !== false && r.time > 0;
  $('bar-wrap').hidden = !isTimed;
  $('timer-hud').classList.remove('is-urgent');

  if (!isTimed) {
    $('time').textContent = '∞';
    $('time-unit').textContent = '';
    setTimerVisuals(100);
    return;
  }

  $('time-unit').textContent = 's';
  stopTimer = countdown(r.remaining, (left) => {
    const secs = Math.ceil(left);
    $('time').textContent = String(secs);
    const pct = Math.max(0, Math.min(100, (left / r.time) * 100));
    setTimerVisuals(pct);

    const urgent = secs <= 4 && secs > 0;
    $('timer-hud').classList.toggle('is-urgent', urgent);
    if (urgent && secs !== lastTickSec) {
      lastTickSec = secs;
      sfx.playTick();
    }
  }, () => submit(null));
}

async function nextRound(myRunId = runId) {
  for (let attempt = 0; attempt < 5; attempt++) {
    if (myRunId !== runId) return;
    try {
      const state = await api('game_state');
      if (myRunId !== runId) return;
      return renderRound(state);
    } catch (e) {
      if (myRunId !== runId) return;
      showReveal(false, `${e.message}, retrying…`, 'Please wait while we reconnect.', null, 0);
      await sleep(2000);
    }
  }
  if (myRunId === runId) {
    showReveal(false, 'Banana API unreachable', 'Refresh the page to resume your saved game.', null, 0);
  }
}

function showReveal(good, title, subtitle, solution, waitMs = 0) {
  const rev = $('reveal');
  rev.className = `reveal ${good ? 'is-good' : 'is-bad'}`;
  $('reveal-icon').textContent = good ? '✓' : '✕';
  $('reveal-title').textContent = title;
  blurReveal($('reveal-title'));
  $('reveal-sub').textContent = subtitle;

  if (solution !== null && solution !== undefined) {
    $('reveal-digit').textContent = String(solution);
    $('reveal-answer').hidden = false;
  } else {
    $('reveal-answer').hidden = true;
  }

  $('reveal-next').hidden = waitMs <= 0 || good;
  const fill = $('reveal-progress');
  fill.style.transition = 'none';
  fill.style.transform = 'scaleX(1)';
  rev.hidden = false;

  if (waitMs > 0) {
    void fill.offsetWidth;
    fill.style.transition = `transform ${waitMs}ms linear`;
    fill.style.transform = 'scaleX(0)';
  }
}

function waitReveal(ms) {
  return new Promise((resolve) => {
    const id = setTimeout(() => {
      skipReveal = null;
      resolve();
    }, ms);
    skipReveal = () => {
      clearTimeout(id);
      skipReveal = null;
      resolve();
    };
  });
}

function highlightPadAnswer(guess, solution, correct) {
  padButtons.forEach((b, digit) => {
    b.disabled = true;
    if (digit === solution) {
      b.classList.add('is-correct');
    } else if (!correct && digit === guess) {
      b.classList.add('is-wrong');
    } else {
      b.classList.add('is-dim');
    }
  });
}

function showGameOver(r, lastMissedSolution = null) {
  stopTimer();
  skipReveal = null;
  const rounds = r.rounds || 0;
  const correctCnt = r.correct_cnt || 0;
  const acc = rounds > 0 ? Math.round((correctCnt / rounds) * 100) : 0;
  const isNewBest = activeMode !== 'zen' && r.score > 0 && r.score > bestScore;
  const { grade, label } = computeGrade(r.score || 0, acc, rounds);

  $('final').dataset.countVal = '0';
  $('stat-rounds').dataset.countVal = '0';
  $('stat-acc').dataset.countVal = '0';
  $('stat-streak').dataset.countVal = '0';

  $('over-grade').textContent = grade;
  $('over-grade-label').textContent = label;
  $('stat-mode').textContent = MODES[r.mode || activeMode]?.label || 'Classic';

  const badge = $('over-badge');
  badge.className = `over-badge shiny-text ${isNewBest ? 'is-best' : ''}`;
  badge.textContent = isNewBest ? '🏆 New Personal Best!' : activeMode === 'zen' ? 'Practice Summary' : 'Run Complete';
  $('over-title').textContent = activeMode === 'zen' ? 'Practice Finished' : 'Game Over';
  blurReveal($('over-title'));

  const recap = $('over-recap');
  if (lastMissedSolution !== null) {
    recap.textContent = `Last puzzle's correct answer was ${lastMissedSolution}`;
    recap.hidden = false;
  } else {
    recap.hidden = true;
  }

  show('over');
  initMeteors($('over'), 12);
  countUp($('final'), r.score || 0, 650);
  countUp($('stat-rounds'), rounds, 450);
  countUp($('stat-acc'), acc, 500, '%');
  countUp($('stat-streak'), r.best_streak || 0, 450);

  sfx.playGameOver(isNewBest || r.score >= 100);
  if (isNewBest || r.score >= 100) launchConfetti();
  if (isNewBest) bestScore = r.score;
}

// ---------- gameplay ----------

async function submit(guess) {
  if (locked) return;
  locked = true;
  const myRunId = runId;
  stopTimer();
  $('timer-hud').classList.remove('is-urgent');

  if (guess !== null && padButtons[guess]) {
    padButtons[guess].classList.add('is-pressed');
    setTimeout(() => padButtons[guess]?.classList.remove('is-pressed'), 140);
  }

  try {
    const r = await api('game_answer', { guess });
    if (myRunId !== runId) return;

    runFeed.unshift({
      round: r.rounds || runFeed.length + 1,
      guess,
      solution: r.solution,
      correct: r.correct,
      points: r.points,
      timeDelta: r.time_delta || 0,
    });

    updateHudMeta(r);
    highlightPadAnswer(guess, r.solution, r.correct);

    let lastMissed = null;
    if (r.correct) {
      sfx.playCorrect(r.streak || 1);
      triggerPop('score-pop', `+${r.points}`);
      if (r.time_delta > 0) triggerPop('time-pop', `+${r.time_delta}s`);
      const bonusNote = r.time_delta > 0 ? ` (+${r.time_delta}s clock!)` : r.streak >= 2 ? ` · 🔥 ${r.streak}× streak` : '';
      showReveal(true, `Correct! +${r.points} pts${bonusNote}`, 'Loading next puzzle…', null, 850);
      await waitReveal(850);
    } else {
      lastMissed = r.solution;
      sfx.playWrong();
      if (r.time_delta < 0) triggerPop('time-pop', `${r.time_delta}s`, true);
      const title = guess === null ? "Time's up!" : `Incorrect — you pressed ${guess}`;
      const sub = r.time_delta < 0
        ? `${r.time_delta}s time penalty. Correct digit is highlighted in green.`
        : 'Correct digit is highlighted in green on the keypad.';
      showReveal(false, title, sub, r.solution, 2400);
      await waitReveal(2400);
    }

    if (myRunId !== runId) return;
    if (r.over) {
      showGameOver(r, lastMissed);
    } else {
      await nextRound(myRunId);
    }
  } catch (e) {
    if (myRunId === runId) {
      showReveal(false, e.message, 'Refresh the page to resume.', null, 0);
    }
  }
}

async function startNewGame(mode, difficulty) {
  runId++;
  skipReveal = null;
  runFeed = [];
  $('menu-msg').textContent = '';
  const state = await api('game_start', { mode, difficulty });
  renderRound(state);
}

// ---------- events ----------

// Build calculator-style 3x3 + full-width 0 numpad (1-9 then 0)
[1, 2, 3, 4, 5, 6, 7, 8, 9, 0].forEach((digit) => {
  const b = document.createElement('button');
  b.type = 'button';
  b.textContent = String(digit);
  if (digit === 0) b.className = 'digit-zero';
  b.addEventListener('click', () => submit(digit));
  padButtons[digit] = b;
  $('pad').append(b);
});

$('reveal-next').addEventListener('click', () => {
  sfx.playClick();
  skipReveal?.();
});

document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && !$('help-modal').hidden) {
    toggleHelp(false);
    return;
  }
  const tag = document.activeElement?.tagName;
  if (tag === 'INPUT' || tag === 'TEXTAREA') return;

  if ((e.key === 'm' || e.key === 'M') && !e.metaKey && !e.ctrlKey) {
    sfx.toggle();
    updateSfxButton();
    return;
  }
  if ((e.key === ' ' || e.key === 'Enter') && skipReveal) {
    e.preventDefault();
    skipReveal();
    return;
  }
  if (!$('play').hidden && /^[0-9]$/.test(e.key)) {
    submit(Number(e.key));
  }
});

$('auth-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  try {
    const { user } = await api(authAction, Object.fromEntries(new FormData(e.target)));
    e.target.reset();
    $('auth-msg').textContent = '';
    sfx.playClick();
    enterApp(user);
  } catch (err) {
    sfx.playWrong();
    $('auth-msg').textContent = err.message;
  }
});

$('start').addEventListener('click', async () => {
  try {
    sfx.playClick();
    const difficulty = document.querySelector('input[name=level]:checked')?.value || 'easy';
    const mode = document.querySelector('input[name=mode]:checked')?.value || 'classic';
    await startNewGame(mode, difficulty);
  } catch (err) {
    $('menu-msg').textContent = err.message;
  }
});

$('quit-btn').addEventListener('click', async () => {
  runId++;
  skipReveal = null;
  locked = true;
  stopTimer();
  sfx.playClick();
  try {
    const summary = await api('game_quit', {});
    if ((summary.rounds || 0) > 0) {
      showGameOver(summary);
    } else {
      await openMenu();
    }
  } catch {
    await openMenu();
  }
});

$('play-again').addEventListener('click', async () => {
  sfx.playClick();
  try {
    await startNewGame(activeMode, activeDifficulty);
  } catch {
    await openMenu();
  }
});

$('again').addEventListener('click', () => {
  sfx.playClick();
  openMenu();
});

$('logout').addEventListener('click', async () => {
  sfx.playClick();
  await api('logout', {});
  location.reload();
});

// ---------- boot ----------

api('me')
  .then(({ user }) => {
    if (user) {
      enterApp(user);
    } else {
      show('auth');
      requestAnimationFrame(syncAuthTabSlider);
    }
  })
  .catch(() => {
    show('auth');
    requestAnimationFrame(syncAuthTabSlider);
  });
