import {monthWeeks} from './calendar-scan.js?v=16';
import {dayImage} from './photo-geometry.js?v=19';
import {cellCandidates} from './schedule-table.js?v=15';
import {calendarKey,validateCalendarEntries} from './calendar-core.js?v=17';
const TYPES=['積込','搬入','荷受け','当番','その他'];
const normalize=s=>String(s||'').normalize('NFKC').replace(/\s+/g,'').toUpperCase();
export function proposalsFromRows(rows,date,names){
 const out=[],seen=new Set(),known=new Map(names.map(n=>[normalize(n),n])),duties=[];
 for(const r of rows){const text=String(r.text||'').trim();if(!text)continue;
 const p=String(r.project||'').trim(),project=known.get(normalize(p))||p;
 if(/^[MSＭＳ]\s*[:：]/i.test(text)){if(text.replace(/^[MSＭＳ]\s*[:：]\s*/i,'').trim())duties.push(text);continue}
 if(r.header){const stripped=text.replace(new RegExp('^'+Number(date.slice(-2))+'(?:日)?\\s*'),'').trim();if(!stripped)continue;
 if(!/積込|搬入|荷受|入荷|仕事|休業|休み|納め|出荷|メッキ|鋼|工区|\d/.test(stripped)){duties.push(stripped);continue}
 out.push({date,project:'',area:'',type:'その他',note:stripped});continue}
 for(const c of cellCandidates(text,date)){out.push({date,project,area:c.area||'',type:c.type||'その他',note:c.uncertain?text:(c.note||'')})}
 }
 if(duties.length)out.push({date,project:'',area:'',type:'当番',note:duties.join(' / ')});
 return out.filter(e=>{const k=calendarKey(e);if(seen.has(k))return false;seen.add(k);return true});
}
export function dayChanges(existing,drafts,uid){
 const es=[],remove=[],used=new Set(),keys=new Set(existing.map(calendarKey));
 for(const d of drafts.filter(x=>x.include)){if(d.remove){if(!existing.some(x=>x.id===d.target)||used.has(d.target))throw Error('取消対象が不正または重複しています');used.add(d.target);remove.push(d.target);continue}
 const target=d.target||'';if(target&&(!existing.some(x=>x.id===target)||used.has(target)))throw Error('変更対象が不正または重複しています');
 const type=d.type,area=String(d.area||'').trim().normalize('NFKC').replace(/^全工区$/,'ALL').replace(/工区$/,'');
 const e=validateCalendarEntries([{id:target||uid(),date:d.date,project:type==='当番'?'':String(d.project||'').trim(),area:type==='当番'?'':area,type,note:String(d.note||'').trim()}])[0];
 if(type==='その他'&&!e.project&&!e.note)throw Error('その他の予定は内容を入力してください');
 if(target){used.add(target);if(calendarKey(existing.find(x=>x.id===target))!==calendarKey(e))es.push(e)}else if(!keys.has(calendarKey(e))){keys.add(calendarKey(e));es.push(e)}
 }
 return {entries:es,remove};
}
export function initPhotoText({entries,jobs,commit,uid,scope,ready,latest,showCalendar}){
 const $=id=>document.getElementById(id),el=(tag,t,cls)=>{const n=document.createElement(tag);if(t!==undefined)n.textContent=t;if(cls)n.className=cls;return n},btn=(t,fn)=>{const b=el('button',t,'secondary');b.type='button';b.onclick=fn;return b},opt=(v,t)=>{const o=el('option',t);o.value=v;return o};
 let source=null,im=null,key='',day='',drafts=[],base='',busy=false,token=0,loader=null;
 const status=t=>{$('ptStatus').textContent=t},snapshot=()=>JSON.stringify(entries().filter(e=>e.date.startsWith(source.month+'-')).sort((a,b)=>a.id.localeCompare(b.id))),existing=()=>entries().filter(e=>e.date.startsWith(source.month+'-')),label=e=>[e.date,e.project,e.area==='ALL'?'全工区':e.area?e.area+'工区':'',e.type,e.note].filter(Boolean).join('　');
 function close(){token++;busy=false;source=null;im=null;drafts=[];$('ptPanel').hidden=true;$('ptImage').removeAttribute('src');$('ptRows').replaceChildren()}
 function check(){if(!source||key!==scope()||!ready())throw Error('承認済み画像または共有先を確認してください')}
 function render(){if(!source)return;const root=$('ptRows');root.replaceChildren();const all=existing();
 for(const [i,d] of drafts.entries()){const row=el('div',undefined,'fc-diff'),top=el('label',undefined,'fc-include'),cb=el('input');cb.type='checkbox';cb.checked=!!d.include;cb.onchange=()=>{d.include=cb.checked};top.append(cb,el('strong',d.remove?'取消候補':d.target?'変更候補':'追加候補'));row.append(top);
 if(d.remove){row.append(el('p',label(all.find(e=>e.id===d.target)||d),'note'))}
 else{const grid=el('div',undefined,'schedule-form-grid');for(const [k,t] of [['project','物件名'],['area','工区'],['type','種類'],['note','原文・当番名・備考']]){const l=el('label',t),f=el(k==='type'?'select':'input');if(k==='type')f.append(...TYPES.map(x=>opt(x,x)));else{f.type='text';f.maxLength=k==='note'?500:k==='project'?150:40;if(k==='project')f.setAttribute('list','ptProjects')}f.value=k==='area'&&d[k]==='ALL'?'全工区':d[k]||'';f.oninput=()=>{d[k]=f.value};l.append(f);grid.append(l)}row.append(grid);const l=el('label','上書きする既存予定（追加なら選択不要）'),s=el('select');s.append(opt('','新規追加'));for(const x of all)s.append(opt(x.id,label(x)));s.value=d.target||'';s.onchange=()=>{d.target=s.value};l.append(s);row.append(l)}
 row.append(btn('候補を外す',()=>{drafts.splice(i,1);render()}));root.append(row)}
 if(!drafts.length)root.append(el('p','候補なし。文字読み取りまたは＋予定で入力できます。','note'));
 const old=$('ptExisting');old.replaceChildren();for(const e of all.filter(e=>e.date===day)){const r=el('div',undefined,'schedule-event');r.append(el('div',label(e)),btn('編集',()=>{if(!drafts.some(d=>d.target===e.id)){drafts.push({...e,target:e.id,include:false});render()}}),btn('取消候補',()=>{if(!drafts.some(d=>d.target===e.id)){drafts.push({...e,target:e.id,remove:true,include:false});render()}}));old.append(r)}if(!old.childElementCount)old.append(el('p','文字カレンダーの登録なし','note'));
 $('ptApply').disabled=busy;$('ptClose').disabled=busy;for(const f of $('ptRows').querySelectorAll('input,select,button'))f.disabled=busy;for(const f of $('ptExisting').querySelectorAll('button'))f.disabled=busy;$('ptOcr').disabled=busy;$('ptDate').disabled=busy;$('ptAdd').disabled=busy;
 }
 function choose(d){day=d;$('ptDate').value=day;const c=dayImage(im,source.month,source.geometry,day);if(!c)throw Error('画像の日付分割が不正です');$('ptImage').src=c.toDataURL('image/jpeg',.94);drafts=[];base=snapshot();$('ptRaw').value='';render();status('原文と候補を照合してください。日付は承認済み画像から設定しています。')}
 function open(v,image,selected){if(!v||!image||!ready())return;if(source&&drafts.length&&!confirm('未反映の候補を破棄して開き直しますか？'))return;token++;source=v;im=image;key=scope();busy=false;$('ptPanel').hidden=false;$('ptView').hidden=true;$('ptMonth').textContent=v.month.replace('-','年')+'月の承認済み画像';const list=$('ptDate');list.replaceChildren(...monthWeeks(v.month).flat().filter(d=>d.startsWith(v.month+'-')).map(d=>opt(d,d)));const projects=$('ptProjects');projects.replaceChildren(...[...new Set([...jobs().map(j=>j.name),...entries().map(e=>e.project)].filter(Boolean))].map(n=>opt(n,n)));choose([...list.options].some(o=>o.value===selected)?selected:list.options[0].value);$('ptPanel').scrollIntoView({block:'nearest'})}
 $('ptDate').onchange=()=>{if(drafts.length&&!confirm('未反映の候補を破棄して日付を変更しますか？')){$('ptDate').value=day;return}try{choose($('ptDate').value)}catch(e){status(e.message)}};
 $('ptAdd').onclick=()=>{drafts.push({date:day,project:'',area:'',type:'積込',note:'',include:false,target:''});render()};
 $('ptClose').onclick=()=>{if(!drafts.length||confirm('未反映の候補を取り消しますか？'))close()};
 function loadOCR(){if(window.Tesseract)return Promise.resolve(window.Tesseract);if(!loader)loader=new Promise((resolve,reject)=>{const s=document.createElement('script');s.src='https://cdn.jsdelivr.net/npm/tesseract.js@6.0.0/dist/tesseract.min.js';s.onload=()=>window.Tesseract?resolve(window.Tesseract):reject(Error('文字認識を読み込めません'));s.onerror=()=>reject(Error('文字認識の通信に失敗しました'));document.head.append(s)}).catch(e=>{loader=null;throw e});return loader}
 function stripCell(c,col,row){const w=c.width/2,h=c.height/8,output=document.createElement('canvas');output.width=520;output.height=100;const ctx=output.getContext('2d');ctx.fillStyle='#fff';ctx.fillRect(0,0,520,100);ctx.filter='grayscale(1) contrast(1.5)';ctx.drawImage(c,col*w+w*.025,row*h+h*.07,w*.95,h*.86,8,8,504,84);return output}
 $('ptOcr').onclick=async()=>{if(busy)return;if(drafts.length&&!confirm('現在の候補を読み取り結果で置き換えますか？'))return;let worker;const run=++token;try{check();busy=true;render();const c=dayImage(im,source.month,source.geometry,day);if(!c)throw Error('日付画像がありません');const T=await loadOCR();status('文字認識を準備中…');worker=await T.createWorker(['jpn','eng'],1);await worker.setParameters({tessedit_pageseg_mode:'7'});const rows=[];for(let r=0;r<8;r++){if(run!==token||key!==scope())return;status('選択日の文字認識 '+(r+1)+'/8');const {data:t}=await worker.recognize(stripCell(c,1,r));let p='';if(r>=2&&t.text.trim()&&!/^[MSＭＳ]\s*[:：]/i.test(t.text.trim())){const {data}=await worker.recognize(stripCell(c,0,r));p=data.text.trim()}rows.push({header:r<2,project:p,text:t.text.trim()})}if(run!==token||key!==scope())return;$('ptRaw').value=rows.map(r=>[r.project,r.text].filter(Boolean).join(' ｜ ')).filter(Boolean).join('\n');drafts=proposalsFromRows(rows,day,[...jobs().map(j=>j.name),...entries().map(e=>e.project)].filter(Boolean)).map(e=>({...e,target:'',include:false}));status('候補 '+drafts.length+'件。行ずれや誤読があります。必ず原文を見て修正し、反映する候補だけ選択してください。');render()}catch(e){if(run===token)status('読み取り失敗：'+e.message+'。手入力も可能です。')}finally{if(worker)await worker.terminate().catch(()=>{});if(run===token){busy=false;render()}}};
 $('ptApply').onclick=async()=>{if(busy)return;const run=token;try{check();busy=true;render();const v=await latest(source.month);if(run!==token)return;check();if(!v||v.id!==source.id)throw Error('画像の最新版が変更されました。文字データへ変換を開き直してください');if(snapshot()!==base)throw Error('文字カレンダーが更新されました。開き直して比較してください');const op=dayChanges(existing(),drafts,uid);if(!op.entries.length&&!op.remove.length)throw Error('選択した変更・追加・取消がありません（同一予定は除外）');if(!confirm('追加・変更 '+op.entries.length+'件、取消 '+op.remove.length+'件を反映しますか？'))return;if(commit({kind:'calendar',...op})===false)throw Error('保存に失敗しました');drafts=[];base=snapshot();render();status('文字カレンダーに反映しました。共有時は保存状態も確認してください。');$('ptView').hidden=false}catch(e){status(e.message)}finally{busy=false;render()}};
 $('ptView').onclick=()=>{if(source)showCalendar(source.month,day)};
 return {open,close,render(){if(source&&key!==scope())close()}};
}
