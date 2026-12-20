// Shared by the browser and both backends. Distances are great-circle estimates.
const Locations=(()=>{
  function parse(value){
    if(value==null || value==='')return null
    if(typeof value!=='string'||!/^\s*[+-]?\d+(?:\.\d+)?\s*,\s*[+-]?\d+(?:\.\d+)?\s*$/.test(value))return false
    const [lat,lon]=value.split(',').map(Number)
    if(Math.abs(lat)>90||Math.abs(lon)>180)return false
    return {lat:+lat.toFixed(4),lon:+lon.toFixed(4)}
  }
  function km(a,b){
    if(!a.pin||!b.pin)return null
    const rad=Math.PI/180
    const h=Math.sin((b.pin.lat-a.pin.lat)*rad/2)**2+
      Math.cos(a.pin.lat*rad)*Math.cos(b.pin.lat*rad)*Math.sin((b.pin.lon-a.pin.lon)*rad/2)**2
    return 12742*Math.asin(Math.sqrt(Math.min(1,h)))
  }
  function same(a,b){return a.area.trim().toLowerCase()===b.area.trim().toLowerCase()}
  function compare(source,a,b){
    const x=km(source,a),y=km(source,b)
    if(x!=null&&y!=null)return x-y
    if(x!=null||y!=null)return x==null?1:-1
    return Number(same(source,b))-Number(same(source,a))
  }
  function label(a,b){
    const distance=km(a,b)
    if(distance==null)return same(a,b)?'Same area · no distance':'Distance unknown'
    return distance<0.1?'< 0.1 km':distance.toFixed(1)+' km'
  }
  return {parse,km,same,compare,label}
})()
if(typeof module!=='undefined')module.exports=Locations
