<?php
declare(strict_types=1);

final class TimetableDocumentExtractor
{
    private const MAX_FILE_SIZE = 15 * 1024 * 1024;
    private const COURSE_CODE = '/(?<![A-Z0-9])([A-Z]{2,8}[\s-]*\d{3,4}[A-Z]?)(?![A-Z0-9])/i';
    private const DAY_PATTERN = '/\b(MONDAY|TUESDAY|WEDNESDAY|THURSDAY|FRIDAY|SATURDAY|SUNDAY)\b/i';
    private const DATE_PATTERN = '/\b(\d{1,2}[\/.-]\d{1,2}(?:[\/.-]\d{2,4})?|(?:JAN|FEB|MAR|APR|MAY|JUN|JUL|AUG|SEP|OCT|NOV|DEC)[A-Z]*\s+\d{1,2}(?:,?\s+\d{4})?)\b/i';

    public function extract(array $upload): array
    {
        if (($upload['error'] ?? UPLOAD_ERR_NO_FILE) !== UPLOAD_ERR_OK) {
            throw new InvalidArgumentException('Choose a file that uploaded successfully.');
        }
        if (!isset($upload['tmp_name'], $upload['name']) || !is_uploaded_file($upload['tmp_name'])) {
            throw new InvalidArgumentException('The uploaded file could not be verified.');
        }
        if ((int) ($upload['size'] ?? 0) > self::MAX_FILE_SIZE) {
            throw new InvalidArgumentException('The file is too large. Maximum upload size is 15 MB.');
        }

        $fileName = basename((string) $upload['name']);
        $extension = strtolower(pathinfo($fileName, PATHINFO_EXTENSION));
        $allowed = ['pdf', 'png', 'jpg', 'jpeg', 'webp', 'docx', 'txt', 'csv'];
        if (!in_array($extension, $allowed, true)) {
            throw new InvalidArgumentException('Supported files are PDF, PNG, JPG, WEBP, DOCX, TXT and CSV.');
        }

        $path = (string) $upload['tmp_name'];
        $text = match ($extension) {
            'pdf' => $this->extractPdf($path),
            'png', 'jpg', 'jpeg', 'webp' => $this->extractImage($path),
            'docx' => $this->extractDocx($path),
            'txt', 'csv' => (string) file_get_contents($path),
            default => '',
        };

        $text = $this->normalizeText($text);
        if ($text === '') {
            throw new RuntimeException('No readable text was found. Try a clearer, higher-resolution document.');
        }

        $entries = $this->parseEntries($text);
        if (!$entries) {
            throw new RuntimeException(
                'The document text was read, but no timetable course rows could be identified. ' .
                'Please upload a sharper image or PDF showing the course codes and table headings clearly.'
            );
        }

        return ['fileName' => $fileName, 'extractedText' => $text, 'entries' => $entries];
    }

    private function normalizeText(string $text): string
    {
        $text = str_replace(["\r\n", "\r"], "\n", $text);
        $text = str_replace("\t", '    ', $text);
        $lines = preg_split('/\n/u', $text) ?: [];
        $lines = array_map(
            static fn(string $line): string => rtrim(preg_replace('/[ ]{4,}/u', '    ', $line) ?? $line),
            $lines
        );
        return trim(implode("\n", $lines));
    }

    private function extractPdf(string $path): string
    {
        // Native PDF text is more accurate than OCR. Keep Poppler's column spacing.
        $native = $this->runCommand(['pdftotext', '-enc', 'UTF-8', '-layout', '-nopgbrk', $path, '-'], true);
        $native = $this->normalizeText($native);
        if (count($this->parseEntries($native)) >= 1) {
            return $native;
        }

        // Scanned PDFs have no usable text layer. Render each page at print resolution.
        $directory = $this->temporaryDirectory();
        $prefix = $directory . '/page';
        try {
            $this->runCommand(['pdftoppm', '-png', '-r', '300', $path, $prefix]);
            $pages = glob($prefix . '-*.png') ?: [];
            sort($pages, SORT_NATURAL);
            $parts = [];
            foreach ($pages as $page) {
                $parts[] = $this->extractImage($page);
                @unlink($page);
            }
            return implode("\n\n", $parts);
        } finally {
            $this->removeDirectory($directory);
        }
    }

