(() => {
  'use strict';
  const base='https://app4.vbo.co.in/api/v1/whatsapp/coexistence/admin/';
  const tenant='organiser', appId='1907313393632104', configId='1963017212000877';
  const msg=document.getElementById('coexPilotStatus'), prepare=document.getElementById('coexPilotPrepare'), launch=document.getElementById('coexPilotLaunch');
  if(!msg||!prepare||!launch) return;
  let state=null, code=null, session=null, inFlight=false, sdkReady=false, busy=false, launched=false, timer=null;
  const say=t=>{msg.textContent=t;};
  async function api(path,body){
    const token=localStorage.getItem('vbonotif_admin_token');
    if(!token) throw Error('Admin login required');
    const headers={'Authorization':'Bearer '+token};
    if(body!==undefined) headers['Content-Type']='application/json';
    const r=await fetch(base+path,{method:body===undefined?'GET':'POST',headers,body:body===undefined?undefined:JSON.stringify(body),cache:'no-store',credentials:'omit',redirect:'error'});
    if(!r.ok) throw Error('Request rejected');
    return r.json();
  }
  function reset(){ state=code=session=null; launched=false; launch.disabled=true; clearTimeout(timer); }
  function loadSDK(){
    if(window.FB){window.FB.init({appId,version:'v27.0',xfbml:false,autoLogAppEvents:false});sdkReady=true;return Promise.resolve();}
    return new Promise((resolve,reject)=>{
      window.fbAsyncInit=()=>{try{window.FB.init({appId,version:'v27.0',xfbml:false,autoLogAppEvents:false});sdkReady=true;resolve();}catch(e){reject(e);}};
      const s=document.createElement('script'); s.async=true;s.src='https://connect.facebook.net/en_US/sdk.js';s.onerror=reject;document.head.append(s);
      setTimeout(()=>{if(!sdkReady)reject(Error('SDK timeout'));},15000);
    });
  }
  async function finish(){
    if(!state||!code||!session||inFlight||!launched)return;
    inFlight=true;prepare.disabled=true;const payload={tenant,state,code,session};reset();
    try{const result=await api('complete',payload); if(result.sending_enabled!==false)throw Error('Unexpected state');say('Assets verified. Receive-only. Webhook subscription and billing review are pending.');}
    catch(e){say('Verification failed. Do not retry blindly; check Meta state with administrator.');}
    finally{inFlight=false;busy=false;prepare.disabled=false;}
  }
  window.addEventListener('message',event=>{
    if(!launched||!state||!['https://www.facebook.com','https://web.facebook.com'].includes(event.origin))return;
    let data;try{data=typeof event.data==='string'?JSON.parse(event.data):event.data;}catch(e){return;}
    if(!data||data.type!=='WA_EMBEDDED_SIGNUP')return;
    if(data.event==='FINISH_WHATSAPP_BUSINESS_APP_ONBOARDING'&&data.data){session=data;void finish();}
    else if(['CANCEL','ERROR','FINISH'].includes(data.event)){reset();busy=false;prepare.disabled=false;say('Signup cancelled or unexpected mode. Review Meta state before retrying.');}
  });
  prepare.addEventListener('click',async()=>{
    if(busy||inFlight)return;busy=true;prepare.disabled=true;reset();
    try{const status=await api('status');if(status.bound){say('Coexistence binding: '+status.connection_state+'. Sending gate: '+(status.sending_enabled?'open (per-message checks apply)':'locked')+'. Do not reconnect.');return;}if(!status.ready||status.sending_enabled!==false){say('Pilot unavailable. Review with administrator.');return;}
      if(!sdkReady)await loadSDK();const r=await api('start',{tenant});if(r.app_id!==appId||r.config_id!==configId||r.sending_enabled!==false||typeof r.state!=='string')throw Error('Invalid configuration');
      state=r.state;launch.disabled=false;say('Ready. Launch only if instructed by administrator.');
    }catch(e){say('Pilot unavailable. No signup launched.');}finally{busy=false;prepare.disabled=false;}
  });
  launch.addEventListener('click',()=>{
    if(!sdkReady||!state||busy||inFlight||launched)return;
    launched=true;busy=true;prepare.disabled=true;launch.disabled=true;
    timer=setTimeout(()=>{reset();busy=false;prepare.disabled=false;say('Session expired. Check Meta state before retrying.');},14*60*1000);
    try{window.FB.login(r=>{if(!launched)return;const c=r&&r.authResponse&&r.authResponse.code;if(typeof c==='string'&&c){code=c;void finish();}else{reset();busy=false;prepare.disabled=false;say('No authorization code received. Check Meta state.');}},{config_id:configId,response_type:'code',override_default_response_type:true,extras:{version:'v4',featureType:'whatsapp_business_app_onboarding',sessionInfoVersion:'3'}});}
    catch(e){reset();busy=false;prepare.disabled=false;say('Unable to launch signup.');}
  });
})();
