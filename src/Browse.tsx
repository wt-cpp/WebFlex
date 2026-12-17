import { useEffect, useRef, useState, type ReactNode } from 'react'
import { ArrowUpRight, Check, ChevronLeft, ChevronRight, Info, Play, Plus, Trash2, X } from 'lucide-react'
import { chartSources, chartWeek, clock, featured as originals, type LiveTitle, quality, type CatalogItem, type Film, type NetflixTitle } from './catalog'

import { getFeed, matches } from './feeds'

export interface Watch {
  list: string[]
  library: Film[]
  favourites:string[]
  like:(film:CatalogItem)=>void
  progress: Record<string, number>
  save: (film: CatalogItem) => void
  info: (film: CatalogItem) => void
  play: (film: Film, restart?: boolean) => void
}

function Title({ film }: {film: Film}) {
  const [main, sub] = film.title.split(': ')
  return <span className={'title-art ' + (film.id === 'hero' ? 'hero-name' : film.uuid ? film.id : 'personal')}>
    {film.id === 'charge' ?
      <svg viewBox="0 0 596 110" aria-label="Charge" role="img" fill="currentColor">
        <g transform="translate(14 3) skewX(-7)">
          <path d="M0 17 17 0H84V20H30L23 27V78L29 84H84V104H15L0 89Z"/>
          <path d="M98 0H121V41H158V0H181V104H158V61H121V104H98Z"/>
          <path d="M192 104 233 0H260L300 104H275L246 25 218 104Z"/>
          <path d="M311 0H382L397 15V50L381 65 403 104H376L355 66H334V104H311V46H368L374 40V25L369 20H311Z"/>
          <path d="M413 16 429 0H498V20H443L436 27V78L442 84H476V62H455V43H499V104H429L413 88Z"/>
          <path d="M515 0H580V20H515ZM515 41H572V61H538V84H580V104H515Z"/>
        </g>
      </svg> : <>{main}{sub && <small>{sub}</small>}</>}
  </span>
}

function Metadata({film}: {film: Film}) {
  return <div className="meta">
    {film.year && <span>{film.year}</span>}
    <span>{film.seconds >= 60 ? Math.round(film.seconds / 60) + ' min' : clock(film.seconds)}</span>
    <span>{film.genres.join(' · ')}</span>
    <span className="badge">{quality(film.width, film.height)}</span>
  </div>
}

function SaveButton({film, watch}: {film: CatalogItem, watch: Watch}) {
  const saved = watch.list.includes(film.id)
  const label = saved ? 'Remove from My List' : 'Add to My List'
  return <><button className="icon list-btn" aria-label={label} title={label} onClick={() => watch.save(film)}>
    {saved ? <Check/> : <Plus/>}
  </button>
    <button className="icon list-btn heart" aria-label="Favourite" aria-pressed={watch.favourites.includes(film.id)}
      onClick={()=>watch.like(film)}>♥</button></>
}

function Actions({film, watch, hero}: {film: Film, watch: Watch, hero?: boolean}) {
  const position = watch.progress[film.id]
  return <div className="actions">
    <button className="btn primary" onClick={() => watch.play(film)}>
      <Play fill="currentColor" strokeWidth={1.5}/>{position ? 'Resume' : 'Play'}
    </button>
    {hero && <button className="btn secondary" onClick={() => watch.info(film)}><Info/>More Info</button>}
    <SaveButton film={film} watch={watch}/>
    {!hero && !!position && <button className="text-button" onClick={() => watch.play(film, true)}>Start over</button>}
  </div>
}

export function Hero({watch,featured=originals}: {watch: Watch,featured?:(Film|LiveTitle)[]}) {
  const [index, set] = useState(0)
  const film = featured[index] ?? featured[0]
  const live = 'provider' in film
  return <section className="hero" aria-label="Featured movies">
    <img key={film.id} className={'hero-bg bg-' + film.id} alt="" src={film.art} fetchPriority="high" />
    <div className="hero-copy" key={'copy-' + film.id}>
      <div className="eyebrow"><img src="/mark.svg" alt="WebFlex"/>{live?film.kind:"Film"}</div>
      <h1 className={live||film.media?'dynamic':''} aria-label={film.title}>{live||film.media?film.title:<Title film={film}/>}</h1>
      {live?<div className="meta">{film.year} · {film.genres.slice(0,3).join(' · ')}</div>:<Metadata film={film}/>}
      <p>{film.synopsis}</p>
      {live?<div className="actions"><button className="btn primary" onClick={()=>watch.info(film)}><Info/>More Info</button><SaveButton film={film} watch={watch}/></div>:<Actions film={film} watch={watch} hero />}
    </div>
    <div className="hero-nav">
      <button className="icon" aria-label="Previous featured movie" onClick={() => set((index + featured.length - 1) % featured.length)}><ChevronLeft/></button>
      {featured.map((f, i) => <button key={f.id} className="dot" aria-label={'Feature ' + f.title}
        aria-pressed={i === index} onClick={() => set(i)}/>)}
      <button className="icon" aria-label="Next featured movie" onClick={() => set((index + 1) % featured.length)}><ChevronRight/></button>
    </div>
  </section>
}

