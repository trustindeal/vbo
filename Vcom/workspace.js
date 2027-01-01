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
  el("desk").replaceChildren();el("desk").hidden=next!=="active";document.querySelector(".card").hidden=next==="active";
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
  if(r.uid){render('active');await showDesk();}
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
const desk=el('desk');
function add(parent,tag,text,cls){
  const n=document.createElement(tag);n.textContent=text||'';if(cls)n.className=cls;parent.append(n);return n;
}
function alertDesk(text){
  if(el('notice'))el('notice').textContent=text;
  else el('message').textContent=text;
}
let working=false;
async function task(fn){
  if(working)return;working=true;desk.setAttribute('aria-busy','true');
  try{await fn()}catch(e){alertDesk(e.name==='Error'?e.message:'Connection interrupted. Refresh before retrying.')}
  finally{working=false;desk.removeAttribute('aria-busy')}
}
function btn(parent,label,fn,cls='soft'){
  const b=add(parent,'button',label,cls);b.type='button';b.onclick=()=>task(fn);return b;
}
async function org(action,data={}){
  const r=await fetch('https://app5.vbo.co.in/org/'+action,{method:'POST',credentials:'include',redirect:'error',cache:'no-store',headers:{'Content-Type':'application/json','X-VCOM':'1'},body:JSON.stringify(data),signal:AbortSignal.timeout(15000)});
  if(r.status===401){render('login','Session expired. Please sign in.');throw Error('Session expired. Please sign in.')}
  const d=await r.json();if(!r.ok)throw Error(d.message||'Refresh to try again.');return d;
}
function shell(title,sub,home=false){
  document.title=title+' | V COM';desk.replaceChildren();
  const top=add(desk,'div','','row');
  btn(top,home?'Refresh':'← All organisations',()=>showDesk(),'plain');
  btn(top,'Sign out',async()=>{await api('logout');render('login','Signed out.');document.title='Sign in | V COM'},'plain');
  const hero=add(desk,'header');
  add(hero,'small','V COM   /   WORKSPACES');add(hero,'h1',title);add(hero,'p',sub);
  const note=add(desk,'p','','note');note.id='notice';note.setAttribute('role','status');
  return add(desk,'div','','inside');
}
function entry(root,label,placeholder,submit,fn,tel=false){
  const form=add(root,'form');const l=add(form,'label',label);
  const input=add(l,'input');input.placeholder=placeholder;input.type=tel?'tel':'text';input.required=true;input.maxLength=tel?18:100;
  add(form,'button',submit,'primary').type='submit';
  form.onsubmit=e=>{e.preventDefault();task(()=>fn(input.value.trim()))};
}
async function showDesk(msg=''){
  const box=shell('Your organisations','Open a workspace or get started with a new one.',true);
  const choices=add(box,'div','','choices');
  const data=await org('list');
  btn(choices,'＋ Create organisation',()=>{
    const b=shell('Create organisation','You’ll be the owner and can invite team members.');
    entry(b,'Organisation name','Business or practice name','Create organisation',async name=>{
      const d=await org('create',{name});await openOrg(d.org,d.message);
    });
  },'primary');
  btn(choices,'Join organisation'+(data.invites.length?' ('+data.invites.length+')':''),()=>invitations());
  if(data.orgs.length){
    add(box,'h2','My workspaces');
    for(const o of data.orgs){
      const row=add(box,'div','','row line');const t=add(row,'div');
      add(t,'strong',o.name);add(t,'small',o.role);btn(row,'Open →',()=>openOrg(o.id));
    }
  }else add(box,'p','No organisations yet. Create your own or check your invitations.','hint');
  alertDesk(msg);
}
async function invitations(){
  const box=shell('Join organisation','Only accept invitations from owners you recognise.');
  const data=await org('list');
  if(!data.invites.length)add(box,'p','No pending invitations. Ask the owner to invite your registered mobile number.','hint');
  for(const i of data.invites){
    const row=add(box,'div','','row line');const t=add(row,'div');
    add(t,'strong',i.name);add(t,'small','Owner •••• '+i.owner+' · Expires '+dateOf(i.expires));
    const buttons=add(row,'div','','choices');
    btn(buttons,'Decline',async()=>{if(confirm('Decline this invitation?'))await showDesk((await org('decline',{item:i.item})).message)});
    btn(buttons,'Join',async()=>{const d=await org('accept',{item:i.item});await openOrg(d.org,d.message)},'primary');
  }
}
const dateOf=t=>new Date(t*1000).toLocaleDateString('en-IN',{day:'numeric',month:'short',year:'numeric'});
async function openOrg(id,msg=''){
  const d=await org('open',{org:id});
  const b=shell(d.name,'Your role · '+d.role);
  if(d.role==='Owner'){
    add(b,'h2','Invite a member');add(b,'p','Invitations appear in V COM for 7 days. Share the sign-in link yourself.','hint');
    entry(b,'Member’s WhatsApp mobile number','10-digit mobile number','Create invitation',async phone=>{
      if(!confirm('Invite '+phone+' to '+d.name+' as a member?'))return;
      const result=await org('invite',{org:id,phone});await openOrg(id,result.message);
    },true);
    add(b,'h2','Members & invitations');
    const me=add(b,'div','','row line');add(me,'strong','You');add(me,'small','Owner');
    for(const u of d.people){
      const row=add(b,'div','','row line');const cell=add(row,'div');
      add(cell,'strong','Mobile ending '+u.last4);add(cell,'small',u.joined?'Member':'Pending · Expires '+dateOf(u.expires));
      const label=u.joined?'Remove member':'Cancel invite';
      btn(row,label,async()=>{
        if(!confirm(label+' for •••• '+u.last4+'?'))return;
        const result=await org('revoke',{org:id,item:u.item});await openOrg(id,result.message);
      },'danger');
    }
  }else{
    add(b,'h2','Membership active');add(b,'p','You have joined this workspace. The owner manages invitations and access.','hint');
  }
  alertDesk(msg);
}
window.addEventListener('pageshow',e=>{if(e.persisted)start()});
start();
