const {test}=require('node:test')
const assert=require('node:assert/strict')
const {once}=require('node:events')
const dynalite=require('dynalite')
const {DynamoDBClient,CreateTableCommand}=require('@aws-sdk/client-dynamodb')
const {makeHandler}=require('../src/lambda')
const origin='https://main.example.test'

test('Lambda uses conditional writes across concurrent workers and preserves rerouted inventory',async t=>{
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
  assert.equal((await api('create',{name:'X'.repeat(5000)})).statusCode,413)
  assert.equal((await api('create',{user:'not-a-browser-id'})).statusCode,400)
  const admin=key=(await ok(api('create',{name:'Cloud test',sample:true}))).key
  const drive=await ok(api('view'))
  key=drive.invite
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
