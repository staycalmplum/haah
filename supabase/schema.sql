-- =====================================================================
-- HAAH — Supabase schema (letters + shared windows)
-- Run the whole file once in Supabase → SQL Editor → New query → Run.
-- Safe to run again after updates.
--
-- Security model
--   * Every table has row level security ON and NO policies, and the
--     anon/authenticated roles have no table privileges: the browser can
--     never select/insert/update/delete rows directly.
--   * The browser only calls the security-definer functions below. They
--     check ownership with auth.uid() and the reveal date with the
--     database clock now(), so changing the device clock changes nothing.
--   * A secret window's warmths never leave the database before
--     reveal_at, and afterwards only for the window's owner.
-- =====================================================================

create extension if not exists pgcrypto with schema extensions;

-- ---------------------------------------------------------------------
-- 1:1 breath letters (existing feature)
-- ---------------------------------------------------------------------
create table if not exists public.haah_letters (
  id         text primary key check (char_length(id) between 16 and 64),
  scene      smallint not null check (scene between 0 and 5),
  drawing    text not null check (char_length(drawing) < 300000),
  to_name    text check (char_length(to_name)   <= 20),
  from_name  text check (char_length(from_name) <= 20),
  message    text check (char_length(message)   <= 120),
  created_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------
-- windows: one per owner-created window
-- ---------------------------------------------------------------------
create table if not exists public.haah_windows (
  id             text primary key check (id ~ '^[A-Za-z0-9_-]{22}$'),
  owner_id       uuid not null,
  owner_key_hash text not null,
  title          text not null default '' check (char_length(title)    <= 24),
  nickname       text not null default '' check (char_length(nickname) <= 16),
  frame          smallint not null default 0 check (frame between 0 and 4),
  scene          smallint not null default 0 check (scene between 0 and 5),
  guide          text not null default '' check (char_length(guide)    <= 80),
  mode           text not null default 'open' check (mode in ('open', 'secret')),
  reveal_at      timestamptz,
  accepting      boolean not null default true,
  owner_seen_at  timestamptz not null default now(),
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  constraint haah_windows_secret_needs_date check (mode = 'open' or reveal_at is not null)
);
create index if not exists haah_windows_owner_idx on public.haah_windows (owner_id);

-- ---------------------------------------------------------------------
-- warmths: one handwritten drawing left on a window by a visitor
--   drawing : strokes (normalized coordinates + stroke widths), encoded
--             by the client codec as base64url
--   bw, bh  : size of the drawing's bounding box in drawing units
--   page    : which pane of the window (panes extend sideways when full)
--   x, y    : centre of the drawing on that pane (0..1)
--   scale   : drawing units → pane units
-- ---------------------------------------------------------------------
create table if not exists public.haah_warmths (
  id         uuid primary key default gen_random_uuid(),
  window_id  text not null references public.haah_windows (id) on delete cascade,
  drawing    text not null check (char_length(drawing) between 8 and 48000),
  bw         real not null check (bw > 0 and bw <= 4),
  bh         real not null check (bh > 0 and bh <= 4),
  page       int  not null check (page between 0 and 200),
  x          real not null,
  y          real not null,
  scale      real not null check (scale > 0 and scale <= 1),
  nickname   text not null default '' check (char_length(nickname) <= 12),
  created_at timestamptz not null default now(),
  ip_hash    text not null default '',
  visitor    text not null default ''
);
create index if not exists haah_warmths_window_idx on public.haah_warmths (window_id, page);
create index if not exists haah_warmths_ip_idx     on public.haah_warmths (ip_hash, created_at);

-- ---------------------------------------------------------------------
-- reports: owner reports for the operator to review (see the
-- haah_admin.report_queue view at the bottom). A copy of the drawing is
-- kept so the report survives the owner deleting the warmth.
-- ---------------------------------------------------------------------
create table if not exists public.haah_reports (
  id         bigint generated always as identity primary key,
  window_id  text,
  warmth_id  uuid,
  drawing    text,
  nickname   text,
  reason     text not null default '' check (char_length(reason) <= 200),
  reporter   uuid,
  status     text not null default 'open' check (status in ('open', 'removed', 'dismissed')),
  created_at timestamptz not null default now()
);

alter table public.haah_letters  enable row level security;
alter table public.haah_windows  enable row level security;
alter table public.haah_warmths  enable row level security;
alter table public.haah_reports  enable row level security;
revoke all on table public.haah_letters, public.haah_windows, public.haah_warmths, public.haah_reports from anon, authenticated, public;

-- ---------------------------------------------------------------------
-- internal helpers (not callable from the browser)
-- ---------------------------------------------------------------------
create or replace function public.haah__rand_id(n int)
returns text language sql volatile set search_path = public, pg_temp as $$
  select translate(rtrim(encode(extensions.gen_random_bytes(n), 'base64'), '='), '+/', '-_');
$$;

create or replace function public.haah__hash(t text)
returns text language sql immutable set search_path = public, pg_temp as $$
  select encode(extensions.digest(coalesce(t, ''), 'sha256'), 'hex');
$$;

-- hashed client IP from the request headers PostgREST forwards
create or replace function public.haah__ip()
returns text language plpgsql stable set search_path = public, pg_temp as $$
declare h json; ip text;
begin
  begin h := current_setting('request.headers', true)::json; exception when others then h := null; end;
  ip := coalesce(h ->> 'cf-connecting-ip', nullif(trim(split_part(coalesce(h ->> 'x-forwarded-for', ''), ',', 1)), ''), h ->> 'x-real-ip', 'unknown');
  return public.haah__hash('haah-ip:' || ip);
end $$;

-- free-space placement of a new drawing on a window.
-- Each pane is a 16×16 grid; existing drawings occupy cells, and each
-- drawing keeps half a cell of gap around it. Candidate spots are scored
-- by how snugly they sit against neighbours/edges (packing) and by
-- closeness to a random point (so the glass fills irregularly, like real
-- scribbles). Tries the last two panes at three sizes, then opens a new
-- pane. Runs while the window row is locked, so concurrent visitors queue.
create or replace function public.haah__place(p_window text, p_bw double precision, p_bh double precision)
returns table (page int, x real, y real, scale real)
language plpgsql volatile set search_path = public, pg_temp as $$
declare
  G constant int := 16;
  sizes real[] := array[0.46, 0.38, 0.31];
  maxp int; p int; L real; s real; cw int; ch int;
  occ boolean[]; r record; gx int; gy int; i int; j int; ok boolean;
  best real; bx int; byy int; tx real; ty real; sc real; contact int; per int;
  c0 int; c1 int; r0 int; r1 int;
begin
  select coalesce(max(w.page), 0) into maxp from haah_warmths w where w.window_id = p_window;
  for p in greatest(0, maxp - 1) .. maxp + 1 loop
    occ := array_fill(false, array[G * G]);
    for r in select w.x as cx, w.y as cy, w.bw * w.scale as ww, w.bh * w.scale as hh
             from haah_warmths w where w.window_id = p_window and w.page = p loop
      c0 := greatest(0, floor((r.cx - r.ww / 2) * G)::int); c1 := least(G - 1, ceil((r.cx + r.ww / 2) * G)::int - 1);
      r0 := greatest(0, floor((r.cy - r.hh / 2) * G)::int); r1 := least(G - 1, ceil((r.cy + r.hh / 2) * G)::int - 1);
      for j in r0 .. r1 loop for i in c0 .. c1 loop occ[j * G + i + 1] := true; end loop; end loop;
    end loop;
    foreach L in array sizes loop
      s := least(0.95, L / greatest(p_bw, p_bh));
      cw := ceil(p_bw * s * G)::int + 1; ch := ceil(p_bh * s * G)::int + 1;
      continue when cw > G or ch > G;
      tx := 0.3 + random() * 0.4; ty := 0.3 + random() * 0.4; best := null;
      for gy in 0 .. G - ch loop
        for gx in 0 .. G - cw loop
          ok := true;
          <<chk>> for j in gy .. gy + ch - 1 loop
            for i in gx .. gx + cw - 1 loop
              if occ[j * G + i + 1] then ok := false; exit chk; end if;
            end loop;
          end loop;
          if ok then
            contact := 0; per := 0;
            for i in gx .. gx + cw - 1 loop
              per := per + 2;
              if gy = 0 or occ[(gy - 1) * G + i + 1] then contact := contact + 1; end if;
              if gy + ch = G or occ[(gy + ch) * G + i + 1] then contact := contact + 1; end if;
            end loop;
            for j in gy .. gy + ch - 1 loop
              per := per + 2;
              if gx = 0 or occ[j * G + gx] then contact := contact + 1; end if;
              if gx + cw = G or occ[j * G + gx + cw + 1] then contact := contact + 1; end if;
            end loop;
            sc := contact::real / per - 1.6 * sqrt(((gx + cw / 2.0) / G - tx) ^ 2 + ((gy + ch / 2.0) / G - ty) ^ 2);
            if best is null or sc > best then best := sc; bx := gx; byy := gy; end if;
          end if;
        end loop;
      end loop;
      if best is not null then
        page := p; scale := s; x := (bx + cw / 2.0) / G; y := (byy + ch / 2.0) / G;
        return next; return;
      end if;
    end loop;
  end loop;
  page := maxp + 2; scale := least(0.95, 0.31 / greatest(p_bw, p_bh)); x := 0.5; y := 0.5;
  return next;
end $$;

-- ---------------------------------------------------------------------
-- letters API (anon)
-- ---------------------------------------------------------------------
create or replace function public.haah_create_letter(
  p_id text, p_scene int, p_drawing text, p_to text, p_from text, p_message text)
returns text language sql security definer set search_path = public, pg_temp as $$
  insert into haah_letters (id, scene, drawing, to_name, from_name, message)
  values (p_id, p_scene, p_drawing, nullif(p_to, ''), nullif(p_from, ''), nullif(p_message, ''))
  returning id;
$$;

create or replace function public.haah_get_letter(p_id text)
returns table (scene smallint, drawing text, to_name text, from_name text, message text, created_at timestamptz)
language sql stable security definer set search_path = public, pg_temp as $$
  select scene, drawing, to_name, from_name, message, created_at from haah_letters where id = p_id;
$$;

-- ---------------------------------------------------------------------
-- windows API
-- ---------------------------------------------------------------------
-- create a window owned by the signed-in user (anonymous sign-in is fine)
create or replace function public.haah_window_create(
  p_title text, p_nickname text, p_frame int, p_scene int, p_guide text, p_mode text, p_reveal_at timestamptz)
returns jsonb language plpgsql volatile security definer set search_path = public, pg_temp as $$
declare uid uuid := auth.uid(); wid text; k text;
begin
  if uid is null then raise exception 'haah:auth'; end if;
  if p_mode not in ('open', 'secret') then raise exception 'haah:bad'; end if;
  if p_mode = 'secret' and (p_reveal_at is null or p_reveal_at < now() + interval '1 minute' or p_reveal_at > now() + interval '400 days') then
    raise exception 'haah:date';
  end if;
  if (select count(*) from haah_windows where owner_id = uid and created_at > now() - interval '1 hour') >= 6 then raise exception 'haah:rate'; end if;
  if (select count(*) from haah_windows where owner_id = uid) >= 30 then raise exception 'haah:limit'; end if;
  wid := haah__rand_id(16); k := haah__rand_id(24);
  insert into haah_windows (id, owner_id, owner_key_hash, title, nickname, frame, scene, guide, mode, reveal_at)
  values (wid, uid, haah__hash(k), left(coalesce(trim(p_title), ''), 24), left(coalesce(trim(p_nickname), ''), 16),
          p_frame, p_scene, left(coalesce(trim(p_guide), ''), 80), p_mode,
          case when p_mode = 'secret' then p_reveal_at else null end);
  return jsonb_build_object('id', wid, 'key', k);
end $$;

-- public view of a window; warmths only when allowed
create or replace function public.haah_window_get(p_id text)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare uid uuid := auth.uid(); w haah_windows; is_owner boolean; revealed boolean; can_see boolean; cnt int; items jsonb; nnew int;
begin
  select * into w from haah_windows where id = p_id;
  if not found then raise exception 'haah:notfound'; end if;
  is_owner := uid is not null and uid = w.owner_id;
  revealed := w.mode = 'secret' and now() >= w.reveal_at;
  can_see  := w.mode = 'open' or (is_owner and revealed);
  select count(*) into cnt from haah_warmths where window_id = w.id;
  if is_owner then select count(*) into nnew from haah_warmths where window_id = w.id and created_at > w.owner_seen_at; end if;
  if can_see then
    select coalesce(jsonb_agg(jsonb_build_object(
      'id', m.id, 'drawing', m.drawing, 'bw', m.bw, 'bh', m.bh, 'page', m.page, 'x', m.x, 'y', m.y,
      'scale', m.scale, 'nickname', m.nickname, 'created_at', m.created_at) order by m.created_at), '[]'::jsonb)
    into items from haah_warmths m where m.window_id = w.id;
  end if;
  return jsonb_build_object(
    'id', w.id, 'title', w.title, 'nickname', w.nickname, 'frame', w.frame, 'scene', w.scene, 'guide', w.guide,
    'mode', w.mode, 'reveal_at', w.reveal_at, 'accepting', w.accepting, 'count', cnt, 'now', now(),
    'is_owner', is_owner, 'revealed', revealed, 'new_count', nnew, 'warmths', items);
end $$;

-- a visitor leaves a warmth (no login). Placement is decided here.
create or replace function public.haah_warmth_add(
  p_window text, p_drawing text, p_bw double precision, p_bh double precision, p_nickname text default '', p_visitor text default '')
returns jsonb language plpgsql volatile security definer set search_path = public, pg_temp as $$
declare w haah_windows; iph text := haah__ip(); vis text := left(coalesce(p_visitor, ''), 40); pl record; nid uuid; cnt int;
begin
  if p_drawing is null or p_drawing !~ '^[A-Za-z0-9_-]+$' or char_length(p_drawing) not between 8 and 48000 then raise exception 'haah:bad'; end if;
  if p_bw is null or p_bh is null or p_bw < 0.01 or p_bh < 0.01 or p_bw > 4 or p_bh > 4 then raise exception 'haah:bad'; end if;
  select * into w from haah_windows where id = p_window for update;
  if not found then raise exception 'haah:notfound'; end if;
  if not w.accepting then raise exception 'haah:closed'; end if;
  if w.mode = 'secret' and now() >= w.reveal_at then raise exception 'haah:closed'; end if;
  if (select count(*) from haah_warmths where ip_hash = iph and created_at > now() - interval '10 minutes') >= 8 then raise exception 'haah:rate'; end if;
  if vis <> '' and (select count(*) from haah_warmths where window_id = w.id and visitor = vis and created_at > now() - interval '3 minutes') >= 3 then raise exception 'haah:rate'; end if;
  if (select count(*) from haah_warmths where window_id = w.id and created_at > now() - interval '1 minute') >= 30 then raise exception 'haah:busy'; end if;
  select count(*) into cnt from haah_warmths where window_id = w.id;
  if cnt >= 600 then raise exception 'haah:full'; end if;
  select * into pl from haah__place(w.id, p_bw, p_bh);
  insert into haah_warmths (window_id, drawing, bw, bh, page, x, y, scale, nickname, ip_hash, visitor)
  values (w.id, p_drawing, p_bw, p_bh, pl.page, pl.x, pl.y, pl.scale, left(coalesce(trim(p_nickname), ''), 12), iph, vis)
  returning id into nid;
  return jsonb_build_object('id', nid, 'page', pl.page, 'x', pl.x, 'y', pl.y, 'scale', pl.scale, 'count', cnt + 1);
end $$;

-- owner: list own windows
create or replace function public.haah_my_windows()
returns jsonb language sql stable security definer set search_path = public, pg_temp as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', w.id, 'title', w.title, 'nickname', w.nickname, 'frame', w.frame, 'scene', w.scene, 'mode', w.mode,
    'reveal_at', w.reveal_at, 'accepting', w.accepting, 'created_at', w.created_at,
    'count', (select count(*) from haah_warmths m where m.window_id = w.id),
    'new_count', (select count(*) from haah_warmths m where m.window_id = w.id and m.created_at > w.owner_seen_at)
  ) order by w.created_at desc), '[]'::jsonb)
  from haah_windows w where w.owner_id = auth.uid();
