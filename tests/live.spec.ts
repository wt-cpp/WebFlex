import { test,expect } from '@playwright/test'

for(const width of [390,1366]) test('live discovery, paging, unavailable titles and favourites at '+width,async({page})=>{
  await page.setViewportSize({width,height:844})
  await page.route('**/api/config',route=>route.fulfill({json:{sources:['jikan','tmdb']}}))
  const item={id:'mal-2',provider:'Jikan',kind:'TV Show',title:'Test series',episodes:9,genres:['Drama'],synopsis:'Example',art:''}
  await page.route('**/api/catalog?*',route=>{
    const params=new URL(route.request().url()).searchParams
    const second=params.get('page')==='2'
    if(params.get('feed')==='season') return route.fulfill({status:503})
    return route.fulfill({json:{items:params.get('feed')==='anime'?
      second?[item,{...item,id:'mal-3',title:'More stories'}]:[item]:[],more:!second}})
  })
  await page.goto('/')
  const button=(name:string)=>page.getByRole('button',{name,exact:true})
  if(width<500) await button('Browse').click()
  await button('Anime').click()
  await button('Load more · Popular Anime').click()
  await expect(button('More stories')).toBeVisible()
  await expect(button('Test series')).toHaveCount(1)
  await expect(button('Retry · Seasonal Anime')).toBeVisible()
  await button('Test series').click()
  await expect(page.getByText(/9 episodes/)).toBeVisible()
  await expect(page.getByText(/No playable copy/)).toBeVisible()
  await expect(page.getByRole('dialog').getByRole('button',{name:'Play'})).toHaveCount(0)
  await button('Favourite').click()
  await page.keyboard.press('Escape')
  await page.reload()
  await button('Profile, Alex').click()
  await button('Favourites').click()
  await expect(button('Test series')).toBeVisible()
  expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(width)
})
test('private media and administrator endpoints deny guests',async({request})=>{
  for(const path of ['/api/jelly/library','/api/account/admin']) {
    const result=await request.get(path)
    expect([401,403,503]).toContain(result.status())
  }
})

test('matched episodes are ordered and the player advances to the next one',async({page})=>{
  const show={id:'tv-9',title:'Test series',kind:'TV Show',provider:'TMDB',genres:['Drama'],art:'',synopsis:''}
  const episodes=[2,1].map(episode=>({
    id:'jf-'+episode,title:'Episode '+episode,genres:['Drama'],art:'',synopsis:'',seconds:120,width:1280,height:720,
    src:'/api/jelly/'+episode+'/direct',media:{series:show.title,seriesId:'abc',season:1,episode,audio:[],subtitles:[]}
  }))
  await page.route('**/api/account/session',route=>route.fulfill({json:{configured:true,user:'test',state:{},media:true}}))
  await page.route('**/api/account/state',route=>route.fulfill({json:{}}))
  await page.route('**/api/config',route=>route.fulfill({json:{sources:['tmdb','jellyfin']}}))
  await page.route('**/api/jelly/library?*',route=>route.fulfill({json:{items:episodes,more:false}}))
  await page.route('**/api/catalog?*',route=>route.fulfill({json:{items:[show],more:false}}))
  await page.route('**/direct',route=>route.abort())
  await page.goto('/')
  await page.getByRole('button',{name:'TV Shows',exact:true}).click()
  await page.getByRole('button',{name:'Test series',exact:true}).click()
  await expect(page.locator('.episode').first()).toHaveText(/Episode 1/)
  await page.locator('.episode').first().click()
  await expect(page.locator('video')).toHaveAttribute('src','/api/jelly/1/direct')
  await page.locator('video').dispatchEvent('ended')
  await expect(page.locator('video')).toHaveAttribute('src','/api/jelly/2/direct')
})
