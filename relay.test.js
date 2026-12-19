process.env.DB=':memory:'
const server=require('./server')
const test=require('node:test'), assert=require('node:assert/strict')
test('competing volunteers, permissions, rollback and totals',async t=>{
  server.listen(0,'127.0.0.1')
  await require('events').once(server,'listening')
  t.after(()=>server.close())
  const user=crypto.randomUUID(), other=crypto.randomUUID()
  let key
  async function api(action,data={},status=200){
    const r=await fetch('http://127.0.0.1:'+server.address().port+'/api',{method:'POST',body:JSON.stringify({action,key,user,...data})})
    assert.equal(r.status,status)
    return r.json()
  }
  key=(await api('create',{name:'Test',sample:true})).key
  const admin=key,d=await api('view')
  key=d.invite
  await api('post',{kind:'stock',qty:4,name:'Extra'},403)
  const claim={alias:'A',qty:12,stock:d.stock[0].id,need:d.need[0].id}
  await api('claim',{...claim,qty:-1},400)
  const race=await Promise.allSettled([api('claim',claim),api('claim',{...claim,user:other})])
  assert.equal(race.filter(x=>x.status==='fulfilled').length,1)
  await api('claim',claim,409)
  const r=(await api('view')).runs[0],owner=r.mine?user:other
  await api('deliver',{id:r.id,user:r.mine?other:user},403)
  assert.equal((await api('release',{key:admin,id:r.id})).stock[0].qty,18)
  const id=(await api('claim',{...claim,user:owner})).runs[0].id
  await api('deliver',{id,user:owner})
  await api('deliver',{id,user:owner},409)
  assert.equal((await api('view')).need[0].qty,0)
})
