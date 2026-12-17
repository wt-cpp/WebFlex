import express from 'express'
import { parseArgs } from 'node:util'
import { existsSync } from 'node:fs'
import { accounts, authorize, settings } from './accounts.mjs'
import { jelly, library } from './jelly.mjs'
import { catalog, refresh } from './catalog.mjs'

if (existsSync('.env')) process.loadEnvFile()
const env = process.env
const {values} = parseArgs({options:{host:{type:'string'},port:{type:'string'},dev:{type:'boolean'},strictPort:{type:'boolean'}}})
const app = express()
app.disable('x-powered-by')
app.use((req,res,next)=>{
  // Keep private files out of Vite's SPA fallback as well as static hosting.
  let path
  try { path=decodeURIComponent(req.path).replaceAll('\\','/') }
  catch { return res.sendStatus(400) }
  if (/(^|\/)\.(env|git|work)(?:[./]|$)/i.test(path)) return res.sendStatus(404)
  next()
})
const stats = {streams:0,requests:0}
const errors = []
const clients = new Map()
setInterval(()=>clients.clear(),60000).unref()
const pages = new Map()
async function mediaPage(page) {
  const entry = pages.get(page)
  if (entry?.expires>Date.now()) return entry.data
  const data = await library(page,env)
  if (pages.size>=100) pages.delete(pages.keys().next().value)
  pages.set(page,{data,expires:Date.now()+60000})
  return data
}
const configured = ()=>({tmdb:!!env.TMDB_TOKEN,jikan:true,jellyfin:!!(env.JELLYFIN_URL && env.JELLYFIN_USER_ID && env.JELLYFIN_API_KEY)})
async function probe(feed) {
  try { return !!(await catalog(new URLSearchParams({feed}),env))?.items.length }
  catch { return false }
}
const ops = {
  status:async()=>{
    const [tmdb,jikan,jellyfin] = await Promise.all([probe('movies'),probe('anime'),
      configured().jellyfin && mediaPage(1).then(()=>true,()=>false)])
    return {tmdb,jikan,jellyfin}
  },
  stats:()=>stats,errors:()=>errors,
  refresh:()=>{refresh();pages.clear()},
  sync:async()=>{
    if(!configured().jellyfin) throw Error('No library')
    pages.clear()
    let count=0
    for(let page=1;page<=100;page++) {
      const data=await mediaPage(page)
      count+=data.items.length
      if(!data.more) break
    }
    return count
  },
}

app.use('/api',async(req,res)=>{
  res.set({'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff','Cross-Origin-Resource-Policy':'same-origin'})
  const url = new URL(req.originalUrl,'http://localhost')
  const path = url.pathname
  const account = path.startsWith('/api/account/')
  const media = path.startsWith('/api/jelly/')
  const scope = media?'media':account?'account':'catalogue'
  stats.requests++
  res.on('finish',()=>{
    if(res.statusCode>=400) {
      errors.unshift(new Date().toISOString()+' '+scope+' '+res.statusCode)
      errors.length=Math.min(40,errors.length)
    } else if(media && /\/(direct|hls)$/.test(path)) stats.streams++
  })
  const login = account && /\/(login|register)$/.test(path)
  const key = req.ip+(login?'auth':scope)
  const n = (clients.get(key)||0)+1
  clients.set(key,n)
  if(n>(login?12:media?1200:180)) return res.set('Retry-After','60').status(429).json({error:'Try again shortly'})
  if(req.headers['sec-fetch-site']==='cross-site') return res.sendStatus(403)
  try {
    if(account) return await accounts(req,res,url,env,ops)
    if(!['GET','HEAD'].includes(req.method)) return res.sendStatus(405)
    const {featured,disabled=[]} = await settings(env)
    if(path==='/api/config') return res.json({featured,sources:Object.keys(configured()).filter(k=>configured()[k]&&!disabled.includes(k))})
    if(media) {
      if(!configured().jellyfin || disabled.includes('jellyfin') || !await authorize(req,env)) return res.sendStatus(403)
      if(path==='/api/jelly/library') {
        const page = Number(url.searchParams.get('page')??1)
        if(!Number.isInteger(page)||page<1||page>100000) return res.sendStatus(400)
        return res.json(await mediaPage(page))
      }
      return await jelly(req,res,url,env)
    }
    if(path==='/api/catalog') {
      const result = await catalog(url.searchParams,env,disabled)
      return result ? res.json(result) : res.sendStatus(400)
    }
    res.sendStatus(404)
  } catch {
    if(res.headersSent) res.destroy()
    else res.status(503).json({error:'Source unavailable. Please retry later.'})
  }
})
if(values.dev) {
  const {createServer} = await import('vite')
  app.use((await createServer({server:{middlewareMode:true}})).middlewares)
} else app.use(express.static('dist',{dotfiles:'deny'}))
const port = Number(values.port || env.PORT || (values.dev?5173:4173))
const host = values.host || env.HOST || '127.0.0.1'
app.listen(port,host,()=>console.log('WebFlex http://'+host+':'+port))
