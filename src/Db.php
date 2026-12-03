<?php
declare(strict_types=1);

/** Opens the SQLite database and creates the tables on first run. */
final class Db
{
    public static function connect(string $path): PDO
    {
        if ($path !== ':memory:') {
            @mkdir(dirname($path), 0775, true);
        }
        $db = new PDO("sqlite:$path", null, null, [
            PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
            PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
        ]);
        $db->exec("
            CREATE TABLE IF NOT EXISTS users (
                id            INTEGER PRIMARY KEY AUTOINCREMENT,
                username      TEXT NOT NULL UNIQUE,
                password_hash TEXT NOT NULL,
                created_at    TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
            );
            CREATE TABLE IF NOT EXISTS scores (
                id         INTEGER PRIMARY KEY AUTOINCREMENT,
                user_id    INTEGER NOT NULL REFERENCES users(id),
                score      INTEGER NOT NULL,
                difficulty TEXT NOT NULL,
                mode       TEXT NOT NULL DEFAULT 'classic',
                rounds     INTEGER NOT NULL,
                created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
            );
        ");
        $cols = array_column($db->query('PRAGMA table_info(scores)')->fetchAll(), 'name');
        if (!in_array('mode', $cols, true)) {
            $db->exec("ALTER TABLE scores ADD COLUMN mode TEXT NOT NULL DEFAULT 'classic'");
        }
        return $db;
    }
}
