-- The event list grows from 46 to 281, matching what the client picks from in Roster: short track, wheelchair and
-- frame running races, more relays, walks, road and cross country distances, hill races, seated and standing events.
-- Left out because results cannot score them yet: relays without exactly four runners, races for distance in a set
-- time (One Hour), and gym tests counted in repetitions or weight.
-- only_sex replaces the event codes that were written into the guard. Any event except a combined one can be mixed.

alter table public.event_definitions add column only_sex public.event_sex;

-- One event per item: code | name (when it differs) | metres | flags | only for. Flags: L lanes, W wind measured, R also in
-- road races, H measured as a height, D as a distance. "# kind result" starts a kind of event. The order here is the
-- order organizers see.
with items as (
  select btrim(item, E' \n\r') as item, n
  from string_to_table($list$
  # sprint time;
  10m||10|L; 20m||20|L; 25m||25|L; 30m||30|L; 40m||40|L; 50m||50|L; 55m||55|L; 60m||60|L; 60mWC|60m wheelchair|60|L;
  60mFR|60m frame running|60|L; 70m||70|LW; 75m||75|LW; 80m||80|LW; 90m||90|LW; 100m||100|LW;
  100mWC|100m wheelchair|100|LW; 100mFR|100m frame running|100|LW; 120m||120|LW; 150m||150|LW; 200m||200|LW;
  200msh|200m short track|200|L; 200mWC|200m wheelchair|200|LW; 200mFR|200m frame running|200|LW; 250m||250|L;
  300m||300|L; 300msh|300m short track|300|L; 350m||350|L; 400m||400|L; 400msh|400m short track|400|L;
  400mWC|400m wheelchair|400|L; 400mFR|400m frame running|400|L;
  # hurdles time;
  40mH|40m hurdles|40|L; 50mH|50m hurdles|50|L; 55mH|55m hurdles|55|L; 60mH|60m hurdles|60|L; 80mH|80m hurdles|80|LW;
  100mH|100m hurdles|100|LW; 110mH|110m hurdles|110|LW|men; 200mH|200m hurdles|200|LW; 300mH|300m hurdles|300|L;
  400mH|400m hurdles|400|L;
  # middle_distance time;
  500m||500; 500msh|500m short track|500; 600m||600; 600msh|600m short track|600; 700m||700; 800m||800|L;
  800msh|800m short track|800; 800mWC|800m wheelchair|800|L; 800mFR|800m frame running|800|L; 1000m||1000;
  1000msh|1000m short track|1000; 1200m||1200; 1500m||1500; 1500msh|1500m short track|1500;
  1500mWC|1500m wheelchair|1500; 1500mFR|1500m frame running|1500; 1600m||1600; Mile||1609;
  Milesh|Mile short track|1609; 2000m||2000; 2000msh|2000m short track|2000; 3000m||3000; 3000msh|3000m short track|3000;
  # long_distance time;
  3200m||3200; 2Miles|Two miles|3219; 2Milessh|Two miles short track|3219; 5000m||5000; 5000msh|5000m short track|5000;
  5000mWC|5000m wheelchair|5000; 5000mFR|5000m frame running|5000; 10000m|10,000m|10000;
  10000mWC|10,000m wheelchair|10000; 20000m|20,000m|20000; 25000m|25,000m|25000; 30000m|30,000m|30000;
  # steeplechase time;
  1500mSC|1500m steeplechase|1500; 2000mSC|2000m steeplechase|2000; 3000mSC|3000m steeplechase|3000;
  # race_walk time;
  600mW|600m race walk|600; 700mW|700m race walk|700; 800mW|800m race walk|800; 1000mW|1000m race walk|1000;
  1100mW|1100m race walk|1100; 1200mW|1200m race walk|1200; 1500mW|1500m race walk|1500; MileW|Mile race walk|1609;
  2000mW|2000m race walk|2000; 3000mW|3000m race walk|3000; 3000mWsh|3000m race walk short track|3000;
  5000mW|5000m race walk|5000; 5000mWsh|5000m race walk short track|5000; 10000mW|10,000m race walk|10000;
  15000mW|15,000m race walk|15000; 20000mW|20,000m race walk|20000; HMWT|Half marathon race walk (track)|21098;
  30000mW|30,000m race walk|30000; 35000mW|35,000m race walk|35000; MarWT|Marathon race walk (track)|42195;
  50000mW|50,000m race walk|50000; 0p5kmW|0.5km race walk (road)|500|R; 1kmW|1km race walk (road)|1000|R;
  1p5kmW|1.5km race walk (road)|1500|R; 2kmW|2km race walk (road)|2000|R; 3kmW|3km race walk (road)|3000|R;
  5kmW|5km race walk (road)|5000|R; 10kmW|10km race walk (road)|10000|R; 15kmW|15km race walk (road)|15000|R;
  20kmW|20km race walk (road)|20000|R; HMW|Half marathon race walk (road)|21098|R; 25kmW|25km race walk (road)|25000|R;
  30kmW|30km race walk (road)|30000|R; 35kmW|35km race walk (road)|35000|R; MarW|Marathon race walk (road)|42195|R;
  50kmW|50km race walk (road)|50000|R;
  # relay time;
  4x40m|4 × 40m relay|160|L; 4x50m|4 × 50m relay|200|L; 4x60m|4 × 60m relay|240|L; 4x80m|4 × 80m relay|320|L;
  4x100m|4 × 100m relay|400|L; 4x100msh|4 × 100m relay short track|400|L; 4x100mWC|4 × 100m relay wheelchair|400|L;
  4x200m|4 × 200m relay|800|L; 4x200msh|4 × 200m relay short track|800|L; 4x300m|4 × 300m relay|1200|L;
  4x400m|4 × 400m relay|1600|L; 4x400msh|4 × 400m relay short track|1600|L; 4x400mWC|4 × 400m relay wheelchair|1600|L;
  1000mRelay|1000m medley relay|1000|L; SMR|Sprint medley relay||L; SMR1124|Sprint medley relay (1-1-2-4)|800|L;
  ShuttleHR|Shuttle hurdles relay||L|mixed; 4x1lap|4 × 1 lap relay||L; 4x2laps|4 × 2 laps relay||L;
  4x600m|4 × 600m relay|2400; 4x800m|4 × 800m relay|3200; 4x800msh|4 × 800m relay short track|3200;
  4x1500m|4 × 1500m relay|6000; 4x1500msh|4 × 1500m relay short track|6000; 4xMile|4 × mile relay|6437;
  4xMilesh|4 × mile relay short track|6437; Relay6428|600m, 400m, 200m, 800m relay|2000; DMR|Distance medley relay|4000;
  4x0p5km|4 × 0.5km relay (road)|2000|R; 4x1p5km|4 × 1.5km relay (road)|6000|R;
  4x1p5kmXC|4 × 1.5km cross country relay|6000|R;
  # road time;
  0p5km|0.5km road|500|R; 0p7km|0.7km road|700|R; 1km|1km road|1000|R; 1p5km|1.5km road|1500|R;
  MileRoad|Mile road|1609|R; 2km|2km road|2000|R; 2p5km|2.5km road|2500|R; 3km|3km road|3000|R;
  2MilesRoad|Two miles road|3219|R; 3p5km|3.5km road|3500|R; 4km|4km road|4000|R; 5km|5km road|5000|R;
  5kmFR|5km road frame running|5000|R; Parkrun|Park run|5000|R; 6km|6km road|6000|R; 7km|7km road|7000|R;
  8km|8km road|8000|R; 10km|10km road|10000|R; 10kmFR|10km road frame running|10000|R; 10p5km|10.5km road|10500|R;
  12km|12km road|12000|R; 15km|15km road|15000|R; 10MilesRoad|Ten miles road|16093|R; 20km|20km road|20000|R;
  HM|Half marathon|21098|R; HMWC|Half marathon wheelchair|21098|R; HMFR|Half marathon frame running|21098|R;
  15MilesRoad|15 miles road|24140|R; 25km|25km road|25000|R; 30km|30km road|30000|R; 35km|35km road|35000|R;
  Mar|Marathon|42195|R; MarWC|Marathon wheelchair|42195|R; MarFR|Marathon frame running|42195|R; 50km|50km road|50000|R;
  50MilesRoad|50 miles road|80467|R; 100km|100km road|100000|R; 160km|160km road|160000|R;
  # cross_country time;
  XC0p5km|Cross country 0.5km|500|R; XC0p8km|Cross country 0.8km|800|R; XC1km|Cross country 1km|1000|R;
  XC1p2km|Cross country 1.2km|1200|R; XC1p5km|Cross country 1.5km|1500|R; XC1p7km|Cross country 1.7km|1700|R;
  XC2km|Cross country 2km|2000|R; XC2p5km|Cross country 2.5km|2500|R; XC2p7km|Cross country 2.7km|2700|R;
  XC3km|Cross country 3km|3000|R; XC3p4km|Cross country 3.4km|3400|R; XC3p5km|Cross country 3.5km|3500|R;
  XC4km|Cross country 4km|4000|R; XC4p5km|Cross country 4.5km|4500|R; XC4p7km|Cross country 4.7km|4700|R;
  XC5km|Cross country 5km|5000|R; XC5p5km|Cross country 5.5km|5500|R; XC6km|Cross country 6km|6000|R;
  XC6p4km|Cross country 6.4km|6400|R; XC6p5km|Cross country 6.5km|6500|R; XC7km|Cross country 7km|7000|R;
  XC7p5km|Cross country 7.5km|7500|R; XC7p7km|Cross country 7.7km|7700|R; XC8km|Cross country 8km|8000|R;
  XC8p5km|Cross country 8.5km|8500|R; XC9km|Cross country 9km|9000|R; XC9p5km|Cross country 9.5km|9500|R;
  XC9p8km|Cross country 9.8km|9800|R; XC10km|Cross country 10km|10000|R; XC10p5km|Cross country 10.5km|10500|R;
  XC11km|Cross country 11km|11000|R; XC11p5km|Cross country 11.5km|11500|R; XC12km|Cross country 12km|12000|R;
  XC14km|Cross country 14km|14000|R; XC16km|Cross country 16km|16000|R; XC18km|Cross country 18km|18000|R;
  XC|Cross country, other distance||R;
  # trail time;
  Trail5km|Trail race 5km|5000|R; Trail10km|Trail race 10km|10000|R; Trail11km|Trail race 11km|11000|R;
  Trail21km|Trail race 21km|21000|R; Trail|Trail race||R;
  # fell time;
  Fell5km|Hill race 5km|5000|R; Fell10km|Hill race 10km|10000|R; Fell|Hill race||R;
  # jump distance;
  HJ|High jump||H; SHJ|Standing high jump||H; PV|Pole vault||H; LJ|Long jump||W; LJZ|Long jump (zone)||W;
  SLJ|Standing long jump; TJ|Triple jump||W; TJZ|Triple jump (zone)||W; STJ|Standing triple jump;
  # throw distance;
  SP|Shot put; SPS|Seated shot put; DT|Discus throw; DTS|Seated discus throw; HT|Hammer throw; JT|Javelin throw;
  JTS|Seated javelin throw; WT|Weight throw; BT|Ball throw; CT|Club throw; CTS|Seated club throw;
  MBT|Medicine ball throw;
  # combined points;
  Tet|Tetrathlon|||women; TTet|Throws tetrathlon; Pen|Pentathlon; Pensh|Pentathlon short track|||women;
  TPen|Throws pentathlon; Hep|Heptathlon|||women; Hepsh|Heptathlon short track|||men; Oct|Octathlon|||men;
  Dec|Decathlon|||men;
  # test time;
  Fly10m|Flying 10m|10; Fly20m|Flying 20m|20; Fly30m|Flying 30m|30; Fly40m|Flying 40m|40;
  Stand10m|Standing start 10m|10; Stand20m|Standing start 20m|20; Stand30m|Standing start 30m|30;
  Stand40m|Standing start 40m|40; SJ3A|Standing 3-jump (alternating leg)||D; SJ3S|Standing 3-jump (single leg)||D;
  SJ3D|Standing 3-jump (double leg)||D; SJ5A|Standing 5-jump (alternating leg)||D; SJ5S|Standing 5-jump (single leg)||D;
  SJ5D|Standing 5-jump (double leg)||D; SJ10A|Standing 10-jump (alternating leg)||D;
  SJ10S|Standing 10-jump (single leg)||D; JumpReach|Jump and reach||D; UFSP|Underhand forward shot throw||D;
  OBSP|Overhead backward shot throw||D; StSP|Standing shot put||D; StDT|Standing discus throw||D;
  StJT|Standing javelin throw||D;
$list$, ';') with ordinality as t (item, n)
), grouped as (
  select item, n, max(n) filter (where item like '#%') over (order by n) as head from items where item <> ''
), events as (
  select string_to_array(g.item, '|') as f, string_to_array(h.item, ' ') as kind, row_number() over (order by g.n) * 10 as place
  from grouped g join grouped h on h.n = g.head
  where g.item not like '#%'
)
insert into public.event_definitions (code, name, category, result_type, distance_m, uses_lanes, wind_measured, road_race_profile, sort_order, only_sex)
select f[1], coalesce(nullif(f[2], ''), f[1]), kind[2]::public.event_category,
  (case when f[4] like '%H%' then 'height' when f[4] like '%D%' then 'distance' else kind[3] end)::public.result_type,
  nullif(f[3], '')::integer, coalesce(f[4] like '%L%', false), coalesce(f[4] like '%W%', false), coalesce(f[4] like '%R%', false),
  place::smallint, nullif(f[5], '')::public.event_sex