$$;

-- owner: bind windows created on this device (proved by owner keys) to the signed-in account
create or replace function public.haah_claim(p_items jsonb)
returns int language plpgsql volatile security definer set search_path = public, pg_temp as $$
declare uid uuid := auth.uid(); n int := 0; it jsonb; c int;
begin
  if uid is null then raise exception 'haah:auth'; end if;
  if jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) > 50 then raise exception 'haah:bad'; end if;
  for it in select * from jsonb_array_elements(p_items) loop
    update haah_windows set owner_id = uid, updated_at = now()
     where id = it ->> 'id' and owner_key_hash = haah__hash(it ->> 'key') and owner_id <> uid;
    get diagnostics c = row_count; n := n + c;
  end loop;
  return n;
end $$;

create or replace function public.haah__owned(p_id text)
returns haah_windows language plpgsql stable set search_path = public, pg_temp as $$
declare w haah_windows;
begin
  select * into w from haah_windows where id = p_id;
  if not found then raise exception 'haah:notfound'; end if;
  if auth.uid() is null or w.owner_id <> auth.uid() then raise exception 'haah:forbidden'; end if;
  return w;
end $$;

create or replace function public.haah_window_seen(p_id text)
returns boolean language plpgsql volatile security definer set search_path = public, pg_temp as $$
begin perform haah__owned(p_id); update haah_windows set owner_seen_at = now() where id = p_id; return true; end $$;

