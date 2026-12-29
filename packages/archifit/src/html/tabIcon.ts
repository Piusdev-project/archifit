// The archifit.io tab icon in its colors for a light background, so a saved diagram and the site are
// told apart in the tab bar.

import { LOGO } from '@/logo';

const { size, radius, line, node } = LOGO;

const SVG =
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${size} ${size}">` +
  `<rect width="${size}" height="${size}" rx="${radius}" fill="#FFFFFF"/>` +
  `<path fill="#15191D" d="${line}"/>` +
  `<path fill="#C22E16" d="${node}"/>` +
  '</svg>';

export const TAB_ICON = `data:image/svg+xml,${encodeURIComponent(SVG)}`;
