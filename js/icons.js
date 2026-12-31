// Ícones em linha, ao estilo SF Symbols (desenhados de raiz).
const P = {
  lamp: '<path d="M13 5.5c4 0 7.5 2.6 7.5 6.5s-3.5 6.5-7.5 6.5c-1.3-1.8-2-4-2-6.500s.7-4.700 2-6.500z"/><path class="beam" d="M8 7L3 6M7.300 10.500l-4.800-.2M7.300 14l-4.800.5M8 17.300l-5 1.400"/>',
  sync: '<path d="M4.500 12a7.500 7.500 0 0 1 12.900-5.200L20 9M20 4.500V9h-4.500M19.500 12a7.500 7.500 0 0 1-12.900 5.200L4 15M4 19.500V15h4.500"/>',
  swap: '<path d="M7 4v14M7 4L3.500 7.500M7 4l3.500 3.500M17 20V6M17 20l-3.500-3.500M17 20l3.500-3.500"/>',
  close: '<path d="M7 7l10 10M17 7L7 17"/>',
  cutout: '<path d="M4 8V6a2 2 0 0 1 2-2h2M16 4h2a2 2 0 0 1 2 2v2M20 16v2a2 2 0 0 1-2 2h-2M8 20H6a2 2 0 0 1-2-2v-2M6.500 15v-2.500l1.500-3.500h8l1.500 3.500V15z"/>',
  fuel: '<path d="M4 21V5a2 2 0 0 1 2-2h6a2 2 0 0 1 2 2v16M3 21h12M6 8h6M14 9h2a2 2 0 0 1 2 2v5a1.5 1.5 0 0 0 3 0V8l-3-3"/>',
  wrench: '<path d="M14.7 6.3a4 4 0 0 0-5.4 5.2l-5.7 5.7a1.8 1.8 0 0 0 2.6 2.6l5.7-5.7a4 4 0 0 0 5.2-5.4l-2.5 2.5-2.3-.5-.5-2.3z"/>',
  bell: '<path d="M6 9a6 6 0 1 1 12 0c0 6.5 3 8 3 8H3s3-1.5 3-8M10 20.5a2 2 0 0 0 4 0"/>',
  car: '<path d="M3 16v-4l2-5a2 2 0 0 1 1.9-1.4h10.2A2 2 0 0 1 19 7l2 5v4a1 1 0 0 1-1 1h-1M5 17H4a1 1 0 0 1-1-1M9 17h6M3.5 12h17"/><circle cx="7" cy="17" r="2"/><circle cx="17" cy="17" r="2"/>',
  moto: '<circle cx="5.2" cy="16.4" r="3.4"/><circle cx="18.8" cy="16.4" r="3.4"/><path d="M15.200 6.500h-2.400M15.200 6.500l3.600 9.900"/><path d="M2.800 10.200h5.700c1 0 1.500.6 2 1.300.8-1.700 2-2.300 3.600-2.300h2l1 2.600c-1.600.6-2.600 1.900-2.900 4.600H9.600c0-2.800-1.700-4.600-4.400-4.600z"/>',
  chain: '<rect x="2.5" y="8.500" width="9" height="7" rx="3.500"/><rect x="12.500" y="8.500" width="9" height="7" rx="3.500"/><path d="M8 12h8"/>',
  helmet: '<path d="M20.500 14.500A8.500 8.500 0 1 0 3.500 13v3.500a2 2 0 0 0 2 2h6l1.500-3h7.500z"/><path d="M20 10.500h-6.500a2 2 0 0 0-2 2v.5a2.500 2.500 0 0 0 2.500 2.500"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  chevronDown: '<path d="M7 10l5 5 5-5"/>',
  chevronRight: '<path d="M10 7l5 5-5 5"/>',
  check: '<path pathLength="1" d="M5 12.5l4.5 4.5L19 7.5"/>',
  calendar: '<rect x="3.5" y="5" width="17" height="15.5" rx="3"/><path d="M3.5 10h17M8 3v4M16 3v4"/>',
  road: '<path d="M8 3L4 21M16 3l4 18M12 4v3M12 10.5v3M12 17v3"/>',
  parking: '<rect x="3.5" y="3.5" width="17" height="17" rx="4"/><path d="M9.5 17V7.5h3.5a2.75 2.75 0 0 1 0 5.5H9.5"/>',
  euro: '<path d="M17.5 6.5A7 7 0 1 0 17.5 17.5M4 10h9M4 14h9"/>',
  users: '<circle cx="9" cy="8" r="3.2"/><path d="M3 19.5a6 6 0 0 1 12 0M16 5.2a3 3 0 0 1 0 5.6M18 14.2a5.5 5.5 0 0 1 3 5.3"/>',
  receipt: '<path d="M6 3h12v18l-2.5-1.5L13 21l-2.5-1.5L8 21l-2-1.5zM9 8h6M9 12h6M9 16h3"/>',
  print: '<path d="M7 9V3.5h10V9M7 17H4.5A1.5 1.5 0 0 1 3 15.5v-5A1.5 1.5 0 0 1 4.5 9h15a1.5 1.5 0 0 1 1.5 1.5v5a1.5 1.5 0 0 1-1.5 1.5H17M7 14h10v7H7z"/>',
  table: '<rect x="3.5" y="4" width="17" height="16" rx="2.5"/><path d="M3.5 9.5h17M3.5 15h17M9.5 9.5V20"/>',
  trash: '<path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/>',
  share: '<path d="M12 3v12M8 7l4-4 4 4M5 13v6a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-6"/>',
  download: '<path d="M12 3v12M8 11l4 4 4-4M5 15v4a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-4"/>',
  gear: '<circle cx="12" cy="12" r="3.2"/><path d="M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3M5.3 5.3l2.1 2.1M16.6 16.6l2.1 2.1M5.3 18.7l2.1-2.1M16.6 7.4l2.1-2.1"/>',
  belt: '<path fill="none" d="M7.21 5.81L3.21 16.62A3.4 3.4 0 0 0 8.52 20.45L17.52 13.25A6.6 6.6 0 1 0 7.21 5.81Z"/><circle cx="13.4" cy="8.1" r="4" stroke-width="1.8" stroke-dasharray="1 1.1"/><circle cx="13.4" cy="8.1" r="1.5" fill="currentColor" stroke="none"/><circle cx="6.4" cy="17.8" r="1.4" fill="currentColor" stroke="none"/>',
  engine: '<path d="M9 4.5h6M12 4.5v3"/><path d="M6 9h3l1.5-1.5H15L16.5 9H18v2h2V9.5h1.5v7H20V15h-2v2.5l-2 2h-6l-2-2H6z"/><path d="M3.5 10v5M3.5 12.5H6"/>',
  tpms: '<path d="M6.6 5.2C4.3 8.3 4.3 14.8 6.2 18h11.6c1.9-3.2 1.9-9.7-.4-12.8"/><path d="M8 18v2.3M11 18v2.3M14 18v2.3M17 18v1.6M7 20.3h10"/><path d="M12 8.3v4.6"/><circle cx="12" cy="15.6" r="0.9" fill="currentColor" stroke="none"/>',
  tyre: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5.6"/><path d="M12.00 10.40L12.00 6.70M13.52 11.51L17.04 10.36M12.94 13.29L15.12 16.29M11.06 13.29L8.88 16.29M10.48 11.51L6.96 10.36"/><circle cx="12" cy="12" r="1.4" fill="currentColor" stroke="none"/>',
  oilcan: '<path d="M3.5 11.5h3l1.5-1.5h5.5l1.5 1.5 5.5-2.5-3.6 6.6a1.6 1.6 0 0 1-1.4.9H5.1a1.6 1.6 0 0 1-1.6-1.6z"/><path d="M9.5 10V8h3v2M8 8h6"/><path d="M21 13.2c0 .9-.5 1.6-1.1 1.6s-1.1-.7-1.1-1.6c0-.6.4-1.3 1.1-2.1.7.8 1.1 1.5 1.1 2.1z"/>',
  brake: '<circle cx="11" cy="13" r="7.5"/><circle cx="11" cy="13" r="2.2"/><path d="M14.2 5.3a8.5 8.5 0 0 1 4.6 4.5" stroke-width="3.2"/><circle cx="7.6" cy="11" r="0.7" fill="currentColor" stroke="none"/><circle cx="14.4" cy="15" r="0.7" fill="currentColor" stroke="none"/><circle cx="9" cy="16.6" r="0.7" fill="currentColor" stroke="none"/>',
  wash: '<path d="M4 19v-3.2l1.8-3.6c.3-.6.9-1 1.6-1h9.2c.7 0 1.3.4 1.6 1l1.8 3.6V19z"/><path d="M4 16.2h16M7 19v1.5M17 19v1.5"/><path d="M8 3.6c-.8 1-1.2 1.7-1.2 2.3a1.2 1.2 0 0 0 2.4 0c0-.6-.4-1.3-1.2-2.3zM12 2.6c-.8 1-1.2 1.7-1.2 2.3a1.2 1.2 0 0 0 2.4 0c0-.6-.4-1.3-1.2-2.3zM16 3.6c-.8 1-1.2 1.7-1.2 2.3a1.2 1.2 0 0 0 2.4 0c0-.6-.4-1.3-1.2-2.3z"/>',
  alert: '<path d="M10.3 4.2 2.8 17.3A2 2 0 0 0 4.5 20.3h15a2 2 0 0 0 1.7-3L13.7 4.2a2 2 0 0 0-3.4 0z"/><path d="M12 9.3v4.4"/><circle cx="12" cy="16.7" r="0.9" fill="currentColor" stroke="none"/>',
  tire: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="3.5"/><path d="M12 3v5.5M12 15.5V21M3 12h5.5M15.5 12H21"/>',
  drop: '<path d="M12 3s6 6.6 6 11a6 6 0 0 1-12 0c0-4.4 6-11 6-11z"/>',
  disc: '<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="2.5"/><path d="M6 6.5A8.5 8.5 0 0 1 17.5 5.6"/>',
  battery: '<rect x="3" y="7" width="16" height="10" rx="2.2"/><path d="M21 10.5v3M7 12h4M9 10v4"/>',
  dots: '<circle cx="6" cy="12" r="1.3"/><circle cx="12" cy="12" r="1.3"/><circle cx="18" cy="12" r="1.3"/>',
  shield: '<path d="M12 3l7.5 3v6c0 4.8-3.3 7.8-7.5 9-4.2-1.2-7.5-4.2-7.5-9V6z"/>',
  doc: '<path d="M7 3h7l5 5v13H7zM14 3v5h5M10 13h6M10 17h6"/>',
  clipboard: '<rect x="5" y="4.5" width="14" height="16.5" rx="2.2"/><path d="M9 4.5V3h6v1.5M9 13l2 2 4-4"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7.5v.5"/>',
  phone: '<rect x="7" y="2.5" width="10" height="19" rx="2.5"/><path d="M11 18.5h2"/>',
  pin: '<path d="M12 21s7-6.2 7-11.5a7 7 0 0 0-14 0C5 14.8 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.5"/>',
  gauge: '<path d="M4 17a8.5 8.5 0 1 1 16 0M12 14l4-5"/><circle cx="12" cy="14.5" r="1.3"/>',
  cloud: '<path d="M7 18.5a4.5 4.5 0 0 1-.7-8.95 6 6 0 0 1 11.5 1.45A3.8 3.8 0 0 1 17.2 18.5z"/>',
  user: '<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>',
  logout: '<path d="M15 4h3a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-3M10 17l-5-5 5-5M5 12h11"/>',
  key: '<circle cx="8" cy="15" r="4"/><path d="M11 12l9-9M17 6l3 3M14.5 8.5l2 2"/>',
  camera: '<path d="M4 8.5A1.5 1.5 0 0 1 5.5 7h2.2l1.3-2h6l1.3 2h2.2A1.5 1.5 0 0 1 20 8.5v9a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 4 17.5z"/><circle cx="12" cy="12.8" r="3.4"/>',
  bolt: '<path d="M13 2.5L5 13.5h6l-1 8 8-11h-6z"/>'
};

