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
  check(['create','view','claim','post','revise','redirect','deliver','release'].includes(b.action),'Unknown action.')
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
    }
    return d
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
      if(keep)d.runs.push({...r,id:uid(),qty:keep})
      r.qty-=keep
      r.status='Needs rerouting'
    }
    n.qty=remaining
  }
  if(b.action==='redirect'){
    const dest=d.need.find(x=>x.id===b.need)
    check(run?.status==='Needs rerouting' && dest && dest.item===d.stock.find(x=>x.id===run.stock).item,'Check pickup and destination.',409)
    check(dest.qty>0,'Request filled. Refresh to see alternatives.',409)
    const qty=Math.min(run.qty,dest.qty)
    dest.qty-=qty
    dest.version++
    if(qty<run.qty)d.runs.unshift({...run,id:uid(),qty:run.qty-qty})
    Object.assign(run,{id:uid(),qty,need:dest.id,status:'Reserved'})
  }
  if(b.action==='claim'){
    const s=d.stock.find(x=>x.id===b.stock), n=d.need.find(x=>x.id===b.need)
    check(s && n && Number.isInteger(b.qty) && b.qty>0,'Choose a pickup, shelter and whole quantity.')
    check(s.item===n.item,'Choose the same item for pickup and delivery.')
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
  return {data:JSON.stringify(d),output:{...d,admin,invite:row.invite,runs:d.runs.map(({user,...r})=>({...r,mine:user===b.user})),decision:'Cedar allowed '+b.action}}
}
module.exports={check,validate,createDrive,updateDrive}
