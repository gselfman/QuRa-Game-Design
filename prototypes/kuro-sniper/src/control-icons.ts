/** Original QuRa interface line icons. 24px grid, optically balanced 1.65px stroke. */
const paths: Record<string, string> = {
  eye: '<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/>',
  eyeClosed: '<path d="m3 3 18 18M10.6 5.1A12 12 0 0 1 12 5c6.5 0 10 7 10 7a18 18 0 0 1-4 4.7M6.4 6.4A19 19 0 0 0 2 12s3.5 7 10 7a11 11 0 0 0 5-1.2M10 10a3 3 0 0 0 4 4"/>',
  cover: '<path d="M2 22V12h9v10m-9-5h9m-4-5v5M14 22v-6l4-3 3 3m-7 2h7M16 8l-3 4 3 3m2-7-2 2"/><circle cx="17" cy="5" r="2.5"/>',
  reload: '<path d="M5 8a8 8 0 0 1 14-2l2 3M21 3v6h-6M19 16a8 8 0 0 1-14 2l-2-3M3 21v-6h6"/><path d="M10 15V9l2-2 2 2v6zm0-2h4"/>',
  lure: '<path d="m8 6-2-4 6 2 6-2-2 4m-8 0h8M8 6c-1 6-6 7-5 13 1 3 17 3 18 0 1-6-4-7-5-13"/><path d="M9 15c-2-1-2-3 0-3s2 2 0 3zm6 2c-2-1-2-3 0-3s2 2 0 3z"/>',
  skip: '<path d="m3 5 9 7-9 7V5Zm10 0 9 7-9 7V5Z"/>',
  zoom: '<circle cx="10" cy="10" r="6.5"/><path d="m15 15 6 6M10 7v6m-3-3h6"/>',
  store: '<path d="M3 9h18l-2-6H5L3 9ZM4 9v12h16V9M8 21v-7h5v7M2 9a3 3 0 0 0 5 2 3 3 0 0 0 5 0 3 3 0 0 0 5 0 3 3 0 0 0 5-2"/>',
  guide: '<path d="M3 3h7a3 3 0 0 1 3 3v15a4 4 0 0 0-3-2H3V3Zm10 3a3 3 0 0 1 3-3h5v16h-5a4 4 0 0 0-3 2M6 7h3m-3 4h3m8-4h2m-2 4h2"/>',
};
export const controlIcon = (name: string) => `<svg class="control-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths[name] || paths.eye}</svg>`;
