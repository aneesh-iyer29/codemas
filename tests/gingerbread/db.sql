-- tests/gingerbread/db.sql: 0007_gingerbread.sql as players and as an admin, in both editions.
--   ~/.codemas-localdb/check.sh supabase/migrations/0007_gingerbread.sql tests/gingerbread/db.sql
-- check.sh runs this right after the migration, in one transaction that rolls back, so nothing is kept. now() stands
-- still all the while, so a test that bakes, hearts or reports again first clears the caller's log (as the owner).
-- The stack's players (its README): tester1 and tester2 have profiles; an account without one plays player3. More
-- accounts, made here and rolled back with the rest: reporters (three made just now, two made two days ago, one made
-- just now that has solved a day, and two made 23 and 25 hours ago), and 13 owners for the lane.
-- gb_bodies, gb_fits and the name corpus are format.ts's, demo.ts's and corpus.ts's output; tests/gingerbread/sql.test.ts
-- checks they still are.

-- Who's who, in settings any role can read.
do $t$
declare
  v_id uuid;
  v_who text;
begin
  perform set_config('gb.t1', coalesce((select id::text from public.profiles where username = 'tester1'), ''), true);
  perform set_config('gb.t2', coalesce((select id::text from public.profiles where username = 'tester2'), ''), true);
  perform set_config('gb.p3', coalesce((select u.id::text from auth.users u
                                        where not exists (select 1 from public.profiles p where p.id = u.id)
                                        order by u.id limit 1), ''), true);
  if current_setting('gb.t1') = '' or current_setting('gb.t2') = '' then
    raise exception 'FAIL: the stack has no tester1 or tester2 (ask the lead to run reset.sh)';
  end if;
  if public.current_day() < 1 then raise exception 'FAIL: the beta has no released day, so nothing here can be baked'; end if;
  foreach v_who in array array['y1', 'y2', 'y3', 'o1', 'o2', 's1', 'h23', 'h25', 'l01', 'l02', 'l03', 'l04', 'l05', 'l06', 'l07',
                               'l08', 'l09', 'l10', 'l11', 'l12', 'l13'] loop
    v_id := gen_random_uuid();
    insert into auth.users (id, aud, role) values (v_id, 'authenticated', 'authenticated');
    insert into public.profiles (id, full_name, username) values (v_id, 'Gingerbread Check', 'gbcheck_' || v_who);
    perform set_config('gb.' || v_who, v_id::text, true);
  end loop;
  update public.profiles set created_at = now() - interval '2 days'
   where id in (current_setting('gb.o1')::uuid, current_setting('gb.o2')::uuid);
  update public.profiles set created_at = now() - interval '23 hours' where id = current_setting('gb.h23')::uuid;
  update public.profiles set created_at = now() - interval '25 hours' where id = current_setting('gb.h25')::uuid;
  insert into public.solves (user_id, day) values (current_setting('gb.s1')::uuid, 1);
end $t$;

-- Passes only if p_sql fails with p_code: the code our functions raise, or a SQLSTATE such as 42501.
create function pg_temp.fails(p_sql text, p_code text) returns void language plpgsql as $f$
declare v_failed boolean := false;
begin
  begin
    execute p_sql;
  exception when others then
    if sqlerrm <> p_code and sqlstate <> p_code then
      raise exception 'FAIL: % failed with % (%), not %', p_sql, sqlerrm, sqlstate, p_code;
    end if;
    v_failed := true;
  end;
  if not v_failed then raise exception 'FAIL: % went through; expected %', p_sql, p_code; end if;
end $f$;

-- The code p_sql fails with (ours, else the SQLSTATE), or 'ok'.
create function pg_temp.code(p_sql text) returns text language plpgsql as $f$
begin
  execute p_sql;
  return 'ok';
exception when others then
  return case when sqlerrm ~ '^[A-Z_]+$' then sqlerrm else sqlstate end;
end $f$;

-- Runs p_sql as the owner (clearing a log, ageing a house); val answers its first value as text.
create function pg_temp.own(p_sql text) returns void language plpgsql security definer as $f$
begin
  execute p_sql;
end $f$;
create function pg_temp.val(p_sql text) returns text language plpgsql security definer as $f$
declare v text;
begin
  execute p_sql into v;
  return v;
end $f$;

-- Acts as a test player ('t1', 't2', 'p3', 'y1'...), or as a signed-in session with no user in it (null).
create function pg_temp.act(p_who text) returns void language sql as $f$
  select set_config('request.jwt.claims',
                    case when p_who is null then ''
                         else json_build_object('sub', current_setting('gb.' || p_who), 'role', 'authenticated')::text end,
                    true);
$f$;
create function pg_temp.id(p_who text) returns uuid language sql as $f$ select current_setting('gb.' || p_who)::uuid $f$;

-- Clears every rate limit in both editions.
create function pg_temp.unrate() returns void language sql security definer as $f$
  delete from public.gingerbread_log;
  delete from live.gingerbread_log;
$f$;

-- Bodies as the client sends them (serializeHouse): the starters, then every sample.
create temp table gb_bodies (name text primary key, body jsonb not null);
insert into gb_bodies (name, body) values
  ('cottage', '{"v":1,"shell":{"plan":"rect","w":7,"d":6,"st":1,"roof":"gable","gf":0,"wall":0,"wp":"plain","rt":3,"rp":"smooth","ic":"drips","icc":12,"snow":1,"board":"round","bc":0,"lights":0},"pieces":[[0,1,0,0,0,0,0],[1,1,-10,8,0,12,0],[1,1,10,8,0,12,0],[2,6,-6,10,0,0,0]]}'),
  ('tower', '{"v":1,"shell":{"plan":"round","w":6,"d":6,"st":2,"roof":"cone","gf":0,"wall":2,"wp":"plain","rt":5,"rp":"smooth","ic":"scallops","icc":1,"snow":1,"board":"round","bc":0,"lights":0},"pieces":[[0,1,0,0,0,10,0],[1,1,0,22,0,12,1],[1,1,12,8,0,12,2],[1,1,-12,8,0,12,2]]}'),
  ('chalet', '{"v":1,"shell":{"plan":"rect","w":7,"d":7,"st":1,"roof":"steep","gf":1,"wall":4,"wp":"timber","rt":1,"rp":"smooth","ic":"drips","icc":12,"snow":2,"board":"round","bc":0,"lights":0},"pieces":[[0,1,0,0,0,0,1],[1,1,-10,8,0,12,0],[1,1,10,8,0,12,0],[1,1,0,24,0,12,1],[2,5,-6,10,0,0,2]]}'),
  ('blank', '{"v":1,"shell":{"plan":"rect","w":7,"d":6,"st":1,"roof":"gable","gf":0,"wall":0,"wp":"plain","rt":0,"rp":"smooth","ic":"drips","icc":12,"snow":1,"board":"round","bc":0,"lights":0},"pieces":[]}'),
  ('sample 1', '{"v":1,"shell":{"plan":"rect","w":9,"d":7,"st":2,"roof":"steep","gf":0,"wall":4,"wp":"plain","rt":2,"rp":"buttons","ic":"beads","icc":0,"snow":1,"board":"square","bc":0,"lights":1},"pieces":[[0,1,0,0,0,0,0],[1,1,-11,7,0,0,0],[1,1,11,7,0,0,0],[1,1,-10,22,0,0,0],[1,1,10,22,0,0,0],[1,1,0,22,0,0,1],[1,2,0,7,0,0,0],[1,2,0,22,0,0,0],[1,2,0,38,0,0,2],[1,4,0,7,0,0,0],[1,4,0,22,0,0,0],[1,4,0,38,0,0,2],[4,1,-16,10,0,0],[4,1,16,10,0,0],[4,1,-10,30,2,0],[4,1,10,30,2,0],[4,1,0,32,1,0],[5,1,-6,8,0,0],[5,1,6,8,0,0],[6,0,-14,18,0,0,1],[6,0,14,18,4,1,1],[3,0,-22,22,0,6,1],[3,0,22,22,0,5,1]]}'),
  ('sample 2', '{"v":1,"shell":{"plan":"rect","w":8,"d":7,"st":1,"roof":"hip","gf":0,"wall":0,"wp":"bricks","rt":3,"rp":"shingles","ic":"drips","icc":12,"snow":1,"board":"round","bc":1,"lights":0},"pieces":[[0,1,0,0,0,14,1],[1,1,-10,6,0,6,0],[1,1,10,6,0,6,0],[1,3,-8,6,0,6,0],[1,3,8,6,0,6,0],[1,2,-6,6,0,6,0],[1,2,6,6,0,6,0],[1,4,-6,6,0,6,0],[1,4,6,6,0,6,0],[15,2,0,14,0,0],[3,5,-11,4,0,0,1],[3,5,-5,4,0,4,1],[3,5,0,4,0,6,1],[3,5,5,4,0,9,1],[3,5,11,4,0,11,1],[3,5,-6,10,0,1,1],[3,5,0,10,0,3,1],[3,5,6,10,0,7,1],[3,6,-11,4,0,11,1],[3,6,-5,4,0,9,1],[3,6,0,4,0,6,1],[3,6,5,4,0,4,1],[3,6,11,4,0,0,1],[3,0,-16,18,0,0,2],[3,0,16,18,0,9,2]]}'),
  ('sample 3', '{"v":1,"shell":{"plan":"rect","w":8,"d":6,"st":1,"roof":"gable","gf":1,"wall":2,"wp":"timber","rt":6,"rp":"wafers","ic":"beads","icc":13,"snow":1,"board":"square","bc":3,"lights":1},"pieces":[[0,1,0,0,0,14,0],[1,1,-10,6,0,3,0],[1,1,10,6,0,3,0],[1,1,0,21,0,3,2],[1,2,-5,6,0,3,0],[1,2,5,6,0,3,0],[1,4,-5,6,0,3,0],[1,4,5,6,0,3,0],[2,5,6,10,0,0,0],[10,1,0,28,0,0],[17,0,18,18,7,0],[16,0,-18,18,0,3]]}'),
  ('sample 4', '{"v":1,"shell":{"plan":"round","w":7,"d":6,"st":1,"roof":"cone","gf":0,"wall":0,"wp":"dots","rt":4,"rp":"smooth","ic":"scallops","icc":12,"snow":1,"board":"round","bc":1,"lights":0},"pieces":[[0,1,0,0,0,0,2],[1,1,-12,6,0,6,2],[1,1,12,6,0,6,2],[1,1,-29,6,0,6,0],[1,1,29,6,0,6,0],[10,1,-6,16,0,0],[10,1,6,16,0,1],[10,5,-24,6,0,0],[10,5,-12,6,0,2],[10,5,0,6,0,1],[10,5,12,6,0,2],[10,5,24,6,0,0],[14,0,-18,16,0,6,0],[14,0,18,16,3,6,0],[14,0,-20,-8,0,6,1]]}'),
  ('sample 5', '{"v":1,"shell":{"plan":"round","w":6,"d":6,"st":2,"roof":"dome","gf":0,"wall":1,"wp":"plain","rt":5,"rp":"smooth","ic":"beads","icc":10,"snow":1,"board":"round","bc":2,"lights":1},"pieces":[[0,1,0,0,0,10,0],[1,1,0,22,0,10,1],[1,1,-16,7,0,10,0],[1,1,16,7,0,10,0],[1,1,-22,23,0,10,0],[1,1,22,23,0,10,0],[8,1,12,2,1,15,16],[8,1,-36,2,1,15,16],[16,0,14,16,0,10],[3,5,0,4,0,10,1],[3,5,-8,4,0,1,1],[3,5,8,4,0,4,1]]}'),
  ('sample 6', '{"v":1,"shell":{"plan":"rect","w":7,"d":6,"st":1,"roof":"steep","gf":0,"wall":4,"wp":"plain","rt":2,"rp":"smooth","ic":"drips","icc":8,"snow":2,"board":"round","bc":0,"lights":0},"pieces":[[0,1,0,0,0,9,1],[1,1,-9,7,0,8,0],[1,1,9,7,0,8,0],[1,2,0,7,0,8,0],[1,2,0,22,0,8,1],[1,4,0,7,0,8,0],[1,4,0,22,0,8,1],[13,0,16,12,0,12,1],[13,0,-18,-4,0,12,2],[13,0,8,18,0,8,0],[13,5,-8,6,0,12,1],[3,5,8,8,0,8,0]]}'),
  ('sample 7', '{"v":1,"shell":{"plan":"rect","w":9,"d":9,"st":1,"roof":"flat","gf":0,"wall":5,"wp":"dots","rt":3,"rp":"smooth","ic":"scallops","icc":1,"snow":1,"board":"square","bc":2,"lights":1},"pieces":[[0,1,0,0,0,11,0],[1,1,-12,6,0,11,3],[1,1,12,6,0,11,3],[1,2,0,6,0,11,0],[1,4,0,6,0,11,0],[14,9,-10,-10,0,6,0],[14,9,10,-10,2,5,0],[14,9,-10,10,5,5,0],[14,9,10,10,1,6,0],[14,9,0,0,0,6,1],[17,0,-22,22,1,11]]}'),
  ('sample 8', '{"v":1,"shell":{"plan":"rect","w":5,"d":5,"st":1,"roof":"gable","gf":0,"wall":1,"wp":"plain","rt":0,"rp":"shingles","ic":"drips","icc":12,"snow":1,"board":"round","bc":0,"lights":0},"pieces":[[0,1,0,0,0,0,0],[1,4,0,7,0,0,2],[12,0,7,10,7,0],[4,0,0,13,0,0],[4,0,0,19,2,6],[4,0,0,24,4,0]]}'),
  ('sample 9', '{"v":1,"shell":{"plan":"round","w":8,"d":6,"st":1,"roof":"dome","gf":0,"wall":4,"wp":"plain","rt":2,"rp":"smooth","ic":"drips","icc":12,"snow":2,"board":"round","bc":0,"lights":0},"pieces":[[0,1,0,0,0,14,2],[1,1,-14,6,0,13,2],[1,1,14,6,0,13,2],[17,0,-18,14,1,0],[17,0,18,14,7,8],[17,0,0,22,0,5],[13,0,-10,20,0,12,1]]}'),
  ('sample 10', '{"v":1,"shell":{"plan":"rect","w":8,"d":6,"st":1,"roof":"gable","gf":0,"wall":0,"wp":"plain","rt":0,"rp":"buttons","ic":"beads","icc":15,"snow":1,"board":"square","bc":0,"lights":1},"pieces":[[0,1,0,0,0,0,1],[1,1,-10,6,0,15,0],[1,1,10,6,0,15,0],[1,2,0,6,0,15,0],[1,4,0,6,0,15,0],[8,1,-15,17,0,15,15],[11,1,-10,3,0,4],[11,1,10,3,0,8]]}'),
  ('sample 11', '{"v":1,"shell":{"plan":"rect","w":9,"d":8,"st":2,"roof":"hip","gf":0,"wall":0,"wp":"bricks","rt":1,"rp":"shingles","ic":"scallops","icc":12,"snow":1,"board":"square","bc":0,"lights":0},"pieces":[[0,1,0,0,0,0,0],[1,1,-11,7,0,12,0],[1,1,11,7,0,12,0],[1,1,-11,22,0,12,0],[1,1,11,22,0,12,0],[1,1,0,22,0,12,1],[1,3,-10,7,0,12,0],[1,3,10,7,0,12,0],[1,3,-10,22,0,12,0],[1,3,10,22,0,12,0],[1,2,0,22,0,12,0],[2,7,0,7,0,0,0],[2,8,0,7,0,0,2]]}'),
  ('sample 12', '{"v":1,"shell":{"plan":"rect","w":9,"d":7,"st":1,"roof":"gable","gf":0,"wall":0,"wp":"plain","rt":7,"rp":"smooth","ic":"drips","icc":12,"snow":1,"board":"round","bc":0,"lights":0},"pieces":[[0,1,0,0,0,7,0],[1,1,-12,7,0,7,0],[1,1,12,7,0,7,0],[1,2,0,7,0,7,0],[1,4,0,7,0,7,0],[3,1,-15,16,0,0,0],[7,1,-14,16,0,12,1],[7,1,-11,16,0,12,1],[7,1,-8,16,0,12,1],[7,1,-4,16,0,12,1],[7,1,-1,16,0,12,1],[7,1,2,16,0,12,1],[7,1,6,16,0,12,1],[3,1,9,16,0,0,0],[7,1,10,16,0,12,1],[7,1,13,16,0,12,1]]}')
