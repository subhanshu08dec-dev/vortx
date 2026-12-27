/* Every icon in VORTX, drawn for VORTX. */
'use strict';
const I = (() => {
  const line = (d, w = 1.9, box = '0 0 24 24') => `<svg viewBox="${box}" class="st" style="stroke-width:${w}">${d}</svg>`, solid = (d, box = '0 0 24 24') => `<svg viewBox="${box}">${d}</svg>`;
  /* Triangles with soft corners: filled, with a round stroke of the same colour. */
  const soft = (d, w, box) => `<svg viewBox="${box}" style="stroke:currentColor;stroke-width:${w};stroke-linejoin:round">${d}</svg>`;
  const star = (R, r) => { let p = ''; for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, q = i % 2 ? r : R; p += (i ? 'L' : 'M') + (12 + q * Math.cos(a)).toFixed(2) + ' ' + (12.6 + q * Math.sin(a)).toFixed(2); } return p + 'Z'; };
  return {
    line,
    /* The five tabs: a house, waves, a stack of records, four tiles, a glass. */
    home: `<svg viewBox="0 0 26 23"><path d="M1.700 11.900 11.900 3.100a1.700 1.700 0 0 1 2.200 0l10.200 8.800" fill="none" stroke="currentColor" stroke-width="2.700" stroke-linecap="round" stroke-linejoin="round"/><path d="M18.900 2.400h2.300c.5 0 .8.300.8.800v5.600l-3.900-3.400V3.200c0-.5.300-.8.800-.8z"/><path fill-rule="evenodd" d="M13 6.500l8.900 7.600v6.300a2.100 2.100 0 0 1-2.100 2.100H6.200a2.100 2.100 0 0 1-2.100-2.100v-6.300zM10.900 13.900a.7.700 0 0 0-.7.700v4.700c0 .4.300.7.700.7h4.200c.4 0 .7-.3.700-.7v-4.700a.7.700 0 0 0-.7-.7z"/></svg>`,
    radio: `<svg viewBox="0 0 26 23"><circle class="p0" cx="13" cy="11.500" r="1.900"/><g fill="none" stroke="currentColor" stroke-width="1.900" stroke-linecap="round"><path class="p1" d="M8.900 14.600a5.400 5.400 0 0 1 0-6.200M17.100 14.600a5.400 5.400 0 0 0 0-6.200"/><path class="p2" d="M5.700 17.100a9.600 9.600 0 0 1 0-11.200M20.300 17.100a9.600 9.600 0 0 0 0-11.200"/><path class="p3" d="M2.600 19.400a13.700 13.700 0 0 1 0-15.800M23.400 19.400a13.700 13.700 0 0 0 0-15.800"/></g></svg>`,
    library: `<svg viewBox="0 0 26 26"><rect class="p0" x="8.500" y=".8" width="9" height="1.600" rx=".8"/><rect class="p1" x="5.800" y="4.100" width="14.400" height="1.600" rx=".8"/><path class="p2" fill-rule="evenodd" d="M6.200 7.200h13.600a2.900 2.900 0 0 1 2.900 2.900v12.300a2.900 2.900 0 0 1-2.900 2.900H6.200a2.900 2.900 0 0 1-2.900-2.900V10.100a2.900 2.900 0 0 1 2.900-2.900zM16.900 10.400l-4.300 1a1 1 0 0 0-.8 1v5.300c-.5-.2-1.100-.2-1.700 0-1.200.4-2 1.500-1.700 2.500.3 1 1.600 1.400 2.800 1 1.100-.4 1.900-1.300 1.900-2.300v-4.500l3.700-.9c.4-.1.700-.4.700-.8v-1.700c0-.4-.3-.7-.6-.6z"/></svg>`,
    explore: `<svg viewBox="0 0 24 24"><rect class="p0" x="1" y="1" width="10.200" height="10.200" rx="2.600"/><rect class="p1" x="12.800" y="1" width="10.200" height="10.200" rx="2.600"/><rect class="p2" x="1" y="12.800" width="10.200" height="10.200" rx="2.600"/><rect class="p3" x="12.800" y="12.800" width="10.200" height="10.200" rx="2.600"/></svg>`,
    search: `<svg viewBox="0 0 24 24" class="st" style="stroke-width:3.100"><circle cx="10.200" cy="10.200" r="7.300"/><path d="m15.700 15.700 5.900 5.900" style="stroke-width:3.700"/></svg>`,
    net: line('<circle cx="12" cy="12" r="8.800"/><path d="M3.500 12h17M12 3.200c2.600 2.500 3.700 5.500 3.700 8.800s-1.100 6.300-3.700 8.800c-2.600-2.500-3.700-5.500-3.700-8.800s1.100-6.300 3.700-8.800z"/>', 1.700), tick: line('<path d="m4.500 12.600 5 5L19.500 7"/>', 3.200),
    songs: solid('<path d="M8.400 6.700c0-.9.600-1.700 1.500-1.900l8.200-1.900A1.900 1.900 0 0 1 20.400 4.800v10.700a3.400 3.400 0 1 1-2.300-3.200V8.100l-7.400 1.700v7.900a3.400 3.400 0 1 1-2.300-3.200z"/>'),
    albums: line('<rect x="3.300" y="7.600" width="17.400" height="13" rx="3"/><path d="M6.300 4.900h11.400M8.500 2.300h7"/><circle cx="12" cy="14.100" r="2.600"/>', 1.800),
    lists: line('<path d="M3.500 6h13M3.500 11h9M3.500 16h6"/><path d="M15.800 18.200V9.900l4.700-1.200v3"/><circle cx="13.700" cy="18.200" r="2.100"/>', 1.900),
    artists: line('<path d="M14.600 4.300a4.600 4.600 0 1 1 3.900 7.700M13.800 5.300l5 5.300M14 5.700 4.300 17.800l1.700 1.900 12-9.700M7.500 18.600c1.500 2.300 3.700 3 6 1.400s4-1.700 6 .1"/>', 1.700),
    genres: line('<path d="M9.500 4 7.700 20M16.300 4l-1.800 16M4.300 9h16M3.700 15.200h16"/>', 1.900),
    me: `<svg viewBox="0 0 24 24"><circle cx="12" cy="8.600" r="4.300"/><path d="M12 14.600c4.600 0 7.700 2.400 7.700 5.400 0 .9-.6 1.400-1.500 1.400H5.800c-.9 0-1.500-.5-1.500-1.400 0-3 3.100-5.400 7.700-5.400z"/></svg>`,
    play: soft('<path d="M4.500 4 20 13 4.500 22z"/>', 4.500, '0 0 23.500 26'),
    pause: solid('<rect x="0" y="0" width="9.600" height="35" rx="2.400"/><rect x="16.400" y="0" width="9.600" height="35" rx="2.400"/>', '0 0 26 35'),
    next: soft('<path d="M2 3.200 15.300 11 2 18.800zM19 3.200 32.300 11 19 18.800z"/>', 3.200, '0 0 34.500 22'),
    prev: soft('<path d="M32.500 3.200 19.200 11l13.300 7.800zM15.500 3.200 2.200 11l13.300 7.800z"/>', 3.200, '0 0 34.500 22'),
    star: line(`<path d="${star(8.300, 3.700)}"/>`, 1.900), starred: `<svg viewBox="0 0 24 24" style="stroke:currentColor;stroke-width:1.900;stroke-linejoin:round"><path d="${star(8.300, 3.700)}"/></svg>`,
    dots: solid('<circle cx="5" cy="12" r="1.850"/><circle cx="12" cy="12" r="1.850"/><circle cx="19" cy="12" r="1.850"/>'),
    down: line('<path d="M12 4.200v15M5.800 13.200l6.200 6.200 6.200-6.200"/>', 2.200),
    shuffle: `<svg viewBox="0 0 26 24"><g class="st" style="stroke-width:2"><path d="M1.800 6.600h3.400c1.600 0 2.900.7 3.800 2l4.600 6.800c.9 1.300 2.200 2 3.800 2h1.800M1.800 17.400h3.400c1.600 0 2.900-.7 3.800-2l.8-1.200M12.800 9.800l.8-1.200c.9-1.300 2.200-2 3.800-2h1.800"/></g><path d="M19.300 3.300v6.600l5-3.300zM19.300 14.100v6.600l5-3.300z" style="stroke:currentColor;stroke-width:1.200;stroke-linejoin:round"/></svg>`,
    words: `<svg viewBox="0 0 24 24"><path class="st" style="stroke-width:1.700" d="M6 2.700h12a3.900 3.900 0 0 1 3.900 3.900v8a3.900 3.900 0 0 1-3.900 3.900h-6.300l-3.900 3.200c-.5.4-1.200.1-1.200-.6v-2.600H6a3.900 3.900 0 0 1-3.900-3.900v-8A3.900 3.900 0 0 1 6 2.700z"/><path d="M10.900 9.200c0 2-1 3.700-2.900 4.500-.4.200-.8-.4-.4-.7.700-.5 1.200-1.100 1.300-1.800a1.900 1.900 0 1 1 2-2zM16.900 9.200c0 2-1 3.700-2.900 4.500-.4.200-.8-.4-.4-.7.700-.5 1.200-1.100 1.300-1.800a1.900 1.900 0 1 1 2-2z"/></svg>`,
    output: `<svg viewBox="0 0 24 24"><g class="st" style="stroke-width:1.600"><path d="M5.700 18.800a9.900 9.900 0 1 1 12.600 0"/><path d="M7.700 15.300a6.300 6.300 0 1 1 8.600 0"/><path d="M9.900 12.200a2.900 2.900 0 1 1 4.200 0"/></g><path d="M9.300 15.900a3.900 3.900 0 0 1 5.400 0l3.300 4.200c.6.800 0 1.900-1 1.900H7c-1 0-1.600-1.100-1-1.900z"/></svg>`,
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
