// Isolated browser contexts. All network traffic stays local or is intercepted.
const browserCache=require('node:path').resolve(__dirname,'../.tools/browsers')
if(require('node:fs').existsSync(browserCache))process.env.PLAYWRIGHT_BROWSERS_PATH??=browserCache
const {chromium,firefox,webkit}=require('playwright-core')
const assert=require('node:assert/strict')
const {once}=require('node:events')
process.env.DB=':memory:'
const server=require('../src/server')
const engines={edge:[chromium,{channel:'msedge'}],firefox:[firefox,{}],webkit:[webkit,{}]}
const sizes=[[360,780],[320,568],[390,844],[430,932]]
const relayFirefox=(process.env.FIREFOX_LOCAL_RELAY??(process.platform==='win32'?'1':'0'))==='1'
async function main(){
  server.listen(0,'127.0.0.1')
  await once(server,'listening')
  const origin='http://127.0.0.1:'+server.address().port
  const selected=process.argv.length>2?process.argv.slice(2):Object.keys(engines)
  let failures=0
  for(const engine of selected){
    assert(Object.hasOwn(engines,engine),'Expected edge, firefox or webkit')
    if(engine==='firefox'&&relayFirefox)console.log('Firefox local requests forwarded through Playwright')
    const [driver,opts]=engines[engine]
    const browser=await driver.launch(opts)
    try{
      for(const [width,height] of sizes){
        const tag=engine+'-'+width+'x'+height
        try{
          await exercise(browser,origin,engine,{width,height},tag)
          console.log('PASS',tag)
        }catch(error){
          failures++
          console.error('FAIL',tag,error.message.replace(/https?:\/\/\S+/g,'[URL]').slice(0,550))
        }finally{await Promise.all(browser.contexts().map(c=>c.close()))}
      }
    }finally{await browser.close()}
  }
  assert.equal(failures,0,'Mobile scenarios failed')
}
async function exercise(browser,origin,engine,viewport,tag){
    const claims=[],routes=[]
    const errors=[]
    const external=[]
    async function open(url){
      const p=await browser.newPage({viewport,hasTouch:true,...(engine==='firefox'?{}:{isMobile:true})})
      p.setDefaultTimeout(12000)
      p.on('pageerror',e=>errors.push(e.message))
      p.on('dialog',dialog=>dialog.accept())
      await p.route('**/*',async route=>{
        const req=route.request()
        const target=new URL(req.url())
        if(target.origin==='https://routing.openstreetmap.de'){
          routes.push(req.url())
          if(routes.length>1)return route.fulfill({status:503,body:'Unavailable',headers:{'access-control-allow-origin':'*'}})
          return route.fulfill({headers:{'access-control-allow-origin':'*'},json:{code:'Ok',routes:[{duration:195.2,distance:1834.9,legs:[{}]}],waypoints:[{distance:26},{distance:32}]}})
        }
        if(req.url()===origin+'/api' && req.postDataJSON().action==='claim'){
          claims.push(req.postData())
          if(claims.length===1){
            // Commit a reservation and suppress its response.
            const response=await route.fetch()
            if(!response.ok())errors.push('First claim failed')
            return route.abort('timedout')
          }
        }
        if(target.origin===origin){
          // Firefox on some Windows hosts refuses direct loopback connections.
          // Forward to the same real local HTTP server via Playwright in that case.
          if(engine==='firefox' && relayFirefox)
            return route.fulfill({response:await route.fetch()})
          return route.continue()
        }
        external.push(new URL(route.request().url()).hostname)
        return route.abort()
      })
      await p.addInitScript(()=>{
        localStorage.relayLanguage||='hi'
        Object.defineProperty(navigator,'clipboard',{value:{writeText:async text=>window.link=text}})
      })
      await p.goto(url)
      return p
    }
    const fit=async(p,name)=>{
      assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true,name)
      if(process.env.CAPTURE)await p.screenshot({path:'.deploy/'+tag+'-'+name+'.png'})
    }
    const c=await open(origin)
    await fit(c,'landing')
    await c.click('#sample')
    await c.waitForSelector('#match')
    assert.match(await c.innerText('#match'),/किमी/)
    assert.equal(await c.locator('#need time').count(),4)
    assert.equal(routes.length,0)
    await c.click('#copy')
    const old=await c.evaluate(()=>window.link)
    await c.click('.invite summary')
    await c.click('#rotate')
    await c.getByText(/पुराना लिंक बंद हो गया/).waitFor()
    await c.click('#copy')
    const fresh=await c.evaluate(()=>window.link)
    assert.notEqual(old,fresh)
    const blocked=await open(old)
    await blocked.getByText(/लिंक अमान्य/).waitFor()
    const v=await open(fresh)
    await v.waitForSelector('#preview .target')
    await fit(v,'volunteer')
    assert.match(await v.innerText('#match'),/सीधी दूरी/)
    assert.equal(routes.length,0)
    await v.click('#travel button')
    await v.locator('#travel .road-estimate').waitFor()
    assert.match(await v.innerText('#travel'),/4 मिनट.*1.8 किमी/)
    assert.doesNotMatch(await v.innerText('#travel'),/खोज रहे हैं/)
    assert.equal(routes[0],'https://routing.openstreetmap.de/routed-car/route/v1/driving/77.207,28.684;77.216,28.69?overview=false&steps=false')
    await fit(v,'estimate')
    assert.equal(await v.locator('#copy,#rotate').count(),0)
    await v.fill('[data-kind=claim] [name=qty]','12')
    await v.fill('[name=alias]','आशा')
    await v.click('[data-kind=claim] button')
    await v.waitForSelector('[data-deliver]')
    assert.equal(claims.length,2)
    assert.equal(claims[0],claims[1])
    assert.ok(JSON.parse(claims[0]).claimId)
    assert.equal(await v.locator('[data-deliver]').count(),1)
    assert.match(await v.innerText('.balances'),/6 उपलब्ध/)
    assert.match(await v.innerText('#notice'),/पहले ही/)
    await c.reload()
    await c.locator('#need summary').first().click()
    await c.locator('[data-kind=revise] [name=qty]').first().fill('4')
    await c.locator('[data-kind=revise] button').first().click()
    await c.getByText(/8 के लिए नया स्थान/).waitFor()
    await v.reload()
    await v.waitForSelector('[data-rescue]')
    assert.equal(await v.locator('.proposal .chart .target').count(),2)
    await v.locator('.proposal').scrollIntoViewIfNeeded()
    await v.click('.proposal .route-time')
    await v.locator('.proposal .trip [role=status]').filter({hasText:/उपलब्ध नहीं/}).waitFor()
    assert.match(await v.innerText('.proposal'),/सीधी दूरी/)
    await fit(v,'reroute')
    await v.click('[data-rescue]')
    await v.waitForSelector('.stops')
    await v.locator('[data-deliver]').first().click()
    await v.waitForSelector('.handoff')
    await c.reload()
    await c.click('[data-issue]')
    await c.click('[data-copy-receipt]')
    const s=await open(await c.evaluate(()=>window.link))
    await s.waitForSelector('#receive')
    await fit(s,'shelter')
    await s.fill('[name=qty]','4')
    await s.check('[type=checkbox]')
    await s.click('#receive button')
    await s.getByText(/5 में से 4/).waitFor()
    await c.reload()
    await c.waitForSelector('[data-returned]')
    await c.fill('#find','आशा')
    assert.equal(await c.locator('#entries .line').count(),2)
    await c.selectOption('#filter','closed')
    assert.equal(await c.locator('#entries .line').count(),0)
    await c.selectOption('#filter','active')
    await c.locator('#entries [data-release]').first().click()
    await c.getByText(/सामान फिर उपलब्ध/).waitFor()
    await c.click('#language')
    await c.getByText('Copy volunteer link').waitFor()
    await fit(c,'english')
    await c.locator('#stock .point summary').first().click()
    const edit=c.locator('#stock form[data-kind=locate]').first()
    await edit.locator('[name=pin]').fill('')
    await edit.locator('button:not(.pin)').click()
    await c.getByText('Meeting point updated.').waitFor()
    assert.match(await c.innerText('#match'),/Same area/)
    assert.equal(await c.locator('#preview .chart,#travel button').count(),0)
    await c.click('#language')
    await c.locator('#match').filter({hasText:/एक ही इलाका/}).waitFor()
    assert.match(await c.innerText('#match'),/एक ही इलाका/)
    await fit(c,'fallback')
    assert.deepEqual(errors,[])
    assert.deepEqual(external,[])
    assert.equal(routes.length,2)
    assert.equal(routes[1],'https://routing.openstreetmap.de/routed-car/route/v1/driving/77.207,28.684;77.214,28.649;77.229,28.668?overview=false&steps=false')
}
main().catch(e=>{console.error(e.message.replace(/https?:\/\/\S+/g,'[URL]'));process.exitCode=1}).finally(()=>server.close())
