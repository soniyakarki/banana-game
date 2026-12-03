<?php
declare(strict_types=1);

/**
 * Game rules. State lives in $_SESSION['game'] on the server, so the player's browser
 * never sees the solution and cannot fake a score or extend the timer.
 */
final class Game
{
    private const LIVES = 3;
    private const GRACE = 2; // seconds of network slack on top of the time limit
    private const LEVELS = [
        'easy'   => ['time' => 30, 'mult' => 1],
        'medium' => ['time' => 20, 'mult' => 2],
        'hard'   => ['time' => 10, 'mult' => 3],
    ];
    private const MODES = [
        'classic'  => ['lives' => self::LIVES, 'timed' => true,  'total_time' => null, 'penalty' => 0, 'time_bonus' => 0, 'streak_step' => 0.0,  'bonus' => 1.0, 'ranked' => true],
        'blitz'    => ['lives' => null,        'timed' => true,  'total_time' => 60,   'penalty' => 5, 'time_bonus' => 0, 'streak_step' => 0.0,  'bonus' => 1.0, 'ranked' => true],
        'rush'     => ['lives' => null,        'timed' => true,  'total_time' => 30,   'penalty' => 4, 'time_bonus' => 4, 'streak_step' => 0.0,  'bonus' => 1.0, 'ranked' => true],
        'survival' => ['lives' => 2,           'timed' => true,  'total_time' => null, 'penalty' => 0, 'time_bonus' => 0, 'streak_step' => 0.25, 'bonus' => 1.0, 'ranked' => true],
        'sudden'   => ['lives' => 1,           'timed' => true,  'total_time' => null, 'penalty' => 0, 'time_bonus' => 0, 'streak_step' => 0.0,  'bonus' => 1.5, 'ranked' => true],
        'zen'      => ['lives' => null,        'timed' => false, 'total_time' => null, 'penalty' => 0, 'time_bonus' => 0, 'streak_step' => 0.0,  'bonus' => 1.0, 'ranked' => false],
    ];

    /** @param Closure(): array{question: string, solution: int} $fetch source of puzzles (Banana::fetch) */
    public function __construct(private PDO $db, private Closure $fetch) {}

    public function start(int $userId, string $difficulty, string $mode = 'classic'): array
    {
        if (!isset(self::LEVELS[$difficulty])) {
            throw new InvalidArgumentException('Unknown difficulty');
        }
        if (!isset(self::MODES[$mode])) {
            throw new InvalidArgumentException('Unknown game mode');
        }
        $_SESSION['game'] = [
            'user' => $userId,
            'level' => $difficulty,
            'mode' => $mode,
            'lives' => self::MODES[$mode]['lives'],
            'score' => 0,
            'rounds' => 0,
            'correct_count' => 0,
            'streak' => 0,
            'best_streak' => 0,
            'question' => null,
            'round' => null,
            'started_at' => microtime(true),
            'penalty_secs' => 0.0,
            'bonus_secs' => 0.0,
        ];
        return $this->current();
    }

    /** The question to show now; fetches a new one if the last was answered. Also used to resume after a refresh. */
    public function current(): array
    {
        if (empty($_SESSION['game'])) {
            return ['active' => false];
        }
        $g = &$_SESSION['game'];
        $mode = $g['mode'] ?? 'classic';
        $mCfg = self::MODES[$mode] ?? self::MODES['classic'];
        $g['correct_count'] ??= 0;
        $g['streak'] ??= 0;
        $g['best_streak'] ??= 0;
        $g['started_at'] ??= microtime(true);
        $g['penalty_secs'] ??= 0.0;
        $g['bonus_secs'] ??= 0.0;

        if ($g['round'] === null) {
            $puzzle = ($this->fetch)();
            $g['question'] = $puzzle['question'];
            $g['round'] = ['solution' => $puzzle['solution'], 'started' => microtime(true)];
        }

        if ($mCfg['total_time'] !== null) {
            $remaining = max(0.0, $mCfg['total_time'] + $g['bonus_secs'] - (microtime(true) - $g['started_at']) - $g['penalty_secs']);
            $time = max($mCfg['total_time'], (int) ceil($remaining));
        } elseif ($mCfg['timed']) {
            $time = self::LEVELS[$g['level']]['time'];
            $remaining = max(0.0, $time - (microtime(true) - $g['round']['started']));
        } else {
            $time = 0;
            $remaining = 0.0;
        }

        $streakMult = 1.0 + min($g['streak'], 5) * $mCfg['streak_step'];

        return [
            'active'      => true,
            'mode'        => $mode,
            'difficulty'  => $g['level'],
            'question'    => $g['question'],
            'timed'       => $mCfg['timed'],
            'time'        => $time,
            'remaining'   => round($remaining, 2),
            'lives'       => $g['lives'],
            'score'       => $g['score'],
            'rounds'      => $g['rounds'],
            'correct_cnt' => $g['correct_count'],
            'streak'      => $g['streak'],
            'best_streak' => $g['best_streak'],
            'streak_mult' => round($streakMult, 2),
        ];
    }

