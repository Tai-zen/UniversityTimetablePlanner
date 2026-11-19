<?php
declare(strict_types=1);

final class AdminService
{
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
