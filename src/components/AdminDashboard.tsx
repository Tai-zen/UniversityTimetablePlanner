import { useEffect, useState } from "react";
import { supabase } from "../lib/supabase";
const API=(import.meta.env.VITE_API_URL||"").replace(/\/$/,"");
type User={id:string;email:string;name:string;createdAt:string;lastSignInAt:string|null;bannedUntil:string|null;isAdmin:boolean};
export default function AdminDashboard({onSignOut}:{onSignOut:()=>void}){
 const [users,setUsers]=useState<User[]>([]),[active,setActive]=useState(0),[registered,setRegistered]=useState(0);
 const [error,setError]=useState(""),[busy,setBusy]=useState(false);
 const request=async(path:string,init:RequestInit={})=>{const {data:{session}}=await supabase.auth.getSession();if(!session)throw new Error("Please sign in again.");const headers=new Headers(init.headers);headers.set("Authorization","Bearer "+session.access_token);headers.set("Content-Type","application/json");const r=await fetch(API+path,{...init,headers});const p=await r.json().catch(()=>({}));if(!r.ok)throw new Error(p.error||"Admin request failed.");return p;};
 const load=async()=>{setBusy(true);setError("");try{const u=await request("/api/admin/users");setUsers(u.users||[]);setRegistered(u.registeredCount||0);setActive(u.activeCount||0);}catch(e){setError(e instanceof Error?e.message:"Unable to load admin data.");}finally{setBusy(false);}};
 useEffect(()=>{void load();},[]);
 const setStatus=async(user:User,enabled:boolean)=>{setError("");try{await request("/api/admin/users/"+user.id+"/status",{method:"POST",body:JSON.stringify({active:enabled})});await load();}catch(e){setError(e instanceof Error?e.message:"Unable to update user.");}};
 return <div className="page-content admin-page">
  <div className="page-title-row"><div><p className="eyebrow">ADMINISTRATION</p><h2>Admin overview</h2><p>Manage registered accounts and access.</p></div><div className="admin-header-actions"><button className="secondary" onClick={()=>void load()} disabled={busy}>Refresh</button><button className="secondary danger" onClick={onSignOut}>Sign out</button></div></div>
  {error&&<p className="auth-feedback error" role="alert">{error}</p>}
  <div className="admin-stat-grid"><article><span>Registered users</span><strong>{registered}</strong></article><article><span>Active users · last 30 days</span><strong>{active}</strong></article></div>
  <section className="course-section"><div className="section-title"><div><div><h3>User management</h3><p>Active means signed in within the last 30 days.</p></div></div><span>{users.length} users</span></div><div className="admin-table-wrap"><table className="admin-table"><thead><tr><th>User</th><th>Registered</th><th>Last active</th><th>Status</th><th>Action</th></tr></thead><tbody>{users.map(u=><tr key={u.id}><td><strong>{u.name||u.email}</strong><small>{u.email}</small>{u.isAdmin&&<em>Administrator</em>}</td><td>{u.createdAt?new Date(u.createdAt).toLocaleDateString():"—"}</td><td>{u.lastSignInAt?new Date(u.lastSignInAt).toLocaleDateString():"Never"}</td><td>{u.bannedUntil?"Suspended":u.lastSignInAt&&Date.now()-new Date(u.lastSignInAt).getTime()<30*86400000?"Active":"Inactive"}</td><td><button className="secondary" disabled={u.isAdmin} onClick={()=>void setStatus(u,!!u.bannedUntil)}>{u.bannedUntil?"Reactivate":"Suspend"}</button></td></tr>)}</tbody></table></div></section>
 </div>;
}