const {test}=require('node:test')
const assert=require('node:assert/strict')
const {randomUUID}=require('node:crypto')
const {createDrive,updateDrive}=require('../src/drive')
const Locations=require('../src/locations')

function fixture(legacy=false){
  const d=createDrive({sample:true,name:'Test'})
  if(legacy)delete d.volunteer
  const row={admin:randomUUID(),invite:randomUUID(),data:JSON.stringify(d)}
  const user=randomUUID()
  function act(action,fields={}){
    const change=updateDrive({user,key:row.admin,action,...fields},row)
    row.data=change.data
    return change.output
  }
  const key=act('view').invite
  const id=act('claim',{key,alias:'Test',qty:6,stock:d.stock[0].id,need:d.need[0].id}).runs[0].id
  act('deliver',{key,id})
  return {act,user,key,id,row}
}
test('one receipt exposes only its own stop, cannot self-sign, expires, rotates and closes',()=>{
  const {act,id,key,row}=fixture()
  assert.throws(()=>act('issue',{key,id}),{status:403})
  const first=act('issue',{id}).runs[0].receiptKey
  const link=act('issue',{id}).runs[0].receiptKey
  assert.throws(()=>act('view',{key:first}),{status:404})
  assert.ok(!JSON.stringify(act('view',{key})).includes(link))
  const recipient={user:randomUUID(),key:link}
  assert.deepEqual(Object.keys(act('view',recipient)),['receipt'])
  assert.throws(()=>act('claim',recipient),{status:403})
  assert.throws(()=>act('receive',{key:link,qty:6}),{status:403})
  assert.throws(()=>act('receive',{...recipient,qty:7}),{status:400})
  const data=JSON.parse(row.data)
  data.runs[0].expires=1
  row.data=JSON.stringify(data)
  assert.throws(()=>act('receive',{...recipient,qty:6}),{status:404})
  recipient.key=act('issue',{id}).runs[0].receiptKey
  act('receive',{...recipient,qty:6})
  assert.equal(act('view').runs[0].status,'Confirmed')
  assert.throws(()=>act('receive',{...recipient,qty:6}),{status:404})
  assert.throws(()=>act('issue',{id}),{status:409})
})
test('partial and zero receipts reopen demand without inventing stock',()=>{
  for(const [qty,outcome] of [[4,'returned'],[0,'lost']]){
    const {act,id,key}=fixture()
    const link=act('issue',{id}).runs[0].receiptKey
    act('receive',{key:link,user:randomUUID(),qty})
    const d=act('view')
    assert.equal(d.stock[0].qty,12)
    assert.equal(d.need[0].qty,12-qty)
    assert.equal(d.runs[0].status,'Shortfall')
    assert.throws(()=>act('resolve',{key,id,outcome}),{status:403})
    const result=act('resolve',{id,outcome})
    assert.equal(result.stock[0].qty,outcome==='returned'?14:12)
    assert.throws(()=>act('resolve',{id,outcome}),{status:409})
  }
})
test('legacy privacy upgrade requires consent and invalidates old volunteer link',()=>{
  const {act,id,key}=fixture(true)
  assert.throws(()=>act('issue',{id}),{status:409})
  const d=act('issue',{id,upgrade:true})
  assert.notEqual(d.invite,key)
  assert.throws(()=>act('view',{key}),{status:404})
  assert.equal(act('view',{key:d.invite}).admin,false)
})
test('public pins reject invalid coordinates, handle date line and prefer real distance',()=>{
  const point=(s,area='Local')=>({pin:Locations.parse(s),area})
  for(const pin of ['91,0','0,181','-,3','24','NaN,4','4,5,6',{}])assert.equal(Locations.parse(pin),false)
  assert.equal(Locations.km(point('0,0'),point('0,0')),0)
  assert.ok(Math.abs(Locations.km(point('0,179.9'),point('0,-179.9'))-22.239)<.01)
  assert.equal(Locations.km(point(''),point('0,0')),null)
  assert.equal(Locations.same(point('',' North Delhi '),point('0,0','north delhi')),true)
  assert.ok(Locations.compare(point('0,0'),point('0,1','Other'),point('0,2'))<0)
  assert.ok(Locations.compare(point(''),point(''),point('','Other'))<0)
  const {act,key}=fixture()
  const s=act('view').stock[0]
  assert.throws(()=>act('locate',{key,id:s.id,version:s.version,pin:'1,2'}),{status:403})
  assert.throws(()=>act('locate',{id:s.id,version:s.version,pin:'123,2'}),{status:400})
  act('locate',{id:s.id,version:s.version,pin:'0,0'})
  assert.throws(()=>act('claim',{alias:'X',stock:s.id,need:act('view').need[0].id,qty:1,stockVersion:s.version}),{status:409})
})
test('coordinator alone can replace invites without breaking ownership or outstanding receipts',()=>{
  const {act,id,key,row}=fixture()
  const ticket=act('issue',{id}).runs[0].receiptKey
  const d=act('view')
  const booked=act('claim',{key,qty:2,alias:'V',stock:d.stock[0].id,need:d.need[0].id}).runs[0]
  for(const wrong of [key,ticket])assert.throws(()=>act('rotate',{key:wrong,previous:key}),{status:403})
  const replacement=act('rotate',{previous:key})
  assert.notEqual(replacement.invite,key)
  assert.ok(replacement.inviteUntil>Date.now()+6*86400000)
  assert.throws(()=>act('rotate',{previous:key}),{status:409})
  assert.throws(()=>act('view',{key}),{status:404})
  assert.ok(act('view',{key:replacement.invite}).runs[0].mine)
  const state=JSON.parse(row.data)
  state.inviteUntil=Date.now()-1
  row.data=JSON.stringify(state)
  assert.throws(()=>act('deliver',{id:booked.id,key:replacement.invite}),{status:404})
  act('receive',{key:ticket,user:randomUUID(),qty:6})
  const fresh=act('rotate',{previous:replacement.invite})
  assert.equal(act('deliver',{id:booked.id,key:fresh.invite}).runs[0].status,'Awaiting receipt')
  assert.equal(act('view').runs[1].status,'Confirmed')
})
