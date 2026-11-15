<?php
declare(strict_types=1);

final class TimetableImportRepository
{
    public function __construct(private PDO $db) {}

    /**
     * Return the signed-in student's active semester courses:
     * compulsory courses from the cached curriculum plus saved elective choices.
     */
    public function getSelectedCourseCodes(string $userId): array
    {
        $statement = $this->db->prepare(
            'SELECT sp.programme, sp.level, sp.semester,
                    COALESCE(scs.selected_electives, ARRAY[]::text[]) AS selected_electives,
                    c.data AS curriculum_data
             FROM student_profiles sp
             LEFT JOIN student_course_selections scs
               ON scs.user_id = sp.user_id
              AND scs.programme = sp.programme
              AND scs.level = sp.level
              AND scs.semester = sp.semester
             LEFT JOIN curricula c
               ON c.programme = sp.programme
              AND c.level = sp.level
             WHERE sp.user_id = :user_id'
        );
        $statement->execute(['user_id' => $userId]);
        $profile = $statement->fetch();
        if (!$profile) {
            throw new InvalidArgumentException('Complete your academic profile before uploading a timetable.');
        }

        $curriculum = is_array($profile['curriculum_data'])
            ? $profile['curriculum_data']
            : json_decode((string) $profile['curriculum_data'], true);
        $courses = is_array($curriculum['courses'] ?? null) ? $curriculum['courses'] : [];
        $semester = strtoupper((string) $profile['semester']);
        $selectedElectives = $profile['selected_electives'];
        if (!is_array($selectedElectives)) {
            $rawElectives = trim((string) $selectedElectives);
            if (str_starts_with($rawElectives, '{') && str_ends_with($rawElectives, '}')) {
                $selectedElectives = $rawElectives === '{}'
                    ? []
                    : str_getcsv(substr($rawElectives, 1, -1), ',', '"', '\\\\');
            } else {
                $selectedElectives = json_decode($rawElectives, true) ?: [];
            }
        }

        $codes = [];
        foreach ($courses as $course) {
            if (!is_array($course)) continue;
            $courseSemester = strtoupper((string) ($course['semester'] ?? ''));
            if (!str_contains($courseSemester, $semester)) continue;

            $category = strtoupper((string) ($course['category'] ?? ''));
            $code = $this->normalizeCourseCode((string) ($course['code'] ?? ''));
            if ($code === '') continue;

            if ($category === 'COMPULSORY' || ($category === 'ELECTIVE' && in_array((string) ($course['code'] ?? ''), $selectedElectives, true))) {
                $codes[$code] = true;
            }
        }

        return array_keys($codes);
    }

    private function normalizeCourseCode(string $code): string
    {
        return strtoupper((string) preg_replace('/[^A-Z0-9]/i', '', $code));
    }

    public function getLatest(string $userId, string $type): ?array
    {
        $statement = $this->db->prepare(
            'SELECT timetable_type, file_name, extracted_text, entries, updated_at
             FROM student_timetable_imports
             WHERE user_id = :user_id AND timetable_type = :type'
        );
        $statement->execute(['user_id' => $userId, 'type' => $type]);
        $row = $statement->fetch();
        if (!$row) return null;

        $entries = is_array($row['entries']) ? $row['entries'] : json_decode((string) $row['entries'], true);
        return [
            'type' => $row['timetable_type'],
            'fileName' => $row['file_name'],
            'extractedText' => $row['extracted_text'],
            'entries' => is_array($entries) ? $entries : [],
            'updatedAt' => (new DateTimeImmutable((string) $row['updated_at']))->format(DateTimeInterface::ATOM),
        ];
    }

    public function delete(string $userId, string $type): void
    {
        $statement = $this->db->prepare(
            'DELETE FROM student_timetable_imports
             WHERE user_id = :user_id AND timetable_type = :type'
        );
        $statement->execute(['user_id' => $userId, 'type' => $type]);
    }

    public function save(string $userId, string $type, string $fileName, string $text, array $entries): array
    {
        $statement = $this->db->prepare(
            'INSERT INTO student_timetable_imports
                (user_id, timetable_type, file_name, extracted_text, entries, updated_at)
             VALUES
                (:user_id, :type, :file_name, :extracted_text, CAST(:entries AS jsonb), NOW())
             ON CONFLICT (user_id, timetable_type) DO UPDATE SET
                file_name = EXCLUDED.file_name,
                extracted_text = EXCLUDED.extracted_text,
                entries = EXCLUDED.entries,
                updated_at = NOW()
             RETURNING updated_at'
        );
        $statement->execute([
            'user_id' => $userId,
            'type' => $type,
            'file_name' => $fileName,
            'extracted_text' => $text,
            'entries' => json_encode($entries, JSON_THROW_ON_ERROR | JSON_UNESCAPED_UNICODE),
        ]);
        $row = $statement->fetch();

        return [
            'type' => $type,
            'fileName' => $fileName,
            'extractedText' => $text,
            'entries' => $entries,
            'updatedAt' => (new DateTimeImmutable((string) $row['updated_at']))->format(DateTimeInterface::ATOM),
        ];
    }
}
