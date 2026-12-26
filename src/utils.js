/* يوتيليتيز السواق: DOM، تنسيق، اهتزاز، وريأكشن/ريسبونس/نوتيفيكيشن لكل ضغطة. */
window.DriverUtils=(()=>{
  const $=id=>document.getElementById(id);
  const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const money=n=>Number(n||0).toLocaleString('ar-EG')+' ج';
  const vibrate=p=>{if(navigator.vibrate)try{navigator.vibrate(p)}catch(e){}};
  let lastToastAt=0;
  /* نوتيفيكيشن: توست متراكم باين + سجل في الكونتكست + نوتيفيكيشن متصفح لو مسموح */
  function notify(message,kind){
    lastToastAt=Date.now();
    const stack=$('toastStack');
    if(stack){
      const t=document.createElement('div');
      t.className='toast';t.textContent=message;
      stack.appendChild(t);
      requestAnimationFrame(()=>t.classList.add('show'));
      setTimeout(()=>{t.classList.remove('show');setTimeout(()=>t.remove(),300)},3200);
      while(stack.children.length>3)stack.firstChild.remove();
    }
    vibrate(25);
    if(window.DriverContext)DriverContext.logNotification(message,kind||'أكشن');
    if('Notification' in window&&Notification.permission==='granted'&&document.hidden){
      try{new Notification('سواقين جوّه محافظات',{body:message})}catch(e){}
    }
    return message;
  }
  const toast=msg=>notify(msg);
  /* ريسبونس: تحميل واضح بمهلة، وبعده علامة تمام على نفس الزرار */
  function busy(btn,label,fn){
    if(!btn)return fn&&fn();
    const old=btn.innerHTML;
    btn.disabled=true;btn.setAttribute('aria-busy','true');
    btn.innerHTML='<span class="spin"></span>'+esc(label||'ثواني…');
    setTimeout(()=>{
      btn.disabled=false;btn.removeAttribute('aria-busy');btn.innerHTML=old;
      btn.classList.add('done-flash');setTimeout(()=>btn.classList.remove('done-flash'),900);
      fn&&fn();
    },650);
  }
  function pressReaction(el,ev){
    el.classList.add('pressed');
    vibrate(15);
    const r=el.getBoundingClientRect();
    const rip=document.createElement('span');rip.className='ripple';
    const size=Math.max(r.width,r.height);
    rip.style.width=rip.style.height=size+'px';
    const x=(ev&&ev.clientX?ev.clientX:r.left+r.width/2)-r.left-size/2;
    const y=(ev&&ev.clientY?ev.clientY:r.top+r.height/2)-r.top-size/2;
    rip.style.left=x+'px';rip.style.top=y+'px';
    el.appendChild(rip);setTimeout(()=>rip.remove(),600);
    setTimeout(()=>el.classList.remove('pressed'),220);
  }
  /* كل ضغطة في التطبيق: ريأكشن فوري معروف + ريسبونس + نوتيفيكيشن.
     لو الأكشن نفسه طلّع توست فهو النوتيفيكيشن، ولو لا بنطلّع تأكيد باسم الزرار. */
  function installPressReactions(){
    document.addEventListener('pointerdown',e=>{
      const el=e.target.closest('button,[role="button"],.row,.opt,.seat');
      if(el&&!el.disabled)pressReaction(el,e);
    },true);
    document.addEventListener('click',e=>{
      const el=e.target.closest('button,[role="button"]');
      if(!el||el.disabled)return;
      const label=(el.dataset.label||el.textContent||'').replace(/\s+/g,' ').trim().slice(0,60);
      const started=Date.now();
      el.classList.add('done-flash');
      setTimeout(()=>el.classList.remove('done-flash'),900);
      setTimeout(()=>{
        if(lastToastAt<started&&label)notify('تمام — '+label,'ضغطة');
      },750);
    },true);
  }
  return{$,esc,money,vibrate,toast,notify,busy,pressReaction,installPressReactions};
})();
