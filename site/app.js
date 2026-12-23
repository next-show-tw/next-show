{
/* 日期跟著 data.json 走，這裡只補節日名稱 */
let DAYS = [], UPDATED = '';
const HOLIDAY = { '12/24': '平安夜', '12/25': '聖誕節', '12/31': '跨年夜', '1/1': '元旦' };
const toDay = s => { const [y, m, d] = s.split('-').map(Number), n = m + '/' + d; return { s, d: [y, m - 1, d], n, w: '日一二三四五六'[new Date(Date.UTC(y, m - 1, d)).getUTCDay()], more: HOLIDAY[n] }; };
/* 打字找地點時也能找到的車站：名稱、緯度、經度 */
const STATIONS = `台北車站 25.0478 121.517|南港車站 25.0531 121.607|板橋車站 25.0143 121.4637|基隆車站 25.1317 121.74|桃園車站 24.9892 121.3133|高鐵桃園站 25.0129 121.2149|中壢車站 24.9537 121.2257|新竹車站 24.8016 120.9717|高鐵新竹站 24.8081 121.0404|高鐵苗栗站 24.6055 120.8253|台中車站 24.1368 120.6869|高鐵台中站 24.112 120.6159|彰化車站 24.0817 120.5385|高鐵彰化站 23.8743 120.5746|高鐵雲林站 23.7364 120.4165|嘉義車站 23.4792 120.4408|高鐵嘉義站 23.4596 120.3234|台南車站 22.9971 120.2126|高鐵台南站 22.925 120.2857|高鐵左營站 22.6874 120.3078|高雄車站 22.6394 120.3025|屏東車站 22.6693 120.4862|宜蘭車站 24.7546 121.7583|羅東車站 24.6779 121.7746|花蓮車站 23.993 121.6015|台東車站 22.7936 121.1231`
  .split('|').map(s => { const [n, la, ln] = s.split(' '); return { n, la: +la, ln: +ln }; });
const COUNTIES = '基隆市 台北市 新北市 桃園市 新竹市 新竹縣 苗栗縣 台中市 彰化縣 南投縣 雲林縣 嘉義市 嘉義縣 台南市 高雄市 屏東縣 宜蘭縣 花蓮縣 台東縣 澎湖縣 金門縣 連江縣'.split(' ');
const VERS = '一般 3D IMAX,Dolby Cinema,Dolby Vision,ScreenX,ULTRA 4DX,4DX,MX4D,LED,TITAN,Atmos,DTS:X,MUCROWN,REMMI,LUXE,Gold Class,沙發廳,寬巨幕,Infinity Vision,國語,英語,日語,4K 修復,黑白版'.split(/ (?=3D|IMAX)|,/);
const PREMIUM = ['IMAX', 'Dolby Cinema', 'Dolby Vision', 'ScreenX', 'ULTRA 4DX', '4DX', 'MX4D', 'LED', 'TITAN'];

/* ---------- 小工具 ---------- */
const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
const esc = s => String(s).replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const D0 = 480, D1 = 1680, SPAN = D1 - D0;                  // 08:00 到隔天 04:00，單位是分鐘
const pct = m => (m - D0) / SPAN * 100;
const snap = m => Math.round(m / 15) * 15;
const fmt = m => String(Math.floor(m / 60) % 24).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0');
const dur = m => [m >= 60 ? Math.floor(m / 60) + ' 小時' : '', m % 60 ? m % 60 + ' 分' : ''].filter(Boolean).join(' ');
const km = d => d < 9.95 ? Math.max(.1, d).toFixed(1) : String(Math.round(d));
const calm = matchMedia('(prefers-reduced-motion:reduce)');
/* 「復聯五」「復聯5」「復仇者聯盟 5」都要當成同一種寫法 */
const norm = s => s.normalize('NFKC').toLowerCase().replace(/臺/g, '台').replace(/[〇零一二三四五六七八九]/g, c => ({ 〇: 0 }[c] ?? '零一二三四五六七八九'.indexOf(c))).replace(/[\s\p{P}\p{S}]/gu, '');
const inOrder = (q, k) => { let i = 0; for (const c of k) if (c === q[i]) i++; return i >= q.length; };

/* 從那天 0 點算起，現在是第幾分鐘（台灣固定 UTC+8）。日期過了就當成示範，不擋場次 */
const since = i => Math.floor((Date.now() + 288e5 - Date.UTC(...DAYS[i].d)) / 6e4);
const nowMin = i => { const m = since(i); return m >= 0 && m < D1 ? m : null; };
const atSpot = c => dist(c) !== null && dist(c) < .05;   // 地點就是這家戲院
const brief = c => C[c].n.replace(/(?<=.{4})影城$/, '');        // 場次圖的排名：台南南紡威秀影城 → 台南南紡威秀
const dayName = i => `${DAYS[i].n}（${DAYS[i].w}）`;
const relDay = i => { const m = since(i); return m >= 0 && m < 1440 ? '今天' : m < 0 && m >= -1440 ? '明天' : ''; };
const freshness = () => { // 場次是什麼時候更新的
  const [d, t] = UPDATED.split('T'), at = toDay(d), days = Math.floor((Date.now() + 288e5 - Date.UTC(...at.d)) / 864e5);
  return [`${days === 0 ? '今天' : days === 1 ? '昨天' : at.n} ${t}`, days];
};

/* ---------- 資料與狀態 ---------- */
let F = [], C = [], S = [], LATE = [], byId = {}, PLACES = [], M = null;
let fm = -1, rowsMax = 8, shown = 0, zoomOut = false, order = [], allFilms = false;
const DEF = { d: 0, t: null, loc: null, sort: 'd', ver: '', pins: [] };
let st = structuredClone(DEF);
const KEY = 'next-show-2';
const save = () => { try { localStorage.setItem(KEY, JSON.stringify({ ...st, day: DAYS[st.d]?.s, at: Date.now() })); } catch {} };

const T = () => { const n = nowMin(st.d), t = st.t ?? (n !== null ? n : 1140); return clamp(n !== null ? Math.max(t, n) : t, D0, D1 - 60); };
const dist = c => st.loc?.la == null ? null : Math.hypot((st.loc.la - C[c].la) * 110.9, (st.loc.ln - C[c].ln) * 101.9);
const verOk = (x, v) => !v || (v === '一般' ? !x.v.length : x.v.includes(v));
const pool = (v = st.ver) => { const n = nowMin(st.d); return (S[fm]?.[st.d] || []).filter(x => (n === null || x.s >= n) && verOk(x, v)); };
const off = s => { const t = T(); return s >= t ? s - t : (t - s) * 1.4; };      // 離想看的時間差多少，太早比太晚更不方便
const nearest = xs => xs.reduce((a, b) => off(b.s) < off(a.s) ? b : a);

/* ---------- 看板：每部片一塊手繪看板，圖案是隨片子編號排的抽象構圖 ---------- */
const R = (x, y, w, h, c, r = 0) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="var(--o,${c})"/>`;
const P = (d, c) => `<path d="${d}" fill="var(--o,${c})"/>`;
const E = (x, y, a, b, c) => `<ellipse cx="${x}" cy="${y}" rx="${a}" ry="${b}" fill="var(--o,${c})"/>`;
const PAL = [ // 底、亮、中、深、陰影、字
  ['#c3202c', '#f6b23c', '#8c1420', '#e8683c', '#2a0a10', '#fff6dc'], ['#f0a83c', '#fff0c2', '#1f7f86', '#7b4a34', '#c3202c', '#ffffff'],
  ['#1f7f86', '#ffe08a', '#0f5a66', '#ee7a3c', '#08323a', '#ffffff'], ['#2b5fa8', '#ffd24a', '#173a70', '#ee7a3c', '#0a1e42', '#ffffff'],
  ['#f3d9a4', '#ffffff', '#2f7f79', '#e39a2c', '#ffffff', '#b31b27'], ['#0f2a4c', '#ffcc1a', '#1f4f86', '#d5343c', '#000000', '#ffdf6b'],
  ['#e2653a', '#ffe6b0', '#8c2a1c', '#2b5fa8', '#3a0f0a', '#ffffff']
];
const wavy = (W, y, H, c) => P(`M0 ${y}` + Array.from({ length: 9 }, (_, i) => `q${W / 16} ${i % 2 ? 7 : -7} ${W / 8} 0`).join('') + `V${H}H0z`, c);
const ART = [
  (W, H, [a, b, c, d]) => R(0, 0, W, H, a) + E(W * .8, H * .42, H * .3, H * .3, b) + wavy(W, H * .64, H, c) + wavy(W, H * .82, H, d),
  (W, H, [a, b, c, d]) => R(0, 0, W, H, a) + E(W * .87, H * .27, H * .17, H * .17, b) + P(`M${W * .3} ${H}L${W * .62} ${H * .3}L${W * .94} ${H}z`, d) + P(`M${W * -.05} ${H}L${W * .22} ${H * .5}L${W * .5} ${H}zM${W * .6} ${H}L${W * .86} ${H * .52}L${W * 1.1} ${H}z`, c),
  (W, H, [a, b, c, d]) => R(0, 0, W, H, a) + E(W, H, H * 1.32, H * 1.32, c) + E(W, H, H * 1.04, H * 1.04, d) + E(W, H, H * .76, H * .76, b) + E(W, H, H * .46, H * .46, a),
  (W, H, [a, b, c, d]) => R(0, 0, W, H, a) + E(W * .7, H * .34, H * .2, H * .2, b) + [0, .13, .25, .4, .53, .66, .8, .91].map((x, i) => R(W * x, H * [.6, .46, .68, .5, .72, .42, .62, .5][i], W * .12, H, i % 2 ? c : d) + R(W * x + W * .025, H * [.66, .54, .74, .58, .78, .5, .68, .58][i], W * .022, H * .09, b) + R(W * x + W * .068, H * [.66, .54, .74, .58, .78, .5, .68, .58][i], W * .022, H * .09, b)).join(''),
  (W, H, [a, b, c, d]) => R(0, 0, W, H, a) + P(`M0 ${H * .78}L${W} ${H * .02}v${H * .3}L0 ${H * 1.08}z`, c) + P(`M0 ${H * 1.16}L${W} ${H * .4}v${H * .2}L0 ${H * 1.4}z`, d) + P(`M0 ${H * 1.5}L${W} ${H * .72}v${H * .1}L0 ${H * 1.62}z`, b),
  (W, H, [a, b, c, d]) => R(0, 0, W, H, a) + [0, 1, 2, 3, 4, 5, 6, 7].map(i => E(W * .83 + Math.cos(i * Math.PI / 4) * H * .27, H * .5 + Math.sin(i * Math.PI / 4) * H * .27, H * .145, H * .145, i % 2 ? b : d)).join('') + E(W * .83, H * .5, H * .16, H * .16, c),
  (W, H, [a, b, c, d]) => R(0, 0, W, H, a) + P(`M${W * .08} ${H}L${W * .3} 0h${W * .2}z`, c) + P(`M${W * .95} ${H}L${W * .56} 0h${W * .22}z`, d) + E(W * .5, H * 1.08, W * .6, H * .24, b)
];
const wide = s => [...s].reduce((n, c) => n + (c.codePointAt(0) > 255 ? 1 : .56), 0);
const lines = t => {
  let p = t.split(/[：:，]\s*|\s+/).filter(Boolean);
  p = p.flatMap(s => wide(s) > 8 ? [s.slice(0, Math.ceil(s.length / 2)), s.slice(Math.ceil(s.length / 2))] : [s]);
  while (p.length > 3) { let k = 0; for (let i = 1; i < p.length - 1; i++) if (wide(p[i] + p[i + 1]) < wide(p[k] + p[k + 1])) k = i; p.splice(k, 2, p[k] + ' ' + p[k + 1]); }
  return p;
};
const boardArt = (f, W, H) => {
  const p = PAL[f.i % PAL.length], L = lines(f.t), z = Math.min(W * .87 / Math.max(...L.map(wide)), H * .84 / (L.length * 1.1), H * .56), y0 = (H - z * 1.1 * L.length) / 2 + z * .9;
  const tx = (o, c) => L.map((s, i) => `<text x="${W * .055 + o}" y="${y0 + i * z * 1.1 + o}" font-size="${z}" font-family="LXGW Marker Gothic,Noto Sans TC,sans-serif" fill="var(--o,${c})">${esc(s)}</text>`).join('');
  return ART[(f.i * 3 + 2) % ART.length](W, H, p) + tx(z * .06, p[4]) + tx(0, p[5]);
};
const scooter = (x, y, k, c, d = '#23303c') => `<g transform="translate(${x} ${y}) scale(${k})">${E(10, 32, 7, 7, d)}${E(47, 32, 7, 7, d)}${E(10, 32, 3, 3, '#cfd8dc')}${E(47, 32, 3, 3, '#cfd8dc')}${P('M2 27C2 18 9 15 17 15H27Q30 15 31 20L32 26H37L41 9H46L51 22Q54 25 54 29L40 31H18Z', c)}${P('M5 14L27 11Q31 12 28 16L8 18Z', d)}${P('M40 10L35 4L37 2L43 8L48 3L50 5L45 11Z', d)}</g>`;
const homeArt = () => R(0, 0, 298, 82, '#f0a83c') + R(0, 0, 298, 34, '#f4c25a') + E(228, 40, 27, 27, '#fff0c2') + R(0, 50, 298, 32, '#1f7f86') + P('M0 56q18-8 37 0t37 0 37 0 37 0 37 0 37 0 37 0 39 0v6H0z', '#2d9aa0') + R(0, 70, 298, 12, '#7b4a34')
  + scooter(196, 37, .98, '#c3202c') + P('M209 51q0-13 9-14t8 9l5 6 -3 3-9-5v10l8 2v9h-6v-6l-10-3q-3-3-2-11z', '#0b2540') + E(220, 30, 6, 6.5, '#0b2540') + P('M197 52q-1-14 8-15t8 9l1 15h-15z', '#8c1420') + E(207, 30, 6, 6.5, '#3a1a12')
  + ['#c3202c', '#ffffff'].map((c, i) => `<text x="${16 - i * 4}" y="${65 - i * 3.5}" font-size="58" font-family="LXGW Marker Gothic,Noto Sans TC,sans-serif" fill="var(--o,${c})">下一場</text>`).join('');
const setBoard = f => { $('#paint').innerHTML = R(520, 190, 310, 94, '#6b3a26') + (f && innerWidth <= 480 ? R(526, 196, 298, 82, '#0b2540') : `<svg x="526" y="196" width="298" height="82" viewBox="0 0 298 82">${f ? boardArt(f, 298, 82) : homeArt()}</svg>`); };

/* ---------- 街景：先畫白天，再蓋夜色，最後點燈 ---------- */
const SKY = [[480, '#6fbbe6', '#b9e0f0', '#fdebc8'], [660, '#2b93dc', '#76c2ec', '#cfebf7'], [870, '#3598d8', '#86c9ea', '#f6ecc9'], [975, '#5fa6d4', '#b9cfc9', '#ffcf82'],
  [1030, '#3f6190', '#ab5c5a', '#ffae45'], [1068, '#29467a', '#9f5568', '#ff9654'], [1110, '#15305d', '#4c5380', '#d97a68'], [1170, '#0a2145', '#173b66', '#4a6f90'], [1380, '#061833', '#102f54', '#27506f'], [1680, '#040f22', '#0b2343', '#1b3f5e']];
const hex = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
const mix = (a, b, t) => { const p = hex(a), q = hex(b); return 'rgb(' + p.map((v, i) => Math.round(v + (q[i] - v) * t)).join(' ') + ')'; };
const skyAt = t => {
  let i = 0;
  while (i < SKY.length - 2 && t > SKY[i + 1][0]) i++;
  const a = SKY[i], b = SKY[i + 1], k = clamp((t - a[0]) / (b[0] - a[0]), 0, 1);
  return [1, 2, 3].map(j => mix(a[j], b[j], k));
};
const lights = t => clamp((t - 1010) / 60, 0, 1);
const drawScene = () => {
  const G = (x, y, w, h, c, r = 0) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${c}"/>`;
  const FAR = 'var(--far,#bdd2de)';
  let o = '', fg = '', win = '', glow = '';
  [[0, 62, 128], [62, 46, 150], [108, 70, 118], [178, 52, 158], [230, 66, 132], [296, 50, 164], [346, 70, 150], [416, 40, 166], [456, 60, 150], [836, 60, 176], [896, 50, 206], [946, 66, 186], [1012, 56, 214], [1068, 54, 178], [1122, 80, 206]]
    .forEach(([x, w, h], i) => { o += R(x, 366 - h, w + 1, h, FAR) + (i % 2 ? R(x + 10, 356 - h, 15, 11, FAR, 3) + R(x + 34, 344 - h, 2, 23, FAR) : ''); });
  const house = (x, w, h, wall, dark, floors, cols, awn, sign) => {
    const y = 366 - h, f = (h - 46) / floors, fw = w - 16, ww = (fw - 12) / cols - 7;
    o += R(x, y, w, h, wall) + R(x + w - 16, y, 16, h, dark) + R(x - 3, y - 6, w + 6, 8, dark) + R(x + 14, y - 22, 20, 16, '#cfd8dc', 4) + R(x + 28, y - 22, 6, 16, '#9fb0b8', 3);
    for (let r = 0; r < floors; r++) for (let k = 0; k < cols; k++) {
      const a = x + 9 + k * (ww + 7), b = y + 11 + r * f, wh = f - 15;
      o += R(a - 2, b + wh, ww + 4, 3, dark) + R(a, b, ww, wh, '#6d8ba0') + P(`M${a} ${b}h${ww * .55}l${-ww * .4} ${wh}h${-ww * .15}z`, '#8fabbd');
      if ((r * 5 + k * 3 + x) % 4) win += G(a, b, ww, wh, (r + k) % 3 ? '#ffd58a' : '#ffe9b8');
    }
    o += R(x + 5, 330, fw - 6, 36, '#51474d') + P(`M${x + 1} 319h${fw}l5 13h${-fw - 10}z`, awn);
    glow += G(x + 8, 333, fw - 12, 33, '#ffdc94') + G(x + 14, 345, fw * .3, 21, '#8a6a4a') + G(x + fw * .55, 350, fw * .24, 16, '#8a6a4a');
    if (sign) { o += R(x + w - 12, y + 16, 15, 58, sign, 2); glow += G(x + w - 10, y + 18, 11, 54, '#fff1c4', 2) + [0, 1, 2].map(i => G(x + w - 8, y + 24 + i * 16, 7, 9, sign)).join(''); }
  };
  house(-14, 124, 96, '#ecd4b3', '#c9a983', 1, 3, '#c94a3a'); house(110, 96, 132, '#cfdcd5', '#9fb5ae', 2, 2, '#2f7f79', '#c3202c'); house(206, 126, 106, '#e8bea6', '#c08f77', 1, 3, '#e3a52c');
  house(332, 88, 158, '#f1e4c8', '#cdb88f', 3, 2, '#36658f', '#2f7f79'); house(420, 78, 126, '#bcd3d6', '#8dabb0', 2, 2, '#c94a3a');
  house(894, 104, 164, '#edd9ba', '#c6a982', 3, 3, '#2f7f79'); house(998, 96, 128, '#d6ab96', '#ac7d68', 2, 2, '#e3a52c', '#c3202c'); house(1094, 124, 190, '#dfe7e4', '#afbfbd', 4, 3, '#36658f');
  o += R(850, 196, 26, 170, '#c9b38f') + R(500, 182, 350, 184, '#f3e7d0');
  for (let x = 506; x < 848; x += 14) o += R(x, 184, 3, 182, '#e3d2b2');
  o += R(490, 170, 370, 13, '#2f7f79') + R(490, 180, 370, 4, '#1f5c59') + R(622, 158, 106, 12, '#2f7f79', 2) + '<g id="paint"></g>';
  o += R(512, 326, 326, 40, '#4a3d44') + R(490, 288, 384, 40, '#a01a25', 4) + R(490, 322, 384, 6, '#6f0f18', 3);
  glow += G(520, 329, 310, 37, '#ffd98c') + [600, 632, 664, 696, 728].map(x => G(x, 332, 28, 34, '#fff3cf')).join('') + G(530, 336, 48, 22, '#fff7df') + G(530, 354, 48, 12, '#a01a25');
  const posters = [[772, '#1f7f86'], [798, '#e3a52c']].map(([x, c]) => R(x, 332, 20, 28, '#efe6d2') + R(x + 2, 334, 16, 24, c) + E(x + 10, 343, 4, 4, '#fff')).join('');
  const man = (x, y, k, c, hair) => `<g transform="translate(${x} ${y}) scale(${k})">${E(0, -40, 6, 6.5, hair)}${P('M-8-31q8-5 16 0l2 17h-4l-1 14h-4l-1-12-1 12h-4l-1-14h-4z', c)}</g>`;
  o += posters;
  fg += R(0, 364, 1200, 6, '#dcdedd') + R(0, 370, 1200, 30, '#8c959c') + R(476, 226, 4, 142, '#71808a') + P('M478 228q0-10 12-10h14v4h-14q-8 0-8 6z', '#71808a') + R(496, 218, 16, 5, '#5c6972', 2)
    + R(931, 296, 8, 72, '#7c5a40') + E(935, 282, 46, 30, '#3d8650') + E(905, 298, 30, 21, '#347545') + E(966, 298, 32, 22, '#347545') + E(924, 270, 28, 17, '#5aa562') + E(958, 284, 18, 11, '#4c9858')
    + man(541, 372, .86, '#36658f', '#2a2320') + man(558, 373, .8, '#e3a52c', '#2a2320') + man(752, 372, .84, '#efe6d2', '#4a2e22')
    + scooter(506, 352, .72, '#c3202c') + scooter(566, 353, .72, '#efe6d2') + scooter(800, 353, .72, '#2f7f79') + scooter(838, 352, .72, '#e3a52c') + scooter(1020, 353, .72, '#36658f') + scooter(236, 353, .72, '#c3202c') + scooter(276, 352, .72, '#efe6d2');
  let bulbs = '', stars = '';
  for (let x = 497; x < 872; x += 12.6) bulbs += `<circle cx="${x}" cy="292.5" r="2.3"/><circle cx="${x}" cy="323.5" r="2.3"/>`;
  for (let i = 0; i < 60; i++) stars += `<circle cx="${(i * 263) % 1200}" cy="${(i * 97) % 290 - 120}" r="${i % 5 ? 1 : 1.7}"/>`;
  const cloud = (x, y, k) => `<g transform="translate(${x} ${y}) scale(${k})"><ellipse rx="46" ry="13"/><ellipse cx="-16" cy="-9" rx="21" ry="14"/><ellipse cx="13" cy="-13" rx="25" ry="18"/></g>`;
  $('#scene').innerHTML = `<defs><radialGradient id="gS"><stop stop-color="#fff6cf" stop-opacity=".95"/><stop offset="1" stop-color="#fff6cf" stop-opacity="0"/></radialGradient><radialGradient id="gL"><stop stop-color="#ffcf7a" stop-opacity=".62"/><stop offset="1" stop-color="#ffcf7a" stop-opacity="0"/></radialGradient></defs>
    <g id="stars" fill="#fff">${stars}</g><g id="sun"><circle r="92" fill="url(#gS)"/><circle r="25" fill="#fffbe6"/></g>
    <g id="moon"><circle r="70" fill="url(#gS)" opacity=".5"/><circle r="22" fill="#fdf6dc"/><circle cx="-6" cy="-5" r="5" fill="#ecdfb8"/><circle cx="7" cy="6" r="4" fill="#ecdfb8"/><circle cx="6" cy="-9" r="2.5" fill="#ecdfb8"/></g>
    <g id="cloud" fill="#fff">${cloud(1010, 96, 1.25)}${cloud(800, 122, .9)}${cloud(850, 30, .7)}</g>
    <g id="back">${o}</g><use href="#back" class="night" style="--o:#0a2150"/><use href="#back" class="gold" style="--o:#ff8b3d"/>
    <g id="litW">${win}</g><g class="lit"><ellipse cx="682" cy="306" rx="290" ry="120" fill="url(#gL)"/>${glow}<use href="#paint" opacity=".85"/>${posters}</g>
    <g id="front">${fg}</g><use href="#front" class="night" style="--o:#0a2150"/><use href="#front" class="gold" style="--o:#ff8b3d"/>
    <g class="lit"><ellipse cx="682" cy="384" rx="220" ry="13" fill="#ffcf7a" opacity=".42"/><circle cx="504" cy="224" r="46" fill="url(#gL)"/><rect x="497" y="221" width="14" height="4" rx="2" fill="#fff6d8"/></g>
    <rect x="490" y="288" width="384" height="40" rx="4" fill="#a01a25"/><g fill="#ffe7a0">${bulbs}</g>
    <rect x="498" y="296" width="368" height="24" fill="#fffaf0"/><text id="board" x="682" y="315" text-anchor="middle" font-size="20" font-family="LXGW Marker Gothic,Noto Sans TC,sans-serif" fill="#0b2540"></text>
    <rect x="862" y="168" width="32" height="112" rx="5" fill="#c3202c"/><rect x="865" y="171" width="26" height="106" rx="3" fill="none" stroke="#ffcc1a" stroke-width="2"/>${[...'大戲院'].map((c, i) => `<text x="878" y="${199 + i * 31}" text-anchor="middle" font-size="22" font-family="LXGW Marker Gothic,Noto Sans TC,sans-serif" fill="#fff">${c}</text>`).join('')}`;
  setBoard(null);
};
const fitScene = () => $('#scene').setAttribute('viewBox', innerWidth > 480 ? '0 0 1200 400' : fm < 0 ? '478 -126 424 526' : '478 90 424 310');
const paintSky = t => {
  const hero = $('#hero'), [a, b, c] = skyAt(t), night = clamp((t - 985) / 150, 0, 1), L = lights(t);
  hero.style.setProperty('--k1', a); hero.style.setProperty('--k2', b); hero.style.setProperty('--k3', c); hero.style.setProperty('--far', mix('#bdd2de', '#33507c', night));
  document.body.style.setProperty('--hi', $('#notes').hidden && t < 1012 ? '#0b2540' : '#fff');
  const set = (id, v) => $('#scene').querySelectorAll(id).forEach(e => e.setAttribute('opacity', v.toFixed(3)));
  set('#stars', clamp((t - 1065) / 90, 0, .85)); set('.night', night * .68); set('.gold', Math.exp(-(((t - 1050) / 50) ** 2)) * .32);
  $('#cloud').setAttribute('fill', t < 960 ? '#fff' : t < 1130 ? '#ffc9a8' : '#a9bdd8');
  set('#cloud', t < 960 ? .9 : clamp(.9 - (t - 960) / 190, .12, .9)); set('.lit', L); set('#litW', L * (t > 1440 ? .45 : t > 1380 ? .75 : 1));
  const d = (t - 395) / 645, m = clamp((t - 1020) / 800, 0, 1);
  $('#sun').setAttribute('transform', `translate(${1080 - d * 950} ${340 - Math.sin(Math.PI * clamp(d, 0, 1)) * 285})`); set('#sun', d > 1.04 ? 0 : 1);
  $('#moon').setAttribute('transform', `translate(${1070 - (t - 1020) / 680 * 215} ${340 - Math.sin(Math.PI * m) * 278})`); set('#moon', clamp((t - 1040) / 60, 0, 1));
};