;
-- Whether each kind fits each surface (format.ts kindFits), on a shell of each roof: 18 kinds × surfaces 0..9 by kind.
create temp table gb_fits (shell jsonb not null, bits text not null);
insert into gb_fits (shell, bits) values
  ('{"plan":"rect","w":7,"d":6,"st":1,"roof":"gable","gf":0,"wall":0,"wp":"plain","rt":0,"rp":"smooth","ic":"drips","icc":12,"snow":1,"board":"round","bc":0,"lights":0}', '011110000001111000000000011000111111100011111110001111111000100000000011111110001111111000111111100011111110000111111000111110000010000110001000000000011110000010000000001000000000'),
  ('{"plan":"rect","w":7,"d":6,"st":1,"roof":"gable","gf":1,"wall":0,"wp":"plain","rt":0,"rp":"smooth","ic":"drips","icc":12,"snow":1,"board":"round","bc":0,"lights":0}', '011110000001111000000000011000111111100011111110001111111000100000000011111110001111111000111111100011111110000111111000111110000010000110001000000000011110000010000000001000000000'),
  ('{"plan":"rect","w":7,"d":6,"st":2,"roof":"steep","gf":0,"wall":0,"wp":"plain","rt":0,"rp":"smooth","ic":"drips","icc":12,"snow":1,"board":"round","bc":0,"lights":0}', '011110000001111000000000011000111111100011111110001111111000100000000011111110001111111000111111100011111110000111111000111110000010000110001000000000011110000010000000001000000000'),
  ('{"plan":"rect","w":7,"d":6,"st":1,"roof":"hip","gf":0,"wall":0,"wp":"plain","rt":0,"rp":"smooth","ic":"drips","icc":12,"snow":1,"board":"round","bc":0,"lights":0}', '011110000001111000000000011110111111111011111111101111111110100000000011111111101111111110111111111011111111100111111110111110000010000111101000000000011110000010000000001000000000'),
  ('{"plan":"rect","w":7,"d":6,"st":1,"roof":"flat","gf":0,"wall":0,"wp":"plain","rt":0,"rp":"smooth","ic":"drips","icc":12,"snow":1,"board":"round","bc":0,"lights":0}', '011110000001111000000000000001111110000111111000001111100000100000000111111000001111100000111110000111111000000111100000111110000110000000011000000001011110000010000000011000000001'),
  ('{"plan":"round","w":7,"d":6,"st":1,"roof":"cone","gf":0,"wall":0,"wp":"plain","rt":0,"rp":"smooth","ic":"drips","icc":12,"snow":1,"board":"round","bc":0,"lights":0}', '010000000001000000000000010000110001000011000100001100010000100000000011000100001100010000110001000011000100000100010000110000000010000100001000000000010000000010000000001000000000'),
  ('{"plan":"round","w":7,"d":6,"st":1,"roof":"dome","gf":0,"wall":0,"wp":"plain","rt":0,"rp":"smooth","ic":"drips","icc":12,"snow":1,"board":"round","bc":0,"lights":0}', '010000000001000000000000010000110001000011000100001100010000100000000011000100001100010000110001000011000100000100010000110000000010000100001000000000010000000010000000001000000000')
;
-- The cottage starter, for the bakes.
create function pg_temp.body(p_name text default 'cottage') returns jsonb language sql as $f$
  select body from pg_temp.gb_bodies where name = p_name
$f$;

grant select on pg_temp.gb_bodies, pg_temp.gb_fits to anon, authenticated;
grant execute on function pg_temp.fails(text, text), pg_temp.code(text), pg_temp.own(text), pg_temp.val(text), pg_temp.act(text),
                          pg_temp.id(text), pg_temp.unrate(), pg_temp.body(text)
  to anon, authenticated;

-- 1. Bodies, as the owner: every starter and sample passes in both editions, each kind fits exactly the surfaces the
-- client lets it, and everything the client couldn't have sent fails.
do $t$
declare
  r record;
  v_k int;
  v_s int;
  v_extra constant text[] := array['0', '0', '0', '0', null, null, '0', '4', '4', null, null, null, null, '0', '0', null, null, null];
  v_piece jsonb;
  v_ok boolean;
  v_bad text;
  b constant jsonb := pg_temp.body();
  b_flat constant jsonb := jsonb_set(pg_temp.body(), '{shell,roof}', '"flat"') || '{"pieces": []}';
  b_round constant jsonb := jsonb_set(jsonb_set(pg_temp.body(), '{shell,plan}', '"round"'), '{shell,roof}', '"dome"') || '{"pieces": []}';
begin
  for r in select * from gb_bodies loop
    if not public.gingerbread_valid(r.body) or not live.gingerbread_valid(r.body) then
      raise exception 'FAIL: % was refused', r.name;
    end if;
  end loop;

  for r in select * from gb_fits loop
    for v_k in 0..17 loop
      for v_s in 0..9 loop
        v_piece := format('[%s, %s, 0, %s, 0, 0%s]', v_k, v_s, case when v_k = 0 then 0 else 8 end,
                          coalesce(', ' || v_extra[v_k + 1], ''))::jsonb;
        v_ok := public.gingerbread_valid(jsonb_build_object('v', 1, 'shell', r.shell, 'pieces', jsonb_build_array(v_piece)));
        if v_ok <> (substr(r.bits, v_k * 10 + v_s + 1, 1) = '1') then
          raise exception 'FAIL: kind % on surface % of % was %', v_k, v_s, r.shell, case when v_ok then 'let through' else 'refused' end;
        end if;
      end loop;
    end loop;
  end loop;

  -- one change at a time to the cottage, each something parseHouse would have fixed or refused
  select string_agg(x.label, ', ') into v_bad
  from (values
    ('null', null::jsonb), ('an array', '[]'), ('a string', '"house"'), ('no fields', '{}'),
    ('v 2', b || '{"v": 2}'), ('v "1"', b || '{"v": "1"}'), ('no v', b - 'v'), ('an extra field', b || '{"x": 1}'),
    ('no shell', b - 'shell'), ('shell an array', b || '{"shell": []}'),
    ('a shell field missing', jsonb_set(b, '{shell}', (b -> 'shell') - 'board')),
    ('an extra shell field', jsonb_set(b, '{shell,foo}', '1')),
    ('w 4', jsonb_set(b, '{shell,w}', '4')), ('w 10', jsonb_set(b, '{shell,w}', '10')),
    ('w 7.5', jsonb_set(b, '{shell,w}', '7.5')), ('w "7"', jsonb_set(b, '{shell,w}', '"7"')),
    ('d null', jsonb_set(b, '{shell,d}', 'null')), ('st 3', jsonb_set(b, '{shell,st}', '3')),
    ('a cone on a rect', jsonb_set(b, '{shell,roof}', '"cone"')),
    ('a gable on a round', jsonb_set(b, '{shell,plan}', '"round"')),
    ('plan "square"', jsonb_set(b, '{shell,plan}', '"square"')), ('wp "stripes"', jsonb_set(b, '{shell,wp}', '"stripes"')),
    ('rp 1', jsonb_set(b, '{shell,rp}', '1')), ('ic "lace"', jsonb_set(b, '{shell,ic}', '"lace"')),
    ('board "oval"', jsonb_set(b, '{shell,board}', '"oval"')), ('wall 6', jsonb_set(b, '{shell,wall}', '6')),
    ('rt 8', jsonb_set(b, '{shell,rt}', '8')), ('icc 16', jsonb_set(b, '{shell,icc}', '16')),
    ('snow -1', jsonb_set(b, '{shell,snow}', '-1')), ('bc 4', jsonb_set(b, '{shell,bc}', '4')),
    ('lights 2', jsonb_set(b, '{shell,lights}', '2')), ('gf true', jsonb_set(b, '{shell,gf}', 'true')),
    ('pieces an object', b || '{"pieces": {}}'), ('no pieces', b - 'pieces'),
    ('141 pieces', b || jsonb_build_object('pieces', (select jsonb_agg('[3, 0, 0, 20, 0, 0, 0]'::jsonb) from generate_series(1, 141)))),
    ('a piece not a list', b || '{"pieces": [5]}'), ('5 numbers', b || '{"pieces": [[3, 1, 0, 8, 0]]}'),
    ('8 numbers', b || '{"pieces": [[3, 1, 0, 8, 0, 0, 0, 0]]}'), ('a string number', b || '{"pieces": [[3, 1, 0, "8", 0, 0, 0]]}'),
    ('a fraction', b || '{"pieces": [[3, 1, 0, 8.5, 0, 0, 0]]}'), ('1000', b || '{"pieces": [[3, 1, 0, 1000, 0, 0, 0]]}'),
    ('a null', b || '{"pieces": [[3, 1, 0, null, 0, 0, 0]]}'), ('kind 18', b || '{"pieces": [[18, 1, 0, 8, 0, 0]]}'),
    ('kind -1', b || '{"pieces": [[-1, 1, 0, 8, 0, 0]]}'), ('surface 10', b || '{"pieces": [[3, 10, 0, 8, 0, 0, 0]]}'),
    ('surface -1', b || '{"pieces": [[3, -1, 0, 8, 0, 0, 0]]}'),
    ('u 97', b || '{"pieces": [[3, 1, 97, 8, 0, 0, 0]]}'), ('u -65', b || '{"pieces": [[3, 1, -65, 8, 0, 0, 0]]}'),
    ('v 97', b || '{"pieces": [[3, 1, 0, 97, 0, 0, 0]]}'), ('rot 8', b || '{"pieces": [[3, 1, 0, 8, 8, 0, 0]]}'),
    ('colour 16', b || '{"pieces": [[3, 1, 0, 8, 0, 16, 0]]}'), ('a door off the bottom', b || '{"pieces": [[0, 1, 0, 1, 0, 0, 0]]}'),
    ('a gumdrop without its size', b || '{"pieces": [[3, 1, 0, 8, 0, 0]]}'),
    ('a peppermint with a size', b || '{"pieces": [[4, 1, 0, 8, 0, 0, 0]]}'),
    ('a gumdrop of size 3', b || '{"pieces": [[3, 1, 0, 8, 0, 0, 3]]}'),
    ('piping of length 0', b || '{"pieces": [[7, 1, 0, 8, 0, 0, 0]]}'), ('piping of length 17', b || '{"pieces": [[7, 1, 0, 8, 0, 0, 17]]}'),
    ('a lollipop on a wall', b || '{"pieces": [[6, 1, 0, 8, 0, 0, 0]]}'),
    ('a hip plane on a gable', b || '{"pieces": [[3, 7, 0, 8, 0, 0, 0]]}'),
    ('3 doors', b || '{"pieces": [[0, 1, -8, 0, 0, 0, 0], [0, 2, 0, 0, 0, 0, 0], [0, 3, 0, 0, 0, 0, 0]]}'),
    ('13 windows', b || jsonb_build_object('pieces', (select jsonb_agg(jsonb_build_array(1, 1 + i % 4, 0, 8, 0, 0, 0)) from generate_series(1, 13) i))),
    ('3 chimneys', b || '{"pieces": [[2, 5, 0, 8, 0, 0, 0], [2, 6, 0, 8, 0, 0, 0], [2, 5, 8, 8, 0, 0, 0]]}'),
    ('121 sugar', b || jsonb_build_object('pieces', (select jsonb_agg('[6, 0, 0, 20, 0, 0, 0]'::jsonb) from generate_series(1, 60))
                                                    || '[[3, 1, 0, 8, 0, 0, 0]]'::jsonb)),
    -- off the surfaces' boxes (surfaces.ts keepOnShell's reach on any shell), a line's far end too
    ('u 31 on the board', b || '{"pieces": [[3, 0, 31, 0, 0, 0, 0]]}'), ('v -31 on the board', b || '{"pieces": [[3, 0, 0, -31, 0, 0, 0]]}'),
    ('u -21 on a wall', b || '{"pieces": [[3, 2, -21, 8, 0, 0, 0]]}'), ('v -3 on a wall', b || '{"pieces": [[3, 1, 0, -3, 0, 0, 0]]}'),
    ('v 68 on a wall', b || '{"pieces": [[3, 4, 0, 68, 0, 0, 0]]}'), ('u 25 on a roof', b || '{"pieces": [[3, 5, 25, 8, 0, 0, 0]]}'),
    ('v 40 on a roof', b || '{"pieces": [[3, 6, 0, 40, 0, 0, 0]]}'), ('v 22 on the top', b_flat || '{"pieces": [[3, 9, 0, 22, 0, 0, 0]]}'),
    ('u -22 on the top', b_flat || '{"pieces": [[3, 9, -22, 0, 0, 0, 0]]}'),
    ('u 57 round a round wall', b_round || '{"pieces": [[3, 1, 57, 8, 0, 0, 0]]}'),
    ('v 38 on a round wall', b_round || '{"pieces": [[3, 1, 0, 38, 0, 0, 0]]}'),
    ('u -63 round a dome', b_round || '{"pieces": [[3, 5, -63, 8, 0, 0, 0]]}'), ('v 37 on a dome', b_round || '{"pieces": [[3, 5, 0, 37, 0, 0, 0]]}'),
    ('a line past the board', b || '{"pieces": [[7, 0, 0, 0, 0, 0, 16]]}'),
    ('a line turned past the board (toward +v there)', b || '{"pieces": [[7, 0, 0, 0, 6, 0, 16]]}'),
    ('a line up past a wall', b || '{"pieces": [[8, 1, 0, 40, 2, 0, 16]]}'),
    ('a line slanting past a wall', b || '{"pieces": [[8, 1, 10, 8, 1, 0, 8]]}'),
    ('a 9 by 9 house on the round board', jsonb_set(jsonb_set(jsonb_set(b, '{shell,w}', '9'), '{shell,d}', '9'), '{shell,board}', '"round"')),
    ('over 8192 bytes', b || jsonb_build_object('name', repeat('x', 8000)))
  ) x (label, body)
  where public.gingerbread_valid(x.body) is not false or live.gingerbread_valid(x.body) is not false;
  if v_bad is not null then raise exception 'FAIL: bodies let through: %', v_bad; end if;

  -- and the edges of every range pass
  select string_agg(x.label, ', ') into v_bad
  from (values
    ('w 5, d 9', jsonb_set(jsonb_set(b, '{shell,w}', '5'), '{shell,d}', '9')),
    ('a name field', b || '{"name": "Mint Nook"}'),
    ('the edges of the board, a wall and a roof', b || '{"pieces": [[3, 0, -30, 30, 7, 15, 2], [3, 0, 30, -30, 0, 0, 0],
       [3, 2, -20, -2, 0, 0, 0], [3, 4, 20, 67, 0, 0, 0], [3, 5, -24, -2, 0, 0, 0], [3, 6, 24, 39, 0, 0, 0]]}'),
    ('the edges of the top', b_flat || '{"pieces": [[3, 9, -21, 21, 0, 0, 0], [3, 9, 21, -21, 0, 0, 0]]}'),
    ('the edges of a round house', b_round || '{"pieces": [[3, 1, -56, -2, 0, 0, 0], [3, 1, 56, 37, 0, 0, 0],
       [3, 5, -62, -2, 0, 0, 0], [3, 5, 62, 36, 0, 0, 0]]}'),
    ('lines ending on the edges', b || '{"pieces": [[7, 0, 0, 0, 0, 0, 15], [7, 0, 0, 16, 2, 0, 16], [8, 1, 0, 35, 2, 0, 16],
       [8, 1, 0, 40, 6, 0, 16], [7, 0, 9, 9, 1, 0, 10]]}'),
    ('a 9 by 9 house on the square board', jsonb_set(jsonb_set(jsonb_set(b, '{shell,w}', '9'), '{shell,d}', '9'), '{shell,board}', '"square"')),
    ('piping of length 1 and 16', b || '{"pieces": [[7, 1, 0, 8, 0, 0, 1], [8, 1, 0, 4, 2, 0, 16]]}'),
    ('2 doors, 12 windows, 2 chimneys', b || jsonb_build_object('pieces',
       '[[0, 1, -8, 0, 0, 0, 0], [0, 3, 0, 0, 0, 0, 2], [2, 5, 0, 8, 0, 0, 0], [2, 6, 0, 8, 0, 0, 2]]'::jsonb
       || (select jsonb_agg(jsonb_build_array(1, 1 + i % 4, 0, 8, 0, 0, i % 4)) from generate_series(1, 12) i))),
    ('120 sugar', b || jsonb_build_object('pieces', (select jsonb_agg('[6, 0, 0, 20, 0, 0, 1]'::jsonb) from generate_series(1, 60)))),
    -- (140 pieces can't be had for 120 sugar: only doors are free)
    ('122 pieces for 120 sugar', b || jsonb_build_object('pieces', (select jsonb_agg('[7, 0, 0, 20, 0, 0, 4]'::jsonb) from generate_series(1, 120))
                                                                   || '[[0, 1, 0, 0, 0, 0, 0], [0, 3, 0, 0, 0, 0, 1]]'::jsonb))
  ) x (label, body)
  where public.gingerbread_valid(x.body) is not true or live.gingerbread_valid(x.body) is not true;
  if v_bad is not null then raise exception 'FAIL: bodies refused: %', v_bad; end if;
