import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Check, ChevronLeft, ChevronRight, Info, Play, Plus, Trash2, X } from 'lucide-react'
import { clock, featured, quality, type Film } from './catalog'

export interface Watch {
  list: string[]
  progress: Record<string, number>
  save: (film: Film) => void
  info: (film: Film) => void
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

function Actions({film, watch, hero}: {film: Film, watch: Watch, hero?: boolean}) {
  const saved = watch.list.includes(film.id)
  const position = watch.progress[film.id]
  return <div className="actions">
    <button className="btn primary" onClick={() => watch.play(film)}>
      <Play fill="currentColor" strokeWidth={1.5}/>{position ? 'Resume' : 'Play'}
    </button>
    {hero && <button className="btn secondary" onClick={() => watch.info(film)}><Info/>More Info</button>}
    <button className="icon list-btn" aria-label={saved ? 'Remove from My List' : 'Add to My List'}
      title={saved ? 'Remove from My List' : 'Add to My List'} onClick={() => watch.save(film)}>
      {saved ? <Check/> : <Plus/>}
    </button>
    {!hero && !!position && <button className="text-button" onClick={() => watch.play(film, true)}>Start over</button>}
  </div>
}

export function Hero({watch}: {watch: Watch}) {
  const [index, set] = useState(0)
  const film = featured[index]
  return <section className="hero" aria-label="Featured movies">
    <img key={film.id} className={'hero-bg bg-' + film.id} alt="" src={film.art} fetchPriority="high" />
    <div className="hero-copy" key={'copy-' + film.id}>
      <div className="eyebrow"><img src="/mark.svg" alt="WebFlex"/>Film</div>
      <h1 aria-label={film.title}><Title film={film}/></h1>
      <Metadata film={film}/>
      <p>{film.synopsis}</p>
      <Actions film={film} watch={watch} hero />
    </div>
    <div className="hero-nav">
      <button className="icon" aria-label="Previous featured movie" onClick={() => set((index + featured.length - 1) % featured.length)}><ChevronLeft/></button>
      {featured.map((f, i) => <button key={f.id} className="dot" aria-label={'Feature ' + f.title}
        aria-pressed={i === index} onClick={() => set(i)}/>)}
      <button className="icon" aria-label="Next featured movie" onClick={() => set((index + 1) % featured.length)}><ChevronRight/></button>
    </div>
  </section>
}

export function Card({film, watch, rank}: {film: Film, watch: Watch, rank?: number}) {
  const position = watch.progress[film.id]
  return <button className={'card' + (rank ? ' ranked' : '')} onClick={() => watch.info(film)} aria-label={film.title}>
    {rank && <span className="rank">{rank}</span>}
    <span className={'picture art-' + film.id}>
      <img src={film.art} alt="" loading="lazy"/>
      <Title film={film}/>
      {watch.list.includes(film.id) && <Check className="saved" size={21} aria-label="In My List"/>}
      {!!position && <span className="progress"><span style={{width: position / film.seconds * 100 + '%'}}/></span>}
    </span>
  </button>
}

export function Shelf({title, movies, watch, ranked}: {title: string, movies: Film[], watch: Watch, ranked?: boolean}) {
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

export function Details({film, watch, remove, clear}: {
  film: Film, watch: Watch, remove: () => void, clear: () => void
}) {
  const [confirm, setConfirm] = useState(false)
  const position = watch.progress[film.id]
  return <article className="details">
    <div className="detail-art"><img src={film.art} alt=""/></div>
    <div className="detail-content">
      <h2>{film.title}</h2>
      <Metadata film={film}/>
      {!!position && <div className="resume"><progress max={film.seconds} value={position}/>{clock(film.seconds - position)} left</div>}
      <Actions film={film} watch={watch}/>
      <p>{film.synopsis}</p>
      <div className="source">{film.width} × {film.height} · Original quality
      {film.license && <>
        <br/>© {film.credit} · <a target="_blank" rel="noreferrer" href={'https://studio.blender.org/projects/' + film.id + '/'}>Project</a>
        {' · '}<a target="_blank" rel="noreferrer" href={'https://creativecommons.org/licenses/' + film.license + '/'}>
          CC {film.license.toUpperCase().replace('/', ' ')}
        </a>
      </>}
      {film.temporary && <><br/>Available until you close or refresh this page.</>}
      </div>
      {!!position && <button className="text-button" onClick={clear}>Remove from Continue Watching</button>}
      {!film.uuid && (confirm ?
        <div className="confirm"><p>Remove this browser copy? Your original file will stay on your device.</p>
          <button className="btn primary" onClick={remove}>Remove</button>
          <button className="text-button" onClick={() => setConfirm(false)}>Cancel</button>
        </div> :
        <button className="text-button remove" onClick={() => setConfirm(true)}><Trash2 size={17}/>Remove local video</button>)}
    </div>
  </article>
}
