<?php
declare(strict_types=1);

final class TimetableDocumentExtractor
{
    private const MAX_FILE_SIZE = 15 * 1024 * 1024;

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
            'png', 'jpg', 'jpeg', 'webp' => $this->runCommand(['tesseract', $path, 'stdout', '-l', 'eng']),
            'docx' => $this->extractDocx($path),
            'txt', 'csv' => (string) file_get_contents($path),
            default => '',
        };

        $text = trim(preg_replace('/[\t ]+/u', ' ', str_replace(["\r\n", "\r"], "\n", $text)));
        if ($text === '') {
            throw new RuntimeException('No readable text was found. Try a clearer image or a text-based PDF/DOCX file.');
        }

        $entries = $this->parseEntries($text);
        if (!$entries) {
            throw new RuntimeException('Text was extracted, but no timetable rows containing course codes and times could be identified. Please upload a clearer timetable with course codes and class times visible.');
        }

        return ['fileName' => $fileName, 'extractedText' => $text, 'entries' => $entries];
    }

    private function extractPdf(string $path): string
    {
        $text = $this->runCommand(['pdftotext', '-layout', $path, '-'], true);
        if (strlen(trim($text)) >= 20) return $text;

        $directory = sys_get_temp_dir() . '/run-timetable-' . bin2hex(random_bytes(8));
        if (!mkdir($directory, 0700, true) && !is_dir($directory)) {
            throw new RuntimeException('Could not prepare the PDF OCR workspace.');
        }
        $prefix = $directory . '/page';
        try {
            $this->runCommand(['pdftoppm', '-png', '-r', '200', $path, $prefix]);
            $pages = glob($prefix . '-*.png') ?: [];
            sort($pages, SORT_NATURAL);
            $parts = [];
            foreach ($pages as $page) {
                $parts[] = $this->runCommand(['tesseract', $page, 'stdout', '-l', 'eng']);
                @unlink($page);
            }
            return implode("\n", $parts);
        } finally {
            @rmdir($directory);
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
        if ($xml === false) throw new InvalidArgumentException('The Word document does not contain readable document text.');

        $document = new DOMDocument();
        $previous = libxml_use_internal_errors(true);
        $loaded = $document->loadXML($xml, LIBXML_NONET | LIBXML_NOWARNING | LIBXML_NOERROR);
        libxml_clear_errors();
        libxml_use_internal_errors($previous);
        if (!$loaded) throw new RuntimeException('The Word document text could not be parsed.');

        $xpath = new DOMXPath($document);
        $xpath->registerNamespace('w', 'http://schemas.openxmlformats.org/wordprocessingml/2006/main');
        $lines = [];
        foreach ($xpath->query('//w:tr') ?: [] as $row) {
            $cells = [];
            foreach ($xpath->query('./w:tc', $row) ?: [] as $cell) {
                $values = [];
                foreach ($xpath->query('.//w:t', $cell) ?: [] as $node) $values[] = $node->textContent;
                $cells[] = trim(implode(' ', $values));
            }
            if (array_filter($cells)) $lines[] = implode(' | ', $cells);
        }
        if (!$lines) {
            foreach ($xpath->query('//w:p') ?: [] as $paragraph) {
                $values = [];
                foreach ($xpath->query('.//w:t', $paragraph) ?: [] as $node) $values[] = $node->textContent;
                $line = trim(implode('', $values));
                if ($line !== '') $lines[] = $line;
            }
        }
        return implode("\n", $lines);
    }

    private function runCommand(array $command, bool $allowEmpty = false): string
    {
        $descriptors = [0 => ['pipe', 'r'], 1 => ['pipe', 'w'], 2 => ['pipe', 'w']];
        $process = proc_open($command, $descriptors, $pipes);
        if (!is_resource($process)) throw new RuntimeException('The document extraction tool could not be started.');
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

    private function parseEntries(string $text): array
    {
        $entries = [];
        $lines = preg_split('/\R/u', $text) ?: [];
        foreach ($lines as $line) {
            $line = trim(preg_replace('/\s+/u', ' ', $line));
            if ($line === '' || !preg_match('/(?<![A-Z0-9])([A-Z]{2,8}\s*\d{3,4}[A-Z]?)(?![A-Z0-9])/i', $line, $codeMatch, PREG_OFFSET_CAPTURE)) continue;

            $code = strtoupper(preg_replace('/\s+/', ' ', $codeMatch[1][0]));
            $day = '';
            if (preg_match('/\b(MONDAY|TUESDAY|WEDNESDAY|THURSDAY|FRIDAY|SATURDAY|SUNDAY)\b/i', $line, $match)) $day = ucfirst(strtolower($match[1]));
            $date = '';
            if (preg_match('/\b(\d{1,2}[\/.-]\d{1,2}(?:[\/.-]\d{2,4})?|(?:JAN|FEB|MAR|APR|MAY|JUN|JUL|AUG|SEP|OCT|NOV|DEC)[A-Z]*\s+\d{1,2}(?:,?\s+\d{4})?)\b/i', $line, $match)) $date = $match[1];

            $startTime = '';
            $endTime = '';
            if (preg_match('/\b(\d{1,2}(?::\d{2})?\s*(?:AM|PM))\s*(?:-|–|—|TO)\s*(\d{1,2}(?::\d{2})?\s*(?:AM|PM))\b/i', $line, $match)) {
                $startTime = strtoupper(preg_replace('/\s+/', '', $match[1]));
                $endTime = strtoupper(preg_replace('/\s+/', '', $match[2]));
            } elseif (preg_match('/\b(\d{1,2}:\d{2})\s*(?:-|–|—|TO)\s*(\d{1,2}:\d{2})\b/i', $line, $match)) {
                $startTime = $match[1];
                $endTime = $match[2];
            }

            $venue = '';
            if (preg_match('/\b((?:LT|LAB|LABORATORY|HALL|ROOM|AUDITORIUM|THEATRE|THEATER|BLOCK|VENUE)\s*[A-Z0-9-]*)\b/i', $line, $match)) $venue = trim($match[1]);

            $afterCode = trim(substr($line, $codeMatch[1][1] + strlen($codeMatch[1][0])));
            $title = preg_split('/\b(?:MONDAY|TUESDAY|WEDNESDAY|THURSDAY|FRIDAY|SATURDAY|SUNDAY|\d{1,2}[\/.-]\d{1,2}|\d{1,2}:\d{2}|\d{1,2}\s*(?:AM|PM)|LT\s*\d|LAB|HALL|ROOM|AUDITORIUM|THEATRE|THEATER|BLOCK)\b/i', $afterCode)[0] ?? '';
            $title = trim($title, " \t\n\r\0\x0B|,:;-");
            if (strcasecmp($title, $code) === 0) $title = '';

            $entries[] = [
                'code' => $code,
                'title' => $title,
                'day' => $day,
                'date' => $date,
                'startTime' => $startTime,
                'endTime' => $endTime,
                'venue' => $venue,
                'rawLine' => $line,
            ];
        }
        return array_values(array_unique($entries, SORT_REGULAR));
    }
}
