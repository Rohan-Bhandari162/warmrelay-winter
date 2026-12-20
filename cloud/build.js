const fs=require('node:fs')
const {zipSync,unzipSync}=require('fflate')
const esbuild=require('esbuild')
const path=require('node:path')
const out='.deploy'
function archive(name,files){
  fs.mkdirSync(out,{recursive:true})
  const bytes=zipSync(files,{level:6})
  fs.writeFileSync(path.join(out,name+'.zip'),bytes)
  console.log(name,Math.round(bytes.length/1024),'KiB')
  return bytes
}
function backend(){
  const build=esbuild.buildSync({entryPoints:['src/lambda.js'],platform:'node',target:'node24',
    bundle:true,write:false,external:['@cedar-policy/cedar-wasm/nodejs']})
  const files={'index.js':build.outputFiles[0].contents,'rules.cedar':fs.readFileSync('src/rules.cedar')}
  const cedar='node_modules/@cedar-policy/cedar-wasm/'
  for(const file of ['package.json','nodejs/package.json','nodejs/cedar_wasm.js','nodejs/cedar_wasm_bg.wasm']){
    files[cedar+file]=fs.readFileSync(cedar+file)
  }
  return archive('function',files)
}
function frontend(endpoint){
  const url=new URL(endpoint)
  if(url.protocol!=='https:'||url.pathname!=='/api')throw Error('Expected HTTPS API endpoint')
  const js=fs.readFileSync('public/app.js','utf8')
  const code=js.replace("const apiEndpoint='/api'","const apiEndpoint="+JSON.stringify(url.href))
  if(js===code)throw Error('Missing frontend API setting')
  const html=fs.readFileSync('public/index.html','utf8').replace('<meta charset="utf-8">',
    `<meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src 'self'; img-src 'self' data: https://tile.openstreetmap.org; connect-src ${url.origin} https://routing.openstreetmap.de; style-src 'self' 'unsafe-inline'; base-uri 'none'; object-src 'none'">`)
  const files={'index.html':Buffer.from(html),'app.js':Buffer.from(code)}
  files['locations.js']=fs.readFileSync('src/locations.js')
  for(const name of ['style.css','map.js','view.js','trip.js'])files[name]=fs.readFileSync('public/'+name)
  for(const name of ['leaflet.js','leaflet.css'])files[name]=fs.readFileSync('node_modules/leaflet/dist/'+name)
  files['leaflet-license.txt']=fs.readFileSync('node_modules/leaflet/LICENSE')
  return archive('site',files)
}
if(require.main===module){
  const dir=path.resolve(out,'check')
  for(const [name,data] of Object.entries(unzipSync(backend()))){
    const file=path.join(dir,name)
    fs.mkdirSync(path.dirname(file),{recursive:true})
    fs.writeFileSync(file,data)
  }
  const site=unzipSync(frontend('https://example.invalid/api'))
  if(!Buffer.from(site['app.js']).toString().includes('https://example.invalid/api'))throw Error('API setting failed')
  require('node:child_process').execFileSync(process.execPath,['-e',
    "require('./index').handler({}).then(r=>{if(r.statusCode!==404)process.exit(1)})"],{cwd:dir,stdio:'inherit'})
  console.log('Lambda startup and test site packaging passed.')
}
module.exports={backend,frontend}
