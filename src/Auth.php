<?php
declare(strict_types=1);

/** Registration and login. Validation failures throw InvalidArgumentException (shown to the player). */
final class Auth
{
    public function __construct(private PDO $db) {}

    public function register(string $username, string $password): int
    {
        if (!preg_match('/^[A-Za-z0-9_]{3,20}$/', $username)) {
            throw new InvalidArgumentException('Username must be 3-20 letters, digits or underscores');
        }
        if (strlen($password) < 6 || strlen($password) > 72) { // 72 = bcrypt limit
            throw new InvalidArgumentException('Password must be 6-72 characters');
        }
        try {
            $this->db->prepare('INSERT INTO users (username, password_hash) VALUES (?, ?)')
                ->execute([$username, password_hash($password, PASSWORD_DEFAULT)]);
        } catch (PDOException $e) {
            if ($e->getCode() === '23000') { // UNIQUE constraint
                throw new InvalidArgumentException('Username already taken');
            }
            throw $e;
        }
        return (int) $this->db->lastInsertId();
    }

    public function login(string $username, string $password): int
    {
        $st = $this->db->prepare('SELECT id, password_hash FROM users WHERE username = ?');
        $st->execute([$username]);
        $user = $st->fetch();
        // ponytail: unknown-user path skips password_verify (timing leak), add a dummy hash check if it matters
        if (!$user || !password_verify($password, $user['password_hash'])) {
            throw new InvalidArgumentException('Invalid username or password');
        }
        return (int) $user['id'];
    }
}
