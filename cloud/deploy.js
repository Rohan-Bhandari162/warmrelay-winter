const fs=require('node:fs')
const {spawnSync}=require('node:child_process')
const {randomUUID,createHash}=require('node:crypto')
const {setTimeout:pause}=require('node:timers/promises')
const {backend,frontend}=require('./build')
const region=process.env.AWS_REGION||'ap-south-1'
const stack='warmrelay-winter'
const local='.tools/cli/SourceDir/Amazon/AWSCLIV2/aws.exe'
const cli=fs.existsSync(local)?local:'aws'
const env={...process.env,AWS_PAGER:'',AWS_CLI_AUTO_PROMPT:'off'}
if(!env.AWS_PROFILE && !env.AWS_EXECUTION_ENV && !env.AWS_ACCESS_KEY_ID)env.AWS_PROFILE='warmrelay'
function aws(...args){
  const result=spawnSync(cli,[...args,'--region',region,'--output','json'],{env,encoding:'utf8',windowsHide:true,timeout:600000})
  if(result.error)throw result.error
  if(result.status!==0)throw Error(result.stderr||'AWS command failed')
  if(!result.stdout.trim()||args[1]==='deploy')return
  return JSON.parse(result.stdout)
}
async function verify({Web,Endpoint}){
  for(let i=0;i<24;i++){
    try{
      const html=await fetch(Web,{signal:AbortSignal.timeout(7000)})
      const js=await fetch(Web+'/app.js',{signal:AbortSignal.timeout(7000)})
      const source=await js.text()
      if((await html.text()).includes('trip.js')&&source.includes(Endpoint)&&source.includes('Trip.mount')&&source.includes('claimId')){
        const assets=await Promise.all(['view.js','map.js','leaflet.js','leaflet.css','locations.js','trip.js'].map(name=>fetch(Web+'/'+name,{signal:AbortSignal.timeout(7000)})))
        if(assets.every(r=>r.ok) && (await assets[4].text()).trim()===fs.readFileSync('src/locations.js','utf8').trim() && (await assets[0].text()).includes('needTime') && (await assets[1].text()).includes('RouteMap') && (await assets[5].text()).includes('routing.openstreetmap.de'))break
      }
    }catch{}
    if(i===23)throw Error('Amplify content not visible yet. Retry with --verify.')
    await pause(5000)
  }
  const preflight=await fetch(Endpoint,{method:'OPTIONS',headers:{origin:Web,'access-control-request-method':'POST','access-control-request-headers':'content-type'}})
  if(!preflight.ok||preflight.headers.get('access-control-allow-origin')!==Web)throw Error('API CORS check failed')
  let key
  const user=randomUUID()
  async function api(action,data={},status=200){
    const response=await fetch(Endpoint,{method:'POST',headers:{origin:Web,'content-type':'application/json'},
      body:JSON.stringify({action,key,user,...data}),signal:AbortSignal.timeout(20000)})
    if(response.status!==status||response.headers.get('access-control-allow-origin')!==Web)throw Error(action+' failed with HTTP '+response.status)
    return response.json()
  }
  key=(await api('create',{sample:true,name:'Deployment check · sample'})).key
  const admin=key
  const d=await api('view')
  key=d.invite
  if(!Number.isFinite(d.need[0].updatedAt))throw Error('Missing shelter timestamp')
  const claim={alias:'Test',qty:12,stock:d.stock[0].id,need:d.need[0].id,claimId:randomUUID()}
  const booked=await api('claim',claim)
  const replay=await api('claim',claim)
  if(!replay.replayed||replay.revision!==booked.revision||replay.runs.length!==1||
    replay.runs[0].id!==booked.runs[0].id||replay.stock[0].qty!==6||replay.need[0].qty!==0)throw Error('Reservation replay check failed')
  console.log('Sample reservation replay verified. One pickup, six available, zero open at River shelter.')
  await api('claim',{...claim,user:randomUUID(),claimId:randomUUID()},409)
  await pause(1000)
  const id=booked.runs[0].id
  await api('deliver',{id})
  const ticket=(await api('issue',{id,key:admin})).runs[0].receiptKey
  const previous=key
  key=(await api('rotate',{key:admin,previous})).invite
  await api('view',{key:previous},404)
  await api('receive',{key:ticket,user:randomUUID(),qty:12})
  await pause(1000)
  await api('view',{key:ticket},404)
  const final=await api('view')
  if(final.stock[0].qty!==6||final.runs[0].received!==12||final.runs[0].status!=='Confirmed')throw Error('Persistence check failed')
  console.log('Verified Amplify, Lambda and DynamoDB:',Web)
}
async function main(){
  aws('sts','get-caller-identity')
  console.log('AWS sign-in verified in',region)
  const verifyOnly=process.argv.includes('--verify')
  const siteOnly=process.argv.includes('--site-only')
  const codeOnly=process.argv.includes('--code-only')
  if(!verifyOnly&&!siteOnly&&!codeOnly){
    aws('cloudformation','validate-template','--template-body','file://cloud/stack.yaml')
    if(process.argv.includes('--validate'))return console.log('Template validated')
    console.log('Provisioning',stack)
    aws('cloudformation','deploy','--stack-name',stack,'--template-file','cloud/stack.yaml',
      '--capabilities','CAPABILITY_IAM','--no-fail-on-empty-changeset')
  }
  const outputs=aws('cloudformation','describe-stacks','--stack-name',stack,'--query','Stacks[0].Outputs')
  const settings=Object.fromEntries(outputs.map(x=>[x.OutputKey,x.OutputValue]))
  const {FunctionName,AppId,Endpoint}=settings
  if(!verifyOnly&&!siteOnly){
    const zip=backend()
    const digest=aws('lambda','update-function-code','--function-name',FunctionName,'--zip-file','fileb://.deploy/function.zip','--query','CodeSha256')
    if(digest!==createHash('sha256').update(zip).digest('base64'))throw Error('Unexpected Lambda code hash')
    aws('lambda','wait','function-updated-v2','--function-name',FunctionName)
  }
  if(!verifyOnly){
    const site=frontend(Endpoint)
    const branch=['--app-id',AppId,'--branch-name','main']
    const job=aws('amplify','create-deployment',...branch)
    const upload=await fetch(job.zipUploadUrl,{method:'PUT',body:site,headers:{'content-type':'application/zip'},signal:AbortSignal.timeout(60000)})
    if(!upload.ok)throw Error('Amplify ZIP upload failed: '+upload.status)
    aws('amplify','start-deployment',...branch,'--job-id',job.jobId)
    console.log('Waiting for Amplify')
    for(let i=0;i<36;i++){
      const state=aws('amplify','get-job',...branch,'--job-id',job.jobId,'--query','job.summary.status')
      if(state==='SUCCEED')break
      if(['FAILED','CANCELLED'].includes(state)||i===35)throw Error('Amplify deployment status: '+state)
      await pause(5000)
    }
  }
  await verify(settings)
}
main().catch(error=>{
  console.error(error.message.replace(/https?:\/\/\S+|\d{12}|arn:\S+|\S+@\S+/g,'[private]'))
  process.exitCode=1
})