/* ---------- 打字找東西：電影和地點共用 ---------- */
const score = (q, keys) => { let s = 0; for (const k of keys) s = Math.max(s, k === q ? 100 : k.startsWith(q) ? 80 : k.includes(q) ? 60 : q.length > 1 && inOrder(q, k) ? 30 + 20 * q.length / k.length : 0); return s; };
const films = q => F.map(f => [score(q, f.k), f]).filter(a => a[0]).sort((a, b) => b[0] - a[0] || b[1].n - a[1].n);
const findFilm = v => {
  const q = norm(v); if (!q) return F.slice(0, 6);
  const hit = films(q).map(a => a[1]); if (hit.length) return hit;
  for (const min of [80, 58]) for (let i = q.length - 1; i > 0; i--) for (const [a, b] of [[q.slice(0, i), q.slice(i)], [q.slice(q.length - i), q.slice(0, q.length - i)]]) {   // 前後拆開：一半是片名，一半是地點
    const f = films(a).filter(x => x[0] >= 40), p = b.length > 1 && findPlace(b).find(x => rank(b, x) >= min);
    if (f.length && p) return f.slice(0, 3).map(x => ({ ...x[1], place: p }));
  }
  return [];
};
const guessFilm = v => { // 打錯字時找最像的：中文看有幾個字一樣，英文看相鄰兩個字母
  const q = norm(v), en = /^[a-z0-9]+$/.test(q), g = [...new Set(en ? [...q].slice(1).map((c, i) => q[i] + c) : q)], near = k => { const n = g.filter(c => k.includes(c)).length; return n > 1 && n / g.length >= (en ? .6 : .5) ? n / g.length : 0; };
  return F.map(f => [Math.max(...f.k.map(near)), f]).filter(a => a[0]).sort((a, b) => b[0] - a[0] || b[1].n - a[1].n).slice(0, 3).map(a => a[1]);
};
const rank = (q, p) => { // 影城常叫簡稱：「板橋威秀」「長春國賓」拆成兩段，兩段都在名字裡就算
  const s = score(q, p.k); if (p.kind === '縣市' || p.kind === '行政區') return s >= 80 ? s : 0;   // 要從頭對起，「義大」才不會變成嘉義大林
  if (s >= 58 || p.kind !== '影城') return s;
  for (let i = 2; i <= q.length - 2; i++) if (p.k.some(k => k.includes(q.slice(0, i)) && k.includes(q.slice(i)))) return 59;
  return s;
};
const findPlace = v => { const q = norm(v); return q ? PLACES.map(p => [rank(q, p) + (p.kind === '縣市' ? 3 : p.kind === '行政區' ? 2 : 0), p]).filter(a => a[0] >= 58).sort((a, b) => b[0] - a[0] || b[1].w - a[1].w).slice(0, 8).map(a => a[1]) : []; };
const combo = (input, box, find, draw, pick, empty) => {
  let list = [], at = -1;
  const mark = i => { at = i; [...box.children].forEach((e, j) => e.setAttribute('aria-selected', j === i)); input.setAttribute('aria-activedescendant', i < 0 ? '' : box.id + i); box.children[i]?.scrollIntoView({ block: 'nearest' }); };
  const show = q => {
    list = find(q);
    const none = q.trim() && !list.length, say = none && (empty.say?.(q) || empty.text);
    if (none) list = empty.guess?.(q) || [];
    box.innerHTML = (none ? `<li class="no" role="presentation"><span>${esc(say)}${list.length ? '你是不是要找：' : ''}</span></li>` : '') + list.map((x, i) => `<li role="option" id="${box.id}${i}" aria-selected="false" data-i="${i}">${draw(x, q)}</li>`).join('');
    if (none) list = [null, ...list];
    box.hidden = !box.children.length; input.setAttribute('aria-expanded', !box.hidden); mark(-1);
  };
  const hide = () => { box.hidden = true; input.setAttribute('aria-expanded', false); at = -1; };
  const take = i => { const x = list[i]; if (!x) return; hide(); pick(x); };
  input.addEventListener('focus', () => { input.select(); show(input.dataset.now === input.value ? '' : input.value); });
  input.addEventListener('input', () => show(input.value));
  input.addEventListener('blur', () => setTimeout(hide, 120));
  input.addEventListener('keydown', e => {
    if (e.isComposing) return;
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); if (box.hidden) show(input.value); const n = list.length, k = e.key === 'ArrowDown' ? 1 : -1; let i = (at + k + n) % n; if (!list[i]) i = (i + k + n) % n; if (n) mark(i); }
    else if (e.key === 'Escape') hide();
  });
  box.addEventListener('pointerdown', e => e.preventDefault());
  box.addEventListener('click', e => { const li = e.target.closest('li[data-i]'); if (li) take([...box.children].indexOf(li)); });
  input.form.addEventListener('submit', e => {
    e.preventDefault();
    if (!input.value.trim()) { input.focus(); return; }
    if (at >= 0) return take(at);
    list = find(input.value);
    if (list.length) take(0); else { input.focus(); show(input.value); }
  });
  return { hide };
};

