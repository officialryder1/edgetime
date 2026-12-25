-- Client, 2026-12-25: jumps and throws can have up to 10 attempts, and an athlete can retire (r) during them.
-- A retired athlete keeps what they did before. At a bar, r can follow failures there: r, xr, xxr.
alter table public.field_attempts
  drop constraint field_attempts_attempt_no_check,
  drop constraint field_attempts_shape,
  add constraint field_attempts_attempt_no_check check (attempt_no between 1 and 10),
  add constraint field_attempts_shape check (
    (attempt_no is not null and height is null and outcome in ('mark', 'foul', 'pass', 'retired')
      and (outcome = 'mark') = (mark is not null) and (outcome = 'mark' or wind is null))
    or (height is not null and attempt_no is null and outcome ~ '^(o|xo|xxo|xxx|x|xx|-|x-|xx-|r|xr|xxr)$'
      and mark is null and wind is null));