create or replace function public.haah_window_update(
  p_id text, p_title text, p_nickname text, p_frame int, p_scene int, p_guide text)
returns boolean language plpgsql volatile security definer set search_path = public, pg_temp as $$
begin
  perform haah__owned(p_id);
  update haah_windows set title = left(coalesce(trim(p_title), ''), 24), nickname = left(coalesce(trim(p_nickname), ''), 16),
         frame = p_frame, scene = p_scene, guide = left(coalesce(trim(p_guide), ''), 80), updated_at = now()
   where id = p_id;
  return true;
end $$;

create or replace function public.haah_window_set_accepting(p_id text, p_on boolean)
returns boolean language plpgsql volatile security definer set search_path = public, pg_temp as $$
begin perform haah__owned(p_id); update haah_windows set accepting = p_on, updated_at = now() where id = p_id; return p_on; end $$;

create or replace function public.haah_window_delete(p_id text)
returns boolean language plpgsql volatile security definer set search_path = public, pg_temp as $$
begin perform haah__owned(p_id); delete from haah_windows where id = p_id; return true; end $$;

-- owner: arrivals list. Before a secret window opens it carries no content
-- (no drawing, no nickname) — only when each warmth arrived.
create or replace function public.haah_window_arrivals(p_id text)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare w haah_windows; can_see boolean;
begin
  w := haah__owned(p_id);
  can_see := w.mode = 'open' or now() >= w.reveal_at;
  return (select coalesce(jsonb_agg(jsonb_build_object('id', m.id, 'created_at', m.created_at,
            'nickname', case when can_see then m.nickname else null end) order by m.created_at desc), '[]'::jsonb)
          from haah_warmths m where m.window_id = p_id);
