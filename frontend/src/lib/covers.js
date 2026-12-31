/** Colours a pass holder can choose for the top of their profile. The names are also checked by the server. */
export const COVERS = [
  ['', 'Teal', 'bg-freelance'],
  ['violet', 'Violet', 'bg-exchange'],
  ['orange', 'Orange', 'bg-team'],
  ['blue', 'Blue', 'bg-blue-700'],
  ['rose', 'Rose', 'bg-rose-700'],
  ['ink', 'Black', 'bg-ink'],
  ['sun', 'Yellow', 'bg-sun'],
];
export const coverClass = (key) => (COVERS.find(([k]) => k === key) ?? COVERS[0])[2];
