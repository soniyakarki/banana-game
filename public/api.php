<?php
declare(strict_types=1);

require __DIR__ . '/../src/Db.php';
require __DIR__ . '/../src/Banana.php';
require __DIR__ . '/../src/Auth.php';
require __DIR__ . '/../src/Game.php';

/** Single JSON endpoint: api.php?action=<name>. Thin router, all rules live in src/. */
function out(array $data, int $code = 200): never
{
    http_response_code($code);
    header('Content-Type: application/json');
    echo json_encode($data);
    exit;
}

session_set_cookie_params(['httponly' => true, 'samesite' => 'Lax']);
session_start();

$action = $_GET['action'] ?? '';
$isPost = $_SERVER['REQUEST_METHOD'] === 'POST';
$in = [];
if ($isPost) {
    // JSON-only POSTs: a cross-site <form> cannot send this content type, which blocks CSRF
    if (!str_contains($_SERVER['CONTENT_TYPE'] ?? '', 'application/json')) {
        out(['error' => 'Expected application/json'], 415);
    }
    $decoded = json_decode(file_get_contents('php://input'), true);
    $in = is_array($decoded) ? $decoded : [];
}
$str = fn(string $key): string => is_string($in[$key] ?? null) ? $in[$key] : '';
if ($action === 'logout') {
    session_destroy();
    out(['user' => null]);
}

$posts = ['register', 'login', 'logout', 'game_start', 'game_answer', 'game_quit'];
$needsLogin = ['game_start', 'game_state', 'game_answer', 'game_quit', 'stats'];
if (in_array($action, $posts, true) !== $isPost && $action !== '') {
    out(['error' => 'Wrong HTTP method'], 405);
}
$uid = $_SESSION['uid'] ?? null;
if (in_array($action, $needsLogin, true) && $uid === null) {
    out(['error' => 'Please log in'], 401);
}

try {
    $db = Db::connect(__DIR__ . '/../storage/game.sqlite');
    $auth = new Auth($db);
    $game = new Game($db, Banana::fetch(...));
    $signIn = function (int $id, string $name): never {
        session_regenerate_id(true); // new session id on login prevents session fixation
        $_SESSION['uid'] = $id;
        $_SESSION['name'] = $name;
        out(['user' => $name]);
    };
    $name = $str('username');

    match ($action) {
        'me'          => out(['user' => $_SESSION['name'] ?? null]),
        'register'    => $signIn($auth->register($name, $str('password')), $name),
        'login'       => $signIn($auth->login($name, $str('password')), $name),
        'leaderboard' => out($game->leaderboard(is_string($_GET['mode'] ?? null) ? $_GET['mode'] : null)),
        'stats'       => out($game->userStats((int) $uid)),
        'game_start'  => out($game->start((int) $uid, $str('difficulty'), $str('mode') ?: 'classic')),
        'game_state'  => out($game->current()),
        'game_answer' => out($game->answer(is_int($in['guess'] ?? null) ? $in['guess'] : null)),
        'game_quit'   => out($game->quit()),
        default       => out(['error' => 'Unknown action'], 404),
    };
} catch (InvalidArgumentException $e) {
    out(['error' => $e->getMessage()], 422);
} catch (RuntimeException $e) {
    out(['error' => $e->getMessage()], 502); // Banana API down
} catch (Throwable $e) {
    error_log((string) $e);
    out(['error' => 'Server error'], 500);
}
