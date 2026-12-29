// Reuse the saved GSI canvas layer. Dashed links encode sequence only.
window.createTripMap = function(onSelect,showCard){
 const $=id=>document.getElementById(id);
 const map=L.map('geo',{minZoom:5,maxZoom:17,zoomSnap:.25,zoomControl:false,attributionControl:false,zoomAnimation:false,fadeAnimation:false}).setView([43.065,141.35],11);
 window.HKOfflineBasemap.create().addTo(map);
 L.control.attribution({prefix:false}).addTo(map);
 L.control.zoom({position:'topright'}).addTo(map);
 const pins=L.layerGroup().addTo(map),lines=L.layerGroup().addTo(map);
 let points=[],active=-1,walking=[],eve=false;
 const pos=p=>[p.lat,p.lng];
 const isHK=p=>p.lat<30;
 const distance=(a,b)=>map.distance(pos(a),pos(b));
 const tool=(id,value)=>$(id).setAttribute('aria-pressed',String(value));
 function fit(list){
  if(!list.length)return;
  const bounds=L.latLngBounds(list.map(pos));
  map.fitBounds(bounds,{maxZoom:eve||isHK(list[0])?10:16,paddingTopLeft:[38,42],paddingBottomRight:[58,48],animate:false});
 }
 function draw(rows,index,day){
  active=index;eve=day==='eve';
  map.invalidateSize({pan:false});lines.clearLayers();
  points=rows.map((r,i)=>({...r.point,i,place:r.place,mode:r.mode})).filter(p=>Number.isFinite(p.lat)&&Number.isFinite(p.lng));
  const selected=points.find(p=>p.i===active);
  const parts=[];
  points.forEach((p,i)=>{
   const a=points[i-1];
   if(!a||distance(a,p)>4500)parts.push([]);
   parts.at(-1).push(p);
   if(!a||p.i!==a.i+1||isHK(a)!==isHK(p)||['stay','pending','flight'].includes(p.mode))return;
   L.polyline([pos(a),pos(p)],{interactive:false,color:'#fff',weight:6,opacity:.92}).addTo(lines);
   L.polyline([pos(a),pos(p)],{interactive:false,color:'#1162a0',weight:3.6,dashArray:'6 7'}).addTo(lines);
  });
  walking=parts.filter(list=>!isHK(list[0])).sort((a,b)=>new Set(b.map(p=>p.place)).size-new Set(a.map(p=>p.place)).size)[0]||[];
  $('walk').hidden=eve||walking.length<2;
  $('fit').textContent=['d1','d8'].includes(day)?'日本段':'全程';
  tool('fit',!selected);tool('walk',false);
  if(selected)map.setView(pos(selected),isHK(selected)?10:16,{animate:false});
  else fit(points.filter(p=>eve||!isHK(p)));
  paint();
 }
 function paint(){
  pins.clearLayers();
  const size=map.getSize();
  if(!size.x||!size.y)return;
  const groups=[];
  // Merge nearby pins in screen coordinates, keeping the selected stop at its exact position.
  for(const p of [...points].sort((a,b)=>(b.i===active)-(a.i===active))){
   const pixel=map.latLngToContainerPoint(pos(p));
   if(pixel.x<0||pixel.y<0||pixel.x>size.x||pixel.y>size.y)continue;
   const group=groups.find(g=>pixel.distanceTo(g.pixel)<43);
   if(group)group.items.push(p);else groups.push({pixel,p,items:[p]});
  }
  const occupied=groups.map(({pixel:{x,y}})=>[x-21,y-21,x+21,y+21]);
  occupied.push([size.x-62,0,size.x,108]);
  for(const {p,pixel:{x,y},items} of groups){
   const el=document.createElement('div');
   el.className='pin'+(p.i===active?' active':'');
   const different=items.some(t=>t.name!==p.name);
   const label=different&&p.i!==active&&map.getZoom()<13?(window.HKOfflineBasemap.coverage(p)[0]||p.name):p.name;
   el.textContent=String(p.i+1);
   if(items.length>1){
    const count=document.createElement('sup');count.textContent='+'+(items.length-1);el.append(count);
   }
   const text=label.replace('千岁站与新千岁机场',p.place==='chitose'?'JR千岁站':'新千岁机场').replace('温泉 / 冰涛祭一带','冰涛祭').replace('冰雕会场一带','').replace(' / JR机场站','').replace('南侧校园','').replace('Route Inn 札幌站前北口','北口酒店');
   const w=Math.min(149,text.length*14+16),h=text.length>9?48:28;
   for(const [left,top] of [[24,-h/2],[-w-24,-h/2],[-w/2,-h-24],[-w/2,24]]){
    const box=[x+left,y+top,x+left+w,y+top+h];
    if(box[0]<3||box[1]<3||box[2]>size.x-3||box[3]>size.y-24)continue;
    if(occupied.some(b=>b[0]<box[2]&&b[2]>box[0]&&b[1]<box[3]&&b[3]>box[1]))continue;
    occupied.push(box);
    const span=document.createElement('span');span.textContent=text;
    span.style.cssText='left:'+(left+17)+'px;top:'+(top+17)+'px;width:'+w+'px';el.append(span);break;
   }
   const names=items.map(v=>(v.i+1)+' '+v.name).join('、');
   const marker=L.marker(pos(p),{title:names,icon:L.divIcon({className:'poi',html:el,iconSize:[44,44]})}).addTo(pins);
   marker.getElement().setAttribute('aria-label',names);
   marker.on('click',()=>onSelect(items.length>1&&active===p.i?items.slice(1).find(v=>v.i>active)?.i??items[1].i:p.i));
  }
 }
 map.on('moveend resize',paint);
 new ResizeObserver(()=>{if($('geo').clientWidth)map.invalidateSize()}).observe($('geo'));
 return {map,draw,walk(){
  active=-1;tool('walk',true);tool('fit',false);showCard(walking[0].i);fit(walking);paint();
 }};
};
