import type { Film } from './catalog'

interface Track { index:number, name:string }
export interface Media {
  series?:string
  seriesId?:string
  tmdb?:string
  mal?:string
  season?:number
  episode?:number
  audio:Track[]
  subtitles:Track[]
}

export interface StreamingProvider {
  stream(film:Film, height:string, audio:string): {url:string, hls:boolean}
  subtitle?(film:Film, index:number):string
}

const original:StreamingProvider = {
  stream:film => ({url:film.src,hls:false})
}

const jellyfin:StreamingProvider = {
  stream(film,height,audio) {
    return height ? {url:film.src.replace(/direct$/, 'hls?height='+height+'&audio='+audio),hls:true}
      : {url:film.src,hls:false}
  },
  subtitle:(film,index) => film.src.replace(/direct$/, 'subtitle/'+index)
}

export function provider(film:Film):StreamingProvider {
  return film.media ? jellyfin : original
}
