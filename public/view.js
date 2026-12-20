const hindi=localStorage.relayLanguage==='hi'
const t=(en,hi)=>hindi?hi:en
const itemName=item=>item==='Jackets'?t('Jackets','जैकेट'):t('Blankets','कंबल')
const when=ms=>new Date(ms).toLocaleString(t('en-IN','hi-IN'),{dateStyle:'medium',timeStyle:'short'})
function distance(s,n){
  const km=Locations.km(s,n)
  if(km==null)return Locations.same(s,n)?t('Same area · no distance','एक ही इलाका · दूरी अज्ञात'):t('Distance unknown','दूरी अज्ञात')
  return (km<.1?'< 0.1':km.toFixed(1))+t(' km straight line',' किमी सीधी दूरी')
}
function needTime(need){
  const date=new Date(need.updatedAt)
  if(!Number.isFinite(need.updatedAt)||!Number.isFinite(date.getTime()))return '<small class="freshness">'+t('Last update unknown','पिछले अपडेट का समय अज्ञात')+'</small>'
  const label=date.toLocaleString(t('en-IN','hi-IN'),{day:'numeric',month:'short',year:'numeric',hour:'numeric',minute:'2-digit',timeZoneName:'short'})
  return '<small class="freshness">'+t('Need updated ','माँग अपडेट हुई · ')+'<time datetime="'+date.toISOString()+'">'+esc(label)+'</time></small>'
}
document.documentElement.lang=t('en','hi')
const switcher=document.querySelector('#language')
switcher.textContent=t('हिन्दी','English')
switcher.lang=t('hi','en')
switcher.onclick=()=>{
  if([...document.querySelectorAll('input:not([type=hidden])')].some(x=>x.value!==x.defaultValue||x.checked!==x.defaultChecked)
    &&!confirm(t('Switch language and clear unsaved entries?','भाषा बदलने पर बिना सहेजी जानकारी हट जाएगी। जारी रखें?')))return
  localStorage.relayLanguage=t('hi','en')
  location.reload()
}
if(hindi){
  document.title='WarmRelay · सर्दियों में मदद'
  document.querySelector('#region').textContent='शीतकालीन राहत / भारत'
  document.querySelector('.hero small').textContent='01 / सर्दियों में सामुदायिक सहायता'
  document.querySelector('h1').innerHTML='आपका सहयोग।<br><em>किसी का सहारा।</em>'
  document.querySelector('.hero p').textContent='पता करें कि पास में किसे कंबल या जैकेट चाहिए। ज़रूरत बदलने पर नया स्थान चुनें और आश्रय से मिलने की पुष्टि लें।'
  document.querySelector('#create label').firstChild.data='अभियान का नाम'
  document.querySelector('#create input').placeholder='जैसे, दिल्ली परिसर अभियान'
  document.querySelector('#create button').textContent='अभियान शुरू करें →'
  document.querySelector('#sample').textContent='एक उदाहरण आज़माएँ ↗'
  document.querySelector('.hero svg').setAttribute('aria-label','सर्द रात में कंबल पहुँचाती वैन')
  document.querySelector('.steps').setAttribute('aria-label','WarmRelay कैसे काम करता है')
  const roles=[
    ['समन्वयक','दान का हिसाब रखें','हर पिकअप स्थान पर उपलब्ध कंबल और जैकेट की संख्या दर्ज करें। फिर पास के आश्रयों की ज़रूरत जोड़ें।'],
    ['स्वयंसेवक','डिलीवरी चुनें','स्वयंसेवक लिंक खोलें। आश्रय चुनें और जितना सामान ले जा सकते हैं उतना बुक करें। माँग बदलने पर नया स्थान देखें।'],
    ['आश्रय','प्राप्त सामान की पुष्टि करें','समन्वयक के निजी लिंक पर मिली हुई संख्या दर्ज करें। कम सामान मिला तो बाकी की माँग फिर खुल जाएगी।']
  ]
  document.querySelectorAll('.steps article').forEach((el,i)=>{
    const [role,title,copy]=roles[i]
    el.innerHTML='<small>0'+(i+1)+' / '+role+'</small><h3>'+title+'</h3>'+copy
  })
}
function statusText(status){
  return t(status==='Delivered'?'Legacy report · unconfirmed':status,{
    Reserved:'बुक किया',Released:'वापस किया','Needs rerouting':'नया स्थान चुनें',
    Delivered:'पुरानी डिलीवरी · पुष्टि बाकी','Awaiting receipt':'पुष्टि बाकी',Confirmed:'पुष्टि हुई',
    Shortfall:'सामान कम मिला','Lost balance':'शेष सामान खो गया','Returned balance':'शेष सामान वापस मिला'
  }[status]||status)
}
function progress(run){
  const step=['Delivered','Awaiting receipt'].includes(run.status)?2:run.status==='Reserved'?1:3
  if(['Released','Needs rerouting'].includes(run.status))return ''
  const labels=[t('Reserved','बुक किया'),t('Reported','पहुँचाया'),run.status==='Confirmed'?t('Confirmed','पुष्टि हुई'):step===3?t('Partial receipt','कम मिला'):t('Receipt','पुष्टि')]
  return '<ol class="progress">'+labels.map((l,i)=>'<li class="'+(i<step?'done':'')+'">'+(i<step?'✓ ':'')+l+'</li>').join('')+'</ol>'
}
function setupLog(entries,log){
  const list=document.querySelector('#entries')
  const filter=document.querySelector('#filter')
  const find=document.querySelector('#find')
  function paint(){
    const query=find.value.trim().toLowerCase()
    const rows=entries.filter(({r,keywords})=>{
      const open=['Reserved','Needs rerouting'].includes(r.status)
      return (!filter.value||(filter.value==='active'?open:filter.value==='mine'?r.mine:!open))&&keywords.toLowerCase().includes(query)
    })
    list.innerHTML=rows.map(({r})=>log(r)).join('')||t('No matching pickups.','कोई पिकअप नहीं मिला।')
    document.querySelector('#found').textContent=rows.length+' / '+entries.length
  }
  filter.onchange=find.oninput=paint
  paint()
}
function driveActivity(d,action){
  if(!Number.isInteger(d.revision))return '<footer>'+t('This drive is stored on the local server.','यह अभियान स्थानीय सर्वर पर सहेजा गया है।')+'</footer>'
  const reading=action==='view'
  const title=reading?t('Drive loaded from AWS','अभियान AWS से लोड हुआ'):t('Changes saved to AWS','बदलाव AWS पर सहेजे गए')
  const version=d.revision===1
    ?t('This is the original version of the drive.','यह अभियान का पहला संस्करण है।')
    :t('This drive has been updated '+(d.revision===2?'once':(d.revision-1)+' times')+' since it was created.','अभियान शुरू होने के बाद '+(d.revision-1)+' बार बदलाव सहेजे गए हैं।')
  const detail=reading
    ?t('Viewing the drive leaves stock and shelter requests unchanged.','अभियान देखने से उपलब्ध सामान या आश्रयों की माँग नहीं बदलती।')
    :t('Other participants can refresh the drive to see the update.','बाकी लोग अभियान रीफ़्रेश करके बदलाव देख सकते हैं।')
  const reference=d.requestId?'<details class="reference"><summary>'+t('Troubleshooting reference','समस्या की जाँच के लिए संदर्भ')+'</summary><div>'+
    t('If you report a problem, include this ID so the team can identify the request.','समस्या की सूचना देते समय यह आईडी दें ताकि टीम आपके अनुरोध की पहचान कर सके।')+
    '</div><code>'+esc(d.requestId)+'</code></details>':''
  return '<footer><details class="activity"><summary>'+title+' · '+t('Version ','संस्करण ')+d.revision+'</summary>'+
    '<p>'+version+' '+detail+'</p><div>'+t('AWS Amplify hosts this page. API Gateway passes your request to Lambda, where Cedar checks your permissions. DynamoDB stores the drive and its version number.','AWS Amplify इस पेज को होस्ट करता है। API Gateway आपका अनुरोध Lambda तक भेजता है, जहाँ Cedar आपकी अनुमतियाँ जाँचता है। DynamoDB अभियान और उसके संस्करण की संख्या सहेजता है।')+
    '</div>'+reference+'</details></footer>'
}
function errorText(message,code){
  if(!hindi)return message||'Please refresh and try again.'
  if(code===404)return 'लिंक अमान्य है, पहले इस्तेमाल हो चुका है या इसकी अवधि समाप्त हो गई है। समन्वयक से नया लिंक माँगें।'
  if(code===403)return 'इस लिंक या ब्राउज़र को अनुमति नहीं है। सही व्यक्ति के डिवाइस पर खोलें।'
  if(code===409)return 'जानकारी बदल गई है। रीफ़्रेश करके नई संख्या और स्थान जाँचें।'
  if(code===413)return 'बहुत अधिक डेटा है। नई सामग्री के लिए अलग अभियान बनाएँ।'
  if(/latitude/.test(message))return 'अक्षांश और देशांतर के बीच कॉमा लगाएँ या खाली छोड़ें।'
  if(/name/.test(message))return '1 से 60 अक्षरों का नाम लिखें।'
  return 'जानकारी जाँचें और फिर कोशिश करें।'
}
