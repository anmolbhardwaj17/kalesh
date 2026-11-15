// The reel composition (P2-119): draws the editor's edit.json (resolved by harness/bin/motion.mjs, every time in
// seconds) as layers over live game plates. Layer types and fields: harness/bin/motion_lib.mjs (top comment).
// Animation language: collage pieces slide, land and stack on the beat on a stepped stop-motion clock (step_fps 8 to
// 12, with a small boil) against smooth 60 fps footage; transitions are made by layers (a torn edge travelling across
// to reveal the next plate, an impact frame). Text follows the owner's locked styles exactly (textSystem): it never
// steps, boils or casts a shadow.
import React, { useEffect, useState } from 'react';
import { AbsoluteFill, Img, OffthreadVideo, Sequence, continueRender, delayRender, staticFile, useCurrentFrame } from 'remotion';
import { boil, forOrientation, hash01, sampleKeys, strSeed, textSystem, tornRect, tornReveal } from '../bin/motion_lib.mjs';

const FACES = [
  { family: 'Geist', weight: 300, file: 'fonts/Geist-Light.woff2' },
  { family: 'Geist', weight: 400, file: 'fonts/Geist-Regular.woff2' },
  { family: 'Geist', weight: 500, file: 'fonts/Geist-Medium.woff2' },
  { family: 'Geist', weight: 600, file: 'fonts/Geist-SemiBold.woff2' },
  { family: 'Geist Mono', weight: 400, file: 'fonts/GeistMono-Regular.woff2' },
  { family: 'Geist Mono', weight: 500, file: 'fonts/GeistMono-Medium.woff2' },
];

function useFonts() {
  const [handle] = useState(() => delayRender('fonts'));
  useEffect(() => {
    Promise.all(FACES.map((f) => new FontFace(f.family, `url(${staticFile(f.file)})`, { weight: String(f.weight) }).load().then((x) => document.fonts.add(x))))
      .then(() => continueRender(handle), (e) => { console.warn(`fonts: ${e}`); continueRender(handle); });
  }, [handle]);
}

const CREAM = '#EFE6D2';
const INK = '#0B0909';

export const Reel = ({ edit, w, h, assets }) => {
  useFonts();
  const frame = useCurrentFrame();
  const fps = edit.fps;
  const t = frame / fps;
  const landscape = w > h;
  const S = Math.min(w, h);
  const layers = edit.layers.map((L) => forOrientation(L, landscape)).sort((a, b) => a.z - b.z);
  return (
    <AbsoluteFill style={{ backgroundColor: INK, overflow: 'hidden' }}>
      {layers.map((L) => {
        if (L.type === 'plate') return <Plate key={L.id} L={L} t={t} fps={fps} w={w} h={h} assets={assets} />;
        if (t < L.from || t >= L.to) return null;
        const ctx = { L, t, fps, w, h, S, assets, landscape };
        switch (L.type) {
          case 'cutout': return <Cutout key={L.id} {...ctx} />;
          case 'art': return <Art key={L.id} {...ctx} />;
          case 'paper': return <Paper key={L.id} {...ctx} />;
          case 'flash': return <Flash key={L.id} {...ctx} />;
          case 'texture': return <Texture key={L.id} {...ctx} />;
          case 'location': return <Location key={L.id} {...ctx} />;
          case 'subtitle': return <Subtitle key={L.id} {...ctx} />;
          case 'title': return <Title key={L.id} {...ctx} />;
          default: return null;
        }
      })}
      {edit.grade?.vignette ? <Vignette amount={edit.grade.vignette} /> : null}
    </AbsoluteFill>
  );
};

/** Animated props of a layer at t with its stop-motion clock and boil applied. */
function props(L, t) {
  const p = sampleKeys(L.keys, t, { stepFps: L.step_fps || 0 });
  const b = boil(L.id, t, L.step_fps || 0, L.boil ?? (L.step_fps ? 0.004 : 0));
  return { ...p, x: p.x + b.dx, y: p.y + b.dy, rot: p.rot + b.drot };
}

// ---------------------------------------------------------------------------------------------------------- plates