/* ---------- 首頁 ---------- */
const drawHome = () => {
  $('#wall').innerHTML = F.slice(0, 8).map(f => `<button type="button" class="bd" data-film="${f.id}"><svg viewBox="0 0 300 ${f.i < 2 ? 140 : 168}" aria-hidden="true">${boardArt(f, 300, f.i < 2 ? 140 : 168)}</svg><p><b>${f.n} 家戲院</b><span>${f.t}</span></p></button>`).join('');
  $('#oh').hidden = false;
  $('#ol').innerHTML = F.slice(8, allFilms ? 999 : 32).map(f => `<button type="button" data-film="${f.id}">${esc(f.t)}<span>${f.n} 家</span></button>`).join('');
  $('#om').hidden = allFilms; $('#om').textContent = `再看 ${F.length - 32} 部`;
};

/* ---------- 日期和時間 ---------- */
const drawFrames = () => {   // 20 格天色，每格四棟房子，一棟是 15 分鐘
  $('#frs').innerHTML = Array.from({ length: 20 }, (_, i) => {
    const t = D0 + SPAN / 20 * (i + .5), [a, b, c] = skyAt(t), L = lights(t), day = (t - 395) / 645, m = clamp((t - 1020) / 800, 0, 1);
    const [x, y, z, col] = day < 1 ? [84 - day * 64, 76 - Math.sin(Math.PI * day) * 56, 11, '#fffbe6'] : [84 - m * 60, 76 - Math.sin(Math.PI * m) * 58, 9, '#fdf6dc'];
    return `<div style="background:radial-gradient(circle at ${x}% ${y}%,${col} ${z - 2}%,transparent ${z}%),linear-gradient(${a},${b} 60%,${c});--w:${L > .3 ? '#ffd58a' : 'transparent'};--h:${L > .3 ? '#0a1b33' : mix('#4d6f86', '#33485f', clamp((t - 480) / 520, 0, 1))}"><i></i><i></i><i></i><i></i></div>`;
  }).join('');
};
const drawBand = () => {
  const box = $('#days');
  box.innerHTML = DAYS.map((d, i) => `<button type="button" data-day="${i}" aria-pressed="${i === st.d}"><b>${d.n}</b>${relDay(i) || (DAYS.length > 3 ? '' : '週') + d.w}${d.more ? ' ' + d.more : ''}</button>`).join('');
  const on = box.children[st.d]; if (on) box.scrollLeft = on.offsetLeft - box.offsetLeft - (box.clientWidth - on.offsetWidth) / 2;
  const n = nowMin(st.d), bins = Array(SPAN / 15).fill(0), [xs, where] = nearby();
  for (const x of xs) if (x.s >= D0) bins[Math.floor((x.s - D0) / 15)]++;
  const top = Math.max(4, ...bins); $$('#frs i').forEach((e, i) => e.style.height = bins[i] ? 14 + bins[i] / top * 72 + '%' : '4%');
  $('#pre').innerHTML = [...(n !== null ? [['現在', null]] : []), ['下午', 840], ['晚上', 1140], ['深夜', 1320]].filter(([, m]) => m === null || n === null || m > n).map(([a, m]) => `<button type="button" data-t="${m ?? ''}">${a}</button>`).join('');
  $('#main .gone').style.width = n === null ? 0 : clamp(pct(n), 0, 100) + '%';
  $('#cap2').textContent = `房子越高，${where}那時候開演的場次越多。`;
};
const nearby = () => { // 天際線算哪些戲院：附近 8 家、整個縣市，或全台
  const xs = pool(''), l = st.loc;
  if (l && l.la == null) { const a = xs.filter(x => C[x.c].c === l.c); if (a.length) return [a, l.n]; }
  if (l?.la != null) { const near = new Set([...new Set(xs.map(x => x.c))].filter(c => dist(c) <= 60).sort((a, b) => dist(a) - dist(b)).slice(0, 8)); if (near.size) return [xs.filter(x => near.has(x.c)), '附近']; }
  return [xs, '全台'];
};
const drawTime = () => {
  const t = T(), n = nowMin(st.d), now = n !== null && t <= n;
  $('#main').style.setProperty('--x', pct(t) + '%');
  const h = $('#ph'); h.setAttribute('aria-valuenow', t); h.setAttribute('aria-valuetext', now ? '現在' : fmt(t)); h.firstChild.textContent = now ? '現在' : fmt(t);
  $$('#frs i').forEach((b, i) => b.classList.toggle('on', Math.abs(D0 + i * 15 + 7 - t) <= 38));
  $$('#pre button').forEach(b => b.setAttribute('aria-pressed', b.dataset.t === '' ? now : +b.dataset.t === t));
  paintSky(t);
};

