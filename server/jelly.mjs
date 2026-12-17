import { randomUUID } from 'node:crypto'
import { Readable } from 'node:stream'
import { pipeline } from 'node:stream/promises'

const handles = new Map()
const idPattern = /^[a-f0-9-]{32,36}$/i
const limit = 60
function fail(res, status) {
  res.writeHead(status, {'Content-Type':'application/json'})
  res.end(JSON.stringify({error:'Jellyfin media unavailable'}))
}

function film(item) {
  const streams = item.MediaStreams || []
  const video = streams.find(s => s.Type === 'Video') || {}
  const tracks = type => streams.filter(s => s.Type === type && (type !== 'Subtitle' || s.IsTextSubtitleStream))
    .map(s => ({ index:s.Index, name:s.DisplayTitle || s.Language || String(s.Index) }))
  const base = '/api/jelly/' + item.Id
  const series = item.SeriesName
  return {
    id:'jf-' + item.Id, title:series ? series + ' · S' + item.ParentIndexNumber + ' E' + item.IndexNumber + ' · ' + item.Name : item.Name,
    year:item.ProductionYear, genres:item.Genres || [], synopsis:item.Overview || '',
    art:item.ImageTags?.Primary ? base + '/image' : '', src:base + '/direct',
    seconds:(item.RunTimeTicks || 0)/1e7, width:video.Width || 0, height:video.Height || 0,
    media:{ series, seriesId:item.SeriesId, season:item.ParentIndexNumber, episode:item.IndexNumber,
      tmdb:series ? undefined : item.ProviderIds?.Tmdb, mal:item.ProviderIds?.MyAnimeList,
      audio:tracks('Audio'), subtitles:tracks('Subtitle') },
  }
}

// Keep all downstream URLs, including Jellyfin's session tokens, server-side.
function manifest(text, current, base, id, scope) {
  function handle(path) {
    const target = new URL(path, current)
    if (target.origin !== base.origin || !target.pathname.toLowerCase().startsWith((base.pathname + 'Videos/' + id + '/').toLowerCase())
      || /%|\\/.test(target.pathname)) throw Error('Unexpected media path')
    const token = randomUUID()
    if (handles.size >= 30000) handles.delete(handles.keys().next().value)
    handles.set(token,{target,scope,until:Date.now()+8*3600000})
    return '/api/jelly/' + id + '/part/' + token
  }
  if (!text.startsWith('#EXTM3U') || text.length > 4e6) throw Error('Invalid playlist')
  return text.split(/\r?\n/).map(line => line.startsWith('#')
    ? line.replace(/URI="([^"]+)"/g, (_, uri) => 'URI="' + handle(uri) + '"')
    : line.trim() ? handle(line.trim()) : '').join('\n')
}

