import { setTimeout as sleep } from 'node:timers/promises'

const feeds = {
  trending: ['trending/all/week'], movies: ['movie/popular'], tv: ['tv/popular'],
  marvel: ['discover/movie', {with_keywords:'180547'}],
  dc: ['discover/movie', {with_keywords:'849'}], hollywood:['discover/movie',{with_origin_country:'US',with_original_language:'en'}],
  action: ['discover/movie',{with_genres:'28|12'}],
  rated: ['movie/top_rated'], upcoming: ['movie/upcoming'],
  anime: ['top/anime',{filter:'bypopularity'}], airing:['top/anime',{filter:'airing'}],
  season:['seasons/now'], search:['search/multi'], animeSearch:['anime'],
}
const cache = new Map()
const pending = new Map()
let available = 0
let cooldown = 0
export function refresh() { cache.clear() }

async function request(path, params, anime, env) {
  const url = new URL(path, anime ? 'https://api.jikan.moe/v4/' : 'https://api.themoviedb.org/3/')
  url.search = new URLSearchParams(params)
  const key = url.href
  const hit = cache.get(key)
  if (hit && hit.until > Date.now()) return hit.value
  if (pending.has(key)) return pending.get(key)
  const task = async () => {
    if (anime) {
      const now = Date.now()
      const start = Math.max(now, available)
      if (start - now > 6500 || now < cooldown) throw new Error('Busy')
      available = start + 1050
      await sleep(start - now)
      if (Date.now() < cooldown) throw new Error('Busy')
    }
    const response = await fetch(url,{signal:AbortSignal.timeout(9000),redirect:'error',
      headers:anime ? {} : {Authorization:'Bearer '+env.TMDB_TOKEN}})
    if (response.status === 429 && anime) cooldown = Date.now()+Math.min(120, Number(response.headers.get('retry-after')) || 30)*1000
    if (!response.ok) throw new Error('Provider unavailable')
    const value = await response.json()
    if (cache.size >= 300) cache.delete(cache.keys().next().value)
    cache.set(key,{until:Date.now()+900000,value})
    return value
  }
  const promise = task().finally(()=>pending.delete(key))
  pending.set(key,promise)
  return promise
}

const trailer = key => /^[\w-]{11}$/.test(key || '') ? key : undefined
const image = (path,size) => /^\/[\w.-]+$/.test(path) ? 'https://image.tmdb.org/t/p/'+size+path : ''
function mapTitle(row,anime,kind,genres) {
  const id = anime ? row.mal_id : row.id
  const poster = anime ? row.images?.webp?.large_image_url || row.images?.jpg?.image_url : image(row.poster_path,'w342')
  const art = anime ? poster : image(row.backdrop_path,'w780') || poster
  return {
    id:(anime?'mal':kind)+'-'+id, provider:anime?'Jikan':'TMDB',
    kind:(anime ? row.type === 'Movie' : kind === 'movie')?'Movie':'TV Show',
    title:row.title_english || row.title || row.name, poster, art,
    year:row.year || Number((row.release_date || row.first_air_date || row.aired?.from)?.slice(0,4)) || undefined,
    synopsis:row.overview || row.synopsis || '', rating:row.score || row.vote_average || undefined,
    genres:row.genres?.map(g=>g.name) || (row.genre_ids || []).map(id=>genres.get(id)).filter(Boolean),
    episodes:row.episodes || row.number_of_episodes, minutes:row.runtime || undefined,
    cast:row.credits?.cast?.slice(0,8).map(c=>c.name),
    trailer:trailer(anime ? row.trailer?.youtube_id : row.videos?.results?.find(v=>v.site==='YouTube' && v.official && v.type==='Trailer')?.key),
  }
}

export async function catalog(params,env,disabled=[]) {
  const feed = params.get('feed')
  const page = Number(params.get('page') ?? 1)
  const query = params.get('q')?.trim()
  const detail = /^(movie|tv|mal)-(\d{1,10})$/.exec(feed)
  if (!Number.isInteger(page) || page<1 || page>500 || (!detail && !Object.hasOwn(feeds,feed))) return null
  const anime = ['anime','airing','season','animeSearch'].includes(feed) || detail?.[1]==='mal'
  if (disabled.includes(anime?'jikan':'tmdb') || (!anime && !env.TMDB_TOKEN)) return {items:[],more:false,disabled:true}
  if (detail) {
    const [,kind,id] = detail
    const row = anime ? (await request('anime/'+id,{},true,env)).data :
      await request(kind+'/'+id,{append_to_response:'credits,videos'},false,env)
    return {items:[mapTitle(row,anime,kind)],more:false}
  }
  const [path,extra] = feeds[feed]
  const options = {page,...extra,...(anime ? {sfw:true} : {include_adult:false})}
  if (feed==='search' || feed==='animeSearch') {
    if (!query || query.length>100) return null
    options[anime?'q':'query'] = query
  }
  const data = await request(path,options,anime,env)
  const genres = new Map()
  if (!anime) await Promise.all(['movie','tv'].map(async kind=>{
    const list = await request('genre/'+kind+'/list',{},false,env).catch(()=>null)
    for(const g of list?.genres || []) genres.set(g.id,g.name)
  }))
  const rows = anime ? data.data : data.results
  const items = rows.filter(r=>!r.adult && r.media_type!=='person' && (r.title || r.name))
    .map(r=>mapTitle(r,anime,r.media_type || (feed==='tv'?'tv':'movie'),genres))
  return {items:[...new Map(items.map(i=>[i.id,i])).values()],more:page<500 && (anime ? data.pagination?.has_next_page : page<data.total_pages)}
}
