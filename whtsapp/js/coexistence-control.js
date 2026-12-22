(()=>{'use strict';
const host=document.getElementById('coexPilotStatus');if(!host)return;
const panel=document.createElement('div');panel.style.cssText='margin-top:16px;padding:12px;border:1px solid #d9e3e6;border-radius:8px;display:grid;gap:10px;';
const title=document.createElement('strong');title.textContent='API sending control — Organiser pilot';panel.append(title);
const state=document.createElement('div');state.setAttribute('role','status');state.textContent='Checking approval…';panel.append(state);
const label=document.createElement('label');const check=document.createElement('input');check.type='checkbox';label.append(check,document.createTextNode(' I verified Meta prepaid funds, no credit line and no automatic recharge or saved payment method.'));panel.append(label);
const buttons=document.createElement('div');buttons.style.cssText='display:flex;gap:8px;flex-wrap:wrap';panel.append(buttons);
function button(text){const b=document.createElement('button');b.type='button';b.className='refresh-button';b.textContent=text;buttons.append(b);return b;}
const on=button('Enable (until revoked)'),off=button('Disable sending'),refresh=button('Refresh status');host.insertAdjacentElement('afterend',panel);
let busy=false,canEnable=false;
function sync(){on.disabled=busy||!canEnable||!check.checked;off.disabled=busy;refresh.disabled=busy;check.disabled=busy;}
async function api(body){const token=localStorage.getItem('vbonotif_admin_token');if(!token)throw Error('Admin login required');const headers={Authorization:'Bearer '+token};if(body)headers['Content-Type']='application/json';const r=await fetch('https://app4.vbo.co.in/api/v1/whatsapp/coexistence/admin/sending',{method:body?'POST':'GET',headers,body:body?JSON.stringify(body):undefined,cache:'no-store',credentials:'omit',redirect:'error'});if(!r.ok)throw Error('Request rejected (HTTP '+r.status+')');return r.json();}
function show(s){canEnable=s.connection_state==='linked'&&s.wallet_enforced===true;const expiry=s.prepaid_approval_valid===true?(s.approval_expires_at?new Date(s.approval_expires_at*1000).toLocaleString():'Until revoked'):'Not approved';state.textContent='Binding: '+s.connection_state+' | Sending gate: '+(s.sending_enabled?'Open (per-message checks apply)':'Locked')+' | Manual approval: '+expiry+'. No automatic Meta billing verification.';}
async function run(body){if(busy)return;busy=true;sync();try{show(await api(body));}catch(e){canEnable=false;state.textContent=e.message+'; refresh to verify current state. Do not assume sending is enabled or disabled.';}finally{if(body)check.checked=false;busy=false;sync();}}
check.addEventListener('change',sync);on.addEventListener('click',()=>{if(check.checked&&canEnable&&window.confirm('Enable Organiser Inbox text sending until manually disabled?'))void run({enabled:true,prepaid_confirmed:true});});off.addEventListener('click',()=>{if(window.confirm('Disable new API sends? Already submitted messages may finish.'))void run({enabled:false});});refresh.addEventListener('click',()=>void run());sync();void run();
})();