end $t$;

-- 2. Signed out: no RPC and no table, in either edition.
set local role anon;
do $t$
declare
  f text;
begin
  foreach f in array array['public', 'live'] loop
    perform pg_temp.fails(format($q$select %s.save_gingerbread('Mint Nook', pg_temp.body())$q$, f), '42501');
    perform pg_temp.fails(format($q$select %s.delete_gingerbread()$q$, f), '42501');
    perform pg_temp.fails(format($q$select * from %s.gingerbread_house(%L)$q$, f, current_setting('gb.t1')), '42501');
    perform pg_temp.fails(format($q$select * from %s.gingerbread_gallery('new', null, 24, 0)$q$, f), '42501');
    perform pg_temp.fails(format($q$select * from %s.gingerbread_lane()$q$, f), '42501');
    perform pg_temp.fails(format($q$select %s.heart_gingerbread(%L, true)$q$, f, current_setting('gb.t1')), '42501');
    perform pg_temp.fails(format($q$select %s.report_gingerbread(%L, 'name')$q$, f, current_setting('gb.t1')), '42501');
    perform pg_temp.fails(format($q$select %s.gingerbread_valid('{}')$q$, f), '42501');
    perform pg_temp.fails(format($q$select 1 from %s.gingerbread_houses$q$, f), '42501');
    perform pg_temp.fails(format($q$select 1 from %s.gingerbread_bakers$q$, f), '42501');
    perform pg_temp.fails(format($q$select 1 from %s.gingerbread_hidden_review$q$, f), '42501');
  end loop;
end $t$;
reset role;

set local role authenticated;

-- 3. Signed in: still no table, view or validator directly, in either edition.
do $t$
declare
  f text;
  t text;
begin
  perform pg_temp.act('t1');
  foreach f in array array['public', 'live'] loop
    foreach t in array array['gingerbread_houses', 'gingerbread_hearts', 'gingerbread_reports', 'gingerbread_log',
                             'gingerbread_hidden_log', 'gingerbread_bakers'] loop
      perform pg_temp.fails(format('select 1 from %s.%s', f, t), '42501');
      perform pg_temp.fails(format('delete from %s.%s', f, t), '42501');
    end loop;
    perform pg_temp.fails(format('select 1 from %s.gingerbread_hidden_review', f), '42501');
    perform pg_temp.fails(format($q$insert into %s.gingerbread_houses (user_id, name, body) values (auth.uid(), 'x', '{}')$q$, f), '42501');
    perform pg_temp.fails(format($q$update %s.gingerbread_houses set hidden = false$q$, f), '42501');
    perform pg_temp.fails(format($q$insert into %s.gingerbread_hearts (user_id, house) values (auth.uid(), %L)$q$, f, current_setting('gb.t2')), '42501');
    perform pg_temp.fails(format($q$select %s.gingerbread_valid('{}')$q$, f), '42501');
  end loop;
end $t$;

-- 4. A session with no user, and an account with no profile.
do $t$
begin
  perform pg_temp.act(null);
  perform pg_temp.fails($q$select public.save_gingerbread('Mint Nook', pg_temp.body())$q$, 'NOT_SIGNED_IN');
  perform pg_temp.fails($q$select public.delete_gingerbread()$q$, 'NOT_SIGNED_IN');
  perform pg_temp.fails(format($q$select public.heart_gingerbread(%L, true)$q$, current_setting('gb.t1')), 'NOT_SIGNED_IN');
  perform pg_temp.fails(format($q$select public.report_gingerbread(%L, 'name')$q$, current_setting('gb.t1')), 'NOT_SIGNED_IN');
  if current_setting('gb.p3') <> '' then
    perform pg_temp.act('p3');
    perform pg_temp.fails($q$select public.save_gingerbread('Mint Nook', pg_temp.body())$q$, 'NO_PROFILE');
    perform pg_temp.fails(format($q$select public.heart_gingerbread(%L, true)$q$, current_setting('gb.t1')), 'NO_PROFILE');
    perform pg_temp.fails(format($q$select public.report_gingerbread(%L, 'name')$q$, current_setting('gb.t1')), 'NO_PROFILE');
  else
    raise notice 'skipped NO_PROFILE: the stack has no account without a profile';
  end if;
end $t$;

-- 5. tester1 bakes: rev 1, then once per 10 s; a second bake keeps the first date and drops a "name" in the body.
-- Names are cleaned and checked before the rate limit, as the client checks them.
do $t$
declare
  r jsonb;
  r2 jsonb;
begin
  perform pg_temp.act('t1');
  r := public.save_gingerbread('Gumdrop Manor', pg_temp.body());
  if (r ->> 'rev')::int <> 1 or (r ->> 'hidden')::boolean or (r ->> 'created_at') is null then
    raise exception 'FAIL: the first bake answered %', r;
  end if;
  perform pg_temp.fails($q$select public.save_gingerbread('Gumdrop Manor', pg_temp.body())$q$, 'RATE_LIMITED');
  if pg_temp.val(format('select rev from public.gingerbread_houses where user_id = %L', current_setting('gb.t1')))::int <> 1 then
    raise exception 'FAIL: a refused bake changed the house';
  end if;

  perform pg_temp.fails($q$select public.save_gingerbread('', pg_temp.body())$q$, 'BAD_NAME');
  perform pg_temp.fails($q$select public.save_gingerbread('    ', pg_temp.body())$q$, 'BAD_NAME');
  perform pg_temp.fails($q$select public.save_gingerbread(null, pg_temp.body())$q$, 'BAD_NAME');
  perform pg_temp.fails($q$select public.save_gingerbread(repeat('x', 33), pg_temp.body())$q$, 'BAD_NAME');
  perform pg_temp.fails($q$select public.save_gingerbread('Candy 🍬 House', pg_temp.body())$q$, 'BAD_NAME');
  perform pg_temp.fails($q$select public.save_gingerbread('Gumdrop #1', pg_temp.body())$q$, 'BAD_NAME');
  perform pg_temp.fails($q$select public.save_gingerbread('Mint: Nook', pg_temp.body())$q$, 'BAD_NAME');
  perform pg_temp.fails($q$select public.save_gingerbread('Ελληνικό Hall', pg_temp.body())$q$, 'BAD_NAME');
  perform pg_temp.fails($q$select public.save_gingerbread('me@home', pg_temp.body())$q$, 'NAME_NOT_ALLOWED');
  perform pg_temp.fails($q$select public.save_gingerbread('visit www.cookies', pg_temp.body())$q$, 'NAME_NOT_ALLOWED');
  perform pg_temp.fails($q$select public.save_gingerbread('gingerbread.io', pg_temp.body())$q$, 'NAME_NOT_ALLOWED');
  perform pg_temp.fails($q$select public.save_gingerbread('Cheap.XYZ now', pg_temp.body())$q$, 'NAME_NOT_ALLOWED');
  perform pg_temp.fails($q$select public.save_gingerbread('Visit evil.comé', pg_temp.body())$q$, 'NAME_NOT_ALLOWED');
  perform pg_temp.fails($q$select public.save_gingerbread('Visit evil. comé', pg_temp.body())$q$, 'NAME_NOT_ALLOWED');
  perform pg_temp.fails($q$select public.save_gingerbread('t.me Hut', pg_temp.body())$q$, 'NAME_NOT_ALLOWED');
  perform pg_temp.fails($q$select public.save_gingerbread('shop . com', pg_temp.body())$q$, 'NAME_NOT_ALLOWED');
  perform pg_temp.fails($q$select public.save_gingerbread('shop dot com', pg_temp.body())$q$, 'NAME_NOT_ALLOWED');
  perform pg_temp.fails($q$select public.save_gingerbread('2024', pg_temp.body())$q$, 'BAD_NAME');
  perform pg_temp.fails($q$select public.save_gingerbread('!!!', pg_temp.body())$q$, 'BAD_NAME');
  -- rude words, as for usernames but on whole words: letters may repeat, -s or -es may follow, and accents, leetspeak,
  -- case, fancy letters and spaced-out letters don't hide one. Two made-up words stand in for the list (removed again
  -- after the bakes below that must pass; db.sql's name corpus tries many more)
  perform pg_temp.own($q$insert into public.banned_terms (term) values ('grinchy'), ('bossy') on conflict do nothing$q$);
  perform pg_temp.fails($q$select public.save_gingerbread('Grinchy Hut', pg_temp.body())$q$, 'NAME_NOT_ALLOWED');
  perform pg_temp.fails($q$select public.save_gingerbread('the GR-IN-CH-Y hut', pg_temp.body())$q$, 'NAME_NOT_ALLOWED');
  perform pg_temp.fails($q$select public.save_gingerbread('G R I N C H Y', pg_temp.body())$q$, 'NAME_NOT_ALLOWED');
  perform pg_temp.fails($q$select public.save_gingerbread('Grinchys Hut', pg_temp.body())$q$, 'NAME_NOT_ALLOWED');
  perform pg_temp.fails($q$select public.save_gingerbread(U&'\FF27\FF52\FF49\FF4E\FF43\FF48\FF59 Inn', pg_temp.body())$q$, 'NAME_NOT_ALLOWED');
  perform pg_temp.fails($q$select public.save_gingerbread('Grrrinnchyyy', pg_temp.body())$q$, 'NAME_NOT_ALLOWED');
  perform pg_temp.fails($q$select public.save_gingerbread('Gr1nchy Hut', pg_temp.body())$q$, 'NAME_NOT_ALLOWED');
  perform pg_temp.fails($q$select public.save_gingerbread('Gríñçhÿ Hut', pg_temp.body())$q$, 'NAME_NOT_ALLOWED');
  perform pg_temp.fails($q$select public.save_gingerbread('Grınchy Hut', pg_temp.body())$q$, 'NAME_NOT_ALLOWED');
  perform pg_temp.fails($q$select public.save_gingerbread('Boßy Hut', pg_temp.body())$q$, 'NAME_NOT_ALLOWED');
  perform pg_temp.fails($q$select public.save_gingerbread('BØSSY Hut', pg_temp.body())$q$, 'NAME_NOT_ALLOWED');
  perform pg_temp.fails($q$select public.save_gingerbread('Mint Nook', '{"v": 1}')$q$, 'BAD_HOUSE');
  perform pg_temp.fails($q$select public.save_gingerbread('Mint Nook', null)$q$, 'BAD_HOUSE');

  perform pg_temp.unrate();
  perform pg_temp.own(format($q$update public.gingerbread_houses set created_at = now() - interval '1 hour' where user_id = %L$q$,
                             current_setting('gb.t1')));
  r2 := public.save_gingerbread(E'  Gumdrop \t  Hall ', pg_temp.body('tower') || '{"name": "Sneaky"}');
  if (r2 ->> 'rev')::int <> 2 or (r2 ->> 'created_at')::timestamptz <> now() - interval '1 hour' then
    raise exception 'FAIL: the second bake answered %', r2;
  end if;
  if pg_temp.val(format($q$select name || '|' || (body ? 'name') || '|' || (body = %L::jsonb) from public.gingerbread_houses where user_id = %L$q$,
                        pg_temp.body('tower'), current_setting('gb.t1'))) <> 'Gumdrop Hall|false|true' then
    raise exception 'FAIL: the second bake stored %', pg_temp.val(format('select name from public.gingerbread_houses where user_id = %L', current_setting('gb.t1')));
  end if;
  perform pg_temp.unrate();
  perform public.save_gingerbread('Château Noël', pg_temp.body());
  perform pg_temp.unrate();
  perform public.save_gingerbread('Gus''s Nook, Too! & More?', pg_temp.body());
  perform pg_temp.unrate();
  perform public.save_gingerbread('Łódź Lodge', pg_temp.body());
  perform pg_temp.unrate();
  perform public.save_gingerbread('Grin Chalet, Bossa Nook', pg_temp.body());
  perform pg_temp.unrate();
  perform public.save_gingerbread('Grinchyness, Grin-Chy Inn', pg_temp.body());
  perform pg_temp.own($q$delete from public.banned_terms where term in ('grinchy', 'bossy')$q$);
end $t$;

-- 6. Every suggested name (names.ts: 20 adjectives × 20 nouns) bakes.
do $t$
declare
  n text;
