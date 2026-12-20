const http = require('node:http')
const fs = require('node:fs')
const path = require('node:path')
const {DatabaseSync} = require('node:sqlite')
const {randomUUID:uid} = require('node:crypto')
const {check,validate,createDrive,updateDrive}=require('./drive')
const db= new DatabaseSync(process.env.DB || 'relay.db')
db.exec('CREATE TABLE IF NOT EXISTS drives (invite TEXT PRIMARY KEY, admin TEXT UNIQUE, data TEXT)')
function processDrive(b){
  validate(b)
  if(b.action==='create'){
    const d=createDrive(b)
    const key=uid()
    db.prepare('INSERT INTO drives VALUES (?,?,?)').run(uid(),key,JSON.stringify(d))
    return {key}
  }
  check(typeof b.key==='string','Missing invite.')
  const row=db.prepare('SELECT * FROM drives WHERE invite=? OR admin=?').get(b.key.split('.')[0],b.key)
  const {data,output}=updateDrive(b,row)
  if(b.action!=='view' && !output.replayed) db.prepare('UPDATE drives SET data=? WHERE invite=?').run(data,row.invite)
  return output
}
const server=http.createServer(async(req,res)=>{
  res.setHeader('Cache-Control','no-store')
  res.setHeader('Content-Security-Policy',"default-src 'self'; connect-src 'self' https://routing.openstreetmap.de; img-src 'self' data: https://tile.openstreetmap.org; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'")
  try{
    if(req.method==='GET' && ['/','/app.js','/locations.js','/style.css','/map.js','/view.js','/trip.js','/leaflet.js','/leaflet.css'].includes(req.url)){
      res.setHeader('Content-Type',(req.url==='/'?'text/html':req.url.endsWith('.css')?'text/css':'text/javascript')+'; charset=utf-8')
      const asset=req.url.startsWith('/leaflet.')?'node_modules/leaflet/dist'+req.url
        :req.url==='/locations.js'?'src/locations.js'
        :req.url==='/'?'public/index.html':'public'+req.url
      return res.end(fs.readFileSync(path.join(__dirname,'..',asset)))
    }
    check(req.method==='POST' && req.url==='/api','Unknown route',404)
    let body=''
    req.setEncoding('utf8')
    for await(const chunk of req){body+=chunk;check(body.length<4096,'Request too large.',413)}
    let b
    try{b=JSON.parse(body)}catch{check(false,'Invalid JSON.')}
    db.exec('BEGIN IMMEDIATE')
    let output
    try{output=processDrive(b);db.exec('COMMIT')}catch(e){db.exec('ROLLBACK');throw e}
    res.setHeader('Content-Type','application/json')
    res.end(JSON.stringify(output))
  }catch(e){
    res.statusCode=e.status||500
    res.end(JSON.stringify({error:e.status?e.message:'Unable to save. Refresh to check your drive.'}))
  }
})
if(require.main===module) server.listen(Number(process.env.PORT||3000),process.env.HOST||'127.0.0.1')
module.exports=server
