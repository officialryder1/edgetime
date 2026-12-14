-- Do not record UPDATEs that change nothing but updated_at (for example pressing "Save" without
-- editing). They made the audit log noisy without telling a reader anything.
create or replace function private.audit_row()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'UPDATE' and (to_jsonb(new) - 'updated_at') = (to_jsonb(old) - 'updated_at') then
    return null;
  end if;

  insert into public.audit_log (action, table_name, row_id, old_data, new_data)
  values (
    tg_op,
    tg_table_schema || '.' || tg_table_name,
    coalesce(
      case when tg_op = 'DELETE' then to_jsonb(old) else to_jsonb(new) end ->> 'id',
      null
    ),
    case when tg_op in ('UPDATE', 'DELETE') then to_jsonb(old) end,
    case when tg_op in ('INSERT', 'UPDATE') then to_jsonb(new) end
  );
  return null;
end;
$$;