function NetflixArt({film}: {film: NetflixTitle}) {
  const [fallback, setFallback] = useState(false)
  return <>
    <img src={film.art} alt="" loading="lazy" referrerPolicy="no-referrer" onError={event => { event.currentTarget.hidden = true }}/>
    {fallback ? <span className="fallback-title">{film.title}</span> :
      <img className="movie-logo" src={film.logo} loading="lazy" referrerPolicy="no-referrer" alt={film.title} onError={() => setFallback(true)}/>}
    <span className="provider">Netflix <ArrowUpRight size={12}/></span>
  </>
}

export function Card({film, watch, rank}: {film: CatalogItem, watch: Watch, rank?: number}) {
  const position = watch.progress[film.id]
  return <button className={'card' + (rank ? ' ranked' : '')} onClick={() => watch.info(film)} aria-label={film.title}>
    {rank && <span className="rank">{rank}</span>}
    <span className={'picture art-' + film.id}>
      {'href' in film ? <NetflixArt film={film}/> : <>
        {film.art && <img src={film.art} alt="" loading="lazy" onError={e=>{e.currentTarget.hidden=true}}/>}
        {'provider' in film ? <>
          <span className="provider">{matches(film,watch.library).length?'▶ Jellyfin':film.provider}</span>
          <span className="live-title">{film.title}</span>
        </> : <Title film={film}/>}
      </>}
      {watch.list.includes(film.id) && <Check className="saved" size={21} aria-label="In My List"/>}
      {!!position && 'seconds' in film && <span className="progress"><span style={{width: position / film.seconds * 100 + '%'}}/></span>}
    </span>
  </button>
}

export function Shelf({title, movies, watch, ranked}: {title: string, movies: CatalogItem[], watch: Watch, ranked?: boolean}) {
  const row = useRef<HTMLDivElement>(null)
  const [edges, set] = useState({left:false, right:false})
  function measure() {
    const el = row.current!
    set({left: el.scrollLeft > 3, right: el.scrollWidth - el.scrollLeft - el.clientWidth > 3})
  }
  useEffect(() => {
    const resize = new ResizeObserver(measure)
    if (row.current) resize.observe(row.current)
    return () => resize.disconnect()
  }, [movies.length])
  function move(dir: number) {
    const el = row.current!
    const width = el.children[1].getBoundingClientRect().left - el.children[0].getBoundingClientRect().left
    el.scrollBy({left: dir * Math.max(1, Math.floor(el.clientWidth / width)) * width})
  }
  if (!movies.length) return null
  return <section className="shelf" aria-label={title}>
    <h2>{title}</h2>
    <div className="rail">
      <div className="scroller" ref={row} onScroll={measure}>
        {movies.map((film, i) => <Card key={film.id} film={film} watch={watch} rank={ranked ? i + 1 : undefined}/>)}
      </div>
      {edges.left && <button className="scroll-btn left" aria-label={'Previous ' + title} onClick={() => move(-1)}><ChevronLeft/></button>}
      {edges.right && <button className="scroll-btn right" aria-label={'More ' + title} onClick={() => move(1)}><ChevronRight/></button>}
    </div>
  </section>
}

export function Modal({label, children, close, player}: {label: string, children: ReactNode, close: () => void, player?: boolean}) {
  const dialog = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const el = dialog.current!
    el.showModal()
    return () => el.close()
  }, [])
  return <dialog ref={dialog} className={player ? 'cinema' : 'modal'} aria-label={label}
    onClick={e => { if (e.target === e.currentTarget) close() }}
    onCancel={e => { e.preventDefault(); close() }}>
    {children}
    {!player && <button className="icon close" aria-label="Close" onClick={close}><X/></button>}
  </dialog>
}

export function NetflixDetails({film, watch}: {film: NetflixTitle, watch: Watch}) {
  const [preview, setPreview] = useState(false)
  const runtime = film.minutes ? Math.floor(film.minutes / 60) + 'h ' + film.minutes % 60 + 'm' : ''
  const source = 'https://www.netflix.com/tudum/top10/' + chartSources[film.chart]
  return <article className="details netflix-details">
    {preview ? <iframe className="trailer" title={film.title + ' trailer'}
      src={'https://www.youtube-nocookie.com/embed/' + film.trailer + '?autoplay=1&rel=0'}
      allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowFullScreen
      referrerPolicy="strict-origin-when-cross-origin"/> :
      <div className="detail-art"><img src={film.art} alt="" referrerPolicy="no-referrer"
        onError={event => {event.currentTarget.hidden = true}}/></div>}
    <div className="detail-content">
      <h2>{film.title}</h2>
      <div className="meta">
        <span>{film.year}</span><span>{film.kind}</span>
        {runtime && <span>{runtime}</span>}<span>{film.genres.join(' · ')}</span>
      </div>
      <div className="actions">
        <a className="btn primary" href={film.href} target="_blank" rel="noreferrer">Watch on Netflix <ArrowUpRight/></a>
        {film.trailer ? <button className="btn secondary" onClick={() => setPreview(!preview)}>
          {preview ? <><X/>Stop trailer</> : <><Play fill="currentColor"/>Trailer</>}
        </button> : film.previews && <a className="btn secondary" href={film.href + '#lodp-trailers'} target="_blank" rel="noreferrer">Previews <ArrowUpRight/></a>}
        <SaveButton film={film} watch={watch}/>
      </div>
      {preview && <a className="trailer-link" href={'https://www.youtube.com/watch?v=' + film.trailer}
        target="_blank" rel="noreferrer">Open trailer on YouTube ↗</a>}
      <p>{film.synopsis}</p>
      <div className="source">
        Full {film.kind === 'Movie' ? 'movie' : 'episodes'} on Netflix · Membership required · Availability varies by region.
        <br/><a href={source} target="_blank" rel="noreferrer">
          {film.rank ? 'Netflix Singapore Top 10 · ' + chartWeek : 'Netflix Most Popular · All time'}
        </a>
      </div>
    </div>
  </article>
}

