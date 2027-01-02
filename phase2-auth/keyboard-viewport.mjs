// Keep the active text field and its label above an on-screen keyboard.
// VisualViewport reports the visible portion of the page on mobile Safari and
// Chromium, including when the layout viewport itself has not shrunk.
export function focusedInputLayout({fieldTop,fieldBottom,labelTop,viewportTop=0,viewportHeight,layoutHeight,scale=1}) {
  if (!Number.isFinite(viewportHeight)||viewportHeight<=0) return {scroll:0,padding:0};
  const keyboardInset=scale<=1.05?Math.max(0,layoutHeight-viewportHeight):0;
  const keyboard=keyboardInset>100;
  const top=viewportTop+12, bottom=viewportTop+viewportHeight-(keyboard?64:12);
  const groupTop=Number.isFinite(labelTop)&&fieldBottom-labelTop<=bottom-top?Math.min(labelTop,fieldTop):fieldTop;
  let scroll=0;
  if(fieldBottom>bottom) scroll=Math.ceil(fieldBottom-bottom);
  else if(groupTop<top) scroll=Math.floor(groupTop-top);
  return {scroll,padding:keyboard?Math.ceil(keyboardInset+64):0};
}

export function installKeyboardVisibility(win=window,doc=document) {
  const viewport=win.visualViewport;
  let frame=0, settle=0;
  const target=()=> {
    const field=doc.activeElement;
    return field?.matches?.('input:not([type="checkbox"]):not([type="radio"]):not([type="button"]):not([type="submit"]):not([type="hidden"]), textarea')&&!field.disabled&&!field.readOnly?field:null;
  };
  const update=()=>{
    frame=0;
    const field=target();
    if(!field){doc.documentElement.style.removeProperty('--auth-keyboard-space');return;}
    const rect=field.getBoundingClientRect();
    const label=field.labels?.[0]?.getBoundingClientRect();
    const {scroll,padding}=focusedInputLayout({
      fieldTop:rect.top,fieldBottom:rect.bottom,labelTop:label?.top,
      viewportTop:viewport?.offsetTop??0,viewportHeight:viewport?.height??win.innerHeight,
      layoutHeight:doc.documentElement.clientHeight,scale:viewport?.scale??1
    });
    doc.documentElement.style.setProperty('--auth-keyboard-space',padding+'px');
    // Do not listen for scroll events: the user must remain free to scroll to
    // the submit button while the keyboard is open.
    if(Math.abs(scroll)>1) win.scrollBy(0,scroll);
  };
  const refresh=()=>{
    if(frame) win.cancelAnimationFrame(frame);
    frame=win.requestAnimationFrame(update);
  };
  const afterFocus=()=>{
    refresh();
    win.clearTimeout(settle);
    // iOS sometimes reports the final keyboard geometry a little after focus.
    settle=win.setTimeout(refresh,350);
  };
  doc.addEventListener('focusin',afterFocus);
  doc.addEventListener('focusout',afterFocus);
  viewport?.addEventListener('resize',refresh);
  win.addEventListener('resize',refresh);
  return refresh;
}
