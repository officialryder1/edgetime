-- One event of a decathlon or heptathlon. On its own because a new enum value can only be used once it is committed.
alter type public.round_kind add value if not exists 'part';