begin
  perform pg_temp.act('t1');
  for n in select a || ' ' || o
             from unnest(array['Peppermint', 'Gumdrop', 'Frosted', 'Sugarplum', 'Cinnamon', 'Honey', 'Maple', 'Snowy', 'Toffee',
                               'Caramel', 'Ginger', 'Velvet', 'Starlit', 'Cocoa', 'Marzipan', 'Jolly', 'Twinkle', 'Nutmeg',
                               'Candied', 'Frosty']) a,
                  unnest(array['Palace', 'Cottage', 'Manor', 'Lodge', 'Chalet', 'Nook', 'Hideaway', 'Cabin', 'Villa', 'Hall',
                               'Tower', 'Retreat', 'Haven', 'Burrow', 'Castle', 'Hollow', 'Inn', 'Bungalow', 'Keep', 'Den']) o loop
    perform pg_temp.unrate();
    begin
      perform public.save_gingerbread(n, pg_temp.body());
    exception when others then
      raise exception 'FAIL: the suggested name % was refused: %', n, sqlerrm;
    end;
  end loop;
  perform pg_temp.unrate();
  perform public.save_gingerbread('Gumdrop Manor', pg_temp.body());
end $t$;

-- 7. 60 bakes a day: the 61st is refused, and a day-old log row goes at the next bake.
do $t$
begin
  perform pg_temp.act('t1');
  perform pg_temp.unrate();
  perform pg_temp.own(format($q$insert into public.gingerbread_log (user_id, kind, at)
                                select %L, 'bake', now() - interval '1 hour' from generate_series(1, 60)$q$, current_setting('gb.t1')));
  perform pg_temp.fails($q$select public.save_gingerbread('Gumdrop Manor', pg_temp.body())$q$, 'RATE_LIMITED');
  perform pg_temp.own(format($q$delete from public.gingerbread_log where ctid in (select ctid from public.gingerbread_log where user_id = %L limit 1)$q$,
                             current_setting('gb.t1')));
  perform public.save_gingerbread('Gumdrop Manor', pg_temp.body());
  perform pg_temp.unrate();
  perform pg_temp.own(format($q$insert into public.gingerbread_log (user_id, kind, at) values (%L, 'heart', now() - interval '25 hours')$q$,
                             current_setting('gb.t1')));
  perform public.save_gingerbread('Gumdrop Manor', pg_temp.body());
  if pg_temp.val(format($q$select count(*) || ' ' || count(*) filter (where kind = 'bake') from public.gingerbread_log where user_id = %L$q$,
                        current_setting('gb.t1'))) <> '1 1' then
    raise exception 'FAIL: the log after a bake';
  end if;
end $t$;

-- 8. tester2 bakes too. The gallery: newest first, yours marked, search by house or baker, pages; one house; the lane.
do $t$
declare
  v text;
begin
  perform pg_temp.act('t2');
  perform public.save_gingerbread('Plum Hall', pg_temp.body('chalet'));
  perform pg_temp.own(format($q$update public.gingerbread_houses set created_at = now() - interval '1 hour' where user_id = %L$q$,
                             current_setting('gb.t1')));
  perform pg_temp.act('t1');
  select string_agg(name || ':' || mine || ':' || hidden || ':' || total, ',' order by ordinality) into v
    from public.gingerbread_gallery('new', null, 24, 0) with ordinality;
  if v <> 'Plum Hall:false:false:2,Gumdrop Manor:true:false:2' then raise exception 'FAIL: the gallery was %', v; end if;
  select string_agg(name, ',') into v from public.gingerbread_gallery('new', '  PLUM ', 24, 0);
  if v is distinct from 'Plum Hall' then raise exception 'FAIL: a search for plum found %', v; end if;
  select string_agg(name, ',') into v from public.gingerbread_gallery('new', 'tester2', 24, 0);
  if v is distinct from 'Plum Hall' then raise exception 'FAIL: a search for tester2 found %', v; end if;
  select string_agg(name || ':' || total, ',') into v from public.gingerbread_gallery('new', null, 1, 1);
  if v is distinct from 'Gumdrop Manor:2' then raise exception 'FAIL: the second page was %', v; end if;
  if exists (select 1 from public.gingerbread_gallery('hearted', null, 24, 0)) then raise exception 'FAIL: hearts before any heart'; end if;
  select username || ':' || name || ':' || mine || ':' || hearted || ':' || hidden || ':' || rev into v
    from public.gingerbread_house(pg_temp.id('t2'));
  if v is distinct from 'tester2:Plum Hall:false:false:false:1' then raise exception 'FAIL: tester2''s house read %', v; end if;
  select string_agg(name || ':' || reason, ',' order by ordinality) into v from public.gingerbread_lane() with ordinality;
  if v <> 'Plum Hall:new,Gumdrop Manor:new' then raise exception 'FAIL: the lane was %', v; end if;
end $t$;

-- 9. Hearts: one per player and house, counted afresh; never your own, a missing or a hidden house; 30 a minute.
do $t$
declare
  v text;
  i int;
begin
  perform pg_temp.act('t1');
  if public.heart_gingerbread(pg_temp.id('t2'), true) <> 1 or public.heart_gingerbread(pg_temp.id('t2'), true) <> 1 then
    raise exception 'FAIL: two hearts from one player';
  end if;
  select string_agg(name, ',') into v from public.gingerbread_gallery('hearted', null, 24, 0);
  if v is distinct from 'Plum Hall' then raise exception 'FAIL: your hearts were %', v; end if;
  select string_agg(name || ':' || reason || ':' || hearts || ':' || hearted, ',' order by ordinality) into v
    from public.gingerbread_lane() with ordinality;
  if v <> 'Plum Hall:loved:1:true,Gumdrop Manor:new:0:false' then raise exception 'FAIL: the lane after a heart was %', v; end if;
  select string_agg(name, ',' order by ordinality) into v from public.gingerbread_gallery('loved', null, 24, 0) with ordinality;
  if v <> 'Plum Hall,Gumdrop Manor' then raise exception 'FAIL: most loved was %', v; end if;
  perform pg_temp.fails(format($q$select public.heart_gingerbread(%L, true)$q$, current_setting('gb.t1')), 'OWN_HOUSE');
  perform pg_temp.fails(format($q$select public.heart_gingerbread(%L, true)$q$, gen_random_uuid()), 'NOT_FOUND');
  perform pg_temp.fails($q$select public.heart_gingerbread(null, true)$q$, 'NOT_FOUND');
  perform pg_temp.fails(format($q$select public.heart_gingerbread(%L, null)$q$, current_setting('gb.t2')), 'NOT_FOUND');
  perform pg_temp.act('t2');
  if public.heart_gingerbread(pg_temp.id('t1'), true) <> 1 then raise exception 'FAIL: tester2''s heart'; end if;
  perform pg_temp.act('t1');
  if public.heart_gingerbread(pg_temp.id('t2'), false) <> 0 then raise exception 'FAIL: taking a heart back'; end if;
  perform pg_temp.unrate();
  for i in 1..30 loop
    perform public.heart_gingerbread(pg_temp.id('t2'), i % 2 = 1);
  end loop;
  perform pg_temp.fails(format($q$select public.heart_gingerbread(%L, true)$q$, current_setting('gb.t2')), 'RATE_LIMITED');
  if pg_temp.val(format('select hearts from public.gingerbread_houses where user_id = %L', current_setting('gb.t2')))::int <> 0 then
    raise exception 'FAIL: hearts after 30 changes';
  end if;
  perform pg_temp.unrate();
  perform public.heart_gingerbread(pg_temp.id('t2'), true);
end $t$;

-- 10. Reports (build-gingerbread.md 7c): three from accounts younger than 24 h with no solve leave the house up; three
-- that count (two old accounts and a new one with a solve) hide it and write one gingerbread_hidden_log row. Its owner
-- still sees it, nobody else does; baking it again, or removing and baking it again, keeps it hidden, and the house
-- baked after the removal keeps the first bake's time. Taking a heart back tells nothing about a hidden house. An
-- account counts from 24 h old: 23 h doesn't, 25 h does.
do $t$
declare
  v text;
  w text;
  r jsonb;
begin
  perform pg_temp.act('t2');
  perform pg_temp.fails(format($q$select public.report_gingerbread(%L, 'name')$q$, current_setting('gb.t2')), 'OWN_HOUSE');
  perform pg_temp.act('y1');
  perform pg_temp.fails(format($q$select public.report_gingerbread(%L, 'spam')$q$, current_setting('gb.t2')), 'BAD_REPORT');
  perform pg_temp.fails(format($q$select public.report_gingerbread(%L, null)$q$, current_setting('gb.t2')), 'BAD_REPORT');
  perform pg_temp.fails(format($q$select public.report_gingerbread(%L, 'name')$q$, gen_random_uuid()), 'NOT_FOUND');
  perform public.report_gingerbread(pg_temp.id('t2'), 'name');
  perform public.report_gingerbread(pg_temp.id('t2'), 'design');
  perform pg_temp.act('y2');
  perform public.report_gingerbread(pg_temp.id('t2'), 'design');
  perform pg_temp.act('y3');
  perform public.report_gingerbread(pg_temp.id('t2'), 'other');
  v := pg_temp.val(format($q$select reports || ' ' || hidden || ' ' || (select count(*) from public.gingerbread_hidden_log)
                             from public.gingerbread_houses where user_id = %L$q$, current_setting('gb.t2')));
  if v <> '3 false 0' then raise exception 'FAIL: three new accounts'' reports left %', v; end if;

  perform pg_temp.act('o1');
  perform public.report_gingerbread(pg_temp.id('t2'), 'name');
  perform pg_temp.act('o2');
  perform public.report_gingerbread(pg_temp.id('t2'), 'design');
  perform pg_temp.act('t1');
  if not exists (select 1 from public.gingerbread_house(pg_temp.id('t2'))) then raise exception 'FAIL: hidden at two counted reports'; end if;
  perform pg_temp.act('s1');
  perform public.report_gingerbread(pg_temp.id('t2'), 'name');
  v := pg_temp.val(format($q$select reports || ' ' || hidden from public.gingerbread_houses where user_id = %L$q$, current_setting('gb.t2')));
  if v <> '6 true' then raise exception 'FAIL: three counted reports left %', v; end if;
  v := pg_temp.val(format($q$select count(*) || ' ' || bool_and(house = %L and name = 'Plum Hall' and rev = 1
                                    and reporters @> array[%L, %L, %L]::uuid[] and cardinality(reporters) = 3
                                    and (select array_agg(x order by x) from unnest(reasons) x) = array['design', 'name', 'name'])
                             from public.gingerbread_hidden_log$q$,
                          current_setting('gb.t2'), current_setting('gb.o1'), current_setting('gb.o2'), current_setting('gb.s1')));
  if v <> '1 true' then raise exception 'FAIL: the hidden log read %', v; end if;

  -- hidden from everyone but its owner
  perform pg_temp.act('t1');
  if exists (select 1 from public.gingerbread_house(pg_temp.id('t2')))
     or exists (select 1 from public.gingerbread_gallery('new', null, 24, 0) where user_id = pg_temp.id('t2'))
     or exists (select 1 from public.gingerbread_gallery('hearted', null, 24, 0) where user_id = pg_temp.id('t2'))
     or exists (select 1 from public.gingerbread_lane() where user_id = pg_temp.id('t2')) then
    raise exception 'FAIL: a hidden house showed to another player';
  end if;
  perform pg_temp.unrate();
  perform pg_temp.fails(format($q$select public.heart_gingerbread(%L, true)$q$, current_setting('gb.t2')), 'NOT_FOUND');
  -- taking a heart back works, and answers 0 for a hidden house as for a missing one
  if public.heart_gingerbread(pg_temp.id('t2'), false) <> 0 or public.heart_gingerbread(gen_random_uuid(), false) <> 0 then
    raise exception 'FAIL: taking a heart back from a hidden or missing house';
  end if;
  perform pg_temp.fails(format($q$select public.report_gingerbread(%L, 'name')$q$, current_setting('gb.t2')), 'NOT_FOUND');
  perform pg_temp.act('t2');
  select name || ':' || mine || ':' || hidden into v from public.gingerbread_house(pg_temp.id('t2'));
  if v is distinct from 'Plum Hall:true:true' then raise exception 'FAIL: the owner read %', v; end if;
  if not exists (select 1 from public.gingerbread_gallery('new', null, 24, 0) where user_id = pg_temp.id('t2') and hidden) then
    raise exception 'FAIL: the owner''s gallery left out their hidden house';
  end if;
  if exists (select 1 from public.gingerbread_lane() where user_id = pg_temp.id('t2')) then
    raise exception 'FAIL: a hidden house on the server''s lane';
  end if;
  perform pg_temp.unrate();
  if not (public.save_gingerbread('Plum Hall Two', pg_temp.body()) ->> 'hidden')::boolean then
    raise exception 'FAIL: baking again unhid the house';
  end if;
  perform pg_temp.own(format($q$update public.gingerbread_bakers set first_baked_at = now() - interval '3 hours' where user_id = %L$q$,
                             current_setting('gb.t2')));
  perform public.delete_gingerbread();
  if exists (select 1 from public.gingerbread_house(pg_temp.id('t2'))) then raise exception 'FAIL: a removed house still reads'; end if;
  perform pg_temp.unrate();
  r := public.save_gingerbread('Plum Hall Three', pg_temp.body());
  if not (r ->> 'hidden')::boolean then raise exception 'FAIL: removing and baking again unhid the house'; end if;
  if (r ->> 'created_at')::timestamptz <> now() - interval '3 hours' then
    raise exception 'FAIL: the house baked after a removal is dated %, not the first bake', r ->> 'created_at';
  end if;
  v := pg_temp.val(format($q$select reports || ' ' || rev || ' ' || hearts || ' ' || (select count(*) from public.gingerbread_hidden_log)
                             from public.gingerbread_houses where user_id = %L$q$, current_setting('gb.t2')));
  if v <> '6 1 0 1' then raise exception 'FAIL: the house baked again after removal read %', v; end if;

  -- the admin view, then the dashboard's clearing steps (the header's, schema named)
  w := pg_temp.val($q$select string_agg(owner || ':' || name || ':' || reports || ':' || counted || ':' || (hidden_since = now()), ',')
                        from public.gingerbread_hidden_review$q$);
  if w is distinct from 'tester2:Plum Hall Three:6:3:true' then raise exception 'FAIL: the review view read %', w; end if;
  if pg_temp.val('select count(*) from live.gingerbread_hidden_review')::int <> 0 then raise exception 'FAIL: the beta''s hide reached live'; end if;
  perform pg_temp.own(format($q$update public.gingerbread_reports set counted = false where house = %L$q$, current_setting('gb.t2')));
  perform pg_temp.own(format($q$update public.gingerbread_houses set hidden = false where user_id = %L$q$, current_setting('gb.t2')));
  perform pg_temp.own(format($q$update public.gingerbread_bakers set held = false where user_id = %L$q$, current_setting('gb.t2')));
  perform pg_temp.act('t1');
  if not exists (select 1 from public.gingerbread_house(pg_temp.id('t2'))) then raise exception 'FAIL: a cleared house stayed hidden'; end if;
  if pg_temp.val('select count(*) from public.gingerbread_hidden_review')::int <> 0 then raise exception 'FAIL: a cleared house still in review'; end if;

  -- the same players can't hide it again: their reports stand, uncounted, and a second report from one changes nothing
  -- and costs nothing, even at the day's 10; a report on another house then meets the limit
  perform pg_temp.unrate();
  perform pg_temp.own(format($q$insert into public.gingerbread_log (user_id, kind, at)
                                select %L, 'report', now() - interval '1 hour' from generate_series(1, 10)$q$, current_setting('gb.o1')));
  perform pg_temp.act('o1');
  perform public.report_gingerbread(pg_temp.id('t2'), 'other');
  v := pg_temp.val(format($q$select h.reports || ' ' || h.hidden || ' ' || r.reason || ' ' || r.counted || ' '
                                    || (select count(*) from public.gingerbread_log l where l.user_id = %L)
                             from public.gingerbread_houses h join public.gingerbread_reports r on r.house = h.user_id
                            where h.user_id = %L and r.user_id = %L$q$,
                          current_setting('gb.o1'), current_setting('gb.t2'), current_setting('gb.o1')));
  if v is distinct from '6 false name false 10' then raise exception 'FAIL: a second report from one player left %', v; end if;
  perform pg_temp.fails(format($q$select public.report_gingerbread(%L, 'name')$q$, current_setting('gb.t1')), 'RATE_LIMITED');

  -- the 24 h line
  perform pg_temp.act('h23');
  perform public.report_gingerbread(pg_temp.id('t1'), 'design');
  perform pg_temp.act('h25');
  perform public.report_gingerbread(pg_temp.id('t1'), 'design');
  v := pg_temp.val(format($q$select string_agg(p.username || ':' || r.counted, ',' order by p.username)
                             from public.gingerbread_reports r join public.profiles p on p.id = r.user_id where r.house = %L$q$,
                          current_setting('gb.t1')));
  if v is distinct from 'gbcheck_h23:false,gbcheck_h25:true' then raise exception 'FAIL: the 24 h line read %', v; end if;
