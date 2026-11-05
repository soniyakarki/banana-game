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

    /** @param Closure(): array{question: string, solution: int} $fetch source of puzzles (Banana::fetch) */
    public function __construct(private PDO $db, private Closure $fetch) {}

    public function start(int $userId, string $difficulty): array
    {
        if (!isset(self::LEVELS[$difficulty])) {
            throw new InvalidArgumentException('Unknown difficulty');
        }
        $_SESSION['game'] = [
            'user' => $userId, 'level' => $difficulty, 'lives' => self::LIVES,
            'score' => 0, 'rounds' => 0, 'question' => null, 'round' => null,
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
        if ($g['round'] === null) {
            $puzzle = ($this->fetch)();
            $g['question'] = $puzzle['question'];
            $g['round'] = ['solution' => $puzzle['solution'], 'started' => microtime(true)];
        }
        $time = self::LEVELS[$g['level']]['time'];
        return [
            'active'    => true,
            'question'  => $g['question'],
            'time'      => $time,
            'remaining' => round(max(0, $time - (microtime(true) - $g['round']['started'])), 2),
            'lives'     => $g['lives'],
            'score'     => $g['score'],
        ];
    }

    /** @param ?int $guess null means the player ran out of time */
    public function answer(?int $guess): array
    {
        if (empty($_SESSION['game']['round'])) {
            throw new InvalidArgumentException('No active question');
        }
        $g = &$_SESSION['game'];
        $cfg = self::LEVELS[$g['level']];
        $solution = $g['round']['solution'];
        $left = $cfg['time'] - (microtime(true) - $g['round']['started']);
        $g['round'] = null; // each question can be answered only once

        $correct = $guess === $solution && $left > -self::GRACE;
        $points = $correct ? (10 + max(0, (int) floor($left))) * $cfg['mult'] : 0;
        $g['score'] += $points;
        $g['rounds']++;
        if (!$correct) {
            $g['lives']--;
        }
        $this->save($g);

        $result = [
            'correct' => $correct, 'solution' => $solution, 'points' => $points,
            'score' => $g['score'], 'lives' => $g['lives'], 'over' => $g['lives'] <= 0,
        ];
        if ($result['over']) {
            unset($g, $_SESSION['game']);
        }
        return $result;
    }

    /** One scores row per game, updated after every answer: the leaderboard is live and a player who quits mid-game still ranks. */
    private function save(array &$g): void
    {
        if (isset($g['score_id'])) {
            $this->db->prepare('UPDATE scores SET score = ?, rounds = ? WHERE id = ?')
                ->execute([$g['score'], $g['rounds'], $g['score_id']]);
            return;
        }
        $this->db->prepare('INSERT INTO scores (user_id, score, difficulty, rounds) VALUES (?, ?, ?, ?)')
            ->execute([$g['user'], $g['score'], $g['level'], $g['rounds']]);
        $g['score_id'] = (int) $this->db->lastInsertId();
    }

    public function leaderboard(): array
    {
        return $this->db->query('
            SELECT u.username, s.score, s.difficulty
            FROM scores s JOIN users u ON u.id = s.user_id
            WHERE s.score > 0
            ORDER BY s.score DESC, s.id
            LIMIT 10
        ')->fetchAll();
    }
}
