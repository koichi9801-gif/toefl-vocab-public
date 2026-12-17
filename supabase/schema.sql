-- TOEFL単語帳: words テーブルと RLS
-- Supabase の SQL Editor に貼り付けて実行してください（再実行しても安全です）

create table if not exists public.words (
  id               uuid primary key default gen_random_uuid(),
  user_id          uuid not null default auth.uid() references auth.users (id) on delete cascade,
  word             text not null check (length(trim(word)) > 0),
  pos              text,
  meaning          text,
  example          text,
  example_ja       text,
  level            int  not null default 0 check (level between 0 and 6),
  due              date,
  mastered         boolean not null default false,
  right_count      int  not null default 0,
  wrong_count      int  not null default 0,
  last_answered_at timestamptz,
  created_at       timestamptz not null default now()
);

-- つづりの訂正候補（/api/enrich が判定。訂正されるか「そのまま」を選ぶと null）
alter table public.words add column if not exists suggestion text;

-- ユーザーごとに単語は小文字で一意
create unique index if not exists words_user_word_lower_idx
  on public.words (user_id, lower(word));

-- 今日の出題取得用
create index if not exists words_user_due_idx
  on public.words (user_id, mastered, due);

alter table public.words enable row level security;

drop policy if exists "words_select_own" on public.words;
create policy "words_select_own" on public.words
  for select to authenticated
  using (user_id = (select auth.uid()));

drop policy if exists "words_insert_own" on public.words;
create policy "words_insert_own" on public.words
  for insert to authenticated
  with check (user_id = (select auth.uid()));

drop policy if exists "words_update_own" on public.words;
create policy "words_update_own" on public.words
  for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

drop policy if exists "words_delete_own" on public.words;
create policy "words_delete_own" on public.words
  for delete to authenticated
  using (user_id = (select auth.uid()));

-- ---------------------------------------------------------------
-- 発音音声（/api/audio が Google 音声合成で作った mp3）の保存先
-- 公開バケット: 読み出しは URL を知っていれば誰でも可（中身は英単語・例文の音声だけ）
-- 書き込みは本人のフォルダ（<user_id>/...）にだけ可
insert into storage.buckets (id, name, public)
values ('audio', 'audio', true)
on conflict (id) do nothing;

drop policy if exists "audio_insert_own" on storage.objects;
create policy "audio_insert_own" on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'audio'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

-- ---------------------------------------------------------------
-- クイック登録（Apple ショートカットから /api/quick-add で単語だけ登録する）
-- 個人トークンはハッシュだけ保存。トークンでできるのは quick_add_* 関数（登録）だけ。
-- テーブルは RLS 有効・ポリシーなしなので、API からは直接読み書きできない。

-- 単語が出てきた文（最大10件）
alter table public.words add column if not exists contexts text[] not null default '{}';

create table if not exists public.quick_add_tokens (
  user_id      uuid primary key references auth.users (id) on delete cascade,
  token_hash   text not null unique,
  created_at   timestamptz not null default now(),
  last_used_at timestamptz
);
alter table public.quick_add_tokens enable row level security;

create table if not exists public.quick_add_hits (
  user_id uuid not null references auth.users (id) on delete cascade,
  at      timestamptz not null default now()
);
create index if not exists quick_add_hits_user_at_idx on public.quick_add_hits (user_id, at);
alter table public.quick_add_hits enable row level security;

create or replace function public._qa_hash(p_token text) returns text
language sql immutable set search_path = '' as $$
  select encode(extensions.digest(convert_to(coalesce(p_token, ''), 'UTF8'), 'sha256'), 'hex')
$$;

-- トークンから user_id を引く（無効なら null）
create or replace function public._qa_user(p_token text) returns uuid
language sql stable security definer set search_path = public as $$
  select user_id from public.quick_add_tokens where token_hash = public._qa_hash(p_token)
$$;

-- 本人向け: トークンを発行（古いものは無効になる）。生のトークンはこの戻り値でしか見えない
create or replace function public.create_quick_add_token() returns text
language plpgsql security definer set search_path = public as $$
declare
  t text;
begin
  if auth.uid() is null then raise exception 'not authenticated'; end if;
  t := 'tv_' || translate(rtrim(encode(extensions.gen_random_bytes(32), 'base64'), '='), '+/', '-_');
  insert into public.quick_add_tokens (user_id, token_hash, created_at, last_used_at)
  values (auth.uid(), public._qa_hash(t), now(), null)
  on conflict (user_id) do update
    set token_hash = excluded.token_hash, created_at = now(), last_used_at = null;
  return t;