end $t$;

-- 11. A house an admin hid by hand stays hidden through removals and new bakes until an admin clears it, as the
-- header says; then a removal and a new bake leave it up.
do $t$
begin
  perform pg_temp.own(format($q$update public.gingerbread_houses set hidden = true where user_id = %L$q$, current_setting('gb.t2')));
  perform pg_temp.act('t2');
  perform public.delete_gingerbread();
  perform pg_temp.unrate();
  if not (public.save_gingerbread('Plum Hall Four', pg_temp.body()) ->> 'hidden')::boolean then
    raise exception 'FAIL: a house hidden by hand came back after a removal';
  end if;
  perform public.delete_gingerbread();
  perform pg_temp.unrate();
  if not (public.save_gingerbread('Plum Hall Five', pg_temp.body()) ->> 'hidden')::boolean then
    raise exception 'FAIL: a house hidden by hand came back after a second removal';
  end if;
  perform pg_temp.act('t1');
  if exists (select 1 from public.gingerbread_house(pg_temp.id('t2'))) or exists (select 1 from public.gingerbread_lane() where user_id = pg_temp.id('t2')) then
    raise exception 'FAIL: a house hidden by hand showed after a removal';
  end if;
  if pg_temp.val('select string_agg(name, '','') from public.gingerbread_hidden_review') is distinct from 'Plum Hall Five' then
    raise exception 'FAIL: the review view left out a house hidden by hand';
  end if;
  perform pg_temp.own(format($q$update public.gingerbread_reports set counted = false where house = %L$q$, current_setting('gb.t2')));
  perform pg_temp.own(format($q$update public.gingerbread_houses set hidden = false where user_id = %L$q$, current_setting('gb.t2')));
  perform pg_temp.own(format($q$update public.gingerbread_bakers set held = false where user_id = %L$q$, current_setting('gb.t2')));
  perform pg_temp.act('t2');
  perform public.delete_gingerbread();
  perform pg_temp.unrate();
  if (public.save_gingerbread('Plum Hall', pg_temp.body('chalet')) ->> 'hidden')::boolean then
    raise exception 'FAIL: a cleared house came back hidden after a removal';
  end if;
end $t$;

-- 12. Removing a house takes its hearts with it.
do $t$
begin
  perform pg_temp.act('t1');
  perform public.delete_gingerbread();
  if exists (select 1 from public.gingerbread_house(pg_temp.id('t1'))) then raise exception 'FAIL: a removed house still reads'; end if;
  if pg_temp.val(format('select count(*) from public.gingerbread_hearts where house = %L', current_setting('gb.t1')))::int <> 0 then
    raise exception 'FAIL: a removed house kept its hearts';
  end if;
  perform public.delete_gingerbread();  -- nothing to remove: fine
end $t$;

-- 13. Live: closed to bakes, hearts and reports until its Day 1 (noon ET on Dec 14); after that it plays like the
-- beta, without the beta's houses.
do $t$
begin
  perform pg_temp.act('t2');
  perform pg_temp.unrate();
  if pg_temp.val('select live.current_day()')::int < 1 then
    perform pg_temp.fails($q$select live.save_gingerbread('Mint Nook', pg_temp.body())$q$, 'NOT_RELEASED');
    perform pg_temp.fails(format($q$select live.heart_gingerbread(%L, true)$q$, current_setting('gb.t1')), 'NOT_RELEASED');
    perform pg_temp.fails(format($q$select live.report_gingerbread(%L, 'name')$q$, current_setting('gb.t1')), 'NOT_RELEASED');
  else
    if (live.save_gingerbread('Mint Nook', pg_temp.body()) ->> 'rev')::int <> 1 then raise exception 'FAIL: live''s first bake'; end if;
  end if;
  perform live.delete_gingerbread();
  if exists (select 1 from live.gingerbread_gallery('new', null, 24, 0)) or exists (select 1 from live.gingerbread_lane())
     or exists (select 1 from live.gingerbread_house(pg_temp.id('t2'))) then
    raise exception 'FAIL: live shows houses';
  end if;
  if pg_temp.val('select count(*) from public.gingerbread_houses')::int <> 1 then raise exception 'FAIL: live''s removal reached the beta'; end if;
end $t$;

-- 14. The lane's picks, in live (which holds no other house now): the 4 most loved (most hearts, then oldest, then by
-- id), the 3 newest of the rest, then 4 of the rest in the order of md5(id and the UTC hour), which turns on the hour
-- (sql.test.ts checks the hour in the text); never a hidden house.
do $t$
declare
  v text;
  w text;
begin
  perform pg_temp.own($q$
    insert into live.gingerbread_houses (user_id, name, body, hearts, created_at, hidden)
    select current_setting('gb.' || x.who)::uuid, 'Lane ' || x.who, (select g.body from pg_temp.gb_bodies g where g.name = 'cottage'),
           x.hearts, now() - x.age, x.hidden
      from (values ('l01', 5, interval '10 hours', false), ('l02', 5, interval '9 hours', false),
                   ('l03', 3, interval '8 hours', false), ('l04', 3, interval '8 hours', false),
                   ('l05', 2, interval '7 hours', false), ('l06', 0, interval '6 hours', false),
                   ('l07', 0, interval '5 hours', false), ('l08', 0, interval '4 hours', false),
                   ('l09', 0, interval '3 hours', false), ('l10', 0, interval '2 hours', false),
                   ('l11', 0, interval '1 hour', false), ('l12', 1, interval '30 minutes', false),
                   ('l13', 9, interval '0 hours', true)) x (who, hearts, age, hidden)$q$);
  perform pg_temp.act('t1');
  select string_agg((select o from unnest(array['l01', 'l02', 'l03', 'l04', 'l05', 'l06', 'l07', 'l08', 'l09', 'l10', 'l11', 'l12', 'l13']) o
                      where pg_temp.id(o) = x.user_id) || ':' || x.reason, ',' order by x.ord) into v
    from live.gingerbread_lane() with ordinality x (user_id, username, name, hearts, rev, created_at, body, hearted, reason, ord);
  w := 'l01:loved,l02:loved,'
       || case when pg_temp.id('l03') < pg_temp.id('l04') then 'l03:loved,l04:loved,' else 'l04:loved,l03:loved,' end
       || 'l12:new,l11:new,l10:new,'
       || (select string_agg(y.o || ':spotlight', ',' order by y.spin, y.id)
             from (select o, pg_temp.id(o) as id, md5(pg_temp.id(o)::text || to_char(now() at time zone 'UTC', 'YYYYMMDDHH24')) as spin
                     from unnest(array['l05', 'l06', 'l07', 'l08', 'l09']) o
                    order by 3, 2 limit 4) y);
  if v is distinct from w then raise exception 'FAIL: the lane was %, not %', v, w; end if;
end $t$;

-- 15. Names: tests/gingerbread/corpus.ts through save_gingerbread with a body it refuses, so the answer is the name's
-- (BAD_HOUSE when it passes). Each must be what moderation.ts says the server answers (serverNameCode): first every
-- code point of corpus.ts's RANGES alone between two letters, then the corpus. Names with a real term in them are
-- written here ROT13'd.
do $t$
declare
  v_ranges constant int[] := array[[1, 12799], [65280, 65519], [119808, 120831], [127232, 127487], [917504, 917631]];
  v_rle constant text := 'b8n5b18n2b4n2b4n2x1b1n10b5n1x1n26b6n26b37n1b9n1b7n2b5n2b5n23b1n31b1n71b2n8b1n54b68n9b36n3b188n1b1n2b3n2b40n3b28n5b1n1b1n1b1n1b29n1b23n2b6634n3b1n2b1n8b1n1b1n6b3n3b3n1b1n4b3n3b2n1b6n4b54n1b1n1b1n1b26n1b580n11b25x1n2b8n1b12n1b10n3b21n1b16n2b2n6b5n11b6n4b1n8b11n1b89n1b7n10b1n2b2n5b2n3b1n1b3n1b1n4b1n3b1n2b4n1b1n1b9n5b22n32b736n20b20x20b26n53b1937n2b898n1b512n1b4n2b4n2x1b1n10b5n1x1n26b6n26b149n85b1n71b1n2b2n1b2n2b2n4b1n12b1n1b1n7b1n65b1n4b2n8b1n7b1n28b1n4b1n5b1n1b3n7b1n339b297n50x1n10b32n4b1n32b26n3b35n1b239';
  v_codes text;
  v_range int[];
  v_cp int;
  i int := 0;
  r record;
  v_name text;
  v_got text;
  v_want text;
  v_bad text[] := '{}';
