// Offline Excel workbook export; generated entirely on the device.
export function makeWorkbook(jobs){
  const dates=['大組','溶接','小物付'],checks=['仕上','検査','社内UT','三者UT','塗装'];
  const xml=s=>String(s??'').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g,'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&apos;');
  const hdr='<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
  const ns='http://schemas.openxmlformats.org/spreadsheetml/2006/main';
  const rel='http://schemas.openxmlformats.org/officeDocument/2006/relationships';
  const letters='ABCDEFGHIJKLMNOPQRSTUVWXYZ';
  const cell=(i,n,v,style=0,numeric=false)=>{const address=letters[i]+n,st=' s="'+style+'"';return v===''||v==null?'<c r="'+address+'"'+st+'/>':numeric?'<c r="'+address+'"'+st+'><v>'+v+'</v></c>':'<c r="'+address+'"'+st+' t="inlineStr"><is><t xml:space="preserve">'+xml(v)+'</t></is></c>'};
  const serial=v=>{if(!/^\d{4}-\d{2}-\d{2}$/.test(v||''))return null;const t=Date.parse(v+'T00:00:00Z');if(!Number.isFinite(t)||new Date(t).toISOString().slice(0,10)!==v||v<'1900-01-01')return null;return (t-Date.UTC(1899,11,31))/86400000+(v>='1900-03-01'?1:0)};
  const head=['物件','区分','番号','重量(t)',...dates,...checks];
  const rows=['<row r="1" ht="26" customHeight="1">'+head.map((v,i)=>cell(i,1,v,1)).join('')+'</row>'];
  let n=1;
  for(const j of jobs){
    if(!j.rows.length){n++;rows.push('<row r="'+n+'">'+cell(0,n,j.name)+ '</row>');continue}
    for(const r of j.rows){
      n++;
      const w=r.weight!==''&&r.weight!=null&&Number.isFinite(Number(r.weight))?Number(r.weight):'';
      let cells=[cell(0,n,j.name),cell(1,n,r.area),cell(2,n,r.number),cell(3,n,w,0,true)];
      dates.forEach((d,k)=>{const v=r.days?.[d]||'',num=serial(v),red=d==='溶接'&&r.color==='red';cells.push(num!==null?cell(4+k,n,num,red?3:2,true):cell(4+k,n,v,v?(red?5:4):0))});
      checks.forEach((d,k)=>cells.push(cell(7+k,n,r.done?.[d]?'✓':'',r.done?.[d]?4:0)));
      rows.push('<row r="'+n+'">'+cells.join('')+'</row>');
    }
  }
  const dataEnd=n;
  const stages=[...dates,...checks];
  const appendSummary=(label,records)=>{
    n++;rows.push('<row r="'+n+'">'+cell(0,n,label,1)+cell(1,n,'総本数',1)+stages.map((d,k)=>cell(4+k,n,records.length,1,true)).join('')+'</row>');
    n++;rows.push('<row r="'+n+'">'+cell(0,n,label,1)+cell(1,n,'完了本数',1)+stages.map((d,k)=>cell(4+k,n,records.filter(r=>k<dates.length?!!r.days?.[d]:r.done?.[d]===true).length,4,true)).join('')+'</row>');
  };
  n++;
  n++;rows.push('<row r="'+n+'">'+cell(0,n,'工程別集計',1)+cell(1,n,'区分',1)+stages.map((d,k)=>cell(4+k,n,d,1)).join('')+'</row>');
  for(const j of jobs)appendSummary(j.name,j.rows);
  appendSummary('全物件合計',jobs.flatMap(j=>j.rows));
  const sheet=hdr+'<worksheet xmlns="'+ns+'"><dimension ref="A1:L'+n+'"/><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/><selection pane="bottomLeft" activeCell="A2" sqref="A2"/></sheetView></sheetViews><sheetFormatPr defaultRowHeight="20"/><cols><col min="1" max="1" width="32" customWidth="1"/><col min="2" max="3" width="12" customWidth="1"/><col min="4" max="4" width="11" customWidth="1"/><col min="5" max="7" width="16" customWidth="1"/><col min="8" max="12" width="12" customWidth="1"/></cols><sheetData>'+rows.join('')+'</sheetData><autoFilter ref="A1:L'+dataEnd+'"/></worksheet>';
  const font=(color,bold=false)=>'<font>'+(bold?'<b/>':'')+'<sz val="11"/><color rgb="'+color+'"/><name val="Calibri"/><family val="2"/></font>';
  const fill=color=>'<fill><patternFill patternType="solid"><fgColor rgb="'+color+'"/><bgColor indexed="64"/></patternFill></fill>';
  const xf=(f,b,fmt=0)=>'<xf numFmtId="'+fmt+'" fontId="'+f+'" fillId="'+b+'" borderId="0" xfId="0" applyFont="1" applyFill="1"'+(fmt?' applyNumberFormat="1"':'')+' applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>';
  const styles=hdr+'<styleSheet xmlns="'+ns+'"><numFmts count="1"><numFmt numFmtId="164" formatCode="yyyy/mm/dd"/></numFmts><fonts count="4">'+font('FF172B3D')+font('FFFFFFFF',true)+font('FFBD252C',true)+font('FF157B51',true)+'</fonts><fills count="4"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill>'+fill('FF243F59')+fill('FFD9F0DF')+'</fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="6">'+xf(0,0)+xf(1,2)+xf(0,3,164)+xf(2,3,164)+xf(3,3)+xf(2,3)+'</cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>';
  const types=hdr+'<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>';
  const rels=items=>hdr+'<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'+items.map(([id,type,target])=>'<Relationship Id="'+id+'" Type="'+rel+'/'+type+'" Target="'+target+'"/>').join('')+'</Relationships>';
  const files={'[Content_Types].xml':types,'_rels/.rels':rels([['rId1','officeDocument','xl/workbook.xml']]),'xl/workbook.xml':hdr+'<workbook xmlns="'+ns+'" xmlns:r="'+rel+'"><bookViews><workbookView/></bookViews><sheets><sheet name="工程表" sheetId="1" r:id="rId1"/></sheets></workbook>','xl/_rels/workbook.xml.rels':rels([['rId1','worksheet','worksheets/sheet1.xml'],['rId2','styles','styles.xml']]),'xl/styles.xml':styles,'xl/worksheets/sheet1.xml':sheet};
  // ZIP store mode, UTF-8, CRC32; no network or external dependencies.
  const utf=s=>{let a=[];for(const c of s){let x=c.codePointAt(0);if(x<=127)a.push(x);else if(x<=2047)a.push(192|(x>>6),128|(x&63));else if(x<=65535)a.push(224|(x>>12),128|((x>>6)&63),128|(x&63));else a.push(240|(x>>18),128|((x>>12)&63),128|((x>>6)&63),128|(x&63))}return Uint8Array.from(a)};
  const crc32=b=>{let c=0xffffffff;for(const x of b){c^=x;for(let k=0;k<8;k++)c=(c>>>1)^((c&1)?0xedb88320:0)}return (c^0xffffffff)>>>0};
  const bytes=(size,fn)=>{const a=new Uint8Array(size);fn(new DataView(a.buffer));return a};
  const u16=(d,i,v)=>d.setUint16(i,v,true),u32=(d,i,v)=>d.setUint32(i,v,true);
  const chunks=[],directory=[];let offset=0,dirsize=0;
  for(const [name,content] of Object.entries(files)){
    const f=utf(name),data=utf(content),crc=crc32(data);
    const local=bytes(30,d=>{u32(d,0,0x04034b50);u16(d,4,20);u16(d,6,0x800);u16(d,12,33);u32(d,14,crc);u32(d,18,data.length);u32(d,22,data.length);u16(d,26,f.length)});
    const central=bytes(46,d=>{u32(d,0,0x02014b50);u16(d,4,20);u16(d,6,20);u16(d,8,0x800);u16(d,14,33);u32(d,16,crc);u32(d,20,data.length);u32(d,24,data.length);u16(d,28,f.length);u32(d,42,offset)});
    chunks.push(local,f,data);directory.push(central,f);offset+=local.length+f.length+data.length;dirsize+=central.length+f.length;
  }
  const end=bytes(22,d=>{u32(d,0,0x06054b50);u16(d,8,Object.keys(files).length);u16(d,10,Object.keys(files).length);u32(d,12,dirsize);u32(d,16,offset)});
  const out=new Uint8Array(offset+dirsize+end.length);let pos=0;for(const part of [...chunks,...directory,end]){out.set(part,pos);pos+=part.length}return out;
}
