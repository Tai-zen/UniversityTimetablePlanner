<?php
declare(strict_types=1);

require_once __DIR__ . '/../src/Config.php';
require_once __DIR__ . '/../src/Database.php';
require_once __DIR__ . '/../src/CurriculumRepository.php';
require_once __DIR__ . '/../src/PortalClient.php';
require_once __DIR__ . '/../src/CurriculumParser.php';
require_once __DIR__ . '/../src/CurriculumService.php';
require_once __DIR__ . '/../src/AcademicCalendarService.php';
require_once __DIR__ . '/../src/AdminService.php';
require_once __DIR__ . '/../src/TimetableImportRepository.php';
require_once __DIR__ . '/../src/TimetableDocumentExtractor.php';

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

header('Access-Control-Allow-Methods: GET, POST, PUT, DELETE, OPTIONS');
header('Access-Control-Allow-Headers: Content-Type, Authorization, X-Admin-Key');
header('Access-Control-Max-Age: 86400');

if (($_SERVER['REQUEST_METHOD'] ?? 'GET') === 'OPTIONS') {
    http_response_code(204);
    exit;
}

try {
    $method = $_SERVER['REQUEST_METHOD'] ?? 'GET';
    $path = parse_url($_SERVER['REQUEST_URI'] ?? '/', PHP_URL_PATH) ?: '/';

    if ($method === 'GET' && $path === '/api/health') {
        respond(200, ['status' => 'ok', 'service' => 'RUN curriculum API']);
    }

    $adminEndpoint = str_starts_with($path, '/api/admin/');
    $calendarWriteEndpoint = $method === 'POST' && $path === '/api/academic-calendar/events';
    $studentEndpoint =
        ($method === 'GET' && in_array($path, ['/api/curriculum/options', '/api/timetable', '/api/academic-calendar'], true))
        || ($method === 'POST' && in_array($path, ['/api/curriculum', '/api/timetable/import', '/api/timetable/edit', '/api/academic-calendar/events'], true))
        || ($method === 'DELETE' && $path === '/api/timetable');

    $authenticatedUserId = ($studentEndpoint || $adminEndpoint) ? requireSupabaseUser() : null;
    if ($adminEndpoint) requireSupabaseAdmin();

    $body = json_decode(file_get_contents('php://input') ?: '{}', true);
    if (!is_array($body)) $body = [];
    $db = Database::connection();
    $adminService = new AdminService($db);

    if ($method === 'GET' && $path === '/api/academic-calendar') {
        $events = $adminService->events();
        if (!$events) {
            $live = (new AcademicCalendarService())->fetch();
            foreach (($live['events'] ?? []) as $event) {
                $adminService->addEvent(['title'=>$event['title'],'startsAt'=>$event['startsAt'],'endsAt'=>$event['endsAt'] ?? null,'eventType'=>$event['eventType'] ?? 'academic','semester'=>$event['semester'] ?? null], (string)$authenticatedUserId, 'portal');
            }
            $events = $adminService->events();
        }
        respond(200, ['events'=>$events,'updatedAt'=>gmdate(DATE_ATOM),'source'=>'database','stale'=>false]);
    }

    if ($method === 'POST' && $path === '/api/academic-calendar/events') {
        $event=$adminService->addEvent($body,(string)$authenticatedUserId,'user');
        respond(201,['event'=>$event,'message'=>'Your calendar event has been added.']);
    }
    if ($method === 'GET' && $path === '/api/admin/users') {
        $users=$adminService->users();
        $activeAfter=time()-30*86400;
        $active=array_values(array_filter($users,static fn(array $u):bool=>!empty($u['lastSignInAt'])&&strtotime((string)$u['lastSignInAt']) >= $activeAfter&&!$u['bannedUntil']));
        respond(200,['users'=>$users,'registeredCount'=>count($users),'activeCount'=>count($active)]);
    }
    if ($method === 'POST' && preg_match('#^/api/admin/users/([0-9a-f-]+)/status$#i',$path,$match)) {
        $target=$match[1]; if($target===(string)$authenticatedUserId) respond(400,['error'=>'You cannot suspend your own administrator account.']);
        $adminService->setUserBan($target,($body['active']??true)===false);
        respond(200,['message'=>'User status updated.']);
    }
    if ($adminEndpoint && $method === 'GET' && $path === '/api/admin/calendar/events') {
        respond(200,['events'=>$adminService->events()]);
    }
    if ($adminEndpoint && $method === 'PUT' && preg_match('#^/api/admin/calendar/events/([0-9a-f-]+)$#i',$path,$match)) {
        if(!$adminService->updateAdminEvent($match[1],$body)) respond(404,['error'=>'Admin-owned event not found.']);
        respond(200,['message'=>'Calendar event updated.']);
    }
    if ($adminEndpoint && $method === 'DELETE' && preg_match('#^/api/admin/calendar/events/([0-9a-f-]+)$#i',$path,$match)) {
        if(!$adminService->deleteAdminEvent($match[1])) respond(404,['error'=>'Admin-owned event not found.']);
        respond(200,['message'=>'Calendar event deleted.']);
    }

    $repository = new CurriculumRepository($db);
    $service = new CurriculumService($repository, new PortalClient(), new CurriculumParser());
    $timetableRepository = new TimetableImportRepository($db);
    if ($method === 'POST' && $path === '/api/admin/calendar/events') {
        $event = $adminService->addEvent($body, (string)$authenticatedUserId, 'admin');
        respond(201, ['event'=>$event,'message'=>'Shared calendar event created.']);
    }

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
            respond(502, $result + ['error' => 'Refresh failed; the previous database curriculum was retained.']);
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

    if ($method === 'GET' && $path === '/api/timetable') {
        $type = $_GET['type'] ?? '';
        if (!in_array($type, ['class', 'exam'], true)) {
            respond(400, ['error' => 'Timetable type must be class or exam.']);
        }
        respond(200, ['import' => $timetableRepository->getLatest((string) $authenticatedUserId, $type)]);
    }

    if ($method === 'DELETE' && $path === '/api/timetable') {
        $type = $_GET['type'] ?? '';
        if (!in_array($type, ['class', 'exam'], true)) {
            respond(400, ['error' => 'Timetable type must be class or exam.']);
        }
        $timetableRepository->delete((string) $authenticatedUserId, $type);
        respond(200, ['message' => 'The timetable has been deleted.']);
    }

    if ($method === 'POST' && $path === '/api/timetable/edit') {
        $type = $body['type'] ?? '';
        $entries = $body['entries'] ?? null;
        $extractedText = $body['extractedText'] ?? '';
        if (!in_array($type, ['class', 'exam'], true) || !is_array($entries) || !is_string($extractedText)) {
            respond(400, ['error' => 'A timetable type, edited text and timetable entries are required.']);
        }

        $existing = $timetableRepository->getLatest((string) $authenticatedUserId, $type);
        if (!$existing) respond(404, ['error' => 'Upload a timetable before editing it.']);

        $selectedLookup = array_fill_keys(
            $timetableRepository->getSelectedCourseCodes((string) $authenticatedUserId),
            true
        );
        $selectedLookup = array_fill_keys(array_map(
            static fn(string $code): string => strtoupper((string) preg_replace('/[^A-Z0-9]/i', '', $code)),
            $timetableRepository->getSelectedCourseCodes((string) $authenticatedUserId)
        ), true);
        $cleanEntries = [];
        foreach ($entries as $entry) {
            if (!is_array($entry)) continue;
            $code = strtoupper((string) preg_replace('/[^A-Z0-9]/i', '', (string) ($entry['code'] ?? '')));
            if ($code === '' || !isset($selectedLookup[$code])) continue;
            $cleanEntries[] = [
                'code' => trim((string) ($entry['code'] ?? '')),
                'title' => trim((string) ($entry['title'] ?? '')),
                'day' => trim((string) ($entry['day'] ?? '')),
                'date' => trim((string) ($entry['date'] ?? '')),
                'startTime' => trim((string) ($entry['startTime'] ?? '')),
                'endTime' => trim((string) ($entry['endTime'] ?? '')),
                'venue' => trim((string) ($entry['venue'] ?? '')),
                'rawLine' => trim((string) ($entry['rawLine'] ?? '')),
            ];
        }
        if (!$cleanEntries) {
            respond(400, ['error' => 'At least one edited row must match a course saved in your current semester.']);
        }

        $saved = $timetableRepository->save(
            (string) $authenticatedUserId,
            $type,
            $existing['fileName'],
            $extractedText,
            $cleanEntries
        );
        respond(200, ['import' => $saved, 'message' => 'Your timetable edits have been saved.']);
    }

    if ($method === 'POST' && $path === '/api/timetable/import') {
        $type = $_POST['type'] ?? '';
        if (!in_array($type, ['class', 'exam'], true)) {
            respond(400, ['error' => 'Timetable type must be class or exam.']);
        }
        if (!isset($_FILES['file']) || !is_array($_FILES['file'])) {
            respond(400, ['error' => 'Choose a timetable document to upload.']);
        }

        $extracted = (new TimetableDocumentExtractor())->extract($_FILES['file']);

        // Only keep rows for courses on this student's saved semester selection.
        $selectedCodes = $timetableRepository->getSelectedCourseCodes((string) $authenticatedUserId);
        if (!$selectedCodes) {
            respond(400, ['error' => 'No saved courses were found for your current semester. Save your course selection before uploading a timetable.']);
        }

        // Normalize saved codes exactly as extracted codes are normalized below.
        // Saved course codes commonly contain spaces (e.g. "CSC 301"), while
        // extracted codes are compared without spaces (e.g. "CSC301").
        $selectedLookup = array_fill_keys(array_map(
            static fn(string $code): string => strtoupper((string) preg_replace('/[^A-Z0-9]/i', '', $code)),
            $selectedCodes
        ), true);
        $matchedEntries = array_values(array_filter(
            $extracted['entries'],
            static function (array $entry) use ($selectedLookup): bool {
                $normalized = strtoupper((string) preg_replace('/[^A-Z0-9]/i', '', (string) ($entry['code'] ?? '')));
                return $normalized !== '' && isset($selectedLookup[$normalized]);
            }
        ));

        if (!$matchedEntries) {
            respond(400, [
                'error' => 'No courses in this document match the courses saved in your current semester. Check your course selection or upload the correct timetable.'
            ]);
        }

        $saved = $timetableRepository->save(
            (string) $authenticatedUserId,
            $type,
            $extracted['fileName'],
            $extracted['extractedText'],
            $matchedEntries
        );
        $ignored = count($extracted['entries']) - count($matchedEntries);
        respond(200, [
            'import' => $saved,
            'message' => 'Only your saved courses were extracted and saved to your account.',
            'matchedCourses' => count($matchedEntries),
            'ignoredRows' => $ignored,
        ]);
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
 * Verify the bearer token with Supabase Auth and return its authenticated user ID.
 */
function requireSupabaseUser(): string
{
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
        respond(401, ['error' => 'Please sign in to access this resource.']);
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
        if ($curlError !== '') error_log('Supabase Auth verification failed: ' . $curlError);
        respond(401, ['error' => 'Your session is invalid or has expired. Please sign in again.']);
    }

    $user = json_decode($response, true);
    if (!is_array($user) || !isset($user['id']) || !is_string($user['id'])) {
        respond(401, ['error' => 'Supabase did not return a valid signed-in user.']);
    }
    return $user['id'];
}


/** Verify an authenticated Supabase user has a server-controlled admin role. */
function requireSupabaseAdmin(): void
{
    $authorization = $_SERVER['HTTP_AUTHORIZATION'] ?? $_SERVER['REDIRECT_HTTP_AUTHORIZATION'] ?? '';
    if ($authorization === '' && function_exists('getallheaders')) {
        foreach (getallheaders() as $name => $value) if (strcasecmp($name, 'Authorization') === 0) { $authorization = $value; break; }
    }
    if (!preg_match('/^Bearer\\s+(.+)$/i', trim($authorization), $matches)) respond(401, ['error'=>'Please sign in.']);
    $url=rtrim(Config::get('SUPABASE_URL','') ?? '','/'); $key=Config::get('SUPABASE_PUBLISHABLE_KEY','') ?? '';
    $h=curl_init($url.'/auth/v1/user');
    curl_setopt_array($h,[CURLOPT_RETURNTRANSFER=>true,CURLOPT_TIMEOUT=>15,CURLOPT_HTTPHEADER=>['apikey: '.$key,'Authorization: Bearer '.$matches[1]]]);
    $body=curl_exec($h); $status=(int)curl_getinfo($h,CURLINFO_RESPONSE_CODE); curl_close($h);
    $user=is_string($body)?json_decode($body,true):null;
    $configuredAdminEmail = strtolower(trim((string) Config::get('ADMIN_EMAIL', 'admin@planner.com')));\n    if($status!==200||!is_array($user)||($user['app_metadata']['role']??'')!=='admin'||strtolower((string)($user['email']??''))!==$configuredAdminEmail) respond(403,['error'=>'Administrator access required.']);
}
