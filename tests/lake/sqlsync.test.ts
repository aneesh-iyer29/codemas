/**
 * Migration 0008 and the client agree: the holes catch_gift accepts are exactly holes.ts's, the wrap, slot, avoid,
 * golden and gap limits are lakePile.ts's and api.ts's, the default ribbon is the default coat, the columns the
 * client reads are the ones granted, and the live half is the beta half with only the edition's names changed.
 * (check.sh's editions.sql checks the twins in a database; this catches a hand edit sooner, in `npm test`.)
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { fishingHoles } from '../../src/features/lake/holes.ts'
import { AVOID_MAX, GOLDEN_CAP, GOLDEN_ODDS, GOLDEN_PER_PLAYER, PAPERS, PATTERNS, PILE_CAP } from '../../src/features/lake/lakePile.ts'
import { CATCH_GAP_MS } from '../../src/features/lake/api.ts'
import { FOLLOW_DELAY_MS, PILE_COLUMNS } from '../../src/features/lake/supabaseLake.ts'
import { DEFAULT_AVATAR } from '../../src/lib/types.ts'

const sql = readFileSync(new URL('../../supabase/migrations/0008_lake.sql', import.meta.url), 'utf8')
const [, beta, live] = sql.split(/^-- The (?:beta \(public\)|real event \(live\).*)$/m)

test('0008 has a beta half and a live half', () => {
  assert.ok(beta && live, 'the section headers moved')
  assert.ok(beta.includes('create table public.lake_gifts') && live.includes('create table live.lake_gifts'))
})

test("catch_gift's holes are holes.ts's, in the function and the table", () => {
  const ids = fishingHoles().map((h) => h.id).sort()
  const lists = [...beta.matchAll(/hole (?:not )?in \(([^)]*)\)/g)].map((m) => [...m[1].matchAll(/'([^']+)'/g)].map((x) => x[1]).sort())
  assert.equal(lists.length, 2, 'the table check and the function check')
  for (const l of lists) assert.deepEqual(l, ids)
})

test('the limits match the client', () => {
  assert.equal(PAPERS.length * PATTERNS.length - 1, 47)
  assert.match(beta, /wrap between 0 and 47\)/)
  assert.match(beta, /p_wrap not between 0 and 47/)
  assert.match(beta, new RegExp(`slot between 0 and ${PILE_CAP - 1}\\)`))
  assert.match(beta, new RegExp(`generate_series\\(0, ${PILE_CAP - 1}\\)`))
  assert.match(beta, new RegExp(`a not between 0 and ${PILE_CAP - 1}\\)`))
  assert.match(beta, new RegExp(`cardinality\\(p_avoid\\) > ${AVOID_MAX}\\b`))
  assert.match(beta, new RegExp(`where golden\\) < ${GOLDEN_CAP}\\b`))
  assert.match(beta, new RegExp(`user_id = v_uid\\) < ${GOLDEN_PER_PLAYER} then`))
  assert.ok(beta.includes(`(array[${GOLDEN_ODDS.join(', ')}])[p_quality + 1]`))
  assert.ok(beta.includes(`like 'tarn-%' then 2 else 1 end`))
  assert.ok(beta.includes(`interval '${CATCH_GAP_MS / 1000} seconds'`))
  assert.equal(beta.split(`'${DEFAULT_AVATAR.coat}'`).length - 1, 3, 'the default ribbon in catch_gift, the trigger and lake_follow_me')
})

test('the client reads exactly the granted columns, and never user_id', () => {
  const grants = [...sql.matchAll(/grant select \(([^)]*)\) on (public|live)\.lake_gifts to anon, authenticated;/g)]
  assert.deepEqual(grants.map((g) => g[2]), ['public', 'live'])
  for (const g of grants) assert.deepEqual(g[1].split(',').map((c) => c.trim()).sort(), PILE_COLUMNS.split(',').sort())
  assert.ok(!PILE_COLUMNS.includes('user_id'))
  assert.equal((beta.match(/to_jsonb\(v_(?:new|old)\) - 'user_id'/g) ?? []).length, 2, "no account id in catch_gift's answer")
})

test('the live half is the beta half with the edition swapped', () => {
  const swap = (s: string) =>
    s
      .replace(/public\.(lake_gifts|lake_stats|catch_gift|lake_follow_profile|lake_follow_me)\b/g, 'live.$1')
      .replace(/set search_path = public, pg_temp/g, 'set search_path = live, pg_temp')
      .replace('create trigger profiles_lake_follow after', 'create trigger profiles_lake_follow_live after')
      .replace('"lake: players receive pile changes"', '"live:lake: players receive pile changes"')
      .replace("(select realtime.topic()) = 'lake'", "(select realtime.topic()) = 'live:lake'")
      // Supabase grants nothing new in live, so the beta's revokes of its default table grants have no twin
      .replace(/^revoke all on live\.lake_(gifts|stats) from anon, authenticated;\n/gm, '')
      // nor do the beta-only comments between statements
      .replace(/^-- Names and ribbons[^\n]*\n(?:--[^\n]*\n)*/m, '')
  // live grants service_role what Supabase gives it in public by default (as 0003 does)
  const own = (s: string) => s.replace(/^-- service_role, the dashboard's[^\n]*\n(?:grant [^\n]* to service_role;\n)+/m, '')
  // the section rules around each half's header aside
  const body = (s: string) => s.replace(/^-- -{20,}\n?/gm, '').trim()
  assert.ok(own(live) !== live, "live's service_role grants moved")
  assert.equal(body(own(live)), body(swap(beta)))
})

