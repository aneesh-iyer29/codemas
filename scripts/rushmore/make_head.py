#!/usr/bin/env python3
"""
make_head.py: turn one photo of a face into one carved-granite head (a GLB) for the Mount Rushmore monument.

An offline dev tool, not part of the game build. Everything runs on this machine:
  - MediaPipe Face Landmarker (478 landmarks) and MediaPipe's multiclass selfie segmenter (hair, face skin, body
    skin, clothes, accessories) for alignment, masks and proportions;
  - Depth Anything V2 Small (depth-anything/Depth-Anything-V2-Small-hf, Apache-2.0, through transformers) for dense
    relative depth, calibrated to the landmarks' depth.
It builds a relief bust as a heightfield facing +Z: the face from the depth model and the landmark mesh, the eyes put
back behind the glasses (the depth model sees the lenses as a plate), hair that rolls over at a smoothed hairline and
falls in a few broad locks along the hair's own flow, carved ears, the glasses as raised rims the way the real
monument carved Roosevelt's spectacles, a narrow neck going down into a roughed-out coat collar with sloping
shoulders (a bust, not a plinth). Because the monument
is seen from well below (the viewing terrace is 35-55 degrees under the faces), the carving is pre-compensated the way
monumental sculptors do it: the head bows forward (--pitch, a turn about the top of the neck; the collar and the rock
around stay put), the face below the eyes is lengthened a little (--stretch), the mouth corners are lifted and brought
forward so the closed smile still reads as a smile from below (--smile-angle), the irises are cut deep with a peg that
catches the light, and the lower rims of the glasses are kept slight so they do not hide the eyes. Round the head a
rough rock fillet runs back into the cliff (a sloping roof above the bowed crown), then a hidden wall leans in under
the relief (so it stays inside the panel where the panel's edge falls away) to a back plane that closes the mesh.
The heightfield is triangulated adaptively inside the outline (Delaunay with the outline as boundary edges, plus
rows of vertices along the narrow grooves and ridges: the mouth, the smile creases and the glasses, so the triangles
follow them instead of zig-zagging), shaded with normals taken from the smooth heightfield, and written as a GLB with quantised
positions and normals only (KHR_mesh_quantization, which three's GLTFLoader reads natively: no images, textures,
colours or materials).

Setup, once (keep the venv outside the repo):
  uv venv --python 3.12 <venv>
  uv pip install --python <venv>/bin/python -r scripts/rushmore/requirements.txt

Usage:
  <venv>/bin/python scripts/rushmore/make_head.py PHOTO --out public/models/rushmore/head-a.glb
      [--name head-a] [--debug-dir ~/codemas-portrait/out] [--profile SIDE_PHOTO] [--tris 13800]
      [--pitch DEG] [--stretch K] [--smile-angle DEG] [--keep-roll FRACTION] [--glasses auto|off] [--float32]
      [--models DIR] [--device mps|cpu]

  The two shipped heads (two crops of one photo session; neighbours differ by the kept head tilt):
    make_head.py ~/codemas-portrait/rushmore/front-close.jpg --out public/models/rushmore/head-a.glb --keep-roll 0.5
    make_head.py ~/codemas-portrait/rushmore/front-full.jpg --out public/models/rushmore/head-b.glb

  PHOTO is a front-facing photo of one person (any size; the face should be at least ~250 px wide). It is read from
  wherever it lives (keep it outside the repo) and is never copied.
  --profile is an optional three-quarter or side view of the same person: the head is rendered at the matching turn
  next to it, as a sanity check of the nose projection and the forehead and chin profile (it is not used to shape).

Outputs:
  --out          the GLB (the only file written inside the repo; untextured geometry, no photo data)
  --debug-dir    <name>-views.jpg: geometry only (front, 30 degrees each side, from the terrace 43 degrees below,
                 from the approach path, from the side and from above), safe to share.
                 <name>-compare.jpg (photo crop beside shaded renders), <name>-masks.jpg and, with --profile,
                 <name>-profile.jpg show the photo, so they belong outside the repo: the default is
                 ~/codemas-portrait/out, and the script refuses a debug dir inside a git work tree.

PRIVACY: the photo and every image made from it stay outside the repo and are never uploaded anywhere. The models
download on first use from their official sources (storage.googleapis.com/mediapipe-models and huggingface.co) into
--models (default ~/.cache/codemas-rushmore) and the Hugging Face cache; inference is local.

GLB convention (what ScannedHead in src/world/Rushmore.tsx expects): facing +Z, +Y up, +X to the viewer's right as in
the photo (never mirrored), about 1 unit from chin to the top of the hair, eye line near y = 0, the temples near z = 0,
the bowed face reaching to about z = +0.55. Below the chin a narrow neck rises from a roughed-out collar (y down to
about -0.86) that covers the granite block under each head; round the outline a rock fillet runs back to z = -0.24
and a wall leans in to the back plane at z = -0.5, which closes the mesh. ScannedHead scales a unit to 8.5 m (times the
head's layout scale).
"""
from __future__ import annotations

import argparse
import json
import math
import struct
import subprocess
import sys
import time
import urllib.request
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageOps
from scipy import ndimage as ndi
from scipy import optimize
from scipy.sparse import coo_matrix
from scipy.sparse.linalg import spsolve

MP_MODELS = {
    'face_landmarker.task': 'https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/latest/face_landmarker.task',
    'selfie_multiclass_256x256.tflite': 'https://storage.googleapis.com/mediapipe-models/image_segmenter/selfie_multiclass_256x256/float32/latest/selfie_multiclass_256x256.tflite',
}
DA_MODEL = 'depth-anything/Depth-Anything-V2-Small-hf'

# MediaPipe face-mesh landmark indices ("right" = the subject's right = image left)
EYE_R = [33, 7, 163, 144, 145, 153, 154, 155, 133, 173, 157, 158, 159, 160, 161, 246]
EYE_L = [263, 249, 390, 373, 374, 380, 381, 382, 362, 398, 384, 385, 386, 387, 388, 466]
EYE_R_UPPER = [33, 246, 161, 160, 159, 158, 157, 173, 133]
EYE_L_UPPER = [263, 466, 388, 387, 386, 385, 384, 398, 362]
EYE_R_LOWER = [33, 7, 163, 144, 145, 153, 154, 155, 133]
EYE_L_LOWER = [263, 249, 390, 373, 374, 380, 381, 382, 362]
BROW_R = [70, 63, 105, 66, 107, 55, 65, 52, 53, 46]  # upper edge out→in, then lower edge in→out
BROW_L = [300, 293, 334, 296, 336, 285, 295, 282, 283, 276]
IRIS_R, IRIS_L = 468, 473
LIP_UPPER_IN = [78, 191, 80, 81, 82, 13, 312, 311, 310, 415, 308]
LIP_LOWER_IN = [78, 95, 88, 178, 87, 14, 317, 402, 318, 324, 308]
LIP_OUTER = [61, 146, 91, 181, 84, 17, 314, 405, 321, 375, 291, 409, 270, 269, 267, 0, 37, 39, 40, 185]
MOUTH_CORNERS = (61, 291)
NOSTRILS = [(79, 166, 59, 75, 60, 20, 238), (309, 392, 289, 305, 290, 250, 458)]
NOSE = [1, 2, 4, 5, 6, 19, 94, 98, 327, 168, 197, 195]
TEMPLES = [127, 356, 162, 389, 234, 454, 93, 323]
FACE_OVAL = [10, 338, 297, 332, 284, 251, 389, 356, 454, 323, 361, 288, 397, 365, 379, 378, 400, 377, 152, 148, 176, 149,
             150, 136, 172, 58, 132, 93, 234, 127, 162, 21, 54, 103, 67, 109]
CHIN, NOSE_TIP, NOSE_BASE = 152, 1, 2

# The working grid, in GLB units (x right, y up): room for the collar below and the rock roof above the hair.
EXT = (-0.70, 0.70, -0.95, 0.86)


def log(*a):
    print(*a, flush=True)


# ---------------------------------------------------------------------------------------------------------------
# Models


def ensure_models(d: Path) -> dict[str, Path]:
    d.mkdir(parents=True, exist_ok=True)
    out = {}
    for name, url in MP_MODELS.items():
        p = d / name
        if not p.exists():
            log(f'downloading {name} (official MediaPipe model) from {url}')
            tmp = p.with_suffix('.part')
            urllib.request.urlretrieve(url, tmp)
            tmp.rename(p)
        out[name] = p
    return out


def mp_image(rgb):
    import mediapipe as mp

    return mp.Image(image_format=mp.ImageFormat.SRGB, data=np.ascontiguousarray(rgb))


def face_landmarks(rgb, model: Path):
    """478 landmarks as (x px, y px, z px) with z scaled like x (MediaPipe: smaller z = nearer the camera)."""
    from mediapipe.tasks.python import BaseOptions, vision

    opts = vision.FaceLandmarkerOptions(base_options=BaseOptions(model_asset_path=str(model)), num_faces=1, output_facial_transformation_matrixes=True)
    with vision.FaceLandmarker.create_from_options(opts) as fl:
        res = fl.detect(mp_image(rgb))
    if not res.face_landmarks:
        sys.exit('no face found in the photo')
    h, w = rgb.shape[:2]
    lm = np.array([[p.x * w, p.y * h, p.z * w] for p in res.face_landmarks[0]], np.float64)
    return lm, np.array(res.facial_transformation_matrixes[0])


def segment(rgb, model: Path):
    """Per-pixel confidences, 6 × H × W: background, hair, body skin, face skin, clothes, others (accessories)."""
    from mediapipe.tasks.python import BaseOptions, vision

    opts = vision.ImageSegmenterOptions(base_options=BaseOptions(model_asset_path=str(model)), output_category_mask=False, output_confidence_masks=True)
    with vision.ImageSegmenter.create_from_options(opts) as seg:
        res = seg.segment(mp_image(rgb))
    return np.stack([c.numpy_view().squeeze().astype(np.float32) for c in res.confidence_masks], 0)


def relative_depth(rgb, device: str, long_side=1022, tta=True):
    """Depth Anything V2 Small: relative inverse depth (bigger = nearer), at the image's resolution."""
    import torch
    from transformers import AutoModelForDepthEstimation

    model = AutoModelForDepthEstimation.from_pretrained(DA_MODEL).eval().to(device)
    h, w = rgb.shape[:2]
    k = long_side / max(h, w)
    th, tw = max(14, round(h * k / 14) * 14), max(14, round(w * k / 14) * 14)
    im = np.asarray(Image.fromarray(rgb).resize((tw, th), Image.BICUBIC), np.float32) / 255.0
    mean, std = np.array([0.485, 0.456, 0.406], np.float32), np.array([0.229, 0.224, 0.225], np.float32)
    x = torch.from_numpy(((im - mean) / std).transpose(2, 0, 1)[None].copy()).to(device)
    preds = []
    with torch.no_grad():
        preds.append(model(pixel_values=x).predicted_depth)
        if tta:  # a second opinion on the flipped photo, flipped back: steadier depth (the face itself is not mirrored)
            preds.append(torch.flip(model(pixel_values=torch.flip(x, dims=[3])).predicted_depth, dims=[2]))
    p = torch.stack(preds).mean(0)
    p = torch.nn.functional.interpolate(p[:, None], size=(h, w), mode='bicubic', align_corners=False)[0, 0]
    return p.float().cpu().numpy()


# ---------------------------------------------------------------------------------------------------------------
# Geometry helpers


def smoothstep(a, b, x):
    t = np.clip((x - a) / (b - a), 0.0, 1.0)
    return t * t * (3 - 2 * t)


def smooth_max(a, b, k):
    """Polynomial smooth maximum: max(a, b) with the crease rounded over k."""
    h = np.maximum(k - np.abs(a - b), 0.0) / k
    return np.maximum(a, b) + h * h * k * 0.25


def value_noise(X, Y, wavelength, seed, octaves=2):
    """Smooth deterministic noise (a few plane waves per octave), about unit standard deviation."""
    rng = np.random.default_rng(seed)
    out = np.zeros(np.broadcast(X, Y).shape)
    amp, var = 1.0, 0.0
    for o in range(octaves):
        for _ in range(4):
            th, ph = rng.uniform(0, np.pi), rng.uniform(0, 2 * np.pi)
            lam = wavelength / 2 ** o * rng.uniform(0.8, 1.25)
            out += amp * np.sin(2 * np.pi * (X * np.cos(th) + Y * np.sin(th)) / lam + ph)
            var += amp * amp / 2
        amp *= 0.5
    return out / math.sqrt(var)


