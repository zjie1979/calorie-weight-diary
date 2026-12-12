'use strict';
const $=id=>document.getElementById(id),KEY='calorieWeight.v1';
const localDate=d=>`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
const meals={breakfast:'早餐',lunch:'午餐',dinner:'晚餐',snack:'加餐'};
const defaultBoxes=()=>[];let favoriteDraft=Object.create(null);const listPages={};
let today=localDate(new Date());let data={version:1,days:{},base:null,boxes:defaultBoxes(),favorites:[],combos:[]},editing=null;
try{const raw=localStorage.getItem(KEY);if(raw){data=validate(JSON.parse(raw));}}catch(e){alert('本地记录读取失败。请勿覆盖记录；可尝试从备份恢复。');throw e;}
function validDate(s){if(typeof s!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(s))return false;const d=new Date(s+'T12:00:00');return !isNaN(d)&&localDate(d)===s;}
function num(n,max=100000){return typeof n==='number'&&Number.isFinite(n)&&n>=0&&n<=max;}
function validate(x){if(!x||x.version!==1||!x.days||typeof x.days!=='object'||Array.isArray(x.days))throw Error('备份格式不正确');if(Object.keys(x.days).length>20000)throw Error('备份过大');for(const [date,d]of Object.entries(x.days)){if(!validDate(date)||!d||!Array.isArray(d.foods)||typeof d.complete!=='boolean'||d.foods.length>2000)throw Error('日期记录格式不正确');if(d.weight!==null&&(!num(d.weight,2000)||d.weight<1))throw Error('体重格式不正确');if(d.burn!==null&&!num(d.burn))throw Error('消耗格式不正确');if(d.plan!==undefined&&(!d.plan||!num(d.plan.target)||d.plan.target<450||!num(d.plan.reserve)||d.plan.reserve<450||d.plan.reserve>d.plan.target||typeof d.plan.dinnerStarted!=='boolean'))throw Error('摄入计划格式不正确');if(d.mealPlans!==undefined&&(!d.mealPlans||typeof d.mealPlans!=='object'||Object.entries(d.mealPlans).some(([k,v])=>!Object.hasOwn(meals,k)||(v!==null&&!num(v)))))throw Error('餐次计划格式不正确');for(const f of d.foods){if(f.meal!==undefined&&f.meal!==''&&!Object.hasOwn(meals,f.meal))throw Error('餐次格式不正确');if(!f||typeof f.id!=='string'||typeof f.name!=='string'||!f.name.trim()||f.name.length>60||!num(f.kcal)||!num(f.input)||!['total','density'].includes(f.mode)||(f.grams!==null&&!num(f.grams))||(f.mode==='density'&&(!f.grams||Math.abs(f.kcal-f.input*f.grams/100)>.01)))throw Error('食物记录格式不正确');if(f.favoritePortion!==undefined){const portion=f.favoritePortion;if(!portion||!num(portion.amount)||portion.amount<=0||!['g','piece'].includes(portion.unit)||!num(portion.base)||portion.base<=0||!num(portion.baseKcal))throw Error('常吃食物份量格式不正确');}if(f.weighing!==undefined){const w=f.weighing;if(!w||typeof w.boxName!=='string'||!num(w.tare)||!num(w.gross)||f.grams===null||Math.abs(w.gross-w.tare-f.grams)>.01)throw Error('称重记录格式不正确');}}}if(x.base!==null&&(!x.base||!validDate(x.base.date)||!num(x.base.weight,2000)||x.base.weight<1))throw Error('起点格式不正确');if(x.boxes!==undefined&&(!Array.isArray(x.boxes)||x.boxes.length>200||new Set(x.boxes.map(b=>b.id)).size!==x.boxes.length||x.boxes.some(b=>!b||typeof b.id!=='string'||typeof b.name!=='string'||!b.name.trim()||b.name.length>60||(b.tare!==null&&!num(b.tare))||(b.deleted!==undefined&&typeof b.deleted!=='boolean'))))throw Error('盒子格式不正确');if(x.favorites!==undefined&&(!Array.isArray(x.favorites)||x.favorites.length>500||x.favorites.some(f=>!f||typeof f.id!=='string'||typeof f.name!=='string'||!f.name.trim()||f.name.length>60||!['g','piece'].includes(f.unit)||!num(f.base)||f.base<=0||!num(f.kcal)||(f.deleted!==undefined&&typeof f.deleted!=='boolean'))||new Set(x.favorites.map(f=>f.id)).size!==x.favorites.length))throw Error('常吃食物格式不正确');return {version:1,days:x.days,base:x.base,boxes:x.boxes??defaultBoxes(),favorites:x.favorites??[],combos:checkedCombos(x.combos)};}
function day(date=$('date').value){return data.days[date]||{foods:[],weight:null,burn:null,complete:false};}
function save(next){try{localStorage.setItem(KEY,JSON.stringify(next));data=next;return true;}catch(e){toast('保存失败：设备存储不可用，请导出备份');return false;}}
function toast(s){$('toast').textContent=s;$('toast').style.display='block';clearTimeout(toast.timer);toast.timer=setTimeout(()=>$('toast').style.display='none',1850);}
function remainingCalories(d){return d.burn===null?null:d.burn-500-total(d);}
function total(d){return d.foods.reduce((s,f)=>s+f.kcal,0);}
function fmt(n){return n.toLocaleString('zh-CN',{maximumFractionDigits:1});}
function dates3(date){const a=[];const d=new Date(date+'T12:00:00');for(let i=0;i<3;i++){a.push(localDate(d));d.setDate(d.getDate()-1);}return a;}
function stats(date){const ds=dates3(date).map(d=>day(d));const cs=ds.filter(d=>d.complete||d.foods.length);const start=new Date(date+'T12:00:00');start.setDate(start.getDate()-6);const first=localDate(start);const ws=Object.entries(data.days).filter(([key,d])=>key>=first&&key<=date&&d.weight!==null).map(([,d])=>d);return {cal:cs.length?cs.reduce((s,d)=>s+total(d),0)/cs.length:null,weight:ws.length?ws.reduce((s,d)=>s+d.weight,0)/ws.length:null,calCount:cs.length,weightCount:ws.length};}
function estimate(date){if(!data.base||date<data.base.date)return null;const entries=Object.entries(data.days).filter(([k,d])=>k>=data.base.date&&k<=date&&d.burn!==null);let defaults=0,unfinished=0;const deficit=entries.reduce((sum,[k,d])=>{if(!d.foods.length&&!d.complete){defaults++;return sum+500;}if(!d.complete)unfinished++;return sum+d.burn-total(d);},0);const days=Math.round((new Date(date+'T12:00:00')-new Date(data.base.date+'T12:00:00'))/86400000)+1;return {deficit,weight:data.base.weight-deficit/3000,count:entries.length,days,defaults,unfinished};}
function mealComparison(d){return Object.keys(meals).map(key=>{const plan=d.mealPlans?.[key]??null,actual=d.foods.filter(f=>f.meal===key).reduce((sum,f)=>sum+f.kcal,0);return {key,plan,actual,delta:plan===null?null:Math.round((actual-plan)*100)/100};});}
function updateMealPlanTotal(){let total=0,count=0;for(const key of Object.keys(meals)){const raw=$('plan-'+key).value;if(raw!==''&&num(Number(raw))){total+=Number(raw);count++;}}$('mealPlanTotal').textContent=count?fmt(total)+' 大卡':'—';$('mealPlanTotalHint').textContent=count===4?'已填写四项计划，合计为全天计划热量。':count?'已填写 '+count+'/4 项；当前为已填项目合计。':'填写各餐计划后自动合计。';}
function renderMeals(d){$('mealSummary').replaceChildren();for(const m of mealComparison(d)){$('plan-'+m.key).value=m.plan??'';const tr=document.createElement('tr');for(const value of [meals[m.key],m.plan===null?'未设':fmt(m.plan),fmt(m.actual),m.delta===null?'—':m.delta>0?'超标 '+fmt(m.delta):m.delta===0?'刚好':'剩余 '+fmt(-m.delta)]){const td=document.createElement('td');td.textContent=value;tr.append(td);}if(m.delta>0)tr.style.color='#a44f2b';$('mealSummary').append(tr);}updateMealPlanTotal();const un=d.foods.filter(f=>!f.meal),plans=mealComparison(d),allSet=plans.every(m=>m.plan!==null),planned=plans.reduce((sum,m)=>sum+(m.plan??0),0);$('mealUnclassified').textContent='单位：大卡。'+(allSet?'四餐计划合计 '+fmt(planned)+'；已记录总摄入 '+fmt(total(d))+'。':'未设计划的餐次暂不判断超标。')+(un.length?'有 '+un.length+' 条食物未分类，共 '+fmt(un.reduce((sum,f)=>sum+f.kcal,0))+' 大卡，请修改餐次后再比较。':'');}
function paginateList(id,size){const root=$(id);if(!root)return;const items=[...root.children],pages=Math.max(1,Math.ceil(items.length/size));listPages[id]=Math.min(listPages[id]||0,pages-1);let controls=$(id+'-pagination');if(!controls){controls=document.createElement('div');controls.id=id+'-pagination';controls.className='pagination';const anchor=root.tagName==='TBODY'?root.closest('.tablewrap'):root;anchor.insertAdjacentElement('afterend',controls);}const draw=()=>{items.forEach((item,index)=>item.hidden=index<listPages[id]*size||index>=(listPages[id]+1)*size);controls.replaceChildren();controls.hidden=pages<=1;if(pages<=1)return;for(const [label,delta]of [['上一页',-1],['下一页',1]]){const bt=document.createElement('button');bt.type='button';bt.textContent=label;bt.className='secondary';bt.disabled=listPages[id]+delta<0||listPages[id]+delta>=pages;bt.onclick=()=>{listPages[id]+=delta;draw();};controls.append(bt);if(delta===-1){const status=document.createElement('span');status.textContent=(listPages[id]+1)+' / '+pages;status.setAttribute('aria-live','polite');controls.append(status);}}};draw();}
function render(){const date=$('date').value,d=day(),s=stats(date);renderMeals(d);renderFavorites();renderDashboard(date,d);
$('avgCalories').textContent=s.cal===null?'—':fmt(s.cal)+' 大卡';$('avgWeight').textContent=s.weight===null?'—':s.weight.toFixed(2)+' 斤';$('calDays').textContent=`${s.calCount}/3 天有记录`;$('weightDays').textContent=`${s.weightCount}/7 天有记录`;$('weight').value=d.weight??'';$('burn').value=d.burn??'';$('complete').checked=d.complete;$('baseDate').value=data.base?.date||today;$('baseWeight').value=data.base?.weight??'';
$('foods').replaceChildren();if(!d.foods.length){const p=document.createElement('p');p.className='hint';p.textContent='还没有热量记录，选择餐次并填写热量。';$('foods').append(p);}for(const f of [...d.foods].reverse()){const row=document.createElement('div');row.className='food';const left=document.createElement('div'),b=document.createElement('b'),p=document.createElement('p');b.textContent=f.favoritePortion||f.comboName?f.name:(meals[f.meal]||'未分类热量');p.textContent=(f.comboName?f.comboName+' · ':'')+(meals[f.meal]||'未分类')+' · '+fmt(f.kcal)+' 大卡'+(f.favoritePortion?' · '+fmt(f.favoritePortion.amount)+(f.favoritePortion.unit==='g'?' 克':' 个'):'');left.append(b,p);const actions=document.createElement('div');for(const [label,fn] of [['修改',()=>edit(f)],['删除',()=>remove(f.id)]]){const bt=document.createElement('button');bt.textContent=label;bt.setAttribute('aria-label',label+(meals[f.meal]||'未分类')+'热量记录');bt.onclick=fn;actions.append(bt);}row.append(left,actions);$('foods').append(row);}
paginateList('foods',5);const e=estimate(date);$('deficit').textContent=e?fmt(e.deficit)+' 大卡':'—';$('prediction').textContent=e&&e.count?(e.weight>0?e.weight.toFixed(2)+' 斤':'超出估算范围'):'—';$('coverage').textContent=e?`已计入 ${e.count}/${e.days} 天，保存记录后自动更新。${e.defaults?e.defaults+' 天未记摄入，暂按每天 500 大卡计划缺口估算。':''}${e.unfinished?e.unfinished+' 天饮食尚未完成，按当前已记录摄入暂估。':''}${e.count<e.days?'未填总消耗的日期未计入。':''}`:'请设置起始日期和体重，所选日期须不早于起点。';
$('history').replaceChildren();for(const date of Object.keys(data.days).sort().reverse()){const d=day(date),tr=document.createElement('tr'),td=document.createElement('td'),bt=document.createElement('button');bt.textContent=date.slice(5);bt.setAttribute('aria-label','查看'+date);bt.onclick=()=>{$('date').value=date;cancelEdit();render();showPage('today');};td.append(bt);tr.append(td);for(const val of [`${fmt(total(d))} / ${d.burn===null?'—':fmt(d.burn)}`,d.weight===null?'—':d.weight.toFixed(2)+' 斤',d.complete?'已完成':'未完成']){const t=document.createElement('td');t.textContent=val;tr.append(t);}$('history').append(tr);}paginateList('history',7);}
const symbols={
  breakfast:'M2 17h20M5 21h14M6 17a6 6 0 0 1 12 0M12 3v5m-8 1 2 2m14-2-2 2',
  lunch:'M17 12a5 5 0 1 1-10 0 5 5 0 1 1 10 0M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5',
  dinner:'M20 15A9 9 0 0 1 9 4a9 9 0 1 0 11 11ZM17 3v6M14 6h6',
  snack:'M3 8h14v5a7 7 0 0 1-14 0ZM17 9h2a3 3 0 0 1 0 6h-2M7 2v2m5-2v2'
};
function shift(date,n){
  const time=new Date(date+'T12:00:00');
  time.setDate(time.getDate()+n);
  return localDate(time);
}
function dateText(key){
  const d=new Date(key+'T12:00:00');
  return (d.getFullYear()===new Date().getFullYear()?'':d.getFullYear()+'/')+(d.getMonth()+1)+'月'+d.getDate()+'日';
}
function previousMatch(check){
  return Object.keys(data.days).filter(k=>k<$('date').value).sort().reverse().find(k=>check(day(k)));
}
function renderDashboard(date,d){
  const current=date===localDate(new Date());
  $('dateLabel').textContent=dateText(date)+(date.slice(0,4)===localDate(new Date()).slice(0,4)?' 周'+'日一二三四五六'[new Date(date+'T12:00:00').getDay()]:'');
  $('goToday').hidden=current;
  $('dayTitle').textContent=(current?'今日':'当日')+'摄入'+(d.complete?' · 已完成':'');
  $('intake').textContent=fmt(total(d));
  $('intake').classList.toggle('long',fmt(total(d)).length>6);
  const left=remainingCalories(d);
  $('remainingLabel').textContent=left!==null&&left<0?'高于参考':'剩余参考';
  $('dailyRemaining').textContent=left===null?'填消耗 ›':fmt(Math.abs(left));
  $('gapLabel').textContent=d.complete?'净缺口':'暂估缺口';
  $('balance').textContent=d.burn===null?'—':fmt(d.burn-total(d));
  const target=d.burn===null?null:d.burn-500;
  $('meter').hidden=target===null;
  $('meter').firstElementChild.style.width=(target>0?Math.min(100,total(d)/target*100):total(d)?100:0)+'%';
  $('bodyWeight').textContent=d.weight===null?'待填':fmtWeight(d.weight)+' 斤';
  $('bodyBurn').textContent=d.burn===null?'待填':fmt(d.burn)+' 大卡';
  $('logCount').textContent=d.foods.length+' 笔';
  $('logTotal').textContent=fmt(total(d))+' 大卡';
  $('recordSummary').textContent='明细 · '+fmt(total(d))+' 大卡 ›';
  $('mealRows').replaceChildren();
  for(const {key,actual,plan,delta} of mealComparison(d)){
    const row=document.createElement('button');
    row.className='meal-row '+key;
    const has=d.foods.some(f=>f.meal===key);
    const sub=plan===null?(has?'已记录':'待记录'):'计划 '+fmt(plan);
    const diff=delta===null?'':delta>0.00001?'超 '+fmt(delta):delta<-.00001?'余 '+fmt(-delta):'刚好';
    row.innerHTML='<i><svg viewBox="0 0 24 24"><path d="'+symbols[key]+'"/></svg></i>'+
     '<span>'+meals[key]+'<small>'+sub+'</small></span><div><b>'+fmt(actual)+'</b> 大卡'+
     (diff?'<small class="'+(delta>0?'over':'')+'">'+diff+'</small>':'')+'</div><em>＋</em>';
    row.onclick=()=>openMeal(key);
    $('mealRows').append(row);
  }
  const other=d.foods.filter(f=>!f.meal);
  $('uncategorized').hidden=!other.length;
  $('uncategorized').textContent='未分类 '+fmt(total({foods:other}))+' 大卡 · 去明细 ›';
  const from=previousMatch(rec=>Object.values(rec.mealPlans||{}).some(x=>x!==null));
  $('reusePlan').hidden=!from;
  if(from){
    $('reusePlan').textContent='沿用 '+dateText(from)+' 的计划';
    $('reusePlan').onclick=()=>{
      for(const k in meals)$('plan-'+k).value=day(from).mealPlans[k]??'';
      updateMealPlanTotal();
      toast('已填入，确认后点保存');
    };
  }
  $('saveMealSet').hidden=!d.foods.some(f=>f.meal);
  if(!$('page-combos').hidden)renderCombos();
  drawCurve(date);
  selectMeal($('meal').value);
}
function fmtWeight(n){return Number(n.toFixed(2)).toString()}
function drawCurve(date){
  const values=Array.from({length:7},(_,i)=>day(shift(date,i-6)).weight);
  const a=values.filter(v=>v!==null);
  const min=Math.min(...a),max=Math.max(...a);
  let svg='',prev=null;
  values.forEach((v,i)=>{
    const x=25+i*45;
    svg+='<path d="M'+x+' 19v54" stroke="#e4ede7" stroke-dasharray="3 3"/><text x="'+x+'" y="92">'+shift(date,i-6).slice(5).replace('-','/')+'</text>';
    if(v===null){prev=null;return}
    const y=max===min?45:68-42*(v-min)/(max-min);
    if(prev)svg+='<path d="M'+prev+' L'+x+' '+y+'" stroke="#348665" stroke-width="2.5"/>';
    svg+='<circle cx="'+x+'" cy="'+y+'" r="4.5" fill="#22815e" stroke="#fff" stroke-width="2"/><text class="val" x="'+x+'" y="'+(y-10)+'">'+fmtWeight(v)+'</text>';
    prev=x+' '+y;
  });
  $('curve').innerHTML=svg+(a.length?'':'<text x="160" y="49">记录体重后，这里会显示变化</text>');
}
function selectMeal(key){
  $('meal').value=key;
  document.querySelectorAll('[data-meal]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.meal===key)));
  $('moreRecord').hidden=!!editing;
  $('repeat').hidden=true;
  if(editing)return;
  $('favoriteMeal').value=key;
  if(!key)return;
  const from=previousMatch(rec=>rec.foods.some(f=>f.meal===key));
  if(!from)return;
  const items=day(from).foods.filter(f=>f.meal===key);
  const sum=fmt(total({foods:items}));
  $('repeat').hidden=false;
  $('repeatTitle').textContent='上次的'+meals[key];
  $('repeatDate').textContent=dateText(from);
  $('repeatItems').textContent=items.slice(0,4).map(f=>f.favoritePortion?f.name+' '+fmt(f.favoritePortion.amount)+(f.favoritePortion.unit==='g'?'克':'个'):fmt(f.kcal)+' 大卡').join('、')+(items.length>4?' 等':'')+' · 共 '+items.length+' 笔';
  $('repeatAction').textContent='再记一次 · '+sum+' 大卡';
  $('repeatAction').onclick=()=>{
    if(!confirm('将 '+from+' 的'+meals[key]+'（'+items.length+' 笔，'+sum+' 大卡）追加到 '+$('date').value+'？当天原记录保留。'))return;
    const d=structuredClone(day());
    if(d.foods.length+items.length>2000)return toast('当天记录已满');
    d.foods.push(...items.map(f=>({...structuredClone(f),id:crypto.randomUUID()})));
    saveFoods(d,'已追加'+meals[key]+' '+sum+' 大卡');
  };
}
function openMeal(key){
  if(editing&& !confirm('放弃这次修改，改记'+meals[key]+'？'))return;
  if(editing)cancelEdit();
  selectMeal(key);
  showPage('record');
}
function cancelEdit(){
  editing=null;
  $('foodForm').reset();
  $('portionLabel').hidden=true;
  $('portionEdit').disabled=true;
  $('kcal').readOnly=false;
  $('foodHint').textContent='';
  $('recordTitle').textContent='记一笔';
  $('add').textContent='保存记录';
  $('cancel').hidden=true;
  selectMeal('');
}
function edit(f){
  editing=f.id;
  selectMeal(f.meal||'');
  $('recordTitle').textContent=f.favoritePortion?f.name:'修改记录';
  $('kcal').value=f.kcal;
  const portion=f.favoritePortion;
  $('portionLabel').hidden=!portion;
  $('portionEdit').disabled=!portion;
  $('kcal').readOnly=false;
  if(portion){
    $('portionName').textContent=portion.unit==='g'?'实际重量（克）':'实际个数（个）';
    $('portionEdit').value=portion.amount;
    $('foodHint').textContent='按记录时的份量换算，每 '+portion.base+(portion.unit==='g'?' 克':' 个')+' 为 '+portion.baseKcal+' 大卡。可手动修正本笔热量。';
    $('portionEdit').oninput=()=>{
      try{$('kcal').value=portionCalories({base:portion.base,kcal:portion.baseKcal},Number($('portionEdit').value))}
      catch{$('kcal').value=''}
    };
  }
  $('add').textContent='保存修改';
  $('cancel').hidden=false;
  showPage('record');
  $(portion?'portionEdit':'kcal').focus();
}
function saveFoods(d,message){
  d.complete=false;
  const next=structuredClone(data);
  next.days[$('date').value]=d;
  if(save(next)){
    const changed=!!editing;
    cancelEdit(); listPages.foods=0; render();
    showPage(changed?'log':'today');
    toast(message);
  }
}
function submitFood(e){
  e.preventDefault();
  const key=$('meal').value, kcal=Math.round(Number($('kcal').value)*100)/100;
  if(!Object.hasOwn(meals,key))return toast('请先点选餐次');
  if(!num(kcal)||$('kcal').value==='')return toast('请检查热量或份量');
  const d=structuredClone(day()),old=editing?d.foods.find(f=>f.id===editing):null;
  if(editing&&!old)return toast('记录已变化，请重新打开明细');
  if(!old&&d.foods.length>=2000)return toast('当天记录已满');
  const f=old||{id:crypto.randomUUID(),grams:null,name:meals[key]};
  if(f.favoritePortion){
    f.favoritePortion.amount=Number($('portionEdit').value);
    if(f.favoritePortion.unit==='g')f.grams=f.favoritePortion.amount;
  }else if(Object.values(meals).includes(f.name)||f.name==='热量记录')f.name=meals[key];
  Object.assign(f,{meal:key,kcal,input:kcal,mode:'total'});
  if(!old)d.foods.push(f);
  saveFoods(d,old?'已更新这笔记录':'已记入'+meals[key]+' '+fmt(kcal)+' 大卡');
}
function setDate(key){
  const next=validDate(key)?key:localDate(new Date());
  comboTarget='';
  $('date').value=next;
  listPages.foods=0;
  favoriteDraft=Object.create(null);$('favoriteMeal').value='';
  cancelEdit();render();
}
function remove(id){if(!confirm('删除这条食物记录？'))return;const next=structuredClone(data),d=structuredClone(day());d.foods=d.foods.filter(f=>f.id!==id);d.complete=false;next.days[$('date').value]=d;if(save(next)){cancelEdit();render();toast('已删除，请重新确认当天饮食完成');}}
$('date').value=today;
$('date').onchange=()=>setDate($('date').value);
$('prevDate').onclick=()=>setDate(shift($('date').value,-1));
$('nextDate').onclick=()=>setDate(shift($('date').value,1));
$('goToday').onclick=()=>setDate(localDate(new Date()));
$('cancel').onclick=()=>{cancelEdit();showPage('log')};
$('foodForm').onsubmit=submitFood;
document.querySelectorAll('[data-meal]').forEach(b=>b.onclick=()=>selectMeal(b.dataset.meal));
$('chooseFoods').onclick=()=>{$('favoriteMeal').value=$('meal').value;showPage('favorites')};
$('searchFood').oninput=()=>{listPages.favoritePicker=0;renderFavoritePicker()};
$('favoriteMeal').onchange=()=>{if(!editing)selectMeal($('favoriteMeal').value)};
$('dayForm').onsubmit=e=>{e.preventDefault();const next=structuredClone(data),d=structuredClone(day());d.weight=$('weight').value===''?null:Number($('weight').value);d.burn=$('burn').value===''?null:Number($('burn').value);d.complete=$('complete').checked;if(d.complete&&!d.foods.length&&!confirm('当天没有食物记录，确认摄入为 0 大卡？'))return;next.days[$('date').value]=d;if(save(next)){render();toast('当天数据已保存');showPage('today');}};
for(const key of Object.keys(meals))$('plan-'+key).addEventListener('input',updateMealPlanTotal);
$('mealPlanForm').onsubmit=e=>{e.preventDefault();const next=structuredClone(data),d=structuredClone(day()),mealPlans={};for(const key of Object.keys(meals)){const raw=$('plan-'+key).value;mealPlans[key]=raw===''?null:Number(raw);if(mealPlans[key]!==null&&!num(mealPlans[key]))return toast('请填写有效热量计划');}d.mealPlans=mealPlans;next.days[$('date').value]=d;if(save(next)){render();toast('各餐计划已保存');showPage('meals');}};
$('baseForm').onsubmit=e=>{e.preventDefault();const next=structuredClone(data);next.base={date:$('baseDate').value,weight:Number($('baseWeight').value)};if(save(next)){render();toast('估算起点已保存');}};
$('export').onclick=()=>{const blob=new Blob([JSON.stringify(data,null,2)],{type:'application/json'}),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download='轻记热量备份-'+today+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),10000);};
$('import').onchange=async e=>{const file=e.target.files[0];if(!file)return;try{if(file.size>10000000)throw Error('备份文件过大');const imported=validate(JSON.parse(await file.text()));if(!confirm('导入并合并备份？同日记录和相同编号的套餐将以备份为准。建议先导出当前数据。'))return;const next={version:1,days:{...data.days,...imported.days},base:imported.base||data.base,boxes:[...data.boxes.filter(b=>!imported.boxes.some(i=>i.id===b.id)),...imported.boxes],favorites:[...data.favorites.filter(f=>!imported.favorites.some(i=>i.id===f.id)),...imported.favorites],combos:[...data.combos.filter(c=>!imported.combos.some(i=>i.id===c.id)),...imported.combos]};if(save(validate(next))){favoriteDraft=Object.create(null);cancelEdit();render();toast('备份已导入');}}catch(err){toast('导入失败：'+err.message);}finally{e.target.value='';}};
function portionCalories(food,amount){if(!num(amount)||amount<=0||!num(food.base)||food.base<=0||!num(food.kcal))throw Error('请填写有效的重量或个数');const kcal=amount/food.base*food.kcal;if(!num(kcal))throw Error('热量超出记录范围');return Math.round(kcal*100)/100;}
function favoriteBatch(){return data.favorites.filter(f=>!f.deleted&&Object.hasOwn(favoriteDraft,f.id)).map(food=>{const amount=Number(favoriteDraft[food.id]);return {food,amount,kcal:portionCalories(food,amount)};});}
function favoritePreview(){let count=0,sum=0,invalid=0;for(const food of data.favorites.filter(f=>!f.deleted)){const selected=Object.hasOwn(favoriteDraft,food.id),output=document.getElementById('portion-'+food.id);if(!selected){if(output)output.textContent='';continue;}count++;try{const kcal=portionCalories(food,Number(favoriteDraft[food.id]));sum+=kcal;if(output)output.textContent=fmt(kcal)+' 大卡';}catch(e){invalid++;if(output)output.textContent='请填有效数量';}}$('favoriteBatchTotal').textContent=invalid?'待完善数量':fmt(Math.round(sum*100)/100)+' 大卡';$('favoritePickStatus').textContent='已选 '+count+' 种'+(invalid?'，请完善数量':' · 合计 '+fmt(Math.round(sum*100)/100)+' 大卡');$('favoriteReview').replaceChildren();for(const food of data.favorites.filter(f=>!f.deleted&&Object.hasOwn(favoriteDraft,f.id))){const line=document.createElement('p');line.className='hint';line.textContent=food.name+' · '+favoriteDraft[food.id]+(food.unit==='g'?' 克':' 个');$('favoriteReview').append(line);}paginateList('favoriteReview',4);$('favoritePreview').textContent=invalid?'已选 '+count+' 种，其中 '+invalid+' 种数量无效；填写完整后才能计入。':count?'已选 '+count+' 种，将一次计入所选餐次。':'勾选食物，分别填写重量或个数。';$('reviewButton').disabled=$('favoriteBatchAdd').disabled=!count||!!invalid;}
function renderFavoritePicker(){$('favoritePicker').replaceChildren();const query=$('searchFood').value.trim().toLowerCase();const active=data.favorites.filter(f=>!f.deleted&&f.name.toLowerCase().includes(query));if(!active.length){const hint=document.createElement('p');hint.className='hint';hint.textContent=query?'没有匹配的食物，换个名字试试。':'点右上角「新增」，保存常吃食物和份量。';$('favoritePicker').append(hint);}for(const food of active){const selected=Object.hasOwn(favoriteDraft,food.id),row=document.createElement('div');row.className='favorite-pick';const label=document.createElement('label');label.className='check';const check=document.createElement('input');check.type='checkbox';check.checked=selected;check.setAttribute('aria-label','勾选'+food.name);const title=document.createElement('span');title.textContent=food.name+' · '+fmt(food.base)+(food.unit==='g'?'克':'个')+' / '+fmt(food.kcal)+'大卡';label.append(check,title);const amountLabel=document.createElement('label');amountLabel.textContent=food.unit==='g'?'实际重量（克）':'实际个数（个）';const input=document.createElement('input');input.type='number';input.min='0.01';input.max='100000';input.step='any';input.inputMode='decimal';input.disabled=!selected;input.value=selected?favoriteDraft[food.id]:food.base;input.setAttribute('aria-label',food.name+(food.unit==='g'?'重量（克）':'个数（个）'));const output=document.createElement('p');output.className='hint';output.id='portion-'+food.id;amountLabel.append(input);row.append(label,amountLabel,output);check.onchange=()=>{if(check.checked)favoriteDraft[food.id]=input.value||String(food.base);else delete favoriteDraft[food.id];input.disabled=!check.checked;favoritePreview();};input.oninput=()=>{favoriteDraft[food.id]=input.value;favoritePreview();};$('favoritePicker').append(row);}paginateList('favoritePicker',2);favoritePreview();}
function renderFavorites(){$('favoriteList').replaceChildren();if(!data.favorites.length){const hint=document.createElement('p');hint.className='hint';hint.textContent='还没有常吃食物，点下方按钮添加。';$('favoriteList').append(hint);}for(const food of data.favorites){const row=document.createElement('div');row.className='food favorite-row';const info=document.createElement('div'),title=document.createElement('b'),desc=document.createElement('p');title.textContent=food.name;desc.textContent=food.deleted?'已删除':`${fmt(food.base)} ${food.unit==='g'?'克':'个'} · ${fmt(food.kcal)} 大卡`;info.append(title,desc);const actions=document.createElement('div');const addButton=(label,fn)=>{const bt=document.createElement('button');bt.type='button';bt.textContent=label;bt.setAttribute('aria-label',label+'常吃食物'+food.name);bt.onclick=fn;actions.append(bt);};if(!food.deleted){addButton('修改',()=>{$('favoriteId').value=food.id;$('favoriteName').value=food.name;$('favoriteBase').value=food.base;$('favoriteUnit').value=food.unit;$('favoriteCalories').value=food.kcal;showPage('foodedit');$('favoriteEditor').open=true;$('favoriteCancel').hidden=false;$('favoriteName').focus();});}addButton(food.deleted?'恢复':'删除',()=>{const next=structuredClone(data);next.favorites=next.favorites.map(f=>f.id===food.id?{...f,deleted:!food.deleted}:f);if(save(next)){delete favoriteDraft[food.id];if($('favoriteId').value===food.id)$('favoriteCancel').click();renderFavorites();toast(food.deleted?'已恢复':'已删除，可恢复；历史摄入记录保留');}});row.append(info,actions);$('favoriteList').append(row);}paginateList('favoriteList',5);renderFavoritePicker();}
$('favoriteCancel').onclick=()=>{$('favoriteForm').reset();$('favoriteId').value='';$('favoriteCancel').hidden=true;};
$('favoriteForm').onsubmit=e=>{e.preventDefault();const name=$('favoriteName').value.trim(),base=Number($('favoriteBase').value),kcal=Number($('favoriteCalories').value),unit=$('favoriteUnit').value,id=$('favoriteId').value||crypto.randomUUID();if(!name||!num(base)||base<=0||!num(kcal)||!['g','piece'].includes(unit))return toast('请填写食物名称、有效参考数量和热量');if(!$('favoriteId').value&&data.favorites.length>=500)return toast('最多保存 500 种常吃食物');const next=structuredClone(data),food={id,name,base,kcal,unit},index=next.favorites.findIndex(f=>f.id===id);if(index<0)next.favorites.push(food);else next.favorites[index]=food;if(save(next)){delete favoriteDraft[id];$('searchFood').value='';$('favoriteCancel').click();renderFavorites();showPage('favorites');toast('常吃食物已保存');}};
$('favoriteEatForm').onsubmit=e=>{e.preventDefault();const meal=$('favoriteMeal').value;if(!Object.hasOwn(meals,meal))return toast('请选择餐次');let items;try{items=favoriteBatch();}catch(err){return toast(err.message);}if(!items.length)return toast('请至少勾选一种食物');const next=structuredClone(data),d=structuredClone(day());if(d.foods.length+items.length>2000)return toast('当天记录过多，请先整理');let sum=0;for(const {food,amount,kcal} of items){sum+=kcal;d.foods.push({id:crypto.randomUUID(),name:food.name,meal,kcal,input:kcal,mode:'total',grams:food.unit==='g'?amount:null,favoritePortion:{amount,unit:food.unit,base:food.base,baseKcal:food.kcal}});}d.complete=false;next.days[$('date').value]=d;if(save(next)){favoriteDraft=Object.create(null);if(!editing)selectMeal('');$('favoriteMeal').value='';$('searchFood').value='';listPages.foods=0;listPages.favoritePicker=0;render();showPage('today');toast('已计入 '+$('date').value+' '+meals[meal]+'：'+items.length+' 种，共 '+fmt(sum)+' 大卡');}};

// Store the energy of the saved portion so later food-library edits
// cannot silently change a preset or any previously logged meal.
let comboTarget="";
function checkedCombos(list=[]){
  if(!Array.isArray(list)||list.length>500||new Set(list.map(c=>c?.id)).size!==list.length)
    throw Error('套餐列表格式不正确');
  for(const c of list){
    if(!c||typeof c.id!=='string'||!c.id||typeof c.name!=='string'||!c.name.trim()||
       c.name.length>40||!Object.hasOwn(meals,c.meal)||!Array.isArray(c.items)||
       !c.items.length||c.items.length>2000)throw Error('套餐资料不完整');
    for(const item of c.items){
      if(!item||typeof item.name!=='string'||!item.name.trim()||item.name.length>60||
         !['g','piece','kcal'].includes(item.unit)||!num(item.kcal)||
         !num(item.amount)||item.amount<=0)throw Error('套餐食物或份量无效');
    }
  }
  return list;
}
function comboText(tag,text){
  const el=document.createElement(tag);
  el.textContent=text;
  return el;
}
function comboButton(label,style,callback){
  const b=comboText('button',label);
  b.type='button';
  b.className=style;
  b.onclick=callback;
  return b;
}
function comboSum(items){
  return Math.round(items.reduce((s,f)=>s+f.kcal,0)*100)/100;
}
function comboKcal(n){return n.toLocaleString('zh-CN',{maximumFractionDigits:2})+' 大卡'}
function itemText(f){
  return f.name+' '+(f.unit==='kcal'?comboKcal(f.kcal):f.amount+(f.unit==='piece'?' 个':' 克'));
}
function renderCombos(){
  const list=$('comboList');
  $('comboTargetHint').hidden=!comboTarget;
  $('comboTargetHint').textContent=comboTarget?'本次记入'+meals[comboTarget]+'，可点「调整本次」更换餐次。':'';
  list.replaceChildren();
  const available=Object.keys(meals).some(key=>day().foods.some(f=>f.meal===key));
  $('comboFromDay').hidden=$('saveMealSet').hidden=!available;
  $('comboFromDay').textContent='从 '+dateText($('date').value)+' 的记录创建';
  if(!data.combos.length){
    const empty=document.createElement('div');
    empty.className='combo-empty';
    empty.innerHTML='<svg viewBox="0 0 64 64" aria-hidden="true"><rect x="3" y="3" width="58" height="58" rx="20" fill="#e1f0de"/><path d="M12 31h40Q50 46 38 47H26Q14 44 12 31" fill="#227357"/><circle cx="23" cy="25" r="7" fill="#ffb456"/><path d="M31 30Q28 13 47 15Q46 30 31 30" fill="#84b456"/></svg><b>把常吃的一餐存下来</b><p class="hint">比如固定早餐、办公室午餐或盒马晚餐。<br>保存后，点一次就能记下整餐。</p>';
    empty.append(comboButton('新建第一个套餐','',()=>openCombo('new')));
    list.append(empty);
  }
  const target=comboTarget;
  const all=[...data.combos].sort((a,b)=>Number(b.meal===target)-Number(a.meal===target));
  for(const c of all){
    const card=document.createElement('article');
    card.className='combo-card';
    const top=document.createElement('div'),title=document.createElement('h3');
    top.className='rowTitle';
    title.append(comboText('span',meals[c.meal]),document.createTextNode(c.name));
    top.append(title,comboButton('编辑','text',()=>openCombo('edit',c)));
    const desc=comboText('p',c.items.slice(0,4).map(itemText).join('、')+(c.items.length>4?' 等 '+c.items.length+' 项':''));
    desc.className='hint';
    const actions=document.createElement('div');
    actions.className='two';
    const meal=target||c.meal;
    actions.append(comboButton('调整本次','secondary',()=>openCombo('use',{...c,meal})),
      comboButton('记入'+meals[meal]+' · '+comboKcal(comboSum(c.items)),'combo-add',()=>logCombo(c,meal)));
    card.append(top,desc,actions);
    list.append(card);
  }
  paginateList('comboList',3);
}
function logCombo(c,key){
  const d=structuredClone(day());
  const date=$('date').value;
  if(d.foods.length+c.items.length>2000){alert('当天记录过多，未添加套餐。');return}
  if(editing&&!confirm('放弃当前正在修改的记录，改为添加套餐？'))return;
  if(d.foods.some(f=>f.meal===key)&&!confirm(dateText(date)+'的'+meals[key]+'已有记录，再追加「'+c.name+'」'+comboKcal(comboSum(c.items))+'？'))return;
  for(const item of c.items){
    const {name,amount,kcal,unit}=item;
    const f={id:crypto.randomUUID(),meal:key,name,kcal,input:kcal,mode:'total',
      grams:unit==='g'?amount:null,comboName:c.name};
    if(unit!=='kcal')f.favoritePortion={unit,amount,base:amount,baseKcal:kcal};
    d.foods.push(f);
  }
  d.complete=false;
  const next=structuredClone(data);
  next.days[date]=d;
  if(!save(next)){if($('comboDialog').open)$('comboHint').textContent='保存失败，请检查设备存储';return}
  if($('comboDialog').open)$('comboDialog').close();
  cancelEdit();listPages.foods=0;
  render();showPage('today');
  toast('已记入'+meals[key]+' · '+comboKcal(comboSum(c.items)));
}
function fromLogged(f){
  const p=f.favoritePortion;
  return {name:f.name,amount:p?.amount??(f.grams||1),unit:p?.unit??(f.grams?'g':'kcal'),kcal:f.kcal};
}
function appendComboItem(item){
  const blank=!item;
  item=item||{name:'',unit:'kcal',amount:1,kcal:0};
  const row=$('comboRow').content.firstElementChild.cloneNode(true);
  const number=row.querySelector('.combo-value');
  const direct=item.unit==='kcal';
  if(direct){
    const name=document.createElement('input');
    name.className='combo-custom';
    name.maxLength=60;
    name.required=true;
    name.setAttribute('aria-label','食物名称');
    name.placeholder='食物或整餐名称';
    name.value=item.name;
    row.querySelector('b').replaceWith(name);
  }else row.querySelector('b').textContent=item.name;
  row.querySelector('label span').textContent=direct?'大卡':item.unit==='g'?'克数':'个数';
  number.value=blank?'':direct?item.kcal:item.amount;
  row.readItem=()=>{
    const value=number.valueAsNumber;
    const name=direct?row.querySelector('.combo-custom').value.trim():item.name;
    try{
      const kcal=direct?value:portionCalories({base:item.amount,kcal:item.kcal},value);
      if(!num(kcal))throw Error();
      row.querySelector('strong').textContent=comboKcal(kcal);
      if(!name)return null;
      return {name,unit:item.unit,amount:direct?1:value,kcal};
    }catch{row.querySelector('strong').textContent='待填写';return null}
  };
  row.querySelector('button').onclick=()=>{row.remove();updateCombo()};
  $('comboItems').append(row);
}
function updateCombo(){
  const items=Array.from($('comboItems').children,row=>row.readItem());
  const valid=items.length&&items.every(Boolean);
  $('comboCount').textContent=items.length+' 项合计';
  $('comboTotal').textContent=valid?comboKcal(comboSum(items)):'请补全食物';
  $('saveCombo').disabled=!valid||!$('comboName').value.trim();
  return valid?items:null;
}
function openCombo(mode,combo){
  const use=mode==='use',edit=mode==='edit',source=mode==='source';
  const meal=$('comboMeal');
  $('comboTitle').textContent=use?'调整本次':edit?'编辑套餐':'新建常用套餐';
  $('sourceLabel').hidden=!source;
  $('comboName').readOnly=use;
  $('comboName').value=combo?.name||'';
  $('comboMealLabel').textContent=use?'本次餐次':'默认餐次';
  meal.replaceChildren(...Object.entries(meals).map(([k,v])=>new Option(v,k)));
  meal.value=combo?.meal||comboTarget||'breakfast';
  $('comboItems').replaceChildren();
  const add=$('comboSelect');
  add.replaceChildren(new Option('＋ 添加食物',''),new Option('手动填写名称和热量','custom'));
  const library=data.favorites.filter(f=>!f.deleted);
  library.forEach((f,i)=>add.add(new Option(f.name+' · '+f.base+(f.unit==='g'?' 克':' 个'),String(i))));
  add.onchange=()=>{
    if(!add.value)return;
    const f=library[Number(add.value)];
    appendComboItem(f?{name:f.name,unit:f.unit,amount:f.base,kcal:f.kcal}:null);
    add.value='';updateCombo();
    $('comboItems').lastElementChild.scrollIntoView({block:'nearest'});
  };
  if(source){
    const picker=$('comboSource');
    picker.replaceChildren();
    for(const key in meals){
      const foods=day().foods.filter(f=>f.meal===key);
      if(foods.length)picker.add(new Option(dateText($('date').value)+' · '+meals[key]+' · '+comboKcal(comboSum(foods)),key));
    }
    if([...picker.options].some(o=>o.value===meal.value))picker.value=meal.value;
    picker.onchange=()=>{
      meal.value=picker.value;
      $('comboItems').replaceChildren();
      day().foods.filter(f=>f.meal===picker.value).map(fromLogged).forEach(appendComboItem);
      updateCombo();
    };
    picker.onchange();
  }else combo?.items.forEach(appendComboItem);
  $('deleteCombo').hidden=!edit;
  $('deleteCombo').onclick=()=>{
    if(!confirm('删除「'+combo.name+'」？已记入的饮食记录会保留。'))return;
    const next=structuredClone(data);
    next.combos=next.combos.filter(c=>c.id!==combo.id);
    if(save(next)){$('comboDialog').close();renderCombos();toast('已删除套餐')}
  };
  $('comboHint').textContent=use?'只调整 '+dateText($('date').value)+' 这一餐，原套餐保持不变。':'保存到套餐库，不会增加当天热量。';
  $('saveCombo').textContent=use?'记入本次热量':'保存套餐';
  $('comboForm').onsubmit=e=>{
    e.preventDefault();
    const items=updateCombo();
    if(!items||!$('comboName').value.trim())return;
    const entry={id:edit?combo.id:crypto.randomUUID(),name:$('comboName').value.trim(),meal:meal.value,items};
    if(use){logCombo(entry,meal.value);return}
    const next=structuredClone(data);
    if(edit)next.combos=next.combos.map(c=>c.id===entry.id?entry:c);
    else next.combos.unshift(entry);
    try{checkedCombos(next.combos)}catch(error){$('comboHint').textContent=error.message;return}
    if(!save(next)){$('comboHint').textContent='保存失败，请检查设备存储';return}
    $('comboDialog').close();
    if(!edit)listPages.comboList=0;
    if(mode!=='batch'){comboTarget='';showPage('combos')}
    toast('已保存「'+entry.name+'」，未计入热量');
  };
  updateCombo();
  $('comboDialog').showModal();
  $('comboItems').parentElement.scrollTop=0;
}
$('comboItems').oninput=updateCombo;
$('comboName').oninput=updateCombo;
$('closeCombo').onclick=()=>$('comboDialog').close();
$('newCombo').onclick=()=>openCombo('new');
$('comboFromDay').onclick=$('saveMealSet').onclick=()=>openCombo('source');
$('saveSelectedSet').onclick=()=>{
  let batch;
  try{batch=favoriteBatch()}catch(error){toast(error.message);return}
  if(!batch.length){toast('请先选择食物');return}
  openCombo('batch',{name:'',meal:$('favoriteMeal').value,items:batch.map(({food,amount,kcal})=>({name:food.name,unit:food.unit,amount,kcal}))});
};

const pageNames={combos:'常用套餐',today:'轻记热量',daily:'每日数据',meals:'餐次对比',mealplan:'餐次计划',record:'记录热量',log:'当天明细',favorites:'常吃食物',checkout:'本次合计',foodmanage:'食物管理',foodedit:'编辑食物',trends:'体重趋势',history:'历史记录',settings:'设置',baseline:'估算起点',backup:'数据与备份',help:'计算说明'};
function showPage(name,updateHash=true){if(!Object.hasOwn(pageNames,name))name='today';document.querySelectorAll('.page').forEach(page=>page.hidden=page.id!=='page-'+name);if(name==='combos')renderCombos();else comboTarget='';const navParent={combos:'favorites',daily:'today',meals:'today',mealplan:'settings',log:'record',checkout:'favorites',foodmanage:'favorites',foodedit:'favorites',history:'trends',baseline:'trends',backup:'settings',help:'trends'};document.querySelectorAll('.bottom-nav [data-go]').forEach(button=>button.setAttribute('aria-current',button.dataset.go===(navParent[name]||name)?'page':'false'));if(updateHash&&location.hash!=='#'+name)history.replaceState(null,'','#'+name);window.scrollTo({top:0,behavior:'instant'});document.title=name==='today'?'轻记热量 · 每日热量与体重':pageNames[name]+' · 轻记热量';$('pageHeading').textContent=pageNames[name];}
document.querySelectorAll('[data-go]').forEach(button=>button.addEventListener('click',()=>{if(button.dataset.go==='foodedit')$('favoriteCancel').click();if(button.dataset.go==='combos'&&button.closest('.page')?.id!=='page-combos')comboTarget=button.closest('#moreRecord')?$('meal').value:'';showPage(button.dataset.go)}));window.addEventListener('hashchange',()=>showPage(location.hash.slice(1),false));
cancelEdit();render();showPage(location.hash.slice(1),false);if('serviceWorker'in navigator)navigator.serviceWorker.register('./sw.js').catch(()=>toast('离线功能暂不可用，联网记录仍可使用'));

// Keep the standalone touch interface at its intended scale.
for(const eventName of ['gesturestart','gesturechange','gestureend'])document.addEventListener(eventName,event=>event.preventDefault(),{passive:false});

function refreshToday(){
  const current=localDate(new Date());
  if(current===today)return;
  const wasToday=$('date').value===today;
  today=current;
  if(wasToday&&!$('comboDialog').open&&!editing&&!$('kcal').value&&!Object.keys(favoriteDraft).length&&!$('page-today').hidden){
    setDate(today);
  }else{
    $('goToday').hidden=$('date').value===today;
    $('dayTitle').textContent=($('goToday').hidden?'今日':'当日')+'摄入'+(day().complete?' · 已完成':'');
    if(wasToday)toast('已跨日，当前仍在记录 '+$('date').value);
  }
}
document.addEventListener('visibilitychange',()=>{if(!document.hidden)refreshToday()});
window.addEventListener('pageshow',refreshToday);
setInterval(refreshToday,60000);