from events
on conflict (code) do update set sort_order = excluded.sort_order, only_sex = excluded.only_sex;

create or replace function private.guard_competition_event()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  def record;
begin
  if new.age_group_id is not null and not exists (
    select 1 from public.age_groups g where g.id = new.age_group_id and g.competition_id = new.competition_id
  ) then
    raise exception 'age_group_mismatch' using errcode = '23514';
  end if;
  -- Events saved before a rule existed can still be hidden or renamed, so only a new event or a changed one is checked.
  if tg_op = 'INSERT' or (new.event_code, new.sex) is distinct from (old.event_code, old.sex) then
    select d.category, d.only_sex into def from public.event_definitions d where d.code = new.event_code;
    if new.sex = 'mixed' and def.category = 'combined' then
      raise exception 'combined_not_mixed' using errcode = '23514';
    end if;
    if def.only_sex is not null and new.sex <> def.only_sex then
      raise exception 'wrong_sex_for_event' using errcode = '23514';
    end if;
  end if;
  return new;
end;
$$;

-- Copying a meet's setup leaves out an old event its rules no longer allow, instead of refusing the whole copy.
do $do$
declare
  src text := pg_get_functiondef('public.copy_competition_setup'::regproc);
  old text := 'from public.competition_events e
    left join public.age_groups og on og.id = e.age_group_id
    left join public.age_groups ng on ng.competition_id = p_to and ng.name = og.name
    where e.competition_id = p_from';
begin
  src := replace(src, chr(13), '');
  if position(old in src) = 0 then raise exception 'copy_competition_setup is not the expected version'; end if;
  execute replace(src, old, 'from public.competition_events e
    join public.event_definitions d on d.code = e.event_code and coalesce(d.only_sex, e.sex) = e.sex
    left join public.age_groups og on og.id = e.age_group_id
    left join public.age_groups ng on ng.competition_id = p_to and ng.name = og.name
    where e.competition_id = p_from');
end;
$do$;
