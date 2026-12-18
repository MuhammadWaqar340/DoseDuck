// Renders every brand PNG in assets/images from the Dosey art.
// Run: npm i --no-save @resvg/resvg-js@2 && node scripts/brand/render-assets.mjs
import { Resvg } from '@resvg/resvg-js';
import fs from 'node:fs';
import path from 'node:path';
import { dosey, svgDoc } from './dosey-svg.mjs';

const OUT = path.resolve(import.meta.dirname, '../../assets/images');
const S = 1024;
const png = (svg, width, name) =>
  fs.writeFileSync(path.join(OUT, name), new Resvg(svg, { fitTo: { mode: 'width', value: width } }).render().asPng());

// Pond background: brand teal with a soft light spot and two ripples under the duck.
const pond = `<defs><radialGradient id="g" cx="35%" cy="28%" r="85%"><stop offset="0" stop-color="#18A0AE"/>
<stop offset=".6" stop-color="#0E7482"/><stop offset="1" stop-color="#0A5560"/></radialGradient></defs>
<rect width="${S}" height="${S}" fill="url(#g)"/>
<g fill="none" stroke="#FFFFFF" stroke-linecap="round" opacity=".16" stroke-width="14">
<path d="M250 745 Q512 795 774 745"/><path d="M330 805 Q512 840 694 805"/></g>`;

// Dosey centred in a square, `share` = duck art width as a share of the canvas.
const centred = (share, opts = {}) => {
  const scale = (S * share) / 200;
  const off = (S - 200 * scale) / 2;
  return dosey({ scale, x: off - S * 0.012, y: off - S * 0.035, ...opts });
};

png(svgDoc(S, S, pond), S, 'android-icon-background.png');
png(svgDoc(S, S, centred(0.5)), S, 'android-icon-foreground.png');
png(svgDoc(S, S, centred(0.5, { mono: true })), S, 'android-icon-monochrome.png');
png(svgDoc(S, S, pond + centred(0.6)), S, 'icon.png');
png(svgDoc(S, S, pond + centred(0.6)), 48, 'favicon.png');
png(svgDoc(S, S, centred(0.62)), S, 'splash-icon.png');
// Status-bar notification icon: white silhouette on transparent, Android tints it.
png(svgDoc(S, S, centred(0.82, { mono: true })), 96, 'notification-icon.png');
console.log('Brand assets written to', OUT);
