-- The 40 yard sprint (36.58 m; distance_m is whole metres), asked for on 2026-12-26. Same settings as the 30m and 40m.
insert into public.event_definitions (code, name, category, result_type, distance_m, uses_lanes, wind_measured, road_race_profile, sort_order)
  values ('40yd', '40 yards', 'sprint', 'time', 37, true, false, false, 45);