    private function extractImage(string $path): string
    {
        $directory = $this->temporaryDirectory();
        $prepared = $directory . '/prepared.png';
        try {
            // Correct rotation, increase resolution, remove colour noise and deskew.
            $this->runCommand([
                'convert', $path,
                '-auto-orient',
                '-colorspace', 'Gray',
                '-deskew', '40%',
                '-resize', '200%',
                '-contrast-stretch', '1%x1%',
                '-sharpen', '0x1.0',
                '-strip',
                $prepared,
            ]);

            // Also OCR an inverted copy: this is useful for dark-mode timetable screenshots.
            $inverted = $directory . '/inverted.png';
            $this->runCommand(['convert', $prepared, '-negate', $inverted]);
            $attempts = [];
            foreach ([$prepared, $inverted] as $candidate) {
                foreach ([6, 4, 11] as $pageMode) {
                    $attempt = $this->runCommand([
                        'tesseract', $candidate, 'stdout',
                        '-l', 'eng',
                        '--oem', '1',
                        '--psm', (string) $pageMode,
                    ], true);
                    if (trim($attempt) !== '') $attempts[] = $attempt;
                }
            }

            if (!$attempts) {
                throw new RuntimeException('OCR could not read this image. Try a clearer scan.');
            }

            usort($attempts, fn(string $a, string $b): int => count($this->parseEntries($b)) <=> count($this->parseEntries($a)));
            return $attempts[0];
        } finally {
            $this->removeDirectory($directory);
        }
    }

    private function extractDocx(string $path): string
    {
        if (!class_exists(ZipArchive::class)) {
            throw new RuntimeException('DOCX extraction is not enabled on the API server.');
        }
        $zip = new ZipArchive();
        if ($zip->open($path) !== true) {
            throw new InvalidArgumentException('The Word document could not be opened.');
        }
        try {
            $xml = $zip->getFromName('word/document.xml');
        } finally {
            $zip->close();
        }
        if ($xml === false) {
            throw new InvalidArgumentException('The Word document does not contain readable document text.');
        }

        $document = new DOMDocument();
        $previous = libxml_use_internal_errors(true);
        $loaded = $document->loadXML($xml, LIBXML_NONET | LIBXML_NOWARNING | LIBXML_NOERROR);
        libxml_clear_errors();
        libxml_use_internal_errors($previous);
        if (!$loaded) {
            throw new RuntimeException('The Word document text could not be parsed.');
        }

        $xpath = new DOMXPath($document);
        $xpath->registerNamespace('w', 'http://schemas.openxmlformats.org/wordprocessingml/2006/main');
        $lines = [];
        foreach ($xpath->query('//w:tr') ?: [] as $row) {
            $cells = [];
            foreach ($xpath->query('./w:tc', $row) ?: [] as $cell) {
                $values = [];
                foreach ($xpath->query('.//w:t', $cell) ?: [] as $node) {
                    $values[] = $node->textContent;
                }
                $cells[] = trim(implode(' ', $values));
            }
            if (array_filter($cells)) {
                $lines[] = implode(' | ', $cells);
            }
        }
        if (!$lines) {
            foreach ($xpath->query('//w:p') ?: [] as $paragraph) {
                $values = [];
                foreach ($xpath->query('.//w:t', $paragraph) ?: [] as $node) {
                    $values[] = $node->textContent;
                }
                $line = trim(implode('', $values));
                if ($line !== '') $lines[] = $line;
            }
        }
        return implode("\n", $lines);
    }

