const page=document.querySelector('#page'), notice=document.querySelector('#notice')
const apiEndpoint='/api'
const user=localStorage.relayUser ||= crypto.randomUUID()
let key=location.hash.slice(1), busy=false, generation=0
const esc=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
const formData=f=>Object.fromEntries(new FormData(f))
// Retry only reservations, with exactly the same ID and quantities.
async function request(action,body){
  for(let attempt=0; ;attempt++){
    try{
      const resp=await fetch(apiEndpoint,{method:'POST',signal:AbortSignal.timeout(18000),headers:{'Content-Type':'application/json'},body})
      if(action==='claim'&&[502,503,504].includes(resp.status))throw Error('Uncertain reservation')
      if(resp.status===429)return {resp}
      return {resp,d:await resp.json()}
    }catch(error){
      if(action!=='claim'||attempt)throw error
      notice.textContent=t('Checking whether your pickup was saved…','पिकअप सहेजा गया या नहीं, जाँच रहे हैं…')
      await new Promise(resolve=>setTimeout(resolve,600))
    }
  }
}
async function send(action,data={}){
  if(busy)return
  busy=true
  page.setAttribute('aria-busy','true')
  notice.textContent=t('Working…','कृपया प्रतीक्षा करें…')
  try{
    const {resp,d}=await request(action,JSON.stringify({...data,qty:Number(data.qty),action,user,key}))
    if(resp.status===429){notice.textContent=t('Busy right now. Please retry in a few seconds.','कुछ सेकंड बाद फिर कोशिश करें।');return}
    if(!resp.ok){
      notice.textContent=errorText(d.error,resp.status)
      if(resp.status===404){
        clearInterval(window.watchDrive)
        RouteMap.reset()
        const retry=document.createElement('button')
        retry.textContent=t('Open WarmRelay','WarmRelay खोलें')
        retry.onclick=()=>location.assign('/')
        page.replaceChildren(retry)
      }
      if(resp.status===409 && page.querySelector('#refresh')){
        const reload=document.createElement('button')
        reload.textContent=t('Refresh drive','अभियान रीफ़्रेश करें')
        reload.onclick=()=>send('view')
        notice.append(' ',reload)
      }
      return
    }
    if(d.key){location.hash=d.key;return}
    render(d,d.replayed?'view':action)
    if(d.replayed){
      notice.textContent=t('This reservation was already saved. Check your pickups for its current status.','यह पिकअप पहले ही सहेजा गया था। मौजूदा स्थिति के लिए अपने पिकअप देखें।')
      page.querySelector('.rescue,.stops,.handoff,#history')?.scrollIntoView({block:'start'})
      return
    }
    const nextStep={claim:'.stops',rescue:'.stops',redirect:'.stops',deliver:'.handoff',rotate:'#copy',resolve:'.balances',revise:'.rescue',receive:'.receipt'}
    if(nextStep[action])page.querySelector(nextStep[action])?.scrollIntoView({block:'start'})
    notice.textContent=hindi?({
      view:'',revise:'माँग बदल गई। पिकअप सूची में नए स्थान देखें।',rescue:'नए स्थान सहेजे गए। हर डिलीवरी अलग दर्ज करें।',
      redirect:'स्थान बदला। बाकी सामान जाँचें।',post:'अभियान में जोड़ा गया।',claim:'पिकअप बुक हुआ। पहुँचने पर डिलीवरी दर्ज करें।',
      deliver:'डिलीवरी दर्ज हुई। समन्वयक अब आश्रय को लिंक भेज सकते हैं।',release:'सामान फिर उपलब्ध है।',issue:'निजी लिंक सीधे आश्रय को भेजें।',
      receive:'प्राप्ति दर्ज हुई। धन्यवाद।',resolve:'अंतर का हिसाब पूरा हुआ।',locate:'स्थान अपडेट हुआ।',rotate:'पुराना लिंक बंद हो गया। नया लिंक स्वयंसेवकों को भेजें।'
    })[action]:({rotate:'Old link retired. Copy and share the new volunteer link.',view:'',revise:'Request updated. Check the pickup log for route changes.',rescue:'Split saved. Report each drop-off separately.',redirect:'Destination updated. Check remaining items.',post:'Added to the drive.',claim:'Pickup reserved. Report the drop-off on arrival.',deliver:'Drop-off reported. The coordinator can now share the shelter link.',release:'Released. Stock restored.',issue:'Receipt ready. Copy the private link directly to the shelter.',receive:'Receipt saved. Thank you.',resolve:'Discrepancy closed.',locate:'Meeting point updated.'})[action]
  }catch{notice.textContent=action==='claim'?t('Reservation status unknown. Refresh and check your pickups before reserving again.','बुकिंग की पुष्टि नहीं हुई। फिर से बुक करने से पहले रीफ़्रेश करके अपने पिकअप देखें।'):t('Could not load the drive. Check your connection and refresh.','कनेक्शन जाँचें और फिर रीफ़्रेश करें।')}
  finally{busy=false;page.setAttribute('aria-busy','false')}
}
window.onhashchange=()=>location.reload()
document.querySelector('#create').onsubmit=e=>{e.preventDefault();send('create',formData(e.target))}
document.querySelector('#sample').onclick=()=>send('create',{name:'Delhi winter drive',sample:true})
const quantity='<label>'+t('Quantity','संख्या')+'<input name="qty" type="number" required min="1" max="10000" value="1"></label>'
async function copyLink(token,message){
  const url=location.origin+'/#'+token
  try{await navigator.clipboard.writeText(url);notice.textContent=message}catch{prompt(t('Copy private link','निजी लिंक कॉपी करें'),url)}
}
function receiptView(r){
  const done=Number.isInteger(r.received)
  const intro=r.sample?t('SAMPLE DATA / ','उदाहरण / '):''
  page.innerHTML=`<article class="receipt">
    <small>${intro}${t('SHELTER RECEIPT','आश्रय की रसीद')} · ${esc(r.ref)}</small>
    <h2>${esc(r.shelter)}</h2>
    <div>${esc(r.area)} · ${esc(r.drive)}</div>
    <h3>${r.expected} ${itemName(r.item).toLowerCase()} ${t('reported','भेजे गए')}</h3>
    ${done?'<p class="received">'+t('You confirmed '+r.received+' of '+r.expected+'. ',r.expected+' में से '+r.received+' मिलने की पुष्टि हुई। ')+
    (r.expected>r.received?t('The remaining request has reopened.','बाकी की माँग फिर खुल गई है।'):t('The full delivery is recorded.','पूरी डिलीवरी दर्ज हो गई है।'))+t(' This link is now closed.',' यह लिंक अब बंद है।')+'</p>':
    r.own?t('The shelter must confirm this delivery on its own device.','आश्रय अपने डिवाइस से डिलीवरी की पुष्टि करे।'):
    '<p>'+t('Count the items first. Enter the actual count, including zero.','पहले सामान गिनें। जितना मिला उतना लिखें। कुछ नहीं मिला तो 0 लिखें।')+'</p>'+
    '<form class="stack" id="receive"><label>'+t('Quantity received','प्राप्त संख्या')+'<input required type="number" min="0" max="'+r.expected+'" name="qty"></label>'+
    '<label><input type="checkbox" required style="width:auto"> '+t('I am receiving these items for this shelter.','मैं इस आश्रय की ओर से सामान ले रहा/रही हूँ।')+'</label>'+
    '<button>'+t('Confirm receipt','प्राप्ति की पुष्टि करें')+'</button></form><small>'+t('Single use · Expires ','एक बार उपयोग · अंतिम समय ')+when(r.expires)+'</small>'}
  </article>`
  if(done)history.replaceState(null,'',location.pathname)
  const form=document.querySelector('#receive')
  if(form)form.onsubmit=e=>{
    e.preventDefault()
    const qty=Number(form.elements.qty.value)
    if(confirm(t('Confirm '+qty+' of '+r.expected+' items received? This closes the receipt.',r.expected+' में से '+qty+' मिले? पुष्टि के बाद रसीद बंद होगी।')))send('receive',{qty})
  }
}
function pinInput(pin){
  return '<label>'+t('Public meeting point (optional)','सार्वजनिक मिलने का स्थान (वैकल्पिक)')+'<input name="pin" maxlength="48" value="'+(pin?pin.lat+', '+pin.lon:'')+'" placeholder="'+t('Latitude, longitude','अक्षांश, देशांतर')+'"></label>'+
    '<button type="button" class="pin light">'+t('Use current location','मौजूदा जगह चुनें')+'</button><small>'+t('Visible to everyone with the drive link. Use only public points.','लिंक वाले सभी लोग इसे देख सकते हैं। केवल सार्वजनिक स्थान चुनें।')+'</small>'
}
function point(x,admin){
  const text=x.pin?x.pin.lat+', '+x.pin.lon:''
  return '<div class="point">'+(text?'<a rel="noopener noreferrer" target="_blank" href="https://www.google.com/maps/search/?api=1&query='+encodeURIComponent(text)+'">'+t('Open meeting point ↗','स्थान देखें ↗')+'</a>':'')+
    (admin?'<details><summary>'+(text?t('Edit meeting point','स्थान बदलें'):t('Add meeting point','स्थान जोड़ें'))+'</summary><form data-kind="locate" class="stack">'+
    '<input type="hidden" name="id" value="'+x.id+'"><input type="hidden" name="version" value="'+(x.version||0)+'">'+pinInput(x.pin)+'<button>'+t('Save location','स्थान सहेजें')+'</button></form></details>':'')+'</div>'
}
function receiptControls(r,admin){
  const short=r.qty-r.received
  if(r.status==='Shortfall')return '<strong>'+short+t(' missing · request reopened',' कम · माँग फिर खुली')+'</strong>'+(admin?
    '<div><button data-returned="'+r.id+'">'+t('Back at pickup point','पिकअप स्थान पर वापस मिला')+'</button> <button class="light" data-lost="'+r.id+'">'+t('Record loss','नुकसान दर्ज करें')+'</button></div>':'')
  if(!admin||!['Delivered','Awaiting receipt'].includes(r.status))return ''
  return r.receiptKey?'<div><button data-copy-receipt="'+r.id+'">'+t('Copy shelter link','आश्रय का लिंक कॉपी करें')+'</button> <button class="light" data-issue="'+r.id+'">'+t('Replace link','लिंक बदलें')+'</button></div><small>'+t('Send directly to the shelter · expires ','सीधे आश्रय को भेजें · अंतिम समय ')+when(r.expires)+'</small>':
    '<button data-issue="'+r.id+'">'+t('Create shelter link','आश्रय का लिंक बनाएँ')+'</button>'
}
function render(d,action='view'){
  RouteMap.reset()
  const current=++generation
  clearInterval(window.watchDrive)
  if(d.receipt)return receiptView(d.receipt)
  if(d.runs.some(r=>r.mine && ['Reserved','Needs rerouting','Awaiting receipt'].includes(r.status))){
    let polling=false
    window.watchDrive=setInterval(async()=>{
      if(busy||polling||document.hidden)return
      polling=true
      try{
        const response=await fetch(apiEndpoint,{method:'POST',signal:AbortSignal.timeout(9000),headers:{'Content-Type':'application/json'},body:JSON.stringify({user,key,action:'view'})})
        const next=await response.json()
        if(response.status===404 && !busy && current===generation)return send('view')
        if(!response.ok)throw Error()
        if(busy||current!==generation)return
        const mine=x=>x.runs.filter(r=>r.mine).map(r=>[r,x.stock.find(s=>s.id===r.stock)?.pin,x.need.find(n=>n.id===r.need)?.pin])
        if(JSON.stringify(mine(d))!==JSON.stringify(mine(next))){
          if(page.querySelector('form:focus-within, details[open], [data-dirty], #find:focus')){
            notice.textContent=t('Pickup changed. Refresh now and check the log before delivering.','पिकअप बदला है। पहुँचाने से पहले रीफ़्रेश करके सूची देखें।')
          }else{
            render(next)
            notice.textContent=t('Pickup changed. Review your updated stops and receipts.','पिकअप बदला है। नए स्थान और रसीदें जाँचें।')
          }
        }
      }catch{if(!busy && current===generation)notice.textContent=t('Cannot check route updates. Refresh before delivering.','अपडेट नहीं मिला। डिलीवरी से पहले रीफ़्रेश करें।')}
      finally{polling=false}
    },10000)
  }
  const total=a=>a.reduce((sum,x)=>sum+x.qty,0)
  const active=d.runs.filter(r=>r.status==='Reserved')
  const held=d.runs.filter(r=>r.status==='Needs rerouting')
  const place=x=>esc(x.name)+' · '+esc(x.area)+' · '+itemName(x.item)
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
    if(hindi)return '<div class="ledger"><b>'+itemName(item)+' · कुल '+sum+'</b><div class="bar" aria-hidden="true">'+segments+'</div><div>'+ready+' उपलब्ध · '+assigned+' बुक · '+rerouting+' नया स्थान बाकी</div><div>'+pending+' पुष्टि बाकी · '+done+' मिले'+(missing?' · '+missing+' कम':'')+(lost?' · '+lost+' खो गए':'')+'</div></div>'
    return '<div class="ledger"><b>'+item+' · '+sum+' logged</b><div class="bar" aria-hidden="true">'+segments+'</div><div>'+ready+' available · '+assigned+' assigned · '+rerouting+' rerouting</div><div>'+pending+' awaiting receipt · '+done+' confirmed'+(missing?' · '+missing+' disputed':'')+(lost?' · '+lost+' lost':'')+'</div></div>'
  }
  const urgent=t('Urgent','तत्काल')
  const needs=d.need.slice().sort((a,b)=>Number(b.urgent)-Number(a.urgent))
  function recovery(r){
    const plan=r.plan||[], left=r.qty-total(plan)
    const stops=plan.map(s=>{
      const n=shelter(s.need)
      return '<li><b>'+s.qty+' × '+esc(n.name)+'</b> · '+esc(distance(stock(r),n))+(n.urgent?' · '+urgent:'')+needTime(n)+'</li>'
    }).join('')
    return '<article class="rescue"><small>'+t('ROUTE CHANGE','स्थान बदला')+' / '+esc(r.alias)+'</small><h3>'+r.qty+' '+itemName(stock(r).item).toLowerCase()+t(' need a new destination',' के लिए नया स्थान चुनें')+'</h3>'+
      '<div>'+esc(shelter(r.need).name)+t(' reduced its request. Keep these items with you until reassigned or returned.',' की माँग घटी। नया स्थान तय होने या वापसी तक सामान अपने पास रखें।')+'</div>'+
      (stops?'<div class="proposal"><div><ol>'+stops+'</ol><div>'+t('Urgent first, then straight-line distance from pickup. Up to four stops.','पहले तत्काल माँग, फिर पिकअप से सीधी दूरी। अधिकतम चार स्थान।')+'</div>'+
      (left?'<strong>'+left+t(' will stay with you for another trip or return.',' अभी आपके पास रहेंगे। बाद में पहुँचाएँ या वापस करें।')+'</strong>':'')+
      '<div class="trip" id="trip-'+r.id+'"></div><div><button data-rescue="'+r.id+'">'+t('Accept '+plan.length+(plan.length===1?' stop':' stops')+' · '+total(plan)+' items',plan.length+' स्थान स्वीकारें · '+total(plan)+' सामान')+'</button></div></div><div id="route-'+r.id+'"></div></div>':'')+
      '<details><summary>'+t('Choose a different shelter or return items','दूसरा आश्रय चुनें या सामान लौटाएँ')+'</summary>'+controls(r)+'</details></article>'
  }
  function options(s){
    return needs.filter(n=>n.qty && n.item===s.item)
      .sort((a,b)=>Locations.compare(s,a,b))
      .map(n=>'<option value="'+n.id+'">'+esc(n.name)+' ('+n.qty+') · '+(n.urgent?urgent+' · ':'')+esc(distance(s,n))+'</option>').join('')
  }
  function change(x){
    const reserved=total(active.filter(r=>r.need===x.id))
    return '<small>'+reserved+t(' assigned',' बुक')+'</small>'+needTime(x)+(!d.admin?'':'<details><summary>'+t('Edit need','माँग बदलें')+'</summary><form data-kind="revise" class="stack"><input type="hidden" name="need" value="'+x.id+'"><input type="hidden" name="version" value="'+(x.version||0)+'"><label>'+t('Still needed, including assigned','बुक किए सहित कुल बाकी माँग')+'<input name="qty" type="number" min="0" max="10000" required value="'+(reserved+x.qty)+'"></label>'+t('Excess stays with the volunteer for rerouting.','अतिरिक्त सामान स्वयंसेवक के पास रहेगा।')+'<button>'+t('Update need','माँग सहेजें')+'</button></form></details>')
  }
  function controls(r){
    const reroute=r.status==='Needs rerouting'
    if(!reroute && r.status!=='Reserved')return receiptControls(r,d.admin)
    const release=r.mine||d.admin?'<button class="light" data-release="'+r.id+'">'+t('Confirm return / release','वापसी की पुष्टि करें')+'</button>':''
    if(!r.mine)return release
    if(!reroute)return release+'<button data-deliver="'+r.id+'">'+t('Report drop-off','डिलीवरी दर्ज करें')+'</button>'
    const choices=options(stock(r))
    return release+(choices?'<form data-kind="redirect"><input type="hidden" name="id" value="'+r.id+'"><label>'+t('New destination · up to '+r.qty+' items','नया स्थान · अधिकतम '+r.qty)+'<select name="need">'+choices+'</select></label><button>'+t('Reroute','स्थान बदलें')+'</button></form>':t('No matching request. Return items to the pickup point.','अभी माँग नहीं है। पिकअप स्थान पर सामान लौटाएँ।'))
  }
  function list(kind,title,field){
    const demand=kind==='need'
    return '<article id="'+kind+'"><h3>'+title+'</h3>'+((demand?needs:d.stock).map(x=>'<div class="line row"><span>'+(x.urgent?'<strong>'+urgent+' · </strong>':'')+place(x)+'</span><b>'+x.qty+(demand?t(' needed',' चाहिए'):t(' available',' उपलब्ध'))+'</b>'+(demand?change(x):'')+point(x,d.admin)+'</div>').join('')||t('No entries yet.','अभी कोई प्रविष्टि नहीं है।'))+
    (d.admin?'<details class="new" '+(!d[kind].length?'open':'')+'><summary>'+(demand?t('Add a shelter request','आश्रय की माँग जोड़ें'):t('Add a pickup point','पिकअप स्थान जोड़ें'))+'</summary><form class="stack" data-kind="'+kind+'"><label>'+field+'<input required maxlength="60" name="name"></label><label>'+t('Neighbourhood','इलाका')+'<input required maxlength="60" name="area" placeholder="'+t('e.g. North Delhi','जैसे, उत्तरी दिल्ली')+'"></label>'+pinInput()+'<label>'+t('Item','सामान')+'<select name="item"><option value="Blankets">'+itemName('Blankets')+'</option><option value="Jackets">'+itemName('Jackets')+'</option></select></label>'+quantity+(demand?'<label><input style="width:auto" type="checkbox" name="urgent"> '+urgent+'</label>':'')+'<button>'+(demand?t('Add request','माँग जोड़ें'):t('Add stock','सामान जोड़ें'))+'</button></form></details>':'')+'</article>'
  }
  function select(kind,items,title){
    return '<label>'+title+'<select name="'+kind+'">'+items.filter(x=>x.qty).map(x=>'<option value="'+x.id+'">'+place(x)+' ('+x.qty+')</option>').join('')+'</select></label>'
  }
  const route=r=>esc(stock(r).name)+' → '+esc(shelter(r.need).name)+' · '+itemName(stock(r).item)+(r.from?t(' (rerouted from ',' (पहले ')+esc(shelter(r.from).name)+')':'')
  const log=r=>{
    const stamp=r.resolvedAt||r.receivedAt||r.releasedAt||r.reportedAt||r.reservedAt
    return '<div class="line row"><div><b>'+r.qty+' × '+route(r)+'</b><br>'+esc(r.alias)+(r.mine?t(' (you)',' (आप)'):'')+' · '+statusText(r.status)+
      (stamp?'<br><small>'+(r.receivedAt?t(r.received+' of '+r.qty+' received · ',r.qty+' में से '+r.received+' मिले · '):'')+when(stamp)+'</small>':'')+
      (r.status==='Reserved'?' · '+esc(distance(stock(r),shelter(r.need)))+point(shelter(r.need),false)+(r.mine?'<div class="trip" id="trip-'+r.id+'"></div>':''):'')+progress(r)+'</div><div>'+controls(r)+'</div></div>'
  }
  const mine=active.filter(r=>r.mine)
  const follow=d.runs.filter(r=>awaiting.includes(r)||r.status==='Shortfall')
  const history=d.runs.filter(r=>!follow.includes(r)&&(!r.mine || !['Reserved','Needs rerouting'].includes(r.status)))
  const expired=d.inviteUntil&&d.inviteUntil<=Date.now()
  const claimCard='<article id="reserve"><h3>'+t('Reserve a pickup','पिकअप बुक करें')+'</h3>'+(d.stock.some(s=>s.qty&&options(s))?'<form class="stack" data-kind="claim">'+select('stock',d.stock.filter(s=>options(s)),t('From','कहाँ से'))+'<label>'+t('To · closest first','कहाँ तक · सबसे नज़दीक पहले')+'<select name="need"></select></label><div id="match" aria-live="polite"></div>'+quantity+'<label>'+t('Volunteer alias','स्वयंसेवक का उपनाम')+'<input required name="alias" maxlength="32"></label><button>'+t('Reserve items →','बुक करें →')+'</button></form><div class="trip" id="travel"></div><div id="preview"></div>':t('Add available stock and a request for the same item to enable reservations.','बुकिंग के लिए उपलब्ध सामान और उसी की माँग चाहिए।'))+'</article>'
  const inventory=list('stock',t('Pickup points','पिकअप स्थान'),t('Collection point','संग्रह केंद्र'))+list('need',t('Shelter needs','आश्रयों की माँग'),t('Shelter','आश्रय'))
  const advice=d.admin?t('Bookmark this private page. Send volunteer and shelter links separately.','यह निजी पेज बुकमार्क करें। स्वयंसेवक और आश्रय को अलग लिंक भेजें।'):t('Use this browser to finish your pickups.','पिकअप पूरा करने के लिए इसी ब्राउज़र का उपयोग करें।')
  const nav=[['reserve',t('Reserve','बुक करें')],['stock',t('Pickup points','पिकअप स्थान')],['need',t('Shelter needs','माँग')],['history',t('Pickup log','पिकअप सूची')]]
  if(follow.length)nav.unshift(['handoffs',t('Handoffs','पुष्टि')+' · '+follow.length])
  page.innerHTML='<small>'+(d.sample?t('SAMPLE DATA / ','उदाहरण / '):'')+(d.admin?t('COORDINATOR','समन्वयक'):t('VOLUNTEER','स्वयंसेवक'))+'</small><div class="row"><h2>'+esc(d.name)+'</h2><div><button class="link" id="refresh">'+t('Refresh ↻','रीफ़्रेश ↻')+'</button>'+(d.admin?'<button id="copy" '+(expired?'disabled':'')+'>'+t('Copy volunteer link','स्वयंसेवक लिंक कॉपी करें')+'</button>':'')+'</div></div>'+
    '<div class="advice">'+advice+t(' Use aliases and public landmarks only.',' केवल उपनाम और सार्वजनिक स्थान लिखें।')+'</div>'+
    (d.admin?'<details class="invite" '+(expired?'open':'')+'><summary>'+t('Volunteer access','स्वयंसेवक प्रवेश')+' · '+(expired?t('Expired','अवधि समाप्त'):d.inviteUntil?t('Until ','तक मान्य · ')+when(d.inviteUntil):t('No expiry','कोई समय सीमा नहीं'))+'</summary>'+t('Replace the link to stop anyone using the old one. Send the new link to active volunteers.','पुराना लिंक बंद करने के लिए लिंक बदलें। सक्रिय स्वयंसेवकों को नया लिंक भेजें।')+' <button id="rotate">'+t('Replace volunteer link','स्वयंसेवक लिंक बदलें')+'</button></details>':'')+
    '<nav>'+nav.map(([id,label])=>'<button data-jump="'+id+'">'+label+'</button>').join('')+'</nav>'+
    '<section class="balances">'+ledger('Blankets')+ledger('Jackets')+'</section>'+
    held.filter(r=>r.mine).map(recovery).join('')+
    (mine.length?'<article class="stops"><small>'+t('YOUR PICKUPS','आपके पिकअप')+' / '+total(mine)+t(' ITEMS',' सामान')+'</small>'+mine.map(log).join('')+'</article>':'')+
    (follow.length?'<article class="handoff" id="handoffs"><small>'+t('HANDOFFS','डिलीवरी')+' · '+follow.length+t(' OPEN',' बाकी')+'</small><h3>'+t('Receipts and missing items','रसीदें और कम मिला सामान')+'</h3>'+(d.admin?t('Send each link directly to the receiving shelter. Refresh to check receipts.','हर लिंक सीधे संबंधित आश्रय को भेजें। रसीदें देखने के लिए रीफ़्रेश करें।'):t('The coordinator sends a separate receipt link to each shelter.','समन्वयक हर आश्रय को अलग लिंक भेजेंगे।'))+follow.map(log).join('')+'</article>':'')+
    (held.some(r=>!r.mine)?'<article class="rescue"><strong>'+total(held.filter(r=>!r.mine))+t(' items need rerouting.',' के लिए नया स्थान चाहिए।')+'</strong>'+t(' The volunteer can review new stops. These items are still assigned.',' स्वयंसेवक नए स्थान देख सकते हैं। सामान उनके पास है।')+'</article>':'')+
    '<section class="grid board">'+(d.admin?inventory+claimCard:claimCard+inventory)+'</section>'+
    '<section id="history"><h3>'+t('Pickup log','पिकअप सूची')+'</h3>'+
    (history.length?'<div class="filters"><label>'+t('Search by volunteer, place or item','नाम, स्थान या सामान खोजें')+'<input id="find" type="search"></label><label>'+t('Show','देखें')+'<select id="filter"><option value="">'+t('All log entries','सभी प्रविष्टियाँ')+'</option><option value="active">'+t('In progress','जारी')+'</option><option value="closed">'+t('Closed','पूर्ण')+'</option><option value="mine">'+t('My entries','मेरी प्रविष्टियाँ')+'</option></select></label><output id="found" aria-live="polite"></output></div><div id="entries"></div>':d.runs.length?t('Your current pickups and open handoffs are shown above.','आपके पिकअप और बाकी डिलीवरी ऊपर हैं।'):t('No pickups yet.','अभी कोई पिकअप नहीं है।'))+'</section>'+
    driveActivity(d,action)
  if(history.length)setupLog(history.map(r=>({r,keywords:[r.alias,stock(r).name,stock(r).area,shelter(r.need).name,shelter(r.need).area,itemName(stock(r).item),statusText(r.status)].join(' ')})),log)
  for(const btn of page.querySelectorAll('[data-jump]'))btn.onclick=()=>{
    const el=document.getElementById(btn.dataset.jump)
    el.tabIndex=-1
    el.focus({preventScroll:true})
    el.scrollIntoView({block:'start'})
  }
  for(const r of mine)Trip.mount(document.getElementById('trip-'+r.id),[stock(r),shelter(r.need)])
  for(const btn of page.querySelectorAll('[data-rescue]')){
    const r=held.find(x=>x.id===btn.dataset.rescue)
    RouteMap.draw(document.getElementById('route-'+r.id),stock(r),r.plan.map(s=>({point:shelter(s.need),qty:s.qty})),shelter(r.need))
    Trip.mount(document.getElementById('trip-'+r.id),[stock(r),...r.plan.map(s=>shelter(s.need))])
    btn.onclick=()=>send('rescue',{id:r.id,plan:r.plan})
  }
  const claim=page.querySelector('[data-kind=claim]')
  if(claim){
    const {stock,need,qty}=claim.elements
    need.onchange=()=>{
      const s=d.stock.find(x=>x.id===stock.value),n=shelter(need.value)
      qty.max=Math.min(s.qty,n.qty)
      document.querySelector('#match').textContent=n.name+' · '+n.area+' · '+distance(s,n)+t(' · Up to ',' · अधिकतम ')+qty.max+' '+itemName(s.item).toLowerCase()
      document.querySelector('#match').insertAdjacentHTML('beforeend',needTime(n))
      Trip.mount(document.querySelector('#travel'),[s,n])
      RouteMap.draw(document.querySelector('#preview'),s,[{point:n}])
    }
    stock.onchange=()=>{need.innerHTML=options(d.stock.find(x=>x.id===stock.value));need.onchange()}
    stock.onchange()
  }
  document.querySelector('#refresh').onclick=()=>send('view')
  if(d.admin){
    document.querySelector('#copy').onclick=()=>copyLink(d.invite,t('Volunteer link copied.','स्वयंसेवक लिंक कॉपी हुआ।'))
    document.querySelector('#rotate').onclick=()=>{
      if(confirm(t('Disable the old volunteer link now? Share the new seven-day link with active volunteers. Existing shelter links stay valid.','पुराना स्वयंसेवक लिंक बंद करें? नया सात दिन का लिंक सभी स्वयंसेवकों को भेजें। आश्रय के लिंक चालू रहेंगे।')))send('rotate',{previous:d.invite})
    }
  }
  page.querySelectorAll('[data-issue]').forEach(btn=>btn.onclick=()=>{
    const id=btn.dataset.issue
    if(d.legacy&&!confirm(t('This older drive needs a new volunteer link for receipt privacy. Existing volunteer links will stop working. Continue and share the new volunteer link?','रसीद की गोपनीयता के लिए पुराने लिंक बंद होंगे। नया स्वयंसेवक लिंक जारी करें?')))return
    if(d.runs.find(r=>r.id===id).receiptKey&&!confirm(t('Invalidate the old shelter link and issue a new one?','पुराना आश्रय लिंक बंद करके नया बनाएँ?')))return
    send('issue',{id,upgrade:d.legacy})
  })
  page.querySelectorAll('[data-copy-receipt]').forEach(btn=>btn.onclick=()=>{
    const r=d.runs.find(r=>r.id===btn.dataset.copyReceipt)
    copyLink(r.receiptKey,t('Private receipt copied for ','निजी रसीद कॉपी हुई · ')+shelter(r.need).name+'.')
  })
  for(const outcome of ['lost','returned'])page.querySelectorAll('[data-'+outcome+']').forEach(btn=>btn.onclick=()=>{
    if(confirm(outcome==='lost'?t('Record the disputed balance as lost? This will not restore stock.','बाकी सामान खोया दर्ज करें? स्टॉक नहीं बढ़ेगा।'):t('Have all disputed items physically returned to the pickup point?','क्या बाकी सामान पिकअप स्थान पर वापस आ गया है?')))send('resolve',{id:btn.dataset[outcome],outcome})
  })
  page.querySelectorAll('.pin').forEach(btn=>btn.onclick=()=>{
    if(!navigator.geolocation){notice.textContent=t('Location unavailable. Enter coordinates manually.','स्थान नहीं मिला। निर्देशांक लिखें।');return}
    btn.disabled=true
    navigator.geolocation.getCurrentPosition(pos=>{
      btn.form.elements.pin.value=pos.coords.latitude.toFixed(4)+', '+pos.coords.longitude.toFixed(4)
      btn.disabled=false
      notice.textContent=t('Check the public meeting point before saving. Nothing has been shared yet.','सहेजने से पहले सार्वजनिक स्थान जाँचें। अभी कुछ साझा नहीं हुआ है।')
    },()=>{btn.disabled=false;notice.textContent=t('Location unavailable. Enter coordinates manually or leave blank.','स्थान नहीं मिला। निर्देशांक लिखें या खाली छोड़ें।')},{timeout:10000})
  })
  page.querySelectorAll('form').forEach(f=>f.onsubmit=e=>{
    e.preventDefault()
    const data=formData(f),kind=f.dataset.kind
    if(kind==='claim'){
      const fingerprint=JSON.stringify(data)
      if(f.dataset.pending!==fingerprint){
        f.dataset.pending=fingerprint
        f.dataset.claimId=crypto.randomUUID()
      }
      data.claimId=f.dataset.claimId
      data.requestVersion=shelter(data.need).version
      data.stockVersion=d.stock.find(s=>s.id===data.stock).version
    }
    if(kind==='redirect')data.version=shelter(data.need).version
    send(['claim','revise','redirect','locate'].includes(kind)?kind:'post',{...data,version:Number(data.version),kind,urgent:!!data.urgent})
  })
  page.oninput=e=>{if(e.target.form)e.target.form.dataset.dirty='yes'}
  // Log entries are rebuilt when search changes. Delegate their actions to the board.
  page.onclick=e=>{
    const {deliver,release}=e.target.dataset
    if(deliver)send('deliver',{id:deliver})
    if(release&&confirm(t('Are all these items back at the pickup point?','क्या सारा सामान पिकअप स्थान पर वापस है?')))send('release',{id:release})
  }
}
if(key){page.textContent=t('Opening drive…','अभियान खुल रहा है…');send('view')}