end $$;

create or replace function public.haah_warmth_delete(p_window text, p_warmth uuid)
returns boolean language plpgsql volatile security definer set search_path = public, pg_temp as $$
declare c int;
begin
  perform haah__owned(p_window);
  delete from haah_warmths where id = p_warmth and window_id = p_window;
  get diagnostics c = row_count; return c > 0;
end $$;

-- owner: report a warmth (or the whole window when p_warmth is null) to the operator
create or replace function public.haah_report(p_window text, p_warmth uuid, p_reason text)
returns boolean language plpgsql volatile security definer set search_path = public, pg_temp as $$
declare m haah_warmths;
begin
  perform haah__owned(p_window);
  if (select count(*) from haah_reports where reporter = auth.uid() and created_at > now() - interval '1 day') >= 30 then raise exception 'haah:rate'; end if;
  if p_warmth is not null then
    select * into m from haah_warmths where id = p_warmth and window_id = p_window;
    if not found then raise exception 'haah:notfound'; end if;
  end if;
  insert into haah_reports (window_id, warmth_id, drawing, nickname, reason, reporter)
  values (p_window, p_warmth, m.drawing, m.nickname, left(coalesce(p_reason, ''), 200), auth.uid());
  return true;
end $$;

-- ---------------------------------------------------------------------
-- permissions: only the API functions are callable from the browser
-- ---------------------------------------------------------------------
revoke all on function public.haah__rand_id(int), public.haah__hash(text), public.haah__ip(),
  public.haah__place(text, double precision, double precision), public.haah__owned(text) from public, anon, authenticated;

