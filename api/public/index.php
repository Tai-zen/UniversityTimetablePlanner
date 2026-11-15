<?php
declare(strict_types=1);

require_once __DIR__ . '/../src/Config.php';
require_once __DIR__ . '/../src/Database.php';
require_once __DIR__ . '/../src/CurriculumRepository.php';
require_once __DIR__ . '/../src/PortalClient.php';
require_once __DIR__ . '/../src/CurriculumParser.php';
require_once __DIR__ . '/../src/CurriculumService.php';

Config::load();

function respond(int $status, array $payload): never
{
    http_response_code($status);
    header('Content-Type: application/json; charset=utf-8');
    echo json_encode($payload, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE);
    exit;
}

$origin = $_SERVER['HTTP_ORIGIN'] ?? '';
$allowedOrigins = array_values(array_filter(array_map('trim', explode(',', Config::get('FRONTEND_ORIGIN', 'http://localhost:8443') ?? ''))));

if ($origin !== '') {
    if (!in_array($origin, $allowedOrigins, true)) {
        respond(403, ['error' => 'This origin is not allowed by the API CORS policy.']);
    }
    header('Access-Control-Allow-Origin: ' . $origin);
    header('Vary: Origin');
}

header('Access-Control-Allow-Methods: GET, POST, OPTIONS');
header('Access-Control-Allow-Headers: Content-Type, Authorization, X-Admin-Key');
header('Access-Control-Max-Age: 86400');

if (($_SERVER['REQUEST_METHOD'] ?? 'GET') === 'OPTIONS') {
    http_response_code(204);
    exit;
}

try {
    $method = $_SERVER['REQUEST_METHOD'] ?? 'GET';
    $path = parse_url($_SERVER['REQUEST_URI'] ?? '/', PHP_URL_PATH) ?: '/';

    // Keep the health endpoint available even before database credentials are configured.
    if ($method === 'GET' && $path === '/api/health') {
        respond(200, ['status' => 'ok', 'service' => 'RUN curriculum API']);
    }

    // Student-facing curriculum endpoints require a valid Supabase Auth access token.
    if (($method === 'GET' && $path === '/api/curriculum/options') || ($method === 'POST' && $path === '/api/curriculum')) {
        requireSupabaseUser();
    }

    $repository = new CurriculumRepository(Database::connection());
    $service = new CurriculumService($repository, new PortalClient(), new CurriculumParser());
    $body = json_decode(file_get_contents('php://input') ?: '{}', true);
    if (!is_array($body)) $body = [];

    if ($method === 'GET' && $path === '/api/curriculum/options') {
        respond(200, $service->getOptions());
    }

    if ($method === 'POST' && ($path === '/api/curriculum' || $path === '/api/curriculum/refresh')) {
        $programme = $body['programme'] ?? null;
        $level = $body['level'] ?? null;
        if (!is_string($programme) || !is_string($level) || trim($programme) === '' || trim($level) === '') {
            respond(400, ['error' => 'programme and level are required.']);
        }
        if (!preg_match('/^(100|200|300|400|500|600)$/', $level)) {
            respond(400, ['error' => 'Level must be exactly 100, 200, 300, 400, 500 or 600.']);
        }

        $isRefresh = $path === '/api/curriculum/refresh';
        if ($isRefresh) requireAdminKey();

        $service->validateSelection($programme, $level);
        $result = $service->getCurriculum($programme, $level, $isRefresh);
        if ($isRefresh && ($result['stale'] ?? false)) {
            respond(502, $result + ['error' => 'Refresh failed; the previous cached curriculum was retained.']);
        }
        respond(200, $result);
    }

    if ($method === 'POST' && $path === '/api/curriculum/refresh-options') {
        requireAdminKey();
        $result = $service->getOptions(true);
        if ($result['stale'] ?? false) respond(502, $result + ['error' => 'Programme options refresh failed.']);
        respond(200, $result);
    }

    if ($method === 'GET' && $path === '/api/curriculum/logs') {
        requireAdminKey();
        respond(200, ['logs' => $repository->recentLogs()]);
    }

    respond(404, ['error' => 'API route not found.']);
} catch (InvalidArgumentException $error) {
    respond(400, ['error' => $error->getMessage()]);
} catch (Throwable $error) {
    error_log('Curriculum API error: ' . $error->getMessage());
    if ($error->getCode() === 502) {
        respond(502, ['error' => $error->getMessage()]);
    }
    respond(500, ['error' => 'An unexpected API error occurred. Check the server logs for details.']);
}

function requireAdminKey(): void
{
    $expected = Config::get('ADMIN_API_KEY', '') ?? '';
    $provided = $_SERVER['HTTP_X_ADMIN_KEY'] ?? '';
    if ($expected === '' || !hash_equals($expected, $provided)) {
        respond(401, ['error' => 'Administrator authentication required.']);
    }
}

/**
 * Verify the bearer token with Supabase Auth. The publishable key is public
 * project configuration; the user's access token is what proves identity.
 */
function requireSupabaseUser(): void
{
    // Apache/Render may expose Authorization under a redirected server variable
    // instead of HTTP_AUTHORIZATION. Check the common locations before rejecting.
    $authorization =
        $_SERVER['HTTP_AUTHORIZATION']
        ?? $_SERVER['REDIRECT_HTTP_AUTHORIZATION']
        ?? '';

    if ($authorization === '' && function_exists('getallheaders')) {
        foreach (getallheaders() as $name => $value) {
            if (strcasecmp($name, 'Authorization') === 0) {
                $authorization = $value;
                break;
            }
        }
    }

    if (!preg_match('/^Bearer\s+(.+)$/i', trim($authorization), $matches)) {
        respond(401, ['error' => 'Please sign in to access the curriculum.']);
    }

    $baseUrl = rtrim(Config::get('SUPABASE_URL', '') ?? '', '/');
    $publishableKey = Config::get('SUPABASE_PUBLISHABLE_KEY', '') ?? '';
    if ($baseUrl === '' || $publishableKey === '') {
        error_log('Supabase Auth verification is not configured on the API server.');
        respond(503, ['error' => 'Authentication service is not configured.']);
    }

    $handle = curl_init($baseUrl . '/auth/v1/user');
    curl_setopt_array($handle, [
        CURLOPT_RETURNTRANSFER => true,
        CURLOPT_CONNECTTIMEOUT => 8,
        CURLOPT_TIMEOUT => 12,
        CURLOPT_HTTPHEADER => [
            'apikey: ' . $publishableKey,
            'Authorization: Bearer ' . trim($matches[1]),
            'Accept: application/json',
        ],
    ]);

    $response = curl_exec($handle);
    $status = (int) curl_getinfo($handle, CURLINFO_RESPONSE_CODE);
    $curlError = curl_error($handle);
    curl_close($handle);

    if ($response === false || $status !== 200) {
        if ($curlError !== '') {
            error_log('Supabase Auth verification failed: ' . $curlError);
        }

        respond(401, [
            'error' => 'Your session is invalid or has expired. Please sign in again.'
        ]);
    }
}
