<?php
declare(strict_types=1);

final class TimetableImportRepository
{
    public function __construct(private PDO $db) {}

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
