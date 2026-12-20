// Draw public meeting points locally. The optional base layer requires an explicit choice.
const RouteMap=(()=>{
  const instances=new Map()
  function clear(host){
    instances.get(host)?.remove()
    instances.delete(host)
    host.replaceChildren()
  }
  function reset(){for(const host of instances.keys())clear(host)}
  function draw(host,source,stops,prior){
    clear(host)
    if(!window.L||!source.pin||!stops.some(s=>s.point.pin))return
    const shell=document.createElement('div')
    shell.className='chart'
    shell.setAttribute('role','region')
    shell.setAttribute('aria-label',t('Public pickup and shelter points','सार्वजनिक पिकअप और आश्रय स्थल'))
    const key=document.createElement('div')
    key.className='map-key'
    const note=document.createElement('div')
    note.className='map-note'
    note.textContent=t('Straight lines from pickup. Only pinned stops shown.','पिकअप से सीधी दूरी। केवल पिन वाले स्थान दिखाए गए हैं।')
    host.append(shell,key,note)
    const map=L.map(shell,{scrollWheelZoom:false,maxZoom:18,attributionControl:false,zoomAnimation:false})
    instances.set(host,map)
    const bounds=[],origin=[source.pin.lat,source.pin.lon]
    function mark(point,code,kind,label){
      let lon=point.pin.lon
      if(lon-origin[1]>180)lon-=360
      if(lon-origin[1]<-180)lon+=360
      const pos=[point.pin.lat,lon]
      bounds.push(pos)
      const icon=L.divIcon({className:'dot '+kind,html:code,iconSize:[27,27]})
      const text=label+' · '+point.name
      const tooltip=document.createElement('span')
      tooltip.textContent=text
      L.marker(pos,{icon,title:text,alt:text,riseOnHover:true}).addTo(map).bindTooltip(tooltip)
      const entry=document.createElement('span')
      const badge=document.createElement('b')
      badge.className='dot '+kind
      badge.textContent=code
      entry.append(badge,document.createTextNode(text))
      key.append(entry)
      if(kind!=='origin')L.polyline([origin,pos],{color:kind==='old'?'#934d39':'#15675e',weight:3,dashArray:kind==='old'?'5 7':null}).addTo(map)
    }
    mark(source,'P','origin',t('Pickup','पिकअप'))
    if(prior?.pin)mark(prior,'−','old',t('Reduced request','माँग घटी'))
    stops.forEach(({point,qty},i)=>{
      if(point.pin)mark(point,String(i+1),'target',qty?qty+' ×':t('Shelter','आश्रय'))
    })
    const fit=()=>map.fitBounds(bounds,{padding:[34,34],maxZoom:15,animate:false})
    fit()
    const resize=new ResizeObserver(()=>{map.invalidateSize();fit()})
    resize.observe(shell)
    map.on('unload',()=>resize.disconnect())
    const control=document.createElement('button')
    control.type='button'
    control.className='light'
    control.textContent=t('Show streets via OpenStreetMap','OpenStreetMap पर सड़कें देखें')
    const warning=document.createElement('small')
    warning.textContent=t('Shares this map area and your IP with OpenStreetMap.','नक्शे का क्षेत्र और आपका IP OpenStreetMap से साझा होगा।')
    control.onclick=()=>{
      control.remove()
      warning.remove()
      L.control.attribution({prefix:false}).addTo(map)
      const tiles=L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',{
        maxZoom:18,attribution:'© <a href="https://www.openstreetmap.org/copyright" rel="noopener noreferrer" target="_blank">OpenStreetMap</a> contributors'
      })
      tiles.once('tileerror',()=>{note.textContent=t('Street tiles unavailable. Use the point list.','सड़कें लोड नहीं हुईं। स्थानों की सूची देखें।')})
      tiles.addTo(map)
    }
    host.append(control,warning)
  }
  return {draw,reset}
})()