end $$;

create or replace function public.revoke_quick_add_token() returns void
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'not authenticated'; end if;
  delete from public.quick_add_tokens where user_id = auth.uid();
end $$;

create or replace function public.quick_add_token_status()
returns table (created_at timestamptz, last_used_at timestamptz)
language sql stable security definer set search_path = public as $$
  select t.created_at, t.last_used_at from public.quick_add_tokens t where t.user_id = auth.uid()
$$;

-- 1分あたり30回の回数制限に達しているか
create or replace function public._qa_limited(p_user uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select count(*) >= 30 from public.quick_add_hits where user_id = p_user and at > now() - interval '1 minute'
$$;

-- API 用: トークンを確認する（Claude で生成する前に本人か・回数制限に達していないかを見る）。
-- 回数は数えるだけで、記録は quick_add_word で行う（API を通さず直接呼ばれても制限がかかるように）
-- 戻り値 {"ok":true,"user_id","email"} / {"ok":false,"reason":"invalid"|"rate_limited"}
create or replace function public.quick_add_auth(p_token text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  uid uuid := public._qa_user(p_token);
  mail text;
begin
  if uid is null then return jsonb_build_object('ok', false, 'reason', 'invalid'); end if;
  if public._qa_limited(uid) then return jsonb_build_object('ok', false, 'reason', 'rate_limited'); end if;
  update public.quick_add_tokens set last_used_at = now() where user_id = uid;
  select email into mail from auth.users where id = uid;
  return jsonb_build_object('ok', true, 'user_id', uid, 'email', mail);
end $$;

-- API 用: 単語を登録（登録済みなら出てきた文を足すだけ）。ここで回数を記録する
-- 戻り値 {"status":"added"|"exists","id","word"} / {"status":"rate_limited"}
create or replace function public.quick_add_word(p_token text, p_word text, p_context text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  uid uuid := public._qa_user(p_token);
  w public.words;
  ctx text := nullif(left(btrim(coalesce(p_context, '')), 500), '');
begin
  if uid is null then raise exception 'invalid token'; end if;
  if public._qa_limited(uid) then return jsonb_build_object('status', 'rate_limited'); end if;
  delete from public.quick_add_hits where at < now() - interval '1 hour';
  insert into public.quick_add_hits (user_id) values (uid);

  -- 同じ語が同時に2回届いても重複エラーにしない（後のほうは「登録済み」扱い）
  insert into public.words (user_id, word, level, due, mastered, contexts)
  values (uid, p_word, 0, (now() at time zone 'Asia/Tokyo')::date, false,
          case when ctx is null then '{}'::text[] else array[ctx] end)
  on conflict (user_id, lower(word)) do nothing
  returning * into w;
  if found then
    return jsonb_build_object('status', 'added', 'id', w.id, 'word', w.word);
  end if;

  select * into w from public.words where user_id = uid and lower(word) = lower(p_word);
  if ctx is not null and not (ctx = any (w.contexts)) then
    update public.words set contexts = (array[ctx] || contexts)[1:10] where id = w.id;
  end if;
  return jsonb_build_object('status', 'exists', 'id', w.id, 'word', w.word);
end $$;

-- API 用: 生成した意味・例文を書き込む（まだ意味のない本人の行だけ）
create or replace function public.quick_add_card(p_token text, p_id uuid, p_card jsonb) returns void
language plpgsql security definer set search_path = public as $$
declare
  uid uuid := public._qa_user(p_token);
begin
  if uid is null then raise exception 'invalid token'; end if;
  update public.words
     set pos = p_card->>'pos', meaning = p_card->>'meaning', example = p_card->>'example',
         example_ja = p_card->>'example_ja', suggestion = nullif(p_card->>'suggestion', '')
   where id = p_id and user_id = uid and meaning is null;
end $$;

revoke all on function public._qa_hash(text), public._qa_user(text), public._qa_limited(uuid),
  public.create_quick_add_token(), public.revoke_quick_add_token(), public.quick_add_token_status(),
  public.quick_add_auth(text), public.quick_add_word(text, text, text), public.quick_add_card(text, uuid, jsonb)
  from public, anon, authenticated;
grant execute on function public.create_quick_add_token(), public.revoke_quick_add_token(),
  public.quick_add_token_status() to authenticated;
grant execute on function public.quick_add_auth(text), public.quick_add_word(text, text, text),
  public.quick_add_card(text, uuid, jsonb) to anon;
