const {randomUUID}=require('node:crypto')
const {DynamoDBClient,GetItemCommand,PutItemCommand}=require('@aws-sdk/client-dynamodb')
const {check,createDrive,validate,updateDrive}=require('./drive')

// One bounded snapshot per small volunteer group. Both sides of a reservation
// and its log entry commit in one conditional write, even across Lambda workers.
function makeHandler(client,TableName,origin){
  async function save(invite,admin,data,revision){
    check(Buffer.byteLength(data)<390000,'Drive full. Start a new drive for additional donations.',413)
    const Item={invite:{S:invite},admin:{S:admin},snapshot:{S:data},revision:{N:String(revision+1)}}
    const condition=revision===0
      ? {ConditionExpression:'attribute_not_exists(invite)'}
      : {ConditionExpression:'revision = :expected',ExpressionAttributeValues:{':expected':{N:String(revision)}}}
    await client.send(new PutItemCommand({TableName,Item,...condition}))
  }
  async function execute(b){
    validate(b)
    if(b.action==='create'){
      const invite=randomUUID(),admin=invite+'.'+randomUUID()
      await save(invite,admin,JSON.stringify(createDrive(b)),0)
      return {key:admin}
    }
    const invite=b.key.split('.')[0]
    check(/^[a-f0-9-]{36}$/.test(invite),'Check your drive link.',404)
    const {Item}=await client.send(new GetItemCommand({TableName,Key:{invite:{S:invite}},ConsistentRead:true}))
    check(Item && (b.key===invite || b.key===Item.admin.S),'Drive unavailable. Check the invite link.',404)
    const {data,output}=updateDrive(b,{invite,admin:Item.admin.S,data:Item.snapshot.S})
    const revision=Number(Item.revision.N)
    if(b.action!=='view'){
      if(['post','claim'].includes(b.action))check(Buffer.byteLength(data)<300000,'Start a new drive. Remaining capacity is reserved for closing existing pickups.',413)
      await save(invite,Item.admin.S,data,revision)
    }
    return {...output,revision:revision+Number(b.action!=='view')}
  }
  function respond(statusCode,value){
    return {statusCode,headers:{'content-type':'application/json','cache-control':'no-store'},body:JSON.stringify(value)}
  }
  return async event=>{
    try{
      check(event.requestContext?.http?.method==='POST' && event.rawPath==='/api','Unknown route.',404)
      check(origin && event.headers?.origin===origin,'Open this drive through WarmRelay.',403)
      check(!event.isBase64Encoded && typeof event.body==='string' && Buffer.byteLength(event.body)<4096,'Invalid or oversized request.',413)
      let b
      try{b=JSON.parse(event.body)}catch{check(false,'Invalid JSON.')}
      const result=await execute(b)
      return respond(200,{...result,requestId:event.requestContext.requestId})
    }catch(e){
      if(e.name==='ConditionalCheckFailedException')return respond(409,{error:'Drive changed. Refresh before trying again.'})
      if(e.status)return respond(e.status,{error:e.message})
      console.error('Drive storage error',e.name)
      return respond(503,{error:'Storage unavailable. Refresh to check your drive before retrying.'})
    }
  }
}
exports.makeHandler=makeHandler
exports.handler=makeHandler(new DynamoDBClient({maxAttempts:2}),process.env.TABLE_NAME,process.env.SITE_ORIGIN)
