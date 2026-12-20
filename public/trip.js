// User-initiated routing. No drive link, name, browser ID or live GPS position is sent.
const Trip=(()=>{
  const cache=new Map()
  const ttl=5*60*1000
  let lastRequest=-Infinity
  function path(points){
    if(points.length<2||points.length>5||points.some(p=>!p?.pin ||
      !Number.isFinite(p.pin.lat)||Math.abs(p.pin.lat)>90||
      !Number.isFinite(p.pin.lon)||Math.abs(p.pin.lon)>180))return null
    return points.map(({pin})=>pin.lon+','+pin.lat).join(';')
  }
  function parse(data,count){
    const route=data?.routes?.[0]
    if(data?.code!=='Ok'||!route||!Number.isFinite(route.duration)||route.duration<=0||
       !Number.isFinite(route.distance)||route.distance<=0||route.legs?.length!==count-1||
       !Array.isArray(data.waypoints)||data.waypoints.length!==count||
       data.waypoints.some(w=>!Number.isFinite(w?.distance)||w.distance<0||w.distance>500))return null
    return {minutes:Math.ceil(route.duration/60),km:(route.distance/1000).toFixed(1)}
  }
  async function estimate(points){
    const coords=path(points)
    if(!coords)return null
    const previous=cache.get(coords)
    if(previous && Date.now()-previous.at<ttl)return previous.result
    if(Date.now()-lastRequest<1100)return null
    lastRequest=Date.now()
    try{
      const response=await fetch('https://routing.openstreetmap.de/routed-car/route/v1/driving/'+coords+'?overview=false&steps=false',{
        signal:AbortSignal.timeout(6500),credentials:'omit',referrerPolicy:'origin',redirect:'error'
      })
      if(!response.ok)return null
      const result=parse(await response.json(),points.length)
      if(result){
        if(cache.size>=32)cache.delete(cache.keys().next().value)
        cache.set(coords,{at:Date.now(),result})
      }
      return result
    }catch{return null}
  }
  function mount(host,points){
    host.replaceChildren()
    if(!path(points))return
    const multi=points.length>2
    const button=document.createElement('button')
    button.type='button'
    button.className='route-time'
    button.textContent=multi?t('Estimate drive in stop order','क्रम से सभी पड़ावों का समय देखें'):t('Estimate drive from pickup','पिकअप से ड्राइव का समय देखें')
    const info=document.createElement('small')
    info.textContent=t('Shares public pins and your IP with FOSSGIS, which logs routes.','सार्वजनिक पिन और आपका IP FOSSGIS को भेजे जाएँगे। वह मार्ग का रिकॉर्ड रखता है।')
    const result=document.createElement('div')
    result.setAttribute('role','status')
    button.onclick=async()=>{
      button.disabled=true
      result.textContent=t('Checking roads…','सड़क मार्ग खोज रहे हैं…')
      const route=await estimate(points)
      if(!host.isConnected||!host.contains(result))return
      button.disabled=false
      if(!route){
        result.textContent=t('Driving time unavailable. Distances shown are straight lines from pickup.','ड्राइव का समय उपलब्ध नहीं है। पिकअप से सीधी दूरी दिखाई गई है।')
        return
      }
      button.hidden=true
      info.hidden=true
      result.className='road-estimate'
      const summary=document.createElement('b')
      summary.textContent=t('About '+route.minutes+' min by car · '+route.km+' km by road','कार से लगभग '+route.minutes+' मिनट · सड़क से '+route.km+' किमी')
      const itinerary=document.createElement('div')
      itinerary.textContent=points.map(p=>p.name).join(' → ')
      result.replaceChildren(summary,itinerary)
      result.insertAdjacentHTML('beforeend','<small>'+t('Excludes live traffic and time at stops.','ट्रैफ़िक और पड़ावों पर रुकने का समय शामिल नहीं है।')+
        ' <a href="https://routing.openstreetmap.de/about.html" target="_blank" rel="noreferrer">OSRM · FOSSGIS</a> · <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">© OpenStreetMap contributors</a> · <a href="https://www.openstreetmap.org/fixthemap" target="_blank" rel="noreferrer">'+t('Fix the map','नक्शा सुधारें')+'</a></small>')
    }
    host.append(button,info,result)
  }
  return {mount,estimate,path,parse}
})()
if(typeof module!=='undefined')module.exports=Trip
