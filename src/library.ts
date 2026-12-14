import { useState } from 'react'
import type { Film } from './catalog'

export function useStored<T>(key: string, initial: T) {
  const [value, set] = useState<T>(() => {
    try {
      return JSON.parse(localStorage.getItem(key) ?? 'null') ?? initial
    } catch {
      return initial
    }
  })
  function update(next: T) {
    set(next)
    try { localStorage.setItem(key, JSON.stringify(next)) }
    catch { /* Storage may be disabled. Keep this session usable. */ }
  }
  return [value, update] as const
}

interface LocalRecord extends Omit<Film, 'src'> {
  file: File
}

function transaction<T>(mode: IDBTransactionMode, run: (store: IDBObjectStore) => IDBRequest<T>) {
  return new Promise<T>((resolve, reject) => {
    const open = indexedDB.open('webflex', 1)
    open.onupgradeneeded = () => open.result.createObjectStore('movies', {keyPath: 'id'})
    open.onerror = () => reject(open.error)
    open.onsuccess = () => {
      const db = open.result
      try {
        const tx = db.transaction('movies', mode)
        const req = run(tx.objectStore('movies'))
        tx.oncomplete = () => resolve(req.result)
        tx.onabort = () => reject(tx.error)
      } catch (err) {
        reject(err)
      } finally {
        db.close()
      }
    }
  })
}

export async function loadLocal(): Promise<Film[]> {
  const records: LocalRecord[] = await transaction('readonly', store => store.getAll())
  return records.map(({file, ...metadata}) => ({...metadata, src: URL.createObjectURL(file)}))
}

export async function forgetLocal(film: Film) {
  if (!film.temporary) await transaction('readwrite', store => store.delete(film.id))
  URL.revokeObjectURL(film.src)
}

// Only a poster frame is sampled. The original File is stored and played verbatim.
function inspect(src: string) {
  return new Promise<Pick<Film, 'seconds' | 'width' | 'height' | 'art'>>((resolve, reject) => {
    const video = document.createElement('video')
    video.muted = true
    video.playsInline = true
    const timeout = setTimeout(fail, 18000)
    function cleanup() {
      clearTimeout(timeout)
      video.removeAttribute('src')
      video.load()
    }
    function fail() {
      cleanup()
      reject(new Error('This browser couldn’t read the video. Try H.264 MP4 or WebM.'))
    }
    video.onerror = fail
    function poster() {
      if (!video.videoWidth || !Number.isFinite(video.duration) || video.duration <= 0) return fail()
      video.currentTime = Math.min(video.duration * 0.18, 45)
    }
    video.onloadedmetadata = () => {
      // A recorded WebM may omit duration until the browser finds its final frame.
      if (video.duration === Infinity) {
        video.ondurationchange = () => {
          if (Number.isFinite(video.duration)) {
            video.ondurationchange = null
            poster()
          }
        }
        video.currentTime = Number.MAX_SAFE_INTEGER
      } else poster()
    }
    video.onseeked = () => {
      if (!Number.isFinite(video.duration)) return
      const canvas = document.createElement('canvas')
      canvas.width = Math.min(video.videoWidth, 840)
      canvas.height = Math.round((canvas.width * video.videoHeight) / video.videoWidth)
      canvas.getContext('2d')?.drawImage(video, 0, 0, canvas.width, canvas.height)
      resolve({art: canvas.toDataURL('image/jpeg', 0.86), width: video.videoWidth,
        height: video.videoHeight, seconds: video.duration})
      cleanup()
    }
    video.src = src
  })
}

export async function importVideo(file: File, existing: Film[]): Promise<Film> {
  const id = ['local', file.name, file.size, file.lastModified].join('-')
  if (existing.some(f => f.id === id)) throw new Error('Already in Local Videos.')
  const src = URL.createObjectURL(file)
  const metadata = await inspect(src).catch(error => { URL.revokeObjectURL(src); throw error })
  const film: Film = {
    ...metadata, id, src, title: file.name.replace(/\.[^.]+$/, ''),
    genres: ['Local video'], synopsis: file.name + ' · ' + (file.size / 1048576).toFixed(1) + ' MB',
  }
  const {src: _url, ...data} = film
  const record: LocalRecord = {...data, file}
  try { await transaction('readwrite', store => store.put(record)) }
  catch { film.temporary = true }
  return film
}
