/**
 * The words of public.banned_terms as supabase/seed.sql fills it, which save_gingerbread checks house names against.
 * moderation.ts reads them the same way, so the name sheet refuses what the server would. ROT13, so this file doesn't
 * spell them out; tests/gingerbread/sql.test.ts checks they match the seed. Words an admin adds later are only the
 * server's, and a name with one of them is refused at Bake (NAME_NOT_ALLOWED).
 */
const ROT13 =
  'shpx shx spx fuvg ovgpu phag qvpx chffl cravf intvan cbea frkl fyhg juber avtt avtn snttbg sntt ' +
  'ergneq encvfg anmv uvgyre urvy xvxr puvax genaal qlxr jnax gjng obyybpx nffubyr wvmm qvyqb ubeal ' +
  'zbyrfg crqbcuvyr cnrqb xvyylbhefrys xlf jrgonpx ornare tbbx xxx arteb obbo gvgf frzra'

const rot13 = (s: string) => s.replace(/[a-z]/g, (c) => String.fromCharCode(((c.charCodeAt(0) - 84) % 26) + 97))

export const BANNED: readonly string[] = ROT13.split(' ').map(rot13)
