// Local only. Exercise a small group's simultaneous claims without spending AWS credits.
process.env.DB=':memory:'
const server=require('../src/server')
const assert=require('node:assert/strict')
const {once}=require('node:events')
async function burst(){
  server.listen(0,'127.0.0.1')
  await once(server,'listening')
  const endpoint='http://127.0.0.1:'+server.address().port+'/api'
  const send=body=>fetch(endpoint,{method:'POST',body:JSON.stringify({...body,user:crypto.randomUUID()})})
  const {key}=await (await send({action:'create',sample:true,name:'Burst'})).json()
  const view=async()=> (await send({action:'view',key})).json()
  const d=await view()
  const start=performance.now()
  const results=await Promise.all(Array.from({length:25},(_,i)=>send({
    action:'claim',key:d.invite,qty:12,stock:d.stock[0].id,need:d.need[0].id,alias:'Runner '+i
  })))
  const elapsed=Math.round(performance.now()-start)
  assert.equal(results.filter(r=>r.status===200).length,1)
  assert.equal(results.filter(r=>r.status===409).length,24)
  const final=await view()
  assert.equal(final.stock[0].qty,6)
  assert.equal(final.need[0].qty,0)
  assert.equal(final.runs.length,1)
  console.log('Local SQLite, 25 simultaneous clients, 1 claim, 24 conflicts, batch to response headers',elapsed,'ms')
}
burst().finally(()=>server.close())
