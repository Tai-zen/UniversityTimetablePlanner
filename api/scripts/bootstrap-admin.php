<?php
declare(strict_types=1);

/**
 * Run once from the Render service shell after setting ADMIN_EMAIL,
 * ADMIN_PASSWORD, SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY.
 * Example: php api/scripts/bootstrap-admin.php
 */
require_once __DIR__ . '/../src/Config.php';
Config::load();

$email = strtolower(trim((string) Config::get('ADMIN_EMAIL', 'admin@planner.com')));
$password = (string) Config::get('ADMIN_PASSWORD', '');
$url = rtrim((string) Config::get('SUPABASE_URL', ''), '/');
$key = (string) Config::get('SUPABASE_SERVICE_ROLE_KEY', '');

if (!filter_var($email, FILTER_VALIDATE_EMAIL)) {
    fwrite(STDERR, "ADMIN_EMAIL is not a valid email address.\n");
    exit(1);
}
if (strlen($password) < 12) {
    fwrite(STDERR, "Set ADMIN_PASSWORD to a strong password of at least 12 characters.\n");
    exit(1);
}
if ($url === '' || $key === '') {
    fwrite(STDERR, "SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are required.\n");
    exit(1);
}

function adminRequest(string $url, string $key, string $method, array $payload): array
{
    $handle = curl_init($url);
    curl_setopt_array($handle, [
        CURLOPT_CUSTOMREQUEST => $method,
        CURLOPT_POSTFIELDS => json_encode($payload, JSON_THROW_ON_ERROR),
        CURLOPT_RETURNTRANSFER => true,
        CURLOPT_TIMEOUT => 30,
        CURLOPT_HTTPHEADER => [
            'apikey: ' . $key,
            'Authorization: Bearer ' . $key,
            'Content-Type: application/json',
        ],
    ]);
    $body = curl_exec($handle);
    $status = (int) curl_getinfo($handle, CURLINFO_RESPONSE_CODE);
    $error = curl_error($handle);
    curl_close($handle);
    if (!is_string($body) || $status < 200 || $status >= 300) {
        throw new RuntimeException('Supabase Admin API failed (HTTP ' . $status . '): ' . ($error ?: (string) $body));
    }
    $decoded = json_decode($body, true);
    return is_array($decoded) ? $decoded : [];
}

try {
    $page = 1;
    $existing = null;
    do {
        $handle = curl_init($url . '/auth/v1/admin/users?page=' . $page . '&per_page=100');
        curl_setopt_array($handle, [
            CURLOPT_RETURNTRANSFER => true,
            CURLOPT_TIMEOUT => 30,
            CURLOPT_HTTPHEADER => ['apikey: ' . $key, 'Authorization: Bearer ' . $key],
        ]);
        $body = curl_exec($handle);
        $status = (int) curl_getinfo($handle, CURLINFO_RESPONSE_CODE);
        $error = curl_error($handle);
        curl_close($handle);
        if (!is_string($body) || $status < 200 || $status >= 300) {
            throw new RuntimeException('Could not list Supabase users (HTTP ' . $status . '): ' . $error);
        }
        $batch = json_decode($body, true)['users'] ?? [];
        foreach ($batch as $user) {
            if (strtolower((string) ($user['email'] ?? '')) === $email) {
                $existing = $user;
                break;
            }
        }
        $page++;
    } while (!$existing && count($batch) === 100 && $page <= 100);

    $payload = [
        'email' => $email,
        'password' => $password,
        'email_confirm' => true,
        'app_metadata' => ['role' => 'admin'],
    ];
    if ($existing) {
        $user = adminRequest($url . '/auth/v1/admin/users/' . rawurlencode((string) $existing['id']), $key, 'PUT', $payload);
        fwrite(STDOUT, "Updated existing {$email} account and granted administrator access.\n");
    } else {
        $user = adminRequest($url . '/auth/v1/admin/users', $key, 'POST', $payload);
        fwrite(STDOUT, "Created {$email} and granted administrator access.\n");
    }
    fwrite(STDOUT, "Sign in through the app using ADMIN_EMAIL and ADMIN_PASSWORD.\n");
} catch (Throwable $error) {
    fwrite(STDERR, $error->getMessage() . "\n");
    exit(1);
}