function Plate({ L, t, fps, w, h, assets }) {
  const f0 = Math.round(L.from * fps);
  const f1 = Math.round(L.to * fps);
  const plate = assets.plates[L.plate];
  if (!plate) return null;
  const p = props(L, Math.min(Math.max(t, L.from), L.to - 1e-6));
  const visible = t >= L.from && t < L.to;
  let clip;
  let edge = null;
  if (L.tear && p.reveal < 1) {
    const poly = tornReveal(w, h, p.reveal, { dir: L.tear.dir || 'right', seed: L.tear.seed || strSeed(L.id), jag: L.tear.jag ?? 0.022, tilt: L.tear.tilt ?? 0.14 });
    clip = `polygon(${poly.map(([x, y]) => `${x.toFixed(1)}px ${y.toFixed(1)}px`).join(',')})`;
    edge = poly.slice(1, -1);
  }
  const tx = (p.x - 0.5) * w;
  const ty = (p.y - 0.5) * h;
  return (
    <Sequence from={f0} durationInFrames={Math.max(1, f1 - f0)} layout="none">
      <AbsoluteFill style={{ zIndex: L.z, display: visible ? 'block' : 'none' }}>
        <AbsoluteFill style={{ clipPath: clip, overflow: 'hidden' }}>
          <AbsoluteFill style={{ transform: `translate(${tx}px, ${ty}px) rotate(${p.rot}deg) scale(${p.scale})`, filter: plateFilter(L, p) }}>
            <OffthreadVideo src={staticFile(plate.src)} trimBefore={Math.round((L.start_s || 0) * fps)} playbackRate={L.rate || 1} muted
              style={{ width: w, height: h, objectFit: 'cover' }} />
          </AbsoluteFill>
          {L.tint ? <AbsoluteFill style={{ backgroundColor: L.tint.color, mixBlendMode: L.tint.blend || 'multiply', opacity: L.tint.opacity ?? 0.5 }} /> : null}
          {L.halftone ? <Halftone w={w} h={h} opacity={L.halftone.opacity ?? 0.25} cell={L.halftone.cell ?? 9} color={L.halftone.color || INK} /> : null}
          {p.dim > 0 ? <AbsoluteFill style={{ backgroundColor: '#000', opacity: p.dim }} /> : null}
        </AbsoluteFill>
        {edge ? <TornEdge pts={edge} w={w} h={h} seed={strSeed(L.id)} /> : null}
      </AbsoluteFill>
    </Sequence>
  );
}

/** CSS filter of a plate: its `look` {contrast, saturate, brightness} (a per-plate trim over the LUT) and a keyed blur. */
function plateFilter(L, p) {
  const f = [];
  if (L.look?.contrast) f.push(`contrast(${L.look.contrast})`);
  if (L.look?.saturate) f.push(`saturate(${L.look.saturate})`);
  if (L.look?.brightness) f.push(`brightness(${L.look.brightness})`);
  if (p.blur) f.push(`blur(${p.blur}px)`);
  return f.length ? f.join(' ') : undefined;
}

