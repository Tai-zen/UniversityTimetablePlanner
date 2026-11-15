<?php
declare(strict_types=1);

final class CurriculumParser
{
    public function parseOptions(string $html): array
    {
        [$document, $xpath] = $this->loadHtml($html);
        $programmes = $this->readOptions($xpath, 'lstProgrammes');
        $levels = $this->readOptions($xpath, 'lstLevels');

        if (!$programmes || !$levels) {
            throw new RuntimeException('Could not locate the programme and level selectors in the university portal HTML.');
        }

        return ['programmes' => $programmes, 'levels' => $levels];
    }

    public function parseCurriculum(string $html, string $programme, string $level): array
    {
        [$document, $xpath] = $this->loadHtml($html);
        $rows = $xpath->query('//tr');
        $courses = [];
        $semester = 'FIRST SEMESTER';
        $category = 'COMPULSORY';

        if ($rows === false) throw new RuntimeException('Could not inspect curriculum table rows.');

        foreach ($rows as $row) {
            $rowText = strtoupper($this->clean($row->textContent));

            if (str_contains($rowText, 'FIRST SEMESTER')) $semester = 'FIRST SEMESTER';
            if (str_contains($rowText, 'SECOND SEMESTER')) $semester = 'SECOND SEMESTER';
            if (str_contains($rowText, 'COMPULSORY COURSES')) $category = 'COMPULSORY';
            if (str_contains($rowText, 'ELECTIVE COURSES')) $category = 'ELECTIVE';

            $class = ' ' . preg_replace('/\s+/', ' ', trim($row->getAttribute('class'))) . ' ';
            if (!str_contains($class, ' tn ')) continue;

            $cells = [];
            foreach ($xpath->query('./td', $row) ?: [] as $cell) {
                $cells[] = $this->clean($cell->textContent);
            }
            if (count($cells) < 4) continue;

            $codeIndex = null;
            foreach ($cells as $index => $cell) {
                if (preg_match('/^[A-Z]{2,8}\s*\d{3,4}[A-Z]?$/i', $cell)) {
                    $codeIndex = $index;
                    break;
                }
            }
            if ($codeIndex === null) continue;

            $code = strtoupper(preg_replace('/\s+/', ' ', $cells[$codeIndex]));
            $title = $cells[$codeIndex + 1] ?? '';
            $unitText = $cells[$codeIndex + 2] ?? '';
            if ($title === '') continue;

            preg_match('/\d+(?:\.\d+)?/', $unitText, $unitMatch);
            $units = isset($unitMatch[0]) ? (float) $unitMatch[0] : 0;
            if (floor($units) === $units) $units = (int) $units;

            $key = $semester . '|' . $code;
            $courses[$key] = [
                'code' => $code,
                'title' => $title,
                'units' => $units,
                'level' => $level,
                'semester' => $semester,
                'category' => $category,
            ];
        }

        if (!$courses) {
            throw new RuntimeException('The portal response contained no recognizable course rows. Its page structure may have changed.');
        }

        return [
            'programme' => $programme,
            'level' => $level,
            'courses' => array_values($courses),
        ];
    }

    private function readOptions(DOMXPath $xpath, string $name): array
    {
        $nodes = $xpath->query('//select[@name="' . $name . '" or @id="' . $name . '"]/option');
        $options = [];
        if ($nodes === false) return $options;

        foreach ($nodes as $node) {
            $value = trim($node->getAttribute('value'));
            $label = $this->clean($node->textContent);
            if ($value !== '' && $label !== '') $options[] = ['value' => $value, 'label' => $label];
        }
        return $options;
    }

    private function loadHtml(string $html): array
    {
        $document = new DOMDocument();
        $previous = libxml_use_internal_errors(true);
        $loaded = $document->loadHTML('<?xml encoding="UTF-8">' . $html, LIBXML_NONET | LIBXML_NOWARNING | LIBXML_NOERROR);
        libxml_clear_errors();
        libxml_use_internal_errors($previous);

        if (!$loaded) throw new RuntimeException('The university portal returned HTML that could not be parsed.');
        return [$document, new DOMXPath($document)];
    }

    private function clean(string $value): string
    {
        return trim(preg_replace('/\s+/u', ' ', html_entity_decode($value, ENT_QUOTES | ENT_HTML5, 'UTF-8')));
    }
}
