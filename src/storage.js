/* طبقة اللوكل ستورج الوحيدة في أبلكيشن السواق — محدش غيرها يلمس localStorage. */
window.DriverStorage=(()=>{
  const PREFIX='gowwa-driver:';
  const listeners=new Set();
  const raw={
    get(k){try{return localStorage.getItem(PREFIX+k)}catch(e){return null}},
    set(k,v){try{localStorage.setItem(PREFIX+k,v)}catch(e){}},
    remove(k){try{localStorage.removeItem(PREFIX+k)}catch(e){}}
  };
  function get(key,fallback){
    const v=raw.get(key);
    if(v==null)return fallback;
    try{return JSON.parse(v)}catch(e){return fallback}
  }
  function set(key,value){
    raw.set(key,JSON.stringify(value));
    listeners.forEach(fn=>fn(key,value));
    return value;
  }
  function remove(key){raw.remove(key);listeners.forEach(fn=>fn(key,undefined))}
  function subscribe(fn){listeners.add(fn);return()=>listeners.delete(fn)}
  window.addEventListener('storage',e=>{
    if(e.key&&e.key.startsWith(PREFIX)){
      let v;try{v=e.newValue?JSON.parse(e.newValue):undefined}catch(err){v=undefined}
      listeners.forEach(fn=>fn(e.key.slice(PREFIX.length),v));
    }
  });
  return{get,set,remove,subscribe,PREFIX};
})();
