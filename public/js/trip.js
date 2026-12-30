(() => {
'use strict';
const $ = id => document.getElementById(id);
const esc = v => String(v ?? '').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const paths = {
 list:'M9 5h12M9 12h12M9 19h12M3 5h1M3 12h1M3 19h1',
 map:'M3 5l6-2 6 3 6-2v15l-6 2-6-3-6 2zM9 3v15M15 6v15',
 pin:'M20 10c0 5-8 12-8 12S4 15 4 10a8 8 0 1 1 16 0M15 10a3 3 0 1 1-6 0 3 3 0 1 1 6 0',
 nav:'M21 3 3 10l8 3 3 8Z',
 walk:'M15 4a1.5 1.5 0 1 1-3 0 1.5 1.5 0 1 1 3 0M5 12l2-4 5-1 3 4 4 1M12 7l-2 7 5 3 1 5M10 14l-2 4-4 3',
 rail:'M5 15V5Q5 2 12 2t7 3v10q0 3-3 3H8q-3 0-3-3M5 6h14M5 12h14M8 15h1m6 0h1M9 18l-4 4m10-4 4 4',
 bus:'M4 17V6q0-3 8-3t8 3v11q0 2-2 2H6q-2 0-2-2M4 7h16M4 13h16M7 16h1m8 0h1M7 19v2m10-2v2',
 flight:'M21 3q1 1-1 4l-5 5 2 8-2 1-4-6-4 3v3l-2 1-1-4-3-1 2-2 3 1 3-5-6-4 2-2 8 2 5-4q2-1 3 0',
 prev:'m15 5-7 7 7 7',next:'m9 5 7 7-7 7', check:'m5 12 5 5 9-10'
};
const icon = name => '<svg aria-hidden="true" viewBox="0 0 24 24"><path d="'+paths[name]+'"/></svg>';
const modes={walk:'步行',rail:'JR 快速 Airport',metro:'地铁＋步行',urban:'市内交通待核',bus:'机场交通待核',pending:'交通待定',flight:'航班'};
const wide=matchMedia('(min-width: 960px) and (min-height: 560px)');
const recKey='hk-route-map-v1';
const read=key=>{try{return JSON.parse(localStorage.getItem(key))}catch{return null}};
let saved, data, day, branch, rows, selected=-1, mapMode=false, chart, loading, scrollYPlan=0;
function loadRecords(){
 saved=read(recKey);
 if(!saved||typeof saved!=='object'||Array.isArray(saved))saved={};
 for(const k of ['meals','done'])if(!saved[k]||typeof saved[k]!=='object'||Array.isArray(saved[k]))saved[k]={};
}
function remember(){
 try{localStorage.setItem(recKey,JSON.stringify(saved))}catch{$('notice').textContent='浏览器未允许存储，本次修改只在当前页面有效。'}
}
function makeRows(){
 const base=day.id==='d4'?data.branches[branch]:day.stops;
 // Keep the original map indices for completion and meal records, including after adding flight steps.
 const result=[];
 function add(s,index){
  const key=day.id+'|'+branch+'|';
  const choiceKey=key+s.meal+'|'+index;
  const chosen=s.choices?.includes(saved.meals[choiceKey])?saved.meals[choiceKey]:s.choices?.[0];
  const place=day.id==='eve'&&index===1?branch:s.place;
  const point=chosen?data.foods[chosen]:data.places[place];
  result.push({...s,place,point,chosen,choiceKey,key:key+index,title:chosen?s.meal+' · '+point.name:s.title});
 }
 for(let i=0;i<=base.length;i++){
  if(branch!=='city')for(const s of day.insert?.[i]||[])add(s,s.key);
  if(base[i])add(base[i],i);
 }
 return result;
}
function nav(s){
 const q=s.point?.query||s.point?.name;
 if(!q)return '';
 const search=!Number.isFinite(s.point.lat)||['guangzhou','tungchung'].includes(s.place);
 const mode=['walk','stay'].includes(s.mode)?'walking':'transit';
 const url=search?'search/?api=1&query='+encodeURIComponent(q):'dir/?api=1&destination='+encodeURIComponent(q)+'&travelmode='+mode;
 return '<a class="nav" href="https://www.google.com/maps/'+esc(url)+'" target="_blank" rel="noopener noreferrer" aria-label="'+esc(s.title)+(search?' 搜索':' 导航')+'">'+icon('nav')+(search?'搜索':'导航')+'</a>';
}
const located=s=>Number.isFinite(s.point?.lat)&&Number.isFinite(s.point?.lng);
const diningLabels={
 horyu:'APIA 商场官网', hotei:'商场店铺页', naruto:'小樽观光协会介绍',
 daio:'登别观光协会介绍', fukuan:'登别观光协会', ramen:'机场餐厅目录',
 kitakaro:'北菓楼门店', kushistation:'串鸟门店', kushisouth:'串鸟门店',
 sama:'SAMA 门店', samamaruyama:'SAMA 门店', ippin:'分店与营业时间'
};
function restaurantLinks(s){
 if(!s.chosen || !s.point?.source?.startsWith('https://'))return '';
 const label=diningLabels[s.chosen]||'餐厅官网';
 const contact=s.chosen==='matsuo'?'<a href="tel:+81112002989">电话问一人位</a>':'';
 return '<div class="dining-links"><a href="'+esc(s.point.source)+'" target="_blank" rel="noopener noreferrer">'+esc(label)+' ↗</a>'+contact+'</div>';
}
const luggageLinks='<div class="dining-links"><a href="https://note.com/tourist_info/n/nd7027495c321" target="_blank" rel="noopener noreferrer">札幌站寄存详情</a><a href="https://www.sapporo.travel/news/2026-2027_winter-only_luggage_storage_and_same-day_delivery_services/" target="_blank" rel="noopener noreferrer">札幌旅游局公告</a></div>';
function renderStop(s,i){
 const transport=s.transport||(s.mode==='rail'&&day.id==='eve'?'高铁 · 车次待定':modes[s.mode]);
 const modeIcon=paths[s.mode]?s.mode:s.mode==='metro'?'rail':'bus';
 const done=saved.done[s.key]===true;
 const alternatives=s.choices?.length>1?'<div class="meals">'+s.choices.map(k=>'<button data-meal="'+esc(k)+'" aria-pressed="'+(k===s.chosen)+'">'+esc(data.foods[k].name)+'</button>').join('')+'</div>':'';
 return '<li data-index="'+i+'">'+
 (i&&transport?'<div class="transport">'+icon(modeIcon)+esc(transport)+'</div>':'')+
 '<article><button class="number" aria-label="第 '+(i+1)+' 站完成" aria-pressed="'+done+'">'+(done?icon('check'):i+1)+'</button>'+
 '<div class="line"><time>'+esc(s.time)+'</time>'+(located(s)?'<button class="locate">'+icon('pin')+'看地图</button>':'')+'</div>'+
 '<h2>'+esc(s.title)+'</h2>'+(s.point?'<div class="place"><span>'+esc(s.point.query)+'</span>'+nav(s)+'</div>':'')+
 (s.note?'<p>'+esc(s.note)+'</p>':'')+(s.luggage?luggageLinks:'')+alternatives+restaurantLinks(s)+'</article></li>';
}
function render(){
 rows=makeRows();
 $('days').innerHTML=data.days.slice(1).map((d,i)=>'<button data-day="'+d.id+'" aria-pressed="'+(day===d)+'"><small>周'+ '五六日一二三四五'[i]+'</small>'+esc(d.date)+'</button>').join('');
 const city=branch==='city',title=city?'札幌市内备选':day.shortTitle||day.title;
 $('intro').innerHTML='<div><b>'+esc(day.label)+'　'+day.date.replace('/',' 月 ')+' 日</b><h1>'+esc(title)+'</h1><span>'+esc(city?'室内艺术与咖啡':day.subtitle)+'</span></div>';
 $('mapTitle').textContent=day.label+' · '+title;
 $('branch').innerHTML=Object.entries(day.branches||{}).map(([k,v])=>'<button data-branch="'+k+'" aria-pressed="'+(branch===k)+'">'+esc(v.replace('已选 · ',''))+'</button>').join('');
 $('notice').textContent=day.flightNotice||(day.id==='d4'&&!city?'前晚查天气、往返巴士及末班，风雪时改市内。':'时段可灵活调整，交通以当日班次为准。');
 $('stops').innerHTML=rows.map(renderStop).join('');
 $('notes').innerHTML='<p>'+esc(city?'场馆和交通待定，出发前查周一开放情况。':day.note)+'</p><p>点序号标记完成。导航使用 Google 地图，需联网。餐厅按店名查入口。</p><a href="guide.html#trip-plan-'+day.id+'">查看详细交通说明</a>';
 $('tabs').hidden=false;
 refreshLayout();
}
function selectDay(id,options={}){
 day=data.days.find(d=>d.id===id)||data.days[1];
 branch=day.branches&&Object.hasOwn(day.branches,options.branch)?options.branch:day.defaultBranch||'main';
 selected=-1;scrollYPlan=0;
 try{localStorage.setItem('hk-last-day',JSON.stringify({id:day.id,branch}))}catch{}
 render();window.scrollTo(0,0);
}
function refreshLayout(){
 const showing=mapMode||wide.matches;
 document.body.classList.toggle('mapping',mapMode&&!wide.matches);
 $('atlas').hidden=!showing;
 $('plan').hidden=mapMode&&!wide.matches;
 $('planTab').setAttribute('aria-pressed',String(!mapMode));
 $('mapTab').setAttribute('aria-pressed',String(mapMode));
 if(showing)displayMap();
}
function showMap(index=-1){
 selected=index;
 if(!wide.matches&&!mapMode){
  scrollYPlan=window.scrollY;
  history.pushState({tripMap:true},'','#route-map');
  mapMode=true;window.scrollTo(0,0);
 }
 refreshLayout();
}
function back(){
 if(!mapMode){window.scrollTo(0,0);return;}
 if(history.state?.tripMap)history.back();
 else{history.replaceState(null,'',location.pathname+location.search);mapMode=false;refreshLayout();window.scrollTo(0,scrollYPlan)}
}
function script(src){
 return new Promise((resolve,reject)=>{
  const el=document.createElement('script');el.src=src;el.onload=resolve;el.onerror=()=>reject(Error(src));document.head.append(el);
 });
}
function showCard(index){
 const s=rows[index]||rows.find(r=>located(r)&&(day.id==='eve'||r.point.lat>30))||rows[0];
 const i=rows.indexOf(s);
 $('stopCard').innerHTML='<div class="cardTop"><button id="prev" aria-label="上一站" '+(i<=0?'disabled':'')+'>'+icon('prev')+'</button><button id="focusStop">'+(i+1)+' / '+rows.length+'　'+esc(s.time)+'</button><button id="next" aria-label="下一站" '+(i>=rows.length-1?'disabled':'')+'>'+icon('next')+'</button></div><div class="place"><div><h2>'+esc(s.title)+'</h2><span>'+esc(s.point?.query||s.note)+'</span></div>'+nav(s)+'</div>';
 $('prev').onclick=()=>showMap(i-1);$('next').onclick=()=>showMap(i+1);$('focusStop').onclick=()=>showMap(i);
 $('legend').textContent=!located(s)?'该项未指定地点，保留路线全览。':'虚线只表示到访顺序，实际走法请点导航。';
 if(s.point?.lat<30)$('legend').textContent='仅有区域概览，具体入口请打开导航。';
}
async function displayMap(){
 showCard(selected);
 if(!chart){
  if(!loading){
   $('loading').textContent='正在载入内置地图…';
   const styles=new Promise((resolve,reject)=>{
    const style=document.createElement('link');style.rel='stylesheet';style.href='styles/map.css';
    style.onload=resolve;style.onerror=reject;document.head.append(style);
   });
   loading=Promise.all([styles,window.L||script('vendor/leaflet.js'),window.HKOfflineMapData||script('data/offline-basemap.js'),script('js/trip-map.js')])
    .then(()=>script('js/offline-basemap.js')).then(()=>{chart=window.createTripMap(showMap,showCard);$('loading').hidden=true});
  }
  try{await loading}catch{
   loading=null;$('loading').innerHTML='底图加载失败，仍可查看行程和导航。<button id="retry">重新加载</button>';
   $('retry').onclick=displayMap;return;
  }
 }
 if(!$('atlas').hidden)chart.draw(rows,selected,day.id);
}
$('planTab').insertAdjacentHTML('afterbegin',icon('list'));$('mapTab').insertAdjacentHTML('afterbegin',icon('map'));
$('more').onclick=()=>$('menu').showModal();
$('close').onclick=()=>$('menu').close();
$('eve').onclick=()=>{$('menu').close();if(data)selectDay('eve')};
$('days').onclick=e=>{const b=e.target.closest('[data-day]');if(b)selectDay(b.dataset.day)};
$('branch').onclick=e=>{const b=e.target.closest('[data-branch]');if(b)selectDay(day.id,{branch:b.dataset.branch})};
$('stops').onclick=e=>{
 const b=e.target.closest('button');if(!b)return;
 const i=Number(b.closest('li').dataset.index),s=rows[i];
 if(b.classList.contains('locate'))return showMap(i);
 if(b.classList.contains('number')){
  const done=saved.done[s.key]=!saved.done[s.key];remember();
  b.setAttribute('aria-pressed',String(done));b.innerHTML=done?icon('check'):i+1;
 }
 if(b.dataset.meal){
  saved.meals[s.choiceKey]=b.dataset.meal;remember();selected=i;render();
 }
};
$('planTab').onclick=back;$('mapTab').onclick=()=>showMap();
$('fit').onclick=()=>showMap();$('walk').onclick=()=>chart?.walk();
history.scrollRestoration='manual';
window.onpopstate=()=>{
 mapMode=location.hash==='#route-map';refreshLayout();window.scrollTo(0,mapMode?0:scrollYPlan);
};
wide.addEventListener('change',()=>{if(day)refreshLayout()});
window.addEventListener('pageshow',e=>{if(e.persisted&&day){loadRecords();render()}});
async function start(){
 try{
  const res=await fetch('data/itinerary.json');if(!res.ok)throw Error('itinerary');
  data=await res.json();loadRecords();
  const today=new Date().toLocaleDateString('en-US',{timeZone:'Asia/Tokyo',month:'numeric',day:'numeric',year:'numeric'});
  const current=data.days.find(d=>d.date+'/2027'===today),last=read('hk-last-day');
  const id=current?.id||last?.id||'d1';
  mapMode=location.hash==='#route-map';
  selectDay(id,{branch:id===last?.id?last?.branch:null});
  window.HKRouteMap={selectDay,getState:()=>({day:day.id,branch,view:mapMode?'geo':'plan',stops:rows,selected}),setView:v=>{mapMode=v==='geo';refreshLayout()},map:()=>chart?.map};
  window.dispatchEvent(new Event('hk-trip-ready'));
 }catch(error){
  console.error(error);$('notice').innerHTML='行程加载失败。<button id="reload">重试</button> <a href="guide.html#daily">查看文字手册</a>';$('reload').onclick=start;
 }
}
start();
})();
