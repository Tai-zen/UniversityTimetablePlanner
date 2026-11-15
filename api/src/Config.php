<?php
declare(strict_types=1);

final class Config
{
    private static bool $loaded = false;

    public static function load(): void
    {
        if (self::$loaded) return;
        self::$loaded = true;

        $envFile = dirname(__DIR__, 2) . '/.env';
        if (is_file($envFile)) {
            $values = parse_ini_file($envFile, false, INI_SCANNER_RAW) ?: [];
            foreach ($values as $key => $value) {
                if (getenv((string) $key) === false) {
                    putenv($key . '=' . $value);
                    $_ENV[$key] = $value;
                }
            }
        }
    }

    public static function get(string $key, ?string $default = null): ?string
    {
        self::load();
        $value = getenv($key);
        return $value === false ? $default : (string) $value;
    }

    public static function int(string $key, int $default): int
    {
        $value = self::get($key);
        return $value !== null && is_numeric($value) ? (int) $value : $default;
    }
}
