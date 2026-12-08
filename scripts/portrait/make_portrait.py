#!/usr/bin/env python3
"""Codemas constellation portrait: turn a photo into a JSON of stars and lines.

The photo never enters a repo. Only the star JSON does, and it holds no image data: star
coordinates, brightness, reveal zooms, line indices and a few numbers. Everything that shows
the photo stays in ~/codemas-portrait/:
  - an image with photo pixels (the debug render, --preview with PHOTO) is written only inside
    ~/codemas-portrait/ (checked by inode, so no other spelling of a path gets past it) and never
    inside a git checkout; anywhere else the script exits before it opens the photo;
  - the photo itself is refused if it sits inside a git checkout;
  - --preview lays the photo under the chart only when PHOTO is passed;
  - the photo frame (crop and face origin in photo pixels) goes to a small private file,
    ~/codemas-portrait/out/<json name>.frame.json, not into the JSON;
  - scripts/portrait/.gitignore keeps everything in this folder except the script out of git.

Python 3 with Pillow 12 and numpy 2, nothing else.

Usage
-----
  python3 scripts/portrait/make_portrait.py [PHOTO] [--out src/features/skyview/portrait.json]
          [--debug ~/codemas-portrait/out/portrait.png] [--style stipple|lines]
          [--stars 360] [--extra 540] [--seed 7] [--ink 0] [--line-b B] [--rim-cap 0.8]
          [--max-kb 16] [--budget gzip|raw] [--min-stars 900]
          [--eye-left X,Y] [--eye-right X,Y] [--mouth X,Y] [--chin X,Y] [--crown X,Y]
          [--crop X,Y,W,H] [--no-bg] [--name TEXT] [--subtitle TEXT] [--wink R|L]
          [--glasses 8 x X,Y] [--eye-loops 12 x X,Y] [--brow-left X,Y,...] [--brow-right X,Y,...]
          [--hairline X,Y,...] [--jaw-left X,Y,...] [--jaw-right X,Y,...]
  python3 scripts/portrait/make_portrait.py --placeholder
          [--out src/features/skyview/portrait.placeholder.json] [--debug ~/codemas-portrait/out/placeholder.png]
  python3 scripts/portrait/make_portrait.py --preview src/features/skyview/portrait.json
          [--debug ~/codemas-portrait/out/preview.png] [PHOTO [--frame FRAME_JSON]]    # after hand edits

  PHOTO      photo mode: default ~/codemas-portrait/input.jpg (keep it outside every repo).
             --preview: no default; pass it to lay the photo under the chart (the debug path must
             then be inside ~/codemas-portrait/). Without it the preview holds star data only and
             may be written anywhere.
  --out      default src/features/skyview/portrait.json (portrait.placeholder.json with --placeholder).
  --debug    default ~/codemas-portrait/out/portrait.png (portrait-lines.png for --style lines,
             placeholder.png for --placeholder, preview.png for --preview).
  --frame    --preview only: the frame file to line the photo up with (default
             ~/codemas-portrait/out/<json name>.frame.json, written by the photo run).
  --style    stipple (default): a stippled likeness, the lines faint; 360 naked-eye + 540 telescope stars.
             lines: constellation lines over sparser stars; 220 naked-eye + 680 telescope stars.
             --stars/--extra override either style's counts.
  --stars    naked-eye stars (visible at 1x). Line and eye stars are always naked-eye and count toward it.
  --extra    telescope-only stars, revealed with zoom 1.6-6 by brightness rank.
  --ink      0 to 1 (default 0: the spec's formulas). How strongly dark areas outside the skin (hair,
             brows, glasses frames) draw stars, the way ink draws on paper (steps 8 and 11). With the
             spec's tone-positive brightness a lit cheek outshines dark hair; 0.7 makes dark hair and
             frames read as shapes made of stars, 0.35 keeps more stars on the face.
  --line-b   line stars are at least this bright (default 0.85 for stipple, 0.9 for lines), so the
             features lead the stars-only phase of the reveal.
  --rim-cap  free stars outside the silhouette eroded by MinFilter(9) are at most this bright
             (default 0.8, 0 = off): the rim's detail is hair against the background, not the face.
  --max-kb   JSON budget in KB of 1000 bytes (default 16, 0 = no limit), counted --budget gzip
             (default: gzip -9 size, as the lazy chunk's budget is counted and as the design's
             "6 KB gzipped" estimate reads) or raw. The float format costs about 24 raw bytes a star
             (900 stars are about 22 KB raw, 6.5 KB gzipped). Over budget, telescope-only stars are
             thinned evenly across their brightness ranks (never naked-eye, line or eye stars), so
             every part of the face keeps some telescope stars; raw 16 KB keeps about 670.
  --min-stars
             the check's minimum star count (default 900, the design's). With --budget raw
             --max-kb 16 pass --min-stars 600, or the check fails (on purpose).
  --seed     makes the run deterministic (default 7).
  Anchors    photo pixels of the original image (after EXIF rotation). Left and right are image left
             and right (the viewer's), not the subject's. Any flag overrides detection.
  --crop     X,Y,W,H in photo pixels; otherwise auto-crop to the silhouette's head and shoulders.
  --no-bg    skip the border-colour silhouette (step 2) for busy backgrounds; the user then supplies
             --crop. The silhouette becomes a head-and-shoulders envelope built from the anchors
             (an ellipse from crown to chin plus a neck and shoulder fan), so no stars land on the
             background. It needs good --crown and --chin anchors and loses the exact hair outline.
             Try a tight --crop without it first: the border colour often separates the head even
             from a city background, and keeps the real hair shape.
  --name, --subtitle
             the caption. Only what the owner gives: with no name the JSON carries "" and the game
             shows no caption at all.
  --glasses  optional eighth line group "glasses": two lens quadrilaterals in photo pixels, image-left
             lens first, each as four corners in order outer-top, inner-top, inner-bottom, outer-bottom.
             They become one 9-segment polyline (left lens, bridge, right lens), drawn after the
             mouth. It also keeps the brows off the frames (step 7). Leave it out and the glasses
             are left to the stippling.
  Measured polylines (photo pixels; each skips the snap and keeps its shape, step 12):
  --eye-loops  both eye loops, image-left eye first, 6 points each in loop order: outer corner,
             upper-lid outer, upper-lid inner, inner corner, lower-lid inner, lower-lid outer.
             Use it when the eyes sit behind glasses, where the snap is unreliable.
  --brow-left, --brow-right
             2-5 points along a brow (either end first).
  --hairline 3-8 points from image left to right (up to 7 segments).
  --jaw-left, --jaw-right
             1-4 points from a jaw half's top down toward the chin (the chin anchor ends it). Use it
             where the silhouette edge runs round an ear instead of the cheek.
  --wink     which eye winks (image R or L, default R).

Pipeline (photo)
----------------
  1. Load: EXIF transpose, crop (--crop or auto with a 6% margin), resize to 512 px tall.
  2. Silhouette: median colour of the outer 4% ring, RGB distance, Otsu, MinFilter(5) then
     MaxFilter(7), flood-fill the background from the border; the rest (holes filled) is the subject.
  3. Face region: YCbCr skin rule (Cb 77-127, Cr 133-173) inside the silhouette, the largest blob in
     the top 70%, the neck cut where the width falls below 70% of its maximum below the widest row.
  4. Anchors: eyes from a difference-of-Gaussians darkness band 30-55% down the face box (brow band
     excluded) with the IOD check 0.30-0.55 of the face width (template eyes and a warning
     otherwise); mouth as the darkest band 65-85% down; chin at the bottom of the skin blob on the
     midline; crown at the top of the silhouette above it. CLI flags override.
  5-6. Template in IOD units, fitted by an anisotropic similarity (x scale from the IOD, y scale by
     least squares on eye-to-mouth 1.18 and eye-to-chin 1.80, rotation from the eye line, translation
     at the eye midpoint). The vertical scale is then corrected piecewise so the template's crown,
     mouth and chin land on their anchors (the identity for a face with the template's proportions),
     and the mouth group is centred on the mouth anchor.
  7. Snap: each template contour is densified (a vertex every 0.035 face units) and each vertex
     moves along its normal within a window, all offsets chosen together by dynamic programming
     (edge strength against the change in offset between neighbours), so one stray edge cannot pull
     a single vertex off the contour. Edges and windows (in % of the face height) per feature:
       jaw       5%, per vertex: the silhouette edge, the skin-mask edge and the luminance edge, each
                 scored only where it falls off outward; silhouette and skin weigh most on the
                 cheeks, the shadow under the jaw near the chin (where the skin runs on into the
                 neck). The chin anchor is pinned.
       crown     12%: the silhouette's top edge. The crown anchor is pinned.
       hairline  10%: the top edge of the skin mask (opened 5 px, so loose strands drop out) or the
                 broad edge of dark hair above a bright forehead (luminance blurred 3 px).
       brows     3%: a dark ridge about as thick as a brow (blur 5 minus blur 2), so thin glasses
                 frames respond less; with --glasses there is no ridge from 8 photo px above each
                 lens's top edge down.
       eyes      1.5%: the luminance gradient (Sobel after blur 1.5), each vertex on its own. A loop
                 whose lids close to under 40% of the template's opening falls back to the template.
       nose      3%: the gradient for the bridge; small dark spots (blur 3 minus blur 1) for the
                 nostrils.
       mouth     the corners follow the dark lip line from the mouth anchor both ways until it fades;
                 the lip points are re-spaced between them at the template's heights and snap to
                 the gradient within 1.5%.
     Snapped contours are smoothed three times (pinned points kept) before step 12 simplifies them.
     A measured polyline (--eye-loops, --brow-*, --hairline, --jaw-*) replaces its snapped one.
  8. Tone T: luminance stretched between its 2nd and 98th percentiles. Detail D:
     |DoG(1.2, 3.5)| + 0.6 |grad L|, over its 99th percentile, gamma 0.7.
     With --ink k > 0 (dark = 1 - T, skin = the skin mask blurred 2 px) the density uses
     E = (1 - 0.4k) D + 0.6k dark^2 (1 - 0.6 skin) in place of D, and the brightness weight is
     (0.55 - 0.15k) Tk + (0.45 + 0.15k) D with Tk = (1 - k) T + k dark (1 - 0.5 skin).
  9. Density rho = silhouette * (0.12 + 0.88 D) * (0.75 + 0.5 faceOval); below the chin x0.35,
     fading to 0 at y = -1.3; nothing above the crown.
 10. Stippling: weighted Lloyd relaxation (Secord) on a 256-row grid, N = stars + extra, sampled
     init with jitter, 40 iterations, chunked nearest-point assignment, empty cells reseeded.
 11. Brightness b = 0.55 T + 0.45 D (or the --ink weight) averaged per cell, rank-mapped: top 6% ->
     0.85-1, next 24% -> 0.55-0.85, the rest -> 0.10-0.55. Line stars are then raised to --line-b
     and free stars on the silhouette rim capped at --rim-cap. The brightest --stars are naked-eye;
     the rest get reveal zooms 1.6-6 by rank (log-spaced, one decimal).
 12. Lines: the two eye-centre stars come first (the nearest star within 0.012 face units, else a new
     one; b = 1) and are kept for the wink, so no line vertex uses them. Each line vertex then takes
     the nearest star with b >= 0.5 within 0.03 face units (0.006 for eye loops and measured
     polylines, so they keep their shape), else a star with b 0.7 is inserted there (replacing free
     stars closer than 0.015). A polyline reuses its own star only where its geometry repeats a
     point, and another polyline's only where the two meet (within 0.006), so a brow end cannot
     merge with a hairline end or a frame corner. Line stars are naked-eye. Contours are simplified
     by Douglas-Peucker (tolerance 0.02, greedy insertion) with caps: jaw and crown as two halves
     split at the pinned chin and crown, up to 4 segments each; hairline up to 5 (a measured one
     keeps its points); each brow up to 3; each eye a 6-vertex loop (outer corner, two upper-lid
     stars, inner corner, two lower-lid stars), 12 segments for both; nose bridge up to 3 plus a
     2-segment nostril base; mouth an 8-segment lip loop; glasses 9 when given. Segments are
     ordered by group, then along each polyline.
 13. Normalise: y = +1 at the crown and -1 at the chin (y up); x on the same scale, 0 on the face
     midline; the frame stays image-aligned, so a tilted head stays tilted as in the photo.
     Coordinates to 3 decimals, b to 2. Then the size budget (--max-kb, --budget).
 14. Debug PNG: left, the photo in grey at 40% with stars (white, telescope-only ones dimmer), lines
     (cyan), anchors (magenta crosses) and a 0.25-unit grid. Middle: the sky preview at 1x as the
     blanket sees it (naked-eye stars at game sizes with a soft glow, lines at the game's alpha 0.28,
     ends shortened 0.35 deg, sparse field stars); this is the panel for judging the likeness.
     Right: the same sky with every star (what the telescope adds when zoomed).
  Checks (the run exits 1 if any fails): field order, nNaked, at least --min-stars stars, zr (1, then
  1.6-6 rising), each part sorted by b, ranges, groups and line indices, 40-60 lines in the seven
  groups, at most 10 glasses segments, anchors, the wink (its eye star at b 1), no two naked-eye
  stars closer than 0.006, the size budget, and no image data, file path or photo frame in the JSON.

JSON (field order as written)
-----------------------------
  version 1; name; subtitle; aspect (x spans +-aspect); nNaked; stars [[x, y, b], ...] naked-eye
  first, each part by b descending; zr (reveal zoom per star, 1 for naked-eye); lines [[i, j, group]]
  in drawing order; groups (jaw, crown, hairline, brows, eyes, nose, mouth[, glasses]); anchors
  {eyeL, eyeR, mouth, chin, crown} in face units, image left/right; wink {eye, lid (upper-lid star
  indices), star (eye-centre star), drop (lid drop in face units)}; source {tool, seed, style, and
  ink when above 0}. Lines are hand-editable: edit the indices, then run --preview.

The shipped portrait
--------------------
  portrait.json comes from ~/codemas-portrait/input.jpg with measured anchors, lens corners, eye
  loops, left brow, hairline and left jaw (all checked on contrast-enhanced zooms of the photo):
    python3 scripts/portrait/make_portrait.py ~/codemas-portrait/input.jpg --crop 731,136,367,525 \\
        --eye-left 851,377 --eye-right 979,360 --mouth 937,486 --chin 944,590 --crown 900,142 \\
        --glasses 789,364,899,352,892,418,807,427,1037,326,931,341,946,406,1030,392 \\
        --eye-loops 828,381,840,373,865,371,877,377,865,385,840,385,1000,359,988,352.5,965,353,953,363,965,368,988,367 \\
        --brow-left 812,344,840,334,879,334 \\
        --hairline 797,338,836,279,866,263,886,288,902,259,962,258,1021,311 \\
        --jaw-left 798,418,812,497,850,562,880,581 \\
        --ink 0.7 --stars 420 --seed 7
  Alternatives for the owner, written outside the repo with the same command and:
    lines style  --style lines in place of --stars 420, --out ~/codemas-portrait/out/portrait-lines.json
                 (debug portrait-lines.png)
    more face    --ink 0.35, --out ~/codemas-portrait/out/portrait-ink035.json
                 --debug ~/codemas-portrait/out/portrait-ink035.png
    raw 16 KB    --budget raw --min-stars 600, --out ~/codemas-portrait/out/portrait-raw16.json
                 --debug ~/codemas-portrait/out/portrait-raw16.png (only if 16 KB raw is binding)

Placeholder
-----------
  --placeholder draws a snowman in a top hat with Pillow (round head, the brim is the hairline, the
  hat top the crown, coal brows, coal eyes, a carrot nose, a coal smile, soft radial shading), runs
  the same stippling and builds the lines straight from the drawn geometry. Name "The Snowman",
  subtitle "A placeholder constellation". The game loads it only with ?portrait=placeholder.
"""
from __future__ import annotations

