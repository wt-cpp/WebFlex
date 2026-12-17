import { useEffect, useState } from 'react'
import './accounts.css'

type Session = {configured:boolean,user:string|null,email?:string,admin:boolean,media:boolean,state:Record<string,unknown>}
type Dashboard = {
  settings:{featured?:string,disabled?:string[]},status:Record<string,boolean>,stats:Record<string,number>,
  errors:string[],users:{id:string,email:string,role:string}[]
}
async function request<T>(path:string,body?:unknown):Promise<T> {
  const res = await fetch('/api/account/'+path, body ? {method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(body)} : {})
  const result = await res.json()
  if (!res.ok) throw new Error(result.error || 'Account service unavailable')
  return result
}

let session:Session = {configured:false,user:null,admin:false,media:false,state:{}}
let startup:Promise<void>|undefined
let failed = false
export function useAccount() {
  const [ready,set] = useState(false)
  useEffect(()=>{
    startup ??= request<Session>('session').then(result=>{session=result}).catch(()=>{failed=true})
    void startup.then(()=>set(true))
  },[])
  return {...session,ready}
}

const writes = new Map<string,Promise<void>>()
export function useCloud<T>(key:string,initial:T,user:string|null) {
  const [value,set] = useState<T>(()=>{
    if (user) return session.user===user ? (session.state[key] as T ?? initial) : initial
    try {return JSON.parse(localStorage.getItem(key)??'null') ?? initial} catch {return initial}
  })
  function update(next:T) {
    set(next)
    if (!user) {
      try {localStorage.setItem(key,JSON.stringify(next))} catch { /* Guest session stays usable. */ }
      return
    }
    if (session.user!==user) return
    session.state[key]=next
    const save = async()=>{
      try {await request('state',{user,key,value:next})}
      catch {window.dispatchEvent(new Event('wf-sync-error'))}
    }
    writes.set(key,(writes.get(key)??Promise.resolve()).then(save))
  }
  return [value,update] as const
}

export function AccountPanel() {
  const [notice,say] = useState('')
  const [busy,setBusy] = useState(false)
  const [data,set] = useState<Dashboard>()
  const [page,change] = useState(1)
  async function run(job:()=>Promise<void>) {
    setBusy(true)
    say('')
    try {await job()} catch(e) {say(e instanceof Error ? e.message : 'Unable to complete request')}
    finally {setBusy(false)}
  }
  const load = async()=>set(await request<Dashboard>('admin?page='+page))
  useEffect(()=>{if(session.admin) void run(load)},[page])
  function admin(action:string,body={}) {
    void run(async()=>{
      const result = await request<{count?:number}>(action,body)
      say(action==='sync' ? 'Library refreshed · '+result.count+' items' : 'Saved. Reload to see catalogue changes.')
      await load()
    })
  }
  return <article className="account">
    <h2>{session.admin?'Administration':'Account'}</h2>
    <p role="status">{notice || (failed?'Account service unavailable. You can still browse as a guest.':
      !session.configured?'Guest mode · Configure Supabase to enable accounts and cloud sync.':session.email)}</p>
    {session.configured && (session.user ?
      <button disabled={busy} onClick={()=>void run(async()=>{
        await Promise.all(writes.values())
        await request('logout',{})
        location.reload()
      })}>Sign out</button> :
      <form onSubmit={e=>{
        e.preventDefault()
        const fields = Object.fromEntries(new FormData(e.currentTarget))
        const action = (e.nativeEvent as SubmitEvent).submitter?.getAttribute('value') || 'login'
        void run(async()=>{
          const result = await request<{confirm?:boolean}>(action,fields)
          if (result.confirm) say('Check your inbox to confirm registration, then sign in.')
          else location.reload()
        })
      }}>
        <label>Email<input name="email" type="email" autoComplete="email" maxLength={254} required/></label>
        <label>Password<input name="password" type="password" autoComplete="current-password" minLength={8} maxLength={256} required/></label>
        <button disabled={busy} value="login">Sign in</button><button disabled={busy} value="register">Create account</button>
      </form>)}
    {data && <fieldset disabled={busy}>
      <h3>Media sources</h3><p>Checks include cached responses. Refresh metadata to recheck the providers.</p>
      <form key={JSON.stringify(data.settings)} onSubmit={e=>{
        e.preventDefault()
        const form = new FormData(e.currentTarget)
        admin('settings',{featured:form.get('featured'),disabled:Object.keys(data.status).filter(k=>!form.has(k))})
      }}>
        {Object.entries(data.status).map(([key,ok])=><label key={key}>
          <input type="checkbox" name={key} defaultChecked={!data.settings.disabled?.includes(key)}/>
          {key.toUpperCase()} · {ok?'Ready':'Unavailable'}</label>)}
        <p>Set the Jellyfin address, API key and user ID in the server environment.</p>
        <label>Featured title ID<input name="featured" maxLength={120} defaultValue={data.settings.featured}/></label>
        <button>Save sources and feature</button>
      </form>
      <button onClick={()=>admin('refresh')}>Refresh metadata</button>
      <button onClick={()=>admin('sync')}>Sync library</button>
      <h3>Server activity</h3>
      <p>{Object.entries(data.stats).map(([k,n])=>n+' '+k).join(' · ')}</p>
      {data.errors.length?data.errors.map((msg,i)=><p key={i}>{msg}</p>):<p>No recent errors</p>}
      <h3>Permissions</h3>
      {data.users.map(u=><label key={u.id}>{u.email}
        <select disabled={u.id===session.user} value={u.role} onChange={e=>admin('role',{id:u.id,role:e.target.value})}>
          {['user','media','admin','blocked'].map(role=><option key={role}>{role}</option>)}
        </select></label>)}
      <button disabled={page===1} onClick={()=>change(page-1)}>Previous</button>
      <button disabled={data.users.length<25} onClick={()=>change(page+1)}>Next</button>
    </fieldset>}
  </article>
}
