import test from 'node:test';
import assert from 'node:assert/strict';
import {focusedInputLayout,installKeyboardVisibility} from './keyboard-viewport.mjs';

test('obscured iOS field clears the accessory bar and keyboard, with bottom scroll space',()=>{
  assert.deepEqual(focusedInputLayout({fieldTop:540,fieldBottom:586,labelTop:514,viewportHeight:490,layoutHeight:844}),{scroll:160,padding:418});
});
test('already visible field does not move',()=>{
  assert.deepEqual(focusedInputLayout({fieldTop:230,fieldBottom:276,labelTop:205,viewportHeight:490,layoutHeight:844}),{scroll:0,padding:418});
});
test('visible viewport panning and partially obscured label are handled',()=>{
  assert.deepEqual(focusedInputLayout({fieldTop:190,fieldBottom:236,labelTop:164,viewportTop:180,viewportHeight:460,layoutHeight:844}),{scroll:-28,padding:448});
});
test('desktop and keyboard that resizes the full layout do not add artificial keyboard padding',()=>{
  assert.deepEqual(focusedInputLayout({fieldTop:400,fieldBottom:446,labelTop:374,viewportHeight:440,layoutHeight:440}),{scroll:18,padding:0});
});
test('pinch zoom alone does not add keyboard padding',()=>{
  assert.equal(focusedInputLayout({fieldTop:100,fieldBottom:146,labelTop:74,viewportHeight:400,layoutHeight:800,scale:2}).padding,0);
});
test('focus and viewport resize updates use current field; blur clears bottom padding',()=>{
  const listeners={},vlisteners={},wlisteners={},calls=[];
  const style={setProperty:(k,v)=>calls.push(['set',k,v]),removeProperty:k=>calls.push(['remove',k])};
  const field={matches:()=>true,disabled:false,readOnly:false,getBoundingClientRect:()=>({top:540,bottom:586}),labels:[{getBoundingClientRect:()=>({top:514})}]};
  const doc={activeElement:field,documentElement:{clientHeight:844,style},addEventListener:(name,fn)=>listeners[name]=fn};
  let cb;
  const win={visualViewport:{height:490,offsetTop:0,scale:1,addEventListener:(name,fn)=>vlisteners[name]=fn},requestAnimationFrame:fn=>{cb=fn;return 1},cancelAnimationFrame:()=>{},clearTimeout:()=>{},setTimeout:()=>1,scrollBy:(x,y)=>calls.push(['scroll',x,y]),addEventListener:(name,fn)=>wlisteners[name]=fn};
  installKeyboardVisibility(win,doc);
  listeners.focusin();cb();
  assert.deepEqual(calls,[['set','--auth-keyboard-space','418px'],['scroll',0,160]]);
  assert.equal(typeof vlisteners.resize,'function');assert.equal(vlisteners.scroll,undefined);
  doc.activeElement=null;listeners.focusout();cb();
  assert.deepEqual(calls.at(-1),['remove','--auth-keyboard-space']);
});
