/* أبلكيشن السواق — الدومين والوايرنج. الحالة في DriverContext، التخزين في DriverStorage،
   الكومبوننتس في DriverComponents، الصفحات في DriverPages، الروتس في DriverRouter. */
const $=DriverUtils.$, toast=DriverUtils.toast, busy=DriverUtils.busy, notify=DriverUtils.notify;


/* الفوتر */
const TABS=[
 ['trip','رحلتي','<path d="M12 21s7-5.6 7-11a7 7 0 1 0-14 0c0 5.4 7 11 7 11Z"/><circle cx="12" cy="10" r="2.6"/>'],
 ['seats','كراسي','<path d="M7 4v9h10"/><path d="M7 13h11a2 2 0 0 1 2 2v1H7"/><path d="M7 20v-4M18 20v-4"/>'],
 ['alerts','تنبيهات','<path d="M18 16v-5a6 6 0 1 0-12 0v5l-2 3h16l-2-3Z"/><path d="M10 21a2.2 2.2 0 0 0 4 0"/>'],
 ['car','عربيتي','<path d="M4 16V8a3 3 0 0 1 3-3h10a3 3 0 0 1 3 3v8"/><path d="M3 16h18v3h-2.5M3 19h2.5"/><circle cx="7.5" cy="19" r="1.6"/><circle cx="16.5" cy="19" r="1.6"/><path d="M4 11.5h16"/>'],
 ['money','فلوسي','<rect x="3" y="6" width="18" height="13" rx="3"/><path d="M3 10h18M16.5 15h.5"/>']
];
let alerts=[
 {icon:'🙋',t:'حد هيركب في الطريق',d:'بركة السبع ← طنطا · كرسي 7',seen:false,kind:'قرار'},
 {icon:'💺',t:'حجز جديد',d:'كرسي 3 اتحجز ودفع أونلاين',seen:false,kind:'حجز'},
 {icon:'🛣️',t:'تنبيه طريق',d:'زحمة قبل قويسنا — خد بالك',seen:true,kind:'طريق'},
 {icon:'🔧',t:'صيانة قربت',d:'تغيير الزيت قرب يستحق',seen:true,kind:'صيانة'}
];
function renderNav(){DriverComponents.renderNav(TABS,DriverContext.get('route')||'trip',alerts.filter(a=>!a.seen).length)}
const PAGE_NAMES=DriverPages.NAMES;
let loggedIn=DriverStorage.get('loggedIn',false);
function setHeader(id){
 $('hPage').textContent=PAGE_NAMES[id]||'';
 const hs=$('hState');hs.classList.toggle('in',loggedIn);
 $('hStateTxt').textContent=loggedIn?('مسجل دخول · '+TRIPS[tripI].badge+' · '+FLOW[Math.min(flowI,FLOW.length-1)].state):'مش مسجل دخول';
 $('logoutBtn').classList.toggle('hide',!loggedIn);
}
function go(id){
 if(id!=='login'&&!loggedIn)id='login';
 DriverContext.set({route:id,loggedIn});
 document.querySelectorAll('.screen').forEach(s=>s.classList.toggle('on',s.id==='scr-'+id));
 DriverComponents.renderNav(TABS,id,alerts.filter(a=>!a.seen).length);
 $('nav').classList.toggle('hide',!loggedIn||id==='login');
 DriverRouter.write(id);
 setHeader(id);
 window.scrollTo({top:0,behavior:'smooth'});
}
function doLogout(){loggedIn=false;DriverStorage.set('loggedIn',false);DriverContext.set({loggedIn:false,route:'login'});go('login');toast('خرجت — سجّل دخولك لما ترجع')}
DriverRouter.listen(id=>{if(PAGE_NAMES[id])go(id)});
function doLogin(btn){
 const ph=$('loginPhone').value.replace(/[^\d+]/g,'');
 if(ph.length<10){toast('اكتب رقم موبايلك صح الأول');return}
 busy(btn,'بنفتح رحلاتك…',()=>{loggedIn=true;DriverStorage.set('loggedIn',true);DriverContext.set({loggedIn:true});renderNav();renderPick();go('pick');toast('مسجل دخول — أول رحلة موجودة متعلمة ديفولت')});
}