def raster(xy, z, F, W, H, maxbox=40):
    """Z-buffer rasterisation of triangles (pixel centres at k + 0.5; larger z wins).
    Returns (depth (H,W) with -inf where empty, triangle id (H,W) with -1, barycentrics (H,W,3))."""
    A, B, C = xy[F[:, 0]], xy[F[:, 1]], xy[F[:, 2]]
    lo = np.ceil(np.minimum(np.minimum(A, B), C) - 0.5).astype(np.int64)
    hi = np.floor(np.maximum(np.maximum(A, B), C) - 0.5).astype(np.int64)
    lo = np.maximum(lo, 0)
    hi = np.minimum(hi, [W - 1, H - 1])
    size = hi - lo + 1
    area = (B[:, 0] - A[:, 0]) * (C[:, 1] - A[:, 1]) - (B[:, 1] - A[:, 1]) * (C[:, 0] - A[:, 0])
    ok = (size[:, 0] > 0) & (size[:, 1] > 0) & (np.abs(area) > 1e-12)
    fr_pix, fr_dep, fr_tri, fr_b = [], [], [], []
    sx = np.minimum(size[:, 0], maxbox + 1)
    sy = np.minimum(size[:, 1], maxbox + 1)
    for gx in np.unique(sx[ok]):
        for gy in np.unique(sy[ok & (sx == gx)]):
            sel = np.nonzero(ok & (sx == gx) & (sy == gy))[0]
            if gx > maxbox or gy > maxbox:  # big triangles: one at a time over their full box
                groups = [(np.array([t]), size[t, 0], size[t, 1]) for t in sel]
            else:
                groups = [(sel, gx, gy)]
            for ts, bx, by in groups:
                ox, oy = np.meshgrid(np.arange(bx), np.arange(by))
                px = lo[ts, 0][:, None, None] + ox[None]
                py = lo[ts, 1][:, None, None] + oy[None]
                cx, cy = px + 0.5, py + 0.5
                a, b, c = A[ts][:, None, None, :], B[ts][:, None, None, :], C[ts][:, None, None, :]
                w0 = (b[..., 0] - cx) * (c[..., 1] - cy) - (b[..., 1] - cy) * (c[..., 0] - cx)
                w1 = (c[..., 0] - cx) * (a[..., 1] - cy) - (c[..., 1] - cy) * (a[..., 0] - cx)
                ar = area[ts][:, None, None]
                b0, b1 = w0 / ar, w1 / ar
                b2 = 1 - b0 - b1
                ins = (b0 >= -1e-9) & (b1 >= -1e-9) & (b2 >= -1e-9) & (px <= hi[ts, 0][:, None, None]) & (py <= hi[ts, 1][:, None, None])
                if not ins.any():
                    continue
                ti = np.broadcast_to(ts[:, None, None], ins.shape)[ins]
                bb = np.stack([b0[ins], b1[ins], b2[ins]], 1)
                d = (bb * z[F[ti]]).sum(1)
                fr_pix.append(py[ins] * W + px[ins])
                fr_dep.append(d)
                fr_tri.append(ti)
                fr_b.append(bb)
    depth = np.full(H * W, -np.inf)
    tri = np.full(H * W, -1, np.int64)
    bary = np.zeros((H * W, 3), np.float32)
    if fr_pix:
        pix, dep, tr, bb = np.concatenate(fr_pix), np.concatenate(fr_dep), np.concatenate(fr_tri), np.concatenate(fr_b)
        order = np.lexsort((dep, pix))
        pix, dep, tr, bb = pix[order], dep[order], tr[order], bb[order]
        last = np.r_[np.nonzero(np.diff(pix))[0], len(pix) - 1]
        depth[pix[last]] = dep[last]
        tri[pix[last]] = tr[last]
        bary[pix[last]] = bb[last]
    return depth.reshape(H, W), tri.reshape(H, W), bary.reshape(H, W, 3)