export async function jelly(req,res,url,env) {
  res.setHeader('Cache-Control','private, no-store')
  res.setHeader('X-Content-Type-Options','nosniff')
  if (!['GET','HEAD'].includes(req.method)) return fail(res,405)
  const {JELLYFIN_URL:host,JELLYFIN_API_KEY:key,JELLYFIN_USER_ID:user} = env
  if (!host || !key || !user || !idPattern.test(user)) return fail(res,503)
  const abort = new AbortController()
  res.on('close',()=>abort.abort())
  try {
    const base = new URL(host.replace(/\/+$/,'')+'/')
    const scope = base.href + ':' + user
    const get = (path,headers={},method='GET') => fetch(new URL(path,base),{
      method,headers:{'X-Emby-Token':key,...headers},redirect:'error',signal:abort.signal,
    })
    const q = url.searchParams
    if (url.pathname === '/api/jelly/library') {
      const page = Number(q.get('page') ?? 1)
      if (!Number.isInteger(page) || page < 1 || page > 100000) return fail(res,400)
      const data = await library(page,env)
      res.setHeader('Content-Type','application/json')
      return res.end(JSON.stringify(data))
    }
    const [, , , id, action, part] = url.pathname.split('/')
    if (!idPattern.test(id)) return fail(res,404)
    let target
    if (action === 'part') {
      const entry = handles.get(part)
      if (!entry || entry.scope !== scope || entry.until < Date.now() || !entry.target.pathname.toLowerCase().includes('/videos/'+id.toLowerCase()+'/')) return fail(res,404)
      target = entry.target
    } else {
      const item = await get('Users/'+user+'/Items/'+id)
      if (!item.ok) return fail(res,404)
      const data = await item.json()
      if (!['Movie','Episode'].includes(data.Type) || data.UserData?.PlayAccess === 'None') return fail(res,404)
      const source = data.MediaSources?.[0]?.Id || id
      if (!idPattern.test(source)) return fail(res,404)
      const videos = 'Videos/'+id+'/'
      if (action === 'direct') target = videos+'stream?static=true&mediaSourceId='+source
      else if (action === 'image') target = 'Items/'+id+'/Images/Primary?maxWidth=960&format=Webp'
      else if (action === 'subtitle' && /^\d{1,4}$/.test(part)) target = videos+source+'/Subtitles/'+part+'/Stream.vtt'
      else if (action === 'hls') {
        const height = q.get('height') || '1080'
        const rates = {480:'1500000',720:'3500000',1080:'8000000',2160:'25000000'}
        if (!Object.hasOwn(rates,height)) return fail(res,400)
        const params = new URLSearchParams({mediaSourceId:source,playSessionId:randomUUID().replaceAll('-',''),
          deviceId:'webflex',videoCodec:'h264',audioCodec:'aac',maxHeight:height,videoBitRate:rates[height],
          audioBitRate:'192000',segmentContainer:'ts',minSegments:'1',breakOnNonKeyFrames:'true'})
        if (/^\d{1,4}$/.test(q.get('audio'))) params.set('audioStreamIndex',q.get('audio'))
        target = videos+'master.m3u8?'+params
      } else return fail(res,404)
      target = new URL(target,base)
    }
    const playlist = target.pathname.endsWith('.m3u8')
    const range = req.headers.range
    const result = await get(target,!playlist && /^bytes=\d*-\d*$/.test(range) ? {Range:range} : {},req.method)
    if (!result.ok) return fail(res,result.status===416?416:502)
    if (playlist) {
      const body = req.method==='HEAD' ? '' : manifest(await result.text(),target,base,id,scope)
      if (body.includes(key)) return fail(res,502)
      res.setHeader('Content-Type','application/vnd.apple.mpegurl')
      return res.end(body)
    }
    const type = result.headers.get('content-type') || 'application/octet-stream'
    if (!/^(video\/|audio\/|image\/(webp|jpeg|png)|text\/vtt|application\/octet-stream)/i.test(type)) return fail(res,502)
    res.statusCode = result.status
    res.setHeader('Content-Type',type)
    for (const name of ['content-length','accept-ranges','content-range']) {
      if (result.headers.has(name) && !result.headers.has('content-encoding')) res.setHeader(name,result.headers.get(name))
    }
    if (!result.body) return res.end()
    await pipeline(Readable.fromWeb(result.body),res)
  } catch {
    if (!res.headersSent && !res.destroyed) fail(res,502)
    else res.destroy()
  }
}

export async function library(page,env) {
  const user = env.JELLYFIN_USER_ID
  const base = new URL(env.JELLYFIN_URL.replace(/\/+$/,'')+'/')
  const result = await fetch(new URL('Items?' + new URLSearchParams({
    userId:user,recursive:'true',includeItemTypes:'Movie,Episode',sortBy:'DateCreated,SortName',
    sortOrder:'Descending',fields:'Overview,Genres,MediaStreams,ProviderIds',startIndex:String((page-1)*limit),limit:String(limit)
  }),base), {headers:{'X-Emby-Token':env.JELLYFIN_API_KEY},redirect:'error',signal:AbortSignal.timeout(15000)})
  if (!result.ok) throw Error('Jellyfin library unavailable')
  const data = await result.json()

  return {items:data.Items.filter(i=>idPattern.test(i.Id) && !i.IsPlaceHolder && i.LocationType !== 'Virtual').map(film),more:data.TotalRecordCount>page*limit}
}
