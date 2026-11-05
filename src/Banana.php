<?php
declare(strict_types=1);

/** Client for Marc Conrad's Banana API (interoperability layer: JSON over HTTPS). */
final class Banana
{
    private const URL = 'https://marcconrad.com/uob/banana/api.php?out=json';

    /** @return array{question: string, solution: int} image URL + the missing digit (0-9) */
    public static function fetch(): array
    {
        $ctx = stream_context_create(['http' => ['timeout' => 8]]);
        $raw = @file_get_contents(self::URL, false, $ctx);
        $data = $raw === false ? null : json_decode($raw, true);

        if (!is_array($data)
            || !isset($data['question'], $data['solution'])
            || !str_starts_with((string) $data['question'], 'https://')
        ) {
            throw new RuntimeException('Banana API is unavailable, please try again');
        }
        return ['question' => (string) $data['question'], 'solution' => (int) $data['solution']];
    }
}
