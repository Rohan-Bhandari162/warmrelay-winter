const {test}=require('node:test')
const assert=require('node:assert/strict')
const {once}=require('node:events')
const dynalite=require('dynalite')
const {DynamoDBClient,CreateTableCommand}=require('@aws-sdk/client-dynamodb')
const {makeHandler}=require('../src/lambda')
const origin='https://main.example.test'

async function fixture(t){
  const server=dynalite({createTableMs:0})
  server.listen(0,'127.0.0.1')
  await once(server,'listening')
  const db=new DynamoDBClient({endpoint:'http://127.0.0.1:'+server.address().port,region:'ap-south-1',
    credentials:{accessKeyId:'local',secretAccessKey:'local'}})
  t.after(()=>{db.destroy();server.close()})
  const table='relay-test'
  await db.send(new CreateTableCommand({TableName:table,AttributeDefinitions:[{AttributeName:'invite',AttributeType:'S'}],
    KeySchema:[{AttributeName:'invite',KeyType:'HASH'}],ProvisionedThroughput:{ReadCapacityUnits:5,WriteCapacityUnits:5}}))
  const user=crypto.randomUUID(),other=crypto.randomUUID()
  let key
  const api=(action,fields={},handler=makeHandler(db,table,origin))=>handler({
    requestContext:{http:{method:'POST'}},headers:{origin},rawPath:'/api',body:JSON.stringify({action,key,user,...fields})
  })
  const ok=async promise=>{
    const result=await promise
    assert.equal(result.statusCode,200,result.body)
    return JSON.parse(result.body)
  }
  assert.equal((await api('create',{},makeHandler(db,table,'https://elsewhere.test'))).statusCode,403)
  return {api,ok,db,table,user,other,setKey:value=>{key=value}}
}
test('Lambda uses conditional writes across concurrent workers and preserves rerouted inventory',async t=>{
  const {api,ok,db,table,user,other,setKey}=await fixture(t)
  assert.equal((await api('create',{name:'X'.repeat(5000)})).statusCode,413)
  assert.equal((await api('create',{user:'not-a-browser-id'})).statusCode,400)
  const admin=(await ok(api('create',{name:'Cloud test',sample:true}))).key
  setKey(admin)
  const drive=await ok(api('view'))
  const key=drive.invite
  setKey(key)
  assert.equal((await api('view',{key:key+'.wrong'})).statusCode,404)
  assert.equal((await api('post',{kind:'stock',qty:4,name:'No'})).statusCode,403)
  // Force both reads to finish before either write, making the conflict deterministic.
  let release,reads=0
  const gate=new Promise(resolve=>{release=resolve})
  const overlap={async send(cmd){
    const result=await db.send(cmd)
    if(cmd.constructor.name==='GetItemCommand'){
      if(++reads===2)release()
      await gate
    }
    return result
  }}
  const claim={alias:'Runner',stock:drive.stock[0].id,need:drive.need[0].id,qty:12}
  const race=await Promise.all([user,other].map(id=>api('claim',{...claim,user:id},makeHandler(overlap,table,origin))))
  assert.deepEqual(race.map(r=>r.statusCode).sort(),[200,409])
  const owner=race[0].statusCode===200?user:other
  const after=await ok(api('view'))
  assert.equal(after.stock[0].qty,6)
  assert.equal(after.revision,2)
  assert.equal(after.runs.length,1)
  assert.ok(!JSON.stringify(after).includes(admin))
  assert.equal(after.runs[0].user,undefined)
  const edited=await ok(api('revise',{key:admin,need:claim.need,version:after.need[0].version,qty:8}))
  const id=edited.runs.find(r=>r.status==='Needs rerouting').id
  assert.equal((await api('deliver',{id,user:owner})).statusCode,409)
  const redirected=await ok(api('redirect',{id,user:owner,need:drive.need[1].id}))
  for(const run of redirected.runs)await ok(api('deliver',{id:run.id,user:owner}))
  const final=await ok(api('view'))
  assert.equal(final.need[1].qty,6)
  assert.equal(final.stock[0].qty,6)
  assert.ok(final.runs.every(r=>r.status==='Awaiting receipt'))
  const drop=final.runs[0]
  const issued=await ok(api('issue',{id:drop.id,key:admin}))
  const receipt=issued.runs[0].receiptKey
  assert.equal((await api('view',{key:receipt.split('.')[0]})).statusCode,404)
  assert.equal((await api('view',{key:receipt})).statusCode,200)
  const recipient=crypto.randomUUID()
  const sign={key:receipt,user:recipient,qty:drop.qty}
  assert.equal((await api('receive',{...sign,user:owner})).statusCode,403)
  const signatures=await Promise.all([api('receive',sign),api('receive',sign)])
  assert.equal(signatures.filter(r=>r.statusCode===200).length,1)
  assert.ok(signatures.some(r=>[404,409].includes(r.statusCode)))
  assert.equal((await ok(api('view'))).runs[0].received,drop.qty)
  const coat={alias:'Test',stock:drive.stock[1].id,need:drive.need[2].id,qty:6}
  const pick=await ok(api('claim',coat))
  const revised=await ok(api('revise',{key:admin,need:coat.need,version:pick.need[2].version,qty:0}))
  for(const [name,qty] of [['Hall',2],['Library',4]])
    await ok(api('post',{key:admin,kind:'need',area:'North Delhi',name,item:'Jackets',qty}))
  const held=(await ok(api('view'))).runs.find(r=>r.status==='Needs rerouting')
  assert.deepEqual(held.plan.map(x=>x.qty),[4,2])
  const payload={id:held.id,plan:held.plan}
  assert.equal((await api('rescue',{...payload,user:other})).statusCode,403)
  assert.equal((await api('rescue',{...payload,plan:held.plan.slice(1)})).statusCode,409)
  const split=await ok(api('rescue',payload))
  assert.equal(split.revision,revised.revision+3)
  assert.equal(split.stock[1].qty,2)
  assert.equal(split.need.at(-1).qty,0)
  assert.equal(split.need.at(-2).qty,0)
  assert.equal((await api('rescue',payload)).statusCode,403)
  const full={...drive,volunteer:key.split('.v')[1],stock:[{...drive.stock[0],name:'X'.repeat(301000)}]}
  const bounded=makeHandler({async send(cmd){
    assert.equal(cmd.constructor.name,'GetItemCommand')
    return {Item:{admin:{S:admin},snapshot:{S:JSON.stringify(full)},revision:{N:'2'}}}
  }},table,origin)
  assert.equal((await api('claim',claim,bounded)).statusCode,413)
})