/* ---------- 地圖：畫一次，之後只移動視野 ---------- */
let view = null, anim = 0;
const NAT = { x: 178, y: 214, w: 336, h: 412 };
const shift = (ln, c) => c === '金門縣' ? [.85, 0] : c === '連江縣' ? [-.9, -1.05] : [0, 0];
const world = (la, ln, c) => { const [a, b] = shift(ln, c); return [(ln + a - 118.7) * 101.9, (25.6 - la - b) * 110.9]; };
const drawMap = () => {
  const [sx, sy] = M.k.scale, [tx, ty] = M.k.translate, use = M.a.map(() => []);
  M.t.forEach((t, i) => t[4].forEach(r => r.forEach(a => use[a < 0 ? ~a : a].push(i))));
  const arcs = M.a.map((a, i) => { let x = 0, y = 0; const c = M.c[M.t[use[i][0]]?.[0]]; return a.map(([dx, dy]) => world((y += dy) * sy + ty, (x += dx) * sx + tx, c)); });
  const P2 = a => a.map(p => p[0].toFixed(2) + ' ' + p[1].toFixed(2)).join('L');
  const line = { co: '', cl: '', tl: '' };
  arcs.forEach((a, i) => { const u = use[i]; if (u.length) line[u.length === 1 || M.t[u[0]][0] !== M.t[u[1]][0] ? 'cl' : 'tl'] += 'M' + P2(a); });
  M.rings = M.t.map(t => t[4].map(r => r.flatMap((i, k) => { const a = i < 0 ? [...arcs[~i]].reverse() : arcs[i]; return k ? a.slice(1) : a; })));
  const box = (a, b, c) => { const p = world(a[0], a[1], c), q = world(b[0], b[1], c); return `M${p}H${q[0]}V${q[1]}H${p[0]}z`; };
  $('#map').innerHTML = `<svg><path class="bx" d="${box([24.58, 118.13], [24.25, 118.58], '金門縣')}${box([26.45, 119.85], [25.88, 120.58], '連江縣')}"/><path class="ld" d="${M.rings.map(t => t.map(r => 'M' + P2(r) + 'z').join('')).join('')}"/><path class="tl" d="${line.tl}"/><path class="cl" d="${line.cl}"/><g id="mt"></g></svg><div id="mks"></div><div class="you" id="you" hidden>你</div><div class="scale" id="scale"></div><button type="button" class="big" id="big"></button>`;
};
const setView = (to, quick) => {
  const el = $('#map'), W = el.clientWidth || 336, H = el.clientHeight || 400;
  const k = Math.max(to.w / W, to.h / H), goal = { x: to.x, y: to.y, k };
  cancelAnimationFrame(anim);
  const put = v => {
    view = { ...v, W, H };
    el.querySelector('svg').setAttribute('viewBox', `${v.x - W * v.k / 2} ${v.y - H * v.k / 2} ${W * v.k} ${H * v.k}`);
    for (const m of $('#mks').children) { m.style.left = ((m._p[0] - v.x) / v.k + W / 2) + 'px'; m.style.top = ((m._p[1] - v.y) / v.k + H / 2) + 'px'; }
    if (st.loc?.la != null) { const p = world(st.loc.la, st.loc.ln, st.loc.c); $('#you').style.left = ((p[0] - v.x) / v.k + W / 2) + 'px'; $('#you').style.top = ((p[1] - v.y) / v.k + H / 2 - 7) + 'px'; }
  };
  const done = () => {
    const len = [1, 2, 5, 10, 20, 50, 100].find(l => l / k >= 46) || 100, sc = $('#scale'); sc.style.width = len / k + 'px'; sc.textContent = len + ' 公里';
    let h = ''; const ms = [...$('#mks').children].filter(m => m.classList.contains('a')), px = m => [parseFloat(m.style.left), parseFloat(m.style.top)], from = ms.map(px), used = ms.map(px), you = st.loc?.la != null && px($('#you'));
    for (let r = 0; r < 80; r++) used.forEach((p, i) => {
      for (const [j, q, w, hh, f] of [...used.map((q, j) => [j, q, 35, 33, .5]), ...(you ? [[-1, [you[0], you[1] - 12], 42, 44, 1]] : [])]) {
        if (j === i) continue;
        const dx = p[0] - q[0] || (i - j) * .1, dy = p[1] - q[1] || (i - j) * .1, ox = w - Math.abs(dx), oy = hh - Math.abs(dy);
        if (ox > 0 && oy > 0) ox < oy ? p[0] += Math.sign(dx) * ox * f : p[1] += Math.sign(dy) * oy * f;
      }
      p[0] = clamp(p[0], 18, W - 18); p[1] = clamp(p[1], 18, H - 18);
    });
    ms.forEach((m, i) => {
      const [a, b] = [used[i][0] - from[i][0], used[i][1] - from[i][1]]; m.style.setProperty('--ox', a + 'px'); m.style.setProperty('--oy', b + 'px'); m.classList.toggle('out', from[i][0] < 0 || from[i][1] < 0 || from[i][0] > W || from[i][1] > H);
      if (Math.hypot(a, b) > 5) h += `<path class="le" d="M${m._p}l${a * k} ${b * k}"/>`;
    });
    if (you) used.push([you[0], you[1] - 8]);
    if (k * W < 90) for (const t of M.t) { const p = world(t[3], t[2], M.c[t[0]]), x = (p[0] - goal.x) / k + W / 2, y = (p[1] - goal.y) / k + H / 2; if (x < 26 || y < 14 || x > W - 26 || y > H - 12 || (x > W - 100 && y < 62) || (x < 90 && y > H - 44) || used.some(u => Math.abs(u[0] - x) < 46 && Math.abs(u[1] - y) < 22)) continue; used.push([x, y]); h += `<text x="${p[0]}" y="${p[1] + 4.5 * k}" font-size="${13 * k}">${t[1]}</text>`; }
    $('#mt').innerHTML = h;
  };
  if (quick || !view || calm.matches) { put(goal); done(); return; }
  $('#mt').innerHTML = '';
  const a = { ...view }, t0 = performance.now();
  const step = t => { const q = clamp((t - t0) / 420, 0, 1), e = 1 - (1 - q) ** 3; put({ x: a.x + (goal.x - a.x) * e, y: a.y + (goal.y - a.y) * e, k: a.k * (goal.k / a.k) ** e }); q < 1 ? anim = requestAnimationFrame(step) : done(); };
  anim = requestAnimationFrame(step);
};
const letter = i => (i < 26 ? '' : String.fromCharCode(64 + Math.floor(i / 26))) + String.fromCharCode(65 + i % 26);
const markMap = quick => {
  const local = st.loc && !zoomOut, cnt = {};
  for (const x of pool()) cnt[x.c] = (cnt[x.c] || 0) + 1;
  const box = $('#mks'); box.innerHTML = '';
  for (const c of Object.keys(cnt).map(Number).sort((a, b) => C[b].la - C[a].la)) {
    const i = order.indexOf(c), big = local && i >= 0 && i < shown, b = document.createElement(big ? 'button' : 'i');
    b.className = big ? 'mk a' : 'mk'; b._p = world(C[c].la, C[c].ln, C[c].c);
    if (big) { const o = document.createElement('i'); o.className = 'mk dot'; o._p = b._p; box.append(o); b.type = 'button'; b.textContent = letter(i); b.dataset.row = c; b.setAttribute('aria-label', `${letter(i)} 排 ${C[c].n}`); } else b.style.width = b.style.height = (local ? 10 : 6 + Math.sqrt(cnt[c]) * .9) + 'px';
    box.append(b);
  }
  $('#you').hidden = st.loc?.la == null;
  $('#big').textContent = local ? '看全台' : '看附近'; $('#big').hidden = !st.loc;
  const total = Object.keys(cnt).length;
  $('#mp').textContent = local ? '字母是場次圖的排數。點地圖可以換位置。' : `紅點是有演的戲院，共 ${total} 家。點地圖就能選位置。`;
  let to = NAT;
  if (local && st.loc.la != null) {
    const ds = order.slice(0, shown).map(dist).sort((a, b) => a - b); let r = Math.max(ds[0] ?? 8, 2);
    for (const d of ds) if (d <= Math.max(10, r * 2.2)) r = d; else break;      // 遇到突然很遠的就停，免得附近幾家擠成一團
    r = clamp(r * 1.2, 2.4, 48); const p = world(st.loc.la, st.loc.ln, st.loc.c);
    to = { x: p[0], y: p[1], w: r * 2, h: r * 2 };
  } else if (local) {
    const pts = M.t.flatMap((t, i) => M.c[t[0]] === st.loc.c ? M.rings[i].flat() : []), xs = pts.map(p => p[0]), ys = pts.map(p => p[1]), a = Math.min(...xs), b = Math.max(...xs), c = Math.min(...ys), d = Math.max(...ys);
    to = { x: (a + b) / 2, y: (c + d) / 2, w: (b - a) * 1.12, h: (d - c) * 1.12 };
  }
  setView(to, quick);
};
const townAt = (x, y) => { // 點在哪一區；點到海上就找最近的
  const hit = M.rings.findIndex(t => t.some(r => { let ins = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) if ((r[i][1] > y) !== (r[j][1] > y) && x < (r[j][0] - r[i][0]) * (y - r[i][1]) / (r[j][1] - r[i][1]) + r[i][0]) ins = !ins; return ins; }));
  if (hit >= 0) return [M.t[hit], true];
  let best = null, d = 1e9;
  for (const t of M.t) { const p = world(t[3], t[2], M.c[t[0]]), q = Math.hypot(p[0] - x, p[1] - y); if (q < d) { d = q; best = t; } }
  return d < 30 ? [best, false] : null;
};
const tapMap = e => {
  if (e.target.closest('button')) return;
  const r = $('#map').getBoundingClientRect(), x = view.x + (e.clientX - r.left - view.W / 2) * view.k, y = view.y + (e.clientY - r.top - view.H / 2) * view.k, hit = townAt(x, y);
  if (!hit) return toast('點在陸地上，才知道你在哪一區');
  const [t, inside] = hit, c = M.c[t[0]], [a, b] = shift(0, c);
  setLoc({ n: c + t[1], c, la: inside ? 25.6 - y / 110.9 - b : t[3], ln: inside ? x / 101.9 + 118.7 - a : t[2], pin: inside });
};