import argparse
import gzip
import json
import math
import sys
import time
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont, ImageOps

VERSION = 1
TOOL = f'make_portrait.py {VERSION}'
REPO = Path(__file__).resolve().parents[2]
PRIVATE = Path.home() / 'codemas-portrait'
DEFAULT_PHOTO = PRIVATE / 'input.jpg'
DEFAULT_OUT = REPO / 'src' / 'features' / 'skyview' / 'portrait.json'
DEFAULT_PLACEHOLDER_OUT = REPO / 'src' / 'features' / 'skyview' / 'portrait.placeholder.json'
DEFAULT_DEBUG = {
    'stipple': PRIVATE / 'out' / 'portrait.png',
    'lines': PRIVATE / 'out' / 'portrait-lines.png',
    'placeholder': PRIVATE / 'out' / 'placeholder.png',
    'preview': PRIVATE / 'out' / 'preview.png',
}


def frame_path(json_path):
    """Where the photo frame of a portrait JSON is kept: outside the repo, next to the renders."""
    return PRIVATE / 'out' / f'{Path(json_path).stem}.frame.json'

MIN_STARS = 900                  # the design's minimum star count (skyview.md 3.8 and check())
ATTACH_R = 0.03                  # step 12: a line vertex takes a star within this, face units
ATTACH_R_FINE = 0.006            # ... for eye loops and measured polylines, which must keep their shape
LINE_B = {'stipple': 0.85, 'lines': 0.9}   # line stars are at least this bright
RIM_CAP = 0.8                    # free stars on the silhouette rim are at most this bright
WORK_H = 512                     # working height of the crop, px
GRID_H = 256                     # stippling grid rows
LLOYD_ITERS = 40
CHUNK = 4096                     # pixels per assignment chunk
GROUPS = ['jaw', 'crown', 'hairline', 'brows', 'eyes', 'nose', 'mouth']
GLASSES = 'glasses'
STYLE_COUNTS = {'stipple': (360, 540), 'lines': (220, 680)}
SPAN_DEG = 44.0                  # PORTRAIT_SPAN_DEG: crown to chin, 2 face units
DEG_PER_UNIT = SPAN_DEG / 2.0
Y_MIN = -1.3                     # shoulders fade out here
LUMA = np.array([0.299, 0.587, 0.114])

# Template, IOD units from the eye midpoint, y down.
T_CROWN_Y, T_MOUTH_Y, T_CHIN_Y = -1.90, 1.18, 1.80
T_JAW = [(-1.10, 0.30), (-1.00, 1.10), (-0.60, 1.65), (0.0, 1.80), (0.60, 1.65), (1.00, 1.10), (1.10, 0.30)]
T_CROWN = [(-1.10, -0.60), (-0.90, -1.60), (0.0, -1.90), (0.90, -1.60), (1.10, -0.60)]
T_HAIRLINE = [(-1.00, -0.60), (0.0, -1.10), (1.00, -0.60)]
T_NOSE_BRIDGE = [(0.0, 0.15), (0.0, 0.78)]
T_NOSE_BASE = [(-0.25, 0.85), (0.0, 0.78), (0.25, 0.85)]
T_MOUTH = [(-0.40, 1.18), (-0.20, 1.12), (0.0, 1.10), (0.20, 1.12),
           (0.40, 1.18), (0.20, 1.27), (0.0, 1.30), (-0.20, 1.27)]


def t_brow(sgn):
    return [(sgn * 0.25, -0.32), (sgn * 0.55, -0.40), (sgn * 0.85, -0.30)]


def t_eye(sgn):
    """Closed eye loop around (sgn*0.5, 0): outer corner, two upper-lid points, inner corner,
    two lower-lid points. sgn = +1 is the image-right eye (outer corner toward +x)."""
    c = sgn * 0.5
    return [(c + sgn * 0.19, 0.010), (c + sgn * 0.07, -0.055), (c - sgn * 0.07, -0.055),
            (c - sgn * 0.19, 0.015), (c - sgn * 0.07, 0.045), (c + sgn * 0.07, 0.045)]


EYE_UPPER = (1, 2)               # indices of the upper-lid stars in an eye loop
EYE_LOWER = (5, 4)               # lower-lid stars under them (same order)

# --------------------------------------------------------------------------- helpers


def parse_xy(s):
    try:
        x, y = (float(v) for v in s.split(','))
    except ValueError:
        raise argparse.ArgumentTypeError(f'expected X,Y in photo pixels, got {s!r}')
    return (x, y)


def parse_rect(s):
    try:
        v = [float(t) for t in s.split(',')]
    except ValueError:
        v = []
    if len(v) != 4 or v[2] <= 0 or v[3] <= 0:
        raise argparse.ArgumentTypeError(f'expected X,Y,W,H in photo pixels, got {s!r}')
    return tuple(int(round(t)) for t in v)


def parse_glasses(s):
    try:
        v = [float(t) for t in s.replace('/', ',').replace(';', ',').split(',')]
    except ValueError:
        v = []
    if len(v) != 16:
        raise argparse.ArgumentTypeError('expected 16 numbers: two lenses x 4 corners x (X,Y)')
    return np.array(v, dtype=np.float64).reshape(2, 4, 2)


def parse_points(s, lo=2, hi=12):
    try:
        v = [float(t) for t in s.replace(';', ',').split(',')]
    except ValueError:
        v = []
    if len(v) % 2 or not lo <= len(v) // 2 <= hi:
        raise argparse.ArgumentTypeError(f'expected {lo}-{hi} X,Y points in photo pixels, got {s!r}')
    return np.array(v, dtype=np.float64).reshape(-1, 2)


def parse_eye_loops(s):
    p = parse_points(s, 12, 12)
    return p.reshape(2, 6, 2)


# --------------------------------------------------------------------------- privacy guards


def git_checkout(path):
    """The nearest folder at or above path that holds a .git entry (a folder in a checkout, a
    file in a worktree), or None. Asked of the filesystem itself, so a differently cased or
    symlinked spelling of a checkout path is still caught."""
    p = Path(path).expanduser().resolve()
    for a in (p, *p.parents):
        if (a / '.git').exists():
            return a
    return None


def under_private(path):
    """True when path resolves to somewhere inside ~/codemas-portrait, compared by inode."""
    if not PRIVATE.is_dir():
        return False
    p = Path(path).expanduser().resolve()
    return any(a.exists() and a.samefile(PRIVATE) for a in (p, *p.parents))


def check_photo_debug(dbg):
    """An image that holds photo pixels may only be written inside ~/codemas-portrait/ and never
    inside a git checkout (an allow-list, not a deny-list)."""
    PRIVATE.mkdir(exist_ok=True)
    if not under_private(dbg):
        sys.exit(f'refusing to write a debug image with photo pixels outside ~/codemas-portrait/: {dbg}')
    g = git_checkout(dbg)
    if g is not None:
        sys.exit(f'refusing to write a debug image with photo pixels inside a git checkout ({g}): {dbg}')


def check_photo_input(photo):
    g = git_checkout(photo)
    if g is not None:
        sys.exit(f'the photo is inside a git checkout ({g}). Move it out of every repo, '
                 'for example to ~/codemas-portrait/input.jpg, so it can never be committed.')


def smoothstep(e0, e1, x):
    t = np.clip((np.asarray(x, dtype=np.float64) - e0) / (e1 - e0), 0.0, 1.0)
    return t * t * (3.0 - 2.0 * t)


def gauss_kernel(sigma):
    r = max(1, int(math.ceil(3.0 * sigma)))
    x = np.arange(-r, r + 1, dtype=np.float64)
    k = np.exp(-0.5 * (x / sigma) ** 2)
    return k / k.sum()


def gaussian(img, sigma):
    """Separable Gaussian blur (reflect padding)."""
    img = np.asarray(img, dtype=np.float64)
    if sigma <= 0:
        return img.copy()
    k = gauss_kernel(sigma)
    r = len(k) // 2
    h, w = img.shape
    p = np.pad(img, ((0, 0), (r, r)), mode='reflect')
    tmp = np.zeros((h, w))
    for i, kv in enumerate(k):
        tmp += kv * p[:, i:i + w]
    p = np.pad(tmp, ((r, r), (0, 0)), mode='reflect')
    out = np.zeros((h, w))
    for i, kv in enumerate(k):
        out += kv * p[i:i + h, :]
    return out


def sobel(img):
    p = np.pad(np.asarray(img, dtype=np.float64), 1, mode='edge')
    gx = (p[:-2, 2:] + 2 * p[1:-1, 2:] + p[2:, 2:] - p[:-2, :-2] - 2 * p[1:-1, :-2] - p[2:, :-2]) / 8.0
    gy = (p[2:, :-2] + 2 * p[2:, 1:-1] + p[2:, 2:] - p[:-2, :-2] - 2 * p[:-2, 1:-1] - p[:-2, 2:]) / 8.0
    return gx, gy


def otsu(values, bins=256):
    v = np.asarray(values, dtype=np.float64).ravel()
    hist, edges = np.histogram(v, bins=bins)
    p = hist / max(1, hist.sum())
    mids = 0.5 * (edges[:-1] + edges[1:])
    w0 = np.cumsum(p)
    w1 = 1.0 - w0
    m0 = np.cumsum(p * mids)
    with np.errstate(divide='ignore', invalid='ignore'):
        sb = (m0[-1] * w0 - m0) ** 2 / (w0 * w1)
    sb[~np.isfinite(sb)] = 0
    return float(mids[int(np.argmax(sb))])


def smooth1d(v, sigma):
    v = np.asarray(v, dtype=np.float64)
    if sigma <= 0.3:
        return v.copy()
    k = gauss_kernel(sigma)
    r = len(k) // 2
    return np.convolve(np.pad(v, r, mode='edge'), k, mode='valid')


def components(mask):
    """4-connected labelling: each pixel gets the flat index of its component's root, or h*w."""
    h, w = mask.shape
    n = h * w
    lab = np.where(mask, np.arange(n).reshape(h, w), n)
    while True:
        p = np.pad(lab, 1, constant_values=n)
        m = np.minimum(np.minimum(p[1:-1, 1:-1], p[:-2, 1:-1]),
                       np.minimum(np.minimum(p[2:, 1:-1], p[1:-1, :-2]), p[1:-1, 2:]))
        m = np.where(mask, m, n)
        for _ in range(4):                       # pointer jumping
            flat = np.append(m.ravel(), n)
            m = np.where(mask, flat[m], n)
        if np.array_equal(m, lab):
            return lab
        lab = m