/** The paper fibre along a torn edge: a cream band with a dark shadow line, slightly irregular. */
function TornEdge({ pts, w, h, seed }) {
  const d = pts.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(1)},${y.toFixed(1)}`).join('');
  return (
    <svg width={w} height={h} style={{ position: 'absolute', left: 0, top: 0 }}>
      <path d={d} fill="none" stroke="rgba(0,0,0,0.55)" strokeWidth={26} strokeLinejoin="round" transform="translate(6,4)" />
      <path d={d} fill="none" stroke={CREAM} strokeWidth={16} strokeLinejoin="round" />
      <path d={d} fill="none" stroke="#d8ccb2" strokeWidth={5} strokeDasharray={`${3 + hash01(seed) * 6} ${4 + hash01(seed, 2) * 8}`} strokeLinejoin="round" />
    </svg>
  );
}

// ---------------------------------------------------------------------------------------------------------- pieces

const SHADOW = 'drop-shadow(0px 14px 18px rgba(0,0,0,0.55)) drop-shadow(0px 2px 3px rgba(0,0,0,0.6))';

/** A game render cut out by its matte, registered on its plate (full frame); moves round its own centre. */
function Cutout({ L, t, w, h, assets }) {
  const c = assets.cutouts[L.cutout];
  if (!c) return null;
  const p = props(L, t);
  const tx = (p.x - 0.5) * w;
  const ty = (p.y - 0.5) * h;
  return (
    <AbsoluteFill style={{ zIndex: L.z, opacity: p.opacity }}>
      <Img src={staticFile(c.src)} style={{ position: 'absolute', left: 0, top: 0, width: w, height: h, transformOrigin: `${c.cx}px ${c.cy}px`,
        transform: `translate(${tx}px, ${ty}px) rotate(${p.rot}deg) scale(${p.scale})`, filter: L.shadow === false ? undefined : SHADOW }} />
    </AbsoluteFill>
  );
}

/** The owner's art (keyed, choked and trimmed by motion.mjs; never an outline) as a collage piece. */
function Art({ L, t, S, w, h, assets }) {
  const a = assets.art[L.art];
  if (!a) return null;
  const p = props(L, t);
  const ph = p.size * S;
  const pw = ph * (a.w / a.h);
  return (
    <div style={{ position: 'absolute', zIndex: L.z, left: p.x * w, top: p.y * h, width: pw, height: ph, opacity: p.opacity,
      transform: `translate(-50%, -50%) rotate(${p.rot}deg) scale(${p.scale})`, filter: L.shadow === false ? undefined : SHADOW,
      mixBlendMode: L.blend || undefined }}>
      <Img src={staticFile(a.src)} style={{ width: '100%', height: '100%' }} />
    </div>
  );
}

/** A torn paper piece: a colour (or an art image clipped inside), halftone dots, torn edges. */
function Paper({ L, t, S, w, h, assets }) {
  const p = props(L, t);
  const pw = (L.w ?? 0.6) * S * p.size;
  const ph = (L.h ?? 0.2) * S * p.size;
  const seed = strSeed(L.id);
  const path = tornRect(pw, ph, seed, L.jag ?? 7);
  const art = L.fill_art ? assets.art[L.fill_art] : null;
  const id = `clip_${L.id}`;
  return (
    <svg width={pw + 40} height={ph + 40} viewBox={`${-pw / 2 - 20} ${-ph / 2 - 20} ${pw + 40} ${ph + 40}`}
      style={{ position: 'absolute', zIndex: L.z, left: p.x * w - pw / 2 - 20, top: p.y * h - ph / 2 - 20, opacity: p.opacity, overflow: 'visible',
        transform: `rotate(${p.rot}deg) scale(${p.scale})`, filter: L.shadow === false ? undefined : SHADOW }}>
      <defs>
        <clipPath id={id}><path d={path} /></clipPath>
        <pattern id={`ht_${L.id}`} width={L.halftone_cell || 10} height={L.halftone_cell || 10} patternUnits="userSpaceOnUse" patternTransform="rotate(30)">
          <circle cx={(L.halftone_cell || 10) / 2} cy={(L.halftone_cell || 10) / 2} r={(L.halftone_cell || 10) * 0.28} fill={L.halftone_color || INK} />
        </pattern>
      </defs>
      <path d={path} fill={L.color || CREAM} />
      {art ? <image href={staticFile(art.src)} x={-pw / 2} y={-ph / 2} width={pw} height={ph} preserveAspectRatio="xMidYMid slice" clipPath={`url(#${id})`} /> : null}
      {L.halftone ? <rect x={-pw / 2 - 10} y={-ph / 2 - 10} width={pw + 20} height={ph + 20} fill={`url(#ht_${L.id})`} opacity={L.halftone} clipPath={`url(#${id})`} /> : null}
    </svg>
  );
}

function Flash({ L, t }) {
  const p = props(L, t);
  return <AbsoluteFill style={{ zIndex: L.z, backgroundColor: L.color || CREAM, opacity: p.opacity, mixBlendMode: L.blend || undefined }} />;
}

function Halftone({ w, h, opacity, cell, color }) {
  return (
    <svg width={w} height={h} style={{ position: 'absolute', left: 0, top: 0, opacity, mixBlendMode: 'multiply' }}>
      <defs>
        <pattern id={`ht_plate_${cell}`} width={cell} height={cell} patternUnits="userSpaceOnUse" patternTransform="rotate(30)">
          <circle cx={cell / 2} cy={cell / 2} r={cell * 0.3} fill={color} />
        </pattern>
      </defs>
      <rect width={w} height={h} fill={`url(#ht_plate_${cell})`} />
    </svg>
  );
}