test("0008's review: p_avoid can't steer a replacement, renames race no catch, case-only renames follow, saves are throttled", () => {
  for (const half of [beta, live]) {
    // the replace rule's query reads the whole pile: p_avoid only keeps free slots free. It locks the gift that goes
    // as it reads it, so the answer names it as a follow left it
    const at = half.indexOf('select g.* into v_old')
    const end = half.indexOf('for update of g;', at)
    const replace = half.slice(at, end)
    assert.ok(at > 0 && end > at && replace.includes('order by u.n desc') && !replace.includes('p_avoid'), 'the replace query reads the whole pile')
    assert.ok(/limit 1\s+$/.test(replace), 'and locks the one gift it picks')
    // a profile save under way when a catch reads the profile finishes first (a coat-only save takes a no-key lock,
    // which key share wouldn't wait for)
    assert.ok(half.includes('from public.profiles where id = v_uid for share;'))
    assert.ok(half.includes('when (old.username::text is distinct from new.username::text or'))
    assert.ok(half.includes("lake_stats.followed_at < now() - interval '10 seconds';"))
    assert.ok(/exception when others then\n[^\n]*\n\s+raise warning 'lake_follow_profile/.test(half), 'the follow never raises')
    // nothing out of date, nothing written: the follow looks for a stale gift before it takes the throttle
    const follow = half.slice(half.indexOf('.lake_follow_profile() returns trigger'), half.indexOf('end $$;', half.indexOf('.lake_follow_profile() returns trigger')))
    const stale = follow.indexOf('if not exists (select 1 from lake_gifts')
    assert.ok(stale > 0 && stale < follow.indexOf('insert into lake_stats'), 'the follow checks for a stale gift first')
  }
})

test("lake_follow_me: signed-in players only, one refusal, the follow's 10 s throttle, which the client's call waits out", () => {
  for (const [half, schema] of [[beta, 'public'], [live, 'live']] as const) {
    const at = half.indexOf(`create function ${schema}.lake_follow_me() returns int`)
    assert.ok(at > 0, `${schema}.lake_follow_me`)
    const body = half.slice(at, half.indexOf('end $$;', at))
    // a stale gift first, then the throttle: shut, it answers the milliseconds until it opens; otherwise 0
    const stale = body.indexOf('if not exists (select 1 from lake_gifts')
    assert.ok(stale > 0 && stale < body.indexOf('insert into lake_stats'))
    assert.ok(body.includes("ceil(extract(epoch from followed_at + interval '10 seconds' - now()) * 1000))::int into v_wait"))
    assert.ok(body.includes('return v_wait;') && /return 0;\s*$/.test(body))
    assert.ok(body.includes(`security definer set search_path = ${schema}, pg_temp`))
    assert.ok(body.includes('from public.profiles where id = v_uid for share;'))
    assert.ok(body.includes("lake_stats.followed_at < now() - interval '10 seconds';"))
    // NOT_SIGNED_IN is its one refusal: anything else comes back as a warning
    assert.deepEqual([...body.matchAll(/raise exception '(\w+)'/g)].map((m) => m[1]), ['NOT_SIGNED_IN'])
    assert.ok(/exception when others then\n[^\n]*\n\s+raise warning 'lake_follow_me/.test(body))
    assert.ok(half.includes(`revoke execute on function ${schema}.lake_follow_me() from public, anon;\n` +
      `grant execute on function ${schema}.lake_follow_me() to authenticated;`))
  }
  // the window, the same in the follow and in lake_follow_me, in both editions, is what the client's call waits out
  const windows = [...sql.matchAll(/followed_at < now\(\) - interval '(\d+) seconds'/g)].map((m) => Number(m[1]))
  assert.deepEqual(windows, [10, 10, 10, 10])
  assert.ok(FOLLOW_DELAY_MS > 10_000 && FOLLOW_DELAY_MS <= 12_000, 'just past the window')
})
