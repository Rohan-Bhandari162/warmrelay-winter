const fs = require('node:fs')
const {randomUUID:uid} = require('node:crypto')
const cedar = require('@cedar-policy/cedar-wasm/nodejs')
const Locations=require('./locations')
const staticPolicies = fs.readFileSync(require('node:path').join(__dirname,'rules.cedar'),'utf8')
function check(ok,message,status=400){
  if(!ok) throw Object.assign(new Error(message),{status})
}
function label(s){
  check(typeof s==='string' && s.trim() && s.length<=60,'Use a name of 1–60 characters.')
  return s.trim()
}
function post(d,b){
  const item=b.item??'Blankets', area=label(b.area??'Local')
  check(['Blankets','Jackets'].includes(item),'Choose blankets or jackets.')
  check(['stock','need'].includes(b.kind) && Number.isInteger(b.qty) && b.qty>0 && b.qty<=10000,'Enter 1–10,000 items.')
  const pin=Locations.parse(b.pin)
  check(pin!==false,'Enter latitude and longitude separated by a comma, or leave the meeting point blank.')
  d[b.kind].push({id:uid(),item,area,pin,name:label(b.name),qty:b.qty,urgent:b.kind==='need' && b.urgent===true,
    ...(b.kind==='need'?{updatedAt:Date.now()}:{})})
}
function validate(b){
  check(typeof b?.user==='string' && /^[a-f0-9-]{36}$/.test(b.user),'Invalid browser ID.')
  check(['create','view','claim','post','revise','redirect','deliver','release','rescue','issue','receive','resolve','locate','rotate'].includes(b.action),'Unknown action.')
  if(b.action!=='create')check(typeof b.key==='string' && b.key.length<=80,'Missing invite.')
}
function createDrive(b){
    const d={name:label(b.name),sample:b.sample===true,volunteer:uid(),inviteUntil:Date.now()+7*86400000,stock:[],need:[],runs:[]}
    if(d.sample){
      post(d,{kind:'stock',name:'Campus gate',qty:18})
      post(d,{kind:'need',name:'River shelter',qty:12,urgent:true})
      post(d,{kind:'need',name:'Station night home',qty:10})
      for(const x of [...d.stock,...d.need]) x.area='North Delhi'
      post(d,{kind:'stock',name:'Campus gate',area:'North Delhi',item:'Jackets',qty:8})
      post(d,{kind:'need',name:'Station night home',area:'North Delhi',item:'Jackets',qty:6})
      post(d,{kind:'need',name:'Community hall',area:'Central Delhi',item:'Blankets',urgent:true,qty:3})
      for(const x of d.stock)x.pin=Locations.parse('28.684,77.207')
      d.need[0].pin=Locations.parse('28.690,77.216')
      d.need[1].pin=d.need[2].pin=Locations.parse('28.668,77.229')
      d.need[3].pin=Locations.parse('28.649,77.214')
    }
    return d
}
// Prioritize urgent needs before distance from the pickup point.
function rescuePlan(d,run){
  const source=d.stock.find(x=>x.id===run.stock)
  const choices=d.need.filter(n=>n.item===source.item && n.qty>0)
    .sort((a,b)=>Number(b.urgent)-Number(a.urgent)||Locations.compare(source,a,b)||b.qty-a.qty)
  let left=run.qty
  const plan=[]
  for(const n of choices){
    if(!left||plan.length===4)break
    const qty=Math.min(n.qty,left)
    plan.push({need:n.id,qty,version:n.version})
    left-=qty
  }
  return plan
}
function updateDrive(b,row){
  check(row,'Drive unavailable. Check the invite link.',404)
  const d=JSON.parse(row.data), admin=row.admin===b.key
  // The partition ID alone is never a volunteer capability on receipt-enabled drives.
  const volunteerKey=()=>d.volunteer?row.invite+'.v'+d.volunteer:row.invite
  const receiptKey=r=>row.invite+'.s'+r.token
  const now=Date.now()
  let replayed=false
  const ticket=d.runs.find(r=>r.token && r.expires>now && receiptKey(r)===b.key)
  check(admin||(b.key===volunteerKey()&&(!d.inviteUntil||d.inviteUntil>now))||ticket,'Link unavailable, expired or already used. Ask the coordinator for help.',404)
  for(const x of [...d.stock,...d.need]){
    x.item??='Blankets'
    x.area??='Local'
    x.version??=0
  }
  const run=ticket||d.runs.find(r=>r.id===b.id)
  const result=cedar.isAuthorized({principal:{type:'User',id:b.user},action:{type:'Action',id:String(b.action)},
    resource:{type:'Drive',id:row.invite},entities:[],context:{admin,receiver:!!ticket,owner:run?.user===b.user},policies:{staticPolicies}})
  const allowed=result.response?.decision==='allow'
  if(b.action!=='view') console.log('Cedar',String(b.action).slice(0,15),allowed?'ALLOW':'DENY')
  check(allowed,'This link or browser cannot perform that action. Use the intended recipient’s device.',403)
  if(ticket){
    const n=d.need.find(x=>x.id===ticket.need)
    const receipt={drive:d.name,sample:d.sample,shelter:n.name,area:n.area,item:n.item,expected:ticket.qty,
      ref:ticket.id.slice(0,8),expires:ticket.expires,own:ticket.user===b.user}
    if(b.action==='receive'){
      check(ticket.status==='Awaiting receipt' && Number.isInteger(b.qty) && b.qty>=0 && b.qty<=ticket.qty,'Check the quantity received.')
      ticket.received=b.qty
      ticket.receivedAt=now
      ticket.status=b.qty===ticket.qty?'Confirmed':'Shortfall'
      delete ticket.token
      delete ticket.expires
      // Reopen unmet demand, but do not guess where the disputed items are.
      n.qty+=ticket.qty-b.qty
      if(ticket.qty>b.qty)n.updatedAt=now
      n.version++
      receipt.received=b.qty
    }
    return {data:JSON.stringify(d),output:{receipt}}
  }
  if(b.action==='rotate'){
    check(b.previous===volunteerKey(),'Invite already changed. Refresh first.',409)
    d.volunteer=uid()
    d.inviteUntil=now+7*86400000
  }
  if(b.action==='issue'){
    check(run && ['Awaiting receipt','Delivered'].includes(run.status),'This handoff is already closed.',409)
    if(!d.volunteer){
      check(b.upgrade===true,'Enable private receipt links first. Old volunteer links will be retired.',409)
      d.volunteer=uid()
      d.inviteUntil=now+7*86400000
    }
    run.status='Awaiting receipt'
    run.token=uid()
    run.expires=now+72*3600000
  }
  if(b.action==='resolve'){
    check(run?.status==='Shortfall','This discrepancy is already closed.',409)
    check(b.outcome==='returned'||b.outcome==='lost','Select the physical outcome.')
    if(b.outcome==='returned')d.stock.find(x=>x.id===run.stock).qty+=run.qty-run.received
    run.status=b.outcome==='returned'?'Returned balance':'Lost balance'
    run.resolvedAt=now
  }
  if(b.action==='post') post(d,b)
  if(b.action==='locate'){
    const x=[...d.stock,...d.need].find(x=>x.id===b.id)
    const pin=Locations.parse(b.pin)
    check(x && pin!==false,'Enter a valid latitude, longitude pair or clear the field.')
    check(x.version===b.version,'Location or request changed. Refresh first.',409)
    x.pin=pin
    x.version++
  }
  if(b.action==='revise'){
    const n=d.need.find(x=>x.id===b.need)
    check(n && Number.isInteger(b.qty) && b.qty>=0 && b.qty<=10000,'Enter 0–10,000 items still needed.')
    check(n.version===b.version,'Request changed. Refresh before editing.',409)
    n.version++
    n.updatedAt=now
    // Preserve oldest commitments first. Excess stays with its carrier.
    let remaining=b.qty
    for(const r of d.runs.slice().reverse()){
      if(r.need!==n.id || r.status!=='Reserved')continue
      const keep=Math.min(remaining,r.qty)
      remaining-=keep
      if(keep===r.qty)continue
      // Keep the original relative priority of every surviving commitment.
      if(keep)d.runs.splice(d.runs.indexOf(r),0,{...r,id:uid(),qty:keep})
      r.qty-=keep
      r.status='Needs rerouting'
    }
    n.qty=remaining
  }
  if(b.action==='redirect'||b.action==='rescue'){
    check(run?.status==='Needs rerouting','Check pickup and destination.',409)
    let plan
    if(b.action==='rescue'){
      plan=rescuePlan(d,run)
      check(plan.length && JSON.stringify(plan)===JSON.stringify(b.plan),'Shelter needs changed. Refresh to review the new split.',409)
    }else{
      const dest=d.need.find(x=>x.id===b.need)
      check(dest && dest.item===d.stock.find(x=>x.id===run.stock).item && dest.qty>0,'Request changed. Refresh to see alternatives.',409)
      check(b.version==null || dest.version===b.version,'Destination changed. Refresh before rerouting.',409)
      plan=[{need:dest.id,qty:Math.min(run.qty,dest.qty)}]
    }
    d.runs.splice(d.runs.indexOf(run),1)
    let left=run.qty
    for(const {need,qty} of plan){
      const dest=d.need.find(x=>x.id===need)
      dest.qty-=qty
      dest.version++
      left-=qty
      d.runs.unshift({...run,id:uid(),qty,need,status:'Reserved',from:run.need})
    }
    if(left)d.runs.unshift({...run,id:uid(),qty:left})
  }
  // Split runs inherit the original claim fields, so even a late retry after a
  // change of destination or return cannot create a second reservation.
  if(b.action==='claim' && b.claimId!==undefined){
    check(typeof b.claimId==='string' && /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/.test(b.claimId),'Invalid reservation ID.')
    const prior=d.runs.find(r=>r.claimId===b.claimId)
    if(prior){
      check(prior.user===b.user && prior.stock===b.stock && prior.claimNeed===b.need &&
        prior.claimQty===b.qty && prior.alias===label(b.alias),'Reservation ID already used. Refresh and check your pickups.',409)
      replayed=true
    }
  }
  if(b.action==='claim' && !replayed){
    const s=d.stock.find(x=>x.id===b.stock), n=d.need.find(x=>x.id===b.need)
    check(s && n && Number.isInteger(b.qty) && b.qty>0,'Choose a pickup, shelter and whole quantity.')
    check(s.item===n.item,'Choose the same item for pickup and delivery.')
    check(b.requestVersion==null || b.requestVersion===n.version,'Request changed. Refresh before reserving.',409)
    check(b.stockVersion==null || b.stockVersion===s.version,'Pickup point changed. Refresh before reserving.',409)
    n.version++
    check(s.qty>=b.qty && n.qty>=b.qty,'Another pickup changed availability. Refresh and try again.',409)
    s.qty-=b.qty
    n.qty-=b.qty
    d.runs.unshift({id:uid(),stock:s.id,need:n.id,qty:b.qty,user:b.user,alias:label(b.alias),status:'Reserved',reservedAt:now,
      ...(b.claimId?{claimId:b.claimId,claimNeed:n.id,claimQty:b.qty}:{})})
  }
  if(['deliver','release'].includes(b.action)){
    check(run?.status==='Reserved'||(b.action==='release' && run?.status==='Needs rerouting'),'Pickup changed. Refresh before proceeding.',409)
    const n=d.need.find(x=>x.id===run.need)
    n.version++
    if(b.action==='release'){
      d.stock.find(x=>x.id===run.stock).qty+=run.qty
      if(run.status==='Reserved')n.qty+=run.qty
      run.status='Released'
      run.releasedAt=now
    }else{
      run.status='Awaiting receipt'
      run.reportedAt=now
    }
  }
  const runs=d.runs.map(({user,token,expires,claimId,claimNeed,claimQty,...r})=>({
    ...r,mine:user===b.user,
    ...(admin && token && expires>now?{receiptKey:receiptKey({token}),expires}:{}),
    ...(user===b.user && r.status==='Needs rerouting'?{plan:rescuePlan(d,r)}:{})
  }))
  const {volunteer,...board}=d
  return {data:JSON.stringify(d),output:{...board,admin,legacy:!volunteer,invite:volunteerKey(),runs,decision:'Cedar allowed '+b.action,...(replayed?{replayed:true}:{})}}
}
module.exports={check,validate,createDrive,updateDrive}
