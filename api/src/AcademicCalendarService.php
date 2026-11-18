<?php
declare(strict_types=1);

final class AcademicCalendarService
{
    private const URL = 'https://run.edu.ng/academic-calendar/';
    public function fetch(): array
    {
        try {
            $html = $this->request(self::URL, ['Accept: text/html,application/xhtml+xml']);
        } catch (RuntimeException $error) {
            // Keep TLS verification enabled. If the university host serves an
            // incomplete intermediate chain, retry the same live official page
            // through the HTTPS reader gateway. No calendar dates are bundled.
            $message = strtolower($error->getMessage());
            if (!str_contains($message, 'certificate') && !str_contains($message, 'issuer')) {
                throw $error;
            }
            $markdown = $this->request('https://r.jina.ai/' . self::URL, [
                'Accept: text/plain',
                'X-Return-Format: markdown',
            ]);
            $html = $this->markdownTableToHtml($markdown);
        }

        $previous = libxml_use_internal_errors(true);
        $dom = new DOMDocument();
        $loaded = $dom->loadHTML('<?xml encoding="utf-8" ?>' . $html);
        libxml_clear_errors();
        libxml_use_internal_errors($previous);
        if (!$loaded) throw new RuntimeException('The university academic calendar page could not be read.');

        $xpath = new DOMXPath($dom);
        $semester = 'FIRST SEMESTER';
        $events = [];
        foreach ($xpath->query('//h1|//h2|//h3|//h4|//h5|//tr') as $node) {
            $tag = strtolower($node->nodeName);
            $text = trim(preg_replace('/\\s+/u', ' ', $node->textContent ?? '') ?? '');
            if ($text === '') continue;
            if (str_contains(strtoupper($text), 'FIRST SEMESTER')) { $semester = 'FIRST SEMESTER'; continue; }
            if (str_contains(strtoupper($text), 'SECOND SEMESTER')) { $semester = 'SECOND SEMESTER'; continue; }
            if ($tag !== 'tr') continue;

            $cells = [];
            foreach ($xpath->query('./th|./td', $node) as $cell) {
                $cells[] = trim(preg_replace('/\\s+/u', ' ', $cell->textContent ?? '') ?? '');
            }
            if (count($cells) < 2) continue;
            $dateText = $cells[count($cells) - 1];
            $title = implode(' ', array_slice($cells, 1, -1));
            if ($title === '') $title = $cells[0];
            if (strtoupper($title) === 'ITEM' || strtoupper($dateText) === 'DATE') continue;
            $range = $this->parseDateRange($dateText);
            if ($range === null) continue;

            $events[] = [
                'id' => strtolower($semester) . '-' . count($events) . '-' . substr(hash('sha256', $title . $dateText), 0, 8),
                'title' => $title,
                'semester' => $semester,
                'dateLabel' => $dateText,
                'startsAt' => $range['start'],
                'endsAt' => $range['end'],
                'eventType' => $this->eventType($title),
            ];
        }

        if (count($events) < 10) {
            throw new RuntimeException('The university calendar page did not contain enough recognizable event rows. The previous calendar view should be retained.');
        }

        return [
            'events' => $events,
            'updatedAt' => gmdate(DATE_ATOM),
            'source' => 'portal',
            'stale' => false,
            'sourceUrl' => self::URL,
        ];
    }

    private function request(string $url, array $headers): string
    {
        $handle = curl_init($url);
        curl_setopt_array($handle, [
            CURLOPT_RETURNTRANSFER => true,
            CURLOPT_FOLLOWLOCATION => true,
            CURLOPT_MAXREDIRS => 5,
            CURLOPT_CONNECTTIMEOUT => 12,
            CURLOPT_TIMEOUT => 35,
            CURLOPT_USERAGENT => 'RedeemersUniversityTimetablePlanner/1.0 (academic calendar lookup)',
            CURLOPT_HTTPHEADER => $headers,
            CURLOPT_SSL_VERIFYPEER => true,
            CURLOPT_SSL_VERIFYHOST => 2,
        ]);

        $caBundle = getenv('CURL_CA_BUNDLE') ?: (getenv('SSL_CERT_FILE') ?: '');
        if ($caBundle !== '' && is_file($caBundle) && is_readable($caBundle)) {
            curl_setopt($handle, CURLOPT_CAINFO, $caBundle);
        }
        $caDirectory = getenv('SSL_CERT_DIR') ?: '/etc/ssl/certs';
        if (is_dir($caDirectory) && is_readable($caDirectory)) {
            curl_setopt($handle, CURLOPT_CAPATH, $caDirectory);
        }

        $body = curl_exec($handle);
        $status = (int) curl_getinfo($handle, CURLINFO_RESPONSE_CODE);
        $error = curl_error($handle);
        curl_close($handle);
        if (!is_string($body) || $body === '' || $status < 200 || $status >= 300) {
            throw new RuntimeException($error !== '' ? $error : 'The university academic calendar could not be retrieved (HTTP ' . $status . ').');
        }
        return $body;
    }

