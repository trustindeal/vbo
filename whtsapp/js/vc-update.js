// VBO Connect release client. No credentials, user data or subscriptions are stored.
(()=>{
'use strict';
const version='20270102.1-f6a9c9257a', page=location.pathname.split('/').pop()||'index.html';
if(!('serviceWorker' in navigator)||window.top!==window.self||window.__vcUpdater)return;
window.__vcUpdater=version;
const sw=navigator.serviceWorker,base=new URL('./',location.href);
let last=Date.now(),changed=false,pending=null,sending=0,reg,checking=false,busy=false,lastCheck=0,notice,paused=false;
const idle=90000,interval=900000;
const touch=()=>{last=Date.now()};
for(const event of ['keydown','pointerdown','pointermove','touchstart','wheel','scroll','focusin','compositionstart','paste','drop'])addEventListener(event,touch,{capture:true,passive:true});
for(const event of ['change','input','submit'])addEventListener(event,()=>{touch();changed=true},true);
const original=window.fetch;
window.fetch=async function(...args){
 const method=String(args[1]?.method||args[0]?.method||'GET').toUpperCase();
 if(['GET','HEAD','OPTIONS'].includes(method))return original.apply(this,args);
 sending++;try{return await original.apply(this,args)}finally{sending--;touch()}
};
function blocked(){
 if(sending||document.hidden||!navigator.onLine||document.readyState!=='complete')return true;
 if(document.activeElement?.matches('input,textarea,select,[contenteditable]'))return true;
 if([...document.querySelectorAll('video,audio')].some(e=>!e.paused&&!e.ended))return true;
 if([...document.querySelectorAll('dialog[open],[role=dialog],[aria-modal=true],#inboxComposer,#inboxCropper,#inboxCamera,#inboxLightbox,#bulkActionBar,#inboxToast,#inboxMenu,#chatMenuDropdown,#emojiPicker')].some(e=>!e.hidden&&e.getClientRects().length))return true;
 if([...document.querySelectorAll('input[type=file]')].some(e=>e.files.length))return true;
 if(page==='inbox.html'){
  if(['messageInput','searchInput','inboxComposerCaption'].some(id=>document.getElementById(id)?.value))return true;
  if(document.getElementById('sendButton')?.disabled)return true;
  try{if(typeof __replyState!=='undefined'&&__replyState||typeof pendingComposerFiles!=='undefined'&&pendingComposerFiles.length||typeof bulkSelectMode!=='undefined'&&bulkSelectMode||typeof inboxCameraStream!=='undefined'&&inboxCameraStream)return true}catch{return true}
 }
 if(['index.html','admin-login.html'].includes(page)&&document.querySelector('input:not([type=hidden])')&&[...document.querySelectorAll('input:not([type=hidden])')].some(e=>e.value))return true;
 return false;
}
function autoSafe(){
 if(changed||!['index.html','admin-login.html','dashboard.html','reports.html','inbox.html'].includes(page))return false;
 if(page==='inbox.html'){
  try{if(typeof selectedWaId!=='undefined'&&selectedWaId)return false}catch{return false}
 }
 return !location.search&&!location.hash&&!document.querySelector('[contenteditable=true]');
}
function show(msg){
 if(!notice){
  notice=document.createElement('aside');notice.setAttribute('role','status');
  notice.style.cssText='position:fixed;bottom:max(16px,env(safe-area-inset-bottom));right:12px;z-index:2147483600;box-sizing:border-box;width:min(315px,calc(100vw - 24px));border:1px solid #abc9df;border-radius:16px;background:#f6faff;color:#142a48;box-shadow:0 8px 32px #102c5430;padding:14px;font:14px/1.4 system-ui;text-align:left';
  notice.innerHTML='<strong>VBO Connect update</strong><div style="margin:5px 0 10px"></div><button type="button" style="border:0;border-radius:9px;padding:9px 15px;background:#1353ad;color:white;cursor:pointer">Update now</button> <button type="button" style="color:#163963;background:transparent;border:0;cursor:pointer;padding:9px">Later</button>';
  const [go,later]=notice.querySelectorAll('button');
  go.onclick=()=>apply(true);
  later.onclick=()=>{paused=true;notice.remove();notice=null};
  document.body.append(notice);
 }
 notice.querySelector('div').textContent=msg;
}
function ask(){
 return new Promise(resolve=>{
  const ctrl=sw.controller;
  if(!ctrl||ctrl.scriptURL!==new URL('sw.js',base).href)return resolve(null);
  const ch=new MessageChannel(),end=v=>{clearTimeout(timer);ch.port1.close();resolve(v)};
  const timer=setTimeout(()=>end(null),5000);
  ch.port1.onmessage=e=>end(e.data);
  try{ctrl.postMessage({type:'VC_RELEASE',page},[ch.port2])}catch{end(null)}
 });
}
function seen(){
 try{return sessionStorage.getItem('vc-update-attempt')===pending.version}catch{return true}
}
async function apply(manual){
 if(!pending||busy)return;
 if(blocked()){if(manual)show('Finish your draft, upload or active task first.');return}
 if(!manual&&(pending.major||paused||seen()||!autoSafe()||Date.now()-last<idle))return;
 if(manual&&!autoSafe()&&!confirm('Saved your work? Updating reloads this tab. Unsaved changes may be lost.'))return;
 busy=true;
 try{
  const ready=await ask();
  if(!ready?.ready||ready.version!==pending.version||blocked()||!manual&&(Date.now()-last<idle||!autoSafe()))return;
  try{sessionStorage.setItem('vc-update-attempt',pending.version)}catch{if(!manual)return}
  location.reload();
 }finally{busy=false}
}
async function check(force=false){
 if(!reg||checking||document.hidden||!navigator.onLine)return;
 checking=true;
 try{
  if(force||Date.now()-lastCheck>=interval){
   lastCheck=Date.now();await reg.update().catch(()=>{});
  }
  const next=await ask();
  if(!next?.ready||next.version===version){if(next?.version===version){pending=null;notice?.remove();notice=null}return}
  if(pending?.version!==next.version)paused=false;
  pending=next;
 }finally{checking=false}
}
function tick(){
 if(!pending||paused||blocked())return;
 if(pending.major||!autoSafe()||seen()){
  if(Date.now()-last>10000&&!notice)show('Version '+pending.version+' is ready. Save your work before updating.');
 }else apply(false);
}
sw.addEventListener('controllerchange',()=>check());
addEventListener('online',()=>check(true));
addEventListener('pageshow',()=>check());
document.addEventListener('visibilitychange',()=>{if(!document.hidden){touch();check()}});
sw.register('sw.js',{scope:'./',updateViaCache:'none'}).then(r=>{
 reg=r;lastCheck=Date.now();check(Boolean(r.active&&!r.installing));setInterval(()=>check(),interval);setInterval(tick,5000);
}).catch(()=>{});
})();
