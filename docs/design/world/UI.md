# Codemas UI overhaul: Liquid Glass, and one menu at the top right

Codemas is a 3D snowy multiplayer world (React 19 + three.js / react-three-fiber) where players solve a
Codebusters cipher a day from Dec 14 to 25. The 2D UI sits on top of the 3D canvas: a HUD, a map panel, modals,
toasts, sign-in and onboarding screens, a loader.

## What the owner asked for (their words)

1. "overhaul the blocks to be liquid glass type like on my personal website and use a liquid glass look for all
   of the menus instead of this weird blue"
2. "try to keep the stuff that is on the screen minimal and have them like click a menu item in the top right to
   access things rather than having such vibeslop UI elements everywhere"
3. Later, mid-build: "use the same fonts and stuff that i use on my website to make it look better" (see the
   Type, Details and Accent decisions below).
4. Latest: "keep the courier mono that's fine". An earlier version of this brief said to replace Courier Prime
   with JetBrains Mono / SF Mono, and the first round of reviewers read that version: any finding that asks to
   replace Courier Prime is outdated, so decline it. Courier Prime stays the mono everywhere.
5. Latest: days 1–11 are now standalone ("you can do question 2 if you haven't done question 1"), and Day 12 is
   the finale that brings them together. In How to play (`BoardModal` in `src/ui/Modals.tsx`), replace "Days build
   on each other: some answers help you crack the next one." with "Days 1 to 11 stand on their own, so solve them
   in any order. Day 12 brings them all together." Nothing else about the days changes.
6. Latest: scoring changed. The formula is already committed on main and arrives when this branch is merged, so
   don't touch `scoreFor()` in `src/lib/backend.ts` here. The new rule: a solve is worth 1,000 points
   plus a speed bonus of 1,500 at the noon release that drops 1 point a minute and runs out after 25 hours.
   Update the copy that still says "1 less every 3 minutes" / "down to 0 after 50 hours": the question
   window's footer (e.g. "Worth 2,436 points now: 1,000 for solving, plus a bonus that drops a point a
   minute"; once the bonus is gone, "Worth 1,000 points") and the leaderboard's fine print.

Today every surface is a navy panel (`--glass: rgb(12 20 44 / 0.72)`), and the top edge is crowded with chips
(brand + day + countdown, points, online count, Map, Scores, profile), plus a red "Localhost" badge and a long
"Click to explore · W A S D move, mouse to look, E to interact" pill. Screenshots of the current UI, every state:
`<scratch dir>`.

## The reference: the owner's own Liquid Glass

Their site's source is on disk. Read it before designing; port its material faithfully, don't invent a new glass.
- `<the author's site repo>/src/os/os.css`: the material system. `.lg` (tint + blur 28px +
  saturate 180% + inset rims + soft shadow), `.lg-thick`, `.lg-clear`, `.lg-chrome` (thin glass for menu bar
  panels), `.lg-sheen::before` (specular sweep, soft-light), `.lg-lens::after` (the refractive rim ring, made with
  a gradient + mask-composite), radii (`--os-r-panel: 20px`, capsules), `.lg-control` (hover/press fills),
  `.os-menu` / `.os-menu-item` (menus), and how reduced transparency / more contrast collapse glass to solid.
  Light-theme values are the defaults at the top; dark values under `[data-theme="dark"]`.
- `<the author's site repo>/src/os/shell/menubar/ui.tsx`: the anchored glass panel every menu
  bar dropdown uses. `menubar/ControlCenter.tsx`: glass bubbles. `shell/desktop/ContextMenu.tsx`: a menu on glass.
- `<the author's site repo>/src/components/classic/classic.css`, `.classic-bio`: their light
  glass card over a photo (gradient white tint, white hairline border, lit top edge, blur + brightness, a faint
  white halo on dark type for legibility).

## Decisions already made

