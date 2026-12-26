/* بيجز السواق: كل بيج مستقلة بروت مميز واسم مرجعي وأيكون. */
window.DriverPages=(()=>{
  const ROUTES={
    login:{path:'#/login',name:'تسجيل الدخول',tab:false},
    pick:{path:'#/pick-trip',name:'اختيار الرحلة',tab:false},
    trip:{path:'#/trip',name:'رحلتي',tab:true},
    seats:{path:'#/seats',name:'كراسي',tab:true},
    alerts:{path:'#/alerts',name:'تنبيهات',tab:true},
    car:{path:'#/car',name:'عربيتي',tab:true},
    money:{path:'#/money',name:'فلوسي',tab:true}
  };
  const NAMES=Object.fromEntries(Object.entries(ROUTES).map(([k,v])=>[k,v.name]));
  const byPath=Object.fromEntries(Object.entries(ROUTES).map(([k,v])=>[v.path,k]));
  return{ROUTES,NAMES,byPath};
})();