revoke all on function
  public.haah_create_letter(text, int, text, text, text, text), public.haah_get_letter(text),
  public.haah_window_create(text, text, int, int, text, text, timestamptz), public.haah_window_get(text),
  public.haah_warmth_add(text, text, double precision, double precision, text, text), public.haah_my_windows(), public.haah_claim(jsonb),
  public.haah_window_seen(text), public.haah_window_update(text, text, text, int, int, text),
  public.haah_window_set_accepting(text, boolean), public.haah_window_delete(text),
  public.haah_window_arrivals(text), public.haah_warmth_delete(text, uuid), public.haah_report(text, uuid, text)
from public;

grant execute on function
  public.haah_create_letter(text, int, text, text, text, text), public.haah_get_letter(text),
  public.haah_window_get(text), public.haah_warmth_add(text, text, double precision, double precision, text, text)
to anon, authenticated;

grant execute on function
  public.haah_window_create(text, text, int, int, text, text, timestamptz), public.haah_my_windows(), public.haah_claim(jsonb),
  public.haah_window_seen(text), public.haah_window_update(text, text, text, int, int, text),
  public.haah_window_set_accepting(text, boolean), public.haah_window_delete(text),
  public.haah_window_arrivals(text), public.haah_warmth_delete(text, uuid), public.haah_report(text, uuid, text)
