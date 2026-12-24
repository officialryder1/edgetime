-- Names as shown on the public pages (20270121000000_middle_names). Run on dev with execute_sql; it only reads.
-- Expect passed = total (7). The same cases are in tests/athletes.test.ts for listName.
select count(*) filter (where private.list_name(first, last) = shown) as passed, count(*) as total,
  string_agg(private.list_name(first, last), '; ') filter (where private.list_name(first, last) is distinct from shown) as failed
from (values
  ('Ada', 'Okafor', 'Ada OKAFOR'),
  ('mary-jane ANNE', 'o''neil', 'Mary-Jane Anne O''NEIL'),
  ('Ada', 'grace OKAFOR', 'Ada Grace OKAFOR'),
  ('Ada', 'Grace Ife Okafor', 'Ada Grace Ife OKAFOR'),
  ('Pieter', 'van der Berg', 'Pieter VAN DER BERG'),
  ('Ana', 'Rosa de Silva', 'Ana Rosa DE SILVA'),
  ('Myself', '', 'Myself')
) as t(first, last, shown);
