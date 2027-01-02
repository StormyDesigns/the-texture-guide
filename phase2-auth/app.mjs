import {DEV_CONFIG as config} from './config.mjs';
import {assertDevConfig,createAccountController,friendlyError,normalizeEmail,validEmail,validOtp} from './auth-core.mjs';
import {installKeyboardVisibility} from './keyboard-viewport.mjs';
const $=id=>document.getElementById(id);
const refreshKeyboardVisibility=installKeyboardVisibility();
let client, controller, currentAccount, email='', resendAt=0, busy=false, timer, generation=0;
function show(id, text='', kind='info') {
  for (const el of document.querySelectorAll('section')) el.hidden=el.id!==id;
  message(text,kind);
  $(id).querySelector('h1')?.focus();
}
function message(value, kind='info'){
  $('status').textContent=value;
  $('status').dataset.kind=kind;
  $('support-link').hidden=!value.toLowerCase().includes('contact support');
  // Status copy may change the input's position while the keyboard is open.
  refreshKeyboardVisibility();
}
function invalid(field,text){field.setAttribute('aria-invalid','true');message(text,'error');field.focus();}
function resetValidation(){for(const field of document.querySelectorAll('[aria-invalid]'))field.removeAttribute('aria-invalid');}
function setBusy(value){busy=value; for(const el of document.querySelectorAll('button')) el.disabled=value;syncButtons();}
function syncButtons(){
  $('google').disabled=busy||!config.googleEnabled;
  $('send').disabled=busy||!config.emailEnabled;
  const remaining=Math.max(0,Math.ceil((resendAt-Date.now())/1000));
  $('resend').disabled=busy||remaining>0||!config.emailEnabled;
  $('resend').textContent=remaining?'Resend code in '+remaining+'s':'Resend code';
}
async function run(operation,fn){
  if(busy)return;
  const token=generation;
  setBusy(true);message('');
  try{await fn()}catch(error){if(token===generation){
    const copy=friendlyError(error,operation);
    if(['account_after_verify','account_load','session'].includes(error?.stage)) {
      if(error.stage==='account_after_verify')$('code').value='';
      show('failure',copy,'error');
    } else message(copy,'error');
  }}
  finally{setBusy(false)}
}
function route(account, newProfile=false){
  currentAccount=account;
  if(!account.profile?.first_name||!account.profile?.last_name){
    $('first').value=account.profile?.first_name||'';$('last').value=account.profile?.last_name||'';$('marketing').checked=false;show('profile');return;
  }
  if(!account.roles.includes('client')||!account.preferencesReady){
    $('activate-copy').textContent=account.roles.includes('client')?'Your profile is saved. Continue to finish setting up your account preferences.':'Your existing account works here too. Add client access without changing your stylist permissions.';
    show('activate');return;
  }
  $('greeting').textContent='Welcome, '+account.profile.first_name;
  $('account-email').textContent=account.user.email;
  $('account-roles').textContent=account.roles.map(r=>({client:'Client',stylist:'Stylist',platform_admin:'Platform admin'})[r]||'').filter(Boolean).join(', ');
  show(newProfile?'hair':'done');
}
async function restore(){
  const token=++generation;show('loading');
  try{
    const {data,error}=await client.auth.getSession();
    if(token!==generation)return;
    if(error)throw error;
    if(!data.session){currentAccount=null;show('start');return;}
    const account=await controller.account();
    if(token===generation)route(account);
  }catch(error){
    currentAccount=null;
    if(token===generation)show('failure',friendlyError(error,'account_load'),'error');
  }
}
async function signOut(scope){
  await run('signout',async()=>{
    await controller.signOut(scope); ++generation;
    currentAccount=null;email='';$('code').value='';$('email').value='';$('first').value='';$('last').value='';show('start');
  });
}
function start(){
  assertDevConfig(config,location.origin);
  if(!window.supabase?.createClient)throw Error('SDK unavailable.');
  client=window.supabase.createClient(config.url,config.publishableKey,{
    auth:{flowType:'pkce',persistSession:true,autoRefreshToken:true,detectSessionInUrl:true,storage:sessionStorage,storageKey:'tg-dev-auth-v1'}
  });
  controller=createAccountController(client,config);
  // SDK handles PKCE code exchange; reject arbitrary redirects. Render only after getUser + RLS.
  $('setup-note').textContent=(!config.emailEnabled||!config.googleEnabled)?'Sign-in methods are enabled after their development provider setup is verified.':'Use the same verified email for either login method.';
  $('code').maxLength=config.otpLength;$('code').pattern='[0-9]{'+config.otpLength+'}';
  $('email-form').onsubmit=e=>{e.preventDefault();const candidate=normalizeEmail($('email').value);resetValidation();if(!validEmail(candidate)){invalid($('email'),'Enter a valid email address, like name@example.com.');return;}run('send',async()=>{email=await controller.sendCode(candidate);resendAt=Date.now()+config.resendSeconds*1000;$('destination').textContent=email;$('code').value='';show('verify');$('code').focus();})};
  $('verify-form').onsubmit=e=>{e.preventDefault();const code=$('code').value.trim();resetValidation();if(!validOtp(code,config.otpLength)){invalid($('code'),'Enter the six-digit verification code we sent to your email.');return;}run('verify',async()=>{const account=await controller.verifyCode(email,code);$('code').value='';route(account);})};
  $('resend').onclick=()=>{if(Date.now()<resendAt||!email)return;run('send',async()=>{await controller.sendCode(email);resendAt=Date.now()+config.resendSeconds*1000;$('code').value='';message('A new code was requested. Check your inbox or spam folder. Use only the most recent code.');})};
  $('change-email').onclick=()=>{if(!busy){email='';$('code').value='';show('start');}};
  $('google').onclick=()=>run('google',()=>controller.startGoogle(location.origin+'/phase2-auth/'));
  $('profile-form').onsubmit=e=>{
    e.preventDefault();resetValidation();
    for(const [id,label] of [['first','first name'],['last','last name']]){
      const value=$(id).value.trim();
      if(!value){invalid($(id),'Enter your '+label+' to continue.');return;}
      if(value.length>80){invalid($(id),'Keep your '+label+' to 80 characters or fewer.');return;}
    }
    run('profile',async()=>route(await controller.completeProfile($('first').value,$('last').value,$('marketing').checked),true));
  };
  $('activate-button').onclick=()=>run('profile',async()=>route(await controller.activateClient()));
  $('continue-hair').onclick=()=>currentAccount&&show('hair-preview');
  $('skip').onclick=()=>currentAccount&&route(currentAccount);
  $('hair-preview-back').onclick=()=>currentAccount&&route(currentAccount);
  $('open-hair').onclick=()=>currentAccount&&route(currentAccount,true);
  for(const button of document.querySelectorAll('[data-signout]'))button.onclick=()=>signOut('local');
  $('global-signout').onclick=()=>{if(confirm('Sign out of all devices?'))signOut('global');};
  $('retry').onclick=restore;
  client.auth.onAuthStateChange((event)=>{
    // No awaited SDK calls within the auth callback. Clear stale private UI on session loss.
    if(event==='SIGNED_OUT'){++generation;currentAccount=null;email='';for(const id of ['code','email','first','last'])$(id).value='';$('account-email').textContent='';$('account-roles').textContent='';show('start');}
  });
  const oauthError=new URLSearchParams(location.search).get('error')||new URLSearchParams(location.hash.slice(1)).get('error');
  if(oauthError){history.replaceState(null,'',location.pathname);show('start','Google sign-in was canceled or unavailable. Try Google again or continue with email.','error');}
  else restore();
  syncButtons();timer=setInterval(syncButtons,1000);
  window.addEventListener('pagehide',()=>clearInterval(timer),{once:true});
}
try{start()}catch{show('failure','This development preview could not load. Select Try again to reload it, or contact support.','error');$('retry').onclick=()=>location.reload();for(const b of document.querySelectorAll('[data-signout]'))b.hidden=true;}
