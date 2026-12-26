/* كونتكست السواق: صاحب الحالة، بيتعامل مع اللوكل ستورج، والكومبوننتس تاخد منه بس. */
window.DriverContext=(()=>{
  const persisted=['loggedIn','route','tripI','vehicle','muted'];
  const state={
    loggedIn:DriverStorage.get('loggedIn',false),
    route:DriverStorage.get('route','login'),
    tripI:DriverStorage.get('tripI',0),
    vehicle:DriverStorage.get('vehicle',14),
    muted:DriverStorage.get('muted',false),
    notifications:DriverStorage.get('notifications',[])
  };
  const listeners=new Set();
  function get(key){return key?state[key]:{...state}}
  function set(patch){
    Object.assign(state,patch);
    Object.keys(patch).forEach(k=>{if(persisted.includes(k))DriverStorage.set(k,patch[k])});
    listeners.forEach(fn=>fn({...state},patch));
    return{...state};
  }
  function subscribe(fn){listeners.add(fn);return()=>listeners.delete(fn)}
  function logNotification(message,kind){
    const entry={message,kind:kind||'أكشن',at:new Date().toISOString(),seen:false};
    state.notifications=[entry,...(state.notifications||[])].slice(0,100);
    DriverStorage.set('notifications',state.notifications);
    listeners.forEach(fn=>fn({...state},{notifications:state.notifications}));
    return entry;
  }
  DriverStorage.subscribe((key,value)=>{
    if(persisted.includes(key)&&state[key]!==value){state[key]=value;listeners.forEach(fn=>fn({...state},{[key]:value}))}
  });
  return{get,set,subscribe,logNotification,state};
})();
