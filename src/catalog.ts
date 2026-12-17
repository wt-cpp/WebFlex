import streams from './streams.json' with { type: 'json' }
import charts from './discover.json' with { type: 'json' }

export interface Film {
  media?: import('./media').Media
  id: string
  title: string
  year?: number
  genres: string[]
  synopsis: string
  art: string
  src: string
  seconds: number
  width: number
  height: number
  license?: string
  credit?: string
  uuid?: string
  temporary?: boolean
}

function movie(
  id: keyof typeof streams, title: string, year: number, genres: string[], synopsis: string,
  license = 'by/4.0', credit = 'Blender Foundation | studio.blender.org',
): Film {
  const stream = streams[id]
  return {
    ...stream, id, title, year, genres, synopsis, license, credit,
    art: '/art/' + id + '.webp',
    src: 'https://video.blender.org/object-storage/web_videos/' + stream.src,
  }
}

export const films = [
  movie('charge', 'Charge', 2022, ['Sci-Fi', 'Action'],
    'In a world running out of power, a desperate man breaks into a battery factory and comes face to face with a relentless security droid.'),
  movie('sintel', 'Sintel', 2010, ['Fantasy', 'Adventure'],
    'A young wanderer crosses mountains and burning deserts in search of the little dragon she once saved.', 'by/3.0', 'Blender Foundation | sintel.org'),
  movie('spring', 'Spring', 2019, ['Fantasy', 'Adventure'],
    'High above the clouds, a shepherd and her dog must wake the ancient spirits who bring spring to the valley.', 'by/4.0', 'Blender Foundation | cloud.blender.org/spring'),
  movie('tears-of-steel', 'Tears of Steel', 2012, ['Sci-Fi', 'Drama'],
    'As robots close in on Amsterdam, a group of survivors stages a reunion that could change the course of the war.', 'by/3.0', 'Blender Foundation | tearsofsteel.org'),
  movie('sprite-fright', 'Sprite Fright', 2021, ['Horror', 'Comedy'],
    'A camping trip turns bloody when a group of teenagers discovers what the tiny guardians of the forest do to litterbugs.', 'by/1.0'),
  movie('big-buck-bunny', 'Big Buck Bunny', 2008, ['Comedy', 'Family'],
    'A gentle giant has had enough of three woodland bullies. He puts his peaceful morning on hold to teach them a lesson.', 'by/3.0', 'Blender Foundation | bigbuckbunny.org'),
  movie('singularity', 'Singularity', 2026, ['Sci-Fi', 'Adventure'],
    'When a cosmic storm swallows its icy home, a tiny creature finds shelter in the glow of a mysterious new family.'),
  movie('wing-it', 'Wing It!', 2023, ['Comedy', 'Sci-Fi'],
    'A dog with dreams of space travel barges into an engineer’s workshop. One loose screw later, they are both along for the ride.'),
  movie('coffee-run', 'Coffee Run', 2020, ['Romance', 'Drama'],
    'One cup of coffee sends a young woman sprinting through the best and worst moments of a love story.'),
  movie('hero', 'Hero', 2018, ['Action', 'Fantasy'],
    'An old warrior and a young fighter take on mechanical invaders in a hand-drawn adventure.'),
  movie('elephants-dream', 'Elephants Dream', 2006, ['Sci-Fi', 'Fantasy'],
    'Two explorers wander through a machine so strange that they can’t agree on what they see.', 'by/2.5', 'Blender Foundation | Orange Open Movie Project | orange.blender.org'),
  movie('caminandes-2', 'Caminandes: Gran Dillama', 2013, ['Comedy', 'Family'],
    'The grass looks greener across the fence. Koro the llama is about to find out why nobody else has tried it.', 'by-sa/3.0', 'Blender Foundation | caminandes.com'),
  movie('glass-half', 'Glass Half', 2015, ['Comedy'],
    'Two art critics with very different tastes tour the same gallery. Can they find one work they both like?', 'by/3.0'),
  movie('caminandes-3', 'Caminandes: Llamigos', 2016, ['Comedy', 'Family'],
    'Winter has left just one berry in Patagonia, and a stubborn penguin has spotted it too.', 'by/3.0', 'Blender Foundation | caminandes.com'),
  movie('cosmos-laundromat', 'Cosmos Laundromat', 2015, ['Fantasy', 'Drama'],
    'A stranded sheep gets a second chance at life from a traveling salesman with an unusual offer.', 'by/3.0', 'Blender Foundation | gooseberry.blender.org'),
  movie('dailydweebs', 'The Daily Dweebs', 2017, ['Comedy', 'Family'],
    'A hungry pup, a plate of cookies and a noisy backyard visitor turn an ordinary afternoon upside down.', 'by-sa/4.0', 'Blender Animation Studio | dailydweebs.com'),
]

export const featured = films.filter(f => ['charge', 'spring', 'sintel', 'sprite-fright', 'singularity'].includes(f.id))
export const releases = [...films].sort((a, b) => b.year! - a.year!)
// External titles have no video source and cannot be passed to the local player.
export type NetflixTitle = typeof charts[number]
export interface LiveTitle {
  id:string
  title:string
  year?:number
  genres:string[]
  synopsis:string
  art:string
  poster?:string
  provider:'TMDB'|'Jikan'
  kind:'Movie'|'TV Show'
  trailer?:string
  rating?:number
  cast?:string[]
  episodes?:number
  minutes?:number
}
export type CatalogItem = Film | NetflixTitle | LiveTitle
export const movies = charts.filter(f => f.kind === 'Movie')
export const shows = charts.filter(f => f.kind === 'TV Show')
export const sgMovies = movies.filter(f => f.chart === 'sg-films')
export const sgShows = shows.filter(f => f.chart === 'sg-tv')
export const popularMovies = movies.filter(f => !f.rank)
export const popularShows = shows.filter(f => !f.rank)
export const trending = sgMovies.flatMap((movie, i) => sgShows[i] ? [movie, sgShows[i]] : [movie])
export const chartWeek = '30 Nov – 6 Dec 2026'
export const chartSources: Record<string, string> = {
  'sg-films': 'singapore',
  'sg-tv': 'singapore/tv',
  'en-films': 'most-popular',
  'en-tv': 'most-popular/tv',
  'world-films': 'most-popular/films-non-english',
  'world-tv': 'most-popular/tv-non-english',
}

export function searchable(value: string) {
  return value.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^\p{L}\p{N}]/gu, '')
}

export function clock(seconds: number) {
  if (!Number.isFinite(seconds)) return '0:00'
  const hours = Math.floor(seconds / 3600)
  const minutes = Math.floor(seconds / 60) % 60
  const rest = String(Math.floor(seconds % 60)).padStart(2, '0')
  return (hours ? hours + ':' + String(minutes).padStart(2, '0') : minutes) + ':' + rest
}

export function quality(width: number, height: number) {
  const long = Math.max(width, height)
  return long >= 7680 ? '8K' : long >= 3840 ? '4K' : long >= 1920 ? 'Full HD' : long >= 1280 ? 'HD' : 'SD'
}
