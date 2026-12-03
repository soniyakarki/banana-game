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
check($board[0]['mode'] === 'classic', 'classic mode is recorded on leaderboard');

// sudden death mode (1 life, 1.5x bonus)
$sd = $game->start($uid, 'easy', 'sudden');
check($sd['lives'] === 1 && $sd['mode'] === 'sudden', 'sudden death starts with 1 life');
$r = $game->answer(9);
check($r['over'] && $r['solution'] === 5 && !$r['correct'], 'sudden death ends on first wrong answer and returns solution');

// blitz mode (60s total, unlimited lives, -5s penalty)
$bl = $game->start($uid, 'easy', 'blitz');
check($bl['lives'] === null && $bl['time'] === 60 && $bl['mode'] === 'blitz', 'blitz mode has 60s clock and unlimited lives');
$r = $game->answer(5);
check($r['correct'] && $r['points'] >= 10 && $r['streak'] === 1, 'blitz correct answer scores and builds streak');
$game->current();
$r = $game->answer(1);
check(!$r['correct'] && $r['penalty'] === 5 && $r['solution'] === 5 && !$r['over'], 'blitz wrong answer applies 5s penalty without ending game');
$q = $game->quit();
check($q['over'] && !isset($_SESSION['game']), 'quit ends active game cleanly');

// zen mode (untimed, unranked)
$zen = $game->start($uid, 'hard', 'zen');
check(!$zen['timed'] && $zen['lives'] === null && $zen['mode'] === 'zen', 'zen mode is untimed with unlimited lives');
$r = $game->answer(5);
check($r['correct'] && $r['points'] === 30, 'zen mode gives practice points in-session');
$game->quit();
check(count($game->leaderboard('zen')) === 0, 'zen practice scores do not pollute ranked leaderboard');
check(count($game->leaderboard('blitz')) === 1, 'leaderboard filters cleanly by mode');

$stats = $game->userStats($uid);
check($stats['best_score'] >= $earned && $stats['games_played'] === 2, 'userStats tracks best score and ranked games played');

// time rush mode (+4s bonus on solve, -4s penalty on miss)
$rush = $game->start($uid, 'easy', 'rush');
check($rush['time'] === 30 && $rush['mode'] === 'rush', 'time rush starts with 30s clock');
$r = $game->answer(5);
check($r['correct'] && $r['time_delta'] === 4 && $r['remaining'] > 30, 'time rush adds +4s on correct answer');
$game->current();
$r = $game->answer(0);
check(!$r['correct'] && $r['time_delta'] === -4 && $r['penalty'] === 4, 'time rush deducts 4s on wrong answer');
$game->quit();

// combo survival mode (2 lives, escalating streak multiplier)
$surv = $game->start($uid, 'easy', 'survival');
check($surv['lives'] === 2 && $surv['mode'] === 'survival', 'combo survival starts with 2 lives');
$r1 = $game->answer(5);
$game->current();
$r2 = $game->answer(5);
check($r2['streak'] === 2 && $r2['points'] > $r1['points'], 'combo survival scales points with consecutive streak');
$game->quit();

echo "\nAll checks passed\n";
