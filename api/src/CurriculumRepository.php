<?php
declare(strict_types=1);

final class CurriculumRepository
{
    public function __construct(private PDO $db) {}

    public function getOptions(): ?array
    {
        $row = $this->db->query('SELECT programmes, levels, updated_at FROM portal_options WHERE id = 1')->fetch();
        if (!$row) return null;

        return [
            'programmes' => $this->decodeJson($row['programmes']),
            'levels' => $this->decodeJson($row['levels']),
            'updatedAt' => $this->timestamp($row['updated_at']),
        ];
    }

    public function saveOptions(array $programmes, array $levels): array
    {
        $statement = $this->db->prepare(
            'INSERT INTO portal_options (id, programmes, levels, updated_at)
             VALUES (1, CAST(:programmes AS jsonb), CAST(:levels AS jsonb), NOW())
             ON CONFLICT (id) DO UPDATE SET
               programmes = EXCLUDED.programmes,
               levels = EXCLUDED.levels,
               updated_at = NOW()
             RETURNING updated_at'
        );
        $statement->execute([
            'programmes' => json_encode($programmes, JSON_THROW_ON_ERROR),
            'levels' => json_encode($levels, JSON_THROW_ON_ERROR),
        ]);
        $row = $statement->fetch();

        return ['programmes' => $programmes, 'levels' => $levels, 'updatedAt' => $this->timestamp($row['updated_at'])];
    }

    public function getCurriculum(string $programme, string $level): ?array
    {
        $statement = $this->db->prepare(
            'SELECT data, updated_at FROM curricula WHERE programme = :programme AND level = :level'
        );
        $statement->execute(['programme' => $programme, 'level' => $level]);
        $row = $statement->fetch();
        if (!$row) return null;

        $data = $this->decodeJson($row['data']);
        if (!is_array($data)) return null;
        $data['updatedAt'] = $this->timestamp($row['updated_at']);
        return $data;
    }

    public function saveCurriculum(string $programme, string $level, array $data): array
    {
        $statement = $this->db->prepare(
            'INSERT INTO curricula (programme, level, data, updated_at)
             VALUES (:programme, :level, CAST(:data AS jsonb), NOW())
             ON CONFLICT (programme, level) DO UPDATE SET
               data = EXCLUDED.data,
               updated_at = NOW()
             RETURNING updated_at'
        );
        $statement->execute([
            'programme' => $programme,
            'level' => $level,
            'data' => json_encode($data, JSON_THROW_ON_ERROR),
        ]);
        $row = $statement->fetch();
        $data['updatedAt'] = $this->timestamp($row['updated_at']);
        return $data;
    }

    public function logFailure(?string $programme, ?string $level, string $type, string $message): void
    {
        $statement = $this->db->prepare(
            'INSERT INTO request_logs (programme, level, error_type, error_message)
             VALUES (:programme, :level, :error_type, :error_message)'
        );
        $statement->execute([
            'programme' => $programme,
            'level' => $level,
            'error_type' => mb_substr($type, 0, 80),
            'error_message' => mb_substr($message, 0, 1500),
        ]);
    }

    public function recentLogs(int $limit = 100): array
    {
        $limit = max(1, min(200, $limit));
        return $this->db->query(
            'SELECT id, programme, level, error_type, error_message, created_at
             FROM request_logs ORDER BY created_at DESC LIMIT ' . $limit
        )->fetchAll();
    }

    private function decodeJson(mixed $value): mixed
    {
        if (is_array($value)) return $value;
        return json_decode((string) $value, true);
    }

    private function timestamp(mixed $value): string
    {
        return (new DateTimeImmutable((string) $value))->format(DateTimeInterface::ATOM);
    }
}
