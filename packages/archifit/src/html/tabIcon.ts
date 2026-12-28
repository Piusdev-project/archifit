// The archifit.io tab icon in its colors for a light background, so a saved diagram and the site are
// told apart in the tab bar. Its edges sit on whole pixels at 16px.

const SVG =
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 256 256">' +
  '<rect width="256" height="256" rx="32" fill="#FFFFFF"/>' +
  '<path fill="#15191D" d="M80 48H144A64 64 0 0 1 208 112V208H176V112A32 32 0 0 0 144 80H80Z"/>' +
  '<path fill="#C22E16" d="M56 96H144A16 16 0 0 1 160 112V208H56A8 8 0 0 1 48 200V104A8 8 0 0 1 56 96Z"/>' +
  '</svg>';

export const TAB_ICON = `data:image/svg+xml,${encodeURIComponent(SVG)}`;
