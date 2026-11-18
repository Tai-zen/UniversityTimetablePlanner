<?php
declare(strict_types=1);

final class AdminService
{
    public function __construct(private PDO $db) {}

    public function events(): array
    {
        return $this->db->query("SELECT id,title,description,starts_at AS \"startsAt\",ends_at AS \"endsAt\",event_type AS \"eventType\",semester,source,created_at AS \"createdAt\" FROM academic_calendar_events ORDER BY starts_at")->fetchAll();
    }

    public function addEvent(array $data, string $userId, string $source = 'admin'): array
    {
        $title = trim((string)($data['title'] ?? ''));
        $start = trim((string)($data['startsAt'] ?? ''));
        $end = trim((string)($data['endsAt'] ?? ''));
        if ($title === '' || $start === '') throw new InvalidArgumentException('Event title and start date are required.');
        try { $startDate = new DateTimeImmutable($start); $endDate = $end !== '' ? new DateTimeImmutable($end) : null; }
        catch (Throwable) { throw new InvalidArgumentException('Enter valid event dates.'); }
        if ($endDate && $endDate < $startDate) throw new InvalidArgumentException('The end date cannot be before the start date.');
        $q = $this->db->prepare('INSERT INTO academic_calendar_events(title,description,starts_at,ends_at,event_type,semester,created_by,source) VALUES(:title,:description,:starts,:ends,:type,:semester,:user,:source) RETURNING id,title,description,starts_at AS "startsAt",ends_at AS "endsAt",event_type AS "eventType",semester,source,created_at AS "createdAt"');
        $q->execute(['title'=>$title,'description'=>trim((string)($data['description']??'')),'starts'=>$startDate->format(DateTimeInterface::ATOM),'ends'=>$endDate?->format(DateTimeInterface::ATOM),'type'=>trim((string)($data['eventType']??'academic')),'semester'=>trim((string)($data['semester']??'')) ?: null,'user'=>$userId,'source'=>$source]);
        return $q->fetch();
    }

    public function updateAdminEvent(string $id, array $data): bool
    {
        $q=$this->db->prepare("UPDATE academic_calendar_events SET title=:title,description=:description,starts_at=:starts,ends_at=:ends,event_type=:type,semester=:semester,updated_at=now() WHERE id=:id AND source='admin'");
        $q->execute(['title'=>trim((string)($data['title']??'')),'description'=>trim((string)($data['description']??'')),'starts'=>(new DateTimeImmutable((string)($data['startsAt']??'')))->format(DateTimeInterface::ATOM),'ends'=>!empty($data['endsAt'])?(new DateTimeImmutable((string)$data['endsAt']))->format(DateTimeInterface::ATOM):null,'type'=>trim((string)($data['eventType']??'academic')),'semester'=>trim((string)($data['semester']??''))?:null,'id'=>$id]);
        return $q->rowCount()>0;
    }

    public function deleteAdminEvent(string $id): bool
    {
        $q=$this->db->prepare("DELETE FROM academic_calendar_events WHERE id=:id AND source='admin'");
        $q->execute(['id'=>$id]); return $q->rowCount()>0;
    }

    public function users(): array
    {
        $key=Config::get('SUPABASE_SERVICE_ROLE_KEY','') ?? '';
        $url=rtrim(Config::get('SUPABASE_URL','') ?? '','/');
        if ($key==='' || $url==='') throw new RuntimeException('Configure SUPABASE_SERVICE_ROLE_KEY for admin user management.');
        $users=[]; $page=1;
        do {
            $h=curl_init($url.'/auth/v1/admin/users?page='.$page.'&per_page=100');
            curl_setopt_array($h,[CURLOPT_RETURNTRANSFER=>true,CURLOPT_TIMEOUT=>20,CURLOPT_HTTPHEADER=>['apikey: '.$key,'Authorization: Bearer '.$key,'Accept: application/json']]);
            $body=curl_exec($h); $status=(int)curl_getinfo($h,CURLINFO_RESPONSE_CODE); $error=curl_error($h); curl_close($h);
            if(!is_string($body)||$status<200||$status>=300) throw new RuntimeException('Unable to retrieve registered users: '.($error?:'Supabase Auth returned HTTP '.$status));
            $payload=json_decode($body,true); $batch=$payload['users']??[]; if(!is_array($batch)) $batch=[];
            foreach($batch as $u) $users[]=['id'=>$u['id'],'email'=>$u['email']??'','name'=>$u['user_metadata']['full_name']??'','createdAt'=>$u['created_at']??null,'lastSignInAt'=>$u['last_sign_in_at']??null,'bannedUntil'=>$u['banned_until']??null,'isAdmin'=>(($u['app_metadata']['role']??'')==='admin')];
            $page++;
        } while(count($batch)===100 && $page<=100);
        return $users;
    }

    public function setUserBan(string $id, bool $ban): void
    {
        $key=Config::get('SUPABASE_SERVICE_ROLE_KEY','') ?? ''; $url=rtrim(Config::get('SUPABASE_URL','') ?? '','/');
        if($key===''||$url==='') throw new RuntimeException('User management is not configured.');
        $payload=json_encode(['ban_duration'=>$ban?'876000h':'none'],JSON_THROW_ON_ERROR);
        $h=curl_init($url.'/auth/v1/admin/users/'.rawurlencode($id));
        curl_setopt_array($h,[CURLOPT_CUSTOMREQUEST=>'PUT',CURLOPT_POSTFIELDS=>$payload,CURLOPT_RETURNTRANSFER=>true,CURLOPT_TIMEOUT=>20,CURLOPT_HTTPHEADER=>['apikey: '.$key,'Authorization: Bearer '.$key,'Content-Type: application/json']]);
        $body=curl_exec($h); $status=(int)curl_getinfo($h,CURLINFO_RESPONSE_CODE); $error=curl_error($h); curl_close($h);
        if(!is_string($body)||$status<200||$status>=300) throw new RuntimeException('Unable to update user: '.($error?:'Supabase Auth returned HTTP '.$status));
    }
}