/* ---------- 地點 ---------- */
const setLoc = l => { st.loc = l; zoomOut = false; rowsMax = 8; save(); const at = $('#loc').getBoundingClientRect().top; update(); if (innerWidth <= 900) { scrollBy(0, $('#loc').getBoundingClientRect().top - at); if (at < -60 || at > innerHeight * .5) $('#loc').scrollIntoView({ block: 'start' }); } };
const drawLoc = () => {
  const l = st.loc;
  $('#loc').classList.toggle('set', !!l); $('#loc').classList.remove('open');
  $('#lh').innerHTML = l ? `你在 <mark>${esc(l.n)}</mark>` : '你在哪裡？';
  $('#p').placeholder = l ? '換個地方' : '鄉鎮市區、車站或影城';
  $('#lp').textContent = !l ? '打地名，或直接點地圖。只會記在你的瀏覽器裡。' : l.la == null ? `先列出${l.n}的戲院。再打是哪一區，就能排遠近。` : l.pin ? '用你在地圖上點的位置算直線距離。' : '從這裡算直線距離。';
};

/* ---------- 推薦三場 ---------- */
const drawPicks = () => {
  const box = $('#picks'), n = nowMin(st.d), t = T(), now = n !== null && t <= n, l = st.loc, out = [];
  const xs = !l ? [] : pool().filter(x => (l.la != null ? dist(x.c) <= 60 : C[x.c].c === l.c) && (n === null || x.s >= n + 5 + (dist(x.c) ?? 3) * 3));   // 路上抓 1 公里 3 分鐘，趕不到的不推薦
  box._best = new Set(); box._top = null; box.hidden = !xs.length; if (!xs.length) return;
  const add = (x, why) => { const o = out.find(p => p.x === x); o ? o.why.push(why) : out.push({ x, why: [why] }); };
  const soon = now ? '最快開演' : `最接近 ${fmt(t)}`, plus = x => x.v.find(v => PREMIUM.includes(v));
  if (l.la != null) {
    const by = [...new Set(xs.map(x => x.c))].sort((a, b) => dist(a) - dist(b)), first = nearest(xs.filter(x => x.c === by[0])); add(first, atSpot(by[0]) ? '你選的戲院' : '離你最近');
    const lim = Math.max(8, dist(by[0]) + 6), mine = xs.filter(x => dist(x.c) <= lim).sort((a, b) => off(a.s) - off(b.s) || dist(a.c) - dist(b.c));
    if (off(mine[0].s) === off(first.s)) { if (now || off(first.s) <= 60) add(first, soon); } else if (off(first.s) - off(mine[0].s) >= 10) add(mine[0], soon);   // 只差幾分鐘就不值得跑遠
  } else add(nearest(xs), soon);
  const sp = xs.filter(x => plus(x) && (dist(x.c) ?? 0) <= 45);
  if (sp.length && !out.some(o => plus(o.x))) { const c = l.la == null ? null : sp.reduce((a, b) => dist(b.c) < dist(a.c) ? b : a).c, x = nearest(c === null ? sp : sp.filter(y => y.c === c)); add(x, c === null ? plus(x) + ' 場次' : '最近的 ' + plus(x)); }
  box._best = new Set(out.map(o => o.x.id)); box._top = out[0].x;
  box.innerHTML = `<h2>推薦這${'一兩三'[out.length - 1]}場</h2>${n !== null ? '<p>來不及到的先跳過，路上抓 1 公里 3 分鐘。</p>' : ''}<div class="pk">${out.map(({ x, why }) => `<button type="button" class="tk" data-go="${esc(x.id)}"><span class="sb"><b>${fmt(x.s)}</b><i>${x.e ? fmt(x.e) + ' 散場' : '片長未公布'}</i></span><span class="tx"><b>${why.join('，也')}</b><strong>${esc(brief(x.c))}</strong><span>${[dist(x.c) == null || atSpot(x.c) ? C[x.c].tw : km(dist(x.c)) + ' 公里', ...x.v.slice(0, 2)].join('，')}</span></span></button>`).join('')}</div>`;
};

/* ---------- 場次圖：前排是近的戲院，左右是時間 ---------- */
const seatHTML = (x, t, best) => `<button type="button" class="s${st.pins.includes(x.id) ? ' k' : off(x.s) <= 45 ? ' n' : ''}${best?.has(x.id) ? ' b' : ''}" data-go="${esc(x.id)}" aria-label="${fmt(x.s)} ${esc(C[x.c].n)}${x.v.length ? ' ' + x.v.join(' ') : ''}${x.e ? '，' + fmt(x.e) + ' 散場' : ''}">${fmt(x.s)}${x.v.length ? `<small>${esc(short(x.v))}</small>` : ''}</button>`;
const short = v => { const s = { 'Dolby Cinema': 'Dolby', 'Dolby Vision': 'Dolby', 'Infinity Vision': 'Infinity', 'Gold Class': 'Gold', '4K 修復': '4K', 'DTS:X': 'DTS' }, k = PREMIUM.find(p => v.includes(p)) || v[0], n = s[k] || k; return n + (v.includes('3D') && k !== '3D' && n.length <= 4 ? ' 3D' : ''); };
const rowsOf = xs => { // 決定哪家坐前排
  const l = st.loc, t = st.sort === 't', g = new Map();
  for (const x of xs) if (!l || l.la != null || C[x.c].c === l.c) g.has(x.c) ? g.get(x.c).push(x) : g.set(x.c, [x]);
  const best = new Map([...g].map(([c, a]) => [c, Math.floor(Math.min(...a.map(x => off(x.s))) / 15)])), ids = [...g.keys()];
  if (l?.la != null) { const lim = Math.max(12, Math.min(...ids.map(dist)) + 8), far = c => dist(c) > lim; ids.sort((a, b) => t ? far(a) - far(b) || (far(a) ? 0 : best.get(a) - best.get(b)) || dist(a) - dist(b) : dist(a) - dist(b)); }
  else ids.sort((a, b) => (t ? best.get(a) - best.get(b) : 0) || (l ? g.get(b).length - g.get(a).length : COUNTIES.indexOf(C[a].c) - COUNTIES.indexOf(C[b].c)) || C[b].la - C[a].la);
  return [g, ids];
};
const drawHall = keep => {
  const box = $('#hall'), xs = pool(), all = pool(''), l = st.loc, near = l?.la != null, D = DAYS[st.d];
  $('#res').classList.toggle('none', !l);
  if (!all.length) { const o = DAYS.findIndex((d, i) => i !== st.d && S[fm][i]?.length); order = []; box.innerHTML = `<div class="nil"><h2>${dayName(st.d)}${S[fm][st.d]?.length ? '剩下的場次都開演了' : '查不到這部片的場次'}</h2><p>${S[fm][st.d]?.length ? (o >= 0 ? '另一天還有場次。' : '之後的場次還沒有資料。') : LATE[st.d].length ? `有 ${LATE[st.d].length} 家戲院還沒公布 ${D.n} 的場次，之後可能會有。` : '可能還沒上映，或已經下檔。'}</p>${o >= 0 ? `<button type="button" class="btn" data-day="${o}">看 ${dayName(o)}</button>` : ''}<a class="btn" href="#find">找別部片</a></div>`; return; }
  const [groups, ids] = rowsOf(xs), t = T(); order = ids;
  const reach = near && order.length ? Math.max(50, dist(order[0]) + 20) : 1e9, vis = order.slice(0, rowsMax > 8 ? rowsMax : Math.min(8, order.filter(c => near ? dist(c) <= reach : true).length)), hours = {};
  shown = vis.length;
  for (const c of vis) { const n = {}; for (const x of groups.get(c)) { const h = Math.floor(x.s / 60); n[h] = (n[h] || 0) + 1; } for (const h in n) hours[h] = Math.max(hours[h] || 0, n[h]); }
  const hs = Object.keys(hours).map(Number).sort((a, b) => a - b), th = Math.floor(t / 60), one = innerWidth <= 900, w = h => Math.min(2, hours[h]) * 59 + 8;
  const vs = new Set(all.filter(x => !l || near || C[x.c].c === l.c).flatMap(x => x.v.length ? x.v : ['一般'])); if (st.ver) vs.add(st.ver);
  const rank = v => (VERS.indexOf(v) + 99) % 99, sel = vs.size > 1 ? `<select id="ver" aria-label="版本" class="${st.ver ? 'set' : ''}"><option value="">所有版本</option>${[...vs].sort((a, b) => rank(a) - rank(b)).map(v => `<option value="${esc(v)}"${v === st.ver ? ' selected' : ''}>${esc(v)}${about(v)?.[0] ? `（${about(v)[0]}）` : ''}</option>`).join('')}</select>` : '';
  const old = box.querySelector('.hs')?.scrollLeft, cols = (one ? '' : '196px ') + hs.map(h => w(h) + 'px').join(' '), names = a => esc(a.slice(0, 3).map(i => C[i].n).join('、')) + (a.length > 3 ? `等 ${a.length} 家` : '');
  const miss = !l || !LATE[st.d].length ? [] : LATE[st.d].filter(i => near ? dist(i) <= Math.max(12, vis.length && st.sort === 'd' ? Math.min(40, dist(vis.at(-1))) : 0) : C[i].c === l.c);
  const here = x => !l || (near ? dist(x.c) <= 12 : C[x.c].c === l.c), left = i => { const n = nowMin(i); return S[fm][i].filter(x => here(x) && verOk(x, st.ver) && (n === null || x.s >= n)); };
  const over = nowMin(st.d) === null ? [] : [...new Set(S[fm][st.d].filter(x => l && here(x) && verOk(x, st.ver)).map(x => x.c))].filter(c => !groups.has(c)), next = DAYS.findIndex((_, i) => i !== st.d && S[fm][i].length && left(i).length);   // 今天已經演完的；附近還有場次的另一天
  const partly = LATE[st.d].length > C.length * .3;
  const cs = {}; if (!l) for (const x of all) (cs[C[x.c].c] ??= new Set()).add(x.c);
  const say = st.sort === 't' ? `越前排越接近${t === nowMin(st.d) ? '現在' : ' ' + fmt(t)}` : near ? '越前排離你越近' : l ? '一排是一家戲院' : '從北到南，一排是一家戲院';
  const gone = near && over.length ? `<p class="gap">附近的${names(over)}今天的場次都開演了${next >= 0 ? `，<button type="button" class="lk" data-day="${next}">看 ${dayName(next)}</button>` : ''}。</p>` : '', top = gone && vis.length && dist(vis[0]) > 12;   // 附近都演完了就先講
  box.innerHTML = (l ? `<h2>像選位子一樣選場次</h2>` : `<h2>全台 ${new Set(all.map(x => x.c)).size} 家戲院有演</h2><p>說你在哪裡，就會由近排到遠。也可以先選縣市。</p><div class="cts">${COUNTIES.filter(c => cs[c]).map(c => `<button type="button" data-county="${c}">${c}<b>${cs[c].size}</b></button>`).join('')}</div>`)
    + (top ? gone : '') + (vis.length ? `<p class="how">${say}，左右是開演時間。深紅色最接近你要的時間。${near && dist(vis[0]) > 40 && st.sort === 'd' ? `<b>最近的也有 ${km(dist(vis[0]))} 公里。</b>` : ''}</p>` : '') + `
    <div class="hc">${vis.length ? `<div class="seg" id="sort" role="group" aria-label="排序方式"><button type="button" data-v="d" aria-pressed="${st.sort === 'd'}">${near ? '近的先' : l ? '場次多的先' : '從北到南'}</button><button type="button" data-v="t" aria-pressed="${st.sort === 't'}">時間剛好的先</button></div>` : ''}${sel}</div>
    ${vis.length ? `<div class="scr">銀幕</div><div class="hs" tabindex="0" role="region" aria-label="場次圖，可以左右捲動" style="--gc:${cols}">
      <div class="rw hd">${one ? '' : '<div class="lb"></div>'}${hs.map(h => `<div class="hh${h === th ? ' t' : ''}">${h % 24} 時</div>`).join('')}</div>
      ${vis.map((c, i) => `<div class="rw" data-c="${c}"><div class="lb"><u>${letter(i)}</u><b>${esc(brief(c))}</b><i>${near ? atSpot(c) ? '你選的' : km(dist(c)) + ' 公里' : (l ? '' : C[c].c + ' ') + C[c].tw}</i></div>${hs.map(h => `<div class="ce${h === th ? ' t' : ''}">${groups.get(c).filter(x => Math.floor(x.s / 60) === h).map(x => seatHTML(x, t, $('#picks')._best)).join('')}</div>`).join('')}</div>`).join('')}</div>` : `<div class="nil"><h2>${over.length ? `${esc(l.n)}今天的${st.ver ? esc(st.ver) : ''}場次都開演了` : st.ver ? `${l ? esc(l.n) : ''}沒有${esc(st.ver)}場次` : miss.length ? `${esc(l.n)}還查不到 ${D.n} 的場次` : `${esc(l.n)} ${D.n} 沒有戲院演這部片`}</h2>${next >= 0 ? `<button type="button" class="btn" data-day="${next}">看 ${dayName(next)}</button>` : ''}${st.ver ? '<button type="button" class="btn" data-allver>看所有版本</button>' : ''}<button type="button" class="btn" data-noloc>看全台</button></div>`}
    ${order.length > shown ? `<button type="button" class="btn more" data-more>再往後 ${Math.min(8, order.length - shown)} 排${near && st.sort === 'd' && dist(order[shown]) > reach ? `，${km(dist(order[shown]))} 公里以外` : ''}</button>` : ''}
    ${top ? '' : gone}${miss.length ? `<p class="gap">${near ? '附近的' : ''}${names(miss)}還沒公布 ${D.n} 的場次。</p>` : ''}<p class="gap">${partly ? `${D.n} 目前有 ${C.length - LATE[st.d].length} 家戲院公布場次，其他還沒排出來，晚點再看。` : ''}場次更新：${freshness()[0]}，整理自開眼電影網。</p>`;
  const sc = box.querySelector('.hs'); if (!sc) return;
  sc.style.scrollBehavior = 'auto'; sc.scrollLeft = keep && old != null ? old : Math.max(0, hs.filter(h => h < th).reduce((a, h) => a + w(h), 0)); sc.style.scrollBehavior = '';
};

