<?php
declare(strict_types=1);

require_once __DIR__ . '/Config.php';

final class Database
{
    private static ?PDO $connection = null;

    public static function connection(): PDO
    {
        if (self::$connection instanceof PDO) return self::$connection;

        $host = Config::get('SUPABASE_DB_HOST');
        $port = Config::get('SUPABASE_DB_PORT', '5432');
        $name = Config::get('SUPABASE_DB_NAME', 'postgres');
        $user = Config::get('SUPABASE_DB_USER');
        $password = Config::get('SUPABASE_DB_PASSWORD');

        if (!$host || !$user || $password === null || $password === '') {
            throw new RuntimeException('Supabase database credentials are incomplete. Configure SUPABASE_DB_HOST, SUPABASE_DB_USER and SUPABASE_DB_PASSWORD.');
        }

        $sslMode = Config::get('SUPABASE_DB_SSLMODE', 'require');
        $dsn = sprintf('pgsql:host=%s;port=%s;dbname=%s;sslmode=%s', $host, $port, $name, $sslMode);

        self::$connection = new PDO($dsn, $user, $password, [
            PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
            PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
            PDO::ATTR_EMULATE_PREPARES => false,
        ]);

        return self::$connection;
    }
}