/* رحلتي: ماكينة الحالة */
const TRIPS=[
 {id:'tanta-out',badge:'خط طنطا',when:'النهاردة · الأحد 27 ديسمبر',time:'4:00 العصر',route:'العاصمة (الكيان سيتي) ← طنطا',vehicle:14,fare:150,seed:{3:'paid',4:'paid',5:'paid',6:'cashdue',8:'cashdue'},stations:[{n:'نادي النرجس — كارما 1',t:'load'},{n:'مستشفى الياسمين — كارما 2',t:'load'},{n:'فندق الياسمين — كارما 2',t:'load'},{n:'بنها',t:'pass'},{n:'قويسنا',t:'pass'},{n:'بركة السبع',t:'pass'},{n:'طنطا',t:'end'}]},
 {id:'tanta-back',badge:'خط طنطا — رجوع',when:'بكرة · الاثنين 28 ديسمبر',time:'4:00 الفجر',route:'طنطا ← العاصمة (الكيان سيتي)',vehicle:14,fare:150,seed:{2:'paid',7:'cashdue'},stations:[{n:'المعرض — طنطا',t:'load'},{n:'كوبري قحافة',t:'load'},{n:'كوبري فاروق',t:'load'},{n:'بركة السبع',t:'pass'},{n:'قويسنا',t:'pass'},{n:'بنها',t:'pass'},{n:'فندق الياسمين — كارما 2',t:'pass'},{n:'نادي النرجس — كارما 1',t:'end'}]},
 {id:'alex-sea',badge:'إسكندرية — طريق البحر',when:'الأربع 30 ديسمبر',time:'3:00 العصر',route:'العاصمة (الكيان سيتي) ← المندرة — طريق البحر',vehicle:14,fare:300,wasFare:340,seed:{4:'paid',6:'cashdue'},stations:[{n:'نادي النرجس — كارما 1',t:'load'},{n:'مستشفى الياسمين — كارما 2',t:'load'},{n:'فندق الياسمين — كارما 2',t:'load'},{n:'طريق البحر',t:'pass'},{n:'المندرة — إسكندرية',t:'end'}]},
 {id:'alex-out',badge:'خط إسكندرية',when:'الخميس 31 ديسمبر',time:'3:00 العصر',route:'العاصمة (الكيان سيتي) ← الموقف — إسكندرية',vehicle:14,fare:150,seed:{5:'paid'},stations:[{n:'نادي النرجس — كارما 1',t:'load'},{n:'مستشفى الياسمين — كارما 2',t:'load'},{n:'فندق الياسمين — كارما 2',t:'load'},{n:'الموقف — إسكندرية',t:'end'}]},
 {id:'alex-back',badge:'خط إسكندرية — رجوع',when:'السبت 2 يناير',time:'5:00 الفجر',route:'الموقف — إسكندرية ← العاصمة (الكيان سيتي)',vehicle:28,fare:150,seed:{},stations:[{n:'الموقف — إسكندرية',t:'load'},{n:'فندق الياسمين — كارما 2',t:'pass'},{n:'مستشفى الياسمين — كارما 2',t:'pass'},{n:'نادي النرجس — كارما 1',t:'end'}]}
];
let tripI=DriverStorage.get('tripI',0); if(!TRIPS[tripI])tripI=0;
let pickI=tripI;
let STATIONS=TRIPS[tripI].stations;
function buildFlow(st){
 // محطات التحميل بس هي اللي فيها زراير. المرور بيتعرف من التحرك من غير زرار.
 // اللوكيشن بيتبعت لما يضغط «وصلت» أو أكشن تحميل بس — مفيش تحديث وانت بتتحرك.
 const f=[{state:'مجدولة',btn:'العربية موجودة لتحميل الركاب',station:0,board:3,alight:0,msg:'راح نوتيفيكيشن للركاب: العربية موجودة لتحميل الركاب'},
 {state:'بيحمّل الركاب',btn:'اتحركت',station:0,board:3,alight:0,msg:'اتحركت — محطات المرور هتتعرف من التحرك'}];
 for(let i=1;i<st.length;i++){
  const x=st[i],short=x.n.split(' — ')[0];
  if(x.t==='load'){
   f.push({state:'في الطريق',btn:'وصلت '+short,station:i,board:2,alight:0,msg:'وصلت '+short+' — اللوكيشن اتبعت بضغطة وصلت'});
   f.push({state:'واقف بيحمّل',btn:'العربية موجودة لتحميل الركاب',station:i,board:2,alight:0,msg:'راح نوتيفيكيشن للركاب: العربية موجودة لتحميل الركاب في '+short});
   f.push({state:'بيحمّل الركاب',btn:'اتحركت',station:i,board:0,alight:0,msg:'اتحركت من '+short});
  }else if(x.t==='end'){
   f.push({state:'في الطريق',btn:'وصلت '+short+' — خلصت',station:i,board:0,alight:5,msg:'وصلت — اللوكيشن اتبعت بضغطة وصلت والرحلة خلصت'});
  }
  // pass: مرور — مفيش زرار، بيتعرف من التحرك
 }
 f.push({state:'خلصت',btn:'شوف فلوس الرحلة',station:st.length-1,board:0,alight:0,msg:''});
 return f;
}
let FLOW=buildFlow(STATIONS);
function tripCounts(t){
 const saved=DriverStorage.get('seats-'+t.id+'-'+t.vehicle,null);
 const map=saved||t.seed;
 const booked=Object.keys(map).length;
 const arrived=Object.values(map).filter(v=>v==='boarded').length;
 return {booked,free:t.vehicle-booked,arrived,cap:t.vehicle};
}
function renderPick(){
 $('tripPickList').innerHTML=TRIPS.map((t,i)=>{const c=tripCounts(t);return `
 <button class="row" style="${i===pickI?'border-color:var(--yel);background:#ffd21f14':''}" onclick="pickI=${i};renderPick()">
  <span class="ic ${i===0?'y':''}"><svg viewBox="0 0 24 24"><path d="M4 16V8a3 3 0 0 1 3-3h10a3 3 0 0 1 3 3v8"/><path d="M3 16h18v3h-2.5M3 19h2.5"/><circle cx="7.5" cy="19" r="1.6"/><circle cx="16.5" cy="19" r="1.6"/><path d="M4 11.5h16"/></svg></span>
  <span style="flex:1"><span class="t">${t.route}</span>
   <div class="d">${t.when} · ${t.time} · ${t.vehicle===28?'ميني باص 28':'عربية 14 راكب'} · ${t.fare} ج${t.wasFare?' بدل '+t.wasFare:''}${i===0?' · أول رحلة موجودة (ديفولت)':''}</div>
   <div class="d" style="margin-top:6px">محجوز <b style="color:#fff">${c.booked}</b> · باقي <b style="color:#fff">${c.free}</b> كرسي · وصلوا وركبوا <b style="color:#fff">${c.arrived}</b></div></span>
  ${i===pickI?'<span class="pill y">مختارة</span>':'<span class="pill">اختار</span>'}
 </button>`}).join('');
}
function applyTrip(){
 const t=TRIPS[tripI];
 STATIONS=t.stations;FLOW=buildFlow(STATIONS);
 flowI=DriverStorage.get('flow-'+t.id,0);if(flowI>=FLOW.length)flowI=0;
 $('tripBadge').textContent=t.badge;
 $('tripWhen').textContent='رحلتك المختارة · '+t.when;
 $('tripTime').textContent=t.time;
 $('tripRoute').textContent=t.route;
 setVehicle(t.vehicle);
 renderFlow();
}
function confirmPick(btn){
 busy(btn,'بنفتح الرحلة…',()=>{
  tripI=pickI;DriverContext.set({tripI});applyTrip();go('trip');
  const c=tripCounts(TRIPS[tripI]);
  toast('محجوز '+c.booked+' · باقي '+c.free+' كرسي · وصلوا '+c.arrived);
 });
}
let flowI=DriverStorage.get('flow-'+TRIPS[tripI].id,0);
function renderFlow(){
 const f=FLOW[Math.min(flowI,FLOW.length-1)];
 $('tripState').textContent=f.state;
 $('nextStepBtn').textContent=f.btn;
 $('nextStation').textContent=STATIONS[f.station].n+(STATIONS[f.station].t==='load'?' · محطة تحميل':'');
 $('boardN').textContent=f.board;$('alightN').textContent=f.alight;
 $('stationSteps').innerHTML=STATIONS.map((s,i)=>`<div class="st ${i<f.station?'done':i===f.station?'now':''}"><div class="dot"></div><div class="nm">${s.n.split(' — ')[0].replace('مستشفى ','').replace('فندق ','')}${s.t==='pass'?'<br>مرور':s.t==='load'?'<br>تحميل':''}</div></div>`).join('');
 $('locRule').textContent='اللوكيشن بيتبعت لما تضغط «وصلت» بس · مفيش تحديث وانت بتتحرك';
}
function nextStep(btn){
 if(flowI>=FLOW.length-1){go('money');return}
 busy(btn,'بيتسجل…',()=>{const wasReady=FLOW[flowI]&&FLOW[flowI].btn==='العربية موجودة لتحميل الركاب';flowI++;if(wasReady){alerts.unshift({icon:'🚐',t:'نوتيفيكيشن راح للركاب',d:'العربية موجودة لتحميل الركاب — '+STATIONS[FLOW[flowI].station].n,seen:false,kind:'حجز'});renderNav();renderAlerts()}DriverStorage.set('flow-'+TRIPS[tripI].id,flowI);renderFlow();setHeader('trip');const m=FLOW[flowI].msg;if(m)toast(m);$('locAge').textContent='دلوقتي'});
}