/* ---------- 更新畫面 ---------- */
const place = () => { const phone = innerWidth <= 700, cut = $('.cut'); if (phone !== !!cut.closest('#res')) phone ? $('#picks').after(cut) : $('#film').prepend(cut); };
const drawHero = () => { // 換片時才重畫
  const f = F[fm], q = $('#q');
  document.body.classList.toggle('home', !f); $('#home').hidden = !!f; $('#film').hidden = !f; $('#tips').hidden = !!f; $('#meta').hidden = true;
  $('#h1').textContent = f ? f.t : '想看哪部電影？'; $('#h1').className = f ? 'sr' : '';
  q.value = f ? f.t : ''; q.dataset.now = q.value; setBoard(f || null); fitScene(); place();
  if (!f) { drawHome(); paintSky(1080); $('#board').textContent = `全台 ${C.length} 家戲院的場次`; return; }
  $('#meta').textContent = [f.r, f.m ? '片長 ' + dur(f.m) : ''].filter(Boolean).join('，'); $('#meta').hidden = !$('#meta').textContent;
};
const drawBoard = () => {
  const xs = pool(''), near = st.loc?.la != null && $('#picks')._top;
  $('#board').textContent = near ? (atSpot(near.c) ? `下一場 ${fmt(near.s)} 開演` : `最近 ${km(dist(near.c))} 公里，${fmt(near.s)} 開演`) : xs.length ? `${nowMin(st.d) !== null ? '還有' : dayName(st.d)} ${xs.length} 場，${new Set(xs.map(x => x.c)).size} 家戲院` : `${DAYS[st.d].n} 沒有場次`;
};
const update = quick => { if (fm < 0) return; drawLoc(); drawPicks(); drawHall(); drawBand(); drawTime(); markMap(quick); drawBoard(); };
const retime = () => { drawTime(); drawPicks(); drawHall(); drawBoard(); if (st.sort === 't' && st.loc) markMap(true); };

