import { useEffect, useState } from 'react'
import { searchable, type CatalogItem, type Film, type LiveTitle } from './catalog'

export const sections:Record<string,string> = {
  trending:'Trending Now', movies:'Popular Movies', marvel:'Marvel Cinematic Universe',
  dc:'DC Universe', hollywood:'Hollywood Movies', anime:'Popular Anime', tv:'TV Series', action:'Action and Adventure',
  rated:'Top Rated', upcoming:'Upcoming Releases', airing:'Trending Anime', season:'Seasonal Anime',
  jelly:'Recently Added', search:'Movie and TV results', animeSearch:'Anime results',
}
type Entry = LiveTitle|Film
type Feed = {items:Entry[],more?:boolean,loading?:boolean,failed?:boolean,page:number}
type Config = {sources:string[],featured?:string}
export function unique<T extends CatalogItem>(items:T[]) {
  const keys = new Set<string>()
  return items.filter(i=>{
    const key = 'src' in i ? i.id : [searchable(i.title),i.kind,i.year].join('-')
    if (keys.has(key)) return false
    keys.add(key)
    return true
  })
}
export async function getFeed(key:string,page=1,q='',signal?:AbortSignal):Promise<Feed> {
  const path = key==='jelly' ? '/api/jelly/library?page='+page :
    '/api/catalog?'+new URLSearchParams({feed:key,page:String(page),q})
  const response = await fetch(path,{signal})
  if(!response.ok) throw Error('Unavailable')
  return {...await response.json(),page}
}

export function useFeeds(media:boolean,query:string) {
  const [config,setConfig] = useState<Config>({sources:[]})
  const [feeds,set] = useState<Record<string,Feed>>({})
  const [offline,fail] = useState(false)
  async function load(key:string,page=1,q='',signal?:AbortSignal) {
    const before = page>1 ? feeds[key].items : []
    const update = (state:Feed)=>set(old=>({...old,[key]:state}))
    update({items:before,loading:true,page})
    try {
      const data = await getFeed(key,page,q,signal)
      if(!signal?.aborted) update({...data,items:unique([...before,...data.items])})
    } catch {
      if(!signal?.aborted) update({items:before,failed:true,page})
    }
  }
  useEffect(()=>{
    fetch('/api/config').then(r=>r.json()).then(data=>{
      if(!data.sources) throw Error()
      setConfig(data)
      for(const key of Object.keys(sections)) {
        if(key==='search'||key==='animeSearch') continue
        const source = key==='jelly'?'jellyfin':['anime','airing','season'].includes(key)?'jikan':'tmdb'
        if(data.sources.includes(source) && (key!=='jelly'||media)) void load(key)
      }
    }).catch(()=>fail(true))
  },[media])
  useEffect(()=>{
    const controller = new AbortController()
    set(old=>Object.fromEntries(Object.entries(old).filter(([key])=>!['search','animeSearch'].includes(key))))
    const timer = setTimeout(()=>{
      if(query.trim().length<2) return
      if(config.sources.includes('tmdb')) void load('search',1,query,controller.signal)
      if(config.sources.includes('jikan')) void load('animeSearch',1,query,controller.signal)
    },450)
    return ()=>{clearTimeout(timer);controller.abort()}
  },[query,config])
  // Fetch additional episodes without blocking the first paint.
  useEffect(()=>{
    const current=feeds.jelly
    if(!current?.more || current.page>=5) return
    const timer=setTimeout(()=>void load('jelly',current.page+1),350)
    return ()=>clearTimeout(timer)
  },[feeds.jelly])
  const library = (feeds.jelly?.items || []) as Film[]
  const live = Object.entries(feeds).filter(([key])=>key!=='jelly').flatMap(([,feed])=>feed.items) as LiveTitle[]
  return {config,feeds,load,library,live,offline}
}

export function matches(title:LiveTitle,library:Film[]) {
  const [kind,id] = title.id.split('-')
  return library.filter(f=>{
    const m = f.media
    if(!m || !!m.series !== (title.kind==='TV Show')) return false
    const providerId = kind==='mal'?m.mal:m.tmdb
    if(providerId) return String(providerId)===id
    return searchable(m.series || f.title)===searchable(title.title) &&
      (!!m.series || !title.year || !f.year || title.year===f.year)
  }).sort(order)
}
export function order(a:Film,b:Film) {
  return (a.media?.season??0)-(b.media?.season??0) || (a.media?.episode??0)-(b.media?.episode??0)
}