/* كارد القرار */
function showDecision(){$('decision').classList.add('show');if(navigator.vibrate)navigator.vibrate([60,40,60])}
function decide(ok){
 $('decision').classList.remove('show');
 alerts[0].seen=true;renderNav();renderAlerts();
 if(ok){setSeat(7,'cashdue');toast('تمام — كرسي 7 بقى محجوز لراكب الطريق');go('seats')}
 else toast('تمام — بلّغنا الإدارة إنك مش هتقدر');
}

/* الكراسي */
let vehicle=DriverContext.get('vehicle')||14;
let seatsCache={};
function loadSeats(){const t=TRIPS[tripI];const k=t.id+'-'+vehicle;if(!seatsCache[k])seatsCache[k]=DriverStorage.get('seats-'+k,vehicle===t.vehicle?{...t.seed}:{});return seatsCache[k]}
const SEAT_TXT={paid:'مدفوع',cashdue:'كاش عليه',cashgot:'كاش اتاخد',boarded:'ركب',free:'فاضي'};
function curSeats(){return loadSeats()}
function saveSeats(){DriverStorage.set('seats-'+TRIPS[tripI].id+'-'+vehicle,curSeats())}
function setSeat(n,st){const s=curSeats();if(st==='free')delete s[n];else s[n]=st;saveSeats();renderSeats()}
function setVehicle(n,btn){
 vehicle=n;DriverContext.set({vehicle:n});
 $('seg14').classList.toggle('on',n===14);$('seg28').classList.toggle('on',n===28);
 $('busName').textContent=n===14?'عربية 14 راكب — سواق جنبه 2 وورا أربع كنبات ×3':'ميني باص 28 — صفين وممر في النص';
 renderSeats();
}
function seatBtn(n){
 const st=curSeats()[n]||'free';
 return `<button class="seat ${st==='free'?'':st}" onclick="seatTap(${n})">${n}<small>${SEAT_TXT[st]}</small></button>`;
}
function renderSeats(){
 let html='';
 if(vehicle===14){
  html+=`<div class="bench" style="grid-template-columns:1fr 1fr 1fr">${seatBtn(1)}${seatBtn(2)}<div class="aisle">باب</div></div>`;
  for(let r=0;r<4;r++){const a=3+r*3;html+=`<div class="bench">${seatBtn(a)}${seatBtn(a+1)}${seatBtn(a+2)}</div>`}
 }else{
  html+=`<div class="bench4">${seatBtn(1)}${seatBtn(2)}<div class="aisle">ممر</div><div class="aisle">باب</div><div class="aisle"></div></div>`;
  for(let r=0;r<6;r++){const a=3+r*4;html+=`<div class="bench4">${seatBtn(a)}${seatBtn(a+1)}<div class="aisle">ممر</div>${seatBtn(a+2)}${seatBtn(a+3)}</div>`}
  html+=`<div class="bench" style="grid-template-columns:repeat(5,1fr)">${[27,28].map(seatBtn).join('')}<div class="aisle"></div><div class="aisle"></div><div class="aisle"></div></div>`;
 }
 $('seatMap').innerHTML=html;
 const vals=Object.values(curSeats());
 const paid=vals.filter(v=>v==='paid'||v==='boarded').length;
 const cash=vals.filter(v=>v==='cashdue').length;
 const free=vehicle-Object.keys(curSeats()).length;
 $('paidN').textContent=paid;$('cashN').textContent=cash;$('freeN2').textContent=free;
 $('freeN').textContent=free;$('soldN').textContent=vehicle-free;
 $('cashHand').textContent=(cash*TRIPS[tripI].fare)+' ج';
 const arrived=vals.filter(v=>v==='boarded').length;
 if($('freeN3'))$('freeN3').textContent=free;
 if($('arrivedN'))$('arrivedN').textContent=arrived;
 if($('capTxt'))$('capTxt').textContent='من '+vehicle+' في الرحلة دي';
}
function seatTap(n){
 const st=curSeats()[n]||'free';
 if(st==='free')openSheet('walkin',n);
 else if(st==='cashdue')openSheet('cashdue',n);
 else if(st==='paid')openSheet('paid',n);
 else openSheet('boarded',n);
}

