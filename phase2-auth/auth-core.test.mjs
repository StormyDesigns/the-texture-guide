import test from 'node:test';
import assert from 'node:assert/strict';
import {assertDevConfig,createAccountController,normalizeEmail,validEmail,validOtp,friendlyError,EXPECTED_URL} from './auth-core.mjs';
const config={url:EXPECTED_URL,publishableKey:'sb_publishable_example',allowedOrigins:['http://localhost:4173'],emailEnabled:true,googleEnabled:true,otpLength:6};
const user={id:'verified-user',email:'client@example.invalid',email_confirmed_at:'2027-01-01',is_anonymous:false};
function fake({identity=user,profile=null,roles=[],preferences=null,fail='' }={}){
 const writes=[],calls=[];
 const state={profile,roles:[...roles],preferences};
 const result=(data,error=null)=>({data,error});
 const client={
  auth:{
   getUser:async()=>result({user:identity}),
   signInWithOtp:async args=>{calls.push(['otp',args]);return result({});},
   verifyOtp:async args=>{calls.push(['verify',args]);return result({},fail==='verify'?{code:'otp_expired'}:null);},
   signInWithOAuth:async args=>{calls.push(['oauth',args]);return result({});},
   signOut:async args=>{calls.push(['signout',args]);return result({});}
  },
  from(table){
   return {
    select(){return {eq(key,id){assert.equal(key,'user_id');assert.equal(id,identity.id);return table==='user_profiles'?{maybeSingle:async()=>result(state.profile)}:table==='notification_preferences'?{maybeSingle:async()=>result(state.preferences)}:Promise.resolve(result(state.roles.map(role=>({role}))))}}},
    update(row){return {eq:async(key,id)=>{assert.equal(table,'user_profiles');assert.equal(key,'user_id');assert.equal(id,identity.id);assert.deepEqual(Object.keys(row).sort(),['first_name','last_name']);writes.push({table,row,operation:'update'});if(fail==='profile_update')return result(null,{code:'test_failure'});if(state.profile)state.profile={...state.profile,...row};return result(null);}}},
    async upsert(row,opts){
     assert.equal(row.user_id,identity.id);
     writes.push({table,row,opts});
     if(fail===table)return result(null,{code:'test_failure'});
     if(table==='user_profiles'&&(!opts.ignoreDuplicates||!state.profile))state.profile=row;
     if(table==='user_roles'&&!state.roles.includes(row.role))state.roles.push(row.role);
     if(table==='notification_preferences'&&state.preferences===null)state.preferences=row;
     return result(null);
    }
   };
  }
 };
 return {controller:createAccountController(client,config),writes,calls,state,client};
}
test('only approved development origin, publishable key and project',()=>{
 assert.doesNotThrow(()=>assertDevConfig(config,'http://localhost:4173'));
 assert.throws(()=>assertDevConfig({...config,url:'https://prod.supabase.co'},'http://localhost:4173'));
 assert.throws(()=>assertDevConfig({...config,publishableKey:'sb_secret_x'},'http://localhost:4173'));
 assert.throws(()=>assertDevConfig(config,'https://thetextureguide.com'));
});
test('normalizes email and validates OTP format with leading zeros',()=>{
 assert.equal(normalizeEmail(' TEST@EXAMPLE.COM '),'test@example.com');
 assert.equal(validEmail('not-an-email'),false);
 assert.equal(validOtp('001234',6),true);
 assert.equal(validOtp('123abc',6),false);
});
test('combined registration/login without checking email existence',async()=>{
 const f=fake();await f.controller.sendCode(' CLIENT@Example.Invalid ');
 assert.deepEqual(f.calls[0],['otp',{email:'client@example.invalid',options:{shouldCreateUser:true}}]);
 assert.equal(f.writes.length,0);
});
test('provider flags block network calls before setup',async()=>{
 const f=fake();const off=createAccountController(f.client,{...config,emailEnabled:false,googleEnabled:false});
 await assert.rejects(off.sendCode(user.email));await assert.rejects(off.verifyCode(user.email,'123456'));await assert.rejects(off.startGoogle('http://localhost:4173/phase2-auth/'));
 assert.equal(f.calls.length,0);
});
test('verification failures do not load or write account',async()=>{
 const f=fake({fail:'verify'});await assert.rejects(f.controller.verifyCode(user.email,'123456'));assert.equal(f.writes.length,0);
});
test('invalid, anonymous and unverified identities cannot write profiles',async()=>{
 for(const identity of [null,{...user,is_anonymous:true},{...user,email_confirmed_at:null}]){
 const f=fake({identity});await assert.rejects(f.controller.completeProfile('A','B',false));assert.equal(f.writes.length,0);
 }
});
test('new user, retry is idempotent, default no marketing or SMS',async()=>{
 const f=fake();const a=await f.controller.completeProfile(' Ava ',' Client ',false);
 assert.deepEqual(a.roles,['client']);assert.equal(a.profile.first_name,'Ava');
 await f.controller.completeProfile('Ava','Client',true);
 assert.deepEqual(f.state.roles,['client']);assert.equal(f.state.preferences.marketing_email,false);assert.ok(!('appointment_sms' in f.state.preferences));
});
test('stylist adds client role without losing stylist or existing preferences',async()=>{
 const f=fake({profile:{first_name:'A',last_name:'B'},roles:['stylist'],preferences:{marketing_email:true}});
 const a=await f.controller.activateClient();assert.deepEqual(a.roles,['stylist','client']);
 assert.deepEqual(f.state.preferences,{marketing_email:true});assert.ok(f.writes.every(x=>x.row.role!=='platform_admin'));
});
test('failed profile write cannot subsequently grant role',async()=>{
 const f=fake({fail:'user_profiles'});await assert.rejects(f.controller.completeProfile('A','B',false));assert.equal(f.writes.length,1);
});
test('Google allows exact callback only and uses Google provider',async()=>{
 const f=fake();await assert.rejects(f.controller.startGoogle('https://evil.example/phase2-auth/'));
 await assert.rejects(f.controller.startGoogle('http://localhost:4173/phase2-auth/?next=https://evil.example'));
 await f.controller.startGoogle('http://localhost:4173/phase2-auth/');assert.equal(f.calls[0][1].provider,'google');
});
test('sign out local and global; rejects unexpected scope',async()=>{
 const f=fake();await f.controller.signOut();await f.controller.signOut('global');await assert.rejects(f.controller.signOut('others'));assert.deepEqual(f.calls.map(x=>x[1].scope),['local','global']);
});
test('safe error text never leaks backend error or email enumeration details',()=>{
 assert.match(friendlyError({status:429},'send'),/wait/i);
 assert.match(friendlyError({code:'otp_expired'},'verify'),/expired/);
 assert.doesNotMatch(friendlyError({message:'user not found: secret@example.com'},'send'),/secret|not found/);
});