/** Grain (stepped at 12 fps), cracks (the owner's cracked paper art), or a halftone over everything below. */
function Texture({ L, t, w, h, assets }) {
  const p = props(L, t);
  if (L.texture === 'grain') {
    const seed = Math.floor(t * (L.step_fps || 12));
    return (
      <svg width={w / 2} height={h / 2} style={{ position: 'absolute', left: 0, top: 0, zIndex: L.z, width: w, height: h, opacity: p.opacity, mixBlendMode: 'overlay' }}>
        <filter id={`g${seed}`}><feTurbulence type="fractalNoise" baseFrequency="0.85" numOctaves="2" seed={seed} /><feColorMatrix type="saturate" values="0" /></filter>
        <rect width="100%" height="100%" filter={`url(#g${seed})`} />
      </svg>
    );
  }
  if (L.texture === 'art' && assets.art[L.art]) {
    return <Img src={staticFile(assets.art[L.art].src)} style={{ position: 'absolute', zIndex: L.z, left: 0, top: 0, width: w, height: h, objectFit: 'cover', opacity: p.opacity, mixBlendMode: L.blend || 'multiply' }} />;
  }
  if (L.texture === 'halftone') return <div style={{ position: 'absolute', inset: 0, zIndex: L.z }}><Halftone w={w} h={h} opacity={p.opacity} cell={L.cell || 9} color={L.color || INK} /></div>;
  return null;
}

function Vignette({ amount }) {
  return <AbsoluteFill style={{ zIndex: 9000, background: `radial-gradient(ellipse 75% 65% at 50% 48%, rgba(0,0,0,0) 55%, rgba(0,0,0,${amount}) 100%)` }} />;
}

// ---------------------------------------------------------------------------------------------------------- text

/** Whole-text fade: 4 to 6 frames in and out (owner: titles appear directly, no type-on). */
function fadeAlpha(L, t, fps, frames) {
  return Math.max(0, Math.min(1, (t - L.from) * fps / frames, (L.to - t) * fps / frames));
}

function Location({ L, t, fps, w, h }) {
  const ts = textSystem(w, h).location;
  const col = textSystem(w, h).colour;
  const a = fadeAlpha(L, t, fps, L.fade_frames ?? ts.fadeFrames);
  let y = ts.top;
  const lines = L.lines.slice(0, 3).map((text, i) => {
    const st = ts.lines[i];
    const el = (
      <div key={i} style={{ position: 'absolute', right: w - ts.right, top: y, fontFamily: st.font, fontWeight: st.weight, fontSize: st.size,
        lineHeight: 1, color: col, whiteSpace: 'nowrap', letterSpacing: st.font === 'Geist Mono' ? '0.02em' : '0.01em', textAlign: 'right' }}>{text}</div>
    );
    y += st.size + (ts.gap[i] ?? 8);
    return el;
  });
  return (
    <AbsoluteFill style={{ zIndex: 9500 + L.z, opacity: a }}>
      <div style={{ position: 'absolute', left: 0, top: 0, width: w, height: ts.vignetteH,
        background: `linear-gradient(to bottom, rgba(0,0,0,${ts.vignette}) 0%, rgba(0,0,0,${ts.vignette * 0.6}) 45%, rgba(0,0,0,0) 100%)` }} />
      {lines}
    </AbsoluteFill>
  );
}

function Subtitle({ L, t, fps, w, h }) {
  const st = textSystem(w, h).subtitle;
  const a = fadeAlpha(L, t, fps, L.fade_frames ?? 4);
  return (
    <AbsoluteFill style={{ zIndex: 9600 + L.z, opacity: a }}>
      <div style={{ position: 'absolute', top: st.boxTop, left: '50%', transform: 'translateX(-50%)', backgroundColor: st.box,
        padding: `${st.padY}px ${st.padX}px`, fontFamily: st.font, fontWeight: st.weight, fontSize: st.size, lineHeight: 1.15,
        color: textSystem(w, h).colour, whiteSpace: 'nowrap' }}>{L.text}</div>
    </AbsoluteFill>
  );
}

/** KALESH: small, light, wide spaced, centred (the owner's wordmark art replaces it once uploaded: an art layer). */
function Title({ L, t, fps, w, h }) {
  const st = textSystem(w, h).title;
  const a = fadeAlpha(L, t, fps, L.fade_frames ?? 5);
  return (
    <AbsoluteFill style={{ zIndex: 9700 + L.z, opacity: a, alignItems: 'center', justifyContent: 'center' }}>
      <div style={{ fontFamily: st.font, fontWeight: st.weight, fontSize: L.size || st.size, letterSpacing: `${st.spacing}em`,
        marginRight: `-${st.spacing}em`, color: textSystem(w, h).colour, lineHeight: 1 }}>{L.text || 'KALESH'}</div>
    </AbsoluteFill>
  );
}
