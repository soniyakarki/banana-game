/** Game modes, difficulty labels, themes, and grade calculations. */

export const MODES = {
  classic: {
    label: 'Classic',
    icon: '🎯',
    tag: 'Ranked',
    desc: '3 lives · Per-puzzle clock',
    diffHint: 'Sets puzzle clock & score multiplier',
    diffs: { easy: '30s · ×1', medium: '20s · ×2', hard: '10s · ×3' },
  },
  blitz: {
    label: 'Blitz 60s',
    icon: '⚡',
    tag: 'Ranked',
    desc: '60s total sprint · −5s on miss',
    diffHint: '60s total sprint; faster solves earn more',
    diffs: { easy: '60s · ×1', medium: '60s · ×2', hard: '60s · ×3' },
  },
  rush: {
    label: 'Time Rush',
    icon: '⏱️',
    tag: '+4s / −4s',
    desc: 'Start 30s · +4s solve · −4s miss',
    diffHint: 'Keep your 30s clock alive with fast solves',
    diffs: { easy: '30s+ · ×1', medium: '30s+ · ×2', hard: '30s+ · ×3' },
  },
  survival: {
    label: 'Combo Survival',
    icon: '🔥',
    tag: '2.25× Max',
    desc: '2 lives · Escalating streak bonus',
    diffHint: 'Streaks boost multiplier up to 2.25×',
    diffs: { easy: '30s · Combo', medium: '20s · Combo', hard: '10s · Combo' },
  },
  sudden: {
    label: 'Sudden Death',
    icon: '💀',
    tag: '1.5× Pts',
    desc: '1 life only · Zero margin for error',
    diffHint: '1.5× bonus multiplier on every solve',
    diffs: { easy: '30s · ×1.5', medium: '20s · ×3', hard: '10s · ×4.5' },
  },
  zen: {
    label: 'Zen Practice',
    icon: '🧘',
    tag: 'Unranked',
    desc: 'Untimed · Unlimited lives',
    diffHint: 'Relaxed practice — unranked & untimed',
    diffs: { easy: 'Untimed · Easy', medium: 'Untimed · Med', hard: 'Untimed · Pro' },
  },
};

export const THEMES = {
  midnight: { name: 'Midnight Gold', color: '#070b14' },
  ocean:    { name: 'Cyber Ocean', color: '#040914' },
  daylight: { name: 'Daylight Studio', color: '#f3f6fc' },
};

export function computeGrade(score, accuracy, rounds) {
  if (rounds === 0) return { grade: '—', label: 'No puzzles solved' };
  if (accuracy >= 90 && score >= 180) return { grade: 'S', label: 'Grandmaster Precision' };
  if (accuracy >= 75 && score >= 90) return { grade: 'A', label: 'Sharp Solver' };
  if (accuracy >= 50 || score >= 40) return { grade: 'B', label: 'Solid Run' };
  return { grade: 'C', label: 'Keep Practicing' };
}

