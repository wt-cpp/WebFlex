import {test} from 'node:test'
import assert from 'node:assert/strict'
import {createServer} from 'node:http'
import {jelly} from '../server/jelly.mjs'

async function listen(t, handler) {
  const server = createServer(handler)
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve))
  t.after(()=>server.close())
  return 'http://127.0.0.1:'+server.address().port
}

test('Jellyfin proxy maps episodes, keeps tokens private and streams ranges and HLS',async t=>{
  const id = 'a'.repeat(32)
  const key = 'example-secret'
  let bad = false
  const host = await listen(t,(req,res)=>{
    assert.equal(req.headers['x-emby-token'],key)
    const url = new URL(req.url,'http://localhost')
    const item = {Name:'Episode',Type:'Episode',Id:id,SeriesName:'Show',ParentIndexNumber:1,IndexNumber:4,MediaStreams:[
      {Type:'Subtitle',IsTextSubtitleStream:true,Index:3,Language:'en'}
    ]}
    if (url.pathname==='/Items') {
      assert.equal(url.searchParams.get('startIndex'),'60')
      return res.end(JSON.stringify({Items:[item],TotalRecordCount:222}))
    }
    if (url.pathname.startsWith('/Users/')) return res.end(JSON.stringify(item))
    if (url.pathname.endsWith('/master.m3u8')) return res.end('#EXTM3U\n'+(bad?'https://invalid.example/video':'hls1/main/0.ts?api_key='+key))
    if (url.pathname.endsWith('/stream')) {
      assert.equal(req.headers.range,'bytes=0-2')
      res.writeHead(206,{'Content-Type':'video/mp4','Content-Range':'bytes 0-2/10'})
      return res.end('abc')
    }
    res.writeHead(200,{'Content-Type':'video/mp2t'})
    res.end('segment')
  })
  const base = await listen(t,(req,res)=>jelly(req,res,new URL(req.url,'http://localhost'),{
    JELLYFIN_URL:host,JELLYFIN_USER_ID:id,JELLYFIN_API_KEY:key
  }))
  const catalog = await (await fetch(base+'/api/jelly/library?page=2')).json()
  assert.equal(catalog.more,true)
  assert.equal(catalog.items[0].media.subtitles[0].index,3)
  const direct = base+catalog.items[0].src
  const range = await fetch(direct,{headers:{Range:'bytes=0-2'}})
  assert.equal(range.status,206)
  assert.equal(await range.text(),'abc')
  const hls = direct.replace('/direct','/hls')
  const manifest = await (await fetch(hls)).text()
  assert.ok(!manifest.includes(key))
  assert.equal(await (await fetch(base+manifest.split('\n')[1])).text(),'segment')
  bad = true
  assert.equal((await fetch(hls)).status,502)
  assert.equal((await fetch(hls+'?height=100')).status,400)
  assert.equal((await fetch(base+'/api/jelly/library?page=-1')).status,400)
})