/* ---------- 單場、比較、訊息 ---------- */
const dlg = $('#dlg');
/* 版本和影廳是什麼：前面是選單裡的短說明，後面是點開場次時的說明 */
const ABOUT = {
  '3D': ['要戴眼鏡', '要戴 3D 眼鏡。'],
  'IMAX': ['大銀幕', '銀幕、放映和音響整套設計的大廳，看起來更包覆。部分電影的畫面還會比一般廳更高。'],
  'Dolby Cinema': ['對比強、音效好', '杜比的高規格廳。暗的地方更黑，聲音會從四面八方來。'],
  'Dolby Vision': ['對比和色彩好', '明暗和顏色更分明，暗處的細節比較看得到。'],
  'ScreenX': ['左右牆也有畫面', '有些橋段會延伸到左右兩面牆，視野大約 270 度。'],
  '4DX': ['椅子會動', '椅子會跟著劇情動，還有風、水霧和氣味，怕晃的人要考慮。'],
  'ULTRA 4DX': ['椅子會動、三面銀幕', '4DX 再加上左右牆面的畫面。椅子會動，也有風、水和氣味，怕晃的人要考慮。'],
  'MX4D': ['椅子會動', '椅子和扶手會跟著劇情動，怕晃的人要考慮。'],
  'LED': ['螢幕自己發光', '整面 LED 螢幕自己發光，不用投影機，黑的地方更黑。'],
  'TITAN': ['威秀的巨幕廳', '威秀自己的巨幕廳，銀幕特別大。'],
  'Atmos': ['音效好', '杜比全景聲。聲音不只前後左右，也會從上方傳來。'],
  'DTS:X': ['音效好', '立體環繞音效，聽得出聲音從哪個方向來。'],
  'MUCROWN': ['威秀的頂級廳', '威秀最高級的廳。座位少、兩兩一組，可以躺、可以點餐，票價比一般廳高。'],
  'REMMI': ['椅子好坐', '大巨蛋秀泰的特色廳，座位是芬蘭設計師的人體工學椅。'],
  'LUXE': ['大銀幕', '大銀幕的高規格廳，椅子不會動。'],
  'Gold Class': ['躺椅、可點餐', '威秀的沙發躺椅廳，可以點餐。票價比一般廳高，通常已經含餐飲抵用金。'],
  '沙發廳': ['沙發座位', '座位是沙發。'],
  '寬巨幕': ['銀幕特別寬', '銀幕比一般廳寬的大廳。'],
  'Infinity Vision': ['迪士尼認證的大廳', '迪士尼認證的大廳，銀幕大、畫面亮、音響好。'],
  '彩蛋版': ['字幕後有彩蛋', '工作人員名單跑完後，還有一段劇情彩蛋，想看要留到最後。'],
  '4K 修復': ['舊片修復', '舊片重新修復過，畫面比較清楚。'],
  '黑白版': ['全片黑白', '整部片是黑白畫面。'],
  'HFR': ['動作更順', '每秒的畫面比較多，快速的動作看起來更順。'],
  '口碑場': ['上映前先播', '正式上映前先播的場次。'],
  '海報場': ['送海報', '這場有送海報，數量和規則看戲院公告。'],
  'QA 場': ['有映後座談', '放映後有座談，來賓看戲院公告。'],
  '特別場': ['有活動或贈品', '有活動或贈品的場次，內容看戲院公告。'],
  '國語': ['', '國語發音。'], '英語': ['', '英語發音。'], '日語': ['', '日語發音。'], '台語': ['', '台語發音。'], '粵語': ['', '粵語發音。'], '韓語': ['', '韓語發音。']
};
const about = v => ABOUT[v] || (v.includes('特別場') ? ABOUT['特別場'] : null);
/* 有些片每個版本內容不一樣，要特別提醒 */
const NOTE = { faen21357150: x => x.v.includes('彩蛋版') ? '' : x.v.includes('Infinity Vision') ? '這場字幕後也有劇情彩蛋，想看要留到最後。' : '這場沒有標「彩蛋版」，字幕後的劇情彩蛋不一定看得到。想看就選標「彩蛋版」或「Infinity Vision」的場次。' };
const BOOK = /vscinemas|showtimes\.com\.tw|ambassador|in89|skcinemas|centuryasia|miramar|miranew|tixi|broadway|sbcmovies|venice|lunacinemax/;   // 能線上訂票的官網
const tags = x => [...x.v, x.h].filter(Boolean);
const addr = c => c.c + c.tw + c.a;
const line = x => `${dayName(x.d)}${fmt(x.s)}${x.s >= 1440 ? '（過午夜）' : ''}　${C[x.c].n}${tags(x).length ? `（${tags(x).join('、')}）` : ''}`;
const code = x => { // 每一場都有自己的網址：片-戲院-日期-時間，同時間有兩個版本才加號碼
  const k = S[x.f][x.d].filter(y => y.c === x.c && y.s === x.s).indexOf(x);
  return [F[x.f].id, C[x.c].id, DAYS[x.d].s.replace(/-/g, ''), fmt(x.s).replace(':', ''), ...(k > 0 ? [k] : [])].join('-');
};
const decode = str => {
  const [f, c, d, t = '', k] = str.split('-'), fi = F.findIndex(y => y.id === f), di = DAYS.findIndex(y => y.s.replace(/-/g, '') === d); if (fi < 0 || di < 0 || !/^\d{4}$/.test(t)) return null;
  const m = +t.slice(0, 2) * 60 + +t.slice(2), same = S[fi][di].filter(y => C[y.c].id === c && y.s === (m < 360 ? m + 1440 : m));
  return same[+k || 0] || same[0] || null;
};
const url = hash => location.origin + location.pathname.replace(/index\.html$/, '') + '#' + hash;
const msg = x => `要不要看《${F[x.f].t}》？\n${line(x)}\n${x.e ? `${fmt(x.e)} 散場，片長 ${dur(F[x.f].m)}\n` : ''}${addr(C[x.c])}\n${url(code(x))}`;
const PHONE = matchMedia('(pointer:coarse)').matches && !!navigator.share;      // 手機直接開分享選單，電腦用複製
const send = async (text, btn) => { if (PHONE) try { await navigator.share({ text }); return; } catch (e) { if (e.name === 'AbortError') return; } copy(text, btn); };
const copy = async (text, btn) => {
  try { await navigator.clipboard.writeText(text); toast('已複製，貼給朋友就行'); }
  catch { const a = btn.closest('.acts'); a.querySelector('textarea')?.remove(); a.insertAdjacentHTML('beforeend', '<textarea readonly aria-label="要傳的訊息"></textarea>'); const t = a.querySelector('textarea'); t.value = text; t.focus(); t.select(); toast('這裡不能自動複製，請手動複製下面的文字'); }
};
const explain = x => { // 這場的版本是什麼意思
  const rows = x.v.filter(about).map(v => `<p><b>${esc(v)}</b>${esc(about(v)[1])}</p>`), note = NOTE[F[x.f].id]?.(x);
  return rows.length || note ? `<div class="ver"><dt>版本</dt><dd>${rows.join('')}${note ? `<p>${note}</p>` : ''}</dd></div>` : '';
};
const showOne = id => {
  const x = byId[id], c = C[x.c], f = F[x.f], d = dist(x.c), n = nowMin(x.d), more = S[x.f][x.d].filter(y => y.c === x.c && y !== x && (n === null || y.s >= n)), on = st.pins.includes(id);
  dlg.innerHTML = `<div class="dh"><h2 id="dT">${esc(f.t)}</h2><p>${dayName(x.d)}${esc(c.n)}</p><button type="button" class="x" data-x aria-label="關閉">×</button></div>
    <div class="big2"><b>${fmt(x.s)}</b><span>${x.s >= 1440 ? '過午夜，' : ''}${x.e ? `${fmt(x.e)} 散場` : '片長還沒公布'}${tags(x).map(v => `<span class="tag">${esc(v)}</span>`).join('')}</span></div>
    <dl class="dl">${explain(x)}<div><dt>片長</dt><dd>${f.m ? dur(f.m) + '，不含廣告和預告' : '還沒公布'}</dd></div>${f.r ? `<div><dt>分級</dt><dd>${f.r}</dd></div>` : ''}<div><dt>地點</dt><dd>${esc(addr(c))}${d == null || atSpot(x.c) ? '' : `<br>離${st.loc.pin ? '你' : esc(st.loc.n)}直線 ${km(d)} 公里`}</dd></div>${c.p ? `<div><dt>電話</dt><dd>${esc(c.p)}</dd></div>` : ''}</dl>
    ${more.length ? `<div class="same"><h3>這家的其他時間</h3><div>${more.map(y => seatHTML(y, T())).join('')}</div></div>` : ''}
    <div class="acts"><a class="btn main" href="${esc(c.u)}" target="_blank" rel="noopener">${/atmovies/.test(c.u) ? '看完整時刻' : BOOK.test(c.u) ? '到官網訂票' : '看戲院官網'}</a><a class="btn" href="https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(c.n + ' ' + addr(c))}" target="_blank" rel="noopener">在地圖看路線</a><button type="button" class="btn" data-copy="${esc(id)}">${PHONE ? '傳給朋友' : '複製給朋友'}</button><button type="button" class="btn" data-pin="${esc(id)}" aria-pressed="${on}">${on ? '已留著' : '留著'}</button></div>`;
  if (!dlg.open) dlg.showModal(); dlg.scrollTop = 0;
};
const showCompare = shared => { // shared：朋友傳來的那幾場
  const xs = shared || st.pins.map(id => byId[id]), best = (v, name) => { const a = xs.map(v), m = Math.min(...a); return i => xs.length > 1 && a[i] === m && a.filter(q => q === m).length < xs.length ? `<span>${name}</span>` : ''; };
  const tg = [best(x => x.d * 2000 + x.s, '最早開演'), best(x => x.d * 2000 + (x.e || 9999), '最早散場'), ...(st.loc?.la != null ? [best(x => Math.round(dist(x.c) * 10), '離你最近')] : [])];
  dlg.innerHTML = `<div class="dh"><h2 id="dT">${shared ? `朋友選了 ${xs.length} 場` : `留著的 ${xs.length} 場`}</h2><p>${shared ? '選一場，把答案傳回去' : '比一比，或傳給朋友選'}</p><button type="button" class="x" data-x aria-label="關閉">×</button></div>
    <div class="cmp">${xs.map((x, i) => `<article><h3>${shared ? `<u>${'ABCD'[i]}</u>` : ''}${esc(F[x.f].t)}</h3><div class="l"><b>${fmt(x.s)}</b><span>${dayName(x.d)}${esc(C[x.c].n)}${tags(x).map(v => `<span class="tag">${esc(v)}</span>`).join('')}</span><span>${x.e ? fmt(x.e) + ' 散場' : ''}</span><span>${st.loc?.la != null ? km(dist(x.c)) + ' 公里' : ''}</span></div><div class="f">${tg.map(t => t(i)).join('')}<div><button type="button" data-go="${esc(x.id)}">看這場</button>${shared ? `<button type="button" class="yes" data-choose="${'ABCD'[i]}${esc(x.id)}">選這場</button>` : `<button type="button" data-out="${esc(x.id)}">拿掉</button>`}</div></div></article>`).join('')}</div>
    <div class="acts">${shared ? '' : `<button type="button" class="btn main" data-vote>${PHONE ? '傳給大家投票' : '複製，讓大家投票'}</button>`}</div>`;
  if (!dlg.open) dlg.showModal(); dlg.scrollTop = 0;
};
const drawDock = () => {
  const n = st.pins.length;
  $('#dock').hidden = !n || !$('#notes').hidden; document.body.classList.toggle('dock', !$('#dock').hidden); $('#dockT').textContent = `留著 ${n} 場`;
  $$('button[data-pin]').forEach(b => { const on = st.pins.includes(b.dataset.pin); b.setAttribute('aria-pressed', on); b.textContent = on ? '已留著' : '留著'; });
};
let tt;
const el = $('#toast');            // 視窗重畫會清掉裡面的東西，所以先抓好
const toast = (text, back) => {
  (dlg.open ? dlg : document.body).append(el); el.textContent = text;
  if (back) { const b = document.createElement('button'); b.type = 'button'; b.textContent = '復原'; b.onclick = () => { back(); el.hidden = true; }; el.append(b); }
  el.hidden = false; clearTimeout(tt); tt = setTimeout(() => el.hidden = true, back ? 7000 : 3000);
};

/* ---------- 事件 ---------- */
const go = f => { $('#q').blur(); if (f.place) { const p = f.place; st.loc = { n: p.n, c: p.c, ...(p.la != null ? { la: p.la, ln: p.ln } : {}) }; save(); } if (location.hash === '#' + f.id) route(); else location.hash = f.id; };
document.addEventListener('click', ev => {
  const b = ev.target.closest('button'); if (!b) return;
  const d = b.dataset;
  if (b.id === 'om') { allFilms = true; drawHome(); $$('#ol button')[24]?.focus({ preventScroll: true }); }
  else if (b.id === 'chg') { $('#loc').classList.add('open'); $('#p').focus(); }
  else if (d.film) go(F.find(f => f.id === d.film));
  else if (d.tip) go(findFilm(d.tip)[0]);
  else if (d.day) { st.d = +d.day; rowsMax = 8; save(); update(); $(`#days [data-day="${d.day}"]`)?.focus({ preventScroll: true }); }
  else if (d.t !== undefined) { st.t = d.t === '' ? null : +d.t; save(); retime(); }
  else if (d.v && b.closest('#sort')) { st.sort = d.v; rowsMax = 8; save(); drawHall(true); markMap(true); $(`#sort [data-v="${d.v}"]`).focus({ preventScroll: true }); }
  else if (d.more !== undefined) { const k = shown; rowsMax = shown + 8; drawHall(true); markMap(true); $$('#hall .rw:not(.hd)')[k]?.querySelector('.s')?.focus({ preventScroll: true }); }
  else if (d.county) setLoc({ n: d.county, c: d.county });
  else if (d.allver !== undefined) { st.ver = ''; save(); update(); }
  else if (d.noloc !== undefined) { st.loc = null; save(); update(); }
  else if (b.id === 'big') { zoomOut = !zoomOut; markMap(); }
  else if (d.row) { const r = $(`.rw[data-c="${d.row}"]`); r.scrollIntoView({ block: 'center', behavior: calm.matches ? 'auto' : 'smooth' }); r.classList.remove('fl'); void r.offsetWidth; r.classList.add('fl'); }
  else if (d.pin) { const i = st.pins.indexOf(d.pin); if (i >= 0) st.pins.splice(i, 1); else if (st.pins.length >= 4) return toast('最多留 4 場，先拿掉一場再加'); else st.pins.push(d.pin); drawDock(); save(); if (fm >= 0) drawHall(true); }
  else if (d.out) { st.pins = st.pins.filter(p => p !== d.out); drawDock(); save(); if (fm >= 0) drawHall(true); st.pins.length ? showCompare() : dlg.close(); }
  else if (d.go) showOne(d.go);
  else if (d.x !== undefined) dlg.close();
  else if (d.copy) send(msg(byId[d.copy]), b);
  else if (d.choose) { const [k, id] = [d.choose[0], d.choose.slice(1)]; send(`我選 ${k}：《${F[byId[id].f].t}》\n${line(byId[id])}`, b); }
  else if (d.vote !== undefined) { const xs = st.pins.map(id => byId[id]); send(`想看哪一場？回覆字母就好\n${url('pick-' + xs.map(code).join('_'))}\n\n` + xs.map((x, i) => `${'ABCD'[i]}　《${F[x.f].t}》\n${line(x)}${x.e ? `，${fmt(x.e)} 散場` : ''}`).join('\n\n'), b); }
  else if (b.id === 'cmp') showCompare();
  else if (b.id === 'clr') { const old = [...st.pins]; st.pins = []; drawDock(); save(); if (fm >= 0) drawHall(true); toast('都拿掉了', () => { st.pins = old; drawDock(); save(); if (fm >= 0) drawHall(true); }); }
  else if (b.id === 'geo') { b.disabled = true; b.textContent = '正在找你的位置…'; const back = () => { b.disabled = false; b.textContent = '用我現在的位置'; }; navigator.geolocation.getCurrentPosition(p => { back(); const { latitude: la, longitude: ln } = p.coords, hit = townAt(...world(la, ln, '')); hit ? setLoc({ n: M.c[hit[0][0]] + hit[0][1], c: M.c[hit[0][0]], la, ln, pin: true }) : toast('你的位置不在台灣，請改用打字或點地圖'); }, () => { back(); toast('拿不到位置，請改用打字或點地圖'); }, { timeout: 12000, maximumAge: 3e5 }); }
});
document.addEventListener('change', e => { if (e.target.id === 'ver') { st.ver = e.target.value; rowsMax = 8; save(); drawPicks(); drawHall(); markMap(true); $('#ver')?.focus({ preventScroll: true }); } });
dlg.addEventListener('click', ev => { if (ev.target === dlg) dlg.close(); });
dlg.addEventListener('close', () => document.body.append(el));
const wireTime = () => {
  const el = $('#main');
  const put = m => { const v = clamp(snap(m), D0, D1 - 60), n = nowMin(st.d), t = n !== null && v <= n ? null : v; if (t === st.t) return; st.t = t; retime(); };
  el.addEventListener('pointerdown', ev => {
    if (ev.button) return;
    const r = el.getBoundingClientRect(), at = e => D0 + (e.clientX - r.left) / r.width * SPAN, gap = ev.target.closest('#ph') ? T() - at(ev) : 0;
    el.setPointerCapture(ev.pointerId); put(at(ev) + gap);
    const mv = e => put(at(e) + gap), end = () => { for (const [k, f] of [['pointermove', mv], ['pointerup', end], ['pointercancel', end]]) el.removeEventListener(k, f); save(); };
    el.addEventListener('pointermove', mv); el.addEventListener('pointerup', end); el.addEventListener('pointercancel', end);
  });
  el.addEventListener('keydown', ev => {
    const d = { ArrowLeft: -15, ArrowDown: -15, ArrowRight: 15, ArrowUp: 15, PageDown: -60, PageUp: 60 }[ev.key];
    if (ev.target.id !== 'ph' || (!d && ev.key !== 'Home' && ev.key !== 'End')) return;
    ev.preventDefault(); put(d ? T() + d : ev.key === 'Home' ? D0 : D1); save();
  });
};

