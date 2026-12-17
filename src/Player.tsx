import { useEffect, useRef, useState } from 'react'
import { ArrowLeft, Maximize, Minimize, Pause, Play, RotateCcw, RotateCw, Volume2, VolumeX } from 'lucide-react'
import { clock, type Film } from './catalog'
import { provider } from './media'
import { PictureInPicture2, SkipForward } from 'lucide-react'

interface PlayerProps {
  next?: () => void
  autoplay?: boolean
  film: Film
  start: number
  close: (position: number) => void
  save: (position: number) => void
}

export function Player({ film, start, close, save, next, autoplay }: PlayerProps) {
  const [height, quality] = useState('')
  const [audio, changeAudio] = useState('')
  const [retry, reload] = useState(0)
  const [captions, caption] = useState('')
  const video = useRef<HTMLVideoElement>(null)
  const root = useRef<HTMLDivElement>(null)
  const [playing, setPlaying] = useState(false)
  const [busy, setBusy] = useState(true)
  const [error, setError] = useState(false)
  const [hidden, hide] = useState(false)
  const [position, setPosition] = useState(start)
  const [duration, setDuration] = useState(film.seconds)
  const [size, setSize] = useState('')
  const [volume, setVolume] = useState(1)
  const [full, setFull] = useState(false)
  const timer = useRef<number | undefined>(undefined)
  const lastSave = useRef(0)
  const startTime = useRef(start)
  const visible = !playing || !hidden || error

  function wake() {
    hide(false)
    clearTimeout(timer.current)
    timer.current = window.setTimeout(() => hide(true), 2800)
  }
  function toggle() {
    const el = video.current!
    if (el.paused) void el.play().catch(() => setBusy(false))
    else el.pause()
    wake()
  }
  function skip(amount: number) {
    const el = video.current!
    el.currentTime = Math.min(duration, Math.max(0, el.currentTime + amount))
    wake()
  }
  function fullscreen() {
    if (document.fullscreenElement) void document.exitFullscreen()
    else if (root.current?.requestFullscreen) void root.current.requestFullscreen().catch(() => {})
    else (video.current as HTMLVideoElement & {webkitEnterFullscreen?: () => void}).webkitEnterFullscreen?.()
  }
  function leave() {
    const el = video.current!
    close(el.ended ? 0 : el.readyState ? el.currentTime : startTime.current)
  }
  function switchStream(value:string, track:string) {
    startTime.current = position
    setBusy(true)
    setError(false)
    quality(value)
    changeAudio(track)
    reload(n => n+1)
  }
  useEffect(() => {
    const el = video.current!
    let stopped = false
    let dispose = () => {}
    const stream = provider(film).stream(film,height,audio)
    const play = () => void el.play().catch(() => { if (!stopped) setBusy(false) })
    const fail = () => { if (!stopped) { setBusy(false); setError(true) } }
    if (stream.hls && !el.canPlayType('application/vnd.apple.mpegurl')) {
      void import('hls.js').then(({default:Hls}) => {
        if (stopped) return
        if (!Hls.isSupported()) return fail()
        const client = new Hls()
        dispose = () => client.destroy()
        client.on(Hls.Events.ERROR, (_,data) => { if (data.fatal) fail() })
        client.on(Hls.Events.MANIFEST_PARSED, play)
        client.attachMedia(el)
        client.loadSource(stream.url)
      }).catch(fail)
    } else {
      el.src = stream.url
      play()
    }
    return () => { stopped = true; dispose() }
  }, [film.src,height,audio,retry])
  useEffect(() => {
    root.current?.focus()
    const changed = () => setFull(!!document.fullscreenElement)
    document.addEventListener('fullscreenchange', changed)
    return () => {
      clearTimeout(timer.current)
      document.removeEventListener('fullscreenchange', changed)
    }
  }, [])

  return <div className={'player' + (visible ? '' : ' idle')} ref={root} tabIndex={-1}
    aria-label={'Playing ' + film.title}
    onPointerMove={wake} onFocus={wake}
    onKeyDown={event => {
      if (event.key === 'Escape') { event.stopPropagation(); leave(); return }
      if (event.target instanceof HTMLSelectElement || event.target instanceof HTMLInputElement) return
      if (event.code === 'Space' && event.target instanceof HTMLButtonElement) return
      switch (event.key.toLowerCase()) {
        case ' ': case 'k': toggle(); break
        case 'arrowleft': skip(-10); break
        case 'arrowright': skip(10); break
        case 'm': video.current!.muted = !video.current!.muted; wake(); break
        case 'f': fullscreen(); break
        default: return
      }
      event.preventDefault()
    }}>
    <video ref={video} playsInline
      onClick={() => visible || matchMedia('(hover: hover)').matches ? toggle() : wake()}
      onDoubleClick={fullscreen}
      onLoadedMetadata={({currentTarget: el}) => {
        if (Number.isFinite(el.duration)) setDuration(el.duration)
        if (startTime.current && startTime.current < el.duration) el.currentTime = startTime.current
        setSize(el.videoWidth + ' × ' + el.videoHeight)
      }}
      onTimeUpdate={({currentTarget: el}) => {
        if (!el.readyState) return
        setPosition(el.currentTime)
        if (Date.now() - lastSave.current > 4000) {
          save(el.currentTime)
          lastSave.current = Date.now()
        }
      }}
      onWaiting={() => setBusy(true)}
      onCanPlay={() => setBusy(false)}
      onPlaying={() => { setBusy(false); setPlaying(true); wake() }}
      onPause={({currentTarget: el}) => { setPlaying(false); if (el.readyState) save(el.currentTime) }}
      onVolumeChange={({currentTarget: el}) => setVolume(el.muted ? 0 : el.volume)}
      onEnded={() => { setPlaying(false); save(0); if (autoplay) next?.() }}
      onError={() => { setBusy(false); setError(true) }}
    >
      {film.media?.subtitles.map(track => <track key={track.index} kind="subtitles" label={track.name}
        src={provider(film).subtitle?.(film,track.index)}/>)}
    </video>
    <div className="player-top">
      <button className="icon" onClick={leave} aria-label="Back to browsing"><ArrowLeft /></button>
      <strong>{film.title}</strong>
      {size && <span className="resolution">{size}</span>}
    </div>
    {error ? <div className="player-error">
      <h2>Can’t play this video</h2>
      <p>{film.uuid ? 'Check your connection or try opening the film on Blender’s video site.' : 'Your browser may not support this file’s codec.'}</p>
      <button className="btn primary" onClick={() => switchStream(height,audio)}>Try again</button>
      {film.media && <button className="btn secondary" onClick={() => switchStream(height ? '' : '720','')}>
        {height ? 'Try original' : 'Try HLS'}</button>}
      {film.uuid && <a href={'https://video.blender.org/w/' + film.uuid} target="_blank" rel="noreferrer">Open on Blender</a>}
    </div> : <>
      {busy && <span className="spinner" role="status" aria-label="Loading video" />}
      {!playing && !busy && <button className="icon center-play" onClick={toggle} aria-label="Start playback"><Play fill="currentColor" /></button>}
      <div className="controls">
        <div className="track-row">
          {film.media && <>
            <select aria-label="Video quality" value={height} onChange={e=>switchStream(e.target.value,e.target.value ? audio : '')}>
              <option value="">Original</option>
              {[2160,1080,720,480].filter(n=>n<=Math.max(film.height,720)).map(n=><option key={n} value={n}>HLS ≤ {n}p</option>)}
            </select>
            {film.media.audio.length > 1 && <select aria-label="Audio track" value={audio}
              onChange={e=>switchStream(height || '1080',e.target.value)}>
              <option value="">Default audio</option>
              {film.media.audio.map(t=><option key={t.index} value={t.index}>{t.name}</option>)}
            </select>}
            {!!film.media.subtitles.length && <select aria-label="Subtitles" value={captions} onChange={e=>{
              caption(e.target.value)
              Array.from(video.current!.textTracks).forEach((t,i)=>{t.mode = String(i)===e.target.value ? 'showing' : 'disabled'})
            }}>
              <option value="">Subtitles off</option>
              {film.media.subtitles.map((t,i)=><option key={t.index} value={i}>{t.name}</option>)}
            </select>}
          </>}
          {document.pictureInPictureEnabled && <button className="icon" aria-label="Picture in picture" onClick={()=>{
            if (document.pictureInPictureElement) void document.exitPictureInPicture().catch(()=>{})
            else void video.current!.requestPictureInPicture().catch(()=>{})
          }}><PictureInPicture2/></button>}
          {next && <button className="icon" aria-label="Next episode" onClick={next}><SkipForward/></button>}
        </div>
        <div className="timeline">
          <input aria-label="Seek" type="range" min="0" max={duration} step="0.1" value={position}
            style={{background: 'linear-gradient(to right, var(--aqua) ' + position / duration * 100 + '%, #ffffff59 0)'}}
            onChange={e => { video.current!.currentTime = Number(e.target.value); wake() }} />
          <span>{clock(position)} / {clock(duration)}</span>
        </div>
        <div className="control-row">
          <button className="icon" aria-label={playing ? 'Pause' : 'Play'} onClick={toggle}>{playing ? <Pause fill="currentColor"/> : <Play fill="currentColor"/>}</button>
          <button className="icon skip" aria-label="Back 10 seconds" onClick={() => skip(-10)}><RotateCcw/><b>10</b></button>
          <button className="icon skip" aria-label="Forward 10 seconds" onClick={() => skip(10)}><RotateCw/><b>10</b></button>
          <button className="icon" aria-label={volume ? 'Mute' : 'Unmute'} onClick={() => {
            const el = video.current!
            el.muted = volume > 0
            if (!el.volume) el.volume = 1
          }}>{volume ? <Volume2 /> : <VolumeX />}</button>
          <input type="range" className="volume" aria-label="Volume" min="0" max="1" step="0.01" value={volume}
            onChange={e => { video.current!.muted = false; video.current!.volume = Number(e.target.value) }} />
          <select aria-label="Playback speed" defaultValue="1"
            onChange={e => { video.current!.playbackRate = Number(e.target.value) }}>
            {[0.5, 0.75, 1, 1.25, 1.5, 2].map(n => <option key={n} value={n}>{n}×</option>)}
          </select>
          <button className="icon" onClick={fullscreen} aria-label={full ? 'Exit fullscreen' : 'Fullscreen'}>{full ? <Minimize/> : <Maximize/>}</button>
        </div>
      </div>
    </>}
  </div>
}
