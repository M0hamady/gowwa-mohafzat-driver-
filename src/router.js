/* روتر السواق: روتس مميزة #/trip و#/seats… والقديمة #trip لسه شغالة. */
window.DriverRouter=(()=>{
  function parse(){
    const h=location.hash||'';
    if(DriverPages.byPath[h])return DriverPages.byPath[h];
    const legacy=h.replace('#','').replace('/','');
    return DriverPages.ROUTES[legacy]?legacy:'trip';
  }
  function write(id){
    const path=(DriverPages.ROUTES[id]||{}).path;
    if(path&&location.hash!==path)history.replaceState(null,'',path);
  }
  function listen(fn){window.addEventListener('hashchange',()=>fn(parse()))}
  return{parse,write,listen};
})();
