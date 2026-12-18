// Renders every brand PNG in assets/images from the "Bubbly Dosey" logo (scripts/brand/logo.mjs).
// Run: npm i --no-save @resvg/resvg-js@2 && node scripts/brand/render-assets.mjs
import { Resvg } from '@resvg/resvg-js';
import fs from 'node:fs';
import path from 'node:path';
import { S, background, foreground, monochrome } from './logo.mjs';

const OUT = path.resolve(import.meta.dirname, '../../assets/images');
const doc = (body, box = `0 0 ${S} ${S}`) =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="${S}" height="${S}" viewBox="${box}">${body}</svg>`;
const png = (svg, width, name) =>
  fs.writeFileSync(path.join(OUT, name), new Resvg(svg, { fitTo: { mode: 'width', value: width } }).render().asPng());

png(doc(background()), S, 'android-icon-background.png');
png(doc(foreground()), S, 'android-icon-foreground.png');
png(doc(monochrome()), S, 'android-icon-monochrome.png');
png(doc(background() + foreground()), S, 'icon.png');
png(doc(background({ sparkles: false }) + foreground()), 48, 'favicon.png');
png(doc(foreground({ shadow: false })), S, 'splash-icon.png');
// Status-bar notification icon: white silhouette on transparent, cropped close; Android tints it.
png(doc(monochrome(), '232 222 560 560'), 96, 'notification-icon.png');
console.log('Brand assets written to', OUT);
