'use strict';
const el=id=>document.getElementById(id);
let timer,busy=false;
function show(state,status,title,message){
 document.body.dataset.state=state;
 el('status').textContent=status;
 el('heading').textContent=title;
 el('message').textContent=message;
 el('fields').hidden=state==='error';
 el('retry').hidden=state!=='error';
}
async function check(){
 if(busy)return;
 busy=true;
 clearTimeout(timer);
 el('retry').disabled=true;
 el('retry').textContent='Checking…';
 const controller=new AbortController();
 const timeout=setTimeout(()=>controller.abort(),7000);
 try{
  const response=await fetch('https://app5.vbo.co.in/health',{signal:controller.signal,cache:'no-store',credentials:'omit',redirect:'error'});
  if(!response.ok)throw Error();
  const data=await response.json();
  if(data.service!=='V COM'||data.status!=='online')throw Error();
  show('online','Server online','Sign in',data.auth_ready===true?'Sign-in is not enabled on this page yet.':'Sign-in is not available yet.');
 }catch{
  show('error',navigator.onLine?'Connection unavailable':'You’re offline','Can’t reach V COM','Check your connection or try again shortly. We’ll reconnect automatically.');
 }finally{
  clearTimeout(timeout);
  busy=false;
  el('retry').disabled=false;
  el('retry').textContent='Try again';
  timer=setTimeout(check,document.body.dataset.state==='error'?15000:60000);
 }
}
el('retry').onclick=check;
window.addEventListener('online',check);
window.addEventListener('offline',check);
check();
