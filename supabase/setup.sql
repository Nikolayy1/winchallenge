-- Run this once in your Supabase project's SQL Editor. Safe to rerun.
-- Rooms are private; only the narrow, validated RPC below is public.
begin;
create table if not exists public.wq_rooms (
 code text primary key,
 data jsonb not null,
 created_at timestamptz not null default now()
);
alter table public.wq_rooms enable row level security;
revoke all on public.wq_rooms from public, anon, authenticated;

create or replace function public.wq_room(payload jsonb, session_token text default '')
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
 action text := payload->>'action';
 room_code text := upper(coalesce(payload->>'code',''));
 g jsonb; member jsonb; t jsonb; tiles jsonb := '[]'::jsonb;
 safe_tiles jsonb; safe_members jsonb;
 player text := left(trim(coalesce(payload->>'player','')),30);
 team_num integer; idx integer; i integer;
 new_token text;
 token_hash text := encode(sha256(convert_to(coalesce(session_token,''),'UTF8')),'hex');
 stamp bigint; duel integer; total integer; winner integer;
 title text; game_name text; rule text; points integer;
begin
 if payload is null or octet_length(payload::text)>600000 then raise exception 'Invalid room request.'; end if;
 if action not in ('create','join','read','reveal','complete','skip','leave','undo') or action is null then raise exception 'Unknown action.'; end if;
 if action in ('create','join') then
  if player='' then raise exception 'Enter your name.'; end if;
  if coalesce(payload->>'team','') not in ('0','1') then raise exception 'Choose a team.'; end if;
  team_num := (payload->>'team')::integer;
 end if;

 if action='create' then
  if trim(coalesce(payload->>'name',''))='' then raise exception 'Give your challenge a name.'; end if;
  if jsonb_typeof(payload->'teams') is distinct from 'array' then raise exception 'Choose two different team names.'; end if;
  if jsonb_array_length(payload->'teams')<>2 or trim(coalesce(payload->'teams'->>0,''))='' or trim(coalesce(payload->'teams'->>1,''))='' or lower(left(trim(payload->'teams'->>0),30))=lower(left(trim(payload->'teams'->>1),30)) then raise exception 'Choose two different team names.'; end if;
  if jsonb_typeof(payload->'tiles') is distinct from 'array' then raise exception 'Exactly 24 challenges are required.'; end if;
  total:=jsonb_array_length(payload->'tiles');
  if total not between 24 and 36 then raise exception 'Use 24 regular tiles and up to 12 team tiles.'; end if;
  for i in 0..total-1 loop
   t := payload->'tiles'->i;
   title := left(trim(coalesce(t->>'title','')),120);
   game_name := left(trim(coalesce(t->>'game','')),60);
   rule := left(trim(coalesce(t->>'description','')),1500);
   if title='' or game_name='' then raise exception 'Give every challenge a game and title.'; end if;
   if coalesce(t->>'points','') !~ '^[0-9]{1,10}$' then raise exception 'Enter whole points between 0 and 2147483647.'; end if;
   points := (t->>'points')::integer;
   tiles := tiles || jsonb_build_array(jsonb_build_object('id',i+1,'title',title,'game',game_name,'description',rule,'points',points,'status','hidden','team',null));
  end loop;
  -- Break ties randomly before shuffling each score band and the team board.
  with ranked as (
   select v,row_number() over(order by (ord>24),(v->>'points')::integer,random()) as rn
   from jsonb_array_elements(tiles) with ordinality a(v,ord)
  ), shuffled as (
   select v,row_number() over(order by
    case when rn<=8 then 1 when rn<=20 then 2 when rn<=24 then 3 else 4 end,
    random()) as pos from ranked
  )
  select jsonb_agg(v||jsonb_build_object('id',pos) order by pos) into tiles
  from shuffled;
  new_token:=replace(gen_random_uuid()::text || gen_random_uuid()::text,'-','');
  token_hash:=encode(sha256(convert_to(new_token,'UTF8')),'hex');
  member:=jsonb_build_object('name',player,'team',team_num,'token',token_hash);
  for i in 1..5 loop
   room_code:=upper(left(replace(gen_random_uuid()::text,'-',''),8));
   g:=jsonb_build_object('code',room_code,'name',left(trim(payload->>'name'),80),'teams',jsonb_build_array(left(trim(payload->'teams'->>0),30),left(trim(payload->'teams'->>1),30)),'tiles',tiles,'members',jsonb_build_array(member),'createdAt',now());
   insert into public.wq_rooms(code,data) values(room_code,g) on conflict do nothing;
   exit when found;
   if i=5 then raise exception 'Could not create a room. Try again.'; end if;
  end loop;
 else
  if room_code !~ '^[A-F0-9]{8}$' then raise exception 'Enter an 8-character room code.'; end if;
  -- The row lock serializes picks and completions across all players.
  select data into g from public.wq_rooms where code=room_code for update;
  if not found then raise exception 'Room not found. Check your code.'; end if;
  if action='join' then
   if jsonb_array_length(g->'members')>=100 then raise exception 'This room is full.'; end if;
   new_token:=replace(gen_random_uuid()::text || gen_random_uuid()::text,'-','');
   token_hash:=encode(sha256(convert_to(new_token,'UTF8')),'hex');
   member:=jsonb_build_object('name',player,'team',team_num,'token',token_hash);
   g:=jsonb_set(g,'{members}',(g->'members')||jsonb_build_array(member));
  else
   select value into member from jsonb_array_elements(g->'members') where value->>'token'=token_hash limit 1;
   if action='leave' then
    if member is not null then
     update public.wq_rooms set data=jsonb_set(g,'{members}',(
      select coalesce(jsonb_agg(v order by ord),'[]'::jsonb)
      from jsonb_array_elements(g->'members') with ordinality as a(v,ord)
      where v->>'token'<>token_hash
     )) where code=room_code;
    end if;
    return jsonb_build_object('left',true);
   end if;
   if member is null then raise exception 'Join this room first.'; end if;
   team_num:=(member->>'team')::integer;
   if action<>'read' then
    if coalesce(payload->>'id','') !~ '^[1-9][0-9]?$' then raise exception 'Tile not found.'; end if;
    idx:=(payload->>'id')::integer-1;
    tiles:=g->'tiles';
    t:=tiles->idx;
    if t is null then raise exception 'Tile not found.'; end if;
    if (payload->>'revision')::bigint is distinct from coalesce((g->>'revision')::bigint,0) then
     raise exception 'Board changed. Close this window and try again.';
    end if;
    stamp:=floor(extract(epoch from clock_timestamp())*1000);
    select (v->>'id')::integer into duel from jsonb_array_elements(tiles) v
     where (v->>'id')::integer>24 and v->>'status'='active';
    if action='undo' then
     if g->'backup' is null or (g->>'undoId')::integer is distinct from idx+1
        or (idx<24 and (t->>'team')::integer is distinct from team_num)
     then raise exception 'This result cannot be undone.'; end if;
     tiles:=g->'backup';
     g:=g-'backup'-'undoId';
    else
     if duel is not null and duel<>idx+1 then raise exception 'Finish the team match first.'; end if;
     g:=g-'backup'-'undoId';
     if action='reveal' then
      if t->>'status' not in ('hidden','skipped') then raise exception 'Already claimed.'; end if;
      if idx<24 and exists(select from jsonb_array_elements(tiles) v where v->>'status'='active' and (v->>'team')::integer=team_num)
      then raise exception 'Finish or skip your current challenge first.'; end if;
      if t->>'status'='skipped' then
       t:=jsonb_set(t,'{attempts}',coalesce(t->'attempts','[]')||jsonb_build_array(t-'attempts'-'description'-'title'));
      end if;
      t:=(t-'endedAt')||jsonb_build_object('status','active','team',case when idx<24 then team_num end,'startedAt',stamp,'paused',0);
     else
      if t->>'status'<>'active' then raise exception 'Tile is not active.'; end if;
      if idx>=24 then
       if action<>'complete' or coalesce(payload->>'winner','') not in ('0','1') then raise exception 'Select a winner.'; end if;
       winner:=(payload->>'winner')::integer;
       t:=t||jsonb_build_object('team',winner);
       for i in 0..23 loop
        if tiles->i->>'status'='active' then
         tiles:=jsonb_set(tiles,array[i::text,'paused'],to_jsonb(coalesce((tiles->i->>'paused')::bigint,0)+stamp-(t->>'startedAt')::bigint));
        end if;
       end loop;
      elsif (t->>'team')::integer is distinct from team_num then raise exception 'Only your team can finish this tile.';
      end if;
      g:=g||jsonb_build_object('backup',g->'tiles','undoId',idx+1);
      t:=t||jsonb_build_object('status',case when action='skip' then 'skipped' else 'done' end,'endedAt',stamp);
     end if;
     tiles:=jsonb_set(tiles,array[idx::text],t);
    end if;
    g:=g||jsonb_build_object('tiles',tiles,'revision',coalesce((g->>'revision')::bigint,0)+1);
   end if;
  end if;
  if action<>'read' then update public.wq_rooms set data=g where code=room_code; end if;
 end if;
 select jsonb_agg(case when v->>'status'='hidden' then jsonb_build_object('id',v->'id','status','hidden','team',null) else v end order by ord)
 into safe_tiles from jsonb_array_elements(g->'tiles') with ordinality as a(v,ord);
 select jsonb_agg((v-'token')||jsonb_build_object('isMe',v->>'token'=token_hash) order by ord) into safe_members from jsonb_array_elements(g->'members') with ordinality as a(v,ord);
 g:=(g-'backup')||jsonb_build_object('tiles',safe_tiles,'members',safe_members,'me',member-'token','canLeave',true);
 return jsonb_build_object('game',g)||case when new_token is not null then jsonb_build_object('token',new_token) else '{}'::jsonb end;
end;
$$;
revoke all on function public.wq_room(jsonb,text) from public,anon,authenticated;
grant execute on function public.wq_room(jsonb,text) to anon;
commit;
