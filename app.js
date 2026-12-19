const page=document.querySelector('#page'), notice=document.querySelector('#notice')
const apiEndpoint='/api'
const user=localStorage.relayUser ||= crypto.randomUUID()
let key=location.hash.slice(1), busy=false, generation=0
const esc=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
const formData=f=>Object.fromEntries(new FormData(f))
async function send(action,data={}){
  if(busy)return
  busy=true
  page.setAttribute('aria-busy','true')
  notice.textContent='Working…'
  try{
    const resp=await fetch(apiEndpoint,{method:'POST',signal:AbortSignal.timeout(18000),headers:{'Content-Type':'application/json'},body:JSON.stringify({...data,qty:Number(data.qty),action,user,key})})
    if(resp.status===429){notice.textContent='Busy right now. Please retry in a few seconds.';return}
    const d=await resp.json()
    if(!resp.ok){
      notice.textContent=d.error||'Please refresh and try again.'
      if(resp.status===409 && page.querySelector('#refresh')){
        const reload=document.createElement('button')
        reload.textContent='Refresh drive'
        reload.onclick=()=>send('view')
        notice.append(' ',reload)
      }
      return
    }
    if(d.key){location.hash=d.key;return}
    render(d)
    notice.textContent=({view:'',revise:'Request updated. Check the pickup log for route changes.',rescue:'Split saved. Confirm each delivery separately.',redirect:'Destination updated. Check remaining items.',post:'Added to the drive.',claim:'Pickup reserved. Confirm once it arrives.',deliver:'Delivery recorded.',release:'Released. Stock restored.'})[action]
  }catch{notice.textContent='Could not load the drive. Check your connection and refresh.'}
  finally{busy=false;page.setAttribute('aria-busy','false')}
}
window.onhashchange=()=>location.reload()
document.querySelector('#create').onsubmit=e=>{e.preventDefault();send('create',formData(e.target))}
document.querySelector('#sample').onclick=()=>send('create',{name:'Delhi winter drive',sample:true})
const quantity='<label>Quantity<input name="qty" type="number" required min="1" max="10000" value="1"></label>'
function render(d){
  const current=++generation
  clearInterval(window.watchDrive)
  if(d.runs.some(r=>r.mine && ['Reserved','Needs rerouting'].includes(r.status))){
    let polling=false
    window.watchDrive=setInterval(async()=>{
      if(busy||polling||document.hidden)return
      polling=true
      try{
        const response=await fetch(apiEndpoint,{method:'POST',signal:AbortSignal.timeout(9000),headers:{'Content-Type':'application/json'},body:JSON.stringify({user,key,action:'view'})})
        const next=await response.json()
        if(!response.ok)throw Error()
        if(busy||current!==generation)return
        const mine=x=>x.runs.filter(r=>r.mine && ['Reserved','Needs rerouting'].includes(r.status))
        if(JSON.stringify(mine(d))!==JSON.stringify(mine(next))){
          if(page.querySelector('form:focus-within, details[open]')){
            notice.textContent='Pickup changed. Refresh now and check the log before delivering.'
          }else{
            render(next)
            notice.textContent='Pickup changed. Review your updated stops before delivering.'
          }
        }
      }catch{if(!busy && current===generation)notice.textContent='Cannot check route updates. Refresh before delivering.'}
      finally{polling=false}
    },10000)
  }
  const total=a=>a.reduce((sum,x)=>sum+x.qty,0)
  const active=d.runs.filter(r=>r.status==='Reserved')
  const held=d.runs.filter(r=>r.status==='Needs rerouting')
  const place=x=>esc(x.name)+' · '+esc(x.area)+' · '+x.item
  const stock=r=>d.stock.find(x=>x.id===r.stock)
  const shelter=id=>d.need.find(x=>x.id===id)
  const delivered=d.runs.filter(r=>r.status==='Delivered')
  function ledger(item){
    const count=runs=>total(runs.filter(r=>stock(r).item===item))
    const ready=total(d.stock.filter(s=>s.item===item))
    const assigned=count(active), rerouting=count(held), done=count(delivered)
    const sum=ready+assigned+rerouting+done
    const segments=[ready,assigned,rerouting,done].map(q=>'<i style="width:'+100*q/(sum||1)+'%"></i>').join('')
    return '<div class="ledger"><b>'+item+' · '+sum+' logged</b><div class="bar" aria-hidden="true">'+segments+'</div><div>'+ready+' available · '+assigned+' assigned · '+rerouting+' rerouting · '+done+' delivered</div></div>'
  }
  function recovery(r){
    const plan=r.plan||[], left=r.qty-total(plan)
    const stops=plan.map(s=>{
      const n=shelter(s.need)
      return '<li><b>'+s.qty+' × '+esc(n.name)+'</b> · '+esc(n.area)+(n.urgent?' · Urgent':'')+'</li>'
    }).join('')
    return '<article class="rescue"><small>ROUTE CHANGE &nbsp; / &nbsp; '+esc(r.alias)+'</small><h3>'+r.qty+' '+stock(r).item.toLowerCase()+' need a new destination</h3>'+
      '<div>'+esc(shelter(r.need).name)+' reduced its request. Keep these items with you until reassigned or returned.</div>'+
      (stops?'<ol>'+stops+'</ol><div>Urgent first, then the collection neighbourhood, then larger requests. Up to four stops.</div>'+
      (left?'<strong>'+left+' will stay with you for another trip or return.</strong>':'')+
      '<div><button data-rescue="'+r.id+'">Accept '+plan.length+(plan.length===1?' stop':' stops')+' · '+total(plan)+' items</button></div>':'')+
      '<details><summary>Choose a different shelter or return items</summary>'+controls(r)+'</details></article>'
  }
  const nearby=(s,n)=>s.area.toLowerCase()===n.area.toLowerCase()
  function options(s){
    return needs.filter(n=>n.qty && n.item===s.item)
      .sort((a,b)=>Number(nearby(s,b))-Number(nearby(s,a)))
      .map(n=>'<option value="'+n.id+'">'+(nearby(s,n)?'Nearby · ':'')+(n.urgent?'Urgent · ':'')+place(n)+' ('+n.qty+')</option>').join('')
  }
  function change(x){
    const reserved=total(active.filter(r=>r.need===x.id))
    return '<small>'+reserved+' assigned</small>'+(!d.admin?'':'<details><summary>Edit need</summary><form data-kind="revise" class="stack"><input type="hidden" name="need" value="'+x.id+'"><input type="hidden" name="version" value="'+(x.version||0)+'"><label>Still needed, including assigned<input name="qty" type="number" min="0" max="10000" required value="'+(reserved+x.qty)+'"></label>Excess stays with the volunteer for rerouting.<button>Update need</button></form></details>')
  }
  function controls(r){
    const reroute=r.status==='Needs rerouting'
    if(!reroute && r.status!=='Reserved')return ''
    const release=r.mine||d.admin?'<button class="light" data-release="'+r.id+'">Confirm return / release</button>':''
    if(!r.mine)return release
    if(!reroute)return release+'<button data-deliver="'+r.id+'">Confirm delivery</button>'
    const choices=options(stock(r))
    return release+(choices?'<form data-kind="redirect"><input type="hidden" name="id" value="'+r.id+'"><label>New destination · up to '+r.qty+' items<select name="need">'+choices+'</select></label><button>Reroute</button></form>':'No matching request. Return items to the pickup point.')
  }
  const needs=d.need.slice().sort((a,b)=>Number(b.urgent)-Number(a.urgent))
  function list(kind,title,field){
    return '<article><h3>'+title+'</h3>'+((kind==='need'?needs:d.stock).map(x=>'<div class="line row"><span>'+(x.urgent?'<strong>Urgent · </strong>':'')+place(x)+'</span><b>'+x.qty+' open</b>'+(kind==='need'?change(x):'')+'</div>').join('')||'No entries yet.')+
    (d.admin?'<form class="stack" data-kind="'+kind+'"><label>'+field+'<input required maxlength="60" name="name"></label><label>Neighbourhood<input required maxlength="60" name="area" placeholder="e.g. North Delhi"></label><label>Item<select name="item"><option>Blankets</option><option>Jackets</option></select></label>'+quantity+(kind==='need'?'<label><input style="width:auto" type="checkbox" name="urgent"> Urgent</label>':'')+'<button>'+(kind==='stock'?'Add stock':'Add request')+'</button></form>':'')+'</article>'
  }
  function select(kind,items,title){
    return '<label>'+title+'<select name="'+kind+'">'+items.filter(x=>x.qty).map(x=>'<option value="'+x.id+'">'+(x.urgent?'Urgent · ':'')+place(x)+' ('+x.qty+')</option>').join('')+'</select></label>'
  }
  const route=r=>esc(stock(r).name)+' → '+esc(shelter(r.need).name)+' · '+stock(r).item+(r.from?' (rerouted from '+esc(shelter(r.from).name)+')':'')
  const log=r=>'<div class="line row"><div><b>'+r.qty+' × '+route(r)+'</b><br>'+esc(r.alias)+(r.mine?' (you)':'')+' · '+r.status+'</div><div>'+controls(r)+'</div></div>'
  const mine=active.filter(r=>r.mine)
  const history=d.runs.filter(r=>!r.mine || !['Reserved','Needs rerouting'].includes(r.status))
  page.innerHTML='<small>'+(d.sample?'SAMPLE DATA / ':'')+(d.admin?'COORDINATOR':'VOLUNTEER')+'</small><div class="row"><h2>'+esc(d.name)+'</h2><div><button class="link" id="refresh">Refresh ↻</button><button id="copy">Copy volunteer link</button></div></div>'+
  (d.admin?'Bookmark this private coordinator URL. Share only the volunteer link.':'Use this browser to finish your pickups.')+' Use aliases and public landmarks only.'+
  '<section class="balances">'+ledger('Blankets')+ledger('Jackets')+'</section>'+
  held.filter(r=>r.mine).map(recovery).join('')+
  (mine.length?'<article class="stops"><small>YOUR PICKUPS &nbsp; / &nbsp; '+total(mine)+' ITEMS</small>'+mine.map(log).join('')+'</article>':'')+
  (held.some(r=>!r.mine)?'<article class="rescue"><strong>'+total(held.filter(r=>!r.mine))+' items need rerouting.</strong> The volunteer can review new stops. These items are still assigned.</article>':'')+
  '<section class="grid">'+list('stock','Pickup points','Collection point')+list('need','Shelter needs','Shelter')+
  '<article><h3>Reserve a pickup</h3>'+(d.stock.some(s=>s.qty&&options(s))?'<form class="stack" data-kind="claim">'+select('stock',d.stock.filter(s=>options(s)),'From')+'<label>To · same neighbourhood first<select name="need"></select></label>'+quantity+'<label>Volunteer alias<input required name="alias" maxlength="32"></label><button>Reserve items →</button></form>':'A pickup needs both available stock and a matching item request.')+'</article></section>'+
  '<h3 style="margin-top:32px">Pickup log</h3>'+(history.map(log).join('')||(d.runs.length?'Your active pickups are shown above.':'No pickups yet.'))+
  '<footer><small>'+esc(d.decision)+'</small>'+(Number.isInteger(d.revision)?'<details><summary>AWS receipt · revision '+d.revision+'</summary><p>Amplify Hosting → API Gateway → Lambda → DynamoDB</p><div>Drive revision '+d.revision+' · '+esc(d.decision)+'</div><code>API request '+esc(d.requestId||'unavailable')+'</code></details>':'<small>Local SQLite</small>')+'</footer>'
  page.querySelectorAll('[data-rescue]').forEach(btn=>btn.onclick=()=>{
    const r=held.find(x=>x.id===btn.dataset.rescue)
    send('rescue',{id:r.id,plan:r.plan})
  })
  const claim=page.querySelector('[data-kind=claim]')
  if(claim){
    const {stock,need,qty}=claim.elements
    need.onchange=()=>qty.max=Math.min(d.stock.find(x=>x.id===stock.value).qty,needs.find(n=>n.id===need.value).qty)
    stock.onchange=()=>{need.innerHTML=options(d.stock.find(x=>x.id===stock.value));need.onchange()}
    stock.onchange()
  }
  document.querySelector('#refresh').onclick=()=>send('view')
  document.querySelector('#copy').onclick=async()=>{
    const url=location.origin+'/#'+d.invite
    try{await navigator.clipboard.writeText(url);notice.textContent='Volunteer link copied.'}catch{prompt('Copy volunteer link',url)}
  }
  page.querySelectorAll('form').forEach(f=>f.onsubmit=e=>{
    e.preventDefault()
    const data=formData(f),kind=f.dataset.kind
    if(kind==='claim')data.requestVersion=shelter(data.need).version
    if(kind==='redirect')data.version=shelter(data.need).version
    send(['claim','revise','redirect'].includes(kind)?kind:'post',{...data,version:Number(data.version),kind,urgent:!!data.urgent})
  })
  for(const a of ['deliver','release'])page.querySelectorAll('[data-'+a+']').forEach(btn=>btn.onclick=()=>{if(a==='deliver'||confirm('Are all these items back at the pickup point?'))send(a,{id:btn.dataset[a]})})
}
if(key){page.textContent='Opening drive…';send('view')}