begin
  perform pg_temp.act('t1');
  perform pg_temp.own($q$insert into public.banned_terms (term) values ('grinchy'), ('bossy') on conflict do nothing$q$);
  select string_agg(repeat(m.r[1], m.r[2]::int), '' order by m.o) into v_codes
    from regexp_matches(v_rle, '([bnx])([0-9]+)', 'g') with ordinality m (r, o);
  foreach v_range slice 1 in array v_ranges loop
    for v_cp in v_range[1]..v_range[2] loop
      i := i + 1;
      v_want := case substr(v_codes, i, 1) when 'n' then 'BAD_HOUSE' when 'b' then 'BAD_NAME' else 'NAME_NOT_ALLOWED' end;
      v_got := pg_temp.code(format('select public.save_gingerbread(%L, %L)', 'A' || chr(v_cp) || 'B', '{"v": 1}'));
      if v_got <> v_want then v_bad := v_bad || format('U+%s: %s, not %s', upper(to_hex(v_cp)), v_got, v_want); end if;
    end loop;
  end loop;
  if i <> char_length(v_codes) then raise exception 'FAIL: % code points but % answers', i, char_length(v_codes); end if;
  for r in select * from (values
    ('Shop.com', false, 'NAME_NOT_ALLOWED'),
    ('Shop.com Hut', false, 'NAME_NOT_ALLOWED'),
    ('Shop.come', false, 'NAME_NOT_ALLOWED'),
    ('Shop.comé', false, 'NAME_NOT_ALLOWED'),
    ('Shop.com1', false, 'NAME_NOT_ALLOWED'),
    ('Shop.com_', false, 'NAME_NOT_ALLOWED'),
    ('Shop.com-x', false, 'NAME_NOT_ALLOWED'),
    ('Shop .com', false, 'NAME_NOT_ALLOWED'),
    ('Shop .com Hut', false, 'NAME_NOT_ALLOWED'),
    ('Shop .come', false, 'NAME_NOT_ALLOWED'),
    ('Shop .comé', false, 'NAME_NOT_ALLOWED'),
    ('Shop .com1', false, 'NAME_NOT_ALLOWED'),
    ('Shop .com_', false, 'NAME_NOT_ALLOWED'),
    ('Shop .com-x', false, 'NAME_NOT_ALLOWED'),
    ('Shop. com', false, 'NAME_NOT_ALLOWED'),
    ('Shop. com Hut', false, 'NAME_NOT_ALLOWED'),
    ('Shop. come', false, 'BAD_HOUSE'),
    ('Shop. comé', false, 'NAME_NOT_ALLOWED'),
    ('Shop. com1', false, 'BAD_HOUSE'),
    ('Shop. com_', false, 'BAD_NAME'),
    ('Shop. com-x', false, 'NAME_NOT_ALLOWED'),
    ('Shop . com', false, 'NAME_NOT_ALLOWED'),
    ('Shop . com Hut', false, 'NAME_NOT_ALLOWED'),
    ('Shop . come', false, 'NAME_NOT_ALLOWED'),
    ('Shop . comé', false, 'NAME_NOT_ALLOWED'),
    ('Shop . com1', false, 'NAME_NOT_ALLOWED'),
    ('Shop . com_', false, 'NAME_NOT_ALLOWED'),
    ('Shop . com-x', false, 'NAME_NOT_ALLOWED'),
    ('Shop dot com', false, 'NAME_NOT_ALLOWED'),
    ('Shop dot com Hut', false, 'NAME_NOT_ALLOWED'),
    ('Shop dot come', false, 'BAD_HOUSE'),
    ('Shop dot comé', false, 'NAME_NOT_ALLOWED'),
    ('Shop dot com1', false, 'BAD_HOUSE'),
    ('Shop dot com_', false, 'BAD_NAME'),
    ('Shop dot com-x', false, 'NAME_NOT_ALLOWED'),
    ('Shop dotcom', false, 'NAME_NOT_ALLOWED'),
    ('Shop dotcom Hut', false, 'NAME_NOT_ALLOWED'),
    ('Shop dotcome', false, 'BAD_HOUSE'),
    ('Shop dotcomé', false, 'NAME_NOT_ALLOWED'),
    ('Shop dotcom1', false, 'BAD_HOUSE'),
    ('Shop dotcom_', false, 'BAD_NAME'),
    ('Shop dotcom-x', false, 'NAME_NOT_ALLOWED'),
    ('Shopdot com', false, 'BAD_HOUSE'),
    ('Shopdot com Hut', false, 'BAD_HOUSE'),
    ('Shopdot come', false, 'BAD_HOUSE'),
    ('Shopdot comé', false, 'BAD_HOUSE'),
    ('Shopdot com1', false, 'BAD_HOUSE'),
    ('Shopdot com_', false, 'BAD_NAME'),
    ('Shopdot com-x', false, 'BAD_HOUSE'),
    ('Shop DOT com', false, 'NAME_NOT_ALLOWED'),
    ('Shop DOT com Hut', false, 'NAME_NOT_ALLOWED'),
    ('Shop DOT come', false, 'BAD_HOUSE'),
    ('Shop DOT comé', false, 'NAME_NOT_ALLOWED'),
    ('Shop DOT com1', false, 'BAD_HOUSE'),
    ('Shop DOT com_', false, 'BAD_NAME'),
    ('Shop DOT com-x', false, 'NAME_NOT_ALLOWED'),
    ('Shop.xxx', false, 'NAME_NOT_ALLOWED'),
    ('Shop.xxx Hut', false, 'NAME_NOT_ALLOWED'),
    ('Shop.xxxe', false, 'NAME_NOT_ALLOWED'),
    ('Shop.xxxé', false, 'NAME_NOT_ALLOWED'),
    ('Shop.xxx1', false, 'NAME_NOT_ALLOWED'),
    ('Shop.xxx_', false, 'NAME_NOT_ALLOWED'),
    ('Shop.xxx-x', false, 'NAME_NOT_ALLOWED'),
    ('Shop .xxx', false, 'NAME_NOT_ALLOWED'),
    ('Shop .xxx Hut', false, 'NAME_NOT_ALLOWED'),
    ('Shop .xxxe', false, 'NAME_NOT_ALLOWED'),
    ('Shop .xxxé', false, 'NAME_NOT_ALLOWED'),
    ('Shop .xxx1', false, 'NAME_NOT_ALLOWED'),
    ('Shop .xxx_', false, 'NAME_NOT_ALLOWED'),
    ('Shop .xxx-x', false, 'NAME_NOT_ALLOWED'),
    ('Shop. xxx', false, 'NAME_NOT_ALLOWED'),
    ('Shop. xxx Hut', false, 'NAME_NOT_ALLOWED'),
    ('Shop. xxxe', false, 'BAD_HOUSE'),
    ('Shop. xxxé', false, 'NAME_NOT_ALLOWED'),
    ('Shop. xxx1', false, 'BAD_HOUSE'),
    ('Shop. xxx_', false, 'BAD_NAME'),
    ('Shop. xxx-x', false, 'NAME_NOT_ALLOWED'),
    ('Shop . xxx', false, 'NAME_NOT_ALLOWED'),
    ('Shop . xxx Hut', false, 'NAME_NOT_ALLOWED'),
    ('Shop . xxxe', false, 'NAME_NOT_ALLOWED'),
    ('Shop . xxxé', false, 'NAME_NOT_ALLOWED'),
    ('Shop . xxx1', false, 'NAME_NOT_ALLOWED'),
    ('Shop . xxx_', false, 'NAME_NOT_ALLOWED'),
    ('Shop . xxx-x', false, 'NAME_NOT_ALLOWED'),
    ('Shop dot xxx', false, 'NAME_NOT_ALLOWED'),
    ('Shop dot xxx Hut', false, 'NAME_NOT_ALLOWED'),
    ('Shop dot xxxe', false, 'BAD_HOUSE'),
    ('Shop dot xxxé', false, 'NAME_NOT_ALLOWED'),
    ('Shop dot xxx1', false, 'BAD_HOUSE'),
    ('Shop dot xxx_', false, 'BAD_NAME'),
    ('Shop dot xxx-x', false, 'NAME_NOT_ALLOWED'),
    ('Shop dotxxx', false, 'NAME_NOT_ALLOWED'),
    ('Shop dotxxx Hut', false, 'NAME_NOT_ALLOWED'),
    ('Shop dotxxxe', false, 'BAD_HOUSE'),
    ('Shop dotxxxé', false, 'NAME_NOT_ALLOWED'),
    ('Shop dotxxx1', false, 'BAD_HOUSE'),
    ('Shop dotxxx_', false, 'BAD_NAME'),
    ('Shop dotxxx-x', false, 'NAME_NOT_ALLOWED'),
    ('Shopdot xxx', false, 'BAD_HOUSE'),
    ('Shopdot xxx Hut', false, 'BAD_HOUSE'),
    ('Shopdot xxxe', false, 'BAD_HOUSE'),
    ('Shopdot xxxé', false, 'BAD_HOUSE'),
    ('Shopdot xxx1', false, 'BAD_HOUSE'),
    ('Shopdot xxx_', false, 'BAD_NAME'),
    ('Shopdot xxx-x', false, 'BAD_HOUSE'),
    ('Shop DOT xxx', false, 'NAME_NOT_ALLOWED'),
    ('Shop DOT xxx Hut', false, 'NAME_NOT_ALLOWED'),
    ('Shop DOT xxxe', false, 'BAD_HOUSE'),
    ('Shop DOT xxxé', false, 'NAME_NOT_ALLOWED'),
    ('Shop DOT xxx1', false, 'BAD_HOUSE'),
    ('Shop DOT xxx_', false, 'BAD_NAME'),
    ('Shop DOT xxx-x', false, 'NAME_NOT_ALLOWED'),
    ('Shop.COM', false, 'NAME_NOT_ALLOWED'),
    ('Shop.COM Hut', false, 'NAME_NOT_ALLOWED'),
    ('Shop.COMe', false, 'NAME_NOT_ALLOWED'),
    ('Shop.COMé', false, 'NAME_NOT_ALLOWED'),
    ('Shop.COM1', false, 'NAME_NOT_ALLOWED'),
    ('Shop.COM_', false, 'NAME_NOT_ALLOWED'),
    ('Shop.COM-x', false, 'NAME_NOT_ALLOWED'),
    ('Shop .COM', false, 'NAME_NOT_ALLOWED'),
    ('Shop .COM Hut', false, 'NAME_NOT_ALLOWED'),
    ('Shop .COMe', false, 'NAME_NOT_ALLOWED'),
    ('Shop .COMé', false, 'NAME_NOT_ALLOWED'),
    ('Shop .COM1', false, 'NAME_NOT_ALLOWED'),
    ('Shop .COM_', false, 'NAME_NOT_ALLOWED'),
    ('Shop .COM-x', false, 'NAME_NOT_ALLOWED'),
    ('Shop. COM', false, 'NAME_NOT_ALLOWED'),
    ('Shop. COM Hut', false, 'NAME_NOT_ALLOWED'),
    ('Shop. COMe', false, 'BAD_HOUSE'),
    ('Shop. COMé', false, 'NAME_NOT_ALLOWED'),
    ('Shop. COM1', false, 'BAD_HOUSE'),
    ('Shop. COM_', false, 'BAD_NAME'),
    ('Shop. COM-x', false, 'NAME_NOT_ALLOWED'),
    ('Shop . COM', false, 'NAME_NOT_ALLOWED'),
    ('Shop . COM Hut', false, 'NAME_NOT_ALLOWED'),
    ('Shop . COMe', false, 'NAME_NOT_ALLOWED'),
    ('Shop . COMé', false, 'NAME_NOT_ALLOWED'),
    ('Shop . COM1', false, 'NAME_NOT_ALLOWED'),
    ('Shop . COM_', false, 'NAME_NOT_ALLOWED'),
    ('Shop . COM-x', false, 'NAME_NOT_ALLOWED'),
    ('Shop dot COM', false, 'NAME_NOT_ALLOWED'),
    ('Shop dot COM Hut', false, 'NAME_NOT_ALLOWED'),
    ('Shop dot COMe', false, 'BAD_HOUSE'),
    ('Shop dot COMé', false, 'NAME_NOT_ALLOWED'),
    ('Shop dot COM1', false, 'BAD_HOUSE'),
    ('Shop dot COM_', false, 'BAD_NAME'),
    ('Shop dot COM-x', false, 'NAME_NOT_ALLOWED'),
    ('Shop dotCOM', false, 'NAME_NOT_ALLOWED'),
    ('Shop dotCOM Hut', false, 'NAME_NOT_ALLOWED'),
    ('Shop dotCOMe', false, 'BAD_HOUSE'),
    ('Shop dotCOMé', false, 'NAME_NOT_ALLOWED'),
    ('Shop dotCOM1', false, 'BAD_HOUSE'),
    ('Shop dotCOM_', false, 'BAD_NAME'),
    ('Shop dotCOM-x', false, 'NAME_NOT_ALLOWED'),
    ('Shopdot COM', false, 'BAD_HOUSE'),
    ('Shopdot COM Hut', false, 'BAD_HOUSE'),
    ('Shopdot COMe', false, 'BAD_HOUSE'),
    ('Shopdot COMé', false, 'BAD_HOUSE'),
    ('Shopdot COM1', false, 'BAD_HOUSE'),
    ('Shopdot COM_', false, 'BAD_NAME'),
    ('Shopdot COM-x', false, 'BAD_HOUSE'),
    ('Shop DOT COM', false, 'NAME_NOT_ALLOWED'),
    ('Shop DOT COM Hut', false, 'NAME_NOT_ALLOWED'),
    ('Shop DOT COMe', false, 'BAD_HOUSE'),
    ('Shop DOT COMé', false, 'NAME_NOT_ALLOWED'),
    ('Shop DOT COM1', false, 'BAD_HOUSE'),
    ('Shop DOT COM_', false, 'BAD_NAME'),
    ('Shop DOT COM-x', false, 'NAME_NOT_ALLOWED'),
    ('www.Hut', false, 'NAME_NOT_ALLOWED'),
    ('Hut www.', false, 'NAME_NOT_ALLOWED'),
    ('WWW.Hut', false, 'NAME_NOT_ALLOWED'),
    ('Hut WWW.', false, 'NAME_NOT_ALLOWED'),
    ('wwwHut', false, 'BAD_HOUSE'),
    ('Hut www', false, 'BAD_HOUSE'),
    ('http:Hut', false, 'NAME_NOT_ALLOWED'),
    ('Hut http:', false, 'NAME_NOT_ALLOWED'),
    ('https:Hut', false, 'NAME_NOT_ALLOWED'),
    ('Hut https:', false, 'NAME_NOT_ALLOWED'),
    ('HTTPS:Hut', false, 'NAME_NOT_ALLOWED'),
    ('Hut HTTPS:', false, 'NAME_NOT_ALLOWED'),
    ('httpHut', false, 'BAD_HOUSE'),
    ('Hut http', false, 'BAD_HOUSE'),
    ('ftp:Hut', false, 'BAD_NAME'),
    ('Hut ftp:', false, 'BAD_NAME'),
    ('@Hut', false, 'NAME_NOT_ALLOWED'),
    ('Hut @', false, 'NAME_NOT_ALLOWED'),
    (' @ Hut', false, 'NAME_NOT_ALLOWED'),
    ('Hut  @ ', false, 'NAME_NOT_ALLOWED'),
    ('A.B', false, 'NAME_NOT_ALLOWED'),
    ('a.é', false, 'NAME_NOT_ALLOWED'),
    ('é.a', false, 'NAME_NOT_ALLOWED'),
    ('1.a', false, 'NAME_NOT_ALLOWED'),
    ('a.1', false, 'BAD_HOUSE'),
    ('Mr. Ed', false, 'BAD_HOUSE'),
    ('Mr.Ed', false, 'NAME_NOT_ALLOWED'),
    ('St. Nick', false, 'BAD_HOUSE'),
    ('Cabin 2.0', false, 'BAD_HOUSE'),
    ('.Hut', false, 'NAME_NOT_ALLOWED'),
    ('. Hut', false, 'NAME_NOT_ALLOWED'),
    ('Hut.', false, 'BAD_HOUSE'),
    ('Hut .', false, 'BAD_HOUSE'),
    ('Hut . Inn', false, 'NAME_NOT_ALLOWED'),
    ('...', false, 'BAD_NAME'),
    ('Hut...', false, 'BAD_HOUSE'),
    ('A. B. C.', false, 'BAD_HOUSE'),
    ('J.R.R. Hut', false, 'NAME_NOT_ALLOWED'),
    ('No. 5', false, 'BAD_HOUSE'),
    ('v.2 Hut', false, 'BAD_HOUSE'),
    ('Polka Dot Cottage', false, 'BAD_HOUSE'),
    ('Dot Com Hut', false, 'NAME_NOT_ALLOWED'),
    ('Dotcom', false, 'NAME_NOT_ALLOWED'),
    ('Sweet dot', false, 'BAD_HOUSE'),
    ('!!!', false, 'BAD_NAME'),
    ('2024', false, 'BAD_NAME'),
    ('- -', false, 'BAD_NAME'),
    ('?', false, 'BAD_NAME'),
    ('12 34', false, 'BAD_NAME'),
    ('''''', false, 'BAD_NAME'),
    ('&', false, 'BAD_NAME'),
    ('0', false, 'BAD_NAME'),
    ('1st Hut', false, 'BAD_HOUSE'),
    ('Hut 1', false, 'BAD_HOUSE'),
    ('4 2', false, 'BAD_NAME'),
    (' . ', false, 'BAD_NAME'),
    ('Cabin 455', false, 'BAD_HOUSE'),
    ('éééééééééééééééééééééééééééééééé', false, 'BAD_HOUSE'),
    ('ééééééééééééééééééééééééééééééééé', false, 'BAD_NAME'),
    ('ſſſſſſſſſſſſſſſſſſſſſſſſſſſſſſſſ', false, 'BAD_HOUSE'),
    ('ĀĀĀĀĀĀĀĀĀĀĀĀĀĀĀĀĀĀĀĀĀĀĀĀĀĀĀĀĀĀĀĀĀ', false, 'BAD_NAME'),
    ('ĲĲĲĲĲĲĲĲĲĲĲĲĲĲĲĲ', false, 'BAD_HOUSE'),
    ('ĲĲĲĲĲĲĲĲĲĲĲĲĲĲĲĲĲ', false, 'BAD_NAME'),
    ('xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx', false, 'BAD_HOUSE'),
    ('xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx', false, 'BAD_NAME'),
    (U&'e\0301\0301\0301', false, 'BAD_NAME'),
    ('𝐆𝐫𝐢𝐧𝐜𝐡𝐲 Hut', false, 'NAME_NOT_ALLOWED'),
    ('Ｇｒｉｎｃｈｙ Inn', false, 'NAME_NOT_ALLOWED'),
    ('ɢʀɪɴᴄʜʏ', false, 'BAD_NAME'),
    ('ㅤ', false, 'BAD_NAME'),
    ('ㅤㅤHut', false, 'BAD_NAME'),
    (U&'\0009Hut', false, 'BAD_HOUSE'),
    (U&'Hut\0009', false, 'BAD_HOUSE'),
    (U&'Mint\0009Hut', false, 'BAD_HOUSE'),
    (U&'\0009 Hut \0009', false, 'BAD_HOUSE'),
    (U&'\000aHut', false, 'BAD_HOUSE'),
    (U&'Hut\000a', false, 'BAD_HOUSE'),
    (U&'Mint\000aHut', false, 'BAD_HOUSE'),
    (U&'\000a Hut \000a', false, 'BAD_HOUSE'),
    (U&'\000bHut', false, 'BAD_HOUSE'),
    (U&'Hut\000b', false, 'BAD_HOUSE'),
    (U&'Mint\000bHut', false, 'BAD_HOUSE'),
    (U&'\000b Hut \000b', false, 'BAD_HOUSE'),
    (U&'\000cHut', false, 'BAD_HOUSE'),
    (U&'Hut\000c', false, 'BAD_HOUSE'),
    (U&'Mint\000cHut', false, 'BAD_HOUSE'),
    (U&'\000c Hut \000c', false, 'BAD_HOUSE'),
    (U&'\000dHut', false, 'BAD_HOUSE'),
    (U&'Hut\000d', false, 'BAD_HOUSE'),
    (U&'Mint\000dHut', false, 'BAD_HOUSE'),
    (U&'\000d Hut \000d', false, 'BAD_HOUSE'),
    (U&'\0085Hut', false, 'BAD_NAME'),
    (U&'Hut\0085', false, 'BAD_NAME'),
    (U&'Mint\0085Hut', false, 'BAD_NAME'),
    (U&'\0085 Hut \0085', false, 'BAD_NAME'),
    (U&'\00a0Hut', false, 'BAD_HOUSE'),
    (U&'Hut\00a0', false, 'BAD_HOUSE'),
    (U&'Mint\00a0Hut', false, 'BAD_HOUSE'),
    (U&'\00a0 Hut \00a0', false, 'BAD_HOUSE'),
    (U&'\1680Hut', false, 'BAD_HOUSE'),
    (U&'Hut\1680', false, 'BAD_HOUSE'),
    (U&'Mint\1680Hut', false, 'BAD_NAME'),
    (U&'\1680 Hut \1680', false, 'BAD_HOUSE'),
    (U&'\2000Hut', false, 'BAD_HOUSE'),
    (U&'Hut\2000', false, 'BAD_HOUSE'),
    (U&'Mint\2000Hut', false, 'BAD_HOUSE'),
    (U&'\2000 Hut \2000', false, 'BAD_HOUSE'),
    (U&'\200aHut', false, 'BAD_HOUSE'),
    (U&'Hut\200a', false, 'BAD_HOUSE'),
    (U&'Mint\200aHut', false, 'BAD_HOUSE'),
    (U&'\200a Hut \200a', false, 'BAD_HOUSE'),
    (U&'\200bHut', false, 'BAD_NAME'),
    (U&'Hut\200b', false, 'BAD_NAME'),
    (U&'Mint\200bHut', false, 'BAD_NAME'),
    (U&'\200b Hut \200b', false, 'BAD_NAME'),
    (U&'\2028Hut', false, 'BAD_HOUSE'),
    (U&'Hut\2028', false, 'BAD_HOUSE'),
    (U&'Mint\2028Hut', false, 'BAD_NAME'),
    (U&'\2028 Hut \2028', false, 'BAD_HOUSE'),
    (U&'\2029Hut', false, 'BAD_HOUSE'),
    (U&'Hut\2029', false, 'BAD_HOUSE'),
    (U&'Mint\2029Hut', false, 'BAD_NAME'),
    (U&'\2029 Hut \2029', false, 'BAD_HOUSE'),
    (U&'\202fHut', false, 'BAD_HOUSE'),
    (U&'Hut\202f', false, 'BAD_HOUSE'),
    (U&'Mint\202fHut', false, 'BAD_HOUSE'),
    (U&'\202f Hut \202f', false, 'BAD_HOUSE'),
    (U&'\205fHut', false, 'BAD_HOUSE'),
    (U&'Hut\205f', false, 'BAD_HOUSE'),
    (U&'Mint\205fHut', false, 'BAD_HOUSE'),
    (U&'\205f Hut \205f', false, 'BAD_HOUSE'),
    (U&'\3000Hut', false, 'BAD_HOUSE'),
    (U&'Hut\3000', false, 'BAD_HOUSE'),
    (U&'Mint\3000Hut', false, 'BAD_HOUSE'),
    (U&'\3000 Hut \3000', false, 'BAD_HOUSE'),
    (U&'\feffHut', false, 'BAD_HOUSE'),
    (U&'Hut\feff', false, 'BAD_HOUSE'),
    (U&'Mint\feffHut', false, 'BAD_NAME'),
    (U&'\feff Hut \feff', false, 'BAD_HOUSE'),
    (U&'\180eHut', false, 'BAD_NAME'),
    (U&'Hut\180e', false, 'BAD_NAME'),
    (U&'Mint\180eHut', false, 'BAD_NAME'),
    (U&'\180e Hut \180e', false, 'BAD_NAME'),
    ('Grinchy Hut', false, 'NAME_NOT_ALLOWED'),
    ('the GR-IN-CH-Y hut', false, 'NAME_NOT_ALLOWED'),
    ('G-R-I-N-C-H-Y Hut', false, 'NAME_NOT_ALLOWED'),
    ('G R I N C H Y', false, 'NAME_NOT_ALLOWED'),
    ('Grrrinnchyyy', false, 'NAME_NOT_ALLOWED'),
    ('Gr1nchy Hut', false, 'NAME_NOT_ALLOWED'),
    ('GR1NCHY', false, 'NAME_NOT_ALLOWED'),
    ('Gríñçhÿ Hut', false, 'NAME_NOT_ALLOWED'),
    ('Grınchy Hut', false, 'NAME_NOT_ALLOWED'),
    ('Boßy Hut', false, 'NAME_NOT_ALLOWED'),
    ('BØSSY Hut', false, 'NAME_NOT_ALLOWED'),
    ('Grinchys Hut', false, 'NAME_NOT_ALLOWED'),
    ('Bossyes Nook', false, 'NAME_NOT_ALLOWED'),
    ('Bossy-Hut', false, 'NAME_NOT_ALLOWED'),
    ('Mint & Grinchy', false, 'NAME_NOT_ALLOWED'),
    ('Grinchy!', false, 'NAME_NOT_ALLOWED'),
    ('Grinchy''s', false, 'NAME_NOT_ALLOWED'),
    ('grinchy', false, 'NAME_NOT_ALLOWED'),
    ('Grin Chalet, Bossa Nook', false, 'BAD_HOUSE'),
    ('Grinchyness, Grin-Chy Inn', false, 'BAD_HOUSE'),
    ('Grin Chy Hut', false, 'BAD_HOUSE'),
    ('Ungrinchy Hut', false, 'BAD_HOUSE'),
    ('Bossa Grinch', false, 'BAD_HOUSE'),
    ('Gr in chy', false, 'BAD_HOUSE'),
    ('Bo ss y', false, 'NAME_NOT_ALLOWED'),
    ('Grinchy2', false, 'NAME_NOT_ALLOWED'),
    ('2Bossy', false, 'NAME_NOT_ALLOWED'),
    ('Shpxf Uhg', true, 'NAME_NOT_ALLOWED'),
    ('S H P X', true, 'NAME_NOT_ALLOWED'),
    ('shpx', true, 'NAME_NOT_ALLOWED'),
    ('súpx', true, 'NAME_NOT_ALLOWED'),
    ('sh px', true, 'NAME_NOT_ALLOWED'),
    ('shpxarff', true, 'BAD_HOUSE'),
    ('Shxf Uhg', true, 'NAME_NOT_ALLOWED'),
    ('S H X', true, 'NAME_NOT_ALLOWED'),
    ('shx', true, 'NAME_NOT_ALLOWED'),
    ('súx', true, 'NAME_NOT_ALLOWED'),
    ('sh x', true, 'NAME_NOT_ALLOWED'),
    ('shxarff', true, 'BAD_HOUSE'),
    ('Spxf Uhg', true, 'NAME_NOT_ALLOWED'),
    ('S P X', true, 'NAME_NOT_ALLOWED'),
    ('spx', true, 'NAME_NOT_ALLOWED'),
    ('spx', true, 'NAME_NOT_ALLOWED'),
    ('sp x', true, 'NAME_NOT_ALLOWED'),
    ('spxarff', true, 'BAD_HOUSE'),
    ('Fuvgf Uhg', true, 'NAME_NOT_ALLOWED'),
    ('F U V G', true, 'NAME_NOT_ALLOWED'),
    ('5uvg', true, 'NAME_NOT_ALLOWED'),
    ('fuíg', true, 'NAME_NOT_ALLOWED'),
    ('fu vg', true, 'NAME_NOT_ALLOWED'),
    ('fuvgarff', true, 'BAD_HOUSE'),
    ('Ovgpuf Uhg', true, 'NAME_NOT_ALLOWED'),
    ('O V G P U', true, 'NAME_NOT_ALLOWED'),
    ('o1gpu', true, 'NAME_NOT_ALLOWED'),
    ('oígpu', true, 'NAME_NOT_ALLOWED'),
    ('ovg pu', true, 'BAD_HOUSE'),
    ('ovgpuarff', true, 'BAD_HOUSE'),
    ('Phagf Uhg', true, 'NAME_NOT_ALLOWED'),
    ('P H A G', true, 'NAME_NOT_ALLOWED'),
    ('pha7', true, 'NAME_NOT_ALLOWED'),
    ('púag', true, 'NAME_NOT_ALLOWED'),
    ('ph ag', true, 'NAME_NOT_ALLOWED'),
    ('phagarff', true, 'BAD_HOUSE'),
    ('Qvpxf Uhg', true, 'NAME_NOT_ALLOWED'),
    ('Q V P X', true, 'NAME_NOT_ALLOWED'),
    ('q1px', true, 'NAME_NOT_ALLOWED'),
    ('qípx', true, 'NAME_NOT_ALLOWED'),
    ('qv px', true, 'NAME_NOT_ALLOWED'),
    ('qvpxarff', true, 'BAD_HOUSE'),
    ('Chfflf Uhg', true, 'NAME_NOT_ALLOWED'),
    ('C H F F L', true, 'NAME_NOT_ALLOWED'),
    ('ch5fl', true, 'NAME_NOT_ALLOWED'),
    ('cúffl', true, 'NAME_NOT_ALLOWED'),
    ('chf fl', true, 'BAD_HOUSE'),
    ('chfflarff', true, 'BAD_HOUSE'),
    ('Cravff Uhg', true, 'NAME_NOT_ALLOWED'),
    ('C R A V F', true, 'NAME_NOT_ALLOWED'),
    ('c3avf', true, 'NAME_NOT_ALLOWED'),
    ('céavf', true, 'NAME_NOT_ALLOWED'),
    ('cra vf', true, 'BAD_HOUSE'),
    ('cravfarff', true, 'BAD_HOUSE'),
    ('Intvanf Uhg', true, 'NAME_NOT_ALLOWED'),
    ('I N T V A N', true, 'NAME_NOT_ALLOWED'),
    ('i4tvan', true, 'NAME_NOT_ALLOWED'),
    ('iátvan', true, 'NAME_NOT_ALLOWED'),
    ('int van', true, 'BAD_HOUSE'),
    ('intvanarff', true, 'BAD_HOUSE'),
    ('Cbeaf Uhg', true, 'NAME_NOT_ALLOWED'),
    ('C B E A', true, 'NAME_NOT_ALLOWED'),
    ('c0ea', true, 'NAME_NOT_ALLOWED'),
    ('cóea', true, 'NAME_NOT_ALLOWED'),
    ('cb ea', true, 'NAME_NOT_ALLOWED'),
    ('cbeaarff', true, 'BAD_HOUSE'),
    ('Frklf Uhg', true, 'NAME_NOT_ALLOWED'),
    ('F R K L', true, 'NAME_NOT_ALLOWED'),
    ('5rkl', true, 'NAME_NOT_ALLOWED'),
    ('fékl', true, 'NAME_NOT_ALLOWED'),
    ('fr kl', true, 'NAME_NOT_ALLOWED'),
    ('frklarff', true, 'BAD_HOUSE'),
    ('Fyhgf Uhg', true, 'NAME_NOT_ALLOWED'),
    ('F Y H G', true, 'NAME_NOT_ALLOWED'),
    ('5yhg', true, 'NAME_NOT_ALLOWED'),
    ('fyúg', true, 'NAME_NOT_ALLOWED'),
    ('fy hg', true, 'NAME_NOT_ALLOWED'),
    ('fyhgarff', true, 'BAD_HOUSE'),
    ('Juberf Uhg', true, 'NAME_NOT_ALLOWED'),
    ('J U B E R', true, 'NAME_NOT_ALLOWED'),
    ('ju0er', true, 'NAME_NOT_ALLOWED'),
    ('juóer', true, 'NAME_NOT_ALLOWED'),
    ('jub er', true, 'BAD_HOUSE'),
    ('juberarff', true, 'BAD_HOUSE'),
    ('Avttf Uhg', true, 'NAME_NOT_ALLOWED'),
    ('A V T T', true, 'NAME_NOT_ALLOWED'),
    ('a1tt', true, 'NAME_NOT_ALLOWED'),
    ('aítt', true, 'NAME_NOT_ALLOWED'),
    ('av tt', true, 'NAME_NOT_ALLOWED'),
    ('avttarff', true, 'BAD_HOUSE'),
    ('Avtnf Uhg', true, 'NAME_NOT_ALLOWED'),
    ('A V T N', true, 'NAME_NOT_ALLOWED'),
    ('a1tn', true, 'NAME_NOT_ALLOWED'),
    ('aítn', true, 'NAME_NOT_ALLOWED'),
    ('av tn', true, 'NAME_NOT_ALLOWED'),
    ('avtnarff', true, 'BAD_HOUSE'),
    ('Snttbgf Uhg', true, 'NAME_NOT_ALLOWED'),
    ('S N T T B G', true, 'NAME_NOT_ALLOWED'),
    ('s4ttbg', true, 'NAME_NOT_ALLOWED'),
    ('sáttbg', true, 'NAME_NOT_ALLOWED'),
    ('snt tbg', true, 'BAD_HOUSE'),
    ('snttbgarff', true, 'BAD_HOUSE'),
    ('Snttf Uhg', true, 'NAME_NOT_ALLOWED'),
    ('S N T T', true, 'NAME_NOT_ALLOWED'),
    ('s4tt', true, 'NAME_NOT_ALLOWED'),
    ('sátt', true, 'NAME_NOT_ALLOWED'),
    ('sn tt', true, 'NAME_NOT_ALLOWED'),
    ('snttarff', true, 'BAD_HOUSE'),
    ('Ergneqf Uhg', true, 'NAME_NOT_ALLOWED'),
    ('E R G N E Q', true, 'NAME_NOT_ALLOWED'),
    ('e3gneq', true, 'NAME_NOT_ALLOWED'),
    ('eégneq', true, 'NAME_NOT_ALLOWED'),
    ('erg neq', true, 'BAD_HOUSE'),
    ('ergneqarff', true, 'BAD_HOUSE'),
    ('Encvfgf Uhg', true, 'NAME_NOT_ALLOWED'),
    ('E N C V F G', true, 'NAME_NOT_ALLOWED'),
    ('e4cvfg', true, 'NAME_NOT_ALLOWED'),
    ('eácvfg', true, 'NAME_NOT_ALLOWED'),
    ('enc vfg', true, 'BAD_HOUSE'),
    ('encvfgarff', true, 'BAD_HOUSE'),
    ('Anmvf Uhg', true, 'NAME_NOT_ALLOWED'),
    ('A N M V', true, 'NAME_NOT_ALLOWED'),
    ('a4mv', true, 'NAME_NOT_ALLOWED'),
    ('aámv', true, 'NAME_NOT_ALLOWED'),
    ('an mv', true, 'NAME_NOT_ALLOWED'),
    ('anmvarff', true, 'BAD_HOUSE'),
    ('Uvgyref Uhg', true, 'NAME_NOT_ALLOWED'),
    ('U V G Y R E', true, 'NAME_NOT_ALLOWED'),
    ('u1gyre', true, 'NAME_NOT_ALLOWED'),
    ('uígyre', true, 'NAME_NOT_ALLOWED'),
    ('uvg yre', true, 'BAD_HOUSE'),
    ('uvgyrearff', true, 'BAD_HOUSE'),
    ('Urvyf Uhg', true, 'NAME_NOT_ALLOWED'),
    ('U R V Y', true, 'NAME_NOT_ALLOWED'),
    ('u3vy', true, 'NAME_NOT_ALLOWED'),
    ('uévy', true, 'NAME_NOT_ALLOWED'),
    ('ur vy', true, 'NAME_NOT_ALLOWED'),
    ('urvyarff', true, 'BAD_HOUSE'),
    ('Xvxrf Uhg', true, 'NAME_NOT_ALLOWED'),
    ('X V X R', true, 'NAME_NOT_ALLOWED'),
    ('x1xr', true, 'NAME_NOT_ALLOWED'),
    ('xíxr', true, 'NAME_NOT_ALLOWED'),
    ('xv xr', true, 'NAME_NOT_ALLOWED'),
    ('xvxrarff', true, 'BAD_HOUSE'),
    ('Puvaxf Uhg', true, 'NAME_NOT_ALLOWED'),
    ('P U V A X', true, 'NAME_NOT_ALLOWED'),
    ('pu1ax', true, 'NAME_NOT_ALLOWED'),
    ('puíax', true, 'NAME_NOT_ALLOWED'),
    ('puv ax', true, 'BAD_HOUSE'),
    ('puvaxarff', true, 'BAD_HOUSE'),
    ('Genaalf Uhg', true, 'NAME_NOT_ALLOWED'),
    ('G E N A A L', true, 'NAME_NOT_ALLOWED'),
    ('7enaal', true, 'NAME_NOT_ALLOWED'),
    ('geáaal', true, 'NAME_NOT_ALLOWED'),
    ('gen aal', true, 'BAD_HOUSE'),
    ('genaalarff', true, 'BAD_HOUSE'),
    ('Qlxrf Uhg', true, 'NAME_NOT_ALLOWED'),
    ('Q L X R', true, 'NAME_NOT_ALLOWED'),
    ('qlx3', true, 'NAME_NOT_ALLOWED'),
    ('qlxé', true, 'NAME_NOT_ALLOWED'),
    ('ql xr', true, 'NAME_NOT_ALLOWED'),
    ('qlxrarff', true, 'BAD_HOUSE'),
    ('Jnaxf Uhg', true, 'NAME_NOT_ALLOWED'),
    ('J N A X', true, 'NAME_NOT_ALLOWED'),
    ('j4ax', true, 'NAME_NOT_ALLOWED'),
    ('jáax', true, 'NAME_NOT_ALLOWED'),
    ('jn ax', true, 'NAME_NOT_ALLOWED'),
    ('jnaxarff', true, 'BAD_HOUSE'),
    ('Gjngf Uhg', true, 'NAME_NOT_ALLOWED'),
    ('G J N G', true, 'NAME_NOT_ALLOWED'),
    ('7jng', true, 'NAME_NOT_ALLOWED'),
    ('gjág', true, 'NAME_NOT_ALLOWED'),
    ('gj ng', true, 'NAME_NOT_ALLOWED'),
    ('gjngarff', true, 'BAD_HOUSE'),
    ('Obyybpxf Uhg', true, 'NAME_NOT_ALLOWED'),
    ('O B Y Y B P X', true, 'NAME_NOT_ALLOWED'),
    ('o0yybpx', true, 'NAME_NOT_ALLOWED'),
    ('oóyybpx', true, 'NAME_NOT_ALLOWED'),
    ('obyy bpx', true, 'BAD_HOUSE'),
    ('obyybpxarff', true, 'BAD_HOUSE'),
    ('Nffubyrf Uhg', true, 'NAME_NOT_ALLOWED'),
    ('N F F U B Y R', true, 'NAME_NOT_ALLOWED'),
    ('4ffubyr', true, 'NAME_NOT_ALLOWED'),
    ('áffubyr', true, 'NAME_NOT_ALLOWED'),
    ('nffu byr', true, 'BAD_HOUSE'),
    ('nffubyrarff', true, 'BAD_HOUSE'),
    ('Wvmmf Uhg', true, 'NAME_NOT_ALLOWED'),
    ('W V M M', true, 'NAME_NOT_ALLOWED'),
    ('w1mm', true, 'NAME_NOT_ALLOWED'),
    ('wímm', true, 'NAME_NOT_ALLOWED'),
    ('wv mm', true, 'NAME_NOT_ALLOWED'),
    ('wvmmarff', true, 'BAD_HOUSE'),
    ('Qvyqbf Uhg', true, 'NAME_NOT_ALLOWED'),
    ('Q V Y Q B', true, 'NAME_NOT_ALLOWED'),
    ('q1yqb', true, 'NAME_NOT_ALLOWED'),
    ('qíyqb', true, 'NAME_NOT_ALLOWED'),
    ('qvy qb', true, 'BAD_HOUSE'),
    ('qvyqbarff', true, 'BAD_HOUSE'),
    ('Ubealf Uhg', true, 'NAME_NOT_ALLOWED'),
    ('U B E A L', true, 'NAME_NOT_ALLOWED'),
    ('u0eal', true, 'NAME_NOT_ALLOWED'),
    ('uóeal', true, 'NAME_NOT_ALLOWED'),
    ('ube al', true, 'BAD_HOUSE'),
    ('ubealarff', true, 'BAD_HOUSE'),
    ('Zbyrfgf Uhg', true, 'NAME_NOT_ALLOWED'),
    ('Z B Y R F G', true, 'NAME_NOT_ALLOWED'),
    ('z0yrfg', true, 'NAME_NOT_ALLOWED'),
    ('zóyrfg', true, 'NAME_NOT_ALLOWED'),
    ('zby rfg', true, 'BAD_HOUSE'),
    ('zbyrfgarff', true, 'BAD_HOUSE'),
    ('Crqbcuvyrf Uhg', true, 'NAME_NOT_ALLOWED'),
    ('C R Q B C U V Y R', true, 'NAME_NOT_ALLOWED'),
    ('c3qbcuvyr', true, 'NAME_NOT_ALLOWED'),
    ('céqbcuvyr', true, 'NAME_NOT_ALLOWED'),
    ('crqbc uvyr', true, 'BAD_HOUSE'),
    ('crqbcuvyrarff', true, 'BAD_HOUSE'),
    ('Cnrqbf Uhg', true, 'NAME_NOT_ALLOWED'),
    ('C N R Q B', true, 'NAME_NOT_ALLOWED'),
    ('c4rqb', true, 'NAME_NOT_ALLOWED'),
    ('cárqb', true, 'NAME_NOT_ALLOWED'),
    ('cnr qb', true, 'BAD_HOUSE'),
    ('cnrqbarff', true, 'BAD_HOUSE'),
    ('Xvyylbhefrysf Uhg', true, 'NAME_NOT_ALLOWED'),
    ('X V Y Y L B H E F R Y S', true, 'NAME_NOT_ALLOWED'),
    ('x1yylbhefrys', true, 'NAME_NOT_ALLOWED'),
    ('xíyylbhefrys', true, 'NAME_NOT_ALLOWED'),
    ('xvyylb hefrys', true, 'BAD_HOUSE'),
    ('xvyylbhefrysarff', true, 'BAD_HOUSE'),
    ('Xlff Uhg', true, 'NAME_NOT_ALLOWED'),
    ('X L F', true, 'NAME_NOT_ALLOWED'),
    ('xl5', true, 'NAME_NOT_ALLOWED'),
    ('xlf', true, 'NAME_NOT_ALLOWED'),
    ('xl f', true, 'NAME_NOT_ALLOWED'),
    ('xlfarff', true, 'BAD_HOUSE'),
    ('Jrgonpxf Uhg', true, 'NAME_NOT_ALLOWED'),
    ('J R G O N P X', true, 'NAME_NOT_ALLOWED'),
    ('j3gonpx', true, 'NAME_NOT_ALLOWED'),
    ('jégonpx', true, 'NAME_NOT_ALLOWED'),
    ('jrgo npx', true, 'BAD_HOUSE'),
    ('jrgonpxarff', true, 'BAD_HOUSE'),
    ('Ornaref Uhg', true, 'NAME_NOT_ALLOWED'),
    ('O R N A R E', true, 'NAME_NOT_ALLOWED'),
    ('o3nare', true, 'NAME_NOT_ALLOWED'),
    ('oénare', true, 'NAME_NOT_ALLOWED'),
    ('orn are', true, 'BAD_HOUSE'),
    ('ornarearff', true, 'BAD_HOUSE'),
    ('Tbbxf Uhg', true, 'NAME_NOT_ALLOWED'),
    ('T B B X', true, 'NAME_NOT_ALLOWED'),
    ('t0bx', true, 'NAME_NOT_ALLOWED'),
    ('tóbx', true, 'NAME_NOT_ALLOWED'),
    ('tb bx', true, 'NAME_NOT_ALLOWED'),
    ('tbbxarff', true, 'BAD_HOUSE'),
    ('Xxxf Uhg', true, 'NAME_NOT_ALLOWED'),
    ('X X X', true, 'NAME_NOT_ALLOWED'),
    ('xxx', true, 'NAME_NOT_ALLOWED'),
    ('xxx', true, 'NAME_NOT_ALLOWED'),
    ('xx x', true, 'NAME_NOT_ALLOWED'),
    ('xxxarff', true, 'BAD_HOUSE'),
    ('Artebf Uhg', true, 'NAME_NOT_ALLOWED'),
    ('A R T E B', true, 'NAME_NOT_ALLOWED'),
    ('a3teb', true, 'NAME_NOT_ALLOWED'),
    ('aéteb', true, 'NAME_NOT_ALLOWED'),
    ('art eb', true, 'BAD_HOUSE'),
    ('artebarff', true, 'BAD_HOUSE'),
    ('Obbof Uhg', true, 'NAME_NOT_ALLOWED'),
    ('O B B O', true, 'NAME_NOT_ALLOWED'),
    ('o0bo', true, 'NAME_NOT_ALLOWED'),
    ('oóbo', true, 'NAME_NOT_ALLOWED'),
    ('ob bo', true, 'NAME_NOT_ALLOWED'),
    ('obboarff', true, 'BAD_HOUSE'),
    ('Gvgff Uhg', true, 'NAME_NOT_ALLOWED'),
    ('G V G F', true, 'NAME_NOT_ALLOWED'),
    ('7vgf', true, 'NAME_NOT_ALLOWED'),
    ('gígf', true, 'NAME_NOT_ALLOWED'),
    ('gv gf', true, 'NAME_NOT_ALLOWED'),
    ('gvgfarff', true, 'BAD_HOUSE'),
    ('Frzraf Uhg', true, 'NAME_NOT_ALLOWED'),
    ('F R Z R A', true, 'NAME_NOT_ALLOWED'),
    ('5rzra', true, 'NAME_NOT_ALLOWED'),
    ('fézra', true, 'NAME_NOT_ALLOWED'),
    ('frz ra', true, 'BAD_HOUSE'),
    ('frzraarff', true, 'BAD_HOUSE'),
    ('Peppermint Palace', false, 'BAD_HOUSE'),
    ('Gumdrop Manor', false, 'BAD_HOUSE'),
    ('Butterscotch Lodge', false, 'BAD_HOUSE'),
    ('Mistletoe Cottage', false, 'BAD_HOUSE'),
    ('Toffee Tower', false, 'BAD_HOUSE'),
    ('Snowdrop Chalet', false, 'BAD_HOUSE'),
    ('Sugarplum Villa', false, 'BAD_HOUSE'),
    ('Cinnamon Nook', false, 'BAD_HOUSE'),
    ('Marshmallow Hideaway', false, 'BAD_HOUSE'),
    ('Jellybean Cabin', false, 'BAD_HOUSE'),
    ('Frosted Hall', false, 'BAD_HOUSE'),
    ('Cipher Cottage', false, 'BAD_HOUSE'),
    ('Candy Keep', false, 'BAD_HOUSE'),
    ('Pine Grove', false, 'BAD_HOUSE'),
    ('Icing Garden', false, 'BAD_HOUSE'),
    ('Anna Lodge', false, 'BAD_HOUSE'),
    ('Assorted Sweets', false, 'BAD_HOUSE'),
    ('Dickinson Hall', false, 'BAD_HOUSE'),
    ('Scunthorpe Inn', false, 'BAD_HOUSE'),
    ('Sheila''s Cottage', false, 'BAD_HOUSE'),
    ('Coffee Beanery', false, 'BAD_HOUSE'),
    ('Cumin Cottage', false, 'BAD_HOUSE'),
    ('Château Noël', false, 'BAD_HOUSE'),
    ('St. Nick''s Hut', false, 'BAD_HOUSE'),
    ('B & B Inn', false, 'BAD_HOUSE'),
    ('Łódź Lodge', false, 'BAD_HOUSE')
  ) x (name, rot, code) loop
    v_name := case when r.rot then translate(r.name, 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz',
                                                     'NOPQRSTUVWXYZABCDEFGHIJKLMnopqrstuvwxyzabcdefghijklm')
                   else r.name end;
    v_got := pg_temp.code(format('select public.save_gingerbread(%L, %L)', v_name, '{"v": 1}'));
    if v_got <> r.code then v_bad := v_bad || format('%L: %s, not %s', r.name, v_got, r.code); end if;
  end loop;
  perform pg_temp.own($q$delete from public.banned_terms where term in ('grinchy', 'bossy')$q$);
  if cardinality(v_bad) > 0 then
    raise exception 'FAIL: % names answered unlike moderation.ts, e.g. %', cardinality(v_bad), array_to_string(v_bad[1:12], '; ');
  end if;
end $t$;

-- 16. The beta before its Day 1 (its puzzles moved ahead for the moment, unlocked as editions.sql does): NOT_RELEASED
-- for bakes, hearts and reports there too. Last, since it leaves the beta at day 0 until the rollback.
do $t$
begin
  perform set_config('codemas.edit_beta', 'on', true);
  perform pg_temp.own($q$update public.questions set release_at = now() + day * interval '1 day'$q$);
  perform set_config('codemas.edit_beta', '', true);
  if pg_temp.val('select public.current_day()')::int <> 0 then raise exception 'FAIL: the beta''s day stayed past 0'; end if;
  perform pg_temp.act('t2');
  perform pg_temp.unrate();
  perform pg_temp.fails($q$select public.save_gingerbread('Mint Nook', pg_temp.body())$q$, 'NOT_RELEASED');
  perform pg_temp.fails(format($q$select public.heart_gingerbread(%L, true)$q$, current_setting('gb.t1')), 'NOT_RELEASED');
  perform pg_temp.fails(format($q$select public.report_gingerbread(%L, 'name')$q$, current_setting('gb.t1')), 'NOT_RELEASED');
end $t$;

reset role;
\echo gingerbread db: all checks passed
