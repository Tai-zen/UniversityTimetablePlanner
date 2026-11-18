<?php
declare(strict_types=1);

require_once __DIR__ . '/Config.php';

final class CurriculumService
{
    public function __construct(
        private CurriculumRepository $repository,
        private PortalClient $portal,
        private CurriculumParser $parser
    ) {}

    public function getOptions(bool $force = false): array
    {
        $cached = $this->repository->getOptions();
        if (!$force && $cached && $this->isFresh((string) ($cached['updatedAt'] ?? ''), 86400)) {
            return $cached + ['source' => 'database', 'stale' => false];
        }

        try {
            $parsed = $this->parser->parseOptions($this->portal->fetchOptionsPage());
            return $this->repository->saveOptions($parsed['programmes'], $parsed['levels'])
                + ['source' => 'portal', 'stale' => false];
        } catch (Throwable $error) {
            $this->safeLog(null, null, 'OPTIONS_FETCH', $error->getMessage());
            if ($cached) {
                return $cached + [
                    'source' => 'cache',
                    'stale' => true,
                    'warning' => 'The portal is unavailable; saved programme options are being used.',
                ];
            }
            throw new RuntimeException('Unable to retrieve programme options from the portal, and no cached options are available.', 502, $error);
        }
    }

    public function validateSelection(string $programme, string $level): void
    {
        $options = $this->getOptions();
        $validProgramme = false;
        $validLevel = in_array($level, ['100', '200', '300', '400', '500', '600'], true);

        foreach ($options['programmes'] as $item) {
            if (($item['value'] ?? null) === $programme) { $validProgramme = true; break; }
        }

        if (!$validProgramme || !$validLevel) {
            throw new InvalidArgumentException('Choose a valid programme and a level of 100, 200, 300, 400, 500 or 600.');
        }
    }

    public function getCurriculum(string $programme, string $level, bool $force = false): array
    {
        $cached = $this->repository->getCurriculum($programme, $level);

        // Curriculum data is shared by programme and level. Once a successful
        // portal response has been stored, always serve that database record.
        // The university portal is contacted only on a cache miss or explicit refresh.
        // Re-check the university portal every six hours so curriculum changes
        // are detected without requiring an administrator to trigger a refresh.
        if (!$force && $cached && $this->isFresh((string) ($cached['updatedAt'] ?? ''), 21600)) {
            return $cached + ['source' => 'database', 'stale' => false];
        }

        try {
            $parsed = $this->parser->parseCurriculum(
                $this->portal->fetchCurriculumPage($programme, $level),
                $programme,
                $level
            );
            return $this->repository->saveCurriculum($programme, $level, $parsed)
                + ['source' => 'portal', 'stale' => false];
        } catch (Throwable $error) {
            $type = str_contains($error->getMessage(), 'recognizable course rows') ? 'PARSE_ERROR' : 'CURRICULUM_FETCH';
            $this->safeLog($programme, $level, $type, $error->getMessage());

            if ($cached) {
                return $cached + [
                    'source' => 'database',
                    'stale' => true,
                    'warning' => 'The portal refresh failed. The last successfully saved database curriculum is being used.',
                ];
            }

            throw new RuntimeException('Unable to retrieve this curriculum from the portal, and no saved database copy exists.', 502, $error);
        }
    }

    private function isFresh(string $timestamp, int $maxAgeSeconds): bool
    {
        if ($timestamp === '') return false;
        try {
            return (new DateTimeImmutable($timestamp))->getTimestamp() >= time() - $maxAgeSeconds;
        } catch (Throwable) {
            return false;
        }
    }

    private function safeLog(?string $programme, ?string $level, string $type, string $message): void
    {
        try {
            $this->repository->logFailure($programme, $level, $type, $message);
        } catch (Throwable $ignored) {
            error_log('Could not persist curriculum error log: ' . $ignored->getMessage());
        }
    }
}
