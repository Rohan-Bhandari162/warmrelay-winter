const page=document.querySelector('#page'), notice=document.querySelector('#notice')
const user=localStorage.relayUser ||= crypto.randomUUID()
let key=location.hash.slice(1), busy=false
const esc=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
const formData=f=>Object.fromEntries(new FormData(f))
async function send(action,data={}){
  if(busy)return
  busy=true
  notice.textContent='Working…'
  try{
    const resp=await fetch('/api',{method:'POST',body:JSON.stringify({...data,qty:Number(data.qty),action,user,key})})
    const d=await resp.json()
    if(!resp.ok){notice.textContent=d.error;return}
    if(d.key){location.hash=d.key;return}
    render(d)
    notice.textContent=({view:'',post:'Added to the drive.',claim:'Pickup reserved. Confirm once it arrives.',deliver:'Delivery recorded.',release:'Released. Stock and shelter need restored.'})[action]
  }catch{notice.textContent='Could not load the drive. Check your connection and refresh.'}
  finally{busy=false}
}
window.onhashchange=()=>location.reload()
document.querySelector('#create').onsubmit=e=>{e.preventDefault();send('create',formData(e.target))}
document.querySelector('#sample').onclick=()=>send('create',{name:'Delhi winter drive',sample:true})
const quantity='<label>Blankets<input name="qty" type="number" required min="1" max="10000" value="1"></label>'
function render(d){
  const total=a=>a.reduce((sum,x)=>sum+x.qty,0)
  const active=d.runs.filter(r=>r.status==='Reserved')
  const needs=d.need.slice().sort((a,b)=>Number(b.urgent)-Number(a.urgent))
  function list(kind,title,field){
    return '<article><h3>'+title+'</h3>'+((kind==='need'?needs:d.stock).map(x=>'<div class="line row"><span>'+(x.urgent?'<strong>Urgent · </strong>':'')+esc(x.name)+'</span><b>'+x.qty+' left</b></div>').join('')||'No entries yet.')+
    (d.admin?'<form class="stack" data-kind="'+kind+'"><label>'+field+'<input required maxlength="60" name="name"></label>'+quantity+(kind==='need'?'<label><input style="width:auto" type="checkbox" name="urgent"> Urgent</label>':'')+'<button>'+(kind==='stock'?'Add stock':'Add request')+'</button></form>':'')+'</article>'
  }
  function select(kind,items,title){
    return '<label>'+title+'<select name="'+kind+'">'+items.filter(x=>x.qty).map(x=>'<option value="'+x.id+'">'+(x.urgent?'Urgent · ':'')+esc(x.name)+' ('+x.qty+')</option>').join('')+'</select></label>'
  }
  const route=r=>['stock','need'].map(k=>esc(d[k].find(x=>x.id===r[k]).name)).join(' → ')
  page.innerHTML='<small>'+(d.sample?'SAMPLE DATA / ':'')+(d.admin?'COORDINATOR':'VOLUNTEER')+'</small><div class="row"><h2>'+esc(d.name)+'</h2><div><button class="link" id="refresh">Refresh ↻</button><button id="copy">Copy volunteer link</button></div></div>'+
  (d.admin?'Bookmark this private coordinator URL. Share only the volunteer link.':'Use this browser to finish your pickups.')+' Use aliases and public landmarks only.'+
  '<section class="grid stats">'+[['Available',total(d.stock)],['Reserved',total(active)],['Delivered',total(d.runs.filter(r=>r.status==='Delivered'))]].map(([k,v])=>'<article><small>'+k+'</small><h3>'+v+'</h3></article>').join('')+'</section>'+
  '<section class="grid">'+list('stock','Pickup points','Collection point')+list('need','Shelter needs','Shelter')+
  '<article><h3>Reserve a pickup</h3>'+(total(d.stock)&&total(needs)?'<form class="stack" data-kind="claim">'+select('stock',d.stock,'From')+select('need',needs,'To')+quantity+'<label>Volunteer alias<input required name="alias" maxlength="32"></label><button>Reserve blankets →</button></form>':'A pickup needs both available stock and an open request.')+'</article></section>'+
  '<h3 style="margin-top:32px">Pickup log</h3>'+(d.runs.map(r=>'<div class="line row"><div><b>'+r.qty+' × '+route(r)+'</b><br>'+esc(r.alias)+(r.mine?' (you)':'')+' · '+r.status+'</div><div>'+(r.status==='Reserved'?((r.mine||d.admin?'<button class="light" data-release="'+r.id+'">Release</button>':'')+(r.mine?'<button data-deliver="'+r.id+'">Confirm delivery</button>':'')):'')+'</div></div>').join('')||'No pickups yet.')+'<hr><small>AWS open source · '+esc(d.decision)+'</small>'
  document.querySelector('#refresh').onclick=()=>send('view')
  document.querySelector('#copy').onclick=async()=>{
    const url=location.origin+'/#'+d.invite
    try{await navigator.clipboard.writeText(url);notice.textContent='Volunteer link copied.'}catch{prompt('Copy volunteer link',url)}
  }
  page.querySelectorAll('form').forEach(f=>f.onsubmit=e=>{
    e.preventDefault()
    const data=formData(f),kind=f.dataset.kind
    send(kind==='claim'?'claim':'post',{...data,kind,urgent:!!data.urgent})
  })
  for(const a of ['deliver','release'])page.querySelectorAll('[data-'+a+']').forEach(btn=>btn.onclick=()=>send(a,{id:btn.dataset[a]}))
}
if(key){page.textContent='Opening drive…';send('view')}
