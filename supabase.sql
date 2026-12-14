
create schema if not exists hashira_private;
revoke all on schema hashira_private from public,anon,authenticated;
create table if not exists hashira_private.rooms(id text primary key,state jsonb not null default '[]',revision bigint not null default 0,updated_at timestamptz not null default now());
alter table hashira_private.rooms add column if not exists calendar jsonb not null default '[]'::jsonb;
create table if not exists hashira_private.changes(room_id text not null references hashira_private.rooms(id),mutation_id uuid not null,actor text not null,summary text not null,at timestamptz not null default now(),primary key(room_id,mutation_id));
create index if not exists hashira_changes_recent on hashira_private.changes(room_id,at desc);
alter table hashira_private.rooms enable row level security;
alter table hashira_private.changes enable row level security;
revoke all on all tables in schema hashira_private from public,anon,authenticated;
create or replace function hashira_private.section_of(r jsonb) returns text language sql immutable set search_path='' as $sec$select coalesce(nullif(r->>'section',''),substring(r->>'number' from '^([1-9][0-9]{0,14})(?:-|C[A-Z0-9]|X[0-9])'),'0')$sec$;
create or replace function hashira_private.validate_section_job(j jsonb) returns void language plpgsql set search_path='' as $sec$
declare x jsonb;
begin
if j?'sectionMode' and jsonb_typeof(j->'sectionMode') is distinct from 'boolean' then raise exception '節管理設定が不正です';end if;
if j?'sections' then
if jsonb_typeof(j->'sections') is distinct from 'array' or jsonb_array_length(j->'sections')>3000 then raise exception '節一覧が不正です';end if;
for x in select value from jsonb_array_elements(j->'sections') loop
if jsonb_typeof(x) is distinct from 'string' or (x#>>'{}') !~ '^[1-9][0-9]{0,14}$' then raise exception '節番号が不正です';end if;
end loop;
end if;
if exists(select 1 from jsonb_array_elements(j->'rows') a group by a->>'area',a->>'number',case when j->'sectionMode'='true'::jsonb then hashira_private.section_of(a) else '' end having count(*)>1) then raise exception '同じ工区・節に同じ柱番号があります';end if;
end;$sec$;
revoke all on function hashira_private.section_of(jsonb),hashira_private.validate_section_job(jsonb) from public,anon,authenticated;
create or replace function hashira_private.validate_row(r jsonb) returns void language plpgsql set search_path='' as $$
declare fld text; x jsonb;
begin
if coalesce(r->>'id','')='' or length(r->>'id')>100 or jsonb_typeof(r->'area') is distinct from 'string' or (r->>'area') !~ '^([A-Z0-9]+(-[A-Z0-9]+)*)?$' or coalesce(r->>'number','') !~ '^[A-Z0-9]+(-[A-Z0-9]+)*$' or length(r->>'area')>40 or length(r->>'number')>40 or coalesce(r->>'color','') not in ('red','black') or coalesce(r->>'weight','!') !~ '^([0-9]+(\.[0-9]+)?)?$' or length(r->>'weight')>20 or jsonb_typeof(r->'days') is distinct from 'object' or jsonb_typeof(r->'done') is distinct from 'object' then raise exception '柱データが不正です';end if;
if r?'section' and (jsonb_typeof(r->'section') is distinct from 'string' or (r->>'section') !~ '^([1-9][0-9]{0,14}|0)?$') then raise exception '節番号が不正です';end if;
for fld,x in select key,value from jsonb_each(r->'days') loop
if fld not in ('大組','溶接','小物付') or jsonb_typeof(x)<>'string' or (x#>>'{}') !~ '^(\d{4}-\d{2}-\d{2})?$' then raise exception '日付が不正です';end if;
if x#>>'{}'<>'' then perform (x#>>'{}')::date;end if;end loop;
for fld,x in select key,value from jsonb_each(r->'done') loop
if fld not in ('仕上','検査','社内UT','三者UT','塗装') or jsonb_typeof(x)<>'boolean' then raise exception 'チェックが不正です';end if;end loop;
if r?'checkDays' then
if jsonb_typeof(r->'checkDays') is distinct from 'object' then raise exception 'チェック日付が不正です';end if;
for fld,x in select key,value from jsonb_each(r->'checkDays') loop
if fld not in ('仕上','検査','社内UT','三者UT','塗装') or jsonb_typeof(x)<>'string' or (x#>>'{}') !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' or (r->'done'->fld) is distinct from 'true'::jsonb then raise exception 'チェック日付が不正です';end if;
perform (x#>>'{}')::date;
end loop;end if;
end;$$;
revoke all on function hashira_private.validate_row(jsonb) from public,anon,authenticated;
-- Capability-based access: the 128-bit random invitation code is the credential.
create or replace function hashira_private.validate_schedule(e jsonb) returns void language plpgsql set search_path='' as $fn$
begin
if jsonb_typeof(e) is distinct from 'object' or jsonb_typeof(e->'id') is distinct from 'string' or coalesce(e->>'id','')='' or length(e->>'id')>100 or jsonb_typeof(e->'area') is distinct from 'string' or (e->>'area') !~ '^([A-Z0-9]+(-[A-Z0-9]+)*)?$' or length(e->>'area')>40 or coalesce(e->>'type','') not in ('積込','搬入','荷受け') or jsonb_typeof(e->'date') is distinct from 'string' or coalesce(e->>'date','') !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' or jsonb_typeof(e->'note') is distinct from 'string' or length(e->>'note')>500 then raise exception '予定データが不正です';end if;
perform (e->>'date')::date;
end;$fn$;
revoke all on function hashira_private.validate_schedule(jsonb) from public,anon,authenticated;
create or replace function hashira_private.validate_calendar(e jsonb) returns void language plpgsql set search_path='' as $fn$
begin
if jsonb_typeof(e) is distinct from 'object' or jsonb_typeof(e->'id') is distinct from 'string' or coalesce(e->>'id','')='' or length(e->>'id')>100 or jsonb_typeof(e->'project') is distinct from 'string' or length(e->>'project')>150 or jsonb_typeof(e->'area') is distinct from 'string' or length(e->>'area')>40 or coalesce(e->>'type','') not in ('積込','搬入','荷受け','当番','その他') or jsonb_typeof(e->'date') is distinct from 'string' or coalesce(e->>'date','') !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' or jsonb_typeof(e->'note') is distinct from 'string' or length(e->>'note')>500 or (e->>'type'='当番' and (e->>'project'<>'' or e->>'note'='')) or (e->>'type' not in ('当番','その他') and e->>'project'='') then raise exception 'カレンダー予定が不正です';end if;
perform (e->>'date')::date;
end;$fn$;
revoke all on function hashira_private.validate_calendar(jsonb) from public,anon,authenticated;
create or replace function hashira_private.board(p jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare rid text; code text; act text; actor text; s jsonb; rev bigint; o jsonb; k text; j jsonb; r jsonb; ji int; ri int; mid uuid; summary text; h jsonb; fld text; x jsonb; cal jsonb;
begin
if p is null or jsonb_typeof(p)<>'object' or octet_length(p::text)>12000000 then raise exception '入力サイズが不正です';end if;
code:=p->>'code';act:=p->>'action';actor:=btrim(coalesce(p->>'actor',''));
if code is null or code !~ '^[a-f0-9]{32}$' then raise exception '招待コードが不正です';end if;
rid:=encode(sha256(convert_to(code,'UTF8')),'hex');
if act='create' then
if actor='' or length(actor)>60 then raise exception '作業者名を確認してください';end if;
s:=p->'jobs';
if jsonb_typeof(s) is distinct from 'array' or jsonb_array_length(s)>100 then raise exception '物件データが不正です';end if;
for j in select value from jsonb_array_elements(s) loop
if coalesce(j->>'id','')='' or length(j->>'id')>100 or coalesce(j->>'name','')='' or length(j->>'name')>150 or jsonb_typeof(j->'rows') is distinct from 'array' or jsonb_array_length(j->'rows')>3000 then raise exception '物件データが不正です';end if;
if coalesce(j->>'areaSort','asc') not in ('asc','desc','manual') or (j?'areaOrder' and jsonb_typeof(j->'areaOrder') is distinct from 'array') then raise exception '工区順が不正です';end if;
for r in select value from jsonb_array_elements(j->'rows') loop perform hashira_private.validate_row(r);end loop;
perform hashira_private.validate_section_job(j);
if j?'schedule' then
if jsonb_typeof(j->'schedule') is distinct from 'array' or jsonb_array_length(j->'schedule')>3000 then raise exception '予定数が不正です';end if;
for x in select value from jsonb_array_elements(j->'schedule') loop perform hashira_private.validate_schedule(x);end loop;
if exists(select 1 from jsonb_array_elements(j->'schedule') e group by e->>'id' having count(*)>1) then raise exception '予定IDが重複しています';end if;
end if;
end loop;
cal:=coalesce(p->'calendar','[]'::jsonb);
if jsonb_typeof(cal) is distinct from 'array' or jsonb_array_length(cal)>10000 then raise exception 'カレンダー件数が不正です';end if;
for x in select value from jsonb_array_elements(cal) loop perform hashira_private.validate_calendar(x);end loop;
if exists(select 1 from jsonb_array_elements(cal) e group by e->>'id' having count(*)>1) then raise exception '予定IDが重複しています';end if;
insert into hashira_private.rooms(id,state,calendar) values(rid,s,cal);
elsif act in ('read','mutate') then
if act='mutate' then select state,revision,calendar into s,rev,cal from hashira_private.rooms where id=rid for update;
else select state,revision into s,rev from hashira_private.rooms where id=rid;end if;
if not found then raise exception '招待コードが違います';end if;
if act='mutate' then
if actor='' or length(actor)>60 then raise exception '作業者名を確認してください';end if;
mid:=(p->>'mutationId')::uuid;if mid is null then raise exception '変更IDがありません';end if;
if not exists(select 1 from hashira_private.changes where room_id=rid and mutation_id=mid) then
o:=p->'op';k:=o->>'kind';
if jsonb_typeof(o) is distinct from 'object' then raise exception '変更内容が不正です';end if;
if k='calendar' then
if jsonb_typeof(o->'entries') is distinct from 'array' or jsonb_array_length(o->'entries')>500 or jsonb_typeof(o->'remove') is distinct from 'array' or jsonb_array_length(o->'remove')>500 then raise exception 'カレンダー変更が不正です';end if;
for x in select value from jsonb_array_elements(o->'remove') loop
if jsonb_typeof(x) is distinct from 'string' then raise exception '予定IDが不正です';end if;
select coalesce(jsonb_agg(e),'[]'::jsonb) into cal from jsonb_array_elements(cal) e where e->>'id'<>x#>>'{}';
end loop;
for x in select value from jsonb_array_elements(o->'entries') loop
perform hashira_private.validate_calendar(x);
select ordinality::int-1 into ri from jsonb_array_elements(cal) with ordinality where value->>'id'=x->>'id';
if ri is not null then cal:=jsonb_set(cal,array[ri::text],x);
elsif not exists(select 1 from jsonb_array_elements(cal) e where e-'id'=x-'id') then cal:=cal||jsonb_build_array(x);end if;
end loop;
if jsonb_array_length(cal)>10000 or octet_length(cal::text)>4000000 then raise exception 'カレンダー保存容量の上限です';end if;
summary:='全体カレンダー更新';
elsif k='job' then
j:=o->'job';if coalesce(j->>'id','')='' or length(j->>'id')>100 or coalesce(j->>'name','')='' or length(j->>'name')>150 then raise exception '物件名が不正です';end if;
if exists(select 1 from jsonb_array_elements(s) a where a->>'id'=j->>'id' or a->>'name'=j->>'name') then raise exception '同じ物件が登録されています';end if;
if jsonb_array_length(s)>=100 then raise exception '物件数の上限です';end if;
j:=jsonb_build_object('id',j->>'id','name',j->>'name','rows','[]'::jsonb,'areaSort','asc','areaOrder','[]'::jsonb,'sectionMode',coalesce(j->'sectionMode','false'::jsonb),'sections','[]'::jsonb);perform hashira_private.validate_section_job(j);s:=s||jsonb_build_array(j);summary:=j->>'name'||'：物件登録';
else
select ordinality::int-1,value into ji,j from jsonb_array_elements(s) with ordinality where value->>'id'=o->>'jobId';
if ji is null then raise exception '物件が見つかりません';end if;
summary:=j->>'name'||'：';
if k='sectionConfig' then
if jsonb_typeof(o->'enabled') is distinct from 'boolean' then raise exception '節管理設定が不正です';end if;
j:=jsonb_set(j,'{sectionMode}',o->'enabled',true);summary:=summary||'節管理設定';
elsif k='sectionAdd' then
if j->'sectionMode' is distinct from 'true'::jsonb or jsonb_typeof(o->'section') is distinct from 'string' or (o->>'section') !~ '^[1-9][0-9]{0,14}$' then raise exception '節番号が不正です';end if;
h:=coalesce(j->'sections','[]'::jsonb);if not h @> jsonb_build_array(o->'section') then h:=h||jsonb_build_array(o->'section');end if;j:=jsonb_set(j,'{sections}',h,true);summary:=summary||'節追加 '||(o->>'section');
elsif k='row' then
r:=o->'row';r:=jsonb_build_object('id',r->>'id','area',r->>'area','number',r->>'number','weight',coalesce(r->>'weight',''),'color','black','days','{}'::jsonb,'done','{}'::jsonb,'section',coalesce(r->'section','""'::jsonb));
perform hashira_private.validate_row(r);
if exists(select 1 from jsonb_array_elements(j->'rows') a where a->>'id'=r->>'id' or (a->>'area'=r->>'area' and a->>'number'=r->>'number' and (j->'sectionMode' is distinct from 'true'::jsonb or hashira_private.section_of(a)=hashira_private.section_of(r)))) then raise exception 'この柱は登録済みです';end if;
if jsonb_array_length(j->'rows')>=3000 then raise exception '柱数の上限です';end if;
j:=jsonb_set(j,'{rows}',(j->'rows')||jsonb_build_array(r));summary:=summary||(r->>'area')||'工区 '||(r->>'number')||' 柱登録';
elsif k='schedule' then
if jsonb_typeof(o->'entries') is distinct from 'array' or jsonb_array_length(o->'entries')>200 or jsonb_typeof(o->'remove') is distinct from 'array' or jsonb_array_length(o->'remove')>200 then raise exception '予定変更が不正です';end if;
h:=coalesce(j->'schedule','[]'::jsonb);
for x in select value from jsonb_array_elements(o->'remove') loop
if jsonb_typeof(x) is distinct from 'string' then raise exception '予定IDが不正です';end if;
select coalesce(jsonb_agg(e),'[]'::jsonb) into h from jsonb_array_elements(h) e where e->>'id'<>x#>>'{}';
end loop;
for x in select value from jsonb_array_elements(o->'entries') loop
perform hashira_private.validate_schedule(x);
select ordinality::int-1 into ri from jsonb_array_elements(h) with ordinality where value->>'id'=x->>'id';
if ri is not null then h:=jsonb_set(h,array[ri::text],x);
elsif not exists(select 1 from jsonb_array_elements(h) e where e->>'date'=x->>'date' and e->>'area'=x->>'area' and e->>'type'=x->>'type' and e->>'note'=x->>'note') then h:=h||jsonb_build_array(x);end if;
end loop;
if jsonb_array_length(h)>3000 then raise exception '予定数の上限です';end if;
j:=jsonb_set(j,'{schedule}',h,true);summary:=summary||'積込・搬入・荷受け予定更新';
elsif k='order' then
if coalesce(o->>'mode','') not in ('asc','desc','manual') then raise exception '工区順が不正です';end if;
j:=jsonb_set(j,'{areaSort}',to_jsonb(o->>'mode'));
if o->>'mode'='manual' then if jsonb_typeof(o->'order') is distinct from 'array' or jsonb_array_length(o->'order')>3000 then raise exception '工区順が不正です';end if;for x in select value from jsonb_array_elements(o->'order') loop if jsonb_typeof(x)<>'string' or (x#>>'{}') !~ '^([A-Z0-9]+(-[A-Z0-9]+)*)?$' then raise exception '工区順が不正です';end if;end loop;j:=jsonb_set(j,'{areaOrder}',o->'order');end if;
summary:=summary||'工区順変更';
elsif k in ('patch','delete') then
select ordinality::int-1,value into ri,r from jsonb_array_elements(j->'rows') with ordinality where value->>'id'=o->>'rowId';
if ri is null then raise exception '柱が見つかりません';end if;
summary:=summary||(r->>'area')||'工区 '||(r->>'number')||' ';
if k='delete' then j:=jsonb_set(j,'{rows}',(j->'rows')-ri);summary:=summary||'削除';
else
if o?'area' then
if jsonb_typeof(o->'area') is distinct from 'string' or (o->>'area') !~ '^([A-Z0-9]+(-[A-Z0-9]+)*)?$' or length(o->>'area')>40 then raise exception '工区が不正です';end if;
summary:=summary||'工区変更 → '||coalesce(nullif(o->>'area',''),'未定')||' ';
r:=jsonb_set(r,'{area}',o->'area');
end if;
if o?'section' then r:=jsonb_set(r,'{section}',o->'section',true);summary:=summary||'節変更 ';end if;
if o?'weight' then r:=jsonb_set(r,'{weight}',o->'weight');summary:=summary||'重量 ';end if;
if o?'color' then r:=jsonb_set(r,'{color}',o->'color');summary:=summary||'溶接色 ';end if;
if o?'days' then if jsonb_typeof(o->'days') is distinct from 'object' then raise exception '日付が不正です';end if;for fld,x in select key,value from jsonb_each(o->'days') loop r:=jsonb_set(r,array['days',fld],x,true);summary:=summary||fld||' '||coalesce(nullif(x#>>'{}',''),'取消')||' ';end loop;end if;
if o?'done' then if jsonb_typeof(o->'done') is distinct from 'object' then raise exception 'チェックが不正です';end if;for fld,x in select key,value from jsonb_each(o->'done') loop if fld not in ('仕上','検査','社内UT','三者UT','塗装') or jsonb_typeof(x)<>'boolean' then raise exception 'チェックが不正です';end if;
if x='true'::jsonb and (r->'done'->fld) is distinct from 'true'::jsonb then
if o?'completedOn' and (jsonb_typeof(o->'completedOn') is distinct from 'string' or coalesce(o->>'completedOn','') !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$') then raise exception 'チェック日付が不正です';end if;
r:=jsonb_set(r,'{checkDays}',coalesce(r->'checkDays','{}'::jsonb)||jsonb_build_object(fld,coalesce(o->>'completedOn',to_char(now() at time zone 'Asia/Tokyo','YYYY-MM-DD'))),true);
elsif x='false'::jsonb and r?'checkDays' then r:=jsonb_set(r,'{checkDays}',(r->'checkDays')-fld,true);
end if;
r:=jsonb_set(r,array['done',fld],x,true);summary:=summary||fld||case when x='true'::jsonb then ' 完了 ' else ' 取消 ' end;end loop;end if;
perform hashira_private.validate_row(r);
j:=jsonb_set(j,array['rows',ri::text],r);
end if;
else raise exception '不明な操作です';end if;
perform hashira_private.validate_section_job(j);
s:=jsonb_set(s,array[ji::text],j);
end if;
if octet_length(s::text)>12000000 then raise exception '保存容量の上限です';end if;
update hashira_private.rooms set state=s,calendar=cal,revision=revision+1,updated_at=now() where id=rid;
insert into hashira_private.changes(room_id,mutation_id,actor,summary) values(rid,mid,actor,left(summary,1000));
end if;
end if;
else raise exception '不明な操作です';end if;
select state,revision,calendar into s,rev,cal from hashira_private.rooms where id=rid;
select coalesce(jsonb_agg(jsonb_build_object('actor',q.actor,'summary',q.summary,'at',q.at) order by q.at desc),'[]'::jsonb) into h from (select ch.actor,ch.summary,ch.at from hashira_private.changes ch where ch.room_id=rid order by ch.at desc limit 30) q;
return jsonb_build_object('jobs',s,'revision',rev,'history',h,'calendar',cal);
end;$$;
revoke all on function hashira_private.board(jsonb) from public,anon,authenticated;
grant usage on schema hashira_private to anon,authenticated;
grant execute on function hashira_private.board(jsonb) to anon,authenticated;
create or replace function public.hashira_board(p jsonb) returns jsonb language sql security invoker set search_path='' as $$select hashira_private.board(p)$$;
revoke all on function public.hashira_board(jsonb) from public,anon,authenticated;
grant execute on function public.hashira_board(jsonb) to anon,authenticated;
notify pgrst,'reload schema';

create table if not exists hashira_private.photo_calendar(
 room_id text not null references hashira_private.rooms(id), month text not null, id uuid not null, actor text not null, at timestamptz not null default clock_timestamp(), image text not null, geometry jsonb not null, primary key(room_id,month,id));
create index if not exists photo_calendar_recent on hashira_private.photo_calendar(room_id,month,at desc);
alter table hashira_private.photo_calendar enable row level security;
revoke all on hashira_private.photo_calendar from public,anon,authenticated;
create or replace function hashira_private.photo_board(p jsonb) returns jsonb language plpgsql security definer set search_path='' as $fn$
declare rid text; mo text; act text; code text; actor text; vid uuid; prev uuid; latest uuid; im text; geo jsonb; result jsonb; v jsonb; lastpos numeric:=-1; pos numeric;
begin
if jsonb_typeof(p) is distinct from 'object' or octet_length(p::text)>1700000 then raise exception '画像サイズが大きすぎます';end if;
code:=p->>'code';mo:=p->>'month';act:=p->>'action';
if code is null or code !~ '^[a-f0-9]{32}$' or mo is null or mo !~ '^[0-9]{4}-(0[1-9]|1[0-2])$' then raise exception '招待コードまたは年月が不正です';end if;
rid:=encode(sha256(convert_to(code,'UTF8')),'hex');
if act='approve' then perform 1 from hashira_private.rooms where id=rid for update;else perform 1 from hashira_private.rooms where id=rid;end if;
if not found then raise exception '招待コードが違います';end if;
if act='list' then
select coalesce(jsonb_agg(jsonb_build_object('id',q.id,'at',q.at,'actor',q.actor) order by q.at desc),'[]'::jsonb) into result from (select pc.id,pc.at,pc.actor from hashira_private.photo_calendar pc where pc.room_id=rid and pc.month=mo order by pc.at desc limit 50) q;
return result;
elsif act='get' then
vid:=(p->>'id')::uuid;
select jsonb_build_object('id',pc.id,'month',pc.month,'at',pc.at,'actor',pc.actor,'image',pc.image,'geometry',pc.geometry) into result from hashira_private.photo_calendar pc where pc.room_id=rid and pc.month=mo and (vid is null or pc.id=vid) order by pc.at desc limit 1;
return coalesce(result,'null'::jsonb);
elsif act='approve' then
actor:=btrim(coalesce(p->>'actor',''));vid:=(p->>'id')::uuid;prev:=(p->>'previous')::uuid;im:=p->>'image';geo:=p->'geometry';
if actor='' or length(actor)>60 or vid is null or im is null or length(im)>1500000 or im !~ '^data:image/jpeg;base64,[A-Za-z0-9+/=]+$' or jsonb_typeof(geo) is distinct from 'object' or jsonb_typeof(geo->'bands') is distinct from 'array' or jsonb_array_length(geo->'bands') not between 5 and 7 then raise exception '画像または区切り位置が不正です';end if;
for v in select value from jsonb_array_elements(geo->'bands') loop
if jsonb_typeof(v) is distinct from 'number' then raise exception '週の区切りが不正です';end if;
pos:=(v#>>'{}')::numeric;if pos<0 or pos>1 or pos<=lastpos then raise exception '週の区切りが不正です';end if;lastpos:=pos;
end loop;
if exists(select 1 from hashira_private.photo_calendar where room_id=rid and month=mo and id=vid) then return jsonb_build_object('id',vid);end if;
select id into latest from hashira_private.photo_calendar where room_id=rid and month=mo order by at desc limit 1;
if latest is distinct from prev then raise exception '他の利用者が更新しました。最新の予定表と比較し直してください';end if;
if (select count(*) from hashira_private.photo_calendar where room_id=rid)>=600 then raise exception '画像保存上限（600版）です';end if;
insert into hashira_private.photo_calendar(room_id,month,id,actor,image,geometry) values(rid,mo,vid,actor,im,geo);
return jsonb_build_object('id',vid);
else raise exception '操作が不正です';end if;
end;$fn$;
revoke all on function hashira_private.photo_board(jsonb) from public,anon,authenticated;
grant execute on function hashira_private.photo_board(jsonb) to anon,authenticated;
create or replace function public.hashira_photo_board(p jsonb) returns jsonb language sql security invoker set search_path='' as $fn$select hashira_private.photo_board(p)$fn$;
revoke all on function public.hashira_photo_board(jsonb) from public,anon,authenticated;
grant execute on function public.hashira_photo_board(jsonb) to anon,authenticated;
notify pgrst,'reload schema';
