begin;
alter table public.sb_telegram_posts add column if not exists message_kind text not null default 'text' check (message_kind in ('text','photo'));
commit;