test('profile writes never merge-update the immutable user ID',async()=>{
 const f=fake();await f.controller.completeProfile('Ava','Client',false);
 assert.equal(f.writes[0].opts.ignoreDuplicates,true);assert.deepEqual(f.writes[1].row,{first_name:'Ava',last_name:'Client'});
 await f.controller.completeProfile('Ava','Updated',false);assert.equal(f.state.profile.last_name,'Updated');assert.equal(f.state.profile.user_id,user.id);
});
test('failed name update never grants a client role',async()=>{
 const f=fake({fail:'profile_update'});await assert.rejects(f.controller.completeProfile('A','B',false));assert.equal(f.state.roles.length,0);assert.equal(f.state.preferences,null);
});

test('specific actionable errors, without revealing backend details or account existence',()=>{
 const cases=[
   [{code:'42501',stage:'profile_update',message:'private table name'},'profile',/email is verified.*sav.*Continue/i],
   [{code:'otp_expired'},'verify',/incorrect or has expired.*six-digit code.*Resend code/i],
   [{status:429},'send',/wait a few minutes/i],
   [{name:'TypeError',stage:'profile_update'},'profile',/connection.*try again/i],
   [{stage:'preferences'},'profile',/notification preferences.*Continue/i],
   [{stage:'client_role'},'profile',/client account.*Continue/i],
   [{code:'session_not_found'},'profile',/sign out and sign in again/i],
   [{stage:'account_after_verify'},'verify',/code was accepted.*Try again/i],
   [{code:'provider_disabled'},'google',/continue with email/i],
 ];
 for(const [err,op,expected] of cases){const copy=friendlyError(err,op);assert.match(copy,expected);assert.doesNotMatch(copy,/42501|private table name|user_id/);}
});
test('partial notification preference failure remains recoverable and is tagged',async()=>{
 const f=fake({fail:'notification_preferences'});
 await assert.rejects(f.controller.completeProfile('Ava','Client',false),err=>err.stage==='preferences');
 const a=await f.controller.account();assert.equal(a.preferencesReady,false);assert.deepEqual(a.roles,['client']);
});
test('failed profile update is tagged instead of surfacing database details',async()=>{
 const f=fake({fail:'profile_update'});await assert.rejects(f.controller.completeProfile('A','B',false),err=>err.stage==='profile_update'&&err.code==='test_failure'&&!err.message);
});

test('OAuth rejects noncanonical callback URLs before provider calls', async()=>{
 const f=fake();
 for (const url of [
  'https://localhost:4173/phase2-auth/', 'http://localhost:4174/phase2-auth/',
  'http://localhost:4173/phase2-auth', 'http://localhost:4173/phase2-auth/#fragment',
  'http://localhost:4173/phase2-auth/?', 'http://localhost:4173/phase2-auth/#',
  'http://user:pass@localhost:4173/phase2-auth/',
  'http://localhost:4173/other/../phase2-auth/', 'http://localhost:4173/phase2-auth/ ',
  'http://localhost:4173.evil.example/phase2-auth/', null
 ]) await assert.rejects(f.controller.startGoogle(url), /Unapproved redirect/);
 assert.equal(f.calls.length,0);
 const previewOrigin='https://texture-guide-development.stormyjackson20.chatgpt.site';
 const hosted=createAccountController(f.client,{...config,allowedOrigins:[previewOrigin]});
 await hosted.startGoogle(previewOrigin+'/phase2-auth/');
 assert.deepEqual(f.calls[0],['oauth',{provider:'google',options:{redirectTo:previewOrigin+'/phase2-auth/'}}]);
});
test('malformed email and code never reach authentication provider',async()=>{
 const f=fake();
 for (const email of ['','missing-at','a@','a b@example.com']) await assert.rejects(f.controller.sendCode(email));
 for (const code of ['','12345','1234567','12345a',123456]) await assert.rejects(f.controller.verifyCode(user.email,code));
 assert.equal(f.calls.length,0);
 assert.equal(f.writes.length,0);
});
test('canceled OAuth and stale sessions provide recovery without backend disclosure',()=>{
 assert.match(friendlyError({code:'access_denied',message:'private provider data'},'google'),/canceled.*email/i);
 assert.match(friendlyError({code:'refresh_token_already_used'},'session'),/sign out and sign in again/i);
 assert.doesNotMatch(friendlyError({code:'access_denied',message:'private provider data'},'google'),/private/);
});
