const paths = {
  plus: 'M5 12h14M12 5v14',
  globe: 'M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0ZM2 12h20M12 2C6 7 6 17 12 22C18 17 18 7 12 2Z',
  minus: 'M5 12h14',
  close: 'M6 6l12 12M6 18L18 6',
  down: 'M6 9l6 6 6-6',
  right: 'M9 6l6 6-6 6',
  check: 'M4 12l5 5L20 6',
  palette:
    'M12 2a10 10 0 1 0 0 20c1.9 0 2.8-1.8 1.7-3.2-1.3-1.7-.1-3.8 2-3.8H18c2.3 0 4-1.7 4-4 0-4.8-4.7-9-10-9ZM6.3 12h.1M8 7.8h.1M12.8 6h.1M17 9h.1',
  help: 'M22 12A10 10 0 1 1 2 12a10 10 0 1 1 20 0M9 9a3 3 0 1 1 5 2.2c-1 .8-2 1-2 2.8M12 17h.01',
  save: 'M3 5h18v12H3zM8 21h8m-4-4v4M8 11l3 3 5-6',
  grid: 'M4 3h16a1 1 0 0 1 1 1v16a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1M9 3v18M15 3v18M3 9h18M3 15h18',
  layers: 'M2 7l10-5 10 5-10 5zM2 12l10 5 10-5M2 17l10 5 10-5',
  focus:
    'M3 9V5q0-2 2-2h4m6 0h4q2 0 2 2v4m0 6v4q0 2-2 2h-4m-6 0H5q-2 0-2-2v-4M16 12a4 4 0 1 1-8 0 4 4 0 1 1 8 0',
  fit: 'M3 9V3h6m6 0h6v6M3 15v6h6m6 0h6v-6',
  history: 'M3 5v5h5M3 10a9 9 0 1 1 2 8M12 7v5l3 2',
  chart: 'M4 20V10M10 20V4M16 20V8M22 20v-6',
  upload: 'M12 16V3m-5 5 5-5 5 5M4 14v5a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-5',
  pin: 'M20 10c0 6-8 12-8 12S4 16 4 10a8 8 0 0 1 16 0M15 10a3 3 0 1 1-6 0 3 3 0 1 1 6 0',
  rotate: 'M3 4v6h6M3 10a9 9 0 1 1 2 8',
  trash: 'M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15M10 10v7m4-7v7',
  photo:
    'M5 3h14q2 0 2 2v14q0 2-2 2H5q-2 0-2-2V5q0-2 2-2M3 17l5-5 4 4 4-5 5 6M12 8a2 2 0 1 1-4 0 2 2 0 1 1 4 0',
  puzzle: 'M3 5h6a3 3 0 1 1 6 0h5v6a3 3 0 1 1 0 6v4h-5a3 3 0 1 0-6 0H3v-5a3 3 0 1 0 0-6z',
  target: 'M19 12a7 7 0 1 1-14 0 7 7 0 1 1 14 0M12 2v5m0 10v5M2 12h5m10 0h5',
  expand: 'M9 4H4v5M4 4l6 6m10 5v5h-5m5 0-6-6M15 4h5v5m0-5-6 6M4 15v5h5m-5 0 6-6',
  dots: 'M5 12h.2m6.8 0h.2m6.8 0h.2',
};
export function icon(key) {
  return `<svg class="ico" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${key === 'dots' ? 4 : 1.85}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${paths[key]}"/></svg>`;
}
