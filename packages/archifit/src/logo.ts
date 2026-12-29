// Shapes of the ArchiFit symbol on a 256 x 256 tile. Straight edges sit on whole pixels at 16px.

export const LOGO = {
  size: 256,
  radius: 32,
  line: 'M80 48H144A64 64 0 0 1 208 112V208H176V112A32 32 0 0 0 144 80H80Z',
  node: 'M56 96H144A16 16 0 0 1 160 112V208H56A8 8 0 0 1 48 200V104A8 8 0 0 1 56 96Z',
} as const;