    private function markdownTableToHtml(string $markdown): string
    {
        $parts = [];
        $rowCount = 0;
        foreach (preg_split('/\\r?\\n/', $markdown) ?: [] as $line) {
            $line = trim($line);
            if (preg_match('/^#{1,6}\\s+(FIRST SEMESTER|SECOND SEMESTER)\\b/i', $line, $heading)) {
                $parts[] = '</table><h3>' . htmlspecialchars(strtoupper($heading[1]), ENT_QUOTES, 'UTF-8') . '</h3><table>';
                continue;
            }
            if (!str_starts_with($line, '|') || !str_ends_with($line, '|')) continue;
            $cells = array_map('trim', explode('|', trim($line, '|')));
            if (count($cells) < 2 || preg_match('/^:?-{3,}:?$/', $cells[0] ?? '')) continue;
            $parts[] = '<tr>' . implode('', array_map(
                static fn(string $cell): string => '<td>' . htmlspecialchars($cell, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8') . '</td>',
                $cells
            )) . '</tr>';
            $rowCount++;
        }
        if ($rowCount < 10) {
            throw new RuntimeException('The university calendar reader did not return enough recognizable event rows.');
        }
        return '<!doctype html><html><body><table>' . implode('', $parts) . '</table></body></html>';
    }

    private function parseDateRange(string $text): ?array
    {
        $months = 'January|February|March|April|May|June|July|August|September|October|November|December';
        if (preg_match('/^(' . $months . ')\\s*,?\\s*(\\d{4})$/i', trim($text), $monthOnly)) {
            $start = new DateTimeImmutable('first day of ' . $monthOnly[1] . ' ' . $monthOnly[2] . ' 00:00:00', new DateTimeZone('Africa/Lagos'));
            return ['start' => $start->format(DATE_ATOM), 'end' => $start->modify('last day of this month')->setTime(23, 59, 0)->format(DATE_ATOM)];
        }
        preg_match_all('/(' . $months . ')\\s+(\\d{1,2})(?:st|nd|rd|th)?(?:,\\s*(\\d{4}))?/i', $text, $matches, PREG_SET_ORDER);
        if (!$matches) return null;
        $last = $matches[count($matches) - 1];
        $first = $matches[0];
        $year = isset($last[3]) && $last[3] !== '' ? (int) $last[3] : (isset($first[3]) && $first[3] !== '' ? (int) $first[3] : 0);
        if ($year < 2000) return null;
        $firstYear = isset($first[3]) && $first[3] !== '' ? (int) $first[3] : $year;
        $lastYear = isset($last[3]) && $last[3] !== '' ? (int) $last[3] : $year;
        try {
            $zone = new DateTimeZone('Africa/Lagos');
            $start = new DateTimeImmutable($first[1] . ' ' . $first[2] . ' ' . $firstYear . ' 00:00:00', $zone);
            $end = new DateTimeImmutable($last[1] . ' ' . $last[2] . ' ' . $lastYear . ' 23:59:00', $zone);
            return ['start' => $start->format(DATE_ATOM), 'end' => $end->format(DATE_ATOM)];
        } catch (Throwable $error) {
            return null;
        }
    }

    private function eventType(string $title): string
    {
        $value = strtolower($title);
        if (str_contains($value, 'arrival') || str_contains($value, 'commencement')) return 'resumption';
        if (str_contains($value, 'registration') || str_contains($value, 'addition of course') || str_contains($value, 'deletion of course')) return 'registration';
        if (str_contains($value, 'lecture')) return 'lecture';
        if (str_contains($value, 'test')) return 'test';
        if (str_contains($value, 'examination') || str_contains($value, 'exam')) return 'exam';
        return 'other';
    }
}