def largest_component(mask):
    if not mask.any():
        return mask.copy()
    lab = components(mask)
    vals = lab[mask]
    roots, counts = np.unique(vals, return_counts=True)
    return lab == roots[int(np.argmax(counts))]


def bbox(mask):
    ys, xs = np.nonzero(mask)
    if len(xs) == 0:
        return None
    return (float(xs.min()), float(ys.min()), float(xs.max() + 1), float(ys.max() + 1))


def bilinear(img, pts):
    """Sample img (pixel centres at +0.5) at continuous (x, y) points."""
    h, w = img.shape
    pts = np.atleast_2d(pts)
    x = np.clip(pts[:, 0] - 0.5, 0, w - 1.0001)
    y = np.clip(pts[:, 1] - 0.5, 0, h - 1.0001)
    x0 = np.floor(x).astype(int)
    y0 = np.floor(y).astype(int)
    fx, fy = x - x0, y - y0
    return (img[y0, x0] * (1 - fx) * (1 - fy) + img[y0, x0 + 1] * fx * (1 - fy)
            + img[y0 + 1, x0] * (1 - fx) * fy + img[y0 + 1, x0 + 1] * fx * fy)


def to_f(img_arr, size):
    """Area-resample a float array to size=(w, h)."""
    im = Image.fromarray(np.asarray(img_arr, dtype=np.float32), 'F')
    return np.asarray(im.resize(size, Image.BOX), dtype=np.float64)


def norm99(a, mask=None):
    v = a[mask] if mask is not None and mask.any() else a.ravel()
    p = np.percentile(v, 99) if v.size else 1.0
    return np.clip(a / max(p, 1e-9), 0.0, 1.0)


# --------------------------------------------------------------------------- image analysis


def silhouette(img):
    """Step 2: subject mask from the border colour (holes filled)."""
    a = np.asarray(img.convert('RGB'), dtype=np.float64)
    h, w = a.shape[:2]
    rh, rw = max(1, round(0.04 * h)), max(1, round(0.04 * w))
    ring = np.concatenate([a[:rh].reshape(-1, 3), a[-rh:].reshape(-1, 3),
                           a[rh:-rh, :rw].reshape(-1, 3), a[rh:-rh, -rw:].reshape(-1, 3)])
    med = np.median(ring, axis=0)
    dist = np.sqrt(((a - med) ** 2).sum(axis=2))
    t = otsu(dist)
    m = Image.fromarray(((dist > t) * 255).astype(np.uint8), 'L')
    m = m.filter(ImageFilter.MinFilter(5)).filter(ImageFilter.MaxFilter(7))
    pad = Image.new('L', (w + 2, h + 2), 0)
    pad.paste(m, (1, 1))
    ImageDraw.floodfill(pad, (0, 0), 128)
    return np.asarray(pad)[1:-1, 1:-1] != 128


def skin_mask(img):
    ycc = np.asarray(img.convert('YCbCr'), dtype=np.int16)
    cb, cr = ycc[..., 1], ycc[..., 2]
    return (cb >= 77) & (cb <= 127) & (cr >= 133) & (cr <= 173)


def face_blob(skin, sil):
    """Step 3: the largest skin blob in the top 70%, the neck cut off."""
    h, w = skin.shape
    m = skin & sil
    m[int(0.7 * h):] = False
    blob = largest_component(m)
    if blob.sum() < 30:
        return blob
    rows = np.zeros(h)
    for r in range(h):
        xs = np.nonzero(blob[r])[0]
        if len(xs):
            rows[r] = xs[-1] - xs[0] + 1
    r_max = int(np.argmax(rows))
    for r in range(r_max, h):
        if rows[r] < 0.7 * rows[r_max]:
            blob[r:] = False
            break
    return blob


def detect_anchors(L, sil, blob, box):
    """Step 4: eyes, mouth, chin and crown in working pixels (image left/right)."""
    h, w = L.shape
    x0, y0, x1, y1 = box
    fw, fh = max(8.0, x1 - x0), max(8.0, y1 - y0)
    xm = 0.5 * (x0 + x1)
    dark = -(gaussian(L, 1.0) - gaussian(L, 3.0))
    cols = slice(int(x0 + 0.1 * fw), max(int(x0 + 0.1 * fw) + 1, int(x1 - 0.1 * fw)))
    prof = smooth1d(dark[:, cols].mean(axis=1), max(1.0, 0.015 * fh))
    ra, rb = int(y0 + 0.30 * fh), int(y0 + 0.55 * fh)
    ra, rb = max(1, ra), min(h - 1, max(ra + 3, rb))
    band = prof[ra:rb]
    peaks = [i for i in range(1, len(band) - 1) if band[i] >= band[i - 1] and band[i] >= band[i + 1]]
    peaks.sort(key=lambda i: -band[i])
    if peaks:
        p0 = peaks[0]
        lower = [p for p in peaks[1:] if p > p0 + 0.06 * fh and band[p] > 0.6 * band[p0]]
        eye_row = ra + (lower[0] if lower else p0)       # the brow band sits above the eyes
    else:
        eye_row = 0.5 * (ra + rb)
    r0, r1 = int(max(0, eye_row - 0.04 * fh)), int(min(h, eye_row + 0.04 * fh + 1))
    colp = smooth1d(dark[r0:r1].mean(axis=0), max(1.0, 0.02 * fw))
    lo, mid_i, hi = int(max(0, x0)), int(xm), int(min(w, x1))
    warnings = []
    if mid_i - lo > 2 and hi - mid_i > 2:
        exl = lo + int(np.argmax(colp[lo:mid_i]))
        exr = mid_i + int(np.argmax(colp[mid_i:hi]))
        iod = exr - exl
    else:
        iod = -1
    if 0.30 * fw <= iod <= 0.55 * fw:
        eye_l, eye_r = (exl + 0.5, eye_row), (exr + 0.5, eye_row)
    else:
        warnings.append(f'eye detection failed (IOD {iod:.0f} px, face width {fw:.0f} px); '
                        'using template eye positions: pass --eye-left/--eye-right')
        eye_l, eye_r = (x0 + 0.30 * fw, y0 + 0.42 * fh), (x0 + 0.70 * fw, y0 + 0.42 * fh)
    emx = 0.5 * (eye_l[0] + eye_r[0])
    ma, mb = int(y0 + 0.65 * fh), int(min(h - 1, y0 + 0.85 * fh))
    cs = slice(int(max(0, emx - 0.15 * fw)), int(min(w, emx + 0.15 * fw)))
    if mb > ma + 2:
        mp = smooth1d(dark[ma:mb, cs].mean(axis=1), max(1.0, 0.01 * fh))
        mouth = (emx, ma + int(np.argmax(mp)) + 0.5)
    else:
        mouth = (emx, y0 + 0.75 * fh)
    col = int(np.clip(emx, 0, w - 1))
    ys = np.nonzero(blob[:, col])[0]
    chin = (emx, float(ys.max() + 1) if len(ys) else y1)
    ys = np.nonzero(sil[:, col])[0]
    crown = (emx, float(ys.min()) if len(ys) else 0.0)
    return {'eyeL': eye_l, 'eyeR': eye_r, 'mouth': mouth, 'chin': chin, 'crown': crown}, warnings


def envelope(anchors, shape):
    """--no-bg silhouette: a head ellipse from crown to chin plus a neck and shoulder fan."""
    h, w = shape
    crown, chin = np.array(anchors['crown']), np.array(anchors['chin'])
    el, er = np.array(anchors['eyeL']), np.array(anchors['eyeR'])
    ex = (er - el) / max(1e-6, np.linalg.norm(er - el))
    ey = np.array([-ex[1], ex[0]])
    c = 0.5 * (crown + chin)
    half = 0.5 * abs(float(np.dot(chin - crown, ey)))
    yy, xx = np.mgrid[0:h, 0:w].astype(np.float64) + 0.5
    du = (xx - c[0]) * ex[0] + (yy - c[1]) * ex[1]
    dv = (xx - c[0]) * ey[0] + (yy - c[1]) * ey[1]
    head = (du / (0.78 * half)) ** 2 + (dv / (1.02 * half)) ** 2 <= 1.0
    t = (yy - chin[1]) / max(1.0, half)                    # 0 at the chin, 0.3 at y = -1.3
    neck = (t > -0.45) & (np.abs(xx - chin[0]) <= half * (0.42 + 1.4 * np.clip(t, 0, None)))
    return head | neck


# --------------------------------------------------------------------------- geometry


class FaceFrame:
    """Template (IOD units, y down) to working pixels: the spec's anisotropic similarity, then a
    piecewise vertical correction through the crown, mouth and chin anchors."""

    def __init__(self, a):
        self.el, self.er = np.array(a['eyeL'], float), np.array(a['eyeR'], float)
        self.mid = 0.5 * (self.el + self.er)
        d = self.er - self.el
        self.iod = float(np.linalg.norm(d))
        self.ex = d / max(self.iod, 1e-6)
        self.ey = np.array([-self.ex[1], self.ex[0]])           # image down, perpendicular
        self.angle = math.degrees(math.atan2(d[1], d[0]))
        along = lambda p: float(np.dot(np.array(p, float) - self.mid, self.ey))
        self.dm, self.dc, self.dcr = along(a['mouth']), along(a['chin']), along(a['crown'])
        self.sx = self.iod
        self.sy = (T_MOUTH_Y * self.dm + T_CHIN_Y * self.dc) / (T_MOUTH_Y ** 2 + T_CHIN_Y ** 2)
        kv = [T_CROWN_Y, 0.0, T_MOUTH_Y, T_CHIN_Y]
        kp = [self.dcr, 0.0, self.dm, self.dc]
        if not (kp[0] < kp[1] < kp[2] < kp[3]):
            print('warning: anchors out of order along the face axis; using the least-squares fit only')
            kp = [self.sy * v for v in kv]
        self.kv, self.kp = kv, kp

    def vmap(self, v):
        v = np.asarray(v, dtype=np.float64)
        kv, kp = self.kv, self.kp
        out = np.interp(v, kv, kp)
        out = np.where(v < kv[0], kp[0] + (v - kv[0]) * self.sy, out)
        out = np.where(v > kv[-1], kp[-1] + (v - kv[-1]) * self.sy, out)
        return out

    def px(self, pts):
        pts = np.atleast_2d(np.asarray(pts, dtype=np.float64))
        u = pts[:, 0] * self.sx
        v = self.vmap(pts[:, 1])
        return self.mid + u[:, None] * self.ex + v[:, None] * self.ey


def densify(pts, step, closed=False):
    pts = np.asarray(pts, dtype=np.float64)
    seq = np.vstack([pts, pts[:1]]) if closed else pts
    out, keep = [seq[0]], [0]
    for a, b in zip(seq[:-1], seq[1:]):
        n = max(1, int(math.ceil(np.linalg.norm(b - a) / step)))
        for k in range(1, n + 1):
            out.append(a + (b - a) * k / n)
        keep.append(len(out) - 1)
    out = np.array(out)
    if closed:
        out, keep = out[:-1], keep[:-1]
    return out, keep


def normals(pts, closed=False):
    n = len(pts)
    out = np.zeros_like(pts)
    for i in range(n):
        a = pts[i - 1] if (i > 0 or closed) else pts[i]
        b = pts[(i + 1) % n] if (i < n - 1 or closed) else pts[i]
        t = b - a
        ln = np.linalg.norm(t)
        out[i] = (0.0, 0.0) if ln < 1e-9 else (-t[1] / ln, t[0] / ln)
    return out


def edge_score(terms, samples, n):
    """Score at sample points for a vertex with normal n. terms: a 2-D map (magnitude), or a list
    of ('mag', map, weight) and ('dir', gx, gy, sign, weight); a directional term scores
    max(0, sign * grad . n), with normals on the polyline's right in image coordinates (outward
    for the jaw, toward the forehead for the hairline). The best term wins."""
    if isinstance(terms, np.ndarray):
        return bilinear(terms, samples)
    best = np.zeros(len(samples))
    for t in terms:
        if t[0] == 'mag':
            v = t[2] * bilinear(t[1], samples)
        else:
            _, gx, gy, sign, wt = t
            v = wt * np.clip(sign * (bilinear(gx, samples) * n[0] + bilinear(gy, samples) * n[1]), 0, None)
        best = np.maximum(best, v)
    return best


