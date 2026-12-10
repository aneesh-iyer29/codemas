/**
 * 0007_gingerbread.sql against the client (build-gingerbread.md change 2, "the server-parity test"): gingerbread_valid
 * holds format.ts's tables and limits and keepOnShell's reach, save_gingerbread checks names with moderation.ts's
 * patterns, the rate limits are the local backend's, the two editions' functions match, and tests/gingerbread/db.sql's
 * bodies, fit matrix and name corpus are what format.ts, demo.ts and corpus.ts make now. (db.sql itself runs against
 * the database, where the corpus checks the name rules behave alike: ~/.codemas-localdb/check.sh.)
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import {
  BAKES_PER_DAY,
  BAKE_COOLDOWN,
  BOARDS,
  CANDY,
  COST,
  EXTRA_MAX,
  HEART_RATE,
  KIND_SURFACES,
  KINDS,
  K,
  LIMITS,
  REPORT_HIDE,
  REPORT_RATE,
  RECT_ROOFS,
  ROUND_ROOFS,
  RPS,
  TRIMS,
  WPS,
  isLine,
  kindFits,
  lineCost,
  UNIT,
  parseShell,
  serializeHouse,
  starter,
  surfaceExists,
  type ShellV1,
} from '../../src/features/gingerbread/format.ts'
import { ALLOWED, FOLD_FROM, FOLD_TO, LETTER, LINK, termPattern } from '../../src/features/gingerbread/moderation.ts'
import { REMAP_REACH, lineDir, lineLength, surfaceSdf } from '../../src/features/gingerbread/surfaces.ts'
import { BANNED } from '../../src/features/gingerbread/terms.ts'
import { SAMPLES } from '../../src/features/gingerbread/demo.ts'
import { MADE_UP, RANGES, corpusRows, rangeCodes } from './corpus.ts'

const root = new URL('../../', import.meta.url)
const sql = readFileSync(new URL('supabase/migrations/0007_gingerbread.sql', root), 'utf8')
const split = sql.indexOf('-- The real event (live)')
const beta = sql.slice(0, split)
const live = sql.slice(split)
const db = readFileSync(new URL('tests/gingerbread/db.sql', root), 'utf8')

const has = (snippet: string, where = beta) => assert.ok(where.includes(snippet), `0007 should hold: ${snippet}`)
function intArray(name: string): number[] {
  const m = beta.match(new RegExp(`${name}\\s+constant int\\[\\] := array\\[([^\\]]*)\\]`))
  assert.ok(m, name)
  return m[1].split(',').map((x) => Number(x.trim()))
}
function textList(snippet: string): string[] {
  const i = beta.indexOf(snippet)
  assert.ok(i >= 0, snippet)
  const m = beta.slice(i + snippet.length).match(/^\s*\(([^)]*)\)/)
  assert.ok(m, snippet)
  return [...m[1].matchAll(/'([^']*)'/g)].map((x) => x[1])
}

test('gingerbread_valid prices, sizes and places pieces as format.ts does', () => {
  assert.deepEqual(intArray('v_cost'), [...COST])
  assert.deepEqual(intArray('v_extra'), [...EXTRA_MAX])
  assert.deepEqual(intArray('v_fits'), [...KIND_SURFACES])
  has(`if v_k not between 0 and ${KINDS.length - 1} or v_f not between 0 and 9 then return false; end if;`)
  has(`(v_e ->> 5)::int not between 0 and ${CANDY.length - 1}`)
  has(`(v_e ->> 4)::int not between 0 and 7`)
  // (u, v): see the boxes' own test below
  // lines: 1 to 16 quarter-metres, 1 sugar per started metre; a door sits on the bottom; the caps by kind
  assert.ok(isLine(7) && isLine(8) && KINDS.length === 18)
  has('(case when v_k in (7, 8) then 1 else 0 end)')
  has('case when v_k in (7, 8) then ((v_e ->> 6)::int + 3) / 4 else v_cost[v_k + 1] end')
  for (let e = 1; e <= 16; e++) assert.equal(Math.floor((e + 3) / 4), lineCost(e))
  assert.deepEqual([K.door, K.window, K.chimney], [0, 1, 2])
  has(`(v_k = ${K.door} and (v_e ->> 3)::int <> 0)`)
  has(`jsonb_array_length(b -> 'pieces') > ${LIMITS.pieces}`)
  has(`public.json_bytes(b) > ${LIMITS.bytes}`)
  has(`return v_sugar <= ${LIMITS.sugar} and v_doors <= ${LIMITS.doors} and v_windows <= ${LIMITS.windows} and v_chimneys <= ${LIMITS.chimneys};`)
})

test('gingerbread_valid takes the shell fields parseShell keeps, in its ranges', () => {
  const m = beta.match(/jsonb_object_keys\(v_s\) key\s+where key not in \(([^)]*)\)/)
  assert.ok(m)
  const keys = [...m[1].matchAll(/'([^']*)'/g)].map((x) => x[1])
  assert.deepEqual([...keys].sort(), Object.keys(parseShell({})).sort())
  assert.deepEqual(textList('jsonb_object_keys(b) key where key not in'), ['v', 'shell', 'pieces', 'name'])
  has(`(select count(*) from jsonb_object_keys(v_s)) <> ${keys.length}`)
  const ranges = [...beta.matchAll(/\('(\w+)', (\d+), (\d+)\)/g)].map((m) => [m[1], Number(m[2]), Number(m[3])] as const)
  assert.equal(ranges.length, 10)
  for (const [key, lo, hi] of ranges) {
    const at = (x: number) => (parseShell({ [key]: x }) as unknown as Record<string, number>)[key]
    assert.equal(at(lo - 1), lo, `${key} below ${lo}`)
    assert.equal(at(hi + 1), hi, `${key} above ${hi}`)
    assert.equal(at(lo), lo)
    assert.equal(at(hi), hi)
  }
  assert.deepEqual(textList("when 'rect' then v_s ->> 'roof' in"), [...RECT_ROOFS])
  assert.deepEqual(textList("when 'round' then v_s ->> 'roof' in"), [...ROUND_ROOFS])
  assert.deepEqual(textList("v_s ->> 'wp' in"), [...WPS])
  assert.deepEqual(textList("v_s ->> 'rp' in"), [...RPS])
  assert.deepEqual(textList("v_s ->> 'ic' in"), [...TRIMS])
  assert.deepEqual(textList("v_s ->> 'board' in"), [...BOARDS])
})

test('save_gingerbread checks names with moderation.ts’s patterns, in its order', () => {
  // cleanName: NFKC, each run of spaces one, then trimmed as JavaScript's trim() trims what's left
  has(`normalize(coalesce(p_name, ''), NFKC), '[\\t\\n\\v\\f\\r ]+', ' ', 'g'), U&' \\1680\\2028\\2029\\FEFF')`)
  has(`if char_length(v_name) not between 1 and ${LIMITS.name} then raise exception 'BAD_NAME'; end if;`)
  // each pattern is moderation.ts's source, read the same by Postgres (db.sql's corpus shows it behaves the same)
  const link = beta.match(/if v_name ~\* '([^']+)' then\s+raise exception 'NAME_NOT_ALLOWED'/)
  assert.ok(link)
  assert.equal(link[1], LINK.source)
  assert.equal(LINK.flags, 'i')
  const chars = beta.match(/if v_name !~ '((?:[^']|'')+)' or v_name !~ '([^']+)' then raise exception 'BAD_NAME'/)
  assert.ok(chars)
  assert.equal(chars[1].replace(/''/g, "'"), ALLOWED.source)
  assert.equal(chars[2], LETTER.source)
  assert.ok(beta.indexOf(link[0]) < beta.indexOf(chars[0]), 'links before characters, as houseNameProblem')
  // the words: foldName's fold, nameWords' split and runs, termPattern's match, last
  const hex = (c: string) => '\\' + c.codePointAt(0)!.toString(16).toUpperCase().padStart(4, '0')
  has(`translate(normalize(replace(v_name, U&'\\00DF', 'ss'), NFKD)`)
  has(`U&'${[...FOLD_FROM].map(hex).join('')}'`)
  has(`'${FOLD_TO}'`)
  has(`'[^a-z0-9]+') || ''::text loop`)
  has('if char_length(v_tok) between 1 and 2 then')
  const words = beta.indexOf(`'^(' || string_agg(regexp_replace(t.term, '(.)', '\\1+', 'g'), '|' order by t.term) || ')(e?s)?$'`)
  assert.ok(words > beta.indexOf(chars[0]), 'words after characters')
  assert.equal(termPattern('ab').source, '^a+b+(e?s)?$')
})

test('terms.ts holds supabase/seed.sql’s banned_terms', () => {
  const seed = readFileSync(new URL('supabase/seed.sql', root), 'utf8')
  const block = seed.slice(seed.indexOf('insert into public.banned_terms'))
  const terms = [...block.slice(0, block.indexOf(';')).matchAll(/\('([a-z]+)'\)/g)].map((m) => m[1])
  assert.ok(terms.length > 40)
  assert.deepEqual([...BANNED], terms)
})

test('gingerbread_valid’s boxes hold everything keepOnShell keeps, and its lines end where lineEnd says', () => {
  const at = beta.indexOf('v_box := case')
  const stmt = beta.slice(at, beta.indexOf('end;', at))
  const boxes = [...stmt.matchAll(/array\[(-?\d+), (-?\d+), (-?\d+)\]/g)].map((m) => [+m[1], +m[2], +m[3]])
  assert.equal(boxes.length, 6)
  const [board, top, roundWall, roundRoof, wall, roof] = boxes
  const boxOf = (sh: ShellV1, s: number) =>
    s === 0 ? board : s === 9 ? top : sh.plan === 'round' ? (s === 1 ? roundWall : roundRoof) : s <= 4 ? wall : roof
  const shells: ShellV1[] = []
  for (const st of [1, 2]) {
    for (const w of [5, 6, 7, 8, 9]) {
      for (const roof of ROUND_ROOFS) for (const b of BOARDS) shells.push(parseShell({ plan: 'round', w, st, roof, board: b }))
      for (const d of [5, 6, 7, 8, 9]) {
        for (const roof of RECT_ROOFS) for (const gf of [0, 1]) for (const b of BOARDS) shells.push(parseShell({ plan: 'rect', w, d, st, roof, gf, board: b }))
      }
    }
  }
  const out: string[] = []
  const check = (sh: ShellV1, s: number, u: number, v: number) => {
    if (surfaceSdf(sh, s, u * UNIT, v * UNIT) <= REMAP_REACH) out.push(`${JSON.stringify(sh)} s${s} (${u}, ${v})`)
  }
  for (const sh of shells) {
    const big = sh.w === 9 && (sh.plan === 'round' || sh.d === 9 || sh.d === 5) && sh.st === 2
    for (let s = 0; s <= 9; s++) {
      if (!surfaceExists(sh, s)) continue
      const [U, V0, V1] = boxOf(sh, s)
      if (big) {
        // the largest shells, every eighth outside the box
        for (let u = -64; u <= 96; u++) for (let v = -64; v <= 96; v++) if (Math.abs(u) > U || v < V0 || v > V1) check(sh, s, u, v)
      } else {
        // the rest, a ring three eighths wide round it
        for (let k = 1; k <= 3; k++) {
          for (let v = V0 - 3; v <= V1 + 3; v++) for (const u of [U + k, -U - k]) check(sh, s, u, v)
          for (let u = -U; u <= U; u++) for (const v of [V0 - k, V1 + k]) check(sh, s, u, v)
        }
      }
    }
  }
  assert.deepEqual(out.slice(0, 5), [], `${out.length} places keepOnShell keeps lie outside gingerbread_valid's boxes`)

  // the far end: 2 eighths a quarter-metre (lineLength), in lineDir's direction, toward -v on the flat faces
  has('v_len := 2 * (v_e ->> 6)::int;')
  for (let e = 1; e <= 16; e++) assert.equal(lineLength(e) / UNIT, 2 * e)
  const dirs = [...beta.matchAll(/v_e[uv] := v_[uv] \+ v_len \* \(array\[([^\]]+)\]\)/g)].map((m) => m[1].split(',').map(Number))
  assert.equal(dirs.length, 2)
  has('* case when v_f in (0, 9) then -1 else 1 end;')
  for (let rot = 0; rot < 8; rot++) {
    const [du, dv] = lineDir(1, rot)
    assert.ok(Math.abs(dirs[0][rot] - du) < 1e-12 && Math.abs(dirs[1][rot] - dv) < 1e-12, `rot ${rot}`)
    const [fu, fv] = lineDir(0, rot)
    assert.ok(Math.abs(dirs[0][rot] - fu) < 1e-12 && Math.abs(-dirs[1][rot] - fv) < 1e-12, `rot ${rot} on the board`)
  }
  // a 9 by 9 house stands on the square board (parseShell makes it so)
  assert.equal(parseShell({ plan: 'rect', w: 9, d: 9, board: 'round' }).board, 'square')
  has(`if not v_round and (v_s ->> 'w')::int = 9 and (v_s ->> 'd')::int = 9 and v_s ->> 'board' = 'round' then return false; end if;`)
})

test('every writer locks and prunes the same way, and the lane turns on the UTC hour', () => {
  for (const f of ['save_gingerbread', 'heart_gingerbread', 'report_gingerbread']) {
    const body = beta.slice(beta.indexOf(`create function public.${f}(`), beta.indexOf('end $$;', beta.indexOf(`create function public.${f}(`)))
    assert.ok(body.includes(`perform pg_advisory_xact_lock(hashtext(current_schema() || '.gingerbread:' || v_uid::text));`), f)
    assert.ok(body.includes(`where user_id = v_uid and (at <= now() - interval '1 day' or (kind = 'heart' and at <= now() - interval '1 minute'));`), f)
    if (f !== 'save_gingerbread') assert.ok(body.includes(`from gingerbread_houses h where h.user_id = p_house for update;`), f)
  }
  has(`md5(h.user_id::text || to_char(now() at time zone 'UTC', 'YYYYMMDDHH24')) as spin`)
})

test('the rate limits and the hiding rule are the local backend’s', () => {
  has(`at > now() - interval '${BAKE_COOLDOWN / 1000} seconds'`)
  has(`kind = 'bake' and at > now() - interval '1 day') >= ${BAKES_PER_DAY}`)
  has(`kind = 'heart' and at > now() - interval '1 minute') >= ${HEART_RATE}`)
  has(`kind = 'report' and at > now() - interval '1 day') >= ${REPORT_RATE}`)
  has(`r.house = v_uid and r.counted) >= ${REPORT_HIDE}`)
  has(`if cardinality(v_reporters) >= ${REPORT_HIDE} then`)
})

test('the live functions are the beta’s, line for line, and reach into public only for the shared objects', () => {
  const bodies = (t: string) =>
    new Map(
      [...t.matchAll(/create function (?:public|live)\.(\w+)\([\s\S]*?\$\$;/g)].map((m) => [
        m[1],
        m[0].replace(/\b(public|live)\./g, '').replace(/search_path = (public|live), pg_temp/, 'search_path = E, pg_temp'),
      ]),
    )
  const a = bodies(beta)
  const b = bodies(live)
  assert.equal(a.size, 8)
  assert.deepEqual([...a.keys()].sort(), [...b.keys()].sort())
  for (const [name, body] of a) assert.equal(b.get(name), body, name)
  // service_role keeps everything in live, as 0003 gives it there
  const tables = [...beta.matchAll(/create table public\.(\w+)/g)].map((m) => m[1])
  for (const t of [...tables, 'gingerbread_hidden_review']) assert.match(live, new RegExp(`grant all on [^;]*\\blive\\.${t}\\b[^;]* to service_role;`), t)
  for (const f of a.keys()) assert.match(live, new RegExp(`grant execute on function [^;]*\\blive\\.${f}\\([^;]* to service_role;`), f)
  const shared = ['profiles', 'json_bytes', 'normalize_handle', 'banned_terms']
  const reach = [...live.matchAll(/\bpublic\.(\w+)/g)].map((m) => m[1]).filter((n) => !shared.includes(n))
  assert.deepEqual(reach, [], 'live names public objects')
  assert.ok(!/\blive\./.test(beta.replace(/^--.*$/gm, '')), 'the beta names live')
})

test('db.sql’s bodies and fit matrix are what format.ts and demo.ts make now', () => {
  const want = [
    ...(['cottage', 'tower', 'chalet', 'blank'] as const).map((n) => [n, serializeHouse(starter(n))]),
    ...SAMPLES.map((s, i) => [`sample ${i + 1}`, serializeHouse(s.body)]),
  ]
  const got = [...db.matchAll(/^ {2}\('([a-z0-9 ]+)', '(\{"v":1.*\})'\)/gm)].map((m) => [m[1], m[2]])
  assert.deepEqual(got, want, `gb_bodies should be:\n${want.map(([n, b]) => `  ('${n}', '${b}')`).join(',\n')}`)

  const fits = [...db.matchAll(/^ {2}\('(\{"plan".*\})', '([01]+)'\)/gm)].map((m) => [m[1], m[2]] as const)
  assert.equal(fits.length, 7)
  const roofs = new Set<string>()
  for (const [shellJson, bits] of fits) {
    const sh = parseShell(JSON.parse(shellJson))
    assert.equal(JSON.stringify(JSON.parse(serializeHouse({ v: 1, shell: sh, pieces: [] })).shell), shellJson)
    let expect = ''
    for (let k = 0; k < KINDS.length; k++) for (let s = 0; s <= 9; s++) expect += kindFits(sh, k, s) ? '1' : '0'
    assert.equal(bits, expect, `fits for ${shellJson}`)
    roofs.add(`${sh.roof}${sh.gf}`)
  }
  assert.deepEqual([...roofs].sort(), ['cone0', 'dome0', 'flat0', 'gable0', 'gable1', 'hip0', 'steep0'])

  const extra = db.match(/v_extra constant text\[\] := array\[([^\]]*)\]/)
  assert.ok(extra)
  assert.deepEqual(
    extra[1].split(',').map((x) => x.trim()),
    EXTRA_MAX.map((m, k) => (m < 0 ? 'null' : isLine(k) ? "'4'" : "'0'")),
  )
})

test('db.sql’s name corpus and its answers are what corpus.ts and moderation.ts make now', () => {
  const ranges = db.match(/v_ranges constant int\[\] := array\[(.*)\];/)
  assert.ok(ranges)
  assert.equal(ranges[1], RANGES.map(([a, b]) => `[${a}, ${b}]`).join(', '))
  const rle = db.match(/v_rle constant text := '([bnx0-9]+)'/)
  assert.ok(rle)
  assert.equal(rle[1], rangeCodes())
  assert.ok(db.includes(`(values\n${corpusRows()}\n  ) x (name, rot, code)`), 'db.sql should hold corpusRows()')
  for (const t of MADE_UP) assert.ok(db.includes(`('${t}')`), t)
})
