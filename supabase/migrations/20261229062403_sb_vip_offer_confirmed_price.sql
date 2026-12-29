-- Owner confirmed the monthly price; pre-launch only.
update public.sb_vip_offer set price_cents = 299 where id = 1 and phase = 'interest';
