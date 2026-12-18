// Builds Dosey as an SVG string from src/theme/dosey-art.json, the same art the app draws.
import art from '../../src/theme/dosey-art.json' with { type: 'json' };

const { colors: C, paths: P, eye: E, cheek: K, capsuleRotate: R } = art;
let uid = 0;

/** mood: happy | reminding | worried | sleepy | proud | concerned. mono: white silhouette for monochrome icons. */
export function dosey({ mood = 'happy', pill = '#FF8A3D', mono = false, scale = 1, x = 0, y = 0 } = {}) {
  const id = `d${uid++}`;
  const rot = `rotate(${R.angle} ${R.cx} ${R.cy})`;
  const open = `<ellipse cx="${E.cx}" cy="${E.cy}" rx="${E.rx}" ry="${E.ry}" fill="${C.ink}"/><circle cx="${E.shineX}" cy="${E.shineY}" r="${E.shineR}" fill="#fff"/>`;
  const line = (d, w = 5, c = C.ink) => `<path d="${d}" stroke="${c}" stroke-width="${w}" fill="none" stroke-linecap="round" stroke-linejoin="round"/>`;
  if (mono) {
    return `<g transform="translate(${x} ${y}) scale(${scale})"><mask id="${id}m"><rect x="-50" y="-50" width="300" height="300" fill="#fff"/>
<ellipse cx="${E.cx}" cy="${E.cy}" rx="${E.rx}" ry="${E.ry}" fill="#000"/><g transform="${rot}"><path d="${P.capsule}" fill="#000"/></g></mask>
<g mask="url(#${id}m)" fill="#fff"><path d="${P.body}"/><path d="${P.tuft}"/><path d="${P.head}"/><path d="${P.beak}"/></g></g>`;
  }
  const eye = { happy: line(P.eyeHappy), proud: line(P.eyeHappy), sleepy: line(P.eyeClosed) }[mood] ?? open;
  const extras = {
    worried: line(P.browWorried, 4) + `<path d="${P.sweat}" fill="${C.sweat}"/>`,
    concerned: line(P.browConcerned, 4),
    sleepy: line(P.zBig, 4, C.ink) + line(P.zSmall, 3.5, C.ink),
    proud: line(P.ribbon, 6, C.ribbon) + `<path d="${P.medal}" fill="${C.medal}" stroke="${C.medalLine}" stroke-width="3"/>`,
  }[mood] ?? '';
  return `<g transform="translate(${x} ${y}) scale(${scale})">
<path d="${P.body}" fill="${C.body}"/><path d="${P.belly}" fill="${C.shade}" opacity=".55"/>
<path d="${P.tuft}" fill="${C.body}"/><path d="${P.head}" fill="${C.body}"/>
<path d="${P.beak}" fill="${C.beak}"/>${line(P.mouth, 3, C.beakLine)}
${eye}<ellipse cx="${K.cx}" cy="${K.cy}" rx="${K.rx}" ry="${K.ry}" fill="${C.cheek}" opacity="${K.opacity}"/>
<g transform="${rot}"><clipPath id="${id}c"><path d="${P.capsule}"/></clipPath>
<g clip-path="url(#${id}c)"><rect x="50" y="108" width="46" height="48" fill="${C.capsuleLight}"/><rect x="96" y="108" width="50" height="48" fill="${pill}"/></g>
${line(P.capsuleShine, 5, '#FFFFFF').replace('/>', ' opacity=".55"/>')}
<path d="${P.capsule}" fill="none" stroke="${C.ink}" stroke-opacity=".12" stroke-width="2"/></g>
${extras}</g>`;
}

export const svgDoc = (w, h, body) =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">${body}</svg>`;