/* التنبيهات */
function renderAlerts(){
 $('alertList').innerHTML=alerts.map((a,i)=>`
  <button class="row" onclick="alertTap(${i})" style="${a.seen?'opacity:.62':''}">
   <span class="ic ${a.kind==='قرار'?'y':a.kind==='طريق'?'r':''}"><span style="font-size:22px">${a.icon}</span></span>
   <span style="flex:1"><span class="t">${a.t}</span><div class="d">${a.d}</div></span>
   ${a.seen?'<span class="pill">اتشاف</span>':'<span class="pill y">جديد</span>'}
  </button>`).join('');
}
function alertTap(i){
 alerts[i].seen=true;renderNav();renderAlerts();
 if(i===0)showDecision();else toast('اتعلّم إنه اتشاف');
}
function markAllSeen(){alerts.forEach(a=>a.seen=true);renderNav();renderAlerts();toast('الكل اتعلّم إنه اتشاف')}
let muted=DriverContext.get('muted');
function toggleMute(btn){muted=!muted;DriverContext.set({muted});btn.textContent=muted?'الصوت مكتوم':'الصوت شغال';toast(muted?'كتمنا صوت التنبيهات':'الصوت رجع شغال')}
const ROAD=[['زحمة','🚗'],['حادث','⚠️'],['طريق مقفول','⛔'],['مطر','🌧️'],['عطل','🔧'],['حد هيركب','🙋']];
function renderRoad(){
 $('roadBtns').innerHTML=ROAD.map(r=>`<button class="card" style="color:var(--txt);text-align:center" onclick="roadReport('${r[0]}')"><div style="font-size:30px">${r[1]}</div><div class="t" style="font-weight:900;margin-top:6px">${r[0]}</div></button>`).join('');
}
function roadReport(kind){
 alerts.unshift({icon:'🛣️',t:'بلاغك: '+kind,d:'وصل الإدارة والركاب المعنيين',seen:true,kind:'طريق'});
 renderAlerts();toast('بلاغ «'+kind+'» اتبعت للإدارة والركاب');
}

