import test from 'node:test'
import assert from 'node:assert/strict'
import {catalog} from '../server/catalog.mjs'

test('TMDB validates feeds, filters results, caches genres and selects official trailers',async t=>{
  const env={TMDB_TOKEN:'server-only'}
  let calls=0
  const read=q=>catalog(new URLSearchParams(q),env)
  const row={id:42,title:'Feature',media_type:'movie',genre_ids:[28],release_date:'2025-01-01'}
  t.mock.method(globalThis,'fetch',async(url,init)=>{
    calls++
    assert.equal(init.headers.Authorization,'Bearer server-only')
    assert.equal(url.hostname,'api.themoviedb.org')
    if(url.pathname.includes('/genre/')) return Response.json({genres:[{id:28,name:'Action'}]})
    if(url.pathname.endsWith('/42')) return Response.json({...row,genres:[],credits:{cast:[{name:'Actor'}]},videos:{results:[
      {site:'YouTube',type:'Trailer',key:'11111111111'},{site:'YouTube',official:true,type:'Trailer',key:'22222222222'}]}})
    return Response.json({results:[row,row,{...row,id:5,adult:true},{name:'Actor',media_type:'person'}],total_pages:2})
  })
  assert.equal(await read('feed=unknown'),null)
  assert.equal(await read('feed=movies&page=-1'),null)
  assert.equal(await read('feed=search'),null)
  const list=await read('feed=trending')
  assert.equal(list.items.length,1)
  assert.equal(list.more,true)
  assert.deepEqual(list.items[0].genres,['Action'])
  await read('feed=trending')
  assert.equal(calls,3)
  const item=(await read('feed=movie-42')).items[0]
  assert.equal(item.trailer,'22222222222')
  assert.deepEqual(item.cast,['Actor'])
  assert.equal(JSON.stringify(item).includes(env.TMDB_TOKEN),false)
})
test('Jikan maps episode counts and tolerates missing artwork', async t=>{
  t.mock.method(globalThis,'fetch',async url=>{
    assert.equal(url.hostname,'api.jikan.moe')
    assert.equal(url.searchParams.get('sfw'),'true')
    return Response.json({data:[{mal_id:1,title:'Example',episodes:12,score:8.1}],pagination:{has_next_page:true}})
  })
  const result=await catalog(new URLSearchParams('feed=anime'),{})
  assert.equal(result.items[0].episodes,12)
  assert.equal(result.items[0].id,'mal-1')
  assert.equal(result.more,true)
})
