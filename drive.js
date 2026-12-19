const fs = require('node:fs')
const {randomUUID:uid} = require('node:crypto')
const cedar = require('@cedar-policy/cedar-wasm/nodejs')
const staticPolicies = fs.readFileSync('rules.cedar','utf8')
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
  d[b.kind].push({id:uid(),item,area,name:label(b.name),qty:b.qty,urgent:b.kind==='need' && b.urgent===true})
}
function validate(b){
  check(typeof b?.user==='string' && /^[a-f0-9-]{36}$/.test(b.user),'Invalid browser ID.')
  check(['create','view','claim','post','revise','redirect','deliver','release','rescue'].includes(b.action),'Unknown action.')
  if(b.action!=='create')check(typeof b.key==='string' && b.key.length<=80,'Missing invite.')
}
function createDrive(b){
    const d={name:label(b.name),sample:b.sample===true,stock:[],need:[],runs:[]}
    if(d.sample){
      post(d,{kind:'stock',name:'Campus gate',qty:18})
      post(d,{kind:'need',name:'River shelter',qty:12,urgent:true})
      post(d,{kind:'need',name:'Station night home',qty:10})
      for(const x of [...d.stock,...d.need]) x.area='North Delhi'
      post(d,{kind:'stock',name:'Campus gate',area:'North Delhi',item:'Jackets',qty:8})
      post(d,{kind:'need',name:'Station night home',area:'North Delhi',item:'Jackets',qty:6})
      post(d,{kind:'need',name:'Community hall',area:'Central Delhi',item:'Blankets',urgent:true,qty:3})
    }
    return d
}
// Prioritize urgent requests, then the pickup neighbourhood, then larger needs.
// A stop is an allocation, not a distance or travel-time estimate.
function rescuePlan(d,run){
  const source=d.stock.find(x=>x.id===run.stock)
  const local=n=>n.area.toLowerCase()===source.area.toLowerCase()
  const choices=d.need.filter(n=>n.item===source.item && n.qty>0)
    .sort((a,b)=>Number(b.urgent)-Number(a.urgent)||Number(local(b))-Number(local(a))||b.qty-a.qty)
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
  for(const x of [...d.stock,...d.need]){
    x.item??='Blankets'
    x.area??='Local'
    x.version??=0
  }
  const run=d.runs.find(r=>r.id===b.id)
  const result=cedar.isAuthorized({principal:{type:'User',id:b.user},action:{type:'Action',id:String(b.action)},
    resource:{type:'Drive',id:row.invite},entities:[],context:{admin,owner:run?.user===b.user},policies:{staticPolicies}})
  const allowed=result.response?.decision==='allow'
  if(b.action!=='view') console.log('Cedar',String(b.action).slice(0,15),allowed?'ALLOW':'DENY')
  check(allowed,'This action needs the original volunteer or coordinator link.',403)
  if(b.action==='post') post(d,b)
  if(b.action==='revise'){
    const n=d.need.find(x=>x.id===b.need)
    check(n && Number.isInteger(b.qty) && b.qty>=0 && b.qty<=10000,'Enter 0–10,000 items still needed.')
    check(n.version===b.version,'Request changed. Refresh before editing.',409)
    n.version++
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
  if(b.action==='claim'){
    const s=d.stock.find(x=>x.id===b.stock), n=d.need.find(x=>x.id===b.need)
    check(s && n && Number.isInteger(b.qty) && b.qty>0,'Choose a pickup, shelter and whole quantity.')
    check(s.item===n.item,'Choose the same item for pickup and delivery.')
    check(b.requestVersion==null || b.requestVersion===n.version,'Request changed. Refresh before reserving.',409)
    n.version++
    check(s.qty>=b.qty && n.qty>=b.qty,'Another pickup changed availability. Refresh and try again.',409)
    s.qty-=b.qty
    n.qty-=b.qty
    d.runs.unshift({id:uid(),stock:s.id,need:n.id,qty:b.qty,user:b.user,alias:label(b.alias),status:'Reserved'})
  }
  if(['deliver','release'].includes(b.action)){
    check(run?.status==='Reserved'||(b.action==='release' && run?.status==='Needs rerouting'),'Pickup changed. Refresh before proceeding.',409)
    const n=d.need.find(x=>x.id===run.need)
    n.version++
    if(b.action==='release'){
      d.stock.find(x=>x.id===run.stock).qty+=run.qty
      if(run.status==='Reserved')n.qty+=run.qty
      run.status='Released'
    }else run.status='Delivered'
  }
  const runs=d.runs.map(({user,...r})=>({
    ...r,mine:user===b.user,
    ...(user===b.user && r.status==='Needs rerouting'?{plan:rescuePlan(d,r)}:{})
  }))
  return {data:JSON.stringify(d),output:{...d,admin,invite:row.invite,runs,decision:'Cedar allowed '+b.action}}
}
module.exports={check,validate,createDrive,updateDrive}
