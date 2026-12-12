export function calendarKey(e){return JSON.stringify([e.date,e.project,e.area,e.type,e.note])}

export function mergeCalendar(old,op){const result=(old||[]).filter(e=>!(op.remove||[]).includes(e.id));for(const e of op.entries||[]){const i=result.findIndex(x=>x.id===e.id);if(i>=0)result[i]=e;else if(!result.some(x=>calendarKey(x)===calendarKey(e)))result.push(e)}return result}

export function planCalendarDiff(old, incoming, months){
  const scope=new Set(months),seen=new Set(),fresh=incoming.map(e=>({...e,_matched:false})).filter(e=>{const k=calendarKey(e);if(seen.has(k))return false;seen.add(k);return true});
  const existing=old.filter(e=>scope.has(e.date.slice(0,7))),left=new Map(existing.map(e=>[e.id,e])),pending=[],out=[];let unchanged=0;
  for(const e of fresh){if(e.uncertain){pending.push(e);continue}const match=[...left.values()].find(x=>calendarKey(x)===calendarKey(e));if(match){left.delete(match.id);unchanged++}else pending.push(e)}
  const sameProject=(a,b)=>a.project.normalize('NFKC').replace(/\s+/g,'').toUpperCase()===b.project.normalize('NFKC').replace(/\s+/g,'').toUpperCase();
  // Match a move only when the pair is unique in both directions. Do not merge repeated deliveries.
  const rules=[
    (a,b)=>a.type==='当番'&&b.type==='当番'&&a.date===b.date,
    (a,b)=>a.type!=='当番'&&b.type!=='当番'&&sameProject(a,b)&&a.area===b.area&&a.type===b.type&&a.date.slice(0,7)===b.date.slice(0,7),
    (a,b)=>a.type!=='当番'&&b.type!=='当番'&&sameProject(a,b)&&a.date===b.date&&a.area===b.area,
    (a,b)=>a.type!=='当番'&&b.type!=='当番'&&sameProject(a,b)&&a.date===b.date&&a.type===b.type
  ];
  for(const rule of rules){for(const e of pending){if(e.uncertain||e._matched)continue;const options=[...left.values()].filter(x=>rule(e,x));if(options.length!==1)continue;const x=options[0];if(pending.filter(p=>!p.uncertain&&!p._matched&&rule(p,x)).length!==1)continue;e._matched=true;left.delete(x.id);out.push({action:'変更',entry:e,before:x,include:true})}}
  for(const e of pending)if(!e._matched)out.push({action:e.uncertain?'要確認':'追加',entry:e,include:!e.uncertain});
  for(const e of left.values())out.push({action:'未検出',before:e,include:false});
  return {rows:out,unchanged}
}

export function validateCalendarEntries(entries){if(!Array.isArray(entries)||entries.length>10000)throw Error('カレンダーが不正です');const ids=new Set();return entries.map(e=>{if(!e||typeof e.id!=='string'||!e.id||e.id.length>100||ids.has(e.id)||typeof e.project!=='string'||e.project.length>150||typeof e.area!=='string'||e.area.length>40||!['積込','搬入','荷受け','当番','その他'].includes(e.type)||typeof e.date!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(e.date)||!Number.isFinite(Date.parse(e.date+'T00:00:00Z'))||new Date(e.date+'T00:00:00Z').toISOString().slice(0,10)!==e.date||typeof e.note!=='string'||e.note.length>500||(e.type==='当番'&&(e.project!==''||!e.note.trim()))||(!['当番','その他'].includes(e.type)&&!e.project.trim()))throw Error('カレンダー予定を確認してください');ids.add(e.id);return {id:e.id,date:e.date,project:e.project,area:e.area,type:e.type,note:e.note}})}

export function parseCalendarImport(raw,month){
 const text=raw.trim().replace(/^```(?:json)?\s*/i,'').replace(/\s*```$/,'');let data;try{data=JSON.parse(text)}catch{throw Error('JSON形式の読み取り結果を貼り付けてください')}
 if(!data||data.month!==month||!Array.isArray(data.entries)||data.entries.length>500)throw Error('対象月・予定一覧を確認してください');
 const items=data.entries.map((e,i)=>{if(!e||typeof e.date!=='string'||!e.date.startsWith(month+'-')||typeof e.project!=='string'||typeof e.area!=='string'||typeof e.type!=='string'||typeof e.note!=='string')throw Error((i+1)+'件目の形式または日付が不正です');return {...e,id:'import-'+i,area:e.area==='全工区'?'ALL':e.area,uncertain:e.uncertain===true}});
 const valid=validateCalendarEntries(items);return valid.map((e,i)=>({...e,uncertain:items[i].uncertain}));
}
