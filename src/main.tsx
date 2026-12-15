import { useEffect, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { Bell, Check, ChevronDown, Clapperboard, FolderPlus, History, ListPlus, MonitorPlay, Search, X } from 'lucide-react'
import { Card, Details, Hero, Modal, NetflixDetails, Shelf, type Watch } from './Browse'
import { chartWeek, films, movies, popularMovies, popularShows, releases, searchable, sgMovies, sgShows, shows, trending, type CatalogItem, type Film } from './catalog'
import { forgetLocal, importVideo, loadLocal, useStored } from './library'
import { Player } from './Player'
import '@fontsource/anton/latin-400.css'
import '@fontsource/bebas-neue/latin-400.css'
import '@fontsource/cinzel/latin-700.css'
import '@fontsource/bangers/latin-400.css'
import '@fontsource-variable/orbitron'
import './style.css'
import './player.css'
import './responsive.css'

const pages = ['Home', 'TV Shows', 'Movies', 'New & Popular', 'My List', 'Local Videos'] as const
type Page = typeof pages[number] | 'Continue Watching' | 'Search'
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
  const [profile, switchProfile] = useStored('wf-profile', profiles[0])
  const [local, setLocal] = useState<Film[]>([])
  const [ready, setReady] = useState(false)
  const [message, alert] = useState('')
  useEffect(() => {
    loadLocal().then(setLocal).catch(() => alert('Browser storage unavailable. Added videos will last for this session.'))
      .finally(() => setReady(true))
  }, [])
  return <Browser key={profile} {...{profile, switchProfile, local, setLocal, ready, message, alert}}/>
}

function Browser({profile, switchProfile, local, setLocal, ready, message, alert}: {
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
  const [list, setList] = useStored<string[]>('wf-list-' + profile, [])
  const [progress, setProgress] = useStored<Record<string,number>>('wf-progress-' + profile, {})
  const [seen, setSeen] = useStored('wf-notifications-' + profile, false)
  const [adding, setAdding] = useState(false)
  const [drag, setDrag] = useState(false)
  const input = useRef<HTMLInputElement>(null)
  const header = useRef<HTMLElement>(null)
  const previous = useRef<Page>('Home')
  const all: CatalogItem[] = [...local, ...allMovies, ...shows]
  const find = (ids: string[]) => ids.flatMap(id => all.find(f => f.id === id) ?? [])
  const continued = find(Object.keys(progress).reverse())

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
    list, progress, info,
    play(film, restart) {
      info(null)
      if (restart) saveTime(film, 0)
      play({film, start: restart ? 0 : progress[film.id] || 0})
    },
    save(film) {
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
  const catalog: CatalogItem[] = page === 'TV Shows' ? shows :
    source === 'WebFlex' ? films : source === 'Netflix' ? movies : allMovies
  const groups = [allGenres, ...new Set(catalog.flatMap(f => f.genres).sort())]
  const grid = page === 'My List' ? find(list) : localPage ? local : page === 'Continue Watching' ? continued :
    page === 'Search' ? all.filter(f => searchable([f.title, f.year, ...f.genres, 'href' in f ? f.kind + ' Netflix' : 'WebFlex'].join(' ')).includes(searchable(query))) :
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
          <input type="search" placeholder="Titles, genres, years" aria-label="Search movies and shows" autoFocus
            value={query} onChange={e => search(e.target.value)}/>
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
            <button onClick={() => go('Continue Watching')}><History/>Continue Watching</button>
            <button onClick={() => go('Local Videos')}><MonitorPlay/>Local Videos</button>
          </div>}
        </div>
      </div>
    </header>
    <main>
      {page === 'Home' ? <>
        <Hero watch={watch}/>
        <div className="shelves">
          <Shelf title="Continue Watching" movies={continued} watch={watch}/>
          <Shelf title="Trending Now" movies={trending} watch={watch}/>
          <Shelf title="Popular TV Shows" movies={popularShows} watch={watch}/>
          <Shelf title="Play on WebFlex" movies={releases} watch={watch}/>
          <Shelf title="My List" movies={find(list)} watch={watch}/>
          <Shelf title="Local Videos" movies={local} watch={watch}/>
          <Shelf title="Top 10 Movies in Singapore" movies={sgMovies} watch={watch} ranked/>
          <Shelf title="Popular Movies" movies={popularMovies} watch={watch}/>
          <Shelf title="Sci-Fi & Fantasy" movies={all.filter(f => f.genres.includes('Sci-Fi') || f.genres.includes('Fantasy')).reverse()} watch={watch}/>
        </div>
      </> : page === 'New & Popular' ? <div className="collection">
        <h1>New & Popular</h1>
        <p className="note">Netflix Singapore · {chartWeek}</p>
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
          {(page === 'Movies' || page === 'TV Shows') && <div className="filters">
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
        </div> : <div className="empty">
          {localPage ? <MonitorPlay/> : page === 'My List' ? <ListPlus/> : <Clapperboard/>}
          <h2>{localPage ? 'Your local library' : page === 'Search' ? 'No matches found' : page === 'My List' ? 'Your list is empty' : 'Nothing to resume yet'}</h2>
          <p>{localPage ? 'For best compatibility, try an H.264 MP4 or WebM file.' : page === 'Search' ? 'Try another title, year or genre.' :
            page === 'My List' ? 'Select + on a movie or show to save it here.' : 'Videos you pause on WebFlex will appear here.'}</p>
          {!localPage && <button className="btn secondary" onClick={() => go('Movies')}>Browse Movies</button>}
        </div>}
      </div>}
    </main>
    <footer>Open films by <a href="https://studio.blender.org/films/" target="_blank" rel="noreferrer">Blender Studio</a> · Charts and previews from <a href="https://www.netflix.com/tudum/top10/singapore" target="_blank" rel="noreferrer">Netflix</a> · <a href="/credits.txt" target="_blank" rel="noreferrer">Credits and licenses</a></footer>
    {title && <Modal label={title.title} close={() => info(null)}>
      {'href' in title ? <NetflixDetails film={title} watch={watch}/> :
        <Details film={title} watch={watch} remove={() => void remove(title)} clear={() => saveTime(title, 0)}/>}
    </Modal>}
    {playing && <Modal player label={playing.film.title} close={() => play(null)}>
      <Player {...playing} close={leave} save={time => saveTime(playing.film, time)}/>
    </Modal>}
  </>
}

createRoot(document.getElementById('root')!).render(<App/>)