export function Details({film, watch, remove, clear}: {
  film: Film, watch: Watch, remove: () => void, clear: () => void
}) {
  const [confirm, setConfirm] = useState(false)
  const position = watch.progress[film.id]
  return <article className="details">
    <div className="detail-art">{film.art && <img src={film.art} alt="" onError={e=>{e.currentTarget.hidden=true}}/>}</div>
    <div className="detail-content">
      <h2>{film.title}</h2>
      <Metadata film={film}/>
      {!!position && <div className="resume"><progress max={film.seconds} value={position}/>{clock(film.seconds - position)} left</div>}
      <Actions film={film} watch={watch}/>
      <p>{film.synopsis}</p>
      <div className="source">{film.width} × {film.height} · {film.media?'Jellyfin source':'Original quality'}
      {film.license && <>
        <br/>© {film.credit} · <a target="_blank" rel="noreferrer" href={'https://studio.blender.org/projects/' + film.id + '/'}>Project</a>
        {' · '}<a target="_blank" rel="noreferrer" href={'https://creativecommons.org/licenses/' + film.license + '/'}>
          CC {film.license.toUpperCase().replace('/', ' ')}
        </a>
      </>}
      {film.temporary && <><br/>Available until you close or refresh this page.</>}
      </div>
      {!!position && <button className="text-button" onClick={clear}>Remove from Continue Watching</button>}
      {!film.uuid && !film.media && (confirm ?
        <div className="confirm"><p>Remove this browser copy? Your original file will stay on your device.</p>
          <button className="btn primary" onClick={remove}>Remove</button>
          <button className="text-button" onClick={() => setConfirm(false)}>Cancel</button>
        </div> :
        <button className="text-button remove" onClick={() => setConfirm(true)}><Trash2 size={17}/>Remove local video</button>)}
    </div>
  </article>
}

export function LiveDetails({item,watch}:{item:LiveTitle,watch:Watch}) {
  const [film,set] = useState(item)
  const [preview,toggle] = useState(false)
  const [failed,fail] = useState(false)
  useEffect(()=>{
    if(item.provider==='Jikan') return
    const controller = new AbortController()
    getFeed(item.id,1,'',controller.signal).then(data=>{
      if(data.items[0] && 'provider' in data.items[0]) set(data.items[0])
    }).catch(()=>fail(true))
    return ()=>controller.abort()
  },[item])
  const playable = matches(film,watch.library)
  return <article className="details netflix-details">
    {preview ? <iframe className="trailer" title={film.title+' trailer'}
      src={'https://www.youtube-nocookie.com/embed/'+film.trailer+'?autoplay=1&rel=0'}
      allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowFullScreen/> :
      <div className="detail-art">{film.art && <img src={film.art} alt="" onError={e=>{e.currentTarget.hidden=true}}/>}</div>}
    <div className="detail-content">
      <h2>{film.title}</h2>
      <div className="meta">{[film.year,film.kind,film.rating && '★ '+film.rating.toFixed(1),film.episodes && film.episodes+' episodes',film.minutes && film.minutes+' min',...film.genres].filter(Boolean).join(' · ')}</div>
      <div className="actions">
        {film.trailer && <button className="btn secondary" onClick={()=>toggle(!preview)}>{preview?'Stop trailer':'Trailer'}</button>}
        <SaveButton film={film} watch={watch}/>
      </div>
      {playable.length ? playable.map(f=><button key={f.id} className="episode" onClick={()=>watch.play(f)}><Play size={16}/>{watch.progress[f.id]?'Resume':'Play'} · {f.title}</button>) :
        <p className="availability">No playable copy found in the loaded library.</p>}
      {failed && <small>Additional details unavailable.</small>}
      <p>{film.synopsis || 'No description available.'}</p>
      {!!film.cast?.length && <p>Cast · {film.cast.join(', ')}</p>}
      <small>{film.provider} · {film.id}</small>
    </div>
  </article>
}