/* عربيتي وفلوسي */
function carSeg(btn,name){btn.parentElement.querySelectorAll('button').forEach(b=>b.classList.toggle('on',b===btn));toast('بتشوف إدارة الـ'+name)}
function renderMoney(){
 const rows=[
  ['خط طنطا — النهاردة 4:00 العصر','5 كراسي · كاش في إيدك 300 ج','شغالة'],
  ['رجوع طنطا — بكرة 4:00 الفجر','لسه ما اتسجلش','مجدولة'],
  ['إسكندرية طريق البحر — الأربع 3:00 العصر','المندرة · 300 ج بدل 340','مجدولة'],
  ['خط إسكندرية — الخميس 3:00 العصر','الموقف — إسكندرية','مجدولة'],
  ['رجوع إسكندرية — السبت 5:00 الفجر','من الموقف — إسكندرية','مجدولة']
 ];
 $('tripMoney').innerHTML=rows.map(r=>`<div class="row"><span style="flex:1"><span class="t">${r[0]}</span><div class="d">${r[1]}</div></span><span class="pill">${r[2]}</span></div>`).join('');
}

/* الشيتات والخطوات */
function sheet(html){DriverComponents.sheet(html)}
function closeSheet(){DriverComponents.closeSheet()}
function info(t,b){sheet(`<h2>${t}</h2><p>${b}</p><button class="cta" onclick="closeSheet()">تمام</button>`)}
let walk={seat:0,stop:'',pay:''};
function openSheet(kind,arg){
 if(kind==='forgot')sheet(`<h2>نسيت كلمة المرور؟</h2><p>هنبعت رمز استعادة على موبايلك، تعيّن كلمة جديدة وتدخل على طول.</p><label class="label">رقم الموبايل</label><input inputmode="tel" placeholder="01xxxxxxxxx"><button class="cta" onclick="busy(this,'بنبعت الرمز…',()=>sheetCode())">ابعت الرمز</button><button class="cta ghost" onclick="closeSheet()">رجوع</button>`);
 else if(kind==='onboard')sheet(`<h2>التطبيق في ٣ شاشات</h2><p>١) <b>رحلتي</b> — خطوتك الجاية زرار واحد كبير.<br>٢) <b>كراسي</b> — مين دفع ومين لسه، وضغط الكرسي خطوات.<br>٣) <b>فلوسي</b> — ليك وعليك والصافي من التسوية.</p><button class="cta" onclick="closeSheet()">تمام، فهمت</button>`);
 else if(kind==='verify')sheet(`<h2>تحقق من تذكرة</h2><p>امسح QR العميل بالكاميرا، أو اكتب رقم موبايله. في الرحلة القائمة أو رحلة تختارها.</p><button class="cta grn" onclick="busy(this,'بنفتح الكاميرا…',()=>verifyResult())">افتح كاميرا QR</button><label class="label">أو رقم موبايل العميل</label><input inputmode="tel" placeholder="01xxxxxxxxx"><button class="cta" onclick="busy(this,'بنتحقق…',()=>verifyResult())">تحقق بالرقم</button><button class="cta ghost" onclick="closeSheet()">رجوع</button>`);
 else if(kind==='walkinQr')sheet(`<h2>QR للعميل</h2><p>العميل يمسحه، يكمل بياناته ويدفع، والكرسي يتحجز باسمه.</p><div class="qr">${qrSvg()}</div><button class="cta" onclick="closeSheet();toast('الكرسي اتحجز للعميل بعد ما كمل بياناته')">تمام</button>`);
 else if(kind==='walkin'){walk={seat:arg,stop:'',pay:''};walkStep1()}
 else if(kind==='cashdue')sheet(`<h2>كرسي ${arg} — كاش عليه</h2><p>الراكب هيدفع 150 ج كاش. استلمت وصعّدته؟ ولا ما جاش بعد مهلتك؟</p><button class="cta grn" onclick="setSeat(${arg},'boarded');closeSheet();toast('استلمت الكاش وصعد — كرسي ${arg} ركب')">استلمت كاش وصعد</button><button class="cta ghost" onclick="noShow(${arg})">ما جاش — عدم حضور</button><button class="cta ghost" onclick="closeSheet()">رجوع</button>`);
 else if(kind==='paid')sheet(`<h2>كرسي ${arg} — مدفوع أونلاين</h2><p>الدفع مؤكد. صعّده بعد ما تتحقق من تذكرته.</p><button class="cta grn" onclick="setSeat(${arg},'boarded');closeSheet();toast('كرسي ${arg} ركب')">صعد</button><button class="cta ghost" onclick="noShow(${arg})">ما جاش — عدم حضور</button><button class="cta ghost" onclick="closeSheet()">رجوع</button>`);
 else if(kind==='boarded')sheet(`<h2>كرسي ${arg} — راكب</h2><p>لو نزل هنا الكرسي يفضى في الطريق ويركب حد تاني.</p><button class="cta" onclick="setSeat(${arg},'free');closeSheet();toast('كرسي ${arg} فضى في الطريق')">نازل هنا — فضّي الكرسي</button><button class="cta ghost" onclick="closeSheet()">رجوع</button>`);
 else if(kind==='odo')sheet(`<h2>قراية العداد</h2><p>اكتب قراية العداد دلوقتي بالكيلومتر.</p><input id="odoIn" inputmode="numeric" placeholder="مثال: 184250"><button class="cta" onclick="saveOdo()">سجّل</button><button class="cta ghost" onclick="closeSheet()">رجوع</button>`);
 else if(kind==='oil')sheet(`<h2>تغيير الزيت</h2><p>سجّل آخر تغيير، وهننبهك قبل ما يستحق تاني.</p><label class="label">العداد وقت التغيير</label><input id="oilIn" inputmode="numeric" placeholder="كيلومتر"><label class="label">التغيير الجاي بعد كام كيلو؟</label><input id="oilNext" inputmode="numeric" value="5000"><button class="cta" onclick="saveOil()">سجّل تغيير الزيت</button><button class="cta ghost" onclick="closeSheet()">رجوع</button>`);
 else if(kind==='tyre')sheet(`<h2>الكاوتش</h2><p>سجّل آخر تغيير أو تدوير، وهننبهك قبل ما يستحق.</p><label class="label">العداد وقتها</label><input id="tyreIn" inputmode="numeric" placeholder="كيلومتر"><button class="cta" onclick="saveTyre()">سجّل الكاوتش</button><button class="cta ghost" onclick="closeSheet()">رجوع</button>`);
 else if(kind==='expense')sheet(`<h2>مصروف عربية</h2><p>خطوة واحدة: نوع المصروف والمبلغ.</p><select id="expKind"><option>بنزين</option><option>صيانة</option><option>غسيل</option><option>كاوتش</option><option>غيره</option></select><input id="expAmt" inputmode="numeric" placeholder="المبلغ بالجنيه"><button class="cta" onclick="closeSheet();toast('المصروف اتسجل في عربيتي وفلوسي')">سجّل المصروف</button><button class="cta ghost" onclick="closeSheet()">رجوع</button>`);
 else if(kind==='docs')sheet(`<h2>ورق العربية والرخصة</h2><p>لسه ما اتسجلش. سجّل تواريخ الانتهاء وهننبهك قبلها بوقت كفاية.</p><button class="cta" onclick="closeSheet();toast('هنسجل الورق من إدارة العربية')">سجّل الورق</button><button class="cta ghost" onclick="closeSheet()">رجوع</button>`);
 else if(kind==='breakdown')sheet(`<h2>عطل طارئ</h2><p>هنبلّغ الإدارة والركاب دلوقتي ونوقف بيع الكراسي لحد ما العطل يتحل. متأكد؟</p><button class="cta red" onclick="closeSheet();alerts.unshift({icon:'🚨',t:'عطل طارئ اتبلغ',d:'الإدارة والركاب اتبلغوا وبيع الكراسي وقف',seen:false,kind:'قرار'});renderNav();renderAlerts();toast('اتبلغ العطل — الإدارة والركاب عرفوا')">أيوه، بلّغ العطل</button><button class="cta ghost" onclick="closeSheet()">رجوع</button>`);
}
function sheetCode(){sheet(`<h2>رمز الاستعادة</h2><p>اكتب الرمز اللي وصلك، وبعده كلمة مرور جديدة وتدخل على طول.</p><input inputmode="numeric" placeholder="الرمز"><input type="password" placeholder="كلمة مرور جديدة"><button class="cta" onclick="busy(this,'بنعيّن الكلمة…',()=>{closeSheet();toast('كلمتك اتغيرت — سجّل دخولك')})">عيّن وادخل</button><button class="cta ghost" onclick="toast('بعتنا رمز جديد')">ابعت الرمز تاني</button>`)}
function verifyResult(){sheet(`<div class="cen"><div style="font-size:64px">✅</div><h2>تذكرة صح — كرسي 3</h2><p>مدفوع أونلاين · نادي النرجس ← طنطا</p></div><button class="cta grn" onclick="setSeat(3,'boarded');closeSheet();toast('كرسي 3 صعد')">صعّده</button><button class="cta ghost" onclick="closeSheet()">رجوع</button>`)}
function noShow(n){sheet(`<h2>عدم حضور — كرسي ${n}</h2><p>مهلة انتظارك 10 دقايق. التأكيد بعد ما المهلة تخلص، والكرسي يفضى لحد في الطريق.</p><button class="cta" onclick="setSeat(${n},'free');closeSheet();toast('اتسجل عدم حضور وكرسي ${n} فضى')">أكد عدم الحضور</button><button class="cta ghost" onclick="closeSheet()">لسه هستنى</button>`)}
function walkStep1(){
 const stops=['بنها','قويسنا','بركة السبع','طنطا'];
 sheet(`<h2>حجز داخل — كرسي ${walk.seat}</h2><p>خطوة ١ من ٣: نازل فين؟</p>${stops.map(s=>`<button class="opt" onclick="walk.stop='${s}';walkStep2()"><span>${s}</span><span class="pill">${TRIPS[tripI].fare} ج</span></button>`).join('')}<button class="cta ghost" onclick="closeSheet()">رجوع</button>`);
}
function walkStep2(){
 sheet(`<h2>حجز داخل — كرسي ${walk.seat}</h2><p>خطوة ٢ من ٣: هيدفع إزاي؟ نازل ${walk.stop} بـ${TRIPS[tripI].fare} ج.</p>
 <button class="opt" onclick="walk.pay='cashdue';walkStep3()"><span>كاش معايا</span><span class="pill y">${TRIPS[tripI].fare} ج</span></button>
 <button class="opt" onclick="walk.pay='paid';walkStep3()"><span>أونلاين — يمسح QR ويدفع</span><span class="pill g">فيزا / Apple Pay</span></button>
 <button class="cta ghost" onclick="walkStep1()">رجوع</button>`);
}
function walkStep3(){
 sheet(`<h2>تأكيد الحجز الداخلي</h2><p>خطوة ٣ من ٣: كرسي ${walk.seat} · نازل ${walk.stop} · ${walk.pay==='paid'?'أونلاين':'كاش'} ${TRIPS[tripI].fare} ج. الاسم والموبايل اختياري.</p>
 <input placeholder="اسم الراكب (اختياري)"><input inputmode="tel" placeholder="موبايل الراكب (اختياري)">
 <button class="cta grn" onclick="busy(this,'بيتحجز…',()=>{setSeat(${walk.seat},'${walk.pay}');closeSheet();toast('كرسي ${walk.seat} اتحجز — نازل ${walk.stop}')})">أكد الحجز</button>
 <button class="cta ghost" onclick="walkStep2()">رجوع</button>`);
}
function qrSvg(){
 let cells='';let seed=7;
 for(let y=0;y<12;y++)for(let x=0;x<12;x++){seed=(seed*31+17)%97;if(seed%2)cells+=`<rect x="${x*10}" y="${y*10}" width="10" height="10" fill="#0c2417"/>`}
 return `<svg viewBox="0 0 120 120" width="158" height="158">${cells}<rect x="0" y="0" width="30" height="30" fill="#fff"/><rect x="4" y="4" width="22" height="22" fill="#0c2417"/><rect x="90" y="0" width="30" height="30" fill="#fff"/><rect x="94" y="4" width="22" height="22" fill="#0c2417"/><rect x="0" y="90" width="30" height="30" fill="#fff"/><rect x="4" y="94" width="22" height="22" fill="#0c2417"/></svg>`;
}
function saveOdo(){const v=$('odoIn').value.trim();if(!v){toast('اكتب قراية العداد');return}$('odo').textContent=Number(v).toLocaleString('ar-EG')+' كم';DriverStorage.set('odo',v);closeSheet();toast('قراية العداد اتسجلت')}
function saveOil(){const v=$('oilIn').value.trim();if(!v){toast('اكتب العداد وقت التغيير');return}$('oilTxt').textContent='آخر تغيير عند '+Number(v).toLocaleString('ar-EG')+' كم · الجاي بعد '+($('oilNext').value||5000)+' كم';$('oilBar').style.width='18%';closeSheet();toast('تغيير الزيت اتسجل وهننبهك قبل الاستحقاق')}
function saveTyre(){const v=$('tyreIn').value.trim();if(!v){toast('اكتب العداد وقتها');return}$('tyreTxt').textContent='آخر تسجيل عند '+Number(v).toLocaleString('ar-EG')+' كم';$('tyreBar').style.width='24%';closeSheet();toast('الكاوتش اتسجل')}

/* بداية */
if(DriverStorage.get('odo',null))$('odo').textContent=Number(DriverStorage.get('odo')).toLocaleString('ar-EG')+' كم';
if(muted)$('muteBtn').textContent='الصوت مكتوم';
renderNav();applyTrip();renderAlerts();renderRoad();renderMoney();renderPick();
const startPage=DriverRouter.parse();
go(loggedIn?(PAGE_NAMES[startPage]&&startPage!=='login'?startPage:'trip'):'login');
setInterval(()=>{const el=$('locAge');if(el&&el.textContent==='دلوقتي')el.textContent='دقيقة'},60000);

DriverUtils.installPressReactions();
