/* Every icon in VORTX, drawn for VORTX. */
'use strict';
const I = (() => {
  const line = (d, w = 1.9, box = '0 0 24 24') => `<svg viewBox="${box}" class="st" style="stroke-width:${w}">${d}</svg>`, solid = (d, box = '0 0 24 24') => `<svg viewBox="${box}">${d}</svg>`;
  /* Triangles with soft corners: filled, with a round stroke of the same colour. */
  const soft = (d, w, box) => `<svg viewBox="${box}" style="stroke:currentColor;stroke-width:${w};stroke-linejoin:round">${d}</svg>`;
  const star = (R, r) => { let p = ''; for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, q = i % 2 ? r : R; p += (i ? 'L' : 'M') + (12 + q * Math.cos(a)).toFixed(2) + ' ' + (12.6 + q * Math.sin(a)).toFixed(2); } return p + 'Z'; };
  return {
    line,
    home: solid('<path fill-rule="evenodd" d="M10.300 3.900a2.600 2.600 0 0 1 3.400 0l6.300 5.500c.7.600 1 1.400 1 2.200v6.200a3.200 3.200 0 0 1-3.200 3.200H6.200A3.200 3.200 0 0 1 3 17.800v-6.200c0-.8.300-1.600 1-2.200zM8 13.700a4 4 0 0 0 8 0 1 1 0 0 0-1-1H9a1 1 0 0 0-1 1z"/>'),
    songs: solid('<path d="M8.400 6.700c0-.9.600-1.700 1.500-1.900l8.200-1.900A1.900 1.900 0 0 1 20.400 4.800v10.700a3.400 3.400 0 1 1-2.300-3.200V8.100l-7.400 1.700v7.900a3.400 3.400 0 1 1-2.300-3.200z"/>'),
    albums: solid('<path d="M7.200 3.200h9.600" fill="none" stroke="currentColor" stroke-width="1.700" stroke-linecap="round"/><path d="M5.300 6.300h13.400" fill="none" stroke="currentColor" stroke-width="1.700" stroke-linecap="round"/><path fill-rule="evenodd" d="M6.200 8.600h11.600a3 3 0 0 1 3 3v7a3 3 0 0 1-3 3H6.200a3 3 0 0 1-3-3v-7a3 3 0 0 1 3-3zM12 11.300a3.800 3.800 0 1 0 0 7.600 3.800 3.800 0 0 0 0-7.600zm0 2.700a1.100 1.100 0 1 1 0 2.200 1.100 1.100 0 0 1 0-2.200z"/>'),
    lists: `<svg viewBox="0 0 24 24"><g class="st" style="stroke-width:2.500"><path d="M4 6.200h15.500M4 12h8M4 17.800h6"/></g><path d="M14.500 12.300c0-1 1.100-1.600 2-1.100l4.700 2.900c.8.500.8 1.700 0 2.200l-4.700 2.900c-.9.500-2-.1-2-1.100z"/></svg>`,
    search: line('<circle cx="10.500" cy="10.500" r="6.600"/><path d="m15.600 15.600 5 5"/>', 2.5),
    play: soft('<path d="M4.500 4 20 13 4.500 22z"/>', 4.500, '0 0 23.500 26'),
    pause: solid('<rect x="0" y="0" width="9.600" height="35" rx="2.400"/><rect x="16.400" y="0" width="9.600" height="35" rx="2.400"/>', '0 0 26 35'),
    next: soft('<path d="M2 3.200 15.300 11 2 18.800zM19 3.200 32.300 11 19 18.800z"/>', 3.200, '0 0 34.500 22'),
    prev: soft('<path d="M32.500 3.200 19.200 11l13.300 7.800zM15.500 3.200 2.200 11l13.300 7.800z"/>', 3.200, '0 0 34.500 22'),
    star: line(`<path d="${star(8.300, 3.700)}"/>`, 1.900), starred: `<svg viewBox="0 0 24 24" style="stroke:currentColor;stroke-width:1.900;stroke-linejoin:round"><path d="${star(8.300, 3.700)}"/></svg>`,
    dots: solid('<circle cx="5" cy="12" r="1.850"/><circle cx="12" cy="12" r="1.850"/><circle cx="19" cy="12" r="1.850"/>'),
    down: line('<path d="M12 4.200v15M5.800 13.200l6.200 6.200 6.200-6.200"/>', 2.200),
    shuffle: `<svg viewBox="0 0 26 24"><g class="st" style="stroke-width:2"><path d="M1.800 6.600h3.400c1.600 0 2.900.7 3.800 2l4.600 6.800c.9 1.300 2.200 2 3.800 2h1.800M1.800 17.400h3.400c1.600 0 2.900-.7 3.800-2l.8-1.200M12.800 9.800l.8-1.200c.9-1.300 2.200-2 3.800-2h1.800"/></g><path d="M19.300 3.300v6.600l5-3.300zM19.300 14.100v6.600l5-3.300z" style="stroke:currentColor;stroke-width:1.200;stroke-linejoin:round"/></svg>`,
    words: line('<path d="M6.300 3.200h11.400a4 4 0 0 1 4 4v7.200a4 4 0 0 1-4 4h-5.300l-3.700 3.200c-.5.400-1.200.1-1.200-.6v-2.600H6.300a4 4 0 0 1-4-4V7.200a4 4 0 0 1 4-4z"/><path d="M7.300 8.700h9.400M7.300 12.700h5.800" style="stroke-width:2.100"/>', 1.750),
    output: `<svg viewBox="0 0 24 24"><g class="st" style="stroke-width:1.700"><path d="M6.500 18.200a9.300 9.300 0 1 1 11 0"/><path d="M8.700 14.700a5.300 5.300 0 1 1 6.600 0"/></g><circle cx="12" cy="10.600" r="1.900"/><rect x="8.300" y="17" width="7.400" height="4.800" rx="2.400"/></svg>`,
    queue: `<svg viewBox="0 0 24 24"><g class="st" style="stroke-width:1.900"><path d="M8.200 5.500h13M8.200 12h13M8.200 18.500h13"/></g><circle cx="3.500" cy="5.500" r="1.350"/><circle cx="3.500" cy="12" r="1.350"/><circle cx="3.500" cy="18.500" r="1.350"/></svg>`,
    repeat: line('<path d="M4 11V9.500A3.500 3.500 0 0 1 7.500 6H19M16 3l3 3-3 3M20 13v1.500a3.500 3.500 0 0 1-3.500 3.500H5M8 21l-3-3 3-3"/>'),
    timer: line('<path d="M19.500 14.500A8 8 0 1 1 9.500 4.500a6.500 6.500 0 0 0 10 10z"/>'),
    plus: line('<path d="M12 5v14M5 12h14"/>', 2.200), back: line('<path d="M14.800 4.800 7.600 12l7.200 7.200"/>', 2.500), into: line('<path d="m9 5 7 7-7 7"/>', 2.600),
    after: line('<path d="M4 6h16M4 11h16M4 17h7M17.500 14.500v6M14.500 17.500h6"/>'), bin: line('<path d="M4.500 7h15M9.500 7V4.500h5V7M6.500 7l.8 12.500h9.400L17.500 7"/>'), cross: line('<path d="m7 7 10 10M17 7 7 17"/>'),
    brush: line('<path d="M14.500 4.300 19.700 9.500 10.200 19a3.700 3.700 0 0 1-5.200-5.200zM12 6.800l5.200 5.200"/>'), image: line('<rect x="3.300" y="4.500" width="17.400" height="15" rx="3.500"/><circle cx="8.800" cy="9.800" r="1.600"/><path d="m4 17 4.800-4.300 3.400 3 3.300-3.400 4.700 4.700"/>'),
    clear: line('<rect x="2.800" y="5" width="13" height="9.500" rx="3.500"/><rect x="8.200" y="9.500" width="13" height="9.500" rx="3.500"/>', 1.700), tinted: solid('<rect x="2" y="4.200" width="14.600" height="11" rx="4" opacity=".6"/><rect x="7.400" y="8.800" width="14.600" height="11" rx="4"/>'),
    /* How good the file is: calm waves for untouched sound, bars for MP3. */
    pure: `<svg viewBox="0 0 24 15" class="st" style="stroke-width:1.700"><path d="M1.200 9.500C3 9.500 3.600 2 5.800 2s2.600 11 4.900 11S13.300 2 15.600 2s2.400 7.500 5 7.500h2.200"/><path d="M4.800 9.500C6.400 9.500 7.400 4.600 9 4.600M14.400 10.600c1.600 0 2.200-5.600 4.200-5.600" opacity=".55"/></svg>`,
    bars: '<svg viewBox="0 0 24 15" class="st" style="stroke-width:2.300"><path d="M2 6v3M7 3v9M12 5v5M17 1.500v12M22 5.500v4"/></svg>',
  };
})();
