<?php
declare(strict_types=1);

final class PortalClient
{
    private const URL = 'https://reg.run.edu.ng/curikulum.php';

    public function fetchOptionsPage(): string
    {
        $handle = $this->newHandle();
        try {
            return $this->execute($handle, self::URL);
        } finally {
            curl_close($handle);
        }
    }

    public function fetchCurriculumPage(string $programme, string $level): string
    {
        $handle = $this->newHandle();
        try {
            // The portal may issue a session cookie on GET before accepting its POST form.
            $this->execute($handle, self::URL);
            curl_setopt_array($handle, [
                CURLOPT_URL => self::URL,
                CURLOPT_POST => true,
                CURLOPT_POSTFIELDS => http_build_query([
                    'hid_show_curriculum' => '1111',
                    'lstProgrammes' => $programme,
                    'lstLevels' => $level,
                ]),
                CURLOPT_HTTPHEADER => [
                    'Content-Type: application/x-www-form-urlencoded',
                    'Referer: ' . self::URL,
                    'Origin: https://reg.run.edu.ng',
                ],
            ]);

            return $this->executeCurrent($handle);
        } finally {
            curl_close($handle);
        }
    }

    private function newHandle()
    {
        $handle = curl_init();
        curl_setopt_array($handle, [
            CURLOPT_RETURNTRANSFER => true,
            CURLOPT_FOLLOWLOCATION => true,
            CURLOPT_MAXREDIRS => 5,
            CURLOPT_CONNECTTIMEOUT => 12,
            CURLOPT_TIMEOUT => 25,
            CURLOPT_USERAGENT => 'RedeemersUniversityTimetablePlanner/1.0 (curriculum lookup)',
            CURLOPT_HTTPHEADER => ['Accept: text/html,application/xhtml+xml'],
            CURLOPT_COOKIEFILE => '',
            CURLOPT_SSL_VERIFYPEER => true,
            CURLOPT_SSL_VERIFYHOST => 2,
        ]);
        return $handle;
    }

    private function execute($handle, string $url): string
    {
        curl_setopt($handle, CURLOPT_URL, $url);
        curl_setopt($handle, CURLOPT_HTTPGET, true);
        curl_setopt($handle, CURLOPT_POST, false);
        curl_setopt($handle, CURLOPT_POSTFIELDS, null);
        return $this->executeCurrent($handle);
    }

    private function executeCurrent($handle): string
    {
        $body = curl_exec($handle);
        if ($body === false) {
            throw new RuntimeException('University portal request failed: ' . curl_error($handle));
        }

        $status = (int) curl_getinfo($handle, CURLINFO_RESPONSE_CODE);
        if ($status < 200 || $status >= 300) {
            throw new RuntimeException('University portal returned HTTP ' . $status . '.');
        }
        if (!is_string($body) || stripos($body, '<') === false) {
            throw new RuntimeException('University portal did not return an HTML page.');
        }
        return $body;
    }
}