    /** @param ?int $guess null means the player ran out of time */
    public function answer(?int $guess): array
    {
        if (empty($_SESSION['game']['round'])) {
            throw new InvalidArgumentException('No active question');
        }
        $g = &$_SESSION['game'];
        $mode = $g['mode'] ?? 'classic';
        $mCfg = self::MODES[$mode] ?? self::MODES['classic'];
        $g['correct_count'] ??= 0;
        $g['streak'] ??= 0;
        $g['best_streak'] ??= 0;
        $g['started_at'] ??= microtime(true);
        $g['penalty_secs'] ??= 0.0;
        $g['bonus_secs'] ??= 0.0;
        $cfg = self::LEVELS[$g['level']];
        $solution = $g['round']['solution'];
        $roundStarted = $g['round']['started'];
        $g['round'] = null; // each question can be answered only once

        $now = microtime(true);
        if ($mCfg['total_time'] !== null) {
            $left = $mCfg['total_time'] + $g['bonus_secs'] - ($now - $g['started_at']) - $g['penalty_secs'];
            $timedOut = $left <= -self::GRACE;
            $qLeft = max(0, (int) floor($cfg['time'] - ($now - $roundStarted)));
        } elseif ($mCfg['timed']) {
            $left = $cfg['time'] - ($now - $roundStarted);
            $timedOut = $left <= -self::GRACE;
            $qLeft = max(0, (int) floor($left));
        } else {
            $left = 0.0;
            $timedOut = false;
            $qLeft = 0;
        }

        $correct = $guess === $solution && !$timedOut;
        $streakMult = 1.0;
        $points = 0;
        $penaltyApplied = 0;
        $timeDelta = 0;

        if ($correct) {
            $g['correct_count']++;
            $g['streak']++;
            $g['best_streak'] = max($g['best_streak'], $g['streak']);
            $streakMult = 1.0 + min($g['streak'] - 1, 5) * $mCfg['streak_step'];
            $points = (int) round((10 + $qLeft) * $cfg['mult'] * $mCfg['bonus'] * $streakMult);
            if ($mCfg['time_bonus'] > 0) {
                $g['bonus_secs'] += $mCfg['time_bonus'];
                $timeDelta = $mCfg['time_bonus'];
            }
        } else {
            $g['streak'] = 0;
            if ($mCfg['lives'] !== null) {
                $g['lives']--;
            }
            if ($mCfg['penalty'] > 0 && $guess !== null) {
                $g['penalty_secs'] += $mCfg['penalty'];
                $penaltyApplied = $mCfg['penalty'];
                $timeDelta = -$mCfg['penalty'];
            }
        }

        $g['score'] += $points;
        $g['rounds']++;

        if ($mCfg['ranked']) {
            $this->save($g);
        }

        $remainingAfter = null;
        if ($mCfg['total_time'] !== null) {
            $remainingAfter = max(0.0, $mCfg['total_time'] + $g['bonus_secs'] - ($now - $g['started_at']) - $g['penalty_secs']);
        }

        $over = ($mCfg['lives'] !== null && $g['lives'] <= 0)
            || ($mCfg['total_time'] !== null && ($remainingAfter <= 0 || $guess === null));

        $result = [
            'correct'     => $correct,
            'solution'    => $solution,
            'points'      => $points,
            'score'       => $g['score'],
            'lives'       => $g['lives'],
            'rounds'      => $g['rounds'],
            'correct_cnt' => $g['correct_count'],
            'streak'      => $g['streak'],
            'best_streak' => $g['best_streak'],
            'streak_mult' => round(1.0 + min($g['streak'], 5) * $mCfg['streak_step'], 2),
            'mode'        => $mode,
            'difficulty'  => $g['level'],
            'remaining'   => $remainingAfter !== null ? round($remainingAfter, 2) : null,
            'penalty'     => $penaltyApplied,
            'time_delta'  => $timeDelta,
            'over'        => $over,
        ];
        if ($over) {
            unset($g, $_SESSION['game']);
        }
        return $result;
    }

    /** Cleanly end an active run (used to exit Practice/Zen mode or forfeit early). */
    public function quit(): array
    {
        if (empty($_SESSION['game'])) {
            return ['active' => false, 'over' => true];
        }
        $g = $_SESSION['game'];
        unset($_SESSION['game']);
        return [
            'over'        => true,
            'score'       => $g['score'],
            'rounds'      => $g['rounds'],
            'correct_cnt' => $g['correct_count'],
            'best_streak' => $g['best_streak'],
            'mode'        => $g['mode'] ?? 'classic',
            'difficulty'  => $g['level'],
        ];
    }

    /** One scores row per game, updated after every answer: the leaderboard is live and a player who quits mid-game still ranks. */
    private function save(array &$g): void
    {
        $mode = $g['mode'] ?? 'classic';
        if (isset($g['score_id'])) {
            $this->db->prepare('UPDATE scores SET score = ?, rounds = ? WHERE id = ?')
                ->execute([$g['score'], $g['rounds'], $g['score_id']]);
            return;
        }
        $this->db->prepare('INSERT INTO scores (user_id, score, difficulty, mode, rounds) VALUES (?, ?, ?, ?, ?)')
            ->execute([$g['user'], $g['score'], $g['level'], $mode, $g['rounds']]);
        $g['score_id'] = (int) $this->db->lastInsertId();
    }

    public function leaderboard(?string $mode = null): array
    {
        $sql = '
            SELECT u.username, s.score, s.difficulty, s.mode, s.rounds
            FROM scores s JOIN users u ON u.id = s.user_id
            WHERE s.score > 0
        ';
        $params = [];
        if ($mode !== null && $mode !== '' && $mode !== 'all' && isset(self::MODES[$mode])) {
            $sql .= ' AND s.mode = ?';
            $params[] = $mode;
        }
        $sql .= ' ORDER BY s.score DESC, s.id LIMIT 10';
        $st = $this->db->prepare($sql);
        $st->execute($params);
        return $st->fetchAll();
    }

    public function userStats(int $userId): array
    {
        $st = $this->db->prepare('
            SELECT COALESCE(MAX(score), 0) AS best_score, COUNT(*) AS games_played
            FROM scores WHERE user_id = ? AND score > 0
        ');
        $st->execute([$userId]);
        $row = $st->fetch();
        return [
            'best_score'   => (int) ($row['best_score'] ?? 0),
            'games_played' => (int) ($row['games_played'] ?? 0),
        ];
    }
}