- **Light, clear Liquid Glass** (the site's light theme): translucent white tint, blur + saturation, lit rims,
  sheen, lens ring, dark text (`rgba(0,0,0,0.88)` / `0.56` / `0.36`). The world is bright snow under an evening
  sky, which is exactly what this glass is designed to sit on. No navy anywhere, including the page background
  (`html, body` show before the canvas paints) and the narrow-screen page.
- **Type: the owner's site fonts, exactly.** Added mid-build at the owner's request ("use the same fonts and
  stuff that i use on my website to make it look better"); this overrides any earlier type choice. The site
  (`<the author's site repo>/index.html`) loads its fonts with one Google Fonts link: Inter
  400/500/600, Newsreader (optical size 6–72; 400/500/600 and italic 400), and JetBrains Mono, which we don't
  use: the owner wants Courier Prime kept as the mono ("keep the courier mono that's fine"). Load Inter and
  Newsreader the same way here: copy the site's two `preconnect` links and its stylesheet link into Codemas's
  `index.html`, minus the JetBrains Mono family. Remove the `@fontsource/inter` imports from `index.css` and the
  Lilita One / M PLUS Rounded imports from `src/main.tsx`; keep the Courier Prime imports (the 3D signs read
  `.woff` files in `public/fonts` directly and are being moved to the site's fonts separately, in the main
  checkout; not your job). Don't `npm install` anything: the worktree's `node_modules` is a symlink to the main
  checkout's, which other agents are using right now. Roles, as on the site:
  - UI text (menu, buttons, toasts, prompt, forms, tables, body copy): the site's `--os-font`,
    `-apple-system, BlinkMacSystemFont, "SF Pro Text", "Inter", system-ui, sans-serif`, with
    `font-feature-settings: "cv11", "ss01", "calt"`, `-webkit-font-smoothing: antialiased` and
    `text-rendering: optimizeLegibility`. Sizes from the site's macOS layer: 13px for menu rows and controls
    (weight 500 where the site's menu bar uses it), 12–13px for secondary text and shortcuts, 14–15px for reading
    text in modals at about 1.5 line height.
  - Titles and editorial moments (modal titles, the landing title and its line, the onboarding heading, the
    solved headline, the cinematic caption): Newsreader with the site's `.display` treatment (`src/index.css`):
    weight 500, letter-spacing −0.02em, `font-variation-settings: "opsz" 72`, `text-wrap: balance`. Newsreader
    italic 400 for a small secondary line where it helps (the site's hover titles are italic at 0.04em). The serif
    is the site's voice: titles only, never controls.
  - Big numbers (points, countdowns): the site's `--os-font-display` (`"SF Pro Display", "Inter"`) with
    `tabular-nums`, light weight and −0.03em tracking at large sizes, like the site's big clock (96px, weight 200).
  - Ciphers, the answer input, the reference sheet, key letters and numbers in tables: Courier Prime stays, as
    the owner asked (`'Courier Prime', ui-monospace, monospace`, `tabular-nums`; the bold cut where ciphertext
    needs weight on glass). The printable sheet keeps it too.
- **Details to copy from the site:**
  - Menus (`os.css` `.os-menu`/`.os-menu-item`, `shell/menubar/Menus.tsx`): panel radius 12px, padding 5px,
    min-width 220px, 13px text; rows padded 4px 10px, radius 7px, line height 1.45, 24px between label and
    shortcut; the highlighted row (hover or keyboard) fills with the accent and its text turns white; shortcuts are
    plain text in the UI font (not mono key caps), 13px, letter-spacing 0.04em, opacity 0.55 (0.85 on the
    highlighted row); disabled rows use the tertiary text colour.
  - Icons: the site uses lucide icons at `strokeWidth` 1.75 (24 grid, round caps and joins). Draw ours in that
    style in `src/ui/icons.tsx`; don't add a dependency.
  - Text sitting on the 3D scene rather than on glass: the classic page's dark `#16181d` with its faint 0.5px
    white halo (`classic.css`, `.classic .hud`), or put it on glass. Small captions like the classic page's links:
    11px, letter-spacing 0.08em, `rgb(22 24 29 / 0.72)`.
  - Links in reading text: the classic underline, a 1px background line at 50% opacity that goes solid on hover
    (`.classic-bio-body a`). Panel motion: the classic easing `cubic-bezier(0.32, 0.72, 0, 1)`.
  - `h1–h4 { text-wrap: balance }`, `p { text-wrap: pretty }`; focus-visible is a 2px solid outline, 3px offset.
- **Accent**: the site's macOS system blue (`--os-accent: #0a84ff`, soft fill `rgba(10, 132, 255, 0.16)`), used
  where the site uses it: the highlighted menu row, the primary button, focus rings, text selection, toggles.
  Where white text sits on a blue fill at UI sizes, use Apple's web button blue `#0071e3` (same hue, 4.7:1 with
  white). This replaces the gold UI accent; festive red, gold and green stay in the 3D world and content, not in
  UI chrome. No rainbow of tinted borders.
- **Leave alone**: the loader (`src/ui/Loading.tsx`: the sunset photo, its layout, the CODEMAS decode in Courier
  caps and its timing; the owner chose it). Also leave everything in the 3D world (signboards, name tags, the
  tree; their fonts are being changed in the main checkout, not here), game logic, the backend, scoring.

## Information architecture: minimal by default

On screen while playing, and nothing else:
- **One menu button, top right** (`data-qa="menu"`, keep this attribute, the screenshot tool clicks it). A single
  small glass capsule or circle, at most ~40px tall: the player's coat-colour dot is a nice identity mark; no row
  of chips, no brand chip, no stats on the edge of the screen.
- **A crosshair** while the mouse is captured (as now).
- **The interaction prompt** when near something (`E  Open the Day 3 present`): a small glass capsule.
- **"Click to play"** only while the mouse is free and nothing is open: a small, quiet glass capsule. The key
  list moves into the menu and the how-to modal.
- **Toasts**: transient, small glass capsules, top centre.
- The cinematic caption (text only, as now).

Everything else moves into the menu, which opens from the button as an anchored glass panel (like a macOS menu
bar dropdown or Control Center, on the site's material):
- status at the top: `Day 3 of 12`, the live countdown to the next day, your points and solved count, how many
  people are online;
- Map (M), Leaderboard (L), How to play and controls (opens the board modal), Reference sheet (the PDF, new tab),
  Your codebuster (opens the profile modal), Sound (only if `SOUND_ENABLED`), Sign out;
- a quiet footnote line in local test mode (`backend.mode === 'local'`), replacing the red Localhost badge.

Behaviour: opens on click, closes on Escape, on choosing an item and on a click outside; while the mouse is free
and nothing else is open, Escape toggles it (Escape while playing already frees the mouse); M and L keep working;
role="menu" semantics with arrow-key navigation and visible focus; the panel grows from the button
(transform-origin top right), springy and quick, instant under `prefers-reduced-motion`. A click outside the menu
must not also start play: the first click closes it. Read `src/App.tsx` (keyboard + pointer lock) and
`src/ui/Hud.tsx` (`requestPlay`) and keep pointer lock working.

Every other surface goes on glass: modals (present, question, leaderboard, board, profile) as glass windows
(thicker tint for long reading, a neutral light scrim behind instead of the navy one), the map side panel and the
map's place labels (`src/world/MapView.tsx`, markup and classes only), toasts, the prompt, sign-in (`Landing`),
onboarding (the profile form), and the narrow-screen page (put it on the loader photo with a glass card). Inside
windows keep content readable: the cipher on a light inset, the present's note can stay a paper card, the
leaderboard with hairline rows and a sticky header that isn't navy. Drop decoration that doesn't carry
information: eyebrow labels over every title, tinted borders, all-caps labels, middle-dot meta strings, emoji
where a word would do (the leaderboard badges can stay).

## Where you work, and the rules

- Work only in the git worktree `<your worktree>` (branch `perf-pass`).
  Its dev server is already running at http://localhost:5200 with hot reload; don't start or stop servers.
- Never touch the main checkout `<repo>`: other agents are building
  the 3D world there right now. Never run a bare `cd` into either directory. Use absolute paths, `git -C <dir>`,
  and subshells: `(cd <your worktree> && npx tsc -p tsconfig.app.json)`.
- In scope: `src/index.css`, `src/ui/*.tsx`, `src/App.tsx` (keys for the menu), `src/world/MapView.tsx` (label
  markup/classes), `index.html` (fonts), and `src/lib/store.ts` only if menu state truly must live there.
- Type-check with the command above (it must pass for every file you touch). Don't run `npm run build` or `tsc -b`.
- See your work: `node <your worktree>/scripts/ui-shot.mjs --out <dir>`
  photographs every state (hud, playing, prompt, toast, menu, map, leaderboard, board, profile, present,
  question, solved, cinematic, landing, onboarding, loading, desktop-only) as PNGs in ~60 s; `--states menu,map`
  for a few; `--size 1100x760` for a small laptop; `--js "<expr>"` for a custom state (`useGame` is the store).
  Look at every image you produce. At most 2 of these browsers run at once; it waits for a slot.
- Commit in the worktree as you finish coherent steps (for example: glass material and tokens; one menu replaces
  the HUD chips; modals and panels on glass; sign-in, onboarding and the narrow-screen page), staging only files
  you changed, with plain imperative messages. Never add a Co-Authored-By line or any AI attribution. Never
  push, never touch main.

## The bar

It should look like it shipped with macOS 26: calm, legible, one memorable material, almost nothing on screen
until you ask for it. Text on glass must read over the brightest snow and the darkest pines (check the toast and
prompt over both). Respect `prefers-reduced-transparency`, `prefers-contrast: more` and
`prefers-reduced-motion`. No console errors.
