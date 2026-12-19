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
    notice.textContent=({view:'',revise:'Request updated. Check the pickup log for route changes.',rescue:'Split saved. Report each drop-off separately.',redirect:'Destination updated. Check remaining items.',post:'Added to the drive.',claim:'Pickup reserved. Report the drop-off on arrival.',deliver:'Drop-off reported. The coordinator can now share the shelter link.',release:'Released. Stock restored.',issue:'Receipt ready. Copy the private link directly to the shelter.',receive:'Receipt saved. Thank you.',resolve:'Discrepancy closed.',locate:'Meeting point updated.'})[action]
  }catch{notice.textContent='Could not load the drive. Check your connection and refresh.'}
  finally{busy=false;page.setAttribute('aria-busy','false')}
}
window.onhashchange=()=>location.reload()
document.querySelector('#create').onsubmit=e=>{e.preventDefault();send('create',formData(e.target))}
document.querySelector('#sample').onclick=()=>send('create',{name:'Delhi winter drive',sample:true})
const quantity='<label>Quantity<input name="qty" type="number" required min="1" max="10000" value="1"></label>'
async function copyLink(token,message){
  const url=location.origin+'/#'+token
  try{await navigator.clipboard.writeText(url);notice.textContent=message}catch{prompt('Copy private link',url)}
}
function receiptView(r){
  const done=Number.isInteger(r.received)
  page.innerHTML=`<article class="receipt">
    <small>${r.sample?'SAMPLE DATA / ':''}SHELTER RECEIPT · ${esc(r.ref)}</small>
    <h2>${esc(r.shelter)}</h2>
    <div>${esc(r.area)} · ${esc(r.drive)}</div>
    <h3>${r.expected} ${esc(r.item.toLowerCase())} reported</h3>
    ${done?'<p class="received">You confirmed '+r.received+' of '+r.expected+'. '+(r.expected>r.received?'The remaining request has reopened.':'The full delivery is recorded.')+' This link is now closed.</p>':
    r.own?'<p>The volunteer who reported this delivery cannot acknowledge it. The shelter must open this link on its own device.</p>':
    '<p>Count the items before signing. If fewer arrived, enter the actual count, including zero.</p>'+
    '<form class="stack" id="receive"><label>Quantity received<input required type="number" min="0" max="'+r.expected+'" name="qty" placeholder="Enter count"></label>'+
    '<label><input type="checkbox" required style="width:auto"> I am receiving these items for this shelter.</label>'+
    '<button>Confirm receipt</button></form><small>Single use · Expires '+esc(new Date(r.expires).toLocaleString())+'</small>'}
  </article>`
  if(done)history.replaceState(null,'',location.pathname)
  const form=document.querySelector('#receive')
  if(form)form.onsubmit=e=>{
    e.preventDefault()
    const qty=Number(form.elements.qty.value)
    if(confirm('Confirm '+qty+' of '+r.expected+' items received? This closes the receipt.'))send('receive',{qty})
  }
}
function pinInput(pin){
  return '<label>Public meeting point (optional)<input name="pin" maxlength="48" value="'+(pin?pin.lat+', '+pin.lon:'')+'" placeholder="Latitude, longitude"></label>'+
    '<button type="button" class="pin light">Use current location</button><small>Visible to everyone with the drive link. Use only public points.</small>'
}
function point(x,admin){
  const text=x.pin?x.pin.lat+', '+x.pin.lon:''
  return '<div class="point">'+(text?'<a rel="noopener noreferrer" target="_blank" href="https://www.google.com/maps/search/?api=1&query='+encodeURIComponent(text)+'">Open meeting point ↗</a>':'')+
    (admin?'<details><summary>'+(text?'Edit':'Add')+' meeting point</summary><form data-kind="locate" class="stack">'+
    '<input type="hidden" name="id" value="'+x.id+'"><input type="hidden" name="version" value="'+(x.version||0)+'">'+pinInput(x.pin)+'<button>Save location</button></form></details>':'')+'</div>'
}
function receiptControls(r,admin){
  const short=r.qty-r.received
  if(r.status==='Shortfall')return '<strong>'+short+' missing · request reopened</strong>'+(admin?
    '<div><button data-returned="'+r.id+'">Back at pickup point</button> <button class="light" data-lost="'+r.id+'">Record loss</button></div>':'')
  if(!admin||!['Delivered','Awaiting receipt'].includes(r.status))return ''
  return r.receiptKey?'<div><button data-copy-receipt="'+r.id+'">Copy shelter link</button> <button class="light" data-issue="'+r.id+'">Replace link</button></div><small>Send directly to the shelter · expires '+esc(new Date(r.expires).toLocaleString())+'</small>':
    '<button data-issue="'+r.id+'">Create shelter link</button>'
}
function render(d){
  const current=++generation
  clearInterval(window.watchDrive)
  if(d.receipt)return receiptView(d.receipt)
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
  const awaiting=d.runs.filter(r=>['Awaiting receipt','Delivered'].includes(r.status))
  function ledger(item){
    const count=runs=>total(runs.filter(r=>stock(r).item===item))
    const ready=total(d.stock.filter(s=>s.item===item))
    const assigned=count(active), rerouting=count(held),pending=count(awaiting)
    const reports=d.runs.filter(r=>stock(r).item===item&&Number.isInteger(r.received))
    const done=reports.reduce((s,r)=>s+r.received,0)
    const gap=status=>reports.filter(r=>r.status===status).reduce((s,r)=>s+r.qty-r.received,0)
    const missing=gap('Shortfall'),lost=gap('Lost balance')
    const values=[ready,assigned,rerouting,done,pending,missing,lost]
    const sum=values.reduce((a,b)=>a+b,0)
    const segments=values.map(q=>'<i style="width:'+100*q/(sum||1)+'%"></i>').join('')
    return '<div class="ledger"><b>'+item+' · '+sum+' logged</b><div class="bar" aria-hidden="true">'+segments+'</div><div>'+ready+' available · '+assigned+' assigned · '+rerouting+' rerouting</div><div>'+pending+' awaiting receipt · '+done+' confirmed'+(missing?' · '+missing+' disputed':'')+(lost?' · '+lost+' lost':'')+'</div></div>'
  }
  function recovery(r){
    const plan=r.plan||[], left=r.qty-total(plan)
    const stops=plan.map(s=>{
      const n=shelter(s.need)
      return '<li><b>'+s.qty+' × '+esc(n.name)+'</b> · '+esc(Locations.label(stock(r),n))+(n.urgent?' · Urgent':'')+'</li>'
    }).join('')
    return '<article class="rescue"><small>ROUTE CHANGE &nbsp; / &nbsp; '+esc(r.alias)+'</small><h3>'+r.qty+' '+stock(r).item.toLowerCase()+' need a new destination</h3>'+
      '<div>'+esc(shelter(r.need).name)+' reduced its request. Keep these items with you until reassigned or returned.</div>'+
      (stops?'<ol>'+stops+'</ol><div>Urgent first, then straight-line distance from pickup. Up to four stops.</div>'+
      (left?'<strong>'+left+' will stay with you for another trip or return.</strong>':'')+
      '<div><button data-rescue="'+r.id+'">Accept '+plan.length+(plan.length===1?' stop':' stops')+' · '+total(plan)+' items</button></div>':'')+
      '<details><summary>Choose a different shelter or return items</summary>'+controls(r)+'</details></article>'
  }
  function options(s){
    return needs.filter(n=>n.qty && n.item===s.item)
      .sort((a,b)=>Locations.compare(s,a,b))
      .map(n=>'<option value="'+n.id+'">'+esc(Locations.label(s,n))+' · '+(n.urgent?'Urgent · ':'')+esc(n.name)+' ('+n.qty+')</option>').join('')
  }
  function change(x){
    const reserved=total(active.filter(r=>r.need===x.id))
    return '<small>'+reserved+' assigned</small>'+(!d.admin?'':'<details><summary>Edit need</summary><form data-kind="revise" class="stack"><input type="hidden" name="need" value="'+x.id+'"><input type="hidden" name="version" value="'+(x.version||0)+'"><label>Still needed, including assigned<input name="qty" type="number" min="0" max="10000" required value="'+(reserved+x.qty)+'"></label>Excess stays with the volunteer for rerouting.<button>Update need</button></form></details>')
  }
  function controls(r){
    const reroute=r.status==='Needs rerouting'
    if(!reroute && r.status!=='Reserved')return receiptControls(r,d.admin)
    const release=r.mine||d.admin?'<button class="light" data-release="'+r.id+'">Confirm return / release</button>':''
    if(!r.mine)return release
    if(!reroute)return release+'<button data-deliver="'+r.id+'">Report drop-off</button>'
    const choices=options(stock(r))
    return release+(choices?'<form data-kind="redirect"><input type="hidden" name="id" value="'+r.id+'"><label>New destination · up to '+r.qty+' items<select name="need">'+choices+'</select></label><button>Reroute</button></form>':'No matching request. Return items to the pickup point.')
  }
  const needs=d.need.slice().sort((a,b)=>Number(b.urgent)-Number(a.urgent))
  function list(kind,title,field){
    return '<article><h3>'+title+'</h3>'+((kind==='need'?needs:d.stock).map(x=>'<div class="line row"><span>'+(x.urgent?'<strong>Urgent · </strong>':'')+place(x)+'</span><b>'+x.qty+' open</b>'+(kind==='need'?change(x):'')+point(x,d.admin)+'</div>').join('')||'No entries yet.')+
    (d.admin?'<details class="new" '+(!d[kind].length?'open':'')+'><summary>'+(kind==='stock'?'Add a pickup point':'Add a shelter request')+'</summary><form class="stack" data-kind="'+kind+'"><label>'+field+'<input required maxlength="60" name="name"></label><label>Neighbourhood<input required maxlength="60" name="area" placeholder="e.g. North Delhi"></label>'+pinInput()+'<label>Item<select name="item"><option>Blankets</option><option>Jackets</option></select></label>'+quantity+(kind==='need'?'<label><input style="width:auto" type="checkbox" name="urgent"> Urgent</label>':'')+'<button>'+(kind==='stock'?'Add stock':'Add request')+'</button></form></details>':'')+'</article>'
  }
  function select(kind,items,title){
    return '<label>'+title+'<select name="'+kind+'">'+items.filter(x=>x.qty).map(x=>'<option value="'+x.id+'">'+(x.urgent?'Urgent · ':'')+place(x)+' ('+x.qty+')</option>').join('')+'</select></label>'
  }
  const route=r=>esc(stock(r).name)+' → '+esc(shelter(r.need).name)+' · '+stock(r).item+(r.from?' (rerouted from '+esc(shelter(r.from).name)+')':'')
  const log=r=>'<div class="line row"><div><b>'+r.qty+' × '+route(r)+'</b><br>'+esc(r.alias)+(r.mine?' (you)':'')+' · '+(r.status==='Delivered'?'Legacy report · unconfirmed':r.status)+
    (r.receivedAt?'<br><small>'+r.received+' of '+r.qty+' received · '+esc(new Date(r.receivedAt).toLocaleString())+'</small>':'')+
    (r.status==='Reserved'?' · '+esc(Locations.label(stock(r),shelter(r.need)))+point(shelter(r.need),false):'')+'</div><div>'+controls(r)+'</div></div>'
  const mine=active.filter(r=>r.mine)
  const follow=d.runs.filter(r=>awaiting.includes(r)||r.status==='Shortfall')
  const history=d.runs.filter(r=>!follow.includes(r)&&(!r.mine || !['Reserved','Needs rerouting'].includes(r.status)))
  page.innerHTML='<small>'+(d.sample?'SAMPLE DATA / ':'')+(d.admin?'COORDINATOR':'VOLUNTEER')+'</small><div class="row"><h2>'+esc(d.name)+'</h2><div><button class="link" id="refresh">Refresh ↻</button><button id="copy">Copy volunteer link</button></div></div>'+
  (d.admin?'Bookmark this private page. Send volunteer and shelter links separately.':'Use this browser to finish your pickups.')+' Use aliases and public landmarks only.'+
  '<section class="balances">'+ledger('Blankets')+ledger('Jackets')+'</section>'+
  held.filter(r=>r.mine).map(recovery).join('')+
  (mine.length?'<article class="stops"><small>YOUR PICKUPS &nbsp; / &nbsp; '+total(mine)+' ITEMS</small>'+mine.map(log).join('')+'</article>':'')+
  (follow.length?'<article class="handoff"><small>HANDOFFS · '+follow.length+' OPEN</small><h3>Waiting for confirmation</h3>'+(d.admin?'Send each link directly to the receiving shelter. Refresh to check receipts.':'The coordinator sends a separate receipt link to each shelter. Refresh to check progress.')+follow.map(log).join('')+'</article>':'')+
  (held.some(r=>!r.mine)?'<article class="rescue"><strong>'+total(held.filter(r=>!r.mine))+' items need rerouting.</strong> The volunteer can review new stops. These items are still assigned.</article>':'')+
  '<section class="grid">'+list('stock','Pickup points','Collection point')+list('need','Shelter needs','Shelter')+
  '<article><h3>Reserve a pickup</h3>'+(d.stock.some(s=>s.qty&&options(s))?'<form class="stack" data-kind="claim">'+select('stock',d.stock.filter(s=>options(s)),'From')+'<label>To · closest first<select name="need"></select></label><div id="match"></div>'+quantity+'<label>Volunteer alias<input required name="alias" maxlength="32"></label><button>Reserve items →</button></form>':'A pickup needs both available stock and a matching item request.')+'</article></section>'+
  '<h3 style="margin-top:32px">Pickup log</h3>'+(history.map(log).join('')||(d.runs.length?'Your active pickups are shown above.':'No pickups yet.'))+
  '<footer><small>'+esc(d.decision)+'</small>'+(Number.isInteger(d.revision)?'<details><summary>AWS receipt · revision '+d.revision+'</summary><p>Amplify Hosting → API Gateway → Lambda → DynamoDB</p><div>Drive revision '+d.revision+' · '+esc(d.decision)+'</div><code>API request '+esc(d.requestId||'unavailable')+'</code></details>':'<small>Local SQLite</small>')+'</footer>'
  page.querySelectorAll('[data-rescue]').forEach(btn=>btn.onclick=()=>{
    const r=held.find(x=>x.id===btn.dataset.rescue)
    send('rescue',{id:r.id,plan:r.plan})
  })
  const claim=page.querySelector('[data-kind=claim]')
  if(claim){
    const {stock,need,qty}=claim.elements
    need.onchange=()=>{
      const s=d.stock.find(x=>x.id===stock.value),n=shelter(need.value)
      qty.max=Math.min(s.qty,n.qty)
      document.querySelector('#match').textContent=n.name+' · '+n.area+' · '+Locations.label(s,n)+(s.pin&&n.pin?' straight line':'')+' · Up to '+qty.max+' '+s.item.toLowerCase()
    }
    stock.onchange=()=>{need.innerHTML=options(d.stock.find(x=>x.id===stock.value));need.onchange()}
    stock.onchange()
  }
  document.querySelector('#refresh').onclick=()=>send('view')
  document.querySelector('#copy').onclick=()=>copyLink(d.invite,'Volunteer link copied.')
  page.querySelectorAll('[data-issue]').forEach(btn=>btn.onclick=()=>{
    const id=btn.dataset.issue
    if(d.legacy&&!confirm('This older drive needs a new volunteer link for receipt privacy. Existing volunteer links will stop working. Continue and share the new volunteer link?'))return
    if(d.runs.find(r=>r.id===id).receiptKey&&!confirm('Invalidate the old shelter link and issue a new one?'))return
    send('issue',{id,upgrade:d.legacy})
  })
  page.querySelectorAll('[data-copy-receipt]').forEach(btn=>btn.onclick=()=>{
    const r=d.runs.find(r=>r.id===btn.dataset.copyReceipt)
    copyLink(r.receiptKey,'Private receipt copied for '+shelter(r.need).name+'.')
  })
  for(const outcome of ['lost','returned'])page.querySelectorAll('[data-'+outcome+']').forEach(btn=>btn.onclick=()=>{
    if(confirm(outcome==='lost'?'Record the disputed balance as lost? This will not restore stock.':'Have all disputed items physically returned to the pickup point?'))send('resolve',{id:btn.dataset[outcome],outcome})
  })
  page.querySelectorAll('.pin').forEach(btn=>btn.onclick=()=>{
    if(!navigator.geolocation){notice.textContent='Location unavailable. Enter coordinates manually.';return}
    btn.disabled=true
    navigator.geolocation.getCurrentPosition(pos=>{
      btn.form.elements.pin.value=pos.coords.latitude.toFixed(4)+', '+pos.coords.longitude.toFixed(4)
      btn.disabled=false
      notice.textContent='Check the public meeting point before saving. Nothing has been shared yet.'
    },()=>{btn.disabled=false;notice.textContent='Location unavailable. Enter coordinates manually or leave blank.'},{timeout:10000})
  })
  page.querySelectorAll('form').forEach(f=>f.onsubmit=e=>{
    e.preventDefault()
    const data=formData(f),kind=f.dataset.kind
    if(kind==='claim'){
      data.requestVersion=shelter(data.need).version
      data.stockVersion=d.stock.find(s=>s.id===data.stock).version
    }
    if(kind==='redirect')data.version=shelter(data.need).version
    send(['claim','revise','redirect','locate'].includes(kind)?kind:'post',{...data,version:Number(data.version),kind,urgent:!!data.urgent})
  })
  for(const a of ['deliver','release'])page.querySelectorAll('[data-'+a+']').forEach(btn=>btn.onclick=()=>{if(a==='deliver'||confirm('Are all these items back at the pickup point?'))send(a,{id:btn.dataset[a]})})
}
if(key){page.textContent='Opening drive…';send('view')}
