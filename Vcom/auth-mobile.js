'use strict';
const el=id=>document.getElementById(id);
let mode='login',challenge='',busy=false,timer;
const base='https://app5.vbo.co.in/auth/';
async function api(path,data={}){
  const r=await fetch(base+path,{method:'POST',credentials:'include',redirect:'error',cache:'no-store',
    headers:{'Content-Type':'application/json','X-VCOM':'1'},body:JSON.stringify(data),signal:AbortSignal.timeout(20000)});
  const result=await r.json();
  if(!r.ok) throw new Error(result.message||'Request failed. Try again.');
  return result;
}
function link(text,handler){
  const b=document.createElement('button');b.type='button';b.textContent=text;
  b.onclick=()=>{if(!busy)handler()};el('links').append(b);return b;
}
function render(next,msg=''){
  clearInterval(timer);mode=next;challenge='';
  const login=mode==='login',active=mode==='active',offline=mode==='offline';
  document.body.dataset.state=offline?'error':'online';
  el('status').textContent=offline?'Unavailable':active?'Signed in':'Server online';
  el('fields').hidden=offline||active;
  el('heading').textContent=({login:'Sign in',register:'Create account',reset:'Reset password',active:'Welcome to V COM',offline:'Connection unavailable'})[mode];
  el('links').replaceChildren();el('message').textContent=msg;
  el('password').value=el('code').value='';
  if(offline){link('Try again',start);return}
  if(active){link('Sign out',()=>run(async()=>{await api('logout');render('login','Signed out.')}));return}
  el('phone').readOnly=false;
  el('pass').hidden=!login;el('verify').hidden=true;
  el('phoneLabel').textContent=login?'Registered mobile number (+91)':'WhatsApp mobile number (+91)';
  el('phone').autocomplete=login?'username':'tel-national';
  el('password').required=login;el('password').minLength=login?1:15;
  el('password').autocomplete=login?'current-password':'new-password';
  el('passlabel').textContent=login?'Password':'New password · 15+ characters';
  el('code').required=false;el('go').textContent=login?'Sign in':'Send WhatsApp code';
  if(login){link('Create account',()=>render('register'));link('Forgot password?',()=>render('reset'))}
  else {link('Back to sign in',()=>render('login'));el('message').textContent='Request a code on your WhatsApp number.'}
}
async function run(fn){
  if(busy)return;
  busy=true;el('go').disabled=true;
  try{await fn()}catch(e){el('message').textContent=e instanceof TypeError||e.name==='TimeoutError'?'Could not confirm the request. Check your connection.':e.message}
  finally{busy=false;el('go').disabled=false}
}
async function sendCode(){
  const phone=el('phone').value;el('phone').readOnly=true;
  let r;
  try{r=await api(mode+'-code',{phone})}catch(e){if(!challenge)el('phone').readOnly=false;throw e}
  challenge=r.challenge;el('message').textContent=r.message;
  el('verify').hidden=el('pass').hidden=false;
  el('code').required=el('password').required=true;el('code').value='';el('code').focus();
  el('go').textContent=mode==='reset'?'Reset password':'Create account';
  el('links').replaceChildren();link('Start over',()=>render(mode));
  const b=link('Resend code',()=>run(sendCode));b.disabled=true;
  let seconds=60;clearInterval(timer);
  timer=setInterval(()=>{seconds--;b.textContent=seconds?'Resend in '+seconds+'s':'Resend code';if(!seconds){clearInterval(timer);b.disabled=false}},1000);
}
async function session(){
  const r=await api('session');
  if(r.uid)render('active','You are signed in.');
  else render('login');
  return r.uid;
}
async function start(){try{await session()}catch{render('offline','Unable to reach the sign-in service.')}}
el('fields').onsubmit=e=>{
  e.preventDefault();
  run(async()=>{
    const password=el('password').value;
    const phone=el('phone').value.trim().replace(/[ \t-]/g,'');
    if(!/^(?:\+?91)?[6-9][0-9]{9}$/.test(phone)){
      el('message').textContent='Enter a valid 10-digit mobile number.';el('phone').focus();return;
    }
    el('phone').value=phone.slice(-10);
    if(mode==='login'){
      await api('login',{phone:el('phone').value,password});
      if(!await session())el('message').textContent='Allow cookies for V COM and try again.';
    }else if(!challenge)await sendCode();
    else{
      const r=await api(mode,{challenge,phone:el('phone').value,code:el('code').value,password});
      render('login',mode==='reset'?'Password updated. Sign in with your new password.':'Account created. Sign in with your mobile number and password.');
    }
  });
};
start();
