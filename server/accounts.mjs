import { randomUUID } from 'node:crypto'

const sessions = new Map()
const configured = e => Boolean(e.SUPABASE_URL && e.SUPABASE_ANON_KEY && e.SUPABASE_SERVICE_ROLE_KEY)
const cookie = req => req.headers.cookie?.match(/(?:^|; *)wf_session=([a-f0-9-]{36})(?:;|$)/)?.[1]
const adminRoles = ['user','media','admin','blocked']

async function api(e, path, body, token = '', privileged = false) {
  const key = privileged ? e.SUPABASE_SERVICE_ROLE_KEY : e.SUPABASE_ANON_KEY
  const headers = {apikey:key,'content-type':'application/json',prefer:'resolution=merge-duplicates,return=minimal'}
  if (token || key.startsWith('ey')) headers.authorization = 'Bearer ' + (token || key)
  const response = await fetch(e.SUPABASE_URL.replace(/\/$/,'') + path, {
    headers, method:body ? 'POST' : 'GET', body:JSON.stringify(body), redirect:'error', signal:AbortSignal.timeout(9000)
  })
  if (!response.ok) throw new Error('Account request failed')
  const data = await response.text()
  return data ? JSON.parse(data) : null
}
const service = (e,path,body) => api(e,path,body,'',true)
let config
export async function settings(e) {
  if (!configured(e)) return {}
  if (!config || config.expires < Date.now() || config.url !== e.SUPABASE_URL) {
    const [row] = await service(e,'/rest/v1/wf_settings?select=featured,disabled')
    config = {url:e.SUPABASE_URL,expires:Date.now()+30000,row:row || {}}
  }
  return config.row
}

async function identity(req,e) {
  const id = cookie(req)
  const s = sessions.get(id)
  if (!s || s.expires < Date.now() || s.url !== e.SUPABASE_URL) return null
  if (s.refreshAt < Date.now()) {
    s.pending ??= api(e,'/auth/v1/token?grant_type=refresh_token',{refresh_token:s.refresh}).then(data => {
      if (data.user.id !== s.user) throw new Error('Invalid session')
      s.token = data.access_token
      s.refresh = data.refresh_token
      s.refreshAt = Date.now() + (data.expires_in - 60)*1000
    }).finally(() => {s.pending = null})
    await s.pending
  }
  if (s.checkAt < Date.now()) {
    const [row] = await service(e,'/rest/v1/wf_access?select=role&id=eq.' + s.user)
    s.role = row?.role || 'user'
    s.checkAt = Date.now()+15000
  }
  return s.role === 'blocked' ? null : s
}
export async function authorize(req,e) {
  return ['media','admin'].includes((await identity(req,e))?.role)
}

