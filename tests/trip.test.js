const test=require('node:test')
const assert=require('node:assert/strict')
const {randomUUID}=require('node:crypto')
const {createDrive,updateDrive}=require('../src/drive')
const Trip=require('../public/trip')
const samples=createDrive({name:'Sample',sample:true})
const points=[samples.stock[0],samples.need[0]]

test('road requests use only public coordinates in stop order and reject missing pins',()=>{
  assert.equal(Trip.path(points),'77.207,28.684;77.216,28.69')
  assert.equal(Trip.path([...points,samples.need[3]]),'77.207,28.684;77.216,28.69;77.214,28.649')
  for(const pin of [undefined,null,{lat:91,lon:0},{lat:1,lon:NaN}]){
    assert.equal(Trip.path([points[0],{pin}]),null)
  }
  assert.equal(Trip.path([]),null)
})
const valid={code:'Ok',routes:[{distance:1834.9,duration:195.2,legs:[{}]}],waypoints:[{distance:26},{distance:32}]}
test('road estimates reject missing legs, distant roads and invalid times',()=>{
  assert.deepEqual(Trip.parse(valid,2),{minutes:4,km:'1.8'})
  assert.equal(Trip.parse(valid,3),null)
  for(const bad of [{code:'NoRoute'},{routes:[]},{waypoints:[{distance:10},{distance:501}]},
    ...[null,-1,0,NaN,Infinity,'200'].map(duration=>({routes:[{...valid.routes[0],duration}]}))]){
    assert.equal(Trip.parse({...valid,...bad},2),null)
  }
})
test('failed routes use no guessed minutes, and successful results are cached by itinerary',async t=>{
  let calls=0
  let time=10000
  t.mock.method(Date,'now',()=>time)
  t.mock.method(globalThis,'fetch',async(url,init)=>{
    assert.equal(init.credentials,'omit')
    assert.equal(init.referrerPolicy,'origin')
    calls++
    if(calls===1)throw new DOMException('Timed out','TimeoutError')
    if(calls===2)return {ok:false}
    return {ok:true,json:async()=>valid}
  })
  assert.equal(await Trip.estimate(points),null)
  assert.equal(await Trip.estimate(points),null)
  assert.equal(calls,1)
  time+=1500
  assert.equal(await Trip.estimate(points),null)
  time+=1500
  assert.equal((await Trip.estimate(points)).minutes,4)
  assert.equal((await Trip.estimate(points)).minutes,4)
  assert.equal(calls,3)
  assert.equal(await Trip.estimate([...points].reverse()),null)
  time+=301000
  assert.equal((await Trip.estimate(points)).minutes,4)
  assert.equal(calls,4)
})
test('shelter timestamps follow demand changes, not views or routine reservations',t=>{
  let time=1700000000000
  t.mock.method(Date,'now',()=>time)
  const d=createDrive({sample:true,name:'Freshness'})
  const stock=d.stock[0].id,need=d.need[0].id
  delete d.need[1].updatedAt
  const row={admin:randomUUID(),invite:randomUUID(),data:JSON.stringify(d)}
  const user=randomUUID()
  function act(action,args={}){
    const result=updateDrive({action,key:row.admin,user,...args},row)
    row.data=result.data
    return result.output
  }
  assert.equal(d.need[0].updatedAt,time)
  time+=60000
  assert.equal(act('view').need[1].updatedAt,undefined)
  const claim=act('claim',{stock,need,qty:3,alias:'Example'})
  assert.equal(claim.need[0].updatedAt,time-60000)
  const revised=act('revise',{need,qty:6,version:claim.need[0].version})
  assert.equal(revised.need[0].updatedAt,time)
  const id=claim.runs[0].id
  time+=60000
  assert.equal(act('deliver',{id}).need[0].updatedAt,time-60000)
  const ticket=act('issue',{id}).runs[0].receiptKey
  act('receive',{key:ticket,user:randomUUID(),qty:2})
  assert.equal(act('view').need[0].updatedAt,time)
  assert.equal(act('view').need[0].qty,4)
})