def snap(pts, score, radius, closed=False, fixed=(), smooth=True, lam=0.12):
    """Step 7: move each vertex along its normal to the strongest edge within +-radius px.
    Contours (smooth=True) choose all offsets together by dynamic programming, trading edge
    strength against a change in offset between neighbours (lam per px of offset per px of
    spacing), so one stray edge cannot pull a single vertex off the contour."""
    pts = np.asarray(pts, dtype=np.float64)
    n = len(pts)
    nrm = normals(pts, closed)
    m = max(3, int(2 * radius / 0.5) + 1) | 1
    ts = np.linspace(-radius, radius, m)
    pen = 1.0 - 0.35 * np.abs(ts) / max(radius, 1e-6)
    S = np.zeros((n, m))
    per_vertex = isinstance(score, list) and len(score) == n and isinstance(score[0], (list, np.ndarray))
    for i in range(n):
        if i in fixed or not nrm[i].any():
            S[i] = -1e9
            S[i, m // 2] = 0.0
            continue
        sc = score[i] if per_vertex else score
        S[i] = edge_score(sc, pts[i] + ts[:, None] * nrm[i], nrm[i]) * pen
    if not smooth or n < 3:
        off = ts[np.argmax(S, axis=1)]
        return pts + off[:, None] * nrm
    gap = np.linalg.norm(np.diff(pts, axis=0), axis=1)
    acc = S[0].copy()
    back = np.zeros((n, m), dtype=np.int64)
    for i in range(1, n):
        trans = -lam * np.abs(ts[:, None] - ts[None, :]) / max(gap[i - 1], 1.0)
        cand = acc[:, None] + trans
        back[i] = np.argmax(cand, axis=0)
        acc = cand[back[i], np.arange(m)] + S[i]
    k = int(np.argmax(acc))
    path = [k]
    for i in range(n - 1, 0, -1):
        k = int(back[i][k])
        path.append(k)
    off = ts[np.array(path[::-1])]
    return pts + off[:, None] * nrm


def trace_lip(dark, mouth, ex, iod):
    """Follow the dark lip line from the mouth anchor both ways, along the eye-line direction,
    re-centring on the darkest pixel within +-3 px at every step, and stop where it fades below
    30% of its strength near the centre (or after 0.75 IOD). Returns the two corners (image left,
    image right) or None when there is no clear line."""
    ey = np.array([-ex[1], ex[0]])
    offs = np.arange(-3.0, 3.01, 0.5)
    ends = []
    for sgn in (-1.0, 1.0):
        p = np.array(mouth, dtype=np.float64)
        vals, pts = [], []
        for _ in range(int(0.75 * iod)):
            p = p + sgn * ex
            cand = p + offs[:, None] * ey
            v = bilinear(dark, cand)
            k = int(np.argmax(v))
            p = cand[k]
            vals.append(float(v[k]))
            pts.append(p.copy())
        vals = np.array(vals)
        ref = float(np.median(vals[:max(3, int(0.12 * iod))]))
        if ref <= 0.05:
            return None
        sm = smooth1d(vals, 1.5)
        below = np.nonzero(sm < 0.30 * ref)[0]
        stop = int(below[0]) if len(below) else len(vals)
        if stop < int(0.25 * iod):
            return None
        ends.append(pts[max(0, stop - 1)])
    return ends[0], ends[1]


def seg_dist(p, a, b):
    ab = b - a
    ln2 = float(np.dot(ab, ab))
    if ln2 < 1e-12:
        return np.linalg.norm(p - a, axis=-1)
    t = np.clip(((p - a) @ ab) / ln2, 0.0, 1.0)
    return np.linalg.norm(p - (a + t[:, None] * ab), axis=-1)


def dp_keep(pts, tol, kmax, kmin=3):
    """Douglas-Peucker by greedy insertion: add the farthest point until within tol (at least kmin
    vertices) or kmax vertices are kept. Returns kept indices in order."""
    n = len(pts)
    if n <= 2:
        return list(range(n))
    keep = [0, n - 1]
    kmin = min(kmin, n)
    while len(keep) < min(kmax, n):
        best, best_i = -1.0, None
        ks = sorted(keep)
        for a, b in zip(ks[:-1], ks[1:]):
            if b - a < 2:
                continue
            d = seg_dist(pts[a + 1:b], pts[a], pts[b])
            j = int(np.argmax(d))
            if d[j] > best:
                best, best_i = float(d[j]), a + 1 + j
        if best_i is None or (best <= tol and len(keep) >= kmin):
            break
        keep.append(best_i)
    return sorted(keep)


# --------------------------------------------------------------------------- stippling


def lloyd(rho, n, rng, iters=LLOYD_ITERS):
    """Step 10: weighted Lloyd relaxation on the grid. Returns points (grid px) and the final
    cell label of every grid pixel with rho > 0."""
    gh, gw = rho.shape
    ys, xs = np.mgrid[0:gh, 0:gw]
    w = rho.ravel()
    live = w > 0
    px = (xs.ravel()[live] + 0.5).astype(np.float32)
    py = (ys.ravel()[live] + 0.5).astype(np.float32)
    wl = w[live].astype(np.float64)
    prob = wl / wl.sum()
    pick = rng.choice(len(wl), size=n, replace=len(wl) < n, p=prob)
    q = np.stack([px[pick], py[pick]], axis=1).astype(np.float64)
    q += rng.uniform(-0.5, 0.5, size=q.shape)
    hi = np.nonzero(wl >= np.quantile(wl, 0.8))[0]

    def assign(q):
        qx = q[:, 0].astype(np.float32)[None, :]
        qy = q[:, 1].astype(np.float32)[None, :]
        lab = np.empty(len(px), dtype=np.int64)
        for s in range(0, len(px), CHUNK):
            dx = px[s:s + CHUNK, None] - qx
            dy = py[s:s + CHUNK, None] - qy
            lab[s:s + CHUNK] = np.argmin(dx * dx + dy * dy, axis=1)
        return lab

    for _ in range(iters):
        lab = assign(q)
        ws = np.bincount(lab, weights=wl, minlength=n)
        cx = np.bincount(lab, weights=wl * px, minlength=n)
        cy = np.bincount(lab, weights=wl * py, minlength=n)
        ok = ws > 0
        q[ok, 0] = cx[ok] / ws[ok]
        q[ok, 1] = cy[ok] / ws[ok]
        empty = np.nonzero(~ok)[0]
        if len(empty):
            r = rng.choice(hi, size=len(empty))
            q[empty, 0] = px[r] + rng.uniform(-0.5, 0.5, len(empty))
            q[empty, 1] = py[r] + rng.uniform(-0.5, 0.5, len(empty))
    lab = assign(q)
    full = np.full(gh * gw, -1, dtype=np.int64)
    full[np.nonzero(live)[0]] = lab
    return q, full.reshape(gh, gw)


def rank_map(n):
    """Step 11: brightness for ranks 0 (brightest) .. n-1."""
    q = np.arange(n) / max(1, n - 1)
    return np.where(q < 0.06, 1.0 - 0.15 * q / 0.06,
                    np.where(q < 0.30, 0.85 - 0.30 * (q - 0.06) / 0.24,
                             0.55 - 0.45 * (q - 0.30) / 0.70))


def detail_tone(L, mask):
    """Step 8: tone T and detail D at working resolution."""
    v = L[mask] if mask.any() else L.ravel()
    p2, p98 = np.percentile(v, 2), np.percentile(v, 98)
    T = np.clip((L - p2) / max(p98 - p2, 1e-6), 0.0, 1.0)
    gx, gy = sobel(L)
    D = np.abs(gaussian(L, 1.2) - gaussian(L, 3.5)) + 0.6 * np.hypot(gx, gy)
    D = norm99(D, mask) ** 0.7
    return T, D


def stipple(canvas, n_total, rng, ink=0.0):
    """Steps 8-11 on a canvas: returns star positions (face units) and raw brightness.
    ink 0 is the spec (density from detail D, brightness 0.55 T + 0.45 D). ink k > 0 lets dark
    non-skin areas (hair, brows, frames) draw stars the way ink draws on paper:
    density detail E = (1 - 0.4k) D + 0.6k dark^2 (1 - 0.6 skin), brightness
    (0.55 - 0.15k) Tk + (0.45 + 0.15k) D with Tk = (1 - k) T + k dark (1 - 0.5 skin), dark = 1 - T."""
    h, w = canvas.L.shape
    gh = GRID_H
    gw = max(8, int(round(GRID_H * w / h)))
    T, D = detail_tone(canvas.L, canvas.sil)
    if ink > 0:
        S = gaussian(canvas.skin.astype(np.float64), 2.0)
        dark = 1.0 - T
        E = np.clip((1.0 - 0.4 * ink) * D + 0.6 * ink * dark ** 2 * (1.0 - 0.6 * S), 0.0, 1.0)
        Tk = (1.0 - ink) * T + ink * dark * (1.0 - 0.5 * S)
        Bw = (0.55 - 0.15 * ink) * Tk + (0.45 + 0.15 * ink) * D
    else:
        E, Bw = D, 0.55 * T + 0.45 * D
    Dg, Bg = to_f(E, (gw, gh)), to_f(Bw, (gw, gh))
    silg = to_f(canvas.sil.astype(np.float64), (gw, gh))
    ovalg = to_f(canvas.oval, (gw, gh))
    ys, xs = np.mgrid[0:gh, 0:gw].astype(np.float64)
    wx, wy = (xs + 0.5) * w / gw, (ys + 0.5) * h / gh
    fx, fy = canvas.to_face(wx, wy)
    k = smoothstep(-1.03, -0.97, fy)                  # 1 above the chin, a short blend at it
    below = k + (1.0 - k) * 0.35 * smoothstep(Y_MIN, -1.0, fy)
    rho = silg * (0.12 + 0.88 * Dg) * (0.75 + 0.5 * ovalg) * below
    rho[(fy > 1.0) | (fy < Y_MIN) | (np.abs(fx) > canvas.aspect)] = 0.0
    q, lab = lloyd(rho, n_total, rng)
    B = Bg
    cnt = np.bincount(lab[lab >= 0], minlength=n_total)
    sb = np.bincount(lab[lab >= 0], weights=B[lab >= 0], minlength=n_total)
    braw = np.where(cnt > 0, sb / np.maximum(cnt, 1), 0.0)
    sx, sy = canvas.to_face(q[:, 0] * w / gw, q[:, 1] * h / gh)
    pos = np.stack([sx, sy], axis=1)
    pos[:, 0] = np.clip(pos[:, 0], -canvas.aspect, canvas.aspect)
    pos[:, 1] = np.clip(pos[:, 1], Y_MIN, 1.0)
    return pos, braw


# --------------------------------------------------------------------------- assembly


class Canvas:
    """Everything the stippler and the assembler need, in working pixels and face units."""

    def __init__(self, img, sil, cx, cy, s, aspect):
        self.img = img
        a = np.asarray(img.convert('RGB'), dtype=np.float64) / 255.0
        self.L = a @ LUMA
        self.sil = sil
        self.skin = np.zeros(sil.shape, bool)
        self.cx, self.cy, self.s, self.aspect = cx, cy, s, aspect
        self.oval = np.ones(self.L.shape)
        self.polys = []          # (group, points in face units (k, 2), closed)
        self.anchors = {}        # face units
        self.eye_centres = {}    # 'L'/'R' -> face units
        self.eye_loops = {}      # 'L'/'R' -> index into polys
        self.frame = None        # photo frame for the debug underlay

    def to_face(self, x, y):
        return (np.asarray(x) - self.cx) / self.s, (self.cy - np.asarray(y)) / self.s

    def face_pts(self, pts):
        pts = np.atleast_2d(pts)
        fx, fy = self.to_face(pts[:, 0], pts[:, 1])
        return np.stack([fx, fy], axis=1)


def inner_mask(sil):
    """The silhouette eroded by MinFilter(9): everything but its outer 4 working px."""
    er = Image.fromarray(sil.astype(np.uint8) * 255).filter(ImageFilter.MinFilter(9))
    return np.asarray(er) > 127


def assemble(canvas, pos, braw, n_naked, n_extra, style, seed, name, subtitle, wink_eye, groups,
             line_b=0.85, rim_cap=RIM_CAP):
    n = len(pos)
    order = np.argsort(-braw, kind='stable')
    b = np.empty(n)
    b[order] = rank_map(n)
    pos = [tuple(p) for p in pos]
    b = list(b)
    alive = [True] * n
    locked = [False] * n

    reserved = set()             # eye-centre stars: never shared with a line vertex

    def nearest(p, radius, bmin, avoid=()):
        P = np.array(pos)
        d = np.hypot(P[:, 0] - p[0], P[:, 1] - p[1])
        ok = (d <= radius) & (np.array(b) >= bmin) & np.array(alive)
        for k in reserved | set(avoid):
            ok[k] = False
        if not ok.any():
            return None
        return int(np.argmin(np.where(ok, d, np.inf)))

    def insert(p, bv):
        P = np.array(pos)
        d = np.hypot(P[:, 0] - p[0], P[:, 1] - p[1])
        for k in np.nonzero((d < 0.015) & np.array(alive) & ~np.array(locked))[0]:
            alive[k] = False
        pos.append((float(p[0]), float(p[1])))
        b.append(bv)
        alive.append(True)
        locked.append(True)
        return len(pos) - 1

    def attach(p, radius=ATTACH_R, bmin=0.5, bnew=0.7, avoid=()):
        i = nearest(p, radius, bmin, avoid)
        if i is None:
            i = insert(p, bnew)
        locked[i] = True
        return i

    eye_star = {}
    for e, c in canvas.eye_centres.items():
        i = attach(c, radius=0.012, bmin=0.0, bnew=1.0)
        b[i] = 1.0
        eye_star[e] = i
        reserved.add(i)
    chains = []
    used = set()                 # stars already on a polyline
    for g, pts, closed, rad in canvas.polys:
        idx = []
        rads = np.broadcast_to(np.asarray(rad, dtype=np.float64), (len(pts),))   # per polyline or per vertex
        for p, r in zip(pts, rads):
            # a vertex may reuse its own polyline's stars only where the geometry repeats a point,
            # and another polyline's only where the two meet (within the fine radius), so a brow
            # end cannot merge with a nearby hairline or frame corner
            same = [k for k, q in zip(idx, pts) if np.hypot(*(np.asarray(q) - p)) < 1e-6]
            if same:
                idx.append(same[0])
                continue
            foreign = used - set(idx)
            meet = nearest(p, ATTACH_R_FINE, 0.0, avoid=set(range(len(pos))) - foreign) if foreign else None
            idx.append(meet if meet is not None else attach(p, radius=float(r), avoid=set(idx) | foreign))
        used |= set(idx)
        chains.append((g, idx, closed))
    line_stars = sorted({i for _, idx, _ in chains for i in idx} | set(eye_star.values()))
    for i in line_stars:                  # the features lead the stars-only phase of the reveal
        b[i] = max(b[i], line_b)
    if rim_cap > 0:
        # the rim's detail is the contrast of hair against the background, not the face: free
        # stars outside the eroded silhouette are capped (a cap, so the outline itself stays)
        inner = inner_mask(canvas.sil)
        h, w = inner.shape
        ls = set(line_stars)
        for i in range(len(pos)):
            if i in ls:
                continue
            xw = int(math.floor(canvas.cx + pos[i][0] * canvas.s))
            yw = int(math.floor(canvas.cy - pos[i][1] * canvas.s))
            if not (0 <= yw < h and 0 <= xw < w and inner[yw, xw]):
                b[i] = min(b[i], rim_cap)
    segs, seen = [], set()
    for gi, gname in enumerate(groups):
        for g, idx, closed in chains:
            if g != gname:
                continue
            seq = idx + [idx[0]] if closed else idx
            for i, j in zip(seq[:-1], seq[1:]):
                key = (min(i, j), max(i, j))
                if i == j or key in seen:
                    continue
                seen.add(key)
                segs.append((i, j, gi))
    # naked-eye set: line and eye stars, then the brightest others, n_naked in all
    live = [i for i in range(len(pos)) if alive[i]]
    line_set = set(line_stars)
    others = sorted((i for i in live if i not in line_set), key=lambda i: -b[i])
    k = max(0, n_naked - len(line_stars))
    naked = set(line_stars) | set(others[:k])
    extra = [i for i in others[k:]]
    naked_l = sorted(naked, key=lambda i: (-b[i], i))
    extra_l = sorted(extra, key=lambda i: (-b[i], i))
    final = naked_l + extra_l
    remap = {old: new for new, old in enumerate(final)}
    stars = [[pos[i][0], pos[i][1], b[i]] for i in final]
    lines = [[remap[i], remap[j], g] for i, j, g in segs]
    wink = None
    if wink_eye in canvas.eye_loops and wink_eye in eye_star:
        g, idx, closed = chains[canvas.eye_loops[wink_eye]]
        up = [idx[k] for k in EYE_UPPER]
        lo = [idx[k] for k in EYE_LOWER]
        drop = float(np.mean([pos[u][1] - pos[l][1] for u, l in zip(up, lo)]))
        wink = {'eye': wink_eye, 'lid': [remap[i] for i in up], 'star': remap[eye_star[wink_eye]],
                'drop': max(0.0, drop)}
    data = {
        'version': VERSION,
        'name': name,
        'subtitle': subtitle,
        'aspect': canvas.aspect,
        'nNaked': len(naked_l),
        'stars': stars,
        'zr': zr_for(len(naked_l), len(extra_l)),
        'lines': lines,
        'groups': list(groups),
        'anchors': {k: list(canvas.anchors[k]) for k in ('eyeL', 'eyeR', 'mouth', 'chin', 'crown')},
    }
    if wink:
        data['wink'] = wink
    data['source'] = {'tool': TOOL, 'seed': seed, 'style': style}
    return data


def zr_for(n_naked, n_extra):
    if n_extra <= 0:
        return [1.0] * n_naked
    t = np.arange(n_extra) / max(1, n_extra - 1)
    z = 1.6 * (6.0 / 1.6) ** t
    return [1.0] * n_naked + [float(v) for v in z]


# --------------------------------------------------------------------------- JSON


def num(v, nd):
    s = f'{v:.{nd}f}'
    if '.' in s:
        s = s.rstrip('0').rstrip('.')
    return '0' if s in ('-0', '') else s


def encode(data):
    """Compact, valid JSON: one top-level key per line, stars wrapped, lines one row per group."""
    out = ['{']
    out.append(f'"version":{data["version"]},')
    out.append(f'"name":{json.dumps(data["name"], ensure_ascii=False)},')
    out.append(f'"subtitle":{json.dumps(data["subtitle"], ensure_ascii=False)},')
    out.append(f'"aspect":{num(data["aspect"], 3)},')
    out.append(f'"nNaked":{data["nNaked"]},')
    st = [f'[{num(x, 3)},{num(y, 3)},{num(b, 2)}]' for x, y, b in data['stars']]
    rows = [','.join(st[i:i + 12]) for i in range(0, len(st), 12)]
    out.append('"stars":[\n' + ',\n'.join(rows) + '],')
    out.append('"zr":[' + ','.join(num(z, 1) for z in data['zr']) + '],')
    by_g = {}
    for i, j, g in data['lines']:
        by_g.setdefault(g, []).append(f'[{i},{j},{g}]')
    out.append('"lines":[\n' + ',\n'.join(','.join(v) for _, v in sorted(by_g.items())) + '],')
    out.append('"groups":' + json.dumps(data['groups'], separators=(',', ':')) + ',')
    an = ','.join(f'"{k}":[{num(v[0], 3)},{num(v[1], 3)}]' for k, v in data['anchors'].items())
    out.append('"anchors":{' + an + '},')
    if 'wink' in data:
        wk = data['wink']
        out.append('"wink":{"eye":"%s","lid":%s,"star":%d,"drop":%s},' % (
            wk['eye'], json.dumps(wk['lid'], separators=(',', ':')), wk['star'], num(wk['drop'], 3)))
    out.append('"source":' + json.dumps(data['source'], separators=(',', ':')))
    out.append('}')
    return '\n'.join(out) + '\n'


def quantise(data):
    """Round to what the file stores, so checks and previews see the shipped numbers."""
    data['aspect'] = float(num(data['aspect'], 3))
    data['stars'] = [[float(num(x, 3)), float(num(y, 3)), float(num(b, 2))] for x, y, b in data['stars']]
    data['zr'] = [float(num(z, 1)) for z in data['zr']]
    data['anchors'] = {k: [float(num(v[0], 3)), float(num(v[1], 3))] for k, v in data['anchors'].items()}
    if 'wink' in data:
        data['wink']['drop'] = float(num(data['wink']['drop'], 3))
    return data


def size_of(text, budget):
    raw = text.encode('utf-8')
    return len(gzip.compress(raw, 9, mtime=0)) if budget == 'gzip' else len(raw)


def fit_budget(data, max_bytes, budget):
    """Thin the telescope-only stars evenly across their brightness ranks (never the naked-eye,
    line or eye stars) until the encoded JSON fits, so every part of the face keeps some of
    its telescope stars. Returns how many were dropped."""
    if max_bytes <= 0 or size_of(encode(data), budget) <= max_bytes:
        return 0
    nn = data['nNaked']
    naked, tele = data['stars'][:nn], data['stars'][nn:]

    def keep(m):
        idx = np.unique(np.round(np.linspace(0, len(tele) - 1, m)).astype(int)) if m > 0 else []
        d = dict(data)
        d['stars'] = naked + [tele[i] for i in idx]
        d['zr'] = [float(num(z, 1)) for z in zr_for(nn, len(idx))]
        return d

    lo, hi = 0, len(tele)                         # lo always fits (or is 0), hi does not
    while hi - lo > 1:
        mid = (lo + hi) // 2
        if size_of(encode(keep(mid)), budget) <= max_bytes:
            lo = mid
        else:
            hi = mid
    best = keep(lo)
    data['stars'], data['zr'] = best['stars'], best['zr']
    return len(tele) - (len(data['stars']) - nn)


def close_pairs(stars, nn, tol=0.006):
    """Naked-eye star pairs closer than tol face units (a collapsed eye or a doubled vertex)."""
    P = np.array([s[:2] for s in stars[:nn]], dtype=np.float64)
    out = []
    for i in range(len(P) - 1):
        d = np.hypot(P[i + 1:, 0] - P[i, 0], P[i + 1:, 1] - P[i, 1])
        out += [(i, i + 1 + int(j)) for j in np.nonzero(d < tol)[0]]
    return out


def validate(data, text, max_bytes, budget='gzip', min_stars=MIN_STARS):
    """The spec's script checks. Returns a list of problems (empty when all pass)."""
    bad = []
    keys = ['version', 'name', 'subtitle', 'aspect', 'nNaked', 'stars', 'zr', 'lines', 'groups', 'anchors']
    got = list(data.keys())
    exp = keys + (['wink'] if 'wink' in data else []) + ['source']
    if got != exp:
        bad.append(f'field order {got} != {exp}')
    st = data['stars']
    n, nn = len(st), data['nNaked']
    if not 0 < nn <= n:
        bad.append(f'nNaked {nn} of {n}')
    if n < min_stars:
        bad.append(f'{n} stars, fewer than {min_stars} (the design asks for {MIN_STARS} or more)')
    zr = data['zr']
    if len(zr) != n:
        bad.append(f'zr has {len(zr)} entries for {n} stars')
    if any(z != 1 for z in zr[:nn]) or any(not (1.6 <= z <= 6.0) for z in zr[nn:]):
        bad.append('zr: naked-eye must be 1, telescope 1.6-6')
    if any(zr[i] > zr[i + 1] for i in range(nn, n - 1)):
        bad.append('zr not increasing over the telescope stars')
    for part in (st[:nn], st[nn:]):
        if any(part[i][2] < part[i + 1][2] for i in range(len(part) - 1)):
            bad.append('stars not sorted by b within naked/telescope parts')
    asp = data['aspect']
    if any(abs(x) > asp + 1e-9 or not (Y_MIN - 1e-9 <= y <= 1 + 1e-9) or not (0.1 - 1e-9 <= b <= 1 + 1e-9)
           for x, y, b in st):
        bad.append('star outside |x| <= aspect, y in [-1.3, 1], b in [0.1, 1]')
    lines, groups = data['lines'], data['groups']
    if groups[:7] != GROUPS or any(g not in GROUPS + [GLASSES] for g in groups):
        bad.append(f'groups {groups}')
    if any(not (0 <= i < nn and 0 <= j < nn and i != j and 0 <= g < len(groups)) for i, j, g in lines):
        bad.append('a line index is invalid or not a naked-eye star')
    if [g for _, _, g in lines] != sorted(g for _, _, g in lines):
        bad.append('lines not ordered by group')
    core = sum(1 for _, _, g in lines if groups[g] != GLASSES)
    if not 40 <= core <= 60:
        bad.append(f'{core} lines in the seven groups (want 40-60)')
    if {groups[g] for _, _, g in lines} < set(GROUPS):
        bad.append('a group has no lines')
    if GLASSES in groups and sum(1 for _, _, g in lines if groups[g] == GLASSES) > 10:
        bad.append('more than 10 glasses segments')
    an = data['anchors']
    if set(an) != {'eyeL', 'eyeR', 'mouth', 'chin', 'crown'}:
        bad.append('anchors')
    elif not (an['eyeL'][0] < an['eyeR'][0] and abs(an['crown'][1] - 1) < 1e-6 and abs(an['chin'][1] + 1) < 1e-6):
        bad.append('anchors: eyeL left of eyeR, crown y = 1, chin y = -1')
    if 'wink' in data:
        wk = data['wink']
        if wk['eye'] not in ('L', 'R') or not wk['lid'] or any(not 0 <= i < nn for i in wk['lid'] + [wk['star']]) \
                or not 0 < wk['drop'] < 0.3:
            bad.append(f'wink {wk}')
        elif st[wk['star']][2] != 1:
            bad.append('the wink eye star must have b = 1')
    cp = close_pairs(st, nn)
    if cp:
        bad.append(f'naked-eye stars closer than 0.006 face units: {cp[:6]}')
    size = size_of(text, budget)
    if max_bytes > 0 and size > max_bytes:
        bad.append(f'{size} bytes ({budget}) > {max_bytes}')
    if any(k in text for k in ('base64', 'data:image', 'iVBOR', '/9j/', '/Users/', '\\\\', 'codemas-portrait')):
        bad.append('image data or a file path in the JSON')
    if 'frame' in data.get('source', {}):
        bad.append('source.frame belongs in the private frame file, not the JSON')
    return bad


# --------------------------------------------------------------------------- photo


def auto_crop(src):
    sc = WORK_H / src.height
    small = src.resize((max(16, round(src.width * sc)), WORK_H), Image.LANCZOS)
    sil = silhouette(small)
    if not 0.03 < sil.mean() < 0.9:
        print('warning: auto-crop found no clear silhouette; pass --crop (and --no-bg for busy backgrounds)')
        return (0, 0, src.width, src.height)
    blob = face_blob(skin_mask(small), sil)
    bb = bbox(blob) if blob.sum() >= 50 else bbox(sil)
    xm = 0.5 * (bb[0] + bb[2])
    ys = np.nonzero(sil[:, int(np.clip(xm, 0, sil.shape[1] - 1))])[0]
    top = float(ys.min()) if len(ys) else bb[1]
    unit = max(4.0, 0.5 * (bb[3] - top))
    x0, x1 = xm - 0.8 * unit, xm + 0.8 * unit
    y0, y1 = top, bb[3] + 0.3 * unit
    mx, my = 0.06 * (x1 - x0), 0.06 * (y1 - y0)
    x0, x1, y0, y1 = (x0 - mx) / sc, (x1 + mx) / sc, (y0 - my) / sc, (y1 + my) / sc
    x0, y0 = max(0, int(x0)), max(0, int(y0))
    x1, y1 = min(src.width, int(math.ceil(x1))), min(src.height, int(math.ceil(y1)))
    return (x0, y0, x1 - x0, y1 - y0)


def build_photo(args):
    photo = Path(args.photo or DEFAULT_PHOTO).expanduser()
    if not photo.is_file():
        sys.exit(f'photo not found: {photo}')
    check_photo_input(photo)
    src = ImageOps.exif_transpose(Image.open(photo)).convert('RGB')
    if args.crop:
        X, Y, W, H = args.crop
        X, Y = max(0, X), max(0, Y)
        W, H = min(W, src.width - X), min(H, src.height - Y)
    else:
        if args.no_bg:
            sys.exit('--no-bg needs --crop')
        X, Y, W, H = auto_crop(src)
    crop = src.crop((X, Y, X + W, Y + H))
    sc = WORK_H / H
    ww = max(16, int(round(W * sc)))
    img = crop.resize((ww, WORK_H), Image.LANCZOS)
    to_w = lambda p: np.array([(p[0] - X) * sc, (p[1] - Y) * sc])
    a = np.asarray(img, dtype=np.float64) / 255.0
    L = a @ LUMA
    skin = skin_mask(img)
    sil = np.ones(L.shape, bool) if args.no_bg else silhouette(img)
    blob = face_blob(skin, sil)
    box = bbox(blob) or (0.25 * ww, 0.15 * WORK_H, 0.75 * ww, 0.65 * WORK_H)
    det, warns = detect_anchors(L, sil, blob, box)
    cli = {'eyeL': args.eye_left, 'eyeR': args.eye_right, 'mouth': args.mouth, 'chin': args.chin, 'crown': args.crown}
    anchors = {}
    for k, v in cli.items():
        anchors[k] = to_w(v) if v is not None else np.array(det[k], float)
    for wmsg in warns:
        if not (wmsg.startswith('eye') and cli['eyeL'] is not None and cli['eyeR'] is not None):
            print('warning:', wmsg)
    if anchors['eyeL'][0] > anchors['eyeR'][0]:
        sys.exit('--eye-left must be the image-left eye (smaller X) and --eye-right the image-right eye')
    if args.no_bg:
        sil = envelope(anchors, L.shape)
    fr = FaceFrame(anchors)
    cy = 0.5 * (anchors['crown'][1] + anchors['chin'][1])
    s = 0.5 * (anchors['chin'][1] - anchors['crown'][1])
    if s <= 4:
        sys.exit('the chin must be below the crown')
    t = (cy - fr.mid[1]) / fr.ey[1]
    cx = fr.mid[0] + fr.ey[0] * t                     # the face midline at y = 0
    aspect = max(cx, ww - cx) / s
    cv = Canvas(img, sil, cx, cy, s, aspect)
    cv.skin = skin & sil
    # faceOval: a soft ellipse around the fitted face box (template frame)
    hh, wwid = L.shape
    yy, xx = np.mgrid[0:hh, 0:wwid].astype(np.float64) + 0.5
    oc = fr.px([(0.0, 0.35)])[0]
    du = ((xx - oc[0]) * fr.ex[0] + (yy - oc[1]) * fr.ex[1]) / (1.15 * fr.sx)
    v_top, v_bot = float(fr.vmap(-1.10)), float(fr.vmap(T_CHIN_Y))
    dv = ((xx - oc[0]) * fr.ey[0] + (yy - oc[1]) * fr.ey[1]) / (0.55 * (v_bot - v_top) + 1e-6)
    cv.oval = 1.0 - smoothstep(0.85, 1.25, np.hypot(du, dv))
    # score maps for snapping
    lgx, lgy = sobel(gaussian(L, 1.5))
    lmag = np.hypot(lgx, lgy)
    G = norm99(lmag, sil)
    lsc = max(1e-9, float(np.percentile(lmag[sil], 99)) if sil.any() else 1.0)
    sgx, sgy = sobel(gaussian(skin.astype(np.float64), 1.5))
    ssc = max(1e-9, float(np.percentile(np.hypot(sgx, sgy)[sil], 99)) if sil.any() else 1.0)
    hgx, hgy = sobel(gaussian(sil.astype(np.float64), 1.5))
    Gsil = norm99(np.hypot(hgx, hgy))
    hsc = max(1e-9, float(np.percentile(np.hypot(hgx, hgy), 99.5)))
    # jaw: on the sides, skin inside and not skin outside (the silhouette edge where the background
    # shows, the skin edge elsewhere); toward the chin, where the skin runs on into the neck and the
    # neck meets the background further out, the shadow under the jaw
    def jaw_score(p):
        side = float(smoothstep(-0.85, -0.55, (cy - p[1]) / s))    # 1 above the mouth, 0 near the chin
        return [('dir', hgx / hsc, hgy / hsc, -1.0, 0.25 + 0.75 * side),
                ('dir', sgx / ssc, sgy / ssc, -1.0, 0.6 * side),
                ('dir', lgx / lsc, lgy / lsc, -1.0, 1.0 - 0.2 * side)]
    # hairline: the top edge of the skin mask (opened, so loose warm-brown strands drop out), or the
    # broad edge of dark hair above a bright forehead (blur 3 px, so the hair's own texture is ignored)
    sk_open = np.asarray(Image.fromarray((skin & sil).astype(np.uint8) * 255)
                         .filter(ImageFilter.MinFilter(5)).filter(ImageFilter.MaxFilter(5))) > 127
    ogx, ogy = sobel(gaussian(sk_open.astype(np.float64), 2.0))
    osc = max(1e-9, float(np.percentile(np.hypot(ogx, ogy)[sil], 99)) if sil.any() else 1.0)
    bgx, bgy = sobel(gaussian(L, 3.0))
    bsc = max(1e-9, float(np.percentile(np.hypot(bgx, bgy)[sil], 99)) if sil.any() else 1.0)
    hair_score = [('dir', ogx / osc, ogy / osc, 1.0, 1.0), ('dir', bgx / bsc, bgy / bsc, 1.0, 1.0)]
    # brows: a dark ridge about as thick as a brow (thin frame bars respond less); nostrils: small dark spots
    ridge = norm99(np.clip(gaussian(L, 5.0) - gaussian(L, 2.0), 0, None), sil)
    nostril = norm99(np.clip(gaussian(L, 3.0) - gaussian(L, 1.0), 0, None), sil)
    if args.glasses is not None:
        # a brow sits above its lens: no ridge from 8 photo px above each lens's top edge down,
        # so the frame's top bar cannot take the brow
        hh, wwid = L.shape
        yy, xx = np.mgrid[0:hh, 0:wwid].astype(np.float64) + 0.5
        for lens in args.glasses:
            q = np.array([to_w(p) for p in lens])
            (ax, ay), (bx, by) = q[0], q[1]               # outer-top, inner-top
            xl, xr = q[:, 0].min(), q[:, 0].max()
            top = ay + (by - ay) * (xx - ax) / ((bx - ax) or 1e-6)
            ridge[(xx >= xl) & (xx <= xr) & (yy > top - 8.0 * sc)] = 0.0
    face_h = 2.0 * s
    step = 0.035 * s
    tol = 0.02 * s
    fine = ATTACH_R_FINE

    def contour(tpts, score, frac, kmax, closed=False, fixed_t=(), pin=None, lam=0.12):
        base = fr.px(tpts)
        if pin:
            for ti, p in pin.items():
                base[ti] = p
        dense, keep = densify(base, step, closed)
        fixed = {keep[ti] for ti in fixed_t}
        if callable(score):
            score = [score(p) for p in dense]
        snapped = snap(dense, score, frac * face_h, closed, fixed, lam=lam)
        for _ in range(3):                            # round off corners before simplifying
            sm = snapped.copy()
            sm[1:-1] = 0.25 * snapped[:-2] + 0.5 * snapped[1:-1] + 0.25 * snapped[2:]
            for i in fixed:
                sm[i] = snapped[i]
            snapped = sm
        return snapped, keep, fixed

    # jaw: chin pinned; two halves, 4 segments each. A measured half (--jaw-left/--jaw-right, top
    # down to the chin) replaces the snapped one, for an ear the silhouette edge would run round.
    jaw, keep, fixed = contour(T_JAW, jaw_score, 0.05, 9, fixed_t=(3,), pin={3: anchors['chin']}, lam=0.35)
    ci = keep[3]
    halves = []
    for k, (seg, given) in enumerate(((jaw[:ci + 1], args.jaw_left), (jaw[ci:], args.jaw_right))):
        if given is not None:
            mp = np.array([to_w(p) for p in given])
            d2c = np.hypot(*(mp - jaw[ci]).T)
            if d2c[0] < d2c[-1]:
                mp = mp[::-1]                         # top first, toward the chin
            pts, rad = np.vstack([mp, jaw[ci:ci + 1]]), [fine] * len(mp) + [ATTACH_R]
            if k == 1:
                pts, rad = pts[::-1], rad[::-1]       # the right half runs from the chin up
        else:
            pts = seg[dp_keep(seg, tol, 5)]
            rad = [ATTACH_R] * len(pts)
        halves.append((pts, rad))
    (lp, lr), (rp, rr) = halves
    cv.polys.append(('jaw', cv.face_pts(np.vstack([lp, rp[1:]])), False, np.array(lr + rr[1:])))
    crown, keep, _ = contour(T_CROWN, Gsil, 0.12, 7, fixed_t=(2,), pin={2: anchors['crown']})
    ti = keep[2]                                      # the crown anchor stays a vertex
    ck = sorted(set(dp_keep(crown[:ti + 1], tol, 5) + [ti + k for k in dp_keep(crown[ti:], tol, 5)]))
    cv.polys.append(('crown', cv.face_pts(crown[ck]), False, ATTACH_R))
    if args.hairline is not None:                     # measured: kept as given
        hp = np.array([to_w(p) for p in args.hairline])
        if hp[0, 0] > hp[-1, 0]:
            hp = hp[::-1]
        cv.polys.append(('hairline', cv.face_pts(hp), False, fine))
    else:
        hair, keep, _ = contour(T_HAIRLINE, hair_score, 0.10, 6, lam=0.2)
        cv.polys.append(('hairline', cv.face_pts(hair[dp_keep(hair, tol, 6)]), False, ATTACH_R))
    for sgn, given in ((-1, args.brow_left), (1, args.brow_right)):
        if given is not None:                         # measured: kept as given, inner end first
            bp = np.array([to_w(p) for p in given])
            if abs(bp[0, 0] - fr.mid[0]) > abs(bp[-1, 0] - fr.mid[0]):
                bp = bp[::-1]
            cv.polys.append(('brows', cv.face_pts(bp), False, fine))
            continue
        br, keep, _ = contour(t_brow(sgn), ridge, 0.03, 4, lam=0.25)
        cv.polys.append(('brows', cv.face_pts(br[dp_keep(br, tol, 4)]), False, ATTACH_R))
    for sgn, e in ((-1, 'L'), (1, 'R')):
        tl = fr.px(t_eye(sgn))
        if args.eye_loops is not None:                # measured: kept as given
            loop = np.array([to_w(q) for q in args.eye_loops[0 if e == 'L' else 1]])
        else:
            loop = snap(tl, G, 0.015 * face_h, closed=True, smooth=False)
            # a lid pair may not close to under 40% of the template's opening (behind glasses
            # the frame or a reflection can pull both lids onto one edge); keep the template then
            gap = lambda P: min(float(np.dot(P[lo] - P[up], fr.ey)) for up, lo in zip(EYE_UPPER, EYE_LOWER))
            if gap(loop) < 0.4 * gap(tl):
                print(f'warning: the {e} eye loop collapsed when snapped; using the template loop '
                      '(pass --eye-loops)')
                loop = tl
        cv.eye_loops[e] = len(cv.polys)
        cv.polys.append(('eyes', cv.face_pts(loop), True, fine))
        cv.eye_centres[e] = cv.face_pts(anchors['eye' + e])[0]
    nb, keep, _ = contour(T_NOSE_BRIDGE, G, 0.03, 4)
    nb = nb[dp_keep(nb, tol, 4)]
    base = snap(fr.px(T_NOSE_BASE), nostril, 0.03 * face_h, smooth=False)
    base[1] = nb[-1]
    cv.polys.append(('nose', cv.face_pts(nb), False, ATTACH_R))
    cv.polys.append(('nose', cv.face_pts(base), False, ATTACH_R))
    mpts = fr.px(T_MOUTH)
    mpts += anchors['mouth'] - fr.px([(0.0, T_MOUTH_Y)])[0]
    corners = trace_lip(nostril, anchors['mouth'], fr.ex, fr.iod)
    if corners is not None:
        # re-space the lip points between the traced corners, keeping the template's lip heights
        cl, cr = corners
        for k, (u, v) in enumerate(T_MOUTH):
            t = 0.5 + u / 0.80
            mpts[k] = cl + (cr - cl) * t + fr.ey * (fr.vmap(v) - fr.vmap(T_MOUTH_Y))
    mouth = snap(mpts, G, 0.015 * face_h, closed=True, smooth=False)
    if corners is not None:
        mouth[0], mouth[4] = corners
    cv.polys.append(('mouth', cv.face_pts(mouth), True, ATTACH_R))
    groups = list(GROUPS)
    if args.glasses is not None:
        q = args.glasses
        lp, rp = [to_w(p) for p in q[0]], [to_w(p) for p in q[1]]
        # left lens from its inner-top corner round to it, bridge, right lens round to its inner-top
        path = [lp[1], lp[0], lp[3], lp[2], lp[1], rp[1], rp[0], rp[3], rp[2], rp[1]]
        cv.polys.append((GLASSES, cv.face_pts(np.array(path)), False, fine))
        groups.append(GLASSES)
    cv.anchors = {k: tuple(cv.face_pts(anchors[k])[0]) for k in ('eyeL', 'eyeR', 'mouth', 'chin', 'crown')}
    unit = s / sc
    ox, oy = X + cx / sc, Y + cy / sc
    cv.frame = [X, Y, W, H, round(ox, 2), round(oy, 2), round(unit, 2)]
    info = {'crop': (X, Y, W, H), 'anchors_photo': {k: (anchors[k][0] / sc + X, anchors[k][1] / sc + Y) for k in anchors},
            'tilt_deg': fr.angle, 'iod_px': fr.iod / sc, 'unit_px': unit, 'sil_frac': float(sil.mean()),
            'photo': src, 'frame': cv.frame}
    return cv, groups, info


# --------------------------------------------------------------------------- placeholder


SNOW = {
    'head': ((0.0, -0.33), 0.67),
    'body': ((0.0, -2.0), 1.05),
    'hat_body': (-0.36, 0.385, 0.36, 1.0),
    'brim': (-0.58, 0.31, 0.58, 0.385),
    'band': (-0.36, 0.385, 0.36, 0.47),
    'eyes': {'L': (-0.24, -0.12), 'R': (0.24, -0.12)},
    'eye_r': 0.062,
}


def snowman_geometry():
    hc, hr = SNOW['head']
    jaw = [(hc[0] + hr * math.cos(math.radians(a)), hc[1] + hr * math.sin(math.radians(a)))
           for a in np.linspace(188, 352, 9)]
    crown = [(-0.36, 0.385), (-0.36, 0.69), (-0.36, 1.0), (0.0, 1.0), (0.36, 1.0), (0.36, 0.69), (0.36, 0.385)]
    hair = [(x, 0.31 - 0.03 * (1 - (x / 0.58) ** 2)) for x in np.linspace(-0.58, 0.58, 6)]
    brows = [[(-0.38, 0.02), (-0.31, 0.065), (-0.21, 0.075), (-0.13, 0.045)],
             [(0.13, 0.045), (0.21, 0.075), (0.31, 0.065), (0.38, 0.02)]]
    eyes = {}
    for e, (ex, ey) in SNOW['eyes'].items():
        sgn = 1 if e == 'R' else -1
        r = 0.09
        ang = [0, 60, 120, 180, 240, 300]          # outer corner, upper outer, upper inner, inner, ...
        eyes[e] = [(ex + sgn * r * math.cos(math.radians(a)), ey + r * math.sin(math.radians(a))) for a in ang]
    nose = [(-0.02, -0.27), (0.15, -0.30), (0.32, -0.355), (0.15, -0.385), (-0.02, -0.41)]
    mouth = [(0.36 * math.cos(math.radians(a)), -0.28 + 0.36 * math.sin(math.radians(a)))
             for a in np.linspace(-148, -32, 9)]
    return {'jaw': jaw, 'crown': crown, 'hair': hair, 'brows': brows, 'eyes': eyes, 'nose': nose, 'mouth': mouth}


def draw_snowman():
    ss = 3
    s = WORK_H / 2.36
    w = int(round(2 * 0.80 * s))
    cx, cy = w / 2.0, 1.04 * s
    W, H = w * ss, WORK_H * ss
    yy, xx = np.mgrid[0:H, 0:W].astype(np.float64) + 0.5
    fx, fy = (xx / ss - cx) / s, (cy - yy / ss) / s
    rgb = np.empty((H, W, 3))
    rgb[:] = (58, 80, 122)
    sil = np.zeros((H, W), bool)

    def ball(c, r):
        d = np.hypot(fx - c[0], fy - c[1])
        m = d <= r
        hl = np.hypot(fx - (c[0] - 0.38 * r), fy - (c[1] + 0.38 * r)) / (1.7 * r)
        v = 1.0 - 0.38 * np.clip(hl, 0, 1) ** 1.6
        rgb[m] = np.stack([236 * v, 242 * v, 252 * v], -1)[m]
        sil[m] = True

    ball(*SNOW['body'])
    ball(*SNOW['head'])
    img = Image.fromarray(np.clip(rgb, 0, 255).astype(np.uint8))
    d = ImageDraw.Draw(img)
    m = Image.fromarray((sil * 255).astype(np.uint8))
    dm = ImageDraw.Draw(m)
    P = lambda x, y: ((cx + x * s) * ss, (cy - y * s) * ss)

    def rect(r, fill):
        x0, y0, x1, y1 = r
        box = [P(x0, y1), P(x1, y0)]
        d.rectangle(box, fill=fill)
        dm.rectangle(box, fill=255)

    rect(SNOW['hat_body'], (28, 28, 34))
    rect(SNOW['band'], (150, 32, 44))
    rect(SNOW['brim'], (22, 22, 27))
    # a soft highlight down the hat
    x0, y0, x1, y1 = SNOW['hat_body']
    d.rectangle([P(x0 + 0.07, 0.95), P(x0 + 0.13, 0.50)], fill=(48, 48, 58))
    geo = snowman_geometry()
    coal = (24, 24, 28)
    for e, (ex, ey) in SNOW['eyes'].items():
        r = SNOW['eye_r']
        d.ellipse([P(ex - r, ey + r), P(ex + r, ey - r)], fill=coal)
    for br in geo['brows']:
        d.line([P(*p) for p in br], fill=coal, width=int(0.035 * s * ss), joint='curve')
    nose = geo['nose']
    d.polygon([P(*nose[0]), P(*nose[2]), P(*nose[4])], fill=(238, 118, 34))
    d.line([P(0.08, -0.29), P(0.10, -0.36)], fill=(196, 86, 20), width=int(0.012 * s * ss))
    d.line([P(0.18, -0.315), P(0.20, -0.37)], fill=(196, 86, 20), width=int(0.012 * s * ss))
    for p in geo['mouth']:
        r = 0.028
        d.ellipse([P(p[0] - r, p[1] + r), P(p[0] + r, p[1] - r)], fill=coal)
    img = img.resize((w, WORK_H), Image.LANCZOS)
    sil = np.asarray(m.resize((w, WORK_H), Image.BOX)) > 127
    return img, sil, cx, cy, s


def build_placeholder():
    img, sil, cx, cy, s = draw_snowman()
    aspect = max(cx, img.width - cx) / s
    cv = Canvas(img, sil, cx, cy, s, aspect)
    h, w = sil.shape
    yy, xx = np.mgrid[0:h, 0:w].astype(np.float64) + 0.5
    fx, fy = cv.to_face(xx, yy)
    (hx, hy), hr = SNOW['head']
    cv.oval = 1.0 - smoothstep(0.9, 1.3, np.hypot(fx - hx, (fy - hy) * 0.95) / hr)
    geo = snowman_geometry()
    cv.polys.append(('jaw', np.array(geo['jaw']), False, ATTACH_R))
    cv.polys.append(('crown', np.array(geo['crown']), False, ATTACH_R))
    cv.polys.append(('hairline', np.array(geo['hair']), False, ATTACH_R))
    for br in geo['brows']:
        cv.polys.append(('brows', np.array(br), False, ATTACH_R))
    for e in ('L', 'R'):
        cv.eye_loops[e] = len(cv.polys)
        cv.polys.append(('eyes', np.array(geo['eyes'][e]), True, ATTACH_R_FINE))
        cv.eye_centres[e] = np.array(SNOW['eyes'][e])
    cv.polys.append(('nose', np.array(geo['nose']), True, ATTACH_R))
    cv.polys.append(('mouth', np.array(geo['mouth']), False, ATTACH_R))
    cv.anchors = {'eyeL': SNOW['eyes']['L'], 'eyeR': SNOW['eyes']['R'], 'mouth': (0.0, -0.64),
                  'chin': (0.0, -1.0), 'crown': (0.0, 1.0)}
    cv.frame = None
    return cv, list(GROUPS)


# --------------------------------------------------------------------------- debug render

PANEL_PX = 250           # px per face unit: the blanket view at 1x on a 900 px tall screen
RAMP = np.array([[0xca, 0xd7, 0xff], [0xf4, 0xf6, 0xff], [0xff, 0xf4, 0xea], [0xff, 0xe2, 0xb8], [0xff, 0xc2, 0x9a]]) / 255.0
WARM = np.array([0xff, 0xf4, 0xea]) / 255.0
LINE_RGB = np.array([0x8f, 0xf3, 0xff]) / 255.0


def ramp(ci):
    t = np.clip((ci + 0.3) / 2.1, 0, 1) * 4
    i = np.minimum(np.floor(t).astype(int), 3)
    f = (t - i)[..., None]
    return RAMP[i] * (1 - f) + RAMP[i + 1] * f


def font(size):
    try:
        return ImageFont.load_default(size=size)
    except TypeError:
        return ImageFont.load_default()


def splat(acc, x, y, sigma, amp, col):
    h, w, _ = acc.shape
    r = int(math.ceil(3 * sigma)) + 1
    x0, x1 = max(0, int(x) - r), min(w, int(x) + r + 1)
    y0, y1 = max(0, int(y) - r), min(h, int(y) + r + 1)
    if x0 >= x1 or y0 >= y1:
        return
    yy, xx = np.mgrid[y0:y1, x0:x1].astype(np.float64) + 0.5
    g = amp * np.exp(-((xx - x) ** 2 + (yy - y) ** 2) / (2 * sigma * sigma))
    acc[y0:y1, x0:x1] += g[..., None] * col


def draw_line_aa(img, a, b, col, alpha, half=0.75, soft=1.0):
    h, w, _ = img.shape
    x0 = max(0, int(min(a[0], b[0]) - 3))
    x1 = min(w, int(max(a[0], b[0]) + 4))
    y0 = max(0, int(min(a[1], b[1]) - 3))
    y1 = min(h, int(max(a[1], b[1]) + 4))
    if x0 >= x1 or y0 >= y1:
        return
    yy, xx = np.mgrid[y0:y1, x0:x1].astype(np.float64) + 0.5
    p = np.stack([xx.ravel(), yy.ravel()], 1)
    d = seg_dist(p, np.array(a, float), np.array(b, float)).reshape(xx.shape)
    cov = np.clip(half + 0.5 * soft - d, 0, soft) / soft
    k = (alpha * cov)[..., None]
    img[y0:y1, x0:x1] = img[y0:y1, x0:x1] * (1 - k) + col * k


class PanelGeom:
    def __init__(self, aspect):
        self.aspect = aspect
        self.x_min = -aspect - 0.04
        self.y_top, self.y_bot = 1.06, Y_MIN - 0.04
        self.w = int(round((2 * aspect + 0.08) * PANEL_PX))
        self.h = int(round((self.y_top - self.y_bot) * PANEL_PX))

    def p(self, x, y):
        return ((x - self.x_min) * PANEL_PX, (self.y_top - y) * PANEL_PX)


def sky_panel(data, pg, all_stars, seed):
    acc = np.zeros((pg.h, pg.w, 3))
    acc[:] = (0.035, 0.045, 0.085)
    rng = np.random.default_rng(0xC0DE5)
    # sparse field stars at the real naked-eye density, thinned to 25% inside the portrait ellipse
    area = (pg.w / PANEL_PX) * (pg.h / PANEL_PX) * DEG_PER_UNIT ** 2
    nfield = rng.poisson(3200 / 22400.0 * area)
    for _ in range(nfield):
        x = pg.x_min + rng.uniform() * pg.w / PANEL_PX
        y = pg.y_top - rng.uniform() * pg.h / PANEL_PX
        u = rng.uniform(3e-4, 1)
        inside = (x / (0.95 * pg.aspect)) ** 2 + ((y + 0.1) / 1.2) ** 2 < 1
        if inside and rng.uniform() > 0.25:
            continue
        m = 6.5 + math.log10(u) / 0.47
        F = 10 ** (-0.4 * (m - 1))
        inten = min(max(F, 0.04), 3) ** 0.75
        size = 1.0 + 1.8 * min(max(F, 0), 3) ** 0.4
        col = ramp(np.clip(rng.normal(0.6, 0.45), -0.3, 1.8))
        px, py = pg.p(x, y)
        splat(acc, px, py, size / 4.0, inten, col)
    st = data['stars']
    nn = data['nNaked']
    crng = np.random.default_rng(seed + 101)
    cis = np.clip(crng.normal(0.6, 0.45, len(st)), -0.3, 1.8)
    for k, (x, y, b) in enumerate(st):
        if k >= nn and not all_stars:
            break
        inten = 0.35 + 1.9 * b ** 1.2
        size = 1.4 + 3.2 * b ** 1.5
        col = ramp(cis[k]) * 0.9 + WARM * 0.1
        px, py = pg.p(x, y)
        splat(acc, px, py, size / 4.0, inten, col)
        if inten > 0.9:
            splat(acc, px, py, size * 1.6, 0.10 * (inten - 0.9), col)
    img = 1.0 - np.exp(-1.25 * acc)
    short = 0.35 / DEG_PER_UNIT
    for i, j, g in data['lines']:
        a, b = np.array(st[i][:2]), np.array(st[j][:2])
        d = b - a
        ln = float(np.linalg.norm(d))
        if ln <= 2 * short:
            continue
        a2, b2 = a + d * short / ln, b - d * short / ln
        draw_line_aa(img, pg.p(*a2), pg.p(*b2), LINE_RGB, 0.28)
    return Image.fromarray((np.clip(img, 0, 1) * 255).astype(np.uint8))


def chart_panel(data, pg, underlay=None):
    """Left panel: the underlay in grey at 40%, a 0.25-unit grid, stars, lines and anchors."""
    if underlay is not None:
        src, (ox, oy, unit) = underlay
        k = unit / PANEL_PX
        aff = (k, 0, ox + unit * pg.x_min, 0, k, oy - unit * pg.y_top)
        g = src.convert('L').transform((pg.w, pg.h), Image.AFFINE, aff, resample=Image.BILINEAR, fillcolor=0)
        base = g.point(lambda v: int(v * 0.4)).convert('RGB')
    else:
        base = Image.new('RGB', (pg.w, pg.h), (18, 20, 28))
    d = ImageDraw.Draw(base)
    for gx in np.arange(math.ceil(pg.x_min * 4) / 4, -pg.x_min + 1e-9, 0.25):
        c = (70, 70, 80) if abs(gx) > 1e-9 else (95, 95, 110)
        d.line([pg.p(gx, pg.y_top), pg.p(gx, pg.y_bot)], fill=c)
    for gy in np.arange(math.ceil(pg.y_bot * 4) / 4, pg.y_top, 0.25):
        c = (95, 95, 110) if abs(abs(gy) - 1) < 1e-9 or abs(gy) < 1e-9 else (70, 70, 80)
        d.line([pg.p(pg.x_min, gy), pg.p(-pg.x_min, gy)], fill=c)
    st, nn = data['stars'], data['nNaked']
    for i, j, g in data['lines']:
        d.line([pg.p(*st[i][:2]), pg.p(*st[j][:2])], fill=(0, 225, 255), width=1)
    for k, (x, y, b) in enumerate(st):
        px, py = pg.p(x, y)
        r = (0.7 + 2.0 * b) if k < nn else (0.5 + 1.2 * b)
        col = (255, 255, 255) if k < nn else (150, 150, 150)
        d.ellipse([px - r, py - r, px + r, py + r], fill=col)
    for v in data['anchors'].values():
        px, py = pg.p(*v)
        d.line([px - 6, py, px + 6, py], fill=(255, 0, 255), width=2)
        d.line([px, py - 6, px, py + 6], fill=(255, 0, 255), width=2)
    return base


def render_debug(path, data, underlay=None, title=''):
    pg = PanelGeom(data['aspect'])
    seed = int(data.get('source', {}).get('seed', 7))
    panels = [(chart_panel(data, pg, underlay), 'stars, lines, anchors (white: naked-eye, grey: telescope)'),
              (sky_panel(data, pg, False, seed), 'sky at 1x: what the blanket sees'),
              (sky_panel(data, pg, True, seed), 'sky with every star (telescope)')]
    gap, head = 10, 44
    W = sum(p.width for p, _ in panels) + gap * (len(panels) + 1)
    H = pg.h + head + gap
    out = Image.new('RGB', (W, H), (10, 10, 14))
    d = ImageDraw.Draw(out)
    d.text((gap, 6), title, fill=(230, 230, 235), font=font(15))
    x = gap
    for p, label in panels:
        out.paste(p, (x, head))
        d.text((x + 2, head - 18), label, fill=(170, 175, 190), font=font(13))
        x += p.width + gap
    path = Path(path).expanduser()
    path.parent.mkdir(parents=True, exist_ok=True)
    out.save(path)
    return path


# --------------------------------------------------------------------------- main


def summary(data, text, dropped, t0, budget):
    groups = data['groups']
    per = {g: 0 for g in groups}
    for _, _, gi in data['lines']:
        per[groups[gi]] += 1
    raw = len(text.encode('utf-8'))
    gz = size_of(text, 'gzip')
    print(f'stars {len(data["stars"])} (naked-eye {data["nNaked"]}, telescope {len(data["stars"]) - data["nNaked"]}'
          + (f', {dropped} thinned out evenly for the {budget} size budget' if dropped else '') + ')')
    print(f'lines {len(data["lines"])}: ' + ', '.join(f'{g} {n}' for g, n in per.items()))
    print(f'JSON {raw} bytes raw, {gz} bytes gzip')
    if 'wink' in data:
        print(f'wink eye {data["wink"]["eye"]} lid {data["wink"]["lid"]} star {data["wink"]["star"]} drop {data["wink"]["drop"]}')
    print(f'time {time.time() - t0:.1f} s')


def load_frame(json_path, data, frame_arg):
    """The photo frame for --preview: the private frame file, else a legacy source.frame."""
    fp = Path(frame_arg).expanduser() if frame_arg else frame_path(json_path)
    if fp.is_file():
        fr = json.loads(fp.read_text(encoding='utf-8'))
        if fr.get('anchors') != data.get('anchors'):
            print(f'warning: {fp} was written for other anchors; the photo may not line up')
        return fr['frame']
    if 'frame' in data.get('source', {}):
        return data['source']['frame']
    sys.exit(f'no frame file {fp} for this JSON, so the photo cannot be lined up (pass --frame)')


def main(argv=None):
    ap = argparse.ArgumentParser(description=__doc__.split('\n')[0],
                                 formatter_class=argparse.RawDescriptionHelpFormatter, epilog='See the module docstring.')
    ap.add_argument('photo', nargs='?')
    ap.add_argument('--out')
    ap.add_argument('--debug')
    ap.add_argument('--style', choices=sorted(STYLE_COUNTS), default='stipple')
    ap.add_argument('--stars', type=int)
    ap.add_argument('--extra', type=int)
    ap.add_argument('--seed', type=int, default=7)
    ap.add_argument('--max-kb', type=float, default=16.0)
    ap.add_argument('--budget', choices=['gzip', 'raw'], default='gzip')
    ap.add_argument('--min-stars', type=int, default=MIN_STARS)
    ap.add_argument('--ink', type=float, default=0.0)
    ap.add_argument('--line-b', type=float)
    ap.add_argument('--rim-cap', type=float, default=RIM_CAP)
    ap.add_argument('--eye-left', type=parse_xy)
    ap.add_argument('--eye-right', type=parse_xy)
    ap.add_argument('--mouth', type=parse_xy)
    ap.add_argument('--chin', type=parse_xy)
    ap.add_argument('--crown', type=parse_xy)
    ap.add_argument('--crop', type=parse_rect)
    ap.add_argument('--no-bg', action='store_true')
    ap.add_argument('--name', default='')
    ap.add_argument('--subtitle', default='')
    ap.add_argument('--glasses', type=parse_glasses)
    ap.add_argument('--eye-loops', type=parse_eye_loops)
    ap.add_argument('--hairline', type=lambda t: parse_points(t, 3, 8))
    ap.add_argument('--brow-left', type=lambda t: parse_points(t, 2, 5))
    ap.add_argument('--brow-right', type=lambda t: parse_points(t, 2, 5))
    ap.add_argument('--jaw-left', type=lambda t: parse_points(t, 1, 4))
    ap.add_argument('--jaw-right', type=lambda t: parse_points(t, 1, 4))
    ap.add_argument('--wink', choices=['R', 'L'], default='R')
    ap.add_argument('--placeholder', action='store_true')
    ap.add_argument('--preview', metavar='JSON')
    ap.add_argument('--frame', metavar='FRAME_JSON')
    args = ap.parse_args(argv)
    t0 = time.time()
    max_bytes = int(args.max_kb * 1000) if args.max_kb > 0 else 0
    if not 0.0 <= args.ink <= 1.0:
        sys.exit('--ink must be between 0 and 1')
    if not 0.0 <= args.rim_cap <= 1.0:
        sys.exit('--rim-cap must be between 0 (off) and 1')

    if args.preview:
        text = Path(args.preview).read_text(encoding='utf-8')
        data = json.loads(text)
        src = data.get('source', {})
        dbg = Path(args.debug).expanduser() if args.debug else DEFAULT_DEBUG['preview']
        underlay = None
        if args.photo:                        # the photo goes under the chart only when asked for
            check_photo_debug(dbg)
            photo = Path(args.photo).expanduser()
            if not photo.is_file():
                sys.exit(f'photo not found: {photo}')
            check_photo_input(photo)
            frame = load_frame(args.preview, data, args.frame)
            img = ImageOps.exif_transpose(Image.open(photo)).convert('RGB')
            underlay = (img, tuple(frame[4:7]))
        elif src.get('style') == 'placeholder':
            img, _, cx, cy, s = draw_snowman()
            underlay = (img, (cx, cy, s))
        bad = validate(data, text, max_bytes, args.budget, args.min_stars)
        for b in bad:
            print('CHECK FAILED:', b)
        p = render_debug(dbg, data, underlay, f'preview of {Path(args.preview).name}')
        summary(data, text, 0, t0, args.budget)
        print(f'debug {p}' + ('' if underlay is not None or src.get('style') == 'placeholder' else ' (no photo)'))
        return 1 if bad else 0

    style = 'placeholder' if args.placeholder else args.style
    n_naked, n_extra = STYLE_COUNTS['stipple' if args.placeholder else args.style]
    if args.stars is not None:
        n_naked = args.stars
    if args.extra is not None:
        n_extra = args.extra
    if n_naked < 60 or n_extra < 0:
        sys.exit('--stars must be at least 60 and --extra at least 0')
    line_b = args.line_b if args.line_b is not None else LINE_B['lines' if style == 'lines' else 'stipple']
    rng = np.random.default_rng(args.seed)
    dbg = Path(args.debug).expanduser() if args.debug else DEFAULT_DEBUG[style]
    if args.placeholder:
        out = Path(args.out).expanduser() if args.out else DEFAULT_PLACEHOLDER_OUT
        cv, groups = build_placeholder()
        name, subtitle = 'The Snowman', 'A placeholder constellation'
        underlay = (cv.img, (cv.cx, cv.cy, cv.s))
        info = None
    else:
        out = Path(args.out).expanduser() if args.out else DEFAULT_OUT
        check_photo_debug(dbg)                # before the photo is even opened
        cv, groups, info = build_photo(args)
        name, subtitle = args.name, args.subtitle
        underlay = (info['photo'], tuple(info['frame'][4:7]))
    pos, braw = stipple(cv, n_naked + n_extra, rng, args.ink)
    data = assemble(cv, pos, braw, n_naked, n_extra, 'stipple' if style == 'placeholder' else style,
                    args.seed, name, subtitle, args.wink, groups, line_b=line_b, rim_cap=args.rim_cap)
    if args.placeholder:
        data['source']['style'] = 'placeholder'
    if args.ink > 0:
        data['source']['ink'] = args.ink
    data = quantise(data)
    dropped = fit_budget(data, max_bytes, args.budget)
    text = encode(data)
    data = json.loads(text)
    bad = validate(data, text, max_bytes, args.budget, args.min_stars)
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(text, encoding='utf-8')
    if info:
        fp = frame_path(out)                  # numbers only, kept with the renders, outside the repo
        fp.parent.mkdir(parents=True, exist_ok=True)
        fp.write_text(json.dumps({'json': out.name, 'frame': info['frame'], 'anchors': data['anchors']}) + '\n',
                      encoding='utf-8')
        a = info['anchors_photo']
        print('crop {} tilt {:.1f} deg, IOD {:.0f} px, {:.0f} px per face unit, silhouette {:.0%} of the crop'.format(
            ','.join(str(v) for v in info['crop']), info['tilt_deg'], info['iod_px'], info['unit_px'], info['sil_frac']))
        print('anchors (photo px): ' + ', '.join(f'{k} {v[0]:.0f},{v[1]:.0f}' for k, v in a.items()))
    title = f'{style}  seed {args.seed}  naked {data["nNaked"]}  stars {len(data["stars"])}  lines {len(data["lines"])}'
    p = render_debug(dbg, data, underlay, title)
    summary(data, text, dropped, t0, args.budget)
    print(f'wrote {out}')
    if info:
        print(f'frame {fp}')
    print(f'debug {p}')
    for b in bad:
        print('CHECK FAILED:', b)
    return 1 if bad else 0


if __name__ == '__main__':
    sys.exit(main())
