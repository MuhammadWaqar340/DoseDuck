// The DoseDuck app logo, "Bubbly Dosey": a front-facing, winking Dosey hugging a pill.
// Drawn on a 1024 canvas. The foreground stays inside the Android adaptive-icon
// safe circle (radius ~ 313 around the centre).
export const S = 1024;

const FIT = 0.94;
const fit = (body) => `<g transform="translate(512 512) scale(${FIT}) translate(-512 -512)">${body}</g>`;

const sparkle = (x, y, r, fill, op) => {
  const k = r * 0.15;
  return `<path d="M${x} ${y - r} C${x + k} ${y - k} ${x + k} ${y - k} ${x + r} ${y} C${x + k} ${y + k} ${x + k} ${y + k} ${x} ${y + r} C${x - k} ${y + k} ${x - k} ${y + k} ${x - r} ${y} C${x - k} ${y - k} ${x - k} ${y - k} ${x} ${y - r} Z" fill="${fill}" opacity="${op}"/>`;
};

// Capsule centred at 0,0 along the x axis.
const L = 250, T = 100, R = T / 2, H = L / 2 - R;
const CAPSULE = `M${-H} ${-R} H${H} A${R} ${R} 0 0 1 ${H} ${R} H${-H} A${R} ${R} 0 0 1 ${-H} ${-R} Z`;
const CAP_AT = 'translate(512 700) rotate(-14)';

const TUFT = 'M500 318 C474 262 512 222 556 238 C526 254 526 284 542 314 Z';
const TUFT_BACK = 'M488 322 C470 290 478 262 500 252 C494 276 500 298 512 318 Z';
const BODY = 'M512 300 C660 300 752 400 752 540 C752 690 650 782 512 782 C374 782 272 690 272 540 C272 400 364 300 512 300 Z';
const BILL = 'M446 574 C446 540 578 540 578 574 C578 606 544 618 512 618 C480 618 446 606 446 574 Z';
const WINK = 'M556 510 Q588 476 620 510';
const WINGS = `<ellipse cx="372" cy="716" rx="66" ry="46" transform="rotate(-38 372 716)"/>
<ellipse cx="652" cy="672" rx="66" ry="46" transform="rotate(30 652 672)"/>`;

/** Teal pond background with a soft halo and sparkles. `sparkles: false` for plain use. */
export const background = ({ sparkles = true } = {}) => `<defs>
<radialGradient id="lbg" cx="32%" cy="22%" r="95%"><stop offset="0" stop-color="#2FC6CC"/><stop offset=".55" stop-color="#0E8792"/><stop offset="1" stop-color="#0A4F5A"/></radialGradient>
<radialGradient id="lhalo" cx="50%" cy="50%" r="50%"><stop offset="0" stop-color="#FFFFFF" stop-opacity=".22"/><stop offset="1" stop-color="#FFFFFF" stop-opacity="0"/></radialGradient></defs>
<rect width="${S}" height="${S}" fill="url(#lbg)"/>
<circle cx="512" cy="520" r="420" fill="url(#lhalo)"/>
${sparkles ? sparkle(205, 260, 26, '#FFFFFF', 0.8) + sparkle(820, 300, 18, '#FFE27A', 0.9) + sparkle(845, 760, 22, '#FFFFFF', 0.6) + sparkle(180, 720, 14, '#FFE27A', 0.8) : ''}`;

/** Full-colour Dosey. `shadow: false` drops the soft shadow under him (for the splash). */
export const foreground = ({ shadow = true } = {}) => fit(`<defs>
<radialGradient id="lbody" cx="38%" cy="28%" r="80%"><stop offset="0" stop-color="#FFEA9A"/><stop offset=".55" stop-color="#FFC93C"/><stop offset="1" stop-color="#EFA00E"/></radialGradient>
<linearGradient id="lbeak" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#FFAE63"/><stop offset="1" stop-color="#FF7A2E"/></linearGradient></defs>
${shadow ? '<ellipse cx="512" cy="788" rx="190" ry="26" fill="#03282E" opacity=".28"/>' : ''}
<path d="${TUFT}" fill="#FFC93C"/><path d="${TUFT_BACK}" fill="#F5B312"/>
<path d="${BODY}" fill="url(#lbody)"/>
<ellipse cx="512" cy="690" rx="150" ry="78" fill="#FFF1C2" opacity=".55"/>
<ellipse cx="420" cy="380" rx="70" ry="34" fill="#FFFFFF" opacity=".35" transform="rotate(-28 420 380)"/>
<ellipse cx="438" cy="505" rx="31" ry="40" fill="#17252C"/>
<circle cx="449" cy="490" r="12" fill="#FFFFFF"/><circle cx="429" cy="521" r="5.5" fill="#FFFFFF"/>
<path d="${WINK}" fill="none" stroke="#17252C" stroke-width="15" stroke-linecap="round"/>
<ellipse cx="386" cy="580" rx="36" ry="21" fill="#FF8C8C" opacity=".8"/><ellipse cx="638" cy="580" rx="36" ry="21" fill="#FF8C8C" opacity=".8"/>
<path d="${BILL}" fill="url(#lbeak)"/>
<path d="M470 584 Q512 600 554 584" fill="none" stroke="#D9601A" stroke-width="7" stroke-linecap="round"/>
<ellipse cx="490" cy="560" rx="22" ry="8" fill="#FFFFFF" opacity=".4"/>
<g transform="${CAP_AT}"><clipPath id="lcap"><path d="${CAPSULE}"/></clipPath>
<g clip-path="url(#lcap)"><rect x="${-L / 2}" y="${-R}" width="${L / 2}" height="${T}" fill="#FFFFFF"/><rect x="0" y="${-R}" width="${L / 2}" height="${T}" fill="#FF5E6C"/></g>
<path d="M0 ${-R} V${R}" stroke="rgba(0,0,0,.12)" stroke-width="6"/>
<path d="M${-H + R * 0.1} ${-R * 0.5} H${H - R * 0.2}" stroke="#FFFFFF" stroke-opacity=".55" stroke-width="14" stroke-linecap="round"/></g>
<g fill="url(#lbody)">${WINGS}</g>
<path d="M338 700 Q360 724 392 730" fill="none" stroke="#E39A12" stroke-width="7" stroke-linecap="round" opacity=".7"/>
<path d="M684 656 Q666 684 636 690" fill="none" stroke="#E39A12" stroke-width="7" stroke-linecap="round" opacity=".7"/>`);

/** White silhouette with the eye, wink, bill and pill outline cut out (Android themed icons and the notification icon use alpha only). */
export const monochrome = () => fit(`<mask id="lmono" maskUnits="userSpaceOnUse" x="0" y="0" width="${S}" height="${S}">
<g fill="#FFFFFF"><path d="${TUFT}"/><path d="${TUFT_BACK}"/><path d="${BODY}"/></g>
<ellipse cx="438" cy="505" rx="31" ry="40" fill="#000"/>
<path d="${WINK}" fill="none" stroke="#000" stroke-width="15" stroke-linecap="round"/>
<path d="${BILL}" fill="#000"/>
<g transform="${CAP_AT}"><path d="${CAPSULE}" fill="#FFFFFF" stroke="#000" stroke-width="16"/><path d="M0 ${-R} V${R}" stroke="#000" stroke-width="12"/></g>
<g fill="#FFFFFF" stroke="#000" stroke-width="12">${WINGS}</g></mask>
<rect width="${S}" height="${S}" fill="#FFFFFF" mask="url(#lmono)"/>`);
