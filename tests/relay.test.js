process.env.DB=':memory:'
const server=require('../src/server')
const test=require('node:test'), assert=require('node:assert/strict')
test('competing volunteers, permissions, rollback and totals',async t=>{
  server.listen(0,'127.0.0.1')
  await require('events').once(server,'listening')
  t.after(()=>server.close())
  const user=crypto.randomUUID(), other=crypto.randomUUID()
  let key
  async function api(action,data={},status=200){
    const r=await fetch('http://127.0.0.1:'+server.address().port+'/api',{method:'POST',body:JSON.stringify({action,key,user,...data})})
    if(status!==null)assert.equal(r.status,status)
    else return r.status
    return r.json()
  }
  key=(await api('create',{name:'Test',sample:true})).key
  const admin=key,d=await api('view')
  key=d.invite
  await api('post',{kind:'stock',qty:4,name:'Extra'},403)
  const claim={alias:'A',qty:12,stock:d.stock[0].id,need:d.need[0].id}
  await api('claim',{...claim,qty:-1},400)
  const race=await Promise.all([api('claim',claim,null),api('claim',{...claim,user:other},null)])
  assert.deepEqual(race.sort(),[200,409])
  await api('claim',claim,409)
  const r=(await api('view')).runs[0],owner=r.mine?user:other
  await api('deliver',{id:r.id,user:r.mine?other:user},403)
  assert.equal((await api('release',{key:admin,id:r.id})).stock[0].qty,18)
  const id=(await api('claim',{...claim,user:owner})).runs[0].id
  await api('deliver',{id,user:owner})
  await api('deliver',{id,user:owner},409)
  assert.equal((await api('view')).need[0].qty,0)
  const jackets={...claim,stock:d.stock[1].id,qty:6}
  await api('claim',jackets,400)
  jackets.need=d.need[2].id
  const booked=await api('claim',jackets)
  const revise={need:jackets.need,version:booked.need[2].version,qty:2}
  await api('revise',revise,403)
  const changed=await api('revise',{...revise,key:admin})
  await api('revise',{...revise,key:admin},409)
  const held=changed.runs.find(x=>x.status==='Needs rerouting')
  assert.equal(held.qty,4)
  assert.equal(changed.stock[1].qty,2)
  await api('deliver',{id:held.id},409)
  const extra=await api('post',{key:admin,kind:'need',item:'Jackets',area:'North Delhi',name:'West',qty:3})
  const route={id:held.id,need:extra.need.at(-1).id}
  await api('redirect',{...route,user:other},403)
  const redirected=await api('redirect',route)
  await api('redirect',route,403) // The original pickup ID is retired.
  const leftover=redirected.runs.find(x=>x.status==='Needs rerouting')
  assert.equal(leftover.qty,1)
  const returned=await api('release',{id:leftover.id})
  assert.equal(returned.stock[1].qty,3)
  assert.equal(returned.need[2].qty,0)
  assert.equal(returned.need.at(-1).qty,0)
})