    private function parseEntries(string $text): array
    {
        $entries = [];
        $currentDay = '';
        $currentDate = '';
        $lines = preg_split('/\R/u', $text) ?: [];

        foreach ($lines as $rawLine) {
            $line = trim(preg_replace('/[ \t]+/u', ' ', $rawLine) ?? $rawLine);
            if ($line === '') continue;

            // In class timetables, any parenthesised text is the venue.
            $bracketVenue = '';
            if (preg_match_all('/\\(([^()]*)\\)/u', $line, $venueMatches) && !empty($venueMatches[1])) {
                $bracketVenue = trim(implode(' ', array_map('trim', $venueMatches[1])));
                $line = trim(preg_replace('/\\s*\\([^()]*\\)\\s*/u', ' ', $line) ?? $line);
            }

            // Date-first four-column exam timetable: Date | Course | Time | Venue.
            if (preg_match(
                '/^((?:MON|TUE|WED|THU|FRI|SAT|SUN)[A-Z]*,?\\s+\\d{1,2}\\s+[A-Z]{3,9}(?:\\s+\\d{4})?)\\s+([A-Z]{2,8}\\s*\\d{3,4}[A-Z]?)\\s+(\\d{1,2}(?::\\d{2})?\\s*(?:AM|PM)\\s*[–—-]\\s*\\d{1,2}(?::\\d{2})?\\s*(?:AM|PM))\\s+(.+)$/i',
                $line,
                $tableMatch
            )) {
                $dateLabel = trim($tableMatch[1]);
                preg_match('/^(MON|TUE|WED|THU|FRI|SAT|SUN)/i', $dateLabel, $weekdayMatch);
                $weekday = strtoupper($weekdayMatch[1] ?? '');
                $dayNames = ['MON'=>'Monday','TUE'=>'Tuesday','WED'=>'Wednesday','THU'=>'Thursday','FRI'=>'Friday','SAT'=>'Saturday','SUN'=>'Sunday'];
                [$tableStart, $tableEnd] = $this->extractTimeRange($tableMatch[3]);
                $entries[] = [
                    'code' => strtoupper(preg_replace('/\\s+/', ' ', trim($tableMatch[2])) ?? trim($tableMatch[2])),
                    'title' => '',
                    'day' => $dayNames[$weekday] ?? '',
                    'date' => preg_replace('/^(?:MON|TUE|WED|THU|FRI|SAT|SUN)[A-Z]*,?\\s+/i', '', $dateLabel) ?? $dateLabel,
                    'startTime' => $tableStart,
                    'endTime' => $tableEnd,
                    'venue' => trim($tableMatch[4]),
                    'rawLine' => trim($rawLine),
                ];
                continue;
            }

            if (preg_match(self::DAY_PATTERN, $line, $dayMatch) && !preg_match(self::COURSE_CODE, $line)) {
                $currentDay = $this->normalizeDay($dayMatch[1]);
                if (preg_match(self::DATE_PATTERN, $line, $dateMatch)) $currentDate = $dateMatch[1];
                continue;
            }
            if (!preg_match(self::COURSE_CODE, $line, $codeMatch, PREG_OFFSET_CAPTURE)) {
                if (preg_match(self::DATE_PATTERN, $line, $dateMatch) && !preg_match('/\d{1,2}:\d{2}/', $line)) {
                    $currentDate = $dateMatch[1];
                }
                continue;
            }

            $codeRaw = $codeMatch[1][0];
            $code = strtoupper(preg_replace('/[\s-]+/', ' ', $codeRaw) ?? $codeRaw);
            $cells = preg_split('/\s{2,}|\s*\|\s*/u', trim($rawLine)) ?: [$line];
            if (count($cells) < 2) $cells = [$line];

            $day = $currentDay;
            $date = $currentDate;
            $startTime = '';
            $endTime = '';
            $venue = $bracketVenue;
            $titleParts = [];

            foreach ($cells as $cell) {
                $cell = trim($cell);
                if ($cell === '') continue;
                if (preg_match(self::DAY_PATTERN, $cell, $match)) {
                    $day = $this->normalizeDay($match[1]);
                    continue;
                }
                if (preg_match(self::DATE_PATTERN, $cell, $match)) {
                    $date = $match[1];
                    continue;
                }
                [$cellStart, $cellEnd] = $this->extractTimeRange($cell);
                if ($cellStart !== '') {
                    $startTime = $cellStart;
                    $endTime = $cellEnd;
                    continue;
                }
                if (preg_match('/\b(LT|LECTURE\s+THEATRE|LAB(?:ORATORY)?|ROOM|RM\.?|AUDITORIUM|HALL|THEATRE|THEATER|BLOCK|VENUE)\b/i', $cell)) {
                    $venue = $cell;
                    continue;
                }
                if (preg_match(self::COURSE_CODE, $cell)) {
                    $cell = preg_replace(self::COURSE_CODE, '', $cell) ?? $cell;
                }
                $cell = trim($cell, " \t\n\r\0\x0B|,:;-");
                if ($cell !== '' && !preg_match('/^(COURSE|COURSE CODE|COURSE TITLE|DAY|DATE|TIME|VENUE|LOCATION)$/i', $cell)) {
                    $titleParts[] = $cell;
                }
            }

            // Fallback for PDFs/OCR output where cells are separated by single spaces.
            if (!$titleParts || $startTime === '') {
                $afterCode = substr($line, $codeMatch[1][1] + strlen($codeRaw));
                if (!$titleParts) {
                    $fallbackTitle = preg_replace([
                        self::DAY_PATTERN,
                        self::DATE_PATTERN,
                        '/\b\d{1,2}(?::|\.?)\d{2}\s*(?:AM|PM)?\s*(?:-|–|—|TO)\s*\d{1,2}(?::|\.?)\d{2}\s*(?:AM|PM)?\b/i',
                        '/\b(?:LT|LAB|ROOM|RM|HALL|AUDITORIUM|BLOCK)\s*[A-Z0-9.-]*\b/i',
                    ], ' ', $afterCode) ?? $afterCode;
                    $fallbackTitle = trim(preg_replace('/\s+/u', ' ', $fallbackTitle) ?? $fallbackTitle, " \t|,:;-");
                    if ($fallbackTitle !== '') $titleParts[] = $fallbackTitle;
                }
                if ($startTime === '') {
                    [$startTime, $endTime] = $this->extractTimeRange($line);
                }
                if ($venue === '' && preg_match('/\b((?:LT|LAB(?:ORATORY)?|ROOM|RM|HALL|AUDITORIUM|BLOCK)\s*[A-Z0-9.-]*)\b/i', $line, $match)) {
                    $venue = trim($match[1]);
                }
                if ($day === '' && preg_match(self::DAY_PATTERN, $line, $match)) {
                    $day = ucfirst(strtolower($match[1]));
                }
                if ($date === '' && preg_match(self::DATE_PATTERN, $line, $match)) {
                    $date = $match[1];
                }
            }

            $title = trim(implode(' ', $titleParts));
            $title = preg_replace('/\s+/u', ' ', $title) ?? $title;
            if (strcasecmp($title, $code) === 0) $title = '';

            $entries[] = [
                'code' => $code,
                'title' => $title,
                'day' => $day,
                'date' => $date,
                'startTime' => $startTime,
                'endTime' => $endTime,
                'venue' => $venue,
                'rawLine' => trim($rawLine),
            ];
        }

        return array_values(array_unique($entries, SORT_REGULAR));
    }

