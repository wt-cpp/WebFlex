import { lazy, Suspense, useEffect, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { Bell, Check, ChevronDown, Clapperboard, FolderPlus, History, ListPlus, MonitorPlay, Search, X } from 'lucide-react'
import { Card, LiveDetails, Details, Hero, Modal, NetflixDetails, Shelf, type Watch } from './Browse'
import { chartWeek, featured, films, movies, popularMovies, popularShows, releases, searchable, sgMovies, sgShows, shows, trending, type CatalogItem, type LiveTitle, type Film } from './catalog'
import { forgetLocal, importVideo, loadLocal } from './library'
import { AccountPanel, useAccount, useCloud } from './Accounts'
import { order, sections, unique, useFeeds } from './feeds'
const Player = lazy(()=>import('./Player').then(m=>({default:m.Player})))
import '@fontsource/anton/latin-400.css'
import '@fontsource/bebas-neue/latin-400.css'
import '@fontsource/cinzel/latin-700.css'
import '@fontsource/bangers/latin-400.css'
import '@fontsource-variable/orbitron'
import './style.css'
import './player.css'
import './responsive.css'
import './live.css'

const pages = ['Home', 'TV Shows', 'Movies', 'Anime', 'New & Popular', 'My List', 'Local Videos'] as const
type Page = typeof pages[number] | 'Continue Watching' | 'Search' | 'Favourites' | 'History' | 'Jellyfin'
type Menu = 'profile' | 'menu' | 'new' | null
const allMovies = [...movies, ...films]
const allGenres = 'All genres'
const profiles = ['Alex', 'Guest']

function Avatar({name}: {name: string}) {
  return <svg className="avatar" viewBox="0 0 34 34" aria-hidden="true">
    <rect width="34" height="34" rx="5" fill={name === 'Alex' ? '#197ac8' : '#9054b5'}/>
    <g fill="white"><circle cx="7" cy="13" r="1.6"/><circle cx="25" cy="13" r="1.6"/></g>
    <path d="M12 21Q19 26 26 20" fill="none" stroke="white" strokeWidth="2" strokeLinecap="round"/>
  </svg>
}

function App() {
  const account = useAccount()
  if(!account.ready) return <div className="bones" role="status">Loading WebFlex…</div>
  return <Session key={account.user || 'guest'} {...account}/>
}
function Session({user,media}:{user:string|null,media:boolean}) {
  const [profile,switchProfile] = useCloud('wf-profile',profiles[0],user)
  const [local, setLocal] = useState<Film[]>([])
  const [ready, setReady] = useState(false)
  const [message, alert] = useState('')
  useEffect(() => {
    loadLocal().then(setLocal).catch(() => alert('Browser storage unavailable. Added videos will last for this session.'))
      .finally(() => setReady(true))
  }, [])
  return <Browser key={profile} {...{profile, switchProfile, local, setLocal, ready, message, alert,user,media}}/>
}

function Browser({profile, switchProfile, local, setLocal, ready, message, alert,user,media}: {
  user:string|null, media:boolean
  profile: string, switchProfile: (name:string) => void, local: Film[], setLocal: (films:Film[]) => void,
  ready: boolean, message: string, alert: (value:string) => void
}) {
  const [page, setPage] = useState<Page>('Home')
  const [menu, setMenu] = useState<Menu>(null)
  const [scrolled, setScrolled] = useState(false)
  const [title, info] = useState<CatalogItem | null>(null)
  const [playing, play] = useState<{film:Film, start:number} | null>(null)
  const [query, search] = useState('')
  const [genre, filter] = useState(allGenres)
  const [source, setSource] = useState('All sources')
  const [list, setList] = useCloud<string[]>('wf-list-' + profile, [],user)
  const [favourites,like] = useCloud<string[]>('wf-likes-'+profile,[],user)
  const [history,record] = useCloud<string[]>('wf-history-'+profile,[],user)
  const [autoplay,auto] = useCloud('wf-autoplay-'+profile,true,user)
  const [saved,remember] = useCloud<LiveTitle[]>('wf-titles-'+profile,[],user)
  const [account,open] = useState(false)
  const [syncError,warn] = useState(false)
  useEffect(()=>{
    const handler=()=>warn(true)
    window.addEventListener('wf-sync-error',handler)
    return ()=>window.removeEventListener('wf-sync-error',handler)
  },[])
  const {feeds,library,live,config,load,offline} = useFeeds(media,query)
  const [progress, setProgress] = useCloud<Record<string,number>>('wf-progress-' + profile, {},user)
  const [seen, setSeen] = useCloud('wf-notifications-' + profile, false,user)
  const [adding, setAdding] = useState(false)
  const [drag, setDrag] = useState(false)
  const input = useRef<HTMLInputElement>(null)
  const header = useRef<HTMLElement>(null)
  const previous = useRef<Page>('Home')
  const all: CatalogItem[] = [...new Map([...shows,...allMovies,...saved,...live,...library,...local].map(item=>[item.id,item])).values()].reverse()
  const active = playing?.film
  const next = active?.media?.seriesId ? library.filter(f=>f.media?.seriesId===active.media?.seriesId && order(f,active)>0).sort(order)[0] : undefined
  const find = (ids: string[]) => ids.flatMap(id => all.find(f => f.id === id) ?? [])
  const continued = find(Object.keys(progress).reverse())

  const interests = new Set(find([...favourites,...history,...list]).flatMap(f=>f.genres))
  const recommended = unique(all.filter(f=>!history.includes(f.id) && !list.includes(f.id) && f.genres.some(g=>interests.has(g))))
    .sort((a,b)=>b.genres.filter(g=>interests.has(g)).length-a.genres.filter(g=>interests.has(g)).length).slice(0,16)
  const banner = all.find(f=>f.id===config.featured && !('href' in f) && f.art) as Film|LiveTitle|undefined
  const banners = unique([...(banner?[banner]:[]),...(feeds.trending?.items || []).filter(i=>i.art).slice(0,2),...featured,...(feeds.anime?.items || []).filter(i=>i.art).slice(0,1)])
  function pin(f:CatalogItem) {
    if('provider' in f && !saved.some(i=>i.id===f.id)) remember([{...f,synopsis:f.synopsis.slice(0,600)},...saved].slice(0,80))
  }
  function go(next: Page) {
    if (page !== 'Search') previous.current = page
    search('')
    filter(allGenres)
    setSource('All sources')
    setMenu(null)
    setPage(next)
    window.scrollTo({top: 0, behavior: 'instant'})
  }
  function toggleMenu(value: Menu) { setMenu(menu === value ? null : value) }
  useEffect(() => {
    const scroll = () => setScrolled(window.scrollY > 28)
    const click = (e: PointerEvent) => {
      if (!header.current?.contains(e.target as Node)) setMenu(null)
    }
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !document.querySelector('dialog[open]')) {
        if (menu) setMenu(null)
        else if (page === 'Search') go(previous.current)
      }
    }
    window.addEventListener('scroll', scroll)
    window.addEventListener('pointerdown', click)
    window.addEventListener('keydown', key)
    return () => {
      window.removeEventListener('scroll', scroll)
      window.removeEventListener('pointerdown', click)
      window.removeEventListener('keydown', key)
    }
  }, [page, menu])

  function saveTime(film: Film, seconds: number) {
    const next = {...progress}
    delete next[film.id]
    if (seconds >= 1 && film.seconds - seconds > Math.min(4, film.seconds * 0.05)) next[film.id] = seconds
    setProgress(next)
  }
  function leave(position: number) {
    if (playing) saveTime(playing.film, position)
    play(null)
  }
  const watch: Watch = {
    list, progress, info, library, favourites,
    like(f) {
      pin(f)
      like(favourites.includes(f.id)?favourites.filter(id=>id!==f.id):[f.id,...favourites])
    },
    play(film, restart) {
      record([film.id,...history.filter(id=>id!==film.id)].slice(0,100))
      info(null)
      if (restart) saveTime(film, 0)
      play({film, start: restart ? 0 : progress[film.id] || 0})
    },
    save(film) {
      pin(film)
      setList(list.includes(film.id) ? list.filter(id => id !== film.id) : [film.id, ...list])
    },
  }

  async function add(files: File[]) {
    if (!files.length || adding || !ready) return
    setAdding(true)
    alert('')
    const notices = []
    let items = local
    for (const file of files) {
      try {
        const film = await importVideo(file, items)
        items = [film, ...items]
        if (film.temporary) notices.push(file.name + ' will play for this session only. Browser storage is unavailable or full.')
      } catch (error) {
        notices.push(file.name + ' — ' + (error instanceof Error ? error.message : 'Couldn’t add this file.'))
      }
    }
    setLocal(items)
    setAdding(false)
    alert(notices.join(' '))
  }
  async function remove(film: Film) {
    try {
      await forgetLocal(film)
      setLocal(local.filter(f => f.id !== film.id))
      setList(list.filter(id => id !== film.id))
      saveTime(film, 0)
      info(null)
    } catch { alert('Couldn’t remove the video from browser storage. Please try again.') }
  }

  const nav = pages.map(item => <button key={item} aria-current={item === page ? 'page' : undefined} onClick={() => go(item)}>{item}</button>)
  const localPage = page === 'Local Videos'
  const browse = live.filter(f=>f.provider==='TMDB')
  const catalog:CatalogItem[] = page==='Jellyfin'? library : page==='Anime'?unique(live.filter(f=>f.provider==='Jikan')) :
    page==='TV Shows'?unique([...library.filter(f=>f.media?.series),...browse.filter(f=>f.kind==='TV Show'),...shows]) :
    source==='WebFlex'?films:source==='Netflix'?movies:unique([...library.filter(f=>!f.media?.series),...browse.filter(f=>f.kind==='Movie'),...allMovies])
  const keys = page==='Search'?['search','animeSearch']:page==='Anime'?['anime','airing','season']:page==='Jellyfin'?['jelly']:
    page==='TV Shows'?['tv']:page==='Movies'&&source==='All sources'?['movies','marvel','dc','hollywood','action','rated','upcoming']:[]
  function controls(key:string) {
    const feed = feeds[key]
    if(!feed) return null
    if(feed.loading) return <div key={key} className="bones" aria-label={'Loading '+sections[key]} role="status"/>
    if(!feed.more && !feed.failed) return null
    return <button className="more-feed" key={key} onClick={()=>load(key,feed.failed?feed.page:feed.page+1,page==='Search'?query:'')}>
      {feed.failed?'Retry':'Load more'} · {sections[key]}</button>
  }
  function shelf(key:string) {
    const feed=feeds[key]
    if(!feed) return null
    return <div key={key}><Shelf title={sections[key]} movies={feed.items} watch={watch}/>
      {(feed.failed||feed.loading) && controls(key)}</div>
  }
  const groups = [allGenres, ...new Set(catalog.flatMap(f => f.genres).sort())]
  const grid = page==='Favourites'?find(favourites):page==='History'?find(history):page === 'My List' ? find(list) : localPage ? local : page === 'Continue Watching' ? continued :
    page === 'Search' ? unique(all.filter(f => searchable([f.title, f.year, ...f.genres, 'provider' in f?f.provider:'href' in f ? f.kind + ' Netflix' : 'WebFlex'].join(' ')).includes(searchable(query)) || (query.length>1 && [feeds.search,feeds.animeSearch].some(r=>r?.items.includes(f as Film|LiveTitle))))) :
    catalog.filter(f => genre === allGenres || f.genres.includes(genre))

  return <>
    <header ref={header} className={scrolled || page !== 'Home' ? 'solid' : ''}>
      <button className="brand" aria-label="WebFlex home" onClick={() => go('Home')}>WEBFLEX</button>
      <nav>{nav}</nav>
      <div className="mobile-menu">
        <button onClick={() => toggleMenu('menu')} aria-expanded={menu === 'menu'}>Browse <ChevronDown size={16}/></button>
        {menu === 'menu' && <div className="popover">{nav}</div>}
      </div>
      <div className="tools">
        {page === 'Search' ? <div className="searchbox"><Search/>
          <input type="search" maxLength={100} list="suggestions" placeholder="Titles, genres, years" aria-label="Search movies and shows" autoFocus
            value={query} onChange={e => search(e.target.value)}/>
          <datalist id="suggestions">{grid.slice(0,8).map(f=><option key={f.id} value={f.title}/>)}</datalist>
          <button className="icon" aria-label="Close search" onClick={() => go(previous.current)}><X/></button>
        </div> : <button aria-label="Search" className="icon" onClick={() => go('Search')}><Search/></button>}
        <div className="anchor">
          <button className="icon" aria-label="Notifications" aria-expanded={menu === 'new'}
            onClick={() => { toggleMenu('new'); setSeen(true) }}><Bell/>{!seen && <i/>}</button>
          {menu === 'new' && <div className="popover notifications">
            <strong>New on WebFlex</strong>
            {releases.slice(0, 3).map(f => <button key={f.id} onClick={() => { setMenu(null); info(f) }}>
              <img src={f.art} alt=""/><span>{f.title}<small>{f.genres.join(' · ')}</small></span>
            </button>)}
          </div>}
        </div>
        <div className="anchor">
          <button className="profile" aria-label={'Profile, ' + profile} aria-expanded={menu === 'profile'}
            onClick={() => toggleMenu('profile')}><Avatar name={profile}/><span/></button>
          {menu === 'profile' && <div className="popover">
            <strong>Profiles</strong>
            {profiles.map(name => <button disabled={adding} key={name} onClick={() => {setMenu(null); window.scrollTo(0,0); switchProfile(name)}}>
              <Avatar name={name}/>{name}{profile === name && <Check size={18}/>}
            </button>)}
            <hr/>
            <button onClick={()=>{setMenu(null);open(true)}}>Account &amp; settings</button>
            <button onClick={()=>go('Favourites')}>Favourites</button>
            <button onClick={()=>go('History')}>History</button>
            {media && <button onClick={()=>go('Jellyfin')}>Jellyfin</button>}
            <button onClick={() => go('Continue Watching')}><History/>Continue Watching</button>
            <button onClick={() => go('Local Videos')}><MonitorPlay/>Local Videos</button>
          </div>}
        </div>
      </div>
    </header>
    <main>
      {page === 'Home' ? <>
        <Hero watch={watch} featured={banners}/>
        <div className="shelves">
          <Shelf title="Continue Watching" movies={continued} watch={watch}/>
          {offline && <p role="status" className="note">Live sources unavailable. Showing the saved catalogue.</p>}
          {feeds.trending?.items.length?shelf('trending'):<Shelf title="Trending Now" movies={trending} watch={watch}/>}
          {feeds.jelly?shelf('jelly'):<Shelf title="Recently Added" movies={[...local,...releases.slice(0,6)]} watch={watch}/>}
          {feeds.trending?.failed && controls('trending')}
          <Shelf title="Recommended for You" movies={recommended} watch={watch}/>
          {['movies','anime','marvel','dc','hollywood','tv','action','rated','upcoming','airing','season'].map(shelf)}
          {!feeds.tv?.items.length && <Shelf title="TV Series" movies={popularShows} watch={watch}/>}
          {!feeds.action?.items.length && <Shelf title="Action and Adventure" movies={allMovies.filter(f=>f.genres.some(g=>g==='Action'||g==='Adventure'))} watch={watch}/>}
          <Shelf title="Play on WebFlex" movies={releases} watch={watch}/>
          <Shelf title="My List" movies={find(list)} watch={watch}/>
          <Shelf title="Local Videos" movies={local} watch={watch}/>
          <Shelf title="Top 10 Movies in Singapore" movies={sgMovies} watch={watch} ranked/>
          {!feeds.movies?.items.length && <Shelf title="Popular Movies" movies={popularMovies} watch={watch}/>}
          <Shelf title="Sci-Fi & Fantasy" movies={unique(all.filter(f => f.genres.includes('Sci-Fi') || f.genres.includes('Fantasy'))).reverse()} watch={watch}/>
        </div>
      </> : page === 'New & Popular' ? <div className="collection">
        <h1>New & Popular</h1>
        {['trending','upcoming','season'].map(shelf)}
        <p className="note">Netflix Singapore archive · {chartWeek}</p>
        <Shelf title="Top 10 Movies in Singapore" movies={sgMovies} watch={watch} ranked/>
        <Shelf title="Popular TV Shows in Singapore" movies={sgShows} watch={watch}/>
        <Shelf title="Global TV Hits" movies={popularShows} watch={watch}/>
        <Shelf title="Global Movie Hits" movies={popularMovies} watch={watch}/>
        <Shelf title="Latest on WebFlex" movies={releases.slice(0, 8)} watch={watch}/>
      </div> : <div className={'collection' + (drag ? ' dragging' : '')}
        onDragOver={e => { if (localPage) {e.preventDefault(); setDrag(true)} }}
        onDragLeave={e => { if (!e.currentTarget.contains(e.relatedTarget as Node)) setDrag(false) }}
        onDrop={e => { if (localPage) {e.preventDefault(); setDrag(false); void add([...e.dataTransfer.files])} }}>
        <div className="collection-top">
          <h1>{page === 'Search' ? query.trim() ? 'Search results' : 'Explore movies and shows' : page}</h1>
          {(page === 'Movies' || page === 'TV Shows' || page==='Anime'||page==='Jellyfin') && <div className="filters">
            {page === 'Movies' && <select aria-label="Filter by source" value={source}
              onChange={e => { setSource(e.target.value); filter(allGenres) }}>
              <option>All sources</option><option>WebFlex</option><option>Netflix</option>
            </select>}
            <select aria-label="Filter by genre" value={genre} onChange={e => filter(e.target.value)}>
              {groups.map(g => <option key={g}>{g}</option>)}
            </select>
          </div>}
          {localPage && <>
            <input type="file" hidden multiple ref={input} accept="video/*,.mkv,.m4v" onChange={e => {
              void add(Array.from(e.target.files ?? [])); e.target.value = ''
            }}/>
            <button className="btn primary" disabled={!ready || adding} onClick={() => input.current?.click()}><FolderPlus/>{adding ? 'Adding…' : 'Add videos'}</button>
          </>}
        </div>
        {localPage && <p className="note">Drop videos here or select files. Original copies stay in this browser and are shared by local profiles.</p>}
        {localPage && message && <p role="status" className="note">{message}</p>}
        {grid.length ? <div className="grid">
          {grid.map(f => <Card film={f} watch={watch} key={f.id}/>)}
        </div> : keys.some(k=>feeds[k]?.loading)?null:<div className="empty">
          {localPage ? <MonitorPlay/> : page === 'My List' ? <ListPlus/> : <Clapperboard/>}
          <h2>{localPage ? 'Your local library' : page === 'Search' ? 'No matches found' : page === 'My List' ? 'Your list is empty' : page==='Continue Watching'?'Nothing to resume yet':'No titles here yet'}</h2>
          <p>{localPage ? 'For best compatibility, try an H.264 MP4 or WebM file.' : page === 'Search' ? 'Try another title, year or genre.' :
            page === 'My List' ? 'Select + on a movie or show to save it here.' : page==='Continue Watching'?'Videos you pause on WebFlex will appear here.':'Try another filter or check your media sources.'}</p>
          {!localPage && <button className="btn secondary" onClick={() => go('Movies')}>Browse Movies</button>}
        </div>}
        <div className="feed-tools">{keys.map(controls)}</div>
      </div>}
    </main>
    {syncError && <button className="sync-error" onClick={()=>warn(false)}>Cloud save failed. Sign in again to reconnect. ×</button>}
    {account && <Modal label="Account and settings" close={()=>open(false)}><div>
      <AccountPanel/>
      <label className="pref"><input type="checkbox" checked={autoplay} onChange={e=>auto(e.target.checked)}/> Autoplay next episode</label>
    </div></Modal>}
    <footer aria-label="Credits"><a href="https://www.themoviedb.org/" rel="noreferrer" target="_blank"><img src="/tmdb.svg" alt="TMDB"/></a>Anime via Jikan · This product uses the TMDB API but is not endorsed or certified by TMDB. <br/>Open films by <a href="https://studio.blender.org/films/" target="_blank" rel="noreferrer">Blender Studio</a> · Charts and previews from <a href="https://www.netflix.com/tudum/top10/singapore" target="_blank" rel="noreferrer">Netflix</a> · <a href="/credits.txt" target="_blank" rel="noreferrer">Credits and licenses</a></footer>
    {title && <Modal label={title.title} close={() => info(null)}>
      {'provider' in title?<LiveDetails item={title} watch={watch}/>:'href' in title ? <NetflixDetails film={title} watch={watch}/> :
        <Details film={title} watch={watch} remove={() => void remove(title)} clear={() => saveTime(title, 0)}/>}
    </Modal>}
    {playing && <Modal player label={playing.film.title} close={() => play(null)}>
      <Suspense fallback={<p role="status">Loading player…</p>}><Player key={playing.film.id} {...playing} autoplay={autoplay} next={next?()=>watch.play(next):undefined} close={leave} save={time => saveTime(playing.film, time)}/></Suspense>
    </Modal>}
  </>
}

createRoot(document.getElementById('root')!).render(<App/>)
