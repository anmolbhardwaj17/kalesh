// The overlay page: the text and card layers of the old browser composition, as plain HTML and CSS a headless browser
// draws over a see-through background. Text appears whole: no shadow, no outline, no type-on; a style's box is a plain
// square-cornered fill. Every size, position, font and colour comes from the laid-out events (textstyle.mjs).
// In the page:  __ready()   waits for every font face and card image; rejects naming one that failed
//               __measure() the layout box of each event: { <id>: { x0, y0, x1, y1 } } (x1, y1 exclusive); a card on a
//                           field: the image's box
//               __show(id)  shows that one event alone, at full opacity (null hides all)
import fs from 'node:fs';
import path from 'node:path';

const MIME = { '.woff2': 'font/woff2', '.woff': 'font/woff', '.ttf': 'font/ttf', '.otf': 'font/otf', '.png': 'image/png', '.webp': 'image/webp', '.svg': 'image/svg+xml' };
const dataUrl = (file) => `data:${MIME[path.extname(file).toLowerCase()]};base64,${fs.readFileSync(file).toString('base64')}`;
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const css = (s) => String(s).replace(/["\\<>]/g, '');

// anchor -> the share of the block's own size it is moved back by, so the anchor point sits on x, y
const SHIFT = { left: '0%', center: '-50%', right: '-100%', top: '0%', middle: '-50%', bottom: '-100%' };
function shift(anchor) {
  const [a, b] = anchor.split('-');
  const v = b ? a : ['top', 'bottom'].includes(a) ? a : 'middle';
  const h = b || (['left', 'right'].includes(a) ? a : 'center');
  return `translate(${SHIFT[h]}, ${SHIFT[v]})`;
}

function textHtml(e) {
  const box = e.box ? `background:${css(e.box.colour)};padding:${e.box.pad[1]}px ${e.box.pad[0]}px;` : '';
  const lines = e.lines.map((l, k) => `<div class="ln" style="font-family:'${css(l.family)}';font-weight:${l.weight};font-style:${l.italic ? 'italic' : 'normal'};`
    + `font-size:${l.size}px;line-height:${e.line_height};letter-spacing:${l.tracking}em;margin-right:${-l.tracking}em;color:${css(l.colour)};`
    + `${k ? `margin-top:${e.gap}px;` : ''}">${esc(l.text)}</div>`).join('');
  return `<div class="ev" id="${esc(e.id)}" style="left:${e.x}px;top:${e.y}px;transform:${shift(e.anchor)};text-align:${e.align};${box}">${lines}</div>`;
}

const cardImg = (e, attrs) => `<img ${attrs} src="${dataUrl(e.image)}" style="position:absolute;left:${e.x}px;top:${e.y}px;width:${e.width}px;height:auto;transform:${shift(e.anchor)}">`;
/** A card: its image; with a field, a full-frame plain field under it (the event's box is still the image's). */
const cardHtml = (e, W, H) => (e.field
  ? `<div class="ev" id="${esc(e.id)}" style="left:0;top:0;width:${W}px;height:${H}px;background:${css(e.field)};">${cardImg(e, 'class="box"')}</div>`
  : cardImg(e, `class="ev" id="${esc(e.id)}"`));

/** The page for a frame of W x H: the fonts the events use, inlined, and every event hidden. */
export function pageHtml({ W, H, events, fonts, fontDir }) {
  const used = new Set(events.flatMap((e) => (e.lines || []).map((l) => l.font)));
  const faces = Object.entries(fonts).filter(([id]) => used.has(id)).map(([, f]) => f);
  const faceCss = faces.map((f) => `@font-face{font-family:'${css(f.family)}';src:url(${dataUrl(path.join(fontDir, f.file))});font-weight:${f.weight};font-style:${f.italic ? 'italic' : 'normal'};}`).join('\n');
  const loads = faces.map((f) => `${f.italic ? 'italic ' : ''}${f.weight} 1em '${css(f.family)}'`);
  return `<!doctype html><html><head><meta charset="utf-8"><style>
${faceCss}
html,body{margin:0;padding:0;width:${W}px;height:${H}px;overflow:hidden;background:transparent;}
.ev{position:absolute;visibility:hidden;white-space:pre;box-sizing:border-box;width:max-content;}
.ln{display:block;}
</style></head><body>
${events.map((e) => (e.kind === 'card' ? cardHtml(e, W, H) : textHtml(e))).join('\n')}
<script>
const LOADS = ${JSON.stringify(loads)};
window.__ready = async () => {
  for (const f of LOADS) { const got = await document.fonts.load(f); if (!got.length) throw new Error('font did not load: ' + f); }
  await document.fonts.ready;
  for (const img of document.querySelectorAll('img')) await img.decode().catch(() => { throw new Error('card image did not load: ' + (img.id || img.parentElement.id)); });
  return true;
};
window.__measure = () => Object.fromEntries([...document.querySelectorAll('.ev')].map((el) => {
  const b = (el.querySelector('.box') || el).getBoundingClientRect();
  return [el.id, { x0: Math.floor(b.left), y0: Math.floor(b.top), x1: Math.ceil(b.right), y1: Math.ceil(b.bottom) }];
}));
window.__show = (id) => { for (const el of document.querySelectorAll('.ev')) el.style.visibility = el.id === id ? 'visible' : 'hidden'; return true; };
</script></body></html>`;
}
