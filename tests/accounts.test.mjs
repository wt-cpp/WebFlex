import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { Readable } from 'node:stream'
import { PGlite } from '@electric-sql/pglite'
import { accounts,authorize } from '../server/accounts.mjs'

test('PostgreSQL enforces profile ownership and denies administrative writes',async()=>{
  const db = new PGlite()
  try {
    await db.exec(`create role anon; create role authenticated; create role service_role bypassrls;
      create schema auth; create table auth.users (id uuid primary key);
      create function auth.uid() returns uuid language sql as $$ select current_setting('test.uid')::uuid $$;
      grant usage on schema auth to authenticated;
      insert into auth.users values ('00000000-0000-0000-0000-000000000001'),('00000000-0000-0000-0000-000000000002');`)
    await db.exec(await readFile(new URL('../supabase/migrations/202612170001_webflex.sql',import.meta.url),'utf8'))
    await db.exec(`set role authenticated; set test.uid='00000000-0000-0000-0000-000000000001';
      insert into wf_state(key,value) values ('wf-list','[1]');
      insert into wf_state(key,value) values ('wf-list','[2]') on conflict(owner,key) do update set value=excluded.value;`)
    assert.deepEqual((await db.query('select value from wf_state')).rows,[{value:[2]}])
    await db.exec("set test.uid='00000000-0000-0000-0000-000000000002'")
    assert.equal((await db.query('select * from wf_state')).rows.length,0)
    assert.equal((await db.query("update wf_state set value='[3]'")).affectedRows,0)
    await assert.rejects(db.exec("insert into wf_state values ('00000000-0000-0000-0000-000000000001','wf-x','[]')"),/row-level security/)
    await assert.rejects(db.exec("insert into wf_access values (auth.uid(),'admin')"),/permission denied/)
    await assert.rejects(db.exec('select * from wf_settings'),/permission denied/)
    await db.exec('reset role; set role anon')
    await assert.rejects(db.exec('select * from wf_state'),/permission denied/)
  } finally {await db.close()}
})

test('sessions isolate account writes, admin and private media',async t=>{
  const env={SUPABASE_URL:'https://test.invalid',SUPABASE_ANON_KEY:'anon',SUPABASE_SERVICE_ROLE_KEY:'secret'}
  let role='user'
  t.mock.method(globalThis,'fetch',async url=>{
    if(url.includes('/token?')) return Response.json({user:{id:'alice'},access_token:'private',refresh_token:'abc',expires_in:3600})
    if(url.includes('/wf_access?')) return Response.json([{role}])
    if(url.includes('/admin/users?')) return Response.json({users:[{id:'alice',email:'alice@example.com',secret:'private'}]})
    if(url.includes('/wf_settings?')) return Response.json([{featured:'charge',disabled:[]}])
    if(url.includes('/logout')) return new Response(null,{status:204})
    throw Error('Unexpected URL')
  })
  let cookie=''
  async function call(path,body,origin='https://local') {
    const req=Readable.from(body?[Buffer.from(JSON.stringify(body))]:[])
    req.headers={cookie,host:'local',origin,'content-type':'application/json'}
    req.method=body?'POST':'GET'
    const res={setHeader(_,value){cookie=value},writeHead(status){this.status=status},end(value){this.value=value}}
    await accounts(req,res,new URL('https://local/api/account/'+path),env,{status:()=>({jikan:true}),stats:()=>({requests:1}),errors:()=>[]})
    return res
  }
  const credentials={email:'a@example.com',password:'longpassword'}
  assert.equal((await call('login',credentials,'https://foreign')).status,403)
  assert.equal((await call('admin')).status,401)
  assert.equal((await call('login',credentials)).status,200)
  assert.match(cookie,/HttpOnly; SameSite=Strict; Max-Age=604800; Secure/)
  assert.doesNotMatch(cookie,/private|secret/)
  assert.equal((await call('admin')).status,403)
  assert.equal((await call('state',{user:'bob',key:'wf-x',value:1})).status,400)
  assert.equal(await authorize({headers:{cookie}},env),false)
  role='media'
  await call('login',credentials)
  assert.equal(await authorize({headers:{cookie}},env),true)
  const old=cookie
  await call('logout',{})
  assert.equal(await authorize({headers:{cookie:old}},env),false)
  role='blocked'
  assert.equal((await call('login',credentials)).status,403)
  role='admin'
  assert.equal((await call('login',credentials)).status,200)
  const dashboard=await call('admin')
  assert.equal(dashboard.status,200)
  assert.equal(JSON.parse(dashboard.value).settings.featured,'charge')
  assert.doesNotMatch(dashboard.value,/private|secret/)
})