export async function accounts(req,res,url,e,ops) {
  const action = url.pathname.slice('/api/account/'.length)
  const post = req.method === 'POST'
  const send = (data,status=200) => {
    res.writeHead(status,{'Content-Type':'application/json','Cache-Control':'no-store'})
    res.end(JSON.stringify(data))
  }
  const fail = (code=400,error='Invalid request') => send({error},code)
  if (!configured(e)) return send({configured:false},action==='session'?200:503)
  if (post && (req.headers['content-type'] !== 'application/json' ||
      (req.headers.origin && new URL(req.headers.origin).host !== req.headers.host))) return fail(403)
  if (!post && req.method !== 'GET') return fail(405)
  try {
    const parts = []
    let length = 0
    if (post) for await (const chunk of req) {
      if ((length += chunk.length) > 524288) return fail(413)
      parts.push(chunk)
    }
    const body = post ? JSON.parse(Buffer.concat(parts).toString()) : {}
    const secure = req.socket?.encrypted || req.headers.origin?.startsWith('https://')
    function setCookie(id) {
      res.setHeader('Set-Cookie','wf_session='+id+'; Path=/; HttpOnly; SameSite=Strict; Max-Age='+(id?604800:0)+(secure?'; Secure':''))
    }
    if (post && action==='logout') {
      const session = sessions.get(cookie(req))
      sessions.delete(cookie(req))
      setCookie('')
      if (session) await api(e,'/auth/v1/logout?scope=local',{},session.token).catch(()=>{})
      return send({})
    }
    if (post && ['login','register'].includes(action)) {
      const {email,password} = body
      if (typeof email !== 'string' || email.length>254 || !/^\S+@\S+\.\S+$/.test(email) ||
          typeof password !== 'string' || password.length<8 || password.length>256) return fail()
      const data = await api(e,action==='login'?'/auth/v1/token?grant_type=password':'/auth/v1/signup',{email,password})
      if (!data?.access_token) return send({confirm:true})
      for (const [key,value] of sessions) if (value.expires<Date.now()) sessions.delete(key)
      if (sessions.size >= 5000) return fail(503)
      const id = randomUUID()
      sessions.delete(cookie(req))
      sessions.set(id,{url:e.SUPABASE_URL,user:data.user.id,email:data.user.email,token:data.access_token,refresh:data.refresh_token,
        expires:Date.now()+604800000,refreshAt:Date.now()+(data.expires_in-60)*1000,checkAt:0})
      setCookie(id)
      if (!await identity({headers:{cookie:'wf_session='+id}},e)) {sessions.delete(id);setCookie('');return fail(403,'Account unavailable')}
      return send({})
    }
    const s = await identity(req,e)
    if (!post && action==='session') {
      const rows = s ? await api(e,'/rest/v1/wf_state?select=key,value&owner=eq.'+s.user,undefined,s.token) : []
      return send({configured:true,user:s?.user??null,email:s?.email,admin:s?.role==='admin',media:['admin','media'].includes(s?.role),
        state:Object.fromEntries(rows.map(r=>[r.key,r.value]))})
    }
    if (!s) return fail(401,'Sign in again')
    if (post && action==='state') {
      if (s.user!==body.user || typeof body.key!=='string' || !body.key.startsWith('wf-') || body.key.length>120 || body.value==null) return fail()
      await api(e,'/rest/v1/wf_state',{owner:s.user,key:body.key,value:body.value},s.token)
      return send({})
    }
    if (s.role!=='admin') return fail(403)
    if (!post && action==='admin') {
      const page = Math.max(1,Math.min(10000,Number.parseInt(url.searchParams.get('page'))||1))
      const {users} = await service(e,'/auth/v1/admin/users?per_page=25&page='+page)
      const roles = users.length ? await service(e,'/rest/v1/wf_access?id=in.('+users.map(u=>u.id).join(',')+')') : []
      return send({settings:await settings(e),status:await ops.status(),stats:ops.stats(),errors:ops.errors(),
        users:users.map(({id,email})=>({id,email,role:roles.find(r=>r.id===id)?.role||'user'}))})
    }
    if (!post) return fail(405)
    if (action==='role') {
      if (!adminRoles.includes(body.role) || typeof body.id!=='string' || !/^[a-f0-9-]{36}$/.test(body.id) || body.id===s.user) return fail()
      await service(e,'/rest/v1/wf_access',{id:body.id,role:body.role})
      for (const session of sessions.values()) if (session.user===body.id) session.checkAt=0
    } else if (action==='settings') {
      const {featured,disabled} = body
      if (typeof featured!=='string' || featured.length>120 || !Array.isArray(disabled) || disabled.length>3 ||
          disabled.some(x=>!['tmdb','jikan','jellyfin'].includes(x))) return fail()
      await service(e,'/rest/v1/wf_settings',{id:true,featured,disabled})
      config=undefined
      await ops.refresh()
    } else if (action==='refresh') await ops.refresh()
    else if (action==='sync') return send({count:await ops.sync()})
    else return fail(404)
    return send({})
  } catch {
    return fail(502,['login','register'].includes(action)?'Check your email, password and account confirmation.':'Service unavailable. Check your configuration or sign in again.')
  }
}
