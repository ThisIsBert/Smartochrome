'use strict'
const $=id=>document.getElementById(id)
const video=$('video'),canvas=$('screen'),ctx=canvas.getContext('2d',{willReadFrequently:true})
const stage=$('stage'),cam=$('cam'),file=$('file')
let source,live=false,timer,original=false,zoom=1,cx=.5,cy=.5,request=0
function say(msg){if($('info').textContent!==msg)$('info').textContent=msg}
function stop(){
  clearTimeout(timer)
  live=false
  video.srcObject?.getTracks().forEach(t=>t.stop())
  video.srcObject=null
  cam.querySelector('span').textContent='Kamera'
}
function reset(){
  zoom=1;cx=cy=.5;original=false
  $('original').setAttribute('aria-pressed','false')
  $('cover').hidden=true
  $('tools').hidden=false
}
function draw(){
  if(!source)return
  const w=live?video.videoWidth:source.width,h=live?video.videoHeight:source.height
  if(!w||!h)return
  const size=Math.min(w,h)/zoom
  cx=Math.max(size/2/w,Math.min(1-size/2/w,cx))
  cy=Math.max(size/2/h,Math.min(1-size/2/h,cy))
  $('reset').textContent=+zoom.toFixed(1)+'×'
  function sample(n){
    if(canvas.width!==n||canvas.height!==n)canvas.width=canvas.height=n
    ctx.imageSmoothingQuality=live?'medium':'high'
    ctx.drawImage(source,cx*w-size/2,cy*h-size/2,size,size,0,0,n,n)
    return ctx.getImageData(0,0,n,n)
  }
  let n=Math.max(256,Math.min(live?600:1000,Math.round(size)))
  let image=sample(n)
  if(original){say('Originalbild · Tippe erneut auf Original, um die Schrift zu sehen.');return}
  let freq=detect(image.data,n)
  if(!freq){say(live?'Kreis mittig halten und Abstand langsam ändern.':'Ziehe den Kreis in die Mitte und vergrößere ihn.');return}
  const cycles=Math.hypot(...freq)*n
  const target=Math.max(256,Math.min(live?600:1000,Math.round(cycles*4.15)))
  if(Math.abs(target-n)>n*.12){
    freq=freq.map(x=>x*n/target)
    n=target;image=sample(n)
    freq=detect(image.data,n)||freq
  }
  decode(image.data,n,...freq)
  ctx.putImageData(image,0,0)
  say(live?'Raster erkannt · Zum Lesen anhalten.':'Raster erkannt · Mit zwei Fingern vergrößern.')
}
function loop(){
  if(!live)return
  draw()
  timer=setTimeout(loop,38)
}
function freeze(){
  if(!live)return
  const still=document.createElement('canvas')
  still.width=video.videoWidth;still.height=video.videoHeight
  if(still.width&&still.height)still.getContext('2d').drawImage(video,0,0)
  stop()
  source=still
  draw()
}
cam.onclick=async()=>{
  if(live)return freeze()
  const token=++request
  say('Warte auf die Kamera …')
  try{
    const stream=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:'environment'},width:{ideal:1920},height:{ideal:1080}},audio:false})
    if(token!==request||document.hidden){stream.getTracks().forEach(t=>t.stop());return}
    video.srcObject=stream
    await video.play()
    if(token!==request)return
    source=video;live=true;reset()
    cam.querySelector('span').textContent='Anhalten'
    loop()
  }catch(e){
    if(token!==request)return
    stop()
    say('Keine Kamera verfügbar. Prüfe die Kamerafreigabe oder öffne ein Foto.')
  }
}
$('photo').onclick=()=>{freeze();file.click()}
file.onchange=async()=>{
  const input=file.files[0]
  if(!input)return
  file.value=''
  const token=++request
  stop()
  const url=URL.createObjectURL(input)
  try{
    const img=new Image()
    img.src=url;await img.decode()
    if(token!==request)return
    source=img;reset();draw()
  }catch{say('Foto konnte nicht geöffnet werden. Versuche ein anderes Bild.')}
  finally{URL.revokeObjectURL(url)}
}
document.addEventListener('visibilitychange',()=>{if(document.hidden){++request;if(live)freeze();else stop()}})
window.addEventListener('pagehide',stop)
$('help').onclick=()=>$('guide').showModal()
$('original').onclick=()=>{
  original=!original;$('original').setAttribute('aria-pressed',String(original));draw()
}
$('reset').onclick=()=>{reset();draw()}
function move(factor=1,dx=0,dy=0,x=0,y=0){
  if(!source)return
  const w=live?video.videoWidth:source.width,h=live?video.videoHeight:source.height
  const r=Math.min(w,h)/stage.clientWidth,z=Math.min(10,Math.max(1,zoom*factor))
  cx+=r*((x-dx)/zoom-x/z)/w;cy+=r*((y-dy)/zoom-y/z)/h
  zoom=z
  if(!live)draw()
}
$('plus').onclick=()=>move(1.35)
$('minus').onclick=()=>move(1/1.35)
const fingers=new Map()
function measure(){
  const [a,b=a]=fingers.values(),box=stage.getBoundingClientRect()
  return [(a.clientX+b.clientX-box.left-box.right)/2,(a.clientY+b.clientY-box.top-box.bottom)/2,Math.hypot(a.clientX-b.clientX,a.clientY-b.clientY)]
}
stage.onpointerdown=e=>{stage.setPointerCapture(e.pointerId);fingers.set(e.pointerId,e)}
stage.onlostpointercapture=stage.onpointercancel=stage.onpointerup=e=>fingers.delete(e.pointerId)
stage.onpointermove=e=>{
  if(!fingers.has(e.pointerId))return
  const [a,b,d]=measure()
  fingers.set(e.pointerId,e)
  const [x,y,l]=measure()
  move(d&&l?l/d:1,x-a,y-b,x,y)
}
stage.onwheel=e=>{if(source){e.preventDefault();move(Math.exp(-e.deltaY*.002))}}
if('serviceWorker' in navigator)navigator.serviceWorker.register('./sw.js').catch(()=>{})