def mesh_triangles():
    """The MediaPipe face mesh's 852 triangles (its tessellation lists each triangle's three edges in turn)."""
    from mediapipe.tasks.python.vision import FaceLandmarksConnections as C

    t = C.FACE_LANDMARKS_TESSELATION
    return np.array([[t[3 * k].start, t[3 * k + 1].start, t[3 * k + 2].start] for k in range(len(t) // 3)], np.int64)


def blur_masked(v, m, sigma):
    """Gaussian blur of v inside mask m (normalised convolution: outside values never bleed in)."""
    num = ndi.gaussian_filter(v * m, sigma)
    den = ndi.gaussian_filter(m.astype(np.float64), sigma)
    return np.where(den > 1e-6, num / np.maximum(den, 1e-6), v)


def membrane(values, region, fixed):
    """Harmonic fill: solve Laplace(v) = 0 on `region` with v = values on its 4-neighbours in `fixed`."""
    H, W = region.shape
    idx = -np.ones((H, W), np.int64)
    ys, xs = np.nonzero(region)
    n = len(ys)
    if n == 0:
        return values.copy()
    idx[ys, xs] = np.arange(n)
    rows, cols, data = [np.arange(n)], [np.arange(n)], [np.zeros(n)]
    rhs = np.zeros(n)
    deg = np.zeros(n)
    for dy, dx in ((1, 0), (-1, 0), (0, 1), (0, -1)):
        yy, xx = ys + dy, xs + dx
        inb = (yy >= 0) & (yy < H) & (xx >= 0) & (xx < W)
        k = np.nonzero(inb)[0]
        nb = idx[yy[k], xx[k]]
        inner = nb >= 0
        rows.append(k[inner]), cols.append(nb[inner]), data.append(-np.ones(inner.sum()))
        deg[k[inner]] += 1
        fx = (~inner) & fixed[yy[k], xx[k]]
        rhs[k[fx]] += values[yy[k[fx]], xx[k[fx]]]
        deg[k[fx]] += 1
    data[0] = np.maximum(deg, 1)
    A = coo_matrix((np.concatenate(data), (np.concatenate(rows), np.concatenate(cols))), shape=(n, n)).tocsr()
    sol = spsolve(A, rhs)
    out = values.copy()
    out[ys, xs] = sol
    return out


def round_box_sdf(px, py, cx, cy, hx, hy, r, rot):
    """Signed distance to a rounded rectangle (negative inside)."""
    c, s = math.cos(rot), math.sin(rot)
    lx = (px - cx) * c + (py - cy) * s
    ly = -(px - cx) * s + (py - cy) * c
    qx = np.abs(lx) - (hx - r)
    qy = np.abs(ly) - (hy - r)
    out = np.hypot(np.maximum(qx, 0), np.maximum(qy, 0)) + np.minimum(np.maximum(qx, qy), 0) - r
    return out, lx, ly


def round_box_outline(cx, cy, hx, hy, r, rot, n=160):
    """Points along a rounded rectangle's outline."""
    r = max(1e-4, min(r, hx, hy))
    pts = []
    for (sx, sy, a0) in ((1, 1, 0), (-1, 1, 90), (-1, -1, 180), (1, -1, 270)):
        ccx, ccy = sx * (hx - r), sy * (hy - r)
        for a in np.linspace(math.radians(a0), math.radians(a0 + 90), n // 8):
            pts.append((ccx + r * math.cos(a), ccy + r * math.sin(a)))
    pts = np.array(pts)
    # densify the straight runs
    out = []
    for i in range(len(pts)):
        p, q = pts[i], pts[(i + 1) % len(pts)]
        k = max(1, int(np.hypot(*(q - p)) / (min(hx, hy) / 12)))
        for t in np.arange(k) / k:
            out.append(p + (q - p) * t)
    out = np.array(out)
    c, s = math.cos(rot), math.sin(rot)
    return np.stack([cx + out[:, 0] * c - out[:, 1] * s, cy + out[:, 0] * s + out[:, 1] * c], 1)


def feature_points(lines):
    """Rows of points along narrow features: each line is {'pts': polyline, 'hw': half-width (scalar or per point),
    'rows': offsets across it in half-widths, 'step': spacing along it, 'closed': bool}."""
    out = []
    for ln in lines:
        P = np.asarray(ln['pts'], float)
        hw = np.broadcast_to(np.asarray(ln['hw'], float), (len(P),)).copy()
        if ln.get('closed'):
            P, hw = np.vstack([P, P[:1]]), np.r_[hw, hw[:1]]
        L = np.r_[0, np.cumsum(np.hypot(*np.diff(P, axis=0).T))]
        if len(P) < 2 or L[-1] < 1e-6:
            continue
        sl = np.linspace(0, L[-1], max(2, int(round(L[-1] / ln['step'])) + 1))
        if ln.get('closed'):
            sl = sl[:-1]
        Q = np.stack([np.interp(sl, L, P[:, 0]), np.interp(sl, L, P[:, 1])], 1)
        hq = np.interp(sl, L, hw)
        tg = np.gradient(np.vstack([Q[-1:], Q, Q[:1]]) if ln.get('closed') else Q, axis=0)
        tg = tg[1:-1] if ln.get('closed') else tg
        tg /= np.maximum(np.linalg.norm(tg, axis=1, keepdims=True), 1e-12)
        nq = np.stack([-tg[:, 1], tg[:, 0]], 1)
        for r in ln['rows']:
            out.append(Q + nq * (r * hq)[:, None])
    return np.vstack(out) if out else np.zeros((0, 2))


def seg_dist(px, py, a, b):
    """Distance from points to the segment a–b, and the parameter t along it."""
    ab = np.array(b) - np.array(a)
    L2 = max(1e-12, ab @ ab)
    t = np.clip(((px - a[0]) * ab[0] + (py - a[1]) * ab[1]) / L2, 0, 1)
    return np.hypot(px - (a[0] + t * ab[0]), py - (a[1] + t * ab[1])), t


def polyline_dist(px, py, pts):
    d = np.full(px.shape, np.inf)
    t_at = np.zeros(px.shape)
    L = np.r_[0, np.cumsum(np.hypot(*np.diff(pts, axis=0).T))]
    for i in range(len(pts) - 1):
        di, ti = seg_dist(px, py, pts[i], pts[i + 1])
        m = di < d
        d[m] = di[m]
        t_at[m] = (L[i] + ti[m] * (L[i + 1] - L[i])) / max(L[-1], 1e-9)
    return d, t_at


def points_in_poly(P, poly):
    """Even-odd test of points P (n, 2) against a closed polygon (m, 2)."""
    x, y = P[:, 0], P[:, 1]
    inside = np.zeros(len(P), bool)
    j = len(poly) - 1
    for i in range(len(poly)):
        xi, yi = poly[i]
        xj, yj = poly[j]
        cross = ((yi > y) != (yj > y)) & (x < (xj - xi) * (y - yi) / ((yj - yi) + 1e-300) + xi)
        inside ^= cross
        j = i
    return inside


def poly_mask(g, poly):
    """Raster mask of a polygon (in GLB units) on the grid."""
    im = Image.new('L', (g.W, g.H), 0)
    ImageDraw.Draw(im).polygon([tuple(p) for p in g.to_px(np.asarray(poly))], fill=1)
    return np.asarray(im, bool)


def vertex_normals(V, F):
    n = np.cross(V[F[:, 1]] - V[F[:, 0]], V[F[:, 2]] - V[F[:, 0]])
    N = np.zeros_like(V)
    for k in range(3):
        np.add.at(N, F[:, k], n)
    return N / np.maximum(np.linalg.norm(N, axis=1, keepdims=True), 1e-12)


def line_integral(field, fx, fy, length_px, step_px=1.0):
    """Line-integral convolution: average `field` along the streamlines of the orientation field (fx, fy) (pixel
    units, sign-free), with a triangular kernel ±length_px long. Elongates light and dark along the flow."""
    H, W = field.shape
    yy, xx = np.mgrid[0:H, 0:W].astype(np.float64)
    acc, wsum = field.astype(np.float64).copy(), np.ones(field.shape)
    n = max(1, int(length_px / step_px))
    for sgn in (1.0, -1.0):
        px, py = xx.copy(), yy.copy()
        dx, dy = sgn * fx, sgn * fy
        for i in range(1, n + 1):
            vx = ndi.map_coordinates(fx, [py, px], order=1, mode='nearest')
            vy = ndi.map_coordinates(fy, [py, px], order=1, mode='nearest')
            flip = vx * dx + vy * dy < 0
            vx, vy = np.where(flip, -vx, vx), np.where(flip, -vy, vy)
            px, py = px + step_px * vx, py + step_px * vy
            dx, dy = vx, vy
            w = 1 - i / (n + 1)
            acc += w * ndi.map_coordinates(field, [py, px], order=1, mode='nearest')
            wsum += w
    return acc / wsum


def contour_loop(mask):
    """The longest closed outline of a binary mask, as (col, row) pixel-centre coordinates."""
    import contourpy

    pad = np.pad(mask.astype(np.float64), 1)
    lines = contourpy.contour_generator(z=pad, line_type=contourpy.LineType.Separate).lines(0.5)
    best = max(lines, key=len)
    if np.allclose(best[0], best[-1]):
        best = best[:-1]
    return best - 1.0  # undo the padding


def smooth_resample_loop(pts, step, sigma_len):
    """A closed polyline smoothed (Gaussian along its length) and resampled at an even spacing."""
    seg = np.hypot(*np.diff(np.vstack([pts, pts[:1]]), axis=0).T)
    L = np.r_[0, np.cumsum(seg)]
    total = L[-1]
    n0 = max(16, int(total / (step * 0.25)))
    s = np.linspace(0, total, n0, endpoint=False)
    P = np.stack([np.interp(s, L, np.r_[pts[:, k], pts[0, k]]) for k in range(2)], 1)
    sig = sigma_len / (total / n0)
    if sig > 0.3:
        P = np.stack([ndi.gaussian_filter1d(P[:, k], sig, mode='wrap') for k in range(2)], 1)
    seg = np.hypot(*np.diff(np.vstack([P, P[:1]]), axis=0).T)
    L = np.r_[0, np.cumsum(seg)]
    n = max(16, int(round(L[-1] / step)))
    s = np.linspace(0, L[-1], n, endpoint=False)
    return np.stack([np.interp(s, L, np.r_[P[:, k], P[0, k]]) for k in range(2)], 1)


def signed_area(P):
    return 0.5 * float(np.sum(P[:, 0] * np.roll(P[:, 1], -1) - np.roll(P[:, 0], -1) * P[:, 1]))


def ear_clip(P):
    """Triangulate a simple polygon (counter-clockwise, (n, 2)) by ear clipping. Returns index triples, CCW."""
    idx = list(range(len(P)))
    out = []

    def is_convex(a, b, c):
        return (P[b, 0] - P[a, 0]) * (P[c, 1] - P[a, 1]) - (P[b, 1] - P[a, 1]) * (P[c, 0] - P[a, 0]) > 1e-12

    def inside(p, a, b, c):
        d1 = (P[b, 0] - P[a, 0]) * (p[1] - P[a, 1]) - (P[b, 1] - P[a, 1]) * (p[0] - P[a, 0])
        d2 = (P[c, 0] - P[b, 0]) * (p[1] - P[b, 1]) - (P[c, 1] - P[b, 1]) * (p[0] - P[b, 0])
        d3 = (P[a, 0] - P[c, 0]) * (p[1] - P[c, 1]) - (P[a, 1] - P[c, 1]) * (p[0] - P[c, 0])
        return d1 >= 0 and d2 >= 0 and d3 >= 0

    guard = 0
    while len(idx) > 3 and guard < 20 * len(P):
        guard += 1
        n = len(idx)
        for k in range(n):
            a, b, c = idx[(k - 1) % n], idx[k], idx[(k + 1) % n]
            if not is_convex(a, b, c):
                continue
            if any(inside(P[m], a, b, c) for m in idx if m not in (a, b, c)):
                continue
            out.append((a, b, c))
            idx.pop(k)
            break
        else:  # no ear found (a degenerate stretch): clip the flattest corner anyway
            out.append((idx[-1], idx[0], idx[1]))
            idx.pop(0)
    if len(idx) == 3:
        out.append(tuple(idx))
    return np.array(out, np.int64)


def polygon_simple(P):
    """True if the closed polygon P (n, 2) does not cross itself."""
    n = len(P)
    Q = np.roll(P, -1, axis=0)

    def orient(a, b, c):
        return np.sign((b[:, 0] - a[:, 0]) * (c[:, 1] - a[:, 1]) - (b[:, 1] - a[:, 1]) * (c[:, 0] - a[:, 0]))

    i, j = np.triu_indices(n, 2)
    keep = ~((i == 0) & (j == n - 1))  # neighbours across the wrap
    i, j = i[keep], j[keep]
    d1, d2 = orient(P[j], Q[j], P[i]), orient(P[j], Q[j], Q[i])
    d3, d4 = orient(P[i], Q[i], P[j]), orient(P[i], Q[i], Q[j])
    return not np.any((d1 * d2 < 0) & (d3 * d4 < 0))


def zip_rings(A, B, PA, PB):
    """Triangles joining two closed rings of vertex ids A and B (same direction, positions PA/PB (n, 2)), each step
    advancing the ring that is behind by arc length. Winding: A is the front edge, traversed backwards."""
    def param(P):
        seg = np.hypot(*np.diff(np.vstack([P, P[:1]]), axis=0).T)
        L = np.r_[0, np.cumsum(seg)]
        return L / L[-1]

    j0 = int(np.argmin(np.hypot(*(PB - PA[0]).T)))
    B, PB = np.roll(B, -j0), np.roll(PB, -j0, axis=0)
    ta, tb = param(PA), param(PB)
    i = j = 0
    na, nb = len(A), len(B)
    tris = []
    while i < na or j < nb:
        adv_a = j >= nb or (i < na and ta[i + 1] <= tb[j + 1])
        if adv_a:
            tris.append((A[(i + 1) % na], A[i], B[j % nb]))
            i += 1
        else:
            tris.append((A[i % na], B[j], B[(j + 1) % nb]))
            j += 1
    return np.array(tris, np.int64)


# ---------------------------------------------------------------------------------------------------------------
# GLB


def write_glb(path: Path, V, N, F, name='head', quantize=True):
    """A GLB with one primitive: positions, normals and indices only. With quantize, positions are normalised int16
    (a node scale and offset restore them) and normals normalised int8, under KHR_mesh_quantization."""
    big = len(V) > 65535
    I = np.ascontiguousarray(F.ravel(), '<u4' if big else '<u2')
    pad = lambda b, c=b'\0': b + c * ((4 - len(b) % 4) % 4)
    node = {'mesh': 0, 'name': name}
    if quantize:
        lo, hi = V.min(0), V.max(0)
        c = (lo + hi) / 2
        s = float(np.max(hi - lo) / 2) * 1.0001
        q = np.clip(np.round((V - c) / s * 32767), -32767, 32767).astype('<i2')
        Vb = np.zeros((len(V), 4), '<i2')
        Vb[:, :3] = q
        n8 = np.clip(np.round(N / np.maximum(np.linalg.norm(N, axis=1, keepdims=True), 1e-12) * 127), -127, 127).astype('<i1')
        Nb = np.zeros((len(N), 4), '<i1')
        Nb[:, :3] = n8
        bv, bn = Vb.tobytes(), Nb.tobytes()
        node.update({'translation': c.tolist(), 'scale': [s, s, s]})
        acc_v = {'componentType': 5122, 'normalized': True, 'min': q.min(0).astype(int).tolist(), 'max': q.max(0).astype(int).tolist()}
        acc_n = {'componentType': 5120, 'normalized': True}
        stride_v, stride_n = 8, 4
    else:
        bv, bn = np.ascontiguousarray(V, '<f4').tobytes(), np.ascontiguousarray(N, '<f4').tobytes()
        Vf = np.ascontiguousarray(V, '<f4')
        acc_v = {'componentType': 5126, 'min': Vf.min(0).tolist(), 'max': Vf.max(0).tolist()}
        acc_n = {'componentType': 5126}
        stride_v = stride_n = 12
    bi = pad(I.tobytes())
    binchunk = bi + bv + bn
    gl = {
        'asset': {'version': '2.0', 'generator': 'codemas scripts/rushmore/make_head.py'},
        'scene': 0,
        'scenes': [{'nodes': [0]}],
        'nodes': [node],
        'meshes': [{'name': name, 'primitives': [{'attributes': {'POSITION': 1, 'NORMAL': 2}, 'indices': 0, 'mode': 4}]}],
        'buffers': [{'byteLength': len(binchunk)}],
        'bufferViews': [
            {'buffer': 0, 'byteOffset': 0, 'byteLength': I.nbytes, 'target': 34963},
            {'buffer': 0, 'byteOffset': len(bi), 'byteLength': len(bv), 'byteStride': stride_v, 'target': 34962},
            {'buffer': 0, 'byteOffset': len(bi) + len(bv), 'byteLength': len(bn), 'byteStride': stride_n, 'target': 34962},
        ],
        'accessors': [
            {'bufferView': 0, 'componentType': 5125 if big else 5123, 'count': int(I.size), 'type': 'SCALAR'},
            dict(bufferView=1, count=len(V), type='VEC3', **acc_v),
            dict(bufferView=2, count=len(N), type='VEC3', **acc_n),
        ],
    }
    if quantize:
        gl['extensionsUsed'] = gl['extensionsRequired'] = ['KHR_mesh_quantization']
    js = pad(json.dumps(gl, separators=(',', ':')).encode(), b' ')
    total = 12 + 8 + len(js) + 8 + len(binchunk)
    with open(path, 'wb') as f:
        f.write(struct.pack('<4sII', b'glTF', 2, total))
        f.write(struct.pack('<I4s', len(js), b'JSON') + js)
        f.write(struct.pack('<I4s', len(binchunk), b'BIN\0') + binchunk)
    return total


def check_glb(path: Path):
    """Parse a GLB's JSON chunk: triangles, bytes, and that it holds no images, textures, colours or materials."""
    b = Path(path).read_bytes()
    magic, ver, total = struct.unpack_from('<4sII', b, 0)
    assert magic == b'glTF' and ver == 2 and total == len(b), 'not a GLB 2.0'
    jl, jt = struct.unpack_from('<I4s', b, 12)
    assert jt == b'JSON'
    gl = json.loads(b[20:20 + jl])
    bad = [k for k in ('images', 'textures', 'samplers', 'materials') if k in gl]
    attrs = set()
    tris = 0
    for m in gl['meshes']:
        for p in m['primitives']:
            attrs |= set(p['attributes'])
            tris += gl['accessors'][p['indices']]['count'] // 3
    if attrs - {'POSITION', 'NORMAL'}:
        bad.append('attributes ' + ','.join(sorted(attrs - {'POSITION', 'NORMAL'})))
    ext = gl.get('extensionsUsed', [])
    if set(ext) - {'KHR_mesh_quantization'}:
        bad.append('extensions ' + ','.join(ext))
    return {'bytes': len(b), 'triangles': tris, 'attributes': sorted(attrs), 'forbidden': bad, 'extensions': ext}


def read_glb(path: Path):
    """Positions, normals and triangles of a GLB written by write_glb (either encoding), node transform applied."""
    b = Path(path).read_bytes()
    jl = struct.unpack_from('<I', b, 12)[0]
    gl = json.loads(b[20:20 + jl])
    bin0 = 20 + jl + 8
    acc, bvs = gl['accessors'], gl['bufferViews']
    dt = {5120: '<i1', 5121: '<u1', 5122: '<i2', 5123: '<u2', 5125: '<u4', 5126: '<f4'}

    def get(k):
        a = acc[k]
        v = bvs[a['bufferView']]
        n = {'SCALAR': 1, 'VEC3': 3}[a['type']]
        d = np.dtype(dt[a['componentType']])
        stride = v.get('byteStride', d.itemsize * n)
        raw = np.frombuffer(b, np.uint8, count=v['byteLength'], offset=bin0 + v['byteOffset'])
        arr = np.lib.stride_tricks.as_strided(raw.view(d), shape=(a['count'], n), strides=(stride, d.itemsize)) if n > 1 else raw.view(d)[:a['count']]
        arr = np.array(arr, np.float64)
        if a.get('normalized'):
            arr = np.maximum(arr / {5120: 127, 5122: 32767}[a['componentType']], -1)
        return arr

    p = gl['meshes'][0]['primitives'][0]
    V, N, F = get(p['attributes']['POSITION']), get(p['attributes']['NORMAL']), get(p['indices']).astype(np.int64).reshape(-1, 3)
    node = gl['nodes'][0]
    V = V * np.array(node.get('scale', [1, 1, 1])) + np.array(node.get('translation', [0, 0, 0]))
    return V, N / np.maximum(np.linalg.norm(N, axis=1, keepdims=True), 1e-12), F


# ---------------------------------------------------------------------------------------------------------------
# The pipeline


def level_frame(lm, eye_y, chin_y, keep_roll):
    """Where the GLB frame sits on the photo: origin (px), unit axes ex (GLB +x) and ey (GLB +y, up), px per unit."""
    er, el = lm[[33, 133], :2].mean(0), lm[[263, 362], :2].mean(0)
    roll = math.atan2(el[1] - er[1], el[0] - er[0])
    th = roll * (1 - keep_roll)
    ex = np.array([math.cos(th), math.sin(th)])
    ey = np.array([math.sin(th), -math.cos(th)])
    mid = (er + el) / 2
    S = float(np.dot(mid - lm[CHIN, :2], ey) / (eye_y - chin_y))
    origin = mid - ey * S * eye_y
    return origin, ex, ey, S, roll


def warp(img, origin, ex, ey, S, res, order=1):
    X0, X1, Y0, Y1 = EXT
    W, H = int(round((X1 - X0) * res)), int(round((Y1 - Y0) * res))
    x = X0 + (np.arange(W) + 0.5) / res
    y = Y1 - (np.arange(H) + 0.5) / res
    xx, yy = np.meshgrid(x, y)
    u = origin[0] + S * (xx * ex[0] + yy * ey[0])
    v = origin[1] + S * (xx * ex[1] + yy * ey[1])
    chans = img[..., None] if img.ndim == 2 else img
    out = np.stack([ndi.map_coordinates(chans[..., c].astype(np.float32), [v - 0.5, u - 0.5], order=order, mode='nearest') for c in range(chans.shape[-1])], -1)
    return out[..., 0] if img.ndim == 2 else out


class Grid:
    def __init__(self, res):
        X0, X1, Y0, Y1 = EXT
        self.res = res
        self.W, self.H = int(round((X1 - X0) * res)), int(round((Y1 - Y0) * res))
        self.x = X0 + (np.arange(self.W) + 0.5) / res
        self.y = Y1 - (np.arange(self.H) + 0.5) / res
        self.X, self.Y = np.meshgrid(self.x, self.y)

    def to_px(self, xy):
        X0, _, _, Y1 = EXT
        return np.stack([(xy[..., 0] - X0) * self.res, (Y1 - xy[..., 1]) * self.res], -1)

    def from_px(self, uv):
        X0, _, _, Y1 = EXT
        return np.stack([X0 + uv[..., 0] / self.res, Y1 - uv[..., 1] / self.res], -1)

    def sample(self, img, xy, order=1):
        p = self.to_px(np.asarray(xy, np.float64))
        return ndi.map_coordinates(img, [p[..., 1] - 0.5, p[..., 0] - 0.5], order=order, mode='nearest')


def fit_affine_robust(x, y, iters=6):
    w = np.ones_like(x)
    a, b = 1.0, 0.0
    for _ in range(iters):
        A = np.stack([x, np.ones_like(x)], 1) * w[:, None]
        a, b = np.linalg.lstsq(A, y * w, rcond=None)[0]
        r = y - (a * x + b)
        s = 1.4826 * np.median(np.abs(r)) + 1e-9
        w = np.clip(1 - (r / (3.0 * s)) ** 2, 0, 1) ** 2  # Tukey biweight
    return a, b, r, w


def frame_ridges(g: Grid, Hd, mask):
    """The glasses' rims stand out of the depth map as thin ridges: a positive high-pass of the depth."""
    base = blur_masked(Hd, mask, 0.006 * g.res)
    return ndi.gaussian_filter(np.clip(Hd - base, 0, None) * mask, 0.0015 * g.res)


def fit_frames(g: Grid, ridge, lm, log_fn):
    """One rounded rectangle per lens: each rim edge from a 1-D ridge profile, then a joint refinement."""
    frames = []
    mid_x = lm[[168, 6, 197], 0].mean()
    for side, eye, brow, outer, inner in (('R', EYE_R, BROW_R, 33, 133), ('L', EYE_L, BROW_L, 263, 362)):
        P = lm[eye, :2]
        ec = P.mean(0)
        xo, xi = lm[outer, 0], lm[inner, 0]
        ew = abs(xo - xi)
        sg = np.sign(xo - xi)  # outward
        brow_y = lm[brow, 1].mean()
        # top and bottom rims: profile along y, averaged across the eye's width
        xs = np.linspace(min(xo, xi) + 0.1 * ew, max(xo, xi) - 0.1 * ew, 24)
        ys = np.linspace(ec[1] - 1.4 * ew, brow_y + 0.3 * ew, 260)
        XX, YY = np.meshgrid(xs, ys)
        py = g.sample(ridge, np.stack([XX, YY], -1)).mean(1)
        up = ys > ec[1] + 0.2 * ew
        dn = ys < ec[1] - 0.3 * ew
        top = ys[up][np.argmax(py[up])]
        bot = ys[dn][np.argmax(py[dn])]
        # outer and inner rims: profile along x, averaged over the lens's middle band
        hgt = top - bot
        ys2 = np.linspace(bot + 0.3 * hgt, top - 0.3 * hgt, 16)
        xs2 = np.linspace(xi - sg * 0.9 * ew, xo + sg * 1.0 * ew, 320)
        XX, YY = np.meshgrid(xs2, ys2)
        px = g.sample(ridge, np.stack([XX, YY], -1)).mean(0)
        o_ok = sg * (xs2 - xo) > -0.05 * ew
        i_ok = (sg * (xs2 - xi) < 0.15 * ew) & (sg * (xs2 - mid_x) > 0.02)
        x_out = xs2[o_ok][np.argmax(px[o_ok])]
        x_in = xs2[i_ok][np.argmax(px[i_ok])]
        cx, cy, hx, hy = (x_out + x_in) / 2, (top + bot) / 2, abs(x_out - x_in) / 2, hgt / 2

        def score(q):
            cx_, cy_, hx_, hy_, r_, rot_ = q
            if hx_ < 0.3 * ew or hy_ < 0.2 * ew or abs(rot_) > 0.2 or r_ < 0.02 * ew or r_ > min(hx_, hy_):
                return 1e3
            v = g.sample(ridge, round_box_outline(cx_, cy_, hx_, hy_, r_, rot_))
            return -(v.mean() + 0.5 * np.percentile(v, 20))

        q0 = max(([cx, cy, hx, hy, r * min(hx, hy), 0.0] for r in (0.1, 0.2, 0.3, 0.45, 0.6)), key=lambda q: -score(q))
        res = optimize.minimize(score, np.array(q0), method='Nelder-Mead', options={'xatol': 1e-5, 'fatol': 1e-8, 'maxiter': 2000, 'initial_simplex': None})
        q = res.x if res.fun < score(q0) else np.array(q0)
        frames.append(dict(zip(('cx', 'cy', 'hx', 'hy', 'r', 'rot'), map(float, q))))
        frames[-1]['ew'] = ew
        frames[-1]['inner'] = x_in
    # the frame is one rigid object: refit both lenses together with a shared size and corner (each keeps its own
    # centre and turn), starting from the larger lens, so a weak rim on one side cannot shrink that lens
    fr, fl = frames
    ew = (fr['ew'] + fl['ew']) / 2
    # glasses are made about as wide as the face: a weak prior puts the outer rims near the face oval at the temples
    # (the depth model often shows a second ridge just inside the outer rim, where the lens edge is)
    oval_r = lm[[127, 162], 0].mean() - 0.005
    oval_l = lm[[356, 389], 0].mean() + 0.005

    def joint(q):
        cxr, cyr, cxl, cyl, hx, hy, r, rr, rl = q
        if hx < 0.3 * ew or hy < 0.2 * ew or r < 0.02 * ew or r > min(hx, hy) or max(abs(rr), abs(rl)) > 0.15:
            return 1e3
        vr = g.sample(ridge, round_box_outline(cxr, cyr, hx, hy, r, rr))
        vl = g.sample(ridge, round_box_outline(cxl, cyl, hx, hy, r, rl))
        prior = 0.00065 * (((cxr - hx - oval_r) / 0.02) ** 2 + ((cxl + hx - oval_l) / 0.02) ** 2)
        return -(vr.mean() + vl.mean() + 0.5 * (np.percentile(vr, 20) + np.percentile(vl, 20))) + prior

    best = None
    starts = [max(fr['hx'], fl['hx']), (fr['hx'] + fl['hx']) / 2, ((fr['inner'] - oval_r) + (oval_l - fl['inner'])) / 4]
    for hx in starts:
        # grow each lens outward from its detected inner rim
        sr, sl = -1, 1
        q0 = np.array([fr['inner'] + sr * hx, fr['cy'], fl['inner'] + sl * hx, fl['cy'], hx, (fr['hy'] + fl['hy']) / 2, (fr['r'] + fl['r']) / 2, fr['rot'], fl['rot']])
        res = optimize.minimize(joint, q0, method='Nelder-Mead', options={'xatol': 1e-5, 'fatol': 1e-8, 'maxiter': 4000})
        if best is None or res.fun < best.fun:
            best = res
    cxr, cyr, cxl, cyl, hx, hy, r, rr, rl = best.x
    frames = [dict(cx=cxr, cy=cyr, hx=hx, hy=hy, r=r, rot=rr), dict(cx=cxl, cy=cyl, hx=hx, hy=hy, r=r, rot=rl)]
    for side, f in zip('RL', frames):
        log_fn('  frame %s: x %.3f..%.3f  y %.3f..%.3f  corner %.3f  turn %.1f°' % (side, f['cx'] - f['hx'], f['cx'] + f['hx'], f['cy'] - f['hy'], f['cy'] + f['hy'], f['r'], math.degrees(f['rot'])))
    log_fn('  frame ridge score %.4f' % -best.fun)
    return frames


def inflate(s, rad, amp):
    """Rounded-edge profile from the distance to the silhouette: a quarter-ellipse of width rad and height amp."""
    t = np.clip(s / rad, 0, 1)
    return amp * np.sqrt(np.clip(1 - (1 - t) ** 2, 0, 1))


def clean_mask(m, g, smooth):
    m = ndi.gaussian_filter(m.astype(np.float32), smooth * g.res) > 0.5
    lab, n = ndi.label(m)
    if n > 1:
        m = lab == (np.argmax(ndi.sum(m, lab, range(1, n + 1))) + 1)
    return ndi.binary_fill_holes(m)


def largest(m):
    lab, n = ndi.label(m)
    if n > 1:
        m = lab == (np.argmax(ndi.sum(m, lab, range(1, n + 1))) + 1)
    return m


def oval_width_at(lm, y):
    """x extent of the landmark face oval at height y (GLB units)."""
    P = lm[FACE_OVAL, :2]
    xs = []
    for i in range(len(P)):
        a, b = P[i], P[(i + 1) % len(P)]
        if (a[1] - y) * (b[1] - y) <= 0 and a[1] != b[1]:
            xs.append(a[0] + (y - a[1]) / (b[1] - a[1]) * (b[0] - a[0]))
    return (min(xs), max(xs)) if len(xs) >= 2 else (P[:, 0].min(), P[:, 0].max())


def hair_locks(g: Grid, lum, hair_m, wav_lo, wav_hi, flow_len):
    """Broad locks: the photo's light and dark at the scale of a lock, drawn out along the hair's flow (the
    structure tensor of its brightness), soft-clipped into rounded crests. Worked at 200 px per unit."""
    r2 = 200
    k = r2 / g.res
    lum2 = ndi.zoom(lum, k, order=1)
    hm2 = ndi.zoom(hair_m.astype(np.float32), k, order=1) > 0.5
    sm = ndi.gaussian_filter(lum2, 0.006 * r2)
    gx, gy = ndi.sobel(sm, 1), ndi.sobel(sm, 0)
    # only gradients well inside the hair: the edge against skin or background would line the flow up with the outline
    inner = ndi.binary_erosion(hm2, iterations=max(1, int(0.02 * r2)))
    cover = np.maximum(blur_masked(inner.astype(np.float64), hm2, 0.035 * r2), 1e-3)
    Jxx, Jxy, Jyy = (blur_masked(np.where(inner, v, 0.0), hm2, 0.035 * r2) / cover for v in (gx * gx, gx * gy, gy * gy))
    th = 0.5 * np.arctan2(2 * Jxy, Jxx - Jyy)  # the brightness gradient's orientation: strands run across it
    fx, fy = -np.sin(th), np.cos(th)
    bp = blur_masked(lum2, hm2, wav_lo / 2.5 * r2) - blur_masked(lum2, hm2, wav_hi / 2.5 * r2)
    lic = line_integral(np.where(hm2, bp, 0.0), fx, fy, flow_len * r2)
    lic = np.where(hm2, lic, 0.0)
    lic /= np.percentile(np.abs(lic[hm2]), 90) + 1e-9 if hm2.any() else 1.0
    crest = np.tanh(1.3 * lic)
    crest = blur_masked(crest, hm2, 0.004 * r2)
    out = ndi.zoom(crest, (g.H / crest.shape[0], g.W / crest.shape[1]), order=1)
    return out[:g.H, :g.W] if out.shape[0] >= g.H and out.shape[1] >= g.W else np.pad(out, ((0, max(0, g.H - out.shape[0])), (0, max(0, g.W - out.shape[1]))), mode='edge')[:g.H, :g.W]


def build_head(photo: Path, args, models):
    t0 = time.time()
    rgb0 = np.asarray(ImageOps.exif_transpose(Image.open(photo)).convert('RGB'))
    lm0, _ = face_landmarks(rgb0, models['face_landmarker.task'])
    origin, ex, ey, S, roll = level_frame(lm0, args.eye_y, args.chin_y, args.keep_roll)
    log(f'photo {rgb0.shape[1]}×{rgb0.shape[0]}: {S * (args.eye_y - args.chin_y):.0f} px from eyes to chin, head roll {math.degrees(roll):.1f}° (kept {args.keep_roll:.0%})')
    g = Grid(args.res)
    res = g.res
    crop = np.clip(warp(rgb0, origin, ex, ey, S, res, order=3), 0, 255).astype(np.uint8)
    # landmarks again on the levelled crop (cleaner), in GLB units; segmentation and depth on the crop
    lmc, _ = face_landmarks(crop, models['face_landmarker.task'])
    lm = np.zeros_like(lmc)
    lm[:, :2] = g.from_px(lmc[:, :2])
    lm[:, 2] = -lmc[:, 2] / res  # +z toward the viewer
    conf = segment(crop, models['selfie_multiclass_256x256.tflite'])
    d = relative_depth(crop, args.device, tta=not args.no_tta)
    log(f'  landmarks, segmentation and depth: {time.time() - t0:.1f}s')
    X, Y = g.X, g.Y
    hair_p, body_p, face_p, other_p = conf[1], conf[2], conf[3], conf[5]
    chin_y = float(lm[CHIN, 1])

    # ---- the upper head (hair, face, ears, glasses) ------------------------------------------------------------
    U = clean_mask((hair_p + face_p + other_p) > 0.5, g, args.mask_smooth)
    U = ndi.binary_opening(U, iterations=max(1, int(0.005 * res)))
    U = largest(U & (Y > chin_y - 0.012))
    # the hair: the segmenter's edge smoothed over 0.02 units, so the hairline is one clean line, not a jagged crack
    hair_s = blur_masked(hair_p, U, args.hairline_smooth / 2 * res)
    hair_m = (hair_s > 0.5) & U
    hair_m = largest(ndi.binary_closing(ndi.binary_opening(hair_m, iterations=int(0.006 * res)), iterations=int(0.006 * res)) & U)

    # ---- calibration: depth model (relative inverse depth) → GLB units, from the landmarks' depth --------------
    lens_guess = np.zeros(len(lm), bool)
    for eye, brow in ((EYE_R, BROW_R), (EYE_L, BROW_L)):
        P = lm[eye, :2]
        c, ew = P.mean(0), np.ptp(lm[eye, 0])
        lens_guess |= (np.abs(lm[:, 0] - c[0]) < 1.0 * ew) & (lm[:, 1] < lm[brow, 1].max() + 0.01) & (lm[:, 1] > c[1] - 0.9 * ew)
    use = ~lens_guess
    a, b, r, w = fit_affine_robust(g.sample(d, lm[use, :2]), lm[use, 2])
    Hd = a * d + b
    # one depth frame for everything: the temples (face oval by the ears) on the plane z = sil_z
    zt = np.median(lm[TEMPLES, 2])
    shift = args.sil_z - zt
    Hd += shift
    lmz = lm.copy()
    lmz[:, 2] += shift
    log(f'  depth calibration: z = {a:.4f}·d + {b + shift:.4f} over {use.sum()} landmarks, robust residual {np.sqrt(np.average(r ** 2, weights=w + 1e-9)):.4f} units')

    # ---- glasses: fit the rims (the depth model shows them as ridges) ------------------------------------------
    frames = []
    G = np.zeros_like(U, dtype=np.float64)
    if args.glasses != 'off':
        ridge = frame_ridges(g, Hd, (face_p > 0.5) | (other_p > 0.5))
        frames = fit_frames(g, ridge, lmz, log)
        for f in frames:
            sd, _, _ = round_box_sdf(X, Y, f['cx'], f['cy'], f['hx'], f['hy'], f['r'], f['rot'])
            G = np.maximum(G, (sd < args.rim_w * 2.0).astype(np.float64))
    lens_m = G > 0.5

    # ---- the face: the depth model's forms, with its lowest frequencies corrected by the landmark mesh ----------
    tris = mesh_triangles()
    mpd, _, _ = raster(g.to_px(lmz[:, :2]), lmz[:, 2], tris, g.W, g.H)
    mp_ok = np.isfinite(mpd)
    B_mp = blur_masked(np.where(mp_ok, mpd, 0.0), mp_ok, args.base_smooth * res)
    good = mp_ok & ~ndi.binary_dilation(lens_m, iterations=int(0.01 * res))
    C = blur_masked(np.where(good, B_mp - Hd, 0.0), good, args.lowfreq * res)
    Fz = Hd + C
    # under the glasses: the landmark mesh's eye region, offset to meet the face around the frames
    if lens_m.any():
        ring = ndi.binary_dilation(lens_m, iterations=max(2, int(0.008 * res))) & ~lens_m
        off = membrane(np.where(ring, Fz - B_mp, 0.0), lens_m, ~lens_m)
        Fz = np.where(lens_m, B_mp + off, Fz)
        seam = ndi.binary_dilation(lens_m, iterations=4) & ~ndi.binary_erosion(lens_m, iterations=4)
        Fz = np.where(seam, blur_masked(Fz, mp_ok | lens_m, 0.003 * res), Fz)
    sU = ndi.distance_transform_edt(U) / res
    core = ndi.binary_erosion(mp_ok, iterations=int(0.008 * res)) & (sU > args.jaw_edge) & U
    # the rest of the upper head (forehead to the hair, temples, ears, hair): a rounded dome from the silhouette,
    # bent to meet the face (harmonic correction), with the depth model's fine forms (locks, hairline, ears) on top
    I = args.sil_z - 0.03 + inflate(sU, args.dome_r, args.dome_h)
    O = U & ~core
    corr = membrane(np.where(core, Fz - I, 0.0), O, ~O)
    D = Hd - blur_masked(Hd, U, args.detail_sigma * res)
    D *= smoothstep(0.006, 0.03, sU)
    hair_gain = np.where(hair_m, args.hair_detail, args.detail)
    B_U = np.where(core, Fz, I + corr + hair_gain * D * (1 - G))

    # ---- ears: the face-skin pixels outside the face oval between brow and nose base, carved proud of the temple
    oval_in = poly_mask(g, lmz[FACE_OVAL, :2])
    y_hi = float(lmz[[70, 300, 105, 334], 1].mean()) + 0.02
    y_lo = float(lmz[NOSE_BASE, 1]) - 0.035
    xc_face = float(lmz[[168, 6, 197, 1], 0].mean())
    cand = U & ~ndi.binary_dilation(oval_in, iterations=int(0.004 * res)) & (Y < y_hi) & (Y > y_lo) & ((face_p + body_p) > np.maximum(hair_p, 0.3))
    ears = np.zeros_like(U)
    for side in (-1, 1):
        e = largest(cand & (np.sign(X - xc_face) == side))
        e = ndi.gaussian_filter(e.astype(np.float32), 0.008 * res) > 0.5
        if e.sum() / res ** 2 > 0.0015:
            ears |= e
    E_z = np.zeros_like(B_U)
    if ears.any():
        head_side = U & ~ears
        d_in = ndi.distance_transform_edt(~head_side) / res  # inside the ear: distance to the head it grows from
        d_out = np.minimum(sU, ndi.distance_transform_edt(ears) / res)  # inside the ear: distance to its free edge
        base = membrane(np.where(head_side, B_U, 0.0), ears, head_side)  # the temple surface carried under the ear
        taper = smoothstep(y_lo, y_lo + 0.05, Y) * smoothstep(y_hi, y_hi - 0.035, Y)  # rounded top and lobe
        lift = args.ear_proud * smoothstep(0.0, 0.025, d_in) * inflate(d_out, 0.012, 1.0) * (0.35 + 0.65 * taper)
        rim = args.ear_rim * np.exp(-((d_out - 0.007) / 0.005) ** 2) * smoothstep(0.004, 0.02, d_in)
        bowl = -args.ear_bowl * smoothstep(0.010, 0.022, d_out) * smoothstep(0.008, 0.025, d_in)
        E_z = np.where(ears, base + lift + rim + bowl - B_U, 0.0)
        # a crease where the ear meets the cheek and the hair (on both sides of the join)
        d_head = ndi.distance_transform_edt(~ears) / res
        crease = np.exp(-(np.where(ears, d_in, d_head) / 0.005) ** 2) * (d_head < 0.02) * ndi.binary_dilation(ears, iterations=int(0.02 * res))
        E_z -= 0.009 * crease
        log(f'  ears: {ears.sum() / res ** 2 * 1e4:.0f} cm²-units·1e4, carved {args.ear_proud:.3f} proud')
    B_U = B_U + E_z * U

    # ---- hair: rolls over at the (smoothed) hairline, varies in height along it, with broad locks along its flow --
    if hair_m.any():
        skin_side = U & ~hair_m
        d_line = ndi.distance_transform_edt(~skin_side) / res  # inside the hair: distance from the face skin
        d_skin = ndi.distance_transform_edt(~hair_m) / res  # outside the hair: distance from it
        var = 1 + 0.3 * np.tanh(value_noise(X, Y, 0.16, args.seed + 3))
        roll_ = args.hair_t * var * np.sqrt(np.clip(1 - (1 - np.clip(d_line / args.roll_w, 0, 1)) ** 2, 0, 1))
        lum = ndi.median_filter(np.asarray(Image.fromarray(crop).convert('L'), np.float64) / 255.0, size=max(3, int(0.006 * res)))
        locks = hair_locks(g, lum, hair_m, args.lock_lo, args.lock_hi, args.lock_flow)
        locks = args.locks * locks * smoothstep(0.012, 0.05, d_line) * smoothstep(0.006, 0.035, sU)
        B_U = B_U + (roll_ + locks) * hair_m
        # a soft crease on the skin just under the hairline keeps the line readable in flat light
        B_U = B_U - 0.004 * np.exp(-(d_skin / 0.006) ** 2) * skin_side * (Y > lmz[[33, 263], 1].mean())
    B_U = np.where(U, blur_masked(B_U, U, 0.003 * res), B_U)

    # ---- carving: emphasis of the mid frequencies, then features drawn from the landmarks ----------------------
    # soften the skin's fine creases (a young face), keep the big forms, then lift the mid frequencies a little
    k = args.emph
    b0, b1, b2 = blur_masked(B_U, U, 0.004 * res), blur_masked(B_U, U, 0.014 * res), blur_masked(B_U, U, 0.045 * res)
    skin = core & ~hair_m
    Hc = np.where(skin, b0, B_U)
    Hc = Hc + k * 0.5 * (b1 - b2) * U * ~ears
    feats = np.zeros_like(Hc)
    P2 = lambda idx: lmz[idx, :2]
    for eye, upper, lower, brow, iris in ((EYE_R, EYE_R_UPPER, EYE_R_LOWER, BROW_R, IRIS_R), (EYE_L, EYE_L_UPPER, EYE_L_LOWER, BROW_L, IRIS_L)):
        P = P2(eye)
        c = P.mean(0)
        ew, eh = np.ptp(P[:, 0]), max(np.ptp(P[:, 1]), 0.012)
        # socket: a soft hollow around the eye, deepest just under the brow
        rr = np.hypot((X - c[0]) / (0.9 * ew), (Y - (c[1] + 0.3 * eh)) / (0.75 * ew))
        feats -= args.socket * np.exp(-2.0 * rr ** 2)
        # eyeball: a dome inside the lids
        re = np.hypot((X - c[0]) / (0.55 * ew), (Y - c[1]) / (0.7 * eh + 0.004))
        feats += 0.5 * args.socket * np.exp(-1.6 * re ** 2)
        # upper lid: a fold along the lid line; lower lid: a fine groove that frames the eye from below
        dl, _ = polyline_dist(X, Y, P2(upper) + np.array([0, 0.002]))
        feats += args.lid * np.exp(-(dl / 0.0055) ** 2)
        dl2, _ = polyline_dist(X, Y, P2(lower) - np.array([0, 0.003]))
        feats -= args.lid_lo * np.exp(-(dl2 / 0.0045) ** 2)
        # iris: a deep round recess with a broad light-catching peg left in it, as on the real monument, set a touch
        # low so the gaze meets the terrace below
        ic = lmz[iris, :2] - np.array([0, args.gaze * 0.02])
        ir = float(np.mean(np.hypot(*(lmz[iris + 1:iris + 5, :2] - lmz[iris, :2]).T)))
        di = np.hypot(X - ic[0], Y - ic[1])
        feats -= args.iris * smoothstep(1.0 * ir, 0.72 * ir, di)
        feats += 0.75 * args.iris * smoothstep(0.42 * ir, 0.2 * ir, di)
        # eyebrow: a raised band
        B = P2(brow)
        line = (B[:5] + B[5:][::-1]) / 2  # outer → inner
        thick = float(np.mean(np.abs(B[:5, 1] - B[5:][::-1, 1])))
        db, tb = polyline_dist(X, Y, line)
        feats += args.brow * np.exp(-(db / (0.55 * thick + 0.005)) ** 2) * (0.55 + 0.45 * tb)
    lines = []  # narrow grooves and ridges the triangulation should follow (rows of vertices along them, see mesh_head)
    parting = (P2(LIP_UPPER_IN) + P2(LIP_LOWER_IN)) / 2
    dm, tm = polyline_dist(X, Y, parting)
    feats -= args.mouth * (0.75 + 0.5 * (np.abs(tm - 0.5) * 2) ** 2) * np.exp(-(dm / args.mouth_w) ** 2)
    mouth_line = {'pts': parting.copy(), 'hw': 1.3 * args.mouth_w, 'rows': (-1, 0, 1), 'step': 0.006}
    for ids in NOSTRILS:
        P = P2(list(ids))
        c = P[:3].mean(0)
        feats -= args.nostril * np.exp(-np.hypot((X - c[0]) / 0.015, (Y - c[1]) / 0.009) ** 2)
    Hc = Hc + feats * U

    # ---- the glasses' rims as raised ridges, the bridge, and the temple arms -----------------------------------
    glass = np.zeros_like(Hc)
    if frames:
        for f in frames:
            sd, lx, ly = round_box_sdf(X, Y, f['cx'], f['cy'], f['hx'], f['hy'], f['r'], f['rot'])
            top = smoothstep(-0.2 * f['hy'], 0.65 * f['hy'], ly)  # the top bar is the heavier browline
            hw = args.rim_w * (0.62 + 0.78 * top)  # the lower rim kept slight: seen from below it must not hide the eye
            glass = np.maximum(glass, smoothstep(1.0, 0.4, np.abs(sd) / hw) * args.rim_h * (args.rim_low + (1.3 - args.rim_low) * top))
            ol = round_box_outline(f['cx'], f['cy'], f['hx'], f['hy'], f['r'], f['rot'])
            _, _, oly = round_box_sdf(ol[:, 0], ol[:, 1], f['cx'], f['cy'], f['hx'], f['hy'], f['r'], f['rot'])
            ohw = args.rim_w * (0.62 + 0.78 * smoothstep(-0.2 * f['hy'], 0.65 * f['hy'], oly))
            lines.append({'pts': ol, 'hw': ohw, 'rows': (-1.0, -0.4, 0.4, 1.0), 'step': 0.008, 'closed': True})

        def corner(f, sx, sy):
            c, s_ = math.cos(f['rot']), math.sin(f['rot'])
            px, py = sx * f['hx'], sy * (f['hy'] - 0.5 * f['r'])
            return np.array([f['cx'] + px * c - py * s_, f['cy'] + px * s_ + py * c])

        fr, fl = frames
        a_, b_ = corner(fr, 1, 0.6), corner(fl, -1, 0.6)
        m_ = (a_ + b_) / 2 + np.array([0, 0.01])
        bridge = np.array([a_, (a_ + m_) / 2 + [0, 0.003], m_, (b_ + m_) / 2 + [0, 0.003], b_])
        dbr, _ = polyline_dist(X, Y, bridge)
        glass = np.maximum(glass, smoothstep(1.0, 0.4, dbr / (0.7 * args.rim_w)) * args.rim_h * 0.95)
        lines.append({'pts': bridge, 'hw': 0.7 * args.rim_w, 'rows': (-1.0, -0.4, 0.4, 1.0), 'step': 0.008})
        for f, sx, ear in ((fr, -1, 234), (fl, 1, 454)):
            p = corner(f, sx, 0.8)
            q = np.array([lmz[ear, 0] + sx * 0.012, p[1] - 0.012])
            da, ta = seg_dist(X, Y, p, q)
            glass = np.maximum(glass, smoothstep(1.0, 0.4, da / (0.65 * args.rim_w)) * args.rim_h * (1 - 0.4 * ta))
            lines.append({'pts': np.array([p, q]), 'hw': 0.65 * args.rim_w, 'rows': (-1.0, -0.4, 0.4, 1.0), 'step': 0.008})
    Z_U = Hc + glass * U

    # ---- the smile, pre-compensated for the view from below ----------------------------------------------------
    # Seen from an angle phi under the face, a point's height on screen goes as y·cos(phi) + z·sin(phi): the mouth
    # corners, set back from the middle of the lips, sink below it and the smile turns into a frown. Lift the corners
    # and bring them forward until they still sit `--smile` above the middle at --smile-angle under the face.
    mid = lmz[[13, 14], :2].mean(0)
    z_mid = float(g.sample(Z_U, mid[None])[0])
    ph = math.radians(args.smile_angle)
    er_g, el_g = lmz[[33, 133], :2].mean(0), lmz[[263, 362], :2].mean(0)
    a_eye = math.atan2(el_g[1] - er_g[1], el_g[0] - er_g[0])
    up_f = np.array([-math.sin(a_eye), math.cos(a_eye)])  # the face's own up: with a kept head tilt, the smile tilts too
    smile = {}
    for cid, sx in zip(MOUTH_CORNERS, (-1, 1)):
        cpt = lmz[cid, :2]
        z_c = float(g.sample(Z_U, cpt[None])[0])
        dz = max(0.0, z_mid - z_c - args.corner_fwd)
        lift = max(0.0, (args.smile + dz * math.sin(ph)) / math.cos(ph) - float((cpt - mid) @ up_f))
        smile[cid] = (cpt, sx, min(lift, 0.04))
    dy_f = np.zeros_like(Z_U)
    dz_f = np.zeros_like(Z_U)
    for cid, (cpt, sx, lift) in smile.items():
        gss = np.exp(-((X - cpt[0]) / 0.042) ** 2 - ((Y - cpt[1]) / 0.034) ** 2)
        dy_f += lift * gss
        dz_f += args.corner_fwd * gss
    rows = (EXT[3] - Y) * res - 0.5 + dy_f * res
    cols = (X - EXT[0]) * res - 0.5
    Z_U = np.where(dy_f > 1e-5, ndi.map_coordinates(Z_U, [rows, cols], order=1, mode='nearest'), Z_U) + dz_f * U
    mouth_line['pts'][:, 1] += g.sample(dy_f, mouth_line['pts'])  # the backward map moved everything up by dy_f
    lines.append(mouth_line)
    # short upturned creases at the corners (the smile lines), cut where the lifted corners now are
    for cid, (cpt, sx, lift) in smile.items():
        p0 = cpt + np.array([sx * 0.004, lift + 0.003])
        p1 = p0 + np.array([sx * 0.016, 0.026])
        dc, tc = seg_dist(X, Y, p0, p1)
        Z_U -= args.crease * np.exp(-(dc / 0.004) ** 2) * np.sin(np.pi * np.clip(tc, 0, 1)) ** 0.7 * U
        lines.append({'pts': np.array([p0, p1]), 'hw': 0.005, 'rows': (-1, 0, 1), 'step': 0.005})
    log('  smile: corners lifted %s' % ', '.join(f'{v[2]:.3f}' for v in smile.values()))

    # ---- under the chin: the shelf slopes back into the neck instead of dropping off it ------------------------
    xc = float(lmz[CHIN, 0])
    jl, jr = oval_width_at(lmz, chin_y + 0.1)
    jaw_w = jr - jl
    r_n = args.neck_w * jaw_w / 2
    ys_low = np.where(U.any(0), EXT[3] - (g.H - np.argmax(U[::-1], 0) - 0.5) / res, np.inf)  # U's lower edge per column

    # ---- the neck: a narrow column behind the jaw, without the depth model's lumps --------------------------------
    Nk = (np.abs(X - xc) < r_n) & (Y < chin_y + 0.14) & (Y > args.collar_bot + 0.02)
    u = np.clip((X - xc) / r_n, -1, 1)
    Z_N = args.sil_z - 0.04 + args.neck_h * np.sqrt(np.clip(1 - u ** 2, 0, 1))
    # below the collar's top the neck goes into the coat: it sinks behind the collar's front instead of running on
    # down to the foot (where its end would face down, a dark arch from the terrace)
    Z_N = Z_N - 0.25 * smoothstep(args.collar_top - 0.04, args.collar_top - 0.2, Y)

    # ---- the collar: roughed-out coat collar and shoulders the neck rises from, covering the granite block under the
    # head. The shoulders slope away from the neck and round back into the rock, so it reads as a bust, not a plinth.
    ax = np.abs(g.x - xc)
    top = args.collar_top + 0.012 * np.tanh(value_noise(g.x, 0 * g.x, 0.13, args.seed + 11, 1))
    top = top - args.shoulder_drop * smoothstep(r_n + 0.03, args.collar_w, ax) ** 1.5
    top = np.minimum(top, ys_low - args.collar_gap)  # stays clear of the jaw, which bows forward over it
    Rm = (np.abs(X - xc) < args.collar_w) & (Y < top[None, :]) & (Y > args.collar_bot)
    Rm = ndi.gaussian_filter(Rm.astype(np.float32), 0.02 * res) > 0.5
    dR = ndi.distance_transform_edt(Rm) / res
    zf = args.collar_z - (args.collar_z - args.collar_sink) * smoothstep(-0.6, args.collar_bot + 0.03, Y)
    zf = zf - args.shoulder_back * ((X - xc) / args.collar_w) ** 2
    # the lapels: from beside the neck down toward the middle, each lying a little proud of the coat beyond it
    lap_t = np.clip((args.collar_top - 0.02 - Y) / 0.3, 0, 1)
    lap_x = r_n + 0.03 - (r_n - 0.06) * lap_t  # the lapel's inner edge, closing in going down
    zf = zf + 0.014 * smoothstep(lap_x - 0.008, lap_x + 0.008, np.abs(X - xc)) * smoothstep(lap_x + 0.2, lap_x + 0.1, np.abs(X - xc)) * (Y < args.collar_top)
    rough = 0.012 * value_noise(X, Y, 0.2, args.seed + 7) + 0.004 * value_noise(X, Y, 0.08, args.seed + 8)
    Z_R = -0.12 + (zf + 0.12) * inflate(dR, 0.05, 1.0) + rough * inflate(dR, 0.04, 1.0)
    # a coat collar's roll round the neck (the real monument roughed out Washington's collar and lapels)
    dn = np.abs(np.hypot((X - xc) / (r_n + 0.03), np.maximum(0, Y - (args.collar_top - 0.04)) / 0.06) - 1)
    Z_R = Z_R + 0.018 * np.exp(-(dn / 0.18) ** 2) * (Y < args.collar_top + 0.02) * (Y > -0.66) * inflate(dR, 0.03, 1.0)
    Z_low = np.where(Nk & Rm, smooth_max(Z_N, Z_R, 0.03), np.where(Nk, Z_N, Z_R))
    low_m = Nk | Rm

    # ---- assemble -----------------------------------------------------------------------------------------------
    Z = np.where(low_m, Z_low, -np.inf)
    Z = np.where(U, np.maximum(Z_U, np.where(Nk, Z_N, -np.inf)), Z)
    M = U | low_m
    # under the chin: z may not fall faster than --chin-slope per unit going down (a sloped shelf into the neck)
    band = (np.abs(X - xc) < r_n + 0.04) & (Y < chin_y + 0.03) & (Y > args.collar_bot + 0.02) & M
    r0, r1 = int((EXT[3] - (chin_y + 0.03)) * res), int((EXT[3] - (args.collar_bot + 0.02)) * res)
    # steeper toward the band's sides, so the shelf narrows going down like a throat (no wall at its edges)
    step = args.chin_slope / res * (1 + 3 * smoothstep(r_n - 0.06, r_n + 0.04, np.abs(g.x - xc)))
    for rr_ in range(max(r0, 1), min(r1, g.H)):
        cand_ = Z[rr_ - 1] - step
        Z[rr_] = np.where(band[rr_] & np.isfinite(Z[rr_ - 1]), np.maximum(Z[rr_], cand_), Z[rr_])
    # lean weights (1: bows with the head; 0: stays in the rock), before the fillet
    y_p = chin_y + args.pivot_dy
    wN = smoothstep(y_p - args.bend, y_p, Y)
    Wl = np.where(U, 1.0, np.where(Nk & (Z_N >= Z_R - 1e-6) | (Nk & ~Rm), wN, 0.0))
    Wl = np.where(M, Wl, 0.0)

    # ---- the rock fillet round the outline: back into the cliff, a sloping roof above the bowed crown -----------
    d_out, near = ndi.distance_transform_edt(~M, return_indices=True)
    d_out = d_out / res
    Wf = args.fillet + args.roof * smoothstep(0.15, 0.55, Y)
    Wf = np.minimum(Wf, np.maximum(args.fillet, args.roof_top - Y))
    t = np.clip(d_out / Wf, 0, 1)
    F_m = ~M & (d_out < Wf)
    z_edge = Z[near[0], near[1]]
    noise_f = 0.02 * value_noise(X, Y, 0.09, args.seed + 21) * np.sin(np.pi * t) ** 0.7
    z_fil = z_edge + (args.dive_z - z_edge) * (1.5 * t - 0.5 * t * t) + noise_f
    Z = np.where(F_m, z_fil, Z)
    Wl = np.where(F_m, Wl[near[0], near[1]] * (1 - smoothstep(0.0, 1.0, t)), Wl)
    dom = M | F_m
    Wl = np.where(dom, blur_masked(Wl, dom, 0.012 * res), 0.0)
    Tf = np.where(F_m, t, 0.0)
    Z = np.where(F_m, blur_masked(np.where(dom, Z, 0), F_m | ndi.binary_dilation(F_m, iterations=2) & M, 0.004 * res), Z)

    # ---- where the triangles should go -------------------------------------------------------------------------
    feat_m = ndi.binary_dilation(lens_m, iterations=int(0.012 * res)) | ears
    for ids, rad in ((LIP_OUTER, 0.035), (NOSE, 0.04), (EYE_R + EYE_L, 0.03)):
        for p in lmz[ids, :2]:
            feat_m |= np.hypot(X - p[0], Y - p[1]) < rad
    fine_m = (Y < float(lmz[NOSE_BASE, 1]) + 0.01) & (Y > chin_y - 0.1) & (np.abs(X - xc) < 0.5 * jaw_w + 0.03) & M
    wgt = np.where(U, 1.0, np.where(low_m, args.w_collar, args.w_fillet)) + args.w_feat * feat_m
    info = {'roll_deg': math.degrees(roll), 'calib': (float(a), float(b + shift)), 'frames': frames,
            'nose_z': float(g.sample(Z, lmz[NOSE_TIP:NOSE_TIP + 1, :2])[0]), 'chin_z': float(g.sample(Z, lmz[CHIN:CHIN + 1, :2])[0]),
            'jaw_w': jaw_w, 'neck_w': 2 * r_n}
    log(f'  nose tip z {info["nose_z"]:.3f}, chin z {info["chin_z"]:.3f}, jaw {jaw_w:.3f} wide, neck {2 * r_n:.3f} ({time.time() - t0:.1f}s)')
    eye_y = float(lmz[EYE_R + EYE_L, 1].mean())
    deform = {'eye_y': eye_y, 'chin_y': chin_y, 'stretch': args.stretch, 'pitch': args.pitch, 'y_p': y_p, 'z_p': args.pivot_z,
              'neck_lo': args.collar_top - 0.06}
    return {'g': g, 'Z': Z, 'dom': dom, 'M': M, 'U': U, 'hair': hair_m, 'lens': lens_m, 'ears': ears, 'crop': crop, 'lm': lmz,
            'info': info, 'Hd': Hd, 'B': B_U, 'W': Wl, 'T': Tf, 'wgt': wgt, 'fine': fine_m, 'deform': deform, 'lines': lines}


def stretch_dy(y, p):
    """How far the face-lengthening moves a point at height y: the face below the eyes is scaled by (1 + e·ramp),
    ramp 0 → 1 over 0.15 units under the eyes; under the chin the shift stays constant, then fades out down the neck
    so the collar stays where it is."""
    e, ye, yc, ylo = p['stretch'], p['eye_y'], p['chin_y'], p['neck_lo']
    v = np.clip(y, yc - 0.02, ye)
    u = (ye - v) / 0.15
    # 0.15 × the integral of the ramp (smoothstep, then 1) from 0 to u
    integral = np.where(u < 1, u ** 3 - 0.5 * u ** 4, u - 0.5)
    return -e * 0.15 * integral * np.where(y < yc - 0.02, smoothstep(ylo, yc - 0.02, y), 1.0)


def deform_points(x, y, z, w, p):
    """The carving's view compensation, applied to points of the flat heightfield: lengthen the face below the eyes,
    then bow the head forward by w·pitch about the top of the neck (w is 1 on the head, 0 in the collar and the rock)."""
    y1 = y + stretch_dy(y, p)
    yp = p['y_p'] + float(stretch_dy(np.array(p['y_p']), p))
    a = np.radians(p['pitch']) * w
    ry, rz = y1 - yp, z - p['z_p']
    return x, yp + ry * np.cos(a) - rz * np.sin(a), p['z_p'] + ry * np.sin(a) + rz * np.cos(a)


def mesh_head(out, args, log_fn=log):
    """Adaptive triangulation inside the outline (greedy insertion of the worst-fitting samples into a Delaunay
    triangulation, after Garland and Heckbert, with the outline's edges kept as the boundary), the view compensation
    applied, normals from the deformed heightfield, then a hidden wall from the outline down to the back plane and a
    cap that closes it. Returns vertices, normals and triangles (counter-clockwise seen from outside)."""
    from scipy.spatial import Delaunay

    g = out['g']
    X0, X1, Y0, Y1 = EXT
    k = args.mesh_res / g.res
    dom0 = out['dom']
    Zfill = np.where(dom0, out['Z'], 0.0)
    near = ndi.distance_transform_edt(~dom0, return_distances=False, return_indices=True)
    Zfill = Zfill[near[0], near[1]]  # carried outward so samples by the edge interpolate cleanly
    Zs = ndi.zoom(ndi.gaussian_filter(Zfill, 0.5 / k), k, order=1)
    h, w = Zs.shape
    Ms = ndi.zoom(dom0.astype(np.float32), k, order=1) > 0.5
    Ws = ndi.zoom(out['W'], k, order=1)
    Ts = ndi.zoom(out['T'], k, order=1)
    wgt = ndi.zoom(out['wgt'], k, order=1)
    fine = ndi.zoom(out['fine'].astype(np.float32), k, order=1) > 0.5
    xs = X0 + (np.arange(w) + 0.5) * (X1 - X0) / w
    ys = Y1 - (np.arange(h) + 0.5) * (Y1 - Y0) / h
    XX, YY = np.meshgrid(xs, ys)
    res_m = w / (X1 - X0)

    def sample(img, P):
        return ndi.map_coordinates(img, [(Y1 - P[:, 1]) * res_m - 0.5, (P[:, 0] - X0) * res_m - 0.5], order=1, mode='nearest')

    # the outline: smoothed, resampled at --edge, counter-clockwise
    loop = contour_loop(Ms)
    loop = np.stack([X0 + (loop[:, 0] + 0.5) / res_m, Y1 - (loop[:, 1] + 0.5) / res_m], 1)
    B = smooth_resample_loop(loop, args.edge, 0.012)
    if signed_area(B) < 0:
        B = B[::-1]
    nb = len(B)
    inside_px = points_in_poly(np.c_[XX.ravel(), YY.ravel()], B).reshape(h, w)
    # interior samples keep clear of the outline, so its edges stay Delaunay edges (each one's diametral circle empty)
    d_in = ndi.distance_transform_edt(inside_px) / res_m
    clear = d_in >= 0.72 * args.edge
    cand_m = clear & Ms
    # feature-aligned vertices: rows along the narrow grooves and ridges (the mouth, the smile creases, the glasses'
    # rims, bridge and arms), placed exactly rather than on the sampling grid, so the triangles run along them instead
    # of zig-zagging across; grid samples keep off them (no slivers)
    Fp = feature_points(out.get('lines', []))
    if len(Fp):
        Fp = Fp[points_in_poly(Fp, B) & (sample(d_in, Fp) >= 0.72 * args.edge)]
        q_ = np.round(Fp / 0.0012)
        _, first = np.unique(q_, axis=0, return_index=True)
        Fp = Fp[np.sort(first)]
        near_f = np.zeros((h, w), bool)
        near_f[np.clip(np.floor((Y1 - Fp[:, 1]) * res_m).astype(int), 0, h - 1), np.clip(np.floor((Fp[:, 0] - X0) * res_m).astype(int), 0, w - 1)] = True
        cand_m &= ~ndi.binary_dilation(near_f, iterations=1)
    Zf = sample(Zs, Fp) if len(Fp) else np.zeros(0)
    pts_all = np.stack([XX.ravel(), YY.ravel()], 1)
    zz, ww, cand = Zs.ravel(), wgt.ravel(), cand_m.ravel()
    seed = np.zeros((h, w), bool)
    st = max(2, int(0.05 * res_m))
    seed[::st, ::st] = True
    sf = max(2, int(args.fine_step * res_m))
    fine_seed = np.zeros((h, w), bool)
    fine_seed[::sf, ::sf] = True
    fine_seed[sf // 2::sf, sf // 2::sf] = True
    seed = (seed | (fine_seed & fine)) & cand_m
    chosen = seed.ravel().copy()
    n_wall = nb + nb // args.back_step
    n_cap = nb // args.back_step - 2
    target = min(args.tris, 14000) - n_wall - n_cap
    it = 0
    while True:
        it += 1
        idx = np.nonzero(chosen)[0]
        P = np.vstack([B, Fp, pts_all[idx]])
        Zp = np.r_[sample(Zs, B), Zf, zz[idx]]
        tri = Delaunay(P)
        S = tri.simplices
        cen = P[S].mean(1)
        ci = np.clip(((Y1 - cen[:, 1]) * res_m).astype(int), 0, h - 1) * w + np.clip(((cen[:, 0] - X0) * res_m).astype(int), 0, w - 1)
        kept = inside_px.ravel()[ci]
        ntri = int(kept.sum())
        if ntri >= target - 30 or it > 90:
            break
        simp = tri.find_simplex(pts_all)
        Tt = tri.transform[np.maximum(simp, 0)]
        bb = np.einsum('nij,nj->ni', Tt[:, :2], pts_all - Tt[:, 2])
        zi = (np.c_[bb, 1 - bb.sum(1)] * Zp[S[np.maximum(simp, 0)]]).sum(1)
        err = np.minimum(np.abs(zz - zi), 0.05) * ww
        err[chosen | ~cand | (simp < 0)] = 0
        order = np.lexsort((err, simp))
        last = np.r_[np.nonzero(np.diff(simp[order]))[0], len(order) - 1]
        cnd = order[last]
        cnd = cnd[err[cnd] > 1e-6]
        if not len(cnd):
            break
        kk = int(max(1, min(len(cnd), 0.45 * (target - ntri), 0.3 * chosen.sum() + 20)))  # about 2 triangles a point
        chosen[cnd[np.argsort(-err[cnd])[:kk]]] = True
    # final selection: exact inside test against the outline polygon
    S = S[points_in_poly(cen, B)]
    if len(S) > target:
        log_fn(f'  warning: {len(S)} relief triangles, over the {target} planned')
    # every outline edge must be a triangle edge (a closed surface needs it)
    E = set()
    for t_ in S:
        for q in range(3):
            E.add((int(t_[q]), int(t_[(q + 1) % 3])))
    missing = [i for i in range(nb) if (i, (i + 1) % nb) not in E and ((i + 1) % nb, i) not in E]
    if missing:
        log_fn(f'  warning: {len(missing)} outline edges are not triangle edges')
    used = np.unique(np.r_[np.arange(nb), S.ravel()])
    remap = -np.ones(len(P), np.int64)
    remap[used] = np.arange(len(used))
    P2d, Z0 = P[used], Zp[used]
    F = remap[S]
    e1, e2 = P2d[F[:, 1]] - P2d[F[:, 0]], P2d[F[:, 2]] - P2d[F[:, 0]]
    flip = (e1[:, 0] * e2[:, 1] - e1[:, 1] * e2[:, 0]) < 0
    F[flip] = F[flip][:, [0, 2, 1]]
    ring0 = remap[np.arange(nb)]
    # the view compensation, and normals from the deformed (smooth) heightfield
    dp = out['deform']
    Wv, Tv = sample(Ws, P2d), sample(Ts, P2d)
    x1, y1, z1 = deform_points(P2d[:, 0], P2d[:, 1], Z0, Wv, dp)
    V = np.stack([x1, y1, z1], 1)
    gx, gy, gz = deform_points(XX, YY, Zs, Ws, dp)
    Q = np.stack([gx, gy, gz], -1)
    du = np.gradient(Q, axis=1)  # along +x
    dv = -np.gradient(Q, axis=0)  # along +y (rows run down)
    Ng = np.cross(du, dv)
    Ng /= np.maximum(np.linalg.norm(Ng, axis=-1, keepdims=True), 1e-12)
    Nv = np.stack([sample(Ng[..., c], P2d) for c in range(3)], 1)
    Nv /= np.maximum(np.linalg.norm(Nv, axis=1, keepdims=True), 1e-12)
    # the hidden wall: from the outline back to the buried plane, leaning inward (an undercut), so that where the
    # panel's edge falls away behind a head (the outer slots) it stays tucked under the relief instead of standing
    # proud of the rock; then the cap that closes the mesh. Each back point keeps well clear of the far side.
    Bp0 = B[::args.back_step]
    nrm = np.stack([np.roll(B[:, 1], -1) - np.roll(B[:, 1], 1), np.roll(B[:, 0], 1) - np.roll(B[:, 0], -1)], 1)
    nrm = np.stack([ndi.gaussian_filter1d(nrm[:, c], 3, mode='wrap') for c in range(2)], 1)
    nrm /= np.maximum(np.linalg.norm(nrm, axis=1, keepdims=True), 1e-12)
    nb_ = nrm[::args.back_step]  # outward
    off = np.full(len(Bp0), args.undercut)
    for _ in range(8):
        q_ = Bp0 - nb_ * off[:, None]
        bad = ~points_in_poly(q_, B) | (sample(d_in, q_) < 0.5 * off)
        if not bad.any():
            break
        off = np.where(bad, 0.6 * off, off)
    off = ndi.gaussian_filter1d(ndi.minimum_filter1d(off, 5, mode='wrap'), 1.5, mode='wrap')
    for _ in range(6):
        Bp = Bp0 - nb_ * off[:, None]
        if signed_area(Bp) > 0 and polygon_simple(Bp):
            break
        off = 0.6 * off
    else:
        Bp = Bp0 + 0.008 * nb_
        log_fn('  warning: no clean undercut, the hidden wall goes straight back')
    log_fn(f'  hidden wall: undercut {off.min():.3f}..{off.max():.3f} (median {np.median(off):.3f})')
    bx, by, bz = deform_points(Bp[:, 0], Bp[:, 1], np.full(len(Bp), args.base_z), np.zeros(len(Bp)), dp)
    base = len(V)
    V = np.vstack([V, np.stack([bx, by, bz], 1)])
    back = base + np.arange(len(Bp))
    wall = zip_rings(ring0, back, P2d[ring0], Bp)
    cap = ear_clip(np.stack([bx, by], 1))
    cap = (cap + base)[:, [0, 2, 1]]  # facing back (-z)
    F_all = np.vstack([F, wall, cap])
    N_geo = vertex_normals(V, F_all)
    N = np.vstack([Nv, N_geo[base:]])
    log_fn(f'  triangulation: {it} passes, {len(F)} relief + {len(wall)} wall + {len(cap)} cap = {len(F_all)} triangles, {len(V)} vertices, outline {nb} points')
    return V, N, F_all, {'ring0': ring0, 'n_relief': len(F)}


def check_closed(F):
    """Edges used other than once in each direction (0 for a closed, consistently wound surface)."""
    from collections import Counter

    c = Counter()
    for t in F:
        for q in range(3):
            c[(int(t[q]), int(t[(q + 1) % 3]))] += 1
    bad = sum(1 for (a, b), n in c.items() if n != 1 or c.get((b, a), 0) != 1)
    return bad


# ---------------------------------------------------------------------------------------------------------------
# Debug renders (local only)


def rot_y(a):
    c, s = math.cos(a), math.sin(a)
    return np.array([[c, 0, s], [0, 1, 0], [-s, 0, c]])


def rot_x(a):
    c, s = math.cos(a), math.sin(a)
    return np.array([[1, 0, 0], [0, c, -s], [0, s, c]])


def render(V, F, N, yaw=0.0, pitch=0.0, light=(-0.55, 0.45, 0.7), size=(420, 560), sky=(0.22, 0.10), wall=None, extent=None):
    """Orthographic shaded render with a shadow map (local only). yaw/pitch turn the head (degrees; negative pitch looks
    up at it from below); light is a direction in the head's frame. wall=z adds the cliff face as a plane at that depth
    and hides what lies behind it."""
    if wall is not None:
        keep = ~(V[F, 2] < wall - 0.02).all(1)
        F = F[keep]
        lo, hi = V[:, :2].min(0) - 0.4, V[:, :2].max(0) + 0.4
        k = len(V)
        V = np.vstack([V, [[lo[0], lo[1], wall], [hi[0], lo[1], wall], [hi[0], hi[1], wall], [lo[0], hi[1], wall]]])
        N = np.vstack([N, np.tile([0, 0, 1.0], (4, 1))])
        F = np.vstack([F, [[k, k + 1, k + 2], [k, k + 2, k + 3]]])
    R = rot_x(math.radians(pitch)) @ rot_y(math.radians(yaw))  # pitch < 0: the camera below, looking up
    P, Nn = V @ R.T, N @ R.T
    L = np.array(light, float) @ R.T
    L /= np.linalg.norm(L)
    W, H = size
    if extent is None:
        core = P[:len(V) - (4 if wall is not None else 0)]
        lo, hi = core[:, :2].min(0), core[:, :2].max(0)
        c, half = (lo + hi) / 2, max((hi - lo) / 2 * 1.06)
        extent = (c[0] - half * W / H, c[0] + half * W / H, c[1] - half, c[1] + half) if W < H else (c[0] - half, c[0] + half, c[1] - half * H / W, c[1] + half * H / W)
    x0, x1, y0, y1 = extent
    sc = min(W / (x1 - x0), H / (y1 - y0))
    xy = np.stack([(P[:, 0] - x0) * sc, (y1 - P[:, 1]) * sc], 1)
    depth, tri, bary = raster(xy, P[:, 2], F, W, H)
    hit = tri >= 0
    t = np.where(hit, tri, 0)
    pos = np.einsum('hwk,hwkj->hwj', bary, P[F[t]])
    nrm = np.einsum('hwk,hwkj->hwj', bary, Nn[F[t]])
    nrm /= np.maximum(np.linalg.norm(nrm, axis=2, keepdims=True), 1e-9)
    # shadow map in light space
    up = np.array([0, 1, 0.0]) if abs(L[1]) < 0.95 else np.array([1, 0, 0.0])
    lx = np.cross(up, L)
    lx /= np.linalg.norm(lx)
    M = np.stack([lx, np.cross(L, lx), L])
    PL = P @ M.T
    SW = 1000
    mn, mx = PL[:, :2].min(0), PL[:, :2].max(0)
    ss = (SW - 4) / max(mx - mn)
    sxy = np.stack([(PL[:, 0] - mn[0]) * ss + 2, SW - ((PL[:, 1] - mn[1]) * ss + 2)], 1)
    Fc = F[:-2] if wall is not None else F
    sdep, _, _ = raster(sxy, PL[:, 2], Fc, SW, SW)
    ql = pos @ M.T
    qx, qy = (ql[..., 0] - mn[0]) * ss + 2, SW - ((ql[..., 1] - mn[1]) * ss + 2)
    # slope-scaled bias (a texel's worth of depth change at the surface's tilt to the light) avoids shadow acne
    cosl = np.clip((nrm * L).sum(2), 0.05, 1)
    bias = (1.5 + 1.5 * np.minimum(np.sqrt(1 - cosl ** 2) / cosl, 8)) / ss + 0.002
    lit = np.zeros((H, W))
    for ox in (-1, 0, 1):
        for oy in (-1, 0, 1):
            ix = np.clip((qx + ox).astype(int), 0, SW - 1)
            iy = np.clip((qy + oy).astype(int), 0, SW - 1)
            lit += ql[..., 2] >= sdep[iy, ix] - bias
    lit /= 9
    diff = np.clip((nrm * L).sum(2), 0, 1) * lit
    upv = np.array([0, 1, 0.0]) @ R.T
    ny = (nrm * upv).sum(2)
    col = 0.85 * diff + sky[0] * (0.5 + 0.5 * ny) + sky[1] * (0.5 - 0.5 * ny)
    return np.where(hit, col, np.nan), hit


def to_rgb(img, bg=(38, 40, 48), tint=(1.0, 0.96, 0.92)):
    v = np.nan_to_num(img, nan=-1)
    out = np.zeros(img.shape + (3,), np.uint8)
    gm = np.clip(v, 0, 1) ** (1 / 2.2)
    for c in range(3):
        out[..., c] = np.where(v >= 0, np.clip(gm * 255 * tint[c], 0, 255), bg[c])
    return out


def label(im: Image.Image, text):
    d = ImageDraw.Draw(im)
    d.rectangle([0, 0, 8 + 6 * len(text), 15], fill=(0, 0, 0))
    d.text((4, 2), text, fill=(255, 255, 255))
    return im


def sheet(tiles, path):
    h = max(t.height for t in tiles)
    out = Image.new('RGB', (sum(t.width for t in tiles), h), (20, 20, 24))
    x = 0
    for t in tiles:
        out.paste(t, (x, 0))
        x += t.width
    out.save(path, quality=88)


def in_git_worktree(p: Path):
    try:
        r = subprocess.run(['git', '-C', str(p), 'rev-parse', '--is-inside-work-tree'], capture_output=True, text=True)
        return r.stdout.strip() == 'true'
    except FileNotFoundError:
        return False


def geometry_views(V, F, N, path: Path):
    """Geometry only (no photo pixels): the head as the game will show it, against a plane for the cliff face."""
    size = (360, 480)
    tiles = []
    for yaw, pitch, light, sky, lab_ in ((0, 0, (-0.6, 0.42, 0.68), (0.22, 0.10), 'front, low sun'),
                                         (30, 0, (-0.6, 0.42, 0.68), (0.22, 0.10), "30 deg to the subject's left"),
                                         (-30, 0, (-0.6, 0.42, 0.68), (0.22, 0.10), "30 deg to the subject's right"),
                                         (0, -43, (-0.58, 0.39, -0.72), (0.42, 0.30), 'mid-terrace 43 deg below, backlit'),
                                         (0, -56, (-0.58, 0.39, -0.72), (0.42, 0.30), 'front of terrace 56 deg below'),
                                         (0, -43, (-0.3, 0.8, 0.5), (0.30, 0.18), 'mid-terrace, midday sun'),
                                         (10, -11, (-0.58, 0.39, -0.72), (0.42, 0.30), 'approach path, backlit'),
                                         (75, -5, (-0.4, 0.6, 0.7), (0.30, 0.15), 'side (scaffold)'),
                                         (15, 55, (-0.4, 0.8, 0.4), (0.30, 0.15), 'from above')):
        img, _ = render(V, F, N, yaw=yaw, pitch=pitch, light=light, size=size, sky=sky, wall=-0.12)
        tiles.append(label(Image.fromarray(to_rgb(img)), lab_))
    sheet(tiles, path)


def debug_renders(out: dict, V, F, N, ddir: Path, name: str, profile: Path | None, models):
    g, crop = out['g'], out['crop']
    size = (420, 560)
    geometry_views(V, F, N, ddir / f'{name}-views.jpg')
    ext = (-0.62, 0.62, -0.95, 0.70)
    ph = Image.fromarray(crop)
    X0, X1, Y0, Y1 = EXT
    box = ((ext[0] - X0) * g.res, (Y1 - ext[3]) * g.res, (ext[1] - X0) * g.res, (Y1 - ext[2]) * g.res)
    ph = ph.crop(tuple(int(round(v)) for v in box)).resize(size, Image.LANCZOS)
    tiles = [label(ph, 'photo (levelled)')]
    for yaw, lab_ in ((0, 'front, low sun'), (30, "30 deg to the subject's left"), (-30, "30 deg to the subject's right")):
        img, _ = render(V, F, N, yaw=yaw, light=(-0.6, 0.42, 0.68), size=size, wall=-0.12, extent=ext if yaw == 0 else None)
        tiles.append(label(Image.fromarray(to_rgb(img)), lab_))
    sheet(tiles, ddir / f'{name}-compare.jpg')
    # stages: masks and frames on the photo, the depth model, the base forms, the final heightfield
    def vis(Hh, m):
        v = np.where(m, Hh, np.nan)
        lo, hi = np.nanpercentile(v, 2), np.nanpercentile(v, 98)
        return Image.fromarray((np.clip(np.nan_to_num((v - lo) / (hi - lo + 1e-9), nan=0), 0, 1) * 255).astype(np.uint8)).convert('RGB')
    m = out['dom']
    ov = crop.astype(np.float32)
    ov[out['hair']] = ov[out['hair']] * 0.55 + np.array([255, 60, 60]) * 0.45
    ov[out['lens']] = ov[out['lens']] * 0.55 + np.array([60, 160, 255]) * 0.45
    ov[out['ears']] = ov[out['ears']] * 0.55 + np.array([60, 255, 120]) * 0.45
    ov[~m] *= 0.35
    im = Image.fromarray(ov.astype(np.uint8))
    d = ImageDraw.Draw(im)
    for f in out['info']['frames']:
        pts = g.to_px(round_box_outline(f['cx'], f['cy'], f['hx'], f['hy'], f['r'], f['rot']))
        d.line([tuple(p) for p in pts] + [tuple(pts[0])], fill=(255, 255, 0), width=2)
    for p in g.to_px(out['lm'][:, :2]):
        d.point(tuple(p), fill=(0, 255, 0))
    tiles = [im, vis(out['Hd'], out['U']), vis(out['B'], out['U']), vis(out['Z'], m)]
    tiles = [t.resize((size[0], int(t.height * size[0] / t.width))) for t in tiles]
    sheet(tiles, ddir / f'{name}-masks.jpg')
    if profile is not None:
        prgb = np.asarray(ImageOps.exif_transpose(Image.open(profile)).convert('RGB'))
        try:
            _, pM = face_landmarks(prgb, models['face_landmarker.task'])
            Rm = pM[:3, :3] / np.linalg.norm(pM[:3, 0])
            pyaw = math.degrees(math.atan2(-Rm[2, 0], math.hypot(Rm[2, 1], Rm[2, 2])))
        except SystemExit:
            pyaw = -50.0
        ph = Image.fromarray(prgb).resize((int(prgb.shape[1] * size[1] / prgb.shape[0]), size[1]), Image.LANCZOS)
        tiles = [label(ph, 'side photo')]
        for yaw in (pyaw, -pyaw, 90.0 * np.sign(pyaw or -1), -90.0 * np.sign(pyaw or -1)):
            img, _ = render(V, F, N, yaw=yaw, light=(-0.4, 0.45, 0.8), size=size, wall=-0.12)
            tiles.append(label(Image.fromarray(to_rgb(img)), f'turned {yaw:.0f} deg'))
        sheet(tiles, ddir / f'{name}-profile.jpg')
        log(f'  side photo turn ≈ {pyaw:.0f}°')


def main():
    ap = argparse.ArgumentParser(description=__doc__.split('\n')[1], formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('photo', type=Path)
    ap.add_argument('--out', type=Path, required=True, help='GLB to write (e.g. public/models/rushmore/head-a.glb)')
    ap.add_argument('--name', default=None, help='name for the debug files (default: the GLB name)')
    ap.add_argument('--debug-dir', type=Path, default=Path.home() / 'codemas-portrait' / 'out')
    ap.add_argument('--no-debug', action='store_true')
    ap.add_argument('--profile', type=Path, default=None, help='a side or three-quarter view, rendered against the head as a check')
    ap.add_argument('--models', type=Path, default=Path.home() / '.cache' / 'codemas-rushmore')
    ap.add_argument('--device', default=None, help='torch device for the depth model (default: mps if available, else cpu)')
    ap.add_argument('--tris', type=int, default=13800, help='triangle budget (at most 14000)')
    ap.add_argument('--float32', action='store_true', help='write float32 positions and normals instead of quantised ones')
    ap.add_argument('--seed', type=int, default=0, help='seed of the rock and hair noise')
    ap.add_argument('--res', type=int, default=600, help='working resolution, pixels per unit')
    ap.add_argument('--mesh-res', type=int, default=300, help='heightfield sampling for the triangulation, per unit')
    ap.add_argument('--edge', type=float, default=0.016, help='spacing of the outline vertices')
    ap.add_argument('--fine-step', type=float, default=0.02, help='minimum vertex spacing seeded over the lower face (no slivers on the jaw)')
    ap.add_argument('--back-step', type=int, default=4, help='the back ring takes every n-th outline vertex')
    ap.add_argument('--undercut', type=float, default=0.12, help='the hidden wall leans this far inward going back (stays inside the panel at its edges)')
    ap.add_argument('--eye-y', type=float, default=0.04)
    ap.add_argument('--chin-y', type=float, default=-0.45)
    ap.add_argument('--sil-z', type=float, default=-0.03, help='depth of the temples (the face oval by the ears)')
    ap.add_argument('--base-z', type=float, default=-0.50, help='the buried back plane')
    ap.add_argument('--dive-z', type=float, default=-0.24, help='depth the rock fillet runs back to (behind the cliff face)')
    ap.add_argument('--fillet', type=float, default=0.045, help='width of the rock fillet round the sides and below')
    ap.add_argument('--roof', type=float, default=0.14, help='extra fillet width above the hair (the roof over the bowed crown)')
    ap.add_argument('--roof-top', type=float, default=0.78, help='the roof stops below this height (the top of the carved panel)')
    ap.add_argument('--mask-smooth', type=float, default=0.006, help='silhouette smoothing (units)')
    ap.add_argument('--hairline-smooth', type=float, default=0.02, help='smoothing of the hair/skin edge (units)')
    ap.add_argument('--keep-roll', type=float, default=0.0, help="fraction of the photo's head tilt to keep (0 = level eyes)")
    ap.add_argument('--pitch', type=float, default=23.0, help='bow the head forward by this many degrees (it is seen from below)')
    ap.add_argument('--pivot-dy', type=float, default=-0.06, help='the bow turns about the top of the neck, this far below the chin')
    ap.add_argument('--pivot-z', type=float, default=-0.02, help='depth of the turn axis')
    ap.add_argument('--bend', type=float, default=0.12, help='length of neck over which the bow builds up')
    ap.add_argument('--stretch', type=float, default=0.10, help='lengthen the face below the eyes by this fraction (foreshortening from below)')
    ap.add_argument('--smile-angle', type=float, default=25.0, help='the mouth corners still read as up from this many degrees under the face')
    ap.add_argument('--smile', type=float, default=0.008, help='how far the corners sit above the middle of the lips from there')
    ap.add_argument('--corner-fwd', type=float, default=0.02, help='bring the mouth corners forward by this much')
    ap.add_argument('--crease', type=float, default=0.006, help='depth of the upturned creases at the mouth corners')
    ap.add_argument('--chin-slope', type=float, default=1.4, help='under the chin, z falls at most this fast going down')
    ap.add_argument('--base-smooth', type=float, default=0.012, help='smoothing of the landmark mesh (the large forms)')
    ap.add_argument('--jaw-edge', type=float, default=0.03, help='how far inside the jawline the landmark forms end')
    ap.add_argument('--dome-r', type=float, default=0.2, help='hair dome: width of its rounding')
    ap.add_argument('--dome-h', type=float, default=0.17, help='hair dome: height of its rounding')
    ap.add_argument('--detail', type=float, default=0.8, help="gain of the depth model's fine forms off the face (temples, hairline)")
    ap.add_argument('--hair-detail', type=float, default=0.5, help="gain of the depth model's fine forms in the hair")
    ap.add_argument('--lowfreq', type=float, default=0.03, help='scale above which the landmark mesh corrects the depth model')
    ap.add_argument('--hair-t', type=float, default=0.03, help='how far the hair stands proud of the scalp at the hairline')
    ap.add_argument('--roll-w', type=float, default=0.04, help='width of the rounded roll at the hairline')
    ap.add_argument('--locks', type=float, default=0.022, help="relief of the hair's locks")
    ap.add_argument('--lock-lo', type=float, default=0.02, help='smallest lock (wavelength)')
    ap.add_argument('--lock-hi', type=float, default=0.06, help='largest lock (wavelength)')
    ap.add_argument('--lock-flow', type=float, default=0.06, help='how far the locks are drawn out along the hair flow')
    ap.add_argument('--ear-proud', type=float, default=0.05, help='how far the ears stand out of the temple')
    ap.add_argument('--ear-rim', type=float, default=0.018, help='raised outer rim of the ear')
    ap.add_argument('--ear-bowl', type=float, default=0.014, help='hollow of the ear')
    ap.add_argument('--neck-w', type=float, default=0.78, help='neck width as a fraction of the jaw width')
    ap.add_argument('--neck-h', type=float, default=0.15, help='how far the neck column stands out')
    ap.add_argument('--collar-top', type=float, default=-0.47, help='top of the collar beside the neck')
    ap.add_argument('--collar-gap', type=float, default=0.085, help='the collar stays this far below the jawline')
    ap.add_argument('--collar-bot', type=float, default=-0.86, help='foot of the collar (buried in the ledge below)')
    ap.add_argument('--collar-w', type=float, default=0.45, help='half-width of the collar (covers the block under the head)')
    ap.add_argument('--collar-z', type=float, default=0.10, help="depth of the collar's front")
    ap.add_argument('--collar-sink', type=float, default=-0.03, help="depth the collar's foot sinks back to")
    ap.add_argument('--shoulder-drop', type=float, default=0.14, help='how far the shoulders fall from the neck to the sides')
    ap.add_argument('--shoulder-back', type=float, default=0.09, help='how far the shoulders curve back into the rock at the sides')
    ap.add_argument('--detail-sigma', type=float, default=0.025, help="scale that splits the depth model's fine forms from its large ones (off the face)")
    ap.add_argument('--emph', type=float, default=1.0, help='gain of the carving emphasis (mid frequencies)')
    ap.add_argument('--socket', type=float, default=0.03, help='eye socket depth')
    ap.add_argument('--lid', type=float, default=0.006, help='upper lid fold')
    ap.add_argument('--lid-lo', type=float, default=0.004, help='lower lid groove')
    ap.add_argument('--iris', type=float, default=0.03, help='iris recess depth')
    ap.add_argument('--gaze', type=float, default=0.25, help='set the irises this fraction of 0.02 units low (eye contact with the terrace)')
    ap.add_argument('--brow', type=float, default=0.008, help='eyebrow ridge height')
    ap.add_argument('--mouth', type=float, default=0.007, help='mouth groove depth')
    ap.add_argument('--mouth-w', type=float, default=0.0065, help='mouth groove width (Gaussian scale)')
    ap.add_argument('--nostril', type=float, default=0.006, help='nostril depth')
    ap.add_argument('--glasses', choices=['auto', 'off'], default='auto')
    ap.add_argument('--rim-w', type=float, default=0.009, help='glasses rim half-width')
    ap.add_argument('--rim-h', type=float, default=0.016, help='glasses rim height')
    ap.add_argument('--rim-low', type=float, default=0.55, help="the lower rim's height as a fraction of --rim-h")
    ap.add_argument('--w-feat', type=float, default=0.8, help='extra triangle weight on the eyes, glasses, nose, mouth and ears')
    ap.add_argument('--w-collar', type=float, default=0.45, help='triangle weight on the neck and collar')
    ap.add_argument('--w-fillet', type=float, default=0.25, help='triangle weight on the rock fillet')
    ap.add_argument('--no-tta', action='store_true', help='skip the flipped second depth pass')
    args = ap.parse_args()

    t0 = time.time()
    if args.device is None:
        try:
            import torch

            args.device = 'mps' if torch.backends.mps.is_available() else 'cpu'
        except ImportError:
            args.device = 'cpu'
    name = args.name or args.out.stem
    ddir = args.debug_dir.expanduser()
    if not args.no_debug:
        ddir.mkdir(parents=True, exist_ok=True)
        if in_git_worktree(ddir):
            sys.exit(f'refusing to write debug images (they show the photo) inside a git work tree: {ddir}')
    models = ensure_models(args.models.expanduser())
    out = build_head(args.photo, args, models)
    V, N, F, _ = mesh_head(out, args)
    args.out.parent.mkdir(parents=True, exist_ok=True)
    write_glb(args.out, V, N, F, quantize=not args.float32)
    chk = check_glb(args.out)
    lo, hi = V.min(0), V.max(0)
    log(f'mesh: {chk["triangles"]} triangles, {len(V)} vertices, {chk["bytes"]} bytes ({chk["bytes"] / 1024:.0f} KiB), attributes {chk["attributes"]}, '
        f'extensions {chk["extensions"] or "none"}, forbidden {chk["forbidden"] or "none"}, open or flipped edges {check_closed(F)}')
    log(f'bounds x {lo[0]:.3f}..{hi[0]:.3f}  y {lo[1]:.3f}..{hi[1]:.3f}  z {lo[2]:.3f}..{hi[2]:.3f}')
    if not args.no_debug:
        debug_renders(out, V, F, N, ddir, name, args.profile, models)
        log(f'debug renders in {ddir} ({name}-views.jpg geometry only; {name}-compare.jpg, {name}-masks.jpg{", " + name + "-profile.jpg" if args.profile else ""} show the photo)')
    log(f'wrote {args.out} in {time.time() - t0:.1f}s')


if __name__ == '__main__':
    main()
