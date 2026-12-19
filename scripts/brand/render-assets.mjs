// Renders every brand PNG in assets/images from the cheering doctor's-coat Dosey (scripts/brand/dosey-icon*.png)
// on the Royal Gradient background.
// Run: npm i --no-save @resvg/resvg-js@2 && node scripts/brand/render-assets.mjs
import { Resvg } from '@resvg/resvg-js';
import fs from 'node:fs';
import path from 'node:path';

const HERE = import.meta.dirname;
const OUT = path.resolve(HERE, '../../assets/images');
const S = 1024;
// The pictures are 542 x 641 (Dosey trimmed from assets/images/dosey/dosey-happy.png, 12px margin).
const PW = 542, PH = 641;
const pic = (name) => `data:image/png;base64,${fs.readFileSync(path.join(HERE, name)).toString('base64')}`;
const DOSEY = pic('dosey-icon.png');
const MONO = pic('dosey-icon-mono.png');
const SILHOUETTE = pic('dosey-icon-silhouette.png');

const doc = (body) => `<svg xmlns="http://www.w3.org/2000/svg" width="${S}" height="${S}" viewBox="0 0 ${S} ${S}">${body}</svg>`;
const png = (svg, width, name) =>
  fs.writeFileSync(path.join(OUT, name), new Resvg(svg, { fitTo: { mode: 'width', value: width } }).render().asPng());
// Dosey centred on the canvas at `scale` (share of the picture's natural size).
const centred = (href, scale) => {
  const w = PW * scale, h = PH * scale;
  return `<image href="${href}" x="${(S - w) / 2}" y="${(S - h) / 2}" width="${w}" height="${h}"/>`;
};

const sparkle = (x, y, r, fill, op) => {
  const k = r * 0.15;
  return `<path d="M${x} ${y - r} C${x + k} ${y - k} ${x + k} ${y - k} ${x + r} ${y} C${x + k} ${y + k} ${x + k} ${y + k} ${x} ${y + r} C${x - k} ${y + k} ${x - k} ${y + k} ${x - r} ${y} C${x - k} ${y - k} ${x - k} ${y - k} ${x} ${y - r} Z" fill="${fill}" opacity="${op}"/>`;
};
// Royal Gradient: navy (#11307F) to royal blue (#1B55D6), with a soft glow behind Dosey.
const background = (sparkles = true) => `<defs>
<radialGradient id="bg" cx="50%" cy="38%" r="75%"><stop offset="0" stop-color="#3A74F0"/><stop offset=".55" stop-color="#1B55D6"/><stop offset="1" stop-color="#11307F"/></radialGradient>
<radialGradient id="halo" cx="50%" cy="50%" r="50%"><stop offset="0" stop-color="#FFFFFF" stop-opacity=".25"/><stop offset="1" stop-color="#FFFFFF" stop-opacity="0"/></radialGradient></defs>
<rect width="${S}" height="${S}" fill="url(#bg)"/><circle cx="512" cy="470" r="360" fill="url(#halo)"/>
${sparkles ? sparkle(250, 250, 22, '#FFE27A', 0.9) + sparkle(790, 230, 15, '#FFFFFF', 0.8) + sparkle(805, 800, 18, '#FFE27A', 0.7) + sparkle(220, 780, 12, '#FFFFFF', 0.6) : ''}`;

// Launcher: Dosey fits inside the adaptive-icon safe circle.
const ICON_SCALE = 640 / PH;
png(doc(background()), S, 'android-icon-background.png');
png(doc(centred(DOSEY, ICON_SCALE)), S, 'android-icon-foreground.png');
png(doc(centred(MONO, ICON_SCALE)), S, 'android-icon-monochrome.png');
png(doc(background() + centred(DOSEY, ICON_SCALE)), S, 'icon.png');
png(doc(background(false) + centred(DOSEY, 780 / PH)), 48, 'favicon.png');
png(doc(centred(DOSEY, 780 / PH)), S, 'splash-icon.png');
// Status-bar notification icon: plain white silhouette on transparent; Android tints it.
png(doc(centred(SILHOUETTE, 1000 / PH)), 96, 'notification-icon.png');
console.log('Brand assets written to', OUT);
