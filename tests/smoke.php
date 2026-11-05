<?php
declare(strict_types=1);

// Run: php tests/smoke.php  (no network: puzzles come from a fake source, DB is in memory)
foreach (['Db', 'Banana', 'Auth', 'Game'] as $c) {
    require __DIR__ . "/../src/$c.php";
}

function check(bool $ok, string $what): void
{
    echo ($ok ? 'PASS' : 'FAIL') . "  $what\n";
    if (!$ok) {
        exit(1);
    }
}

function throws(callable $f): bool
{
    try {
        $f();
    } catch (InvalidArgumentException) {
        return true;
    }
    return false;
}

$db = Db::connect(':memory:');
$auth = new Auth($db);
$game = new Game($db, fn() => ['question' => 'https://example.test/p.png', 'solution' => 5]);
$_SESSION = [];

// auth
$uid = $auth->register('tester', 'secret1');
check($auth->login('tester', 'secret1') === $uid, 'login with correct password');
check(throws(fn() => $auth->login('tester', 'wrong')), 'login with wrong password is rejected');
check(throws(fn() => $auth->register('tester', 'secret1')), 'duplicate username is rejected');
check(throws(fn() => $auth->register('x', 'secret1')), 'short username is rejected');

// game
check(throws(fn() => $game->start($uid, 'nightmare')), 'unknown difficulty is rejected');
$round = $game->start($uid, 'medium');
check(!isset($round['solution']), 'solution is never sent to the client');
check($round['lives'] === 3 && $round['time'] === 20, 'new game has 3 lives and the medium time limit');

$r = $game->answer(5);
$earned = $r['score'];
check($r['correct'] && $r['points'] >= 20 && $r['points'] <= 60, 'correct answer scores (10 + seconds left) x2');
check(throws(fn() => $game->answer(5)), 'a question cannot be answered twice');

$board = $game->leaderboard();
check(count($board) === 1 && $board[0]['score'] === $earned, 'score is on the leaderboard mid-game, before game over');

$game->current();
$r = $game->answer(9);
check(!$r['correct'] && $r['lives'] === 2 && $r['score'] === $earned, 'wrong answer costs a life and keeps the score');

$game->current();
$_SESSION['game']['round']['started'] -= 100; // pretend the timer expired long ago
$r = $game->answer(5);
check(!$r['correct'] && $r['lives'] === 1, 'right digit after the time limit still counts as wrong');

$game->current();
$r = $game->answer(null);
check($r['over'] && !isset($_SESSION['game']), 'third miss ends the game and clears the session state');

$board = $game->leaderboard();
check(count($board) === 1 && $board[0]['username'] === 'tester' && $board[0]['score'] === $earned, 'one row per game, not one per answer');

echo "\nAll checks passed\n";