    private function normalizeDay(string $day): string
    {
        $key = strtoupper(substr($day, 0, 3));
        return ['MON'=>'Monday','TUE'=>'Tuesday','WED'=>'Wednesday','THU'=>'Thursday','FRI'=>'Friday','SAT'=>'Saturday','SUN'=>'Sunday'][$key] ?? ucfirst(strtolower($day));
    }

    private function extractTimeRange(string $text): array
    {
        $patterns = [
            '/\b(\d{1,2}(?::\d{2})?\s*(?:AM|PM))\s*(?:-|–|—|TO)\s*(\d{1,2}(?::\d{2})?\s*(?:AM|PM))\b/i',
            '/\b((?:[01]?\d|2[0-3])[:.][0-5]\d)\s*(?:-|–|—|TO)\s*((?:[01]?\d|2[0-3])[:.][0-5]\d)\b/i',
            '/\b([01]?\d|2[0-3])\s*(?:-|–|—|TO)\s*([01]?\d|2[0-3])\b/',
            '/\b([01]\d{3}|2[0-3]\d{2})\s*(?:-|–|—|TO)\s*([01]\d{3}|2[0-3]\d{2})\b/',
        ];
        foreach ($patterns as $pattern) {
            if (preg_match($pattern, $text, $match)) {
                $start = strtoupper(preg_replace('/\s+/', '', $match[1]) ?? $match[1]);
                $end = strtoupper(preg_replace('/\s+/', '', $match[2]) ?? $match[2]);
                return [$start, $end];
            }
        }
        return ['', ''];
    }

    private function temporaryDirectory(): string
    {
        $directory = sys_get_temp_dir() . '/run-timetable-' . bin2hex(random_bytes(8));
        if (!mkdir($directory, 0700, true) && !is_dir($directory)) {
            throw new RuntimeException('Could not prepare the document OCR workspace.');
        }
        return $directory;
    }

    private function removeDirectory(string $directory): void
    {
        foreach (glob($directory . '/*') ?: [] as $file) {
            if (is_file($file)) @unlink($file);
        }
        @rmdir($directory);
    }

    private function runCommand(array $command, bool $allowEmpty = false): string
    {
        $descriptors = [0 => ['pipe', 'r'], 1 => ['pipe', 'w'], 2 => ['pipe', 'w']];
        $process = proc_open($command, $descriptors, $pipes);
        if (!is_resource($process)) {
            throw new RuntimeException('The document extraction tool could not be started.');
        }
        fclose($pipes[0]);
        $output = stream_get_contents($pipes[1]) ?: '';
        $error = stream_get_contents($pipes[2]) ?: '';
        fclose($pipes[1]);
        fclose($pipes[2]);
        $status = proc_close($process);
        if ($status !== 0 && !$allowEmpty) {
            throw new RuntimeException('Document extraction failed: ' . trim($error ?: $output));
        }
        return $output;
    }
}