test('a lost Lambda response and parallel retries reserve a partial load exactly once',async t=>{
  const {api,ok,db,table,other,setKey}=await fixture(t)
  const admin=(await ok(api('create',{name:'Retry test',sample:true}))).key
  setKey(admin)
  const initial=await ok(api('view'))
  setKey(initial.invite)
  const request={claimId:crypto.randomUUID(),alias:'Runner',qty:3,stock:initial.stock[0].id,
    need:initial.need[0].id,requestVersion:0,stockVersion:0}
  // Lose the acknowledgment after DynamoDB has committed, while enough stock
  // remains for another request of the same size.
  const lost=makeHandler({async send(command){
    const response=await db.send(command)
    if(command.constructor.name==='PutItemCommand')throw Object.assign(new Error('Lost response'),{name:'TimeoutError'})
    return response
  }},table,origin)
  assert.equal((await api('claim',request,lost)).statusCode,503)
  const retries=await Promise.all(Array.from({length:6},()=>ok(api('claim',request))))
  for(const d of retries){
    assert.equal(d.replayed,true)
    assert.equal(d.revision,2)
    assert.equal(d.runs.length,1)
    assert.equal(d.runs[0].id,retries[0].runs[0].id)
    assert.equal(d.stock[0].qty,15)
    assert.equal(d.need[0].qty,9)
    assert.equal(d.stock[1].qty,8)
    assert.equal(d.need[0].version,1)
    assert.ok(!JSON.stringify(d).includes(request.claimId))
  }
  for(const mismatched of [{qty:2},{alias:'different'},{user:other},{need:initial.need[1].id}]){
    assert.equal((await api('claim',{...request,...mismatched})).statusCode,409)
  }
  const held=await ok(api('revise',{key:admin,need:request.need,version:1,qty:0}))
  const run=held.runs[0]
  await ok(api('rescue',{id:run.id,plan:run.plan}))
  const late=await ok(api('claim',request))
  assert.equal(late.replayed,true)
  assert.equal(late.revision,4)
  assert.equal(late.stock[0].qty,15)
  assert.equal(late.runs.length,1)
  await ok(api('release',{id:late.runs[0].id}))
  const returned=await ok(api('claim',request))
  assert.equal(returned.revision,5)
  assert.equal(returned.stock[0].qty,18)
  assert.equal(returned.runs[0].status,'Released')
  assert.equal(returned.runs.length,1)
})

test('timeout before commit and simultaneous same-ID claims do not double book',async t=>{
  const {api,ok,db,table,setKey}=await fixture(t)
  setKey((await ok(api('create',{name:'Delayed writes',sample:true}))).key)
  const d=await ok(api('view'))
  setKey(d.invite)
  const claim={claimId:crypto.randomUUID(),alias:'Runner',qty:2,stock:d.stock[0].id,need:d.need[0].id}
  const timeout=makeHandler({async send(command){
    if(command.constructor.name==='PutItemCommand')throw Object.assign(new Error('Timeout'),{name:'TimeoutError'})
    return db.send(command)
  }},table,origin)
  assert.equal((await api('claim',claim,timeout)).statusCode,503)
  assert.equal((await ok(api('view'))).revision,1)
  const race=await Promise.all(Array.from({length:4},()=>api('claim',claim)))
  assert.ok(race.every(x=>[200,409].includes(x.statusCode)))
  assert.equal(race.filter(x=>x.statusCode===200&&!JSON.parse(x.body).replayed).length,1)
  const retry=await ok(api('claim',claim))
  assert.equal(retry.replayed,true)
  const result=await ok(api('view'))
  assert.equal(result.revision,2)
  assert.equal(result.stock[0].qty,16)
  assert.equal(result.need[0].qty,10)
  assert.equal(result.runs.length,1)
  assert.equal(result.runs[0].qty,2)
})