export const icon = (name, cls = '') =>
  `<svg class="ico ${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${P[name] || ''}</svg>`;

// Ícones da barra de separadores, com partes que se animam ao tocar:
// carro (anda e as rodas giram), bomba (cai uma gota), chave (aperta),
// sino (toca) e perfil (acena com a cabeça).
const TAB = {
  moto: '<g class="a-body"><path d="M15.200 6.500h-2.400M15.200 6.500l3.600 9.900"/><path d="M2.800 10.200h5.700c1 0 1.500.6 2 1.300.8-1.700 2-2.300 3.600-2.300h2l1 2.600c-1.600.6-2.600 1.900-2.900 4.600H9.600c0-2.800-1.700-4.600-4.400-4.600z"/></g>' +
    '<g class="a-wheel"><circle cx="5.2" cy="16.4" r="3.4"/><path d="M5.2 14.900v3"/></g>' +
    '<g class="a-wheel"><circle cx="18.8" cy="16.4" r="3.4"/><path d="M18.8 14.900v3"/></g>',
  car: '<g class="a-body"><path d="M3 16v-4l2-5a2 2 0 0 1 1.9-1.4h10.2A2 2 0 0 1 19 7l2 5v4a1 1 0 0 1-1 1h-1M5 17H4a1 1 0 0 1-1-1M9 17h6M3.5 12h17"/></g>' +
    '<g class="a-wheel"><circle cx="7" cy="17" r="2"/><path d="M7 15.6v2.8"/></g>' +
    '<g class="a-wheel"><circle cx="17" cy="17" r="2"/><path d="M17 15.6v2.8"/></g>',
  fuel: '<g class="a-pump"><path d="M4 21V5a2 2 0 0 1 2-2h6a2 2 0 0 1 2 2v16M3 21h12M6 8h6M14 9h2a2 2 0 0 1 2 2v5a1.5 1.5 0 0 0 3 0V8l-3-3"/></g>' +
    '<path class="a-drop" d="M18 6.6s1.3 1.5 1.3 2.4a1.3 1.3 0 0 1-2.6 0c0-.9 1.3-2.4 1.3-2.4z" fill="currentColor" stroke="none"/>',
  maint: '<g class="a-wrench"><path d="M14.7 6.3a4 4 0 0 0-5.4 5.2l-5.7 5.7a1.8 1.8 0 0 0 2.6 2.6l5.7-5.7a4 4 0 0 0 5.2-5.4l-2.5 2.5-2.3-.5-.5-2.3z"/></g>',
  rem: '<g class="a-bell"><path d="M6 9a6 6 0 1 1 12 0c0 6.5 3 8 3 8H3s3-1.5 3-8"/><path class="a-clapper" d="M10 20.5a2 2 0 0 0 4 0"/></g>',
  profile: '<g class="a-head"><circle cx="12" cy="8" r="4"/></g><path d="M4 21a8 8 0 0 1 16 0"/>'
};

export const tabIcon = (name) =>
  `<svg class="ico tab-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${TAB[name] || ''}</svg>`;
