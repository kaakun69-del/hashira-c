/* Offline workbook export with formula-linked coordinate grids. */
export function makeWorkbook(jobs,{sectionOf,sectionLabel,layout=true}={}){
const stages=['大組','溶接','小物付','仕上','検査','社内UT','三者UT','塗装'],xml=s=>String(s??'').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g,'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;'),hdr='<?xml version="1.0" encoding="UTF-8" standalone="yes"?>',ns='http://schemas.openxmlformats.org/spreadsheetml/2006/main',rel='http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const col=i=>{let s='';for(i++;i>0;i=Math.floor((i-1)/26))s=String.fromCharCode(65+(i-1)%26)+s;return s};
const addr=(i,r)=>col(i)+r;
const cell=(i,r,v,st=0,formula=null)=>{const a=addr(i,r),s=' r="'+a+'" s="'+st+'"';if(formula!==null)return '<c'+s+(typeof v==='number'?'':' t="str"')+'><f>'+xml(formula)+'</f><v>'+xml(v)+'</v></c>';return typeof v==='number'?'<c'+s+'><v>'+v+'</v></c>':v===''||v==null?'<c'+s+'/>':'<c'+s+' t="inlineStr"><is><t xml:space="preserve">'+xml(v)+'</t></is></c>'};
const serial=v=>{if(!/^\d{4}-\d{2}-\d{2}$/.test(v||''))return null;const t=Date.parse(v+'T00:00:00Z');return Number.isFinite(t)&&new Date(t).toISOString().slice(0,10)===v&&v>='1900-01-01'?(t-Date.UTC(1899,11,31))/86400000+(v>='1900-03-01'?1:0):null};
const val=(r,k)=>k<3?(r.days?.[stages[k]]?serial(r.days[stages[k]])??r.days[stages[k]]:'未'):(r.done?.[stages[k]]?'✓':'未');
const areaName=a=>a?a+'工区':'未定',hasSections=jobs.some(j=>j.sectionMode),palette=['FFF8E1D6','FFF7E9B6','FFDAE9F7','FFD5E9EE','FFDDEBD9','FFE8DEF4','FFE8E9EB','FFE4EBD3','FFF2DEEE','FFD5E6DF','FFF7E7CC','FFDDE2F3'];
const fonts=[['FF202B35',false,10],['FFFFFFFF',true,11],['FFB91C1C',true,10],['FF243F59',true,13],['FF243F59',true,10],['FF1565C0',true,10]];
const fills=[null,null,'FFFFFFFF','FFFFFFFF','FFFFFFFF','FFFFFFFF',...palette];
const xfs=[];const style=(f,b,num=0,border=0,align='center')=>{if(b===0)b=2;const i=xfs.length;xfs.push(`<xf numFmtId="${num}" fontId="${f}" fillId="${b}" borderId="${border}" xfId="0" applyFont="1" applyFill="1" applyBorder="1"${num?' applyNumberFormat="1"':''} applyAlignment="1"><alignment horizontal="${align}" vertical="center" wrapText="1"/></xf>`);return i};
const normal=style(0,0),head=style(4,2,0,1),doneDate=style(0,3,164,1),redDate=style(5,3,164,1),done=style(0,3,0,1),redDone=style(5,3,0,1),notDone=style(2,4,0,1),notDoneDate=style(2,4,164,1),axis=style(4,5,0,1),blank=style(0,0,0,1),title=style(3,0),note=style(0,0,0,0,'left');
const mapStyles=palette.map((_,i)=>({label:style(0,2,0,1,'left'),value:style(0,2,0,1),date:style(0,2,165,1),blueDate:style(5,2,165,1),pendingDate:style(2,2,165,1),pending:style(2,2,0,1),pillar:style(3,i+6,0,1),areaBand:style(0,i+6,0,1)}));
const row=(n,c,h=20)=>`<row r="${n}" ht="${h}" customHeight="1">${c.join('')}</row>`;
const widths=arr=>'<cols>'+arr.map((w,i)=>`<col min="${i+1}" max="${i+1}" width="${typeof w==='object'?w.width:w}" customWidth="1"${typeof w==='object'&&w.hidden?' hidden="1"':''}/>`).join('')+'</cols>';
const conditional=(range,formula,dxf=0,priority=dxf+1,stop=false)=>`<conditionalFormatting sqref="${range}"><cfRule type="expression" dxfId="${dxf}" priority="${priority}"${stop?' stopIfTrue="1"':''}><formula>${xml(formula)}</formula></cfRule></conditionalFormatting>`;
const ws=(rows,w,maxRow,{merges=[],filter='',cf='',freeze=1,landscape=false}={})=>hdr+`<worksheet xmlns="${ns}">${landscape?'<sheetPr><pageSetUpPr fitToPage="1"/></sheetPr>':''}<dimension ref="A1:${addr(w.length-1,maxRow)}"/><sheetViews><sheetView workbookViewId="0"${landscape?' showGridLines="0"':''}><pane ySplit="${freeze}" topLeftCell="A${freeze+1}" activePane="bottomLeft" state="frozen"/><selection pane="bottomLeft" activeCell="A${freeze+1}" sqref="A${freeze+1}"/></sheetView></sheetViews><sheetFormatPr defaultRowHeight="20"/>${widths(w)}<sheetData>${rows.join('')}</sheetData>${filter?`<autoFilter ref="${filter}"/>`:''}${merges.length?`<mergeCells count="${merges.length}">${merges.map(m=>`<mergeCell ref="${m}"/>`).join('')}</mergeCells>`:''}${cf}${landscape?'<pageMargins left="0.25" right="0.25" top="0.35" bottom="0.35" header="0.15" footer="0.15"/><pageSetup paperSize="8" orientation="landscape" fitToWidth="1" fitToHeight="0"/>':''}</worksheet>`;
const sheets=[],refs=new Map(),unplaced=[],weldLegend="※ 溶接日付：黒＝5号機（北）、青＝4号機（南）［アプリでは赤］";
let n=1;const listHead=['物件','区分','番号','重量(t)',...stages,...(hasSections?['節']:[]),'配置連携ID','溶接色'],keyIndex=listHead.length-2,colorIndex=listHead.length-1,listRows=[row(1,listHead.map((v,i)=>cell(i,1,v,head)),26)];
for(const j of jobs){if(!j.rows.length){n++;listRows.push(row(n,[cell(0,n,j.name),cell(keyIndex,n,n)]));continue}for(const r of j.rows){n++;refs.set(JSON.stringify([j.id,r.id]),n);const w=r.weight!==''&&r.weight!=null&&Number.isFinite(Number(r.weight))?Number(r.weight):'';const c=[cell(0,n,j.name),cell(1,n,r.area),cell(2,n,r.number),cell(3,n,w)];for(let k=0;k<8;k++){const v=val(r,k),red=k===1&&r.color==='red';c.push(cell(4+k,n,v,v==='未'?(k<3?notDoneDate:notDone):k<3?(red?redDate:doneDate):(red?redDone:done)))}if(hasSections)c.push(cell(12,n,j.sectionMode?sectionLabel(sectionOf(r)):''));c.push(cell(keyIndex,n,n),cell(colorIndex,n,r.color==='red'?'red':'black'));listRows.push(row(n,c))}}
listRows.push(row(n+2,[cell(0,n+2,weldLegend,note)],30));
sheets.push({name:'工程一覧',xml:ws(listRows,[32,12,22,12,...Array(3).fill(15),...Array(5).fill(12),...(hasSections?[12]:[]),{width:12,hidden:true},{width:12,hidden:true}],n+2,{merges:[`A${n+2}:L${n+2}`],filter:`A1:${addr(listHead.length-1,n)}`,cf:n>1?conditional(`E2:L${n}`,'AND($C2<>"",OR(E2="未",E2=""))',0,1,true)+conditional(`F2:F${n}`,`AND($C2<>"",$${col(colorIndex)}2="red",F2<>"未",F2<>"")`,1,2,true)+conditional(`E2:L${n}`,'AND($C2<>"",E2<>"未",E2<>"")',2,3):''})});
function xy(number,sectionMode=false){
 const s=String(number??'').normalize('NFKC').toUpperCase().trim();
 const m=s.match(/X(\d{1,9})Y(\d{1,9})$/);
 if(m&&[...s.matchAll(/X\d+Y\d+/g)].length===1)return {x:Number(m[1]),y:Number(m[2]),kind:'xy'};
 // A plain number-letter mark is a grid coordinate, not a section number.
 const t=sectionMode?s.replace(/^[1-9]\d{0,14}(?:-|C)(?=\d+[A-Z]+$)/,''):s;
 const short=t.match(/^(\d{1,9})([A-Z]{1,3})$/);
 if(!short)return null;
 let y=0;for(const c of short[2])y=y*26+c.charCodeAt(0)-64;
 return {x:Number(short[1]),y,kind:'na'};
}
function axisLetter(n){let s='';for(;n>0;n=Math.floor((n-1)/26))s=String.fromCharCode(65+(n-1)%26)+s;return s}
if(layout)for(const [ji,j] of jobs.entries()){
const areas=[...new Set(j.rows.map(r=>r.area))].sort((a,b)=>a.localeCompare(b,'en',{numeric:true})),groups=new Map();
for(const r of j.rows){const p=xy(r.number,j.sectionMode),section=j.sectionMode?sectionOf(r):'all';if(!p){unplaced.push([j,r,'通り芯の座標を判別できません']);continue}const key=JSON.stringify([section,p.kind]);if(!groups.has(key))groups.set(key,[]);groups.get(key).push({r,...p})}
const allPoints=[...groups.values()].flat(),mixedKinds=new Set(allPoints.map(p=>p.kind)).size>1,axes=(points,k)=>{const a=[...new Set(points.map(p=>p[k]))].sort((a,b)=>a-b);if(!a.length)return a;const first=a[0]===0?0:1,last=a[a.length-1];return last-first<100?Array.from({length:last-first+1},(_,i)=>first+i):a};
for(const [group,items] of [...groups].sort((a,b)=>{const [sa,ka]=JSON.parse(a[0]),[sb,kb]=JSON.parse(b[0]);return Number(sa==='all'?0:sa)-Number(sb==='all'?0:sb)||ka.localeCompare(kb)})){
const [section,kind]=JSON.parse(group),points=allPoints.filter(p=>p.kind===kind),numericLetter=kind==='na';
const xs=axes(points,'x'),ys=axes(points,'y').reverse(),grid=new Map();
for(const p of items){const key=p.x+','+p.y;if(!grid.has(key))grid.set(key,[]);grid.get(key).push(p.r)}
const lanes=ys.map(y=>Math.max(...xs.map(x=>grid.get(x+','+y)?.length||0),1)),height=lanes.reduce((a,b)=>a+b*11,0);
// Protect phone memory and Excel limits; retain every row in the list.
if(xs.length>500||height>30000||xs.length*height>250000){for(const {r} of items)unplaced.push([j,r,'座標範囲が大きいため工程一覧に収録']);continue}
const w=[9,...xs.flatMap(()=>[12,14])],last=col(w.length-1),rows=[],merges=[`A1:${last}1`,`A2:${last}2`];
rows.push(row(1,[cell(0,1,j.name+' ／ '+(section==='all'?'柱配置図':sectionLabel(section)+' 柱配置図'),title)],28));
rows.push(row(2,[cell(0,2,(numericLetter?'横：1,2,3…（左から）　縦：A,B,C…（下から）':'X：左から若番　Y：下から若番')+'　赤文字＝未完了　溶接日付：黒＝5号機（北）、青＝4号機（南）　工区は見出し色で区別　空欄＝登録なし　工程一覧から自動反映',note)],48));
let rn=3;const blueCells=[];
const ref=(r,k)=>{const key=refs.get(JSON.stringify([j.id,r.id])),c=col(k),kc=col(keyIndex);return `INDEX(工程一覧!$${c}$2:$${c}$${n},MATCH(${key},工程一覧!$${kc}$2:$${kc}$${n},0))`};
for(let yi=0;yi<ys.length;yi++){
const y=ys[yi],start=rn;merges.push(`A${start}:A${start+lanes[yi]*11-1}`);
for(let slot=0;slot<lanes[yi];slot++){
for(let line=0;line<11;line++,rn++){
const cells=[];if(rn===start)cells.push(cell(0,rn,numericLetter?axisLetter(y):'Y'+y,axis));else cells.push(cell(0,rn,'',axis));
for(let xi=0;xi<xs.length;xi++){
const i=1+xi*2,r=grid.get(xs[xi]+','+y)?.[slot];if(!r){cells.push(cell(i,rn,'',blank),cell(i+1,rn,'',blank));continue}
const s=mapStyles[areas.indexOf(r.area)%palette.length];
if(line===0){merges.push(`${addr(i,rn)}:${addr(i+1,rn)}`);cells.push(cell(i,rn,r.number,s.pillar,ref(r,2)),cell(i+1,rn,'',s.pillar))}
else if(line===1){const cached=areaName(r.area)+' / '+(r.weight===''||r.weight==null?'―':r.weight)+'t';const formula=`IF(${ref(r,1)}="","未定",${ref(r,1)}&"工区")&" / "&IF(${ref(r,3)}="","―",${ref(r,3)})&"t"`;merges.push(`${addr(i,rn)}:${addr(i+1,rn)}`);cells.push(cell(i,rn,cached,s.areaBand,formula),cell(i+1,rn,'',s.areaBand))}
else if(line<=9){const k=line-2,v=val(r,k),f=ref(r,4+k),blue=k===1&&r.color==='red';if(blue)blueCells.push(addr(i+1,rn));cells.push(cell(i,rn,stages[k],s.label),cell(i+1,rn,v,v==='未'?(k<3?s.pendingDate:s.pending):(blue?s.blueDate:k<3?s.date:s.value),`IF(${f}="","未",${f})`))}
else cells.push(cell(i,rn,'',blank),cell(i+1,rn,'',blank))
}
rows.push(row(rn,cells,line===0?26:line===1?25:line===10?6:19))
}
}
}
const bottom=[cell(0,rn,'通り芯',axis)];xs.forEach((x,i)=>{const k=1+i*2;merges.push(`${addr(k,rn)}:${addr(k+1,rn)}`);bottom.push(cell(k,rn,numericLetter?String(x):'X'+x,axis),cell(k+1,rn,'',axis))});rows.push(row(rn,bottom,25));rn++;merges.push(`A${rn}:${last}${rn}`);rows.push(row(rn,[cell(0,rn,weldLegend,note)],36));
sheets.push({name:('配置_'+(ji+1)+'_'+(section==='all'?'全体':sectionLabel(section))+(mixedKinds?(numericLetter?'_数字英字':'_XY'):'')).slice(0,31),xml:ws(rows,w,rn,{merges,freeze:2,landscape:true,cf:conditional(`B3:${last}${rn-1}`,'B3="未"',0,1,true)+blueCells.map((a,i)=>conditional(a,`AND(${a}<>"未",${a}<>"")`,1,i+2,true)).join('')+conditional(`B3:${last}${rn-1}`,'AND(B3<>"未",B3<>"")',2,blueCells.length+2)})});
}
}
if(unplaced.length){const rows=[row(1,['物件','節','工区','柱番号','理由','工程一覧の行'].map((v,i)=>cell(i,1,v,head)),26)];unplaced.forEach(([j,r,why],i)=>{const n=i+2;rows.push(row(n,[j.name,j.sectionMode?sectionLabel(sectionOf(r)):'',areaName(r.area),r.number,why,refs.get(JSON.stringify([j.id,r.id]))].map((v,k)=>cell(k,n,v)) ))});sheets.push({name:'座標要確認',xml:ws(rows,[32,12,12,22,48,18],rows.length,{filter:`A1:F${rows.length}`})})}
const font=([color,bold,size])=>`<font>${bold?'<b/>':''}<sz val="${size}"/><color rgb="${color}"/><name val="Calibri"/><family val="2"/></font>`,fill=color=>`<fill><patternFill patternType="solid"><fgColor rgb="${color}"/><bgColor rgb="${color}"/></patternFill></fill>`,border='<border><left style="thin"><color rgb="FFCAD5DF"/></left><right style="thin"><color rgb="FFCAD5DF"/></right><top style="thin"><color rgb="FFCAD5DF"/></top><bottom style="thin"><color rgb="FFCAD5DF"/></bottom><diagonal/></border>';
const dfont='<font><b/><color rgb="FFB91C1C"/></font>';
const styles=hdr+`<styleSheet xmlns="${ns}"><numFmts count="2"><numFmt numFmtId="164" formatCode="yyyy/mm/dd"/><numFmt numFmtId="165" formatCode="m/d"/></numFmts><fonts count="${fonts.length}">${fonts.map(font).join('')}</fonts><fills count="${fills.length}"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill>${fills.slice(2).map(fill).join('')}</fills><borders count="2"><border><left/><right/><top/><bottom/><diagonal/></border>${border}</borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="2" borderId="0"/></cellStyleXfs><cellXfs count="${xfs.length}">${xfs.join('')}</cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles><dxfs count="3"><dxf>${dfont}</dxf><dxf><font><b/><color rgb="FF1565C0"/></font></dxf><dxf><font><color rgb="FF202B35"/></font></dxf></dxfs></styleSheet>`;
const types=hdr+'<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>'+sheets.map((_,i)=>`<Override PartName="/xl/worksheets/sheet${i+1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('')+'</Types>';
const rels=items=>hdr+'<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'+items.map(([id,type,target])=>`<Relationship Id="${id}" Type="${rel}/${type}" Target="${target}"/>`).join('')+'</Relationships>';
const files={'[Content_Types].xml':types,'_rels/.rels':rels([['rId1','officeDocument','xl/workbook.xml']]),'xl/workbook.xml':hdr+`<workbook xmlns="${ns}" xmlns:r="${rel}"><bookViews><workbookView/></bookViews><sheets>${sheets.map((s,i)=>`<sheet name="${xml(s.name)}" sheetId="${i+1}" r:id="rId${i+1}"/>`).join('')}</sheets><calcPr calcId="191029" fullCalcOnLoad="1"/></workbook>`,'xl/_rels/workbook.xml.rels':rels([...sheets.map((_,i)=>[`rId${i+1}`,'worksheet',`worksheets/sheet${i+1}.xml`]),[`rId${sheets.length+1}`,'styles','styles.xml']]),'xl/styles.xml':styles};sheets.forEach((s,i)=>files[`xl/worksheets/sheet${i+1}.xml`]=s.xml);
if(Object.keys(files).length>65535)throw Error('出力する物件・節を絞ってください');
const utf=s=>{let a=[];for(const c of s){let x=c.codePointAt(0);if(x<=127)a.push(x);else if(x<=2047)a.push(192|(x>>6),128|(x&63));else if(x<=65535)a.push(224|(x>>12),128|((x>>6)&63),128|(x&63));else a.push(240|(x>>18),128|((x>>12)&63),128|((x>>6)&63),128|(x&63))}return Uint8Array.from(a)};
const crc32=b=>{let c=0xffffffff;for(const x of b){c^=x;for(let k=0;k<8;k++)c=(c>>>1)^((c&1)?0xedb88320:0)}return (c^0xffffffff)>>>0};
const bytes=(size,fn)=>{const a=new Uint8Array(size);fn(new DataView(a.buffer));return a},u16=(d,i,v)=>d.setUint16(i,v,true),u32=(d,i,v)=>d.setUint32(i,v,true);
const chunks=[],directory=[];let offset=0,dirsize=0;
for(const [name,content] of Object.entries(files)){const f=utf(name),data=utf(content),crc=crc32(data);const local=bytes(30,d=>{u32(d,0,0x04034b50);u16(d,4,20);u16(d,6,0x800);u16(d,12,33);u32(d,14,crc);u32(d,18,data.length);u32(d,22,data.length);u16(d,26,f.length)}),central=bytes(46,d=>{u32(d,0,0x02014b50);u16(d,4,20);u16(d,6,20);u16(d,8,0x800);u16(d,14,33);u32(d,16,crc);u32(d,20,data.length);u32(d,24,data.length);u16(d,28,f.length);u32(d,42,offset)});chunks.push(local,f,data);directory.push(central,f);offset+=local.length+f.length+data.length;dirsize+=central.length+f.length}
const end=bytes(22,d=>{u32(d,0,0x06054b50);u16(d,8,Object.keys(files).length);u16(d,10,Object.keys(files).length);u32(d,12,dirsize);u32(d,16,offset)}),out=new Uint8Array(offset+dirsize+end.length);let pos=0;for(const part of [...chunks,...directory,end]){out.set(part,pos);pos+=part.length}return out;
}
