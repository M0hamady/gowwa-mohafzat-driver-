/* كومبوننتس السواق المشتركة: هيدر، فوتر نافيجيشن، شيت، كارد قرار، إنفو، كروت أرقام. */
window.DriverComponents=(()=>{
  const{esc}=DriverUtils;
  function renderNav(tabs,current,unseen){
    const nav=document.getElementById('nav');if(!nav)return;
    nav.innerHTML=tabs.map(t=>`<button data-label="${esc(t[1])}" class="${current===t[0]?'on':''}" onclick="go('${t[0]}')" aria-current="${current===t[0]?'page':'false'}"><svg viewBox="0 0 24 24">${t[2]}</svg>${esc(t[1])}${t[0]==='alerts'&&unseen?`<span class="dotn">${unseen}</span>`:''}</button>`).join('');
  }
  function infoButton(title,body){
    return `<button class="info" data-label="شرح ${esc(title)}" aria-label="شرح ${esc(title)}" onclick="info('${esc(title)}','${esc(body)}')">i</button>`;
  }
  function statCard(label,value,sub){
    return `<div class="card"><div class="label">${esc(label)}</div><div class="num">${esc(value)}</div>${sub?`<div class="label">${esc(sub)}</div>`:''}</div>`;
  }
  function sheet(html){document.getElementById('sheetBody').innerHTML=html;document.getElementById('sheet').showModal()}
  function closeSheet(){document.getElementById('sheet').close()}
  return{renderNav,infoButton,statCard,sheet,closeSheet};
})();
