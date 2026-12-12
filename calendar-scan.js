import {cellCandidates} from './schedule-table.js?v=15';
export function monthWeeks(month){
 if(!/^\d{4}-\d{2}$/.test(month))throw Error('対象年月を確認してください');
 const [y,m]=month.split('-').map(Number);if(m<1||m>12||y<1900||y>2100)throw Error('対象年月を確認してください');
 const first=new Date(Date.UTC(y,m-1,1)),start=first.getTime()-first.getUTCDay()*86400000,n=new Date(Date.UTC(y,m,0)).getUTCDate(),weeks=Math.ceil((first.getUTCDay()+n)/7);
 return Array.from({length:weeks},(_,w)=>Array.from({length:7},(_,d)=>new Date(start+(w*7+d)*86400000).toISOString().slice(0,10)))
}
const templates={left:[[.019,.074],[.507,.098],[.52,.96],[.005,.988]],right:[[.514,.098],[.985,.083],[.978,.92],[.526,.96]],single:[[.025,.09],[.975,.09],[.975,.96],[.025,.96]]};
const mix=(a,b,t)=>[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t];
function intersect(l,k){const [a,b]=l,[c,d]=k,v=[b[0]-a[0],b[1]-a[1]],w=[d[0]-c[0],d[1]-c[1]],den=v[0]*w[1]-v[1]*w[0];if(Math.abs(den)<.01)throw Error('表の罫線を認識できません');const t=((c[0]-a[0])*w[1]-(c[1]-a[1])*w[0])/den;return [a[0]+t*v[0],a[1]+t*v[1]]}
function gray(canvas){const {width:w,height:h}=canvas,data=canvas.getContext('2d',{willReadFrequently:true}).getImageData(0,0,w,h).data,g=new Uint8Array(w*h);for(let i=0;i<g.length;i++)g[i]=.299*data[i*4]+.587*data[i*4+1]+.114*data[i*4+2];return {g,w,h}}
function fitLine(img,a,b,rad,vertical,penalty=.025){
 const {g,w,h}=img,axis=vertical?[1,0]:[0,1],step=Math.max(2,Math.floor(rad/6)),delta=vertical?4*w/1200:4*h/900,N=80;
 const score=(u,v)=>{let sum=0,valid=0;for(let i=0;i<N;i++){const t=.06+.88*i/(N-1),k=u+(v-u)*t,x=Math.round(a[0]+(b[0]-a[0])*t+axis[0]*k),y=Math.round(a[1]+(b[1]-a[1])*t+axis[1]*k),dx=vertical?Math.max(2,Math.round(delta)):0,dy=vertical?0:Math.max(2,Math.round(delta));if(x-dx<0||y-dy<0||x+dx>=w||y+dy>=h)continue;const val=(g[(y-dy)*w+x-dx]+g[(y+dy)*w+x+dx])/2-g[y*w+x];sum+=Math.max(0,Math.min(100,val));valid++}return valid<N*.8?-1e9:sum/N-penalty*(Math.abs(u)+Math.abs(v))};
 let best=[-1e9,0,0];for(let u=-rad;u<=rad;u+=step)for(let v=-rad;v<=rad;v+=step){const s=score(u,v);if(s>best[0])best=[s,u,v]}
 const [_,u,v]=best;for(let du=-step;du<=step;du++)for(let dv=-step;dv<=step;dv++){const s=score(u+du,v+dv);if(s>best[0])best=[s,u+du,v+dv]}
 return {line:[[a[0]+axis[0]*best[1],a[1]+axis[1]*best[1]],[b[0]+axis[0]*best[2],b[1]+axis[1]*best[2]]],score:best[0]}
}
function findGrid(img,side,weeks){
 const {w,h}=img,raw=templates[side].map(p=>[p[0]*w,p[1]*h]),[a,b,c,d]=raw,r=Math.round(Math.min(w,h)*.027);
 const top=fitLine(img,a,b,r,false),bottom=fitLine(img,d,c,r,false),left=fitLine(img,a,d,r,true),right=fitLine(img,b,c,r,true);
 const p=[intersect(top.line,left.line),intersect(top.line,right.line),intersect(bottom.line,right.line),intersect(bottom.line,left.line)];
 const cols=Array.from({length:9},(_,i)=>{const x=mix(p[0],p[1],i/8),y=mix(p[3],p[2],i/8);return fitLine(img,x,y,Math.max(3,Math.round((p[1][0]-p[0][0])/8*.16)),true,.08)});
 const rows=Array.from({length:weeks*8+2},(_,i)=>{const t=i/(weeks*8+1),x=mix(p[0],p[3],t),y=mix(p[1],p[2],t);return fitLine(img,x,y,Math.max(2,Math.round((p[3][1]-p[0][1])/(weeks*8+1)*.29)),false,.10)});
 // Check that all boundaries remain in order; use initial evenly spaced line if fit is weak.
 for(let i=0;i<cols.length;i++){const x=mix(p[0],p[1],i/8),y=mix(p[3],p[2],i/8);if(cols[i].score<6)cols[i].line=[x,y]}
 for(let i=0;i<rows.length;i++){const t=i/(weeks*8+1);if(rows[i].score<4)rows[i].line=[mix(p[0],p[3],t),mix(p[1],p[2],t)]}
 const corners=rows.map(r=>cols.map(c=>intersect(r.line,c.line)));
 for(let i=1;i<corners.length;i++)if(corners[i].some((q,j)=>q[1]-corners[i-1][j][1]<5))throw Error('週の行を分離できません。用紙を正面から撮り直してください');
 for(const row of corners)for(let i=1;i<row.length;i++)if(row[i][0]-row[i-1][0]<15)throw Error('日付列を分離できません。用紙を正面から撮り直してください');
 return {corners,quality:[top,bottom,left,right].filter(x=>x.score>8).length};
}
function canvas(w,h){const c=document.createElement('canvas');c.width=w;c.height=h;return c}
function sourceImage(image){const w=Math.min(2000,image.naturalWidth),h=Math.round(image.naturalHeight*w/image.naturalWidth),c=canvas(w,h);c.getContext('2d').drawImage(image,0,0,w,h);return gray(c)}
function previewGrid(image,grids,target){const w=Math.min(1000,image.naturalWidth),h=Math.round(image.naturalHeight*w/image.naturalWidth);target.width=w;target.height=h;const ctx=target.getContext('2d');ctx.drawImage(image,0,0,w,h);ctx.lineWidth=1;ctx.strokeStyle='#ff8b00';for(const {grid,src} of grids){const path=points=>{ctx.beginPath();points.forEach((p,i)=>i?ctx.lineTo(p[0]*w/src.w,p[1]*h/src.h):ctx.moveTo(p[0]*w/src.w,p[1]*h/src.h));ctx.stroke()};grid.corners.forEach(path);for(let i=0;i<9;i++)path(grid.corners.map(row=>row[i]))}}
function packColumn(src,grid,col){
 const W=350,H=96,count=grid.corners.length-2,out=canvas(W,H*count),ctx=out.getContext('2d'),px=ctx.createImageData(W,H*count);px.data.fill(255);
 // Crop each individual cell inside its lines, maintaining aspect ratio approximately.
 for(let row=0;row<count;row++){const [a,b]=grid.corners[row+1].slice(col,col+2),[d,c]=grid.corners[row+2].slice(col,col+2),width=Math.max(15,Math.hypot(b[0]-a[0],b[1]-a[1])),height=Math.max(5,Math.hypot(d[0]-a[0],d[1]-a[1])),cw=320,ch=Math.max(25,Math.min(68,Math.round(cw*height/width))),vals=new Uint8Array(cw*ch),hist=new Uint32Array(256);
  for(let y=0;y<ch;y++)for(let x=0;x<cw;x++){const u=.035+.93*x/(cw-1),v=.10+.80*y/(ch-1),p=mix(mix(a,b,u),mix(d,c,u),v),sx=Math.max(0,Math.min(src.w-1,Math.round(p[0]))),sy=Math.max(0,Math.min(src.h-1,Math.round(p[1]))),g=src.g[sy*src.w+sx];vals[y*cw+x]=g;hist[g]++}
  let bg=240,k=0;for(let i=0;i<256;i++){k+=hist[i];if(k>=vals.length*.82){bg=i;break}}
  for(let y=0;y<ch;y++)for(let x=0;x<cw;x++){const v=vals[y*cw+x],g=Math.max(0,Math.min(255,255+(v-bg)*2.6)),idx=((row*H+Math.floor((H-ch)/2)+y)*W+15+x)*4;px.data[idx]=px.data[idx+1]=px.data[idx+2]=g;px.data[idx+3]=255}
 }
 ctx.putImageData(px,0,0);return {canvas:out,count,H}
}
function unpack(data,count,H){const lines=(data.blocks||[]).flatMap(b=>(b.paragraphs||[]).flatMap(p=>p.lines||[])),cells=Array.from({length:count},()=>({text:'',confidence:100}));for(const l of lines){if(!l.bbox||!l.text?.trim())continue;const i=Math.floor(((l.bbox.y0+l.bbox.y1)/2)/H);if(i<0||i>=count)continue;cells[i].text+=(cells[i].text?' ':'')+l.text.trim();cells[i].confidence=Math.min(cells[i].confidence,Number(l.confidence)||0)}return cells}
function normName(s){return s.normalize('NFKC').replace(/\s+/g,'').toUpperCase()}
function headerText(s,day){const v=s.normalize('NFKC').trim(),m=v.match(/^(\d{1,2})(?:日)?\s*/);if(m&&Number(m[1])===Number(day.slice(-2)))return v.slice(m[0].length).trim();return v}
function dateNumber(s){const m=s.normalize('NFKC').trim().match(/^(\d{1,2})(?:日)?(?:\s|[^0-9]|$)/);return m?Number(m[1]):null}
function dutyPart(s){const t=s.trim();if(!t||/^(?:M|S)\s*[:：]?\s*$/i.test(t))return '';return t}
function sourceEntry(project,date,area,type,note,uncertain=false){return {project,date,area,type,note,uncertain}}
export function parseGrid(cells,month,knownNames,quality){
 const weeks=monthWeeks(month),out=[],review=[],known=new Map(knownNames.filter(Boolean).map(n=>[normName(n),n]));let matched=0,read=0;
 for(let w=0;w<weeks.length;w++){const base=w*8;for(let d=0;d<7;d++){const day=weeks[w][d];if(!day.startsWith(month+'-'))continue;const num=dateNumber(cells[d+1][base]?.text||'');if(num!==null){read++;if(num===Number(day.slice(-2)))matched++}}}
 const alignment=quality>=3&&matched>=3&&matched/Math.max(read,1)>=.75;
 for(let w=0;w<weeks.length;w++){const base=w*8;for(let d=0;d<7;d++){const day=weeks[w][d];if(!day.startsWith(month+'-'))continue;const col=cells[d+1],duty=[];const first=headerText(col[base]?.text||'',day),second=col[base+1]?.text||'';
 for(const [t,row] of [[first,base],[second,base+1]]){if(!dutyPart(t))continue;const isRoster=/^(?:M|S)\s*[:：]/i.test(t)||((d===0||d===6||row===base)&&!/積込|搬入|荷受|入荷|仕事|休業|休み|納め|出荷|メッキ|鋼|工区/.test(t)&&!/\d/.test(t));if(isRoster)duty.push(t);else out.push(sourceEntry('',day,'','その他',t,!alignment||col[row].confidence<45))}
 for(let r=2;r<8;r++){const row=base+r,t=col[row]?.text?.trim()||'';if(!t)continue;if(/^(?:M|S)\s*[:：]/i.test(t)){if(dutyPart(t))duty.push(t);continue}
 const rawProject=cells[0][row]?.text?.trim()||'',project=known.get(normName(rawProject))||rawProject,uncertain=!alignment||!project||col[row].confidence<40||cells[0][row]?.confidence<40;
 for(const e of cellCandidates(t,day)){if(e.uncertain){out.push(sourceEntry(project,day,e.area,e.type||'その他',e.note,true))}else out.push(sourceEntry(project,day,e.area,e.type,e.note,uncertain))}
 }
 if(duty.length)out.push(sourceEntry('',day,'','当番',duty.join(' / '),!alignment||col[base].confidence<40))
 }}
 if(!alignment)review.push('日付の一致確認が不足しています。読み取り候補は未選択にしています。年月・表の位置を確認してください。');
 return {entries:out,matched,read,review}
}
export async function scanCalendar(image,layout,month,worker,knownNames,onProgress,preview){
 const m=new Date(month+'-01T00:00:00Z'),previous=new Date(Date.UTC(m.getUTCFullYear(),m.getUTCMonth()-1,1)).toISOString().slice(0,7),panels=layout==='both'?[['left',previous],['right',month]]:[[layout,month]],src=sourceImage(image),grids=panels.map(([side,mo])=>({side,month:mo,src,grid:findGrid(src,side,monthWeeks(mo).length)}));if(preview)previewGrid(image,grids,preview);
 await worker.setParameters({tessedit_pageseg_mode:'11'});
 const entries=[],warnings=[];let matches=0,read=0;
 for(let p=0;p<grids.length;p++){const g=grids[p],cols=[];for(let col=0;col<8;col++){onProgress('カレンダー全体を読み取り中 '+(p*8+col+1)+'/'+(grids.length*8));const packed=packColumn(src,g.grid,col),{data}=await worker.recognize(packed.canvas,{}, {blocks:true,text:true});cols.push(unpack(data,packed.count,packed.H));packed.canvas.width=1;packed.canvas.height=1}
 const parsed=parseGrid(cols,g.month,knownNames,g.grid.quality);entries.push(...parsed.entries);warnings.push(...parsed.review.map(t=>g.month+'：'+t));matches+=parsed.matched;read+=parsed.read}
 return {entries,months:panels.map(x=>x[1]),warnings,matches,read}
}