to authenticated;
revoke execute on function
  public.haah_window_create(text, text, int, int, text, text, timestamptz), public.haah_my_windows(), public.haah_claim(jsonb),
  public.haah_window_seen(text), public.haah_window_update(text, text, text, int, int, text),
  public.haah_window_set_accepting(text, boolean), public.haah_window_delete(text),
  public.haah_window_arrivals(text), public.haah_warmth_delete(text, uuid), public.haah_report(text, uuid, text)
from anon;

-- ---------------------------------------------------------------------
-- operator review (Supabase dashboard only; this schema is not exposed
-- to the API). In SQL Editor:
--   select * from haah_admin.report_queue;
--   delete from public.haah_warmths where id = '<warmth_id>';
--   update public.haah_reports set status = 'removed' where id = <id>;
-- ---------------------------------------------------------------------
create schema if not exists haah_admin;
revoke all on schema haah_admin from public, anon, authenticated;
create or replace view haah_admin.report_queue as
  select r.id, r.status, r.created_at, r.reason, r.window_id, w.title as window_title,
         r.warmth_id, r.nickname, (m.id is not null) as still_on_window, r.drawing
    from public.haah_reports r
    left join public.haah_windows w on w.id = r.window_id
    left join public.haah_warmths m on m.id = r.warmth_id
   order by (r.status = 'open') desc, r.created_at desc;