/* ---------- 換頁 ---------- */
const route = () => {
  const h = location.hash.slice(1), notes = h === 'notes', was = fm;
  $('#app').hidden = notes; $('#notes').hidden = !notes;
  $('#n1').toggleAttribute('aria-current', false); $('#n2').toggleAttribute('aria-current', false); $(notes ? '#n2' : '#n1').setAttribute('aria-current', 'page');
  if (notes) document.body.style.setProperty('--hi', '#fff');
  else {
    const many = h.startsWith('pick-'), codes = (many ? h.slice(5) : h).split('_'), xs = h.includes('-') ? codes.map(decode).filter(Boolean).slice(0, 4) : [], id = codes[0].split('-')[0];
    fm = xs.length ? xs[0].f : F.findIndex(f => f.id === id); if (fm < 0 && /^f\w{6,}$/.test(id)) toast('這部片現在查不到場次了'); else if (h.includes('-') && !xs.length) toast('這場查不到了，可能已經演完，或戲院改了時間');
    if (h.includes('-')) { // 別人傳來的連結：開到那一天，再跳出那一場
      history.replaceState(null, '', '#' + (fm < 0 ? 'find' : F[fm].id));
      if (xs.length) { st.d = xs[0].d; st.t = xs[0].s < D1 - 60 ? snap(xs[0].s) : null; setTimeout(() => many ? showCompare(xs) : showOne(xs[0].id)); }
    } rowsMax = 8; zoomOut = false; if (fm !== was) st.ver = '';
    if (fm >= 0 && !S[fm][st.d]?.length) { const o = DAYS.findIndex((_, i) => S[fm][i]?.length); if (o >= 0) st.d = o; }
    drawHero(); if (fm >= 0) update(true);
  }
  drawDock(); scrollTo(0, 0);
};

/* ---------- 開始 ---------- */
const parse = d => {
  const all = d.days.map(toDay), live = all.map((x, i) => i).filter(i => (Date.now() + 288e5 - Date.UTC(...all[i].d)) / 6e4 < D1), keep = live.length ? live : all.map((x, i) => i);   // 過去的日期不列；全部過期才當示範
  UPDATED = d.updated; DAYS = keep.map(i => all[i]);
  const C0 = d.cinemas.map(([id, n, c, tw, a, p, u, la, ln]) => ({ id, n, c, tw, a, p, u, la, ln })), F0 = d.films.map(([id, t, al, en, m, r]) => ({ id, t, al, en, m, r, k: [t, ...al, en].filter(Boolean).map(norm) }));
  const rows = d.shows.map(l => l.split('|')).filter(l => keep.includes(+l[0])), cs = new Map(), fs = new Map();
  for (const [, c, f] of rows) { if (!cs.has(c)) cs.set(c, cs.size); fs.has(f) ? fs.get(f).add(c) : fs.set(f, new Set([c])); }
  C = [...cs.keys()].map(c => C0[c]); const order = [...fs].sort((a, b) => b[1].size - a[1].size || a[0] - b[0]); F = order.map(([f, set], i) => ({ ...F0[f], i, n: set.size }));
  const fi = new Map(order.map(([f], i) => [f, i]));
  S = F.map(() => DAYS.map(() => []));
  for (const [day, c, f, ver, times] of rows) {
    const di = keep.indexOf(+day), ci = cs.get(c), i = fi.get(f), [v, h] = ver.split('@');
    for (const t of times.split(' ')) {
      let s = +t.slice(0, 2) * 60 + +t.slice(2); if (s < 360) s += 1440;      // 過了午夜的場次算在同一晚
      const x = { id: [DAYS[di].s, C[ci].id, F[i].id, ver, t].join('_'), d: di, c: ci, f: i, v: v ? v.split(',') : [], h: h || '', s, e: F[i].m ? s + F[i].m : 0 };
      S[i][di].push(x); byId[x.id] = x;
    }
  }
  S.forEach(ds => ds.forEach(a => a.sort((p, q) => p.s - q.s)));
  LATE = DAYS.map((_, i) => { const has = new Set(S.flatMap(ds => ds[i].map(x => x.c))); return C.map((_, c) => c).filter(c => !has.has(c)); });   // 那天一部片都沒列的戲院，就是還沒公布
};
const places = () => {
  PLACES = [...COUNTIES.map(c => ({ kind: '縣市', n: c, c, k: [norm(c), norm(c.slice(0, -1))] })),
    ...M.t.map(t => ({ kind: '行政區', n: M.c[t[0]] + t[1], c: M.c[t[0]], la: t[3], ln: t[2], k: [norm(M.c[t[0]] + t[1]), norm(M.c[t[0]].slice(0, -1) + t[1]), norm(t[1])] })),
    ...STATIONS.map(s => ({ kind: '車站', ...s, c: '', k: [norm(s.n), norm(s.n.replace('車站', '火車站'))] })),
    ...C.map(c => ({ kind: '影城', n: c.n, c: c.c, la: c.la, ln: c.ln, k: [norm(c.n), ...(c.n.includes('老虎城') ? ['tigercity威秀'] : [])] }))];
  for (const p of PLACES) p.w = C.filter(c => p.la ? Math.hypot((p.la - c.la) * 110.9, (p.ln - c.ln) * 101.9) < 8 : c.c === p.c).length;   // 同名的地方，戲院多的排前面
};
const restore = kept => { // 位置和留著的場次會記住；日期和時間只記半小時，不然隔天打開會停在舊的日子
  const today = DAYS.findIndex((_, i) => since(i) >= 0 && since(i) < 1440); DEF.d = Math.max(0, today >= 0 ? today : DAYS.findIndex((_, i) => nowMin(i) !== null));
  let old = {}; try { old = JSON.parse(localStorage.getItem(KEY)) || {}; } catch {}
  const soon = Date.now() - old.at < 18e5, day = DAYS.findIndex(d => d.s === old.day);
  st = { ...structuredClone(DEF), loc: old.loc ?? null, sort: old.sort, pins: old.pins, ...(soon ? { d: day < 0 ? DEF.d : day, t: old.t ?? null } : {}), ...(kept || {}) };
  if (!DAYS[st.d]) st.d = DEF.d;
  if (st.t !== null && !(st.t >= D0 && st.t < D1)) st.t = null;
  if (st.loc && !COUNTIES.includes(st.loc.c) && st.loc.la == null) st.loc = null;
  if (!['d', 't'].includes(st.sort)) st.sort = 'd';
};
const start = data => {
  $('#seats').innerHTML = '<i></i>'.repeat(41); [20, 21, 18].forEach(i => $('#seats').children[i].className = 'on');
  $('#tips').innerHTML = [].map(t => `<button type="button" data-tip="${t}">${t}</button>`).join('');
  $('#main').innerHTML = `<div class="frames" id="frs"></div><div class="gone"></div><div class="shade"></div><button type="button" class="ph" id="ph" role="slider" aria-label="想幾點看" aria-valuemin="${D0}" aria-valuemax="${D1 - 60}"><span></span></button>`;
  $('#hrs').innerHTML = Array.from({ length: 11 }, (_, i) => D0 + i * 120).map(m => `<span style="left:${pct(m)}%">${+fmt(m).slice(0, 2)}</span>`).join('');
  drawScene(); fitScene(); drawFrames(); paintSky(1080); wireTime();
  $('#board').textContent = '全台戲院的場次';
  const load = u => fetch(u, { cache: 'no-cache' }).then(r => { if (!r.ok) throw Error(u); return r.json(); });
  Promise.all([load('data.json'), load('map.json')]).then(([d, m]) => {
    parse(d); M = m; places(); drawMap(); restore(data?.st);
    st.pins = (Array.isArray(st.pins) ? st.pins : []).filter(id => byId[id]).slice(0, 4);
    const [when, old] = freshness(); $('#cnt').textContent = old > 2 ? `場次停在 ${when}，可能不是最新的` : `場次更新：${when}`;
    combo($('#q'), $('#sug'), findFilm, (f, q) => { const al = [...f.al, f.en].filter(Boolean), k = norm(q), hit = k && !f.place && !norm(f.t).includes(k) ? al.map(a => [score(k, [norm(a)]), a]).sort((a, b) => b[0] - a[0])[0] : 0; return `<b>${esc(f.t)}</b><span>${f.place ? '在' + esc(f.place.n) : f.n + ' 家戲院'}</span>${hit?.[0] ? `<em>也叫 ${esc(hit[1])}</em>` : ''}`; }, go, { text: '沒有找到上映中的這部片。', guess: guessFilm, say: q => { const p = findPlace(q)[0]; return p && `「${p.n}」是地點。先打片名，再選在哪裡。`; } });
    combo($('#p'), $('#psug'), findPlace, p => `<b>${esc(p.n)}</b><span>${p.kind}</span>`, p => { $('#p').value = ''; $('#p').blur(); setLoc({ n: p.n, c: p.c, ...(p.la != null ? { la: p.la, ln: p.ln } : {}) }); }, { text: '找不到這個地方。打鄉鎮市區試試，例如「永康」「信義區」。' });
    $('#tips').innerHTML = [...F.slice(0, 2).map(f => f.al.find(a => a.length < 5) || f.t.split(/[：:]/)[0]), F[2] && F[2].t.split(/[：:]/)[0] + ' 高雄'].filter(Boolean).map(t => `<button type="button" data-tip="${esc(t)}">${esc(t)}</button>`).join('');
    $('#map').addEventListener('click', tapMap);
    if (navigator.geolocation && (document.featurePolicy ? document.featurePolicy.allowsFeature('geolocation') : self === top)) $('#geo').hidden = false;
    addEventListener('hashchange', route); route();
  }).catch(() => { $('#wall').innerHTML = '<p class="load">場次沒有載入成功。重新整理一次試試。</p>'; });
  let rs, lastW = innerWidth; addEventListener('resize', () => { clearTimeout(rs); rs = setTimeout(() => { if (innerWidth === lastW || !M) return; lastW = innerWidth; fitScene(); setBoard(F[fm] || null); place(); if (fm >= 0 && $('#notes').hidden) { drawHall(); markMap(true); } }, 140); });
  setInterval(() => { if (fm >= 0 && nowMin(st.d) !== null && $('#notes').hidden && !dlg.open && !document.activeElement.closest?.('.hs,form,#main')) { drawBand(); retime(); } }, 60000);
};
const hot = window.claude?.hot;
hot?.snapshot?.(() => ({ st }));
hot?.ready ? hot.ready(start) : start(hot?.data ?? {});
}
