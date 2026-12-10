/* Token stamp: a round, framed token made from a character's portrait, here on the table (no more token-stamp sites).
 *  - V.stampTokenFor(ch): opens the stamp: drag the picture to frame the face, the wheel or slider to zoom, pick a
 *    frame. "Use" saves a 512 px PNG as the character's token (ch.token) and swaps it onto their tokens.
 *  - V.charTokenImg(ch): the picture for a new token of this character: its token, or (once, quietly) one stamped
 *    from its portrait with a first guess at the framing, or the portrait itself if that can't be done.
 * The portrait (ch.avatar) is left as it is: the journal, sheets and handouts keep using it. */
'use strict';
(function () {
  const { h, state } = V;
  const OUT = 512;
  // a frame is a style (how the band round the picture is made) in a material (its colours): dark, light, mid,
  // light, dark — a metal's sheen. 'none': the bare picture, round.
  const MATERIALS = [
    ['gold', 'Gold', ['#5a3f12', '#f6d98a', '#a9792c', '#fbe7a8', '#6b4a16']],
    ['silver', 'Silver', ['#3c4148', '#f2f4f7', '#8d949d', '#ffffff', '#4a5058']],
    ['bronze', 'Bronze', ['#4a2410', '#e8a46a', '#8c4e24', '#f3c08f', '#552a12']],
    ['copper', 'Copper', ['#4d1d0e', '#f0a07a', '#a8502c', '#ffc6a5', '#5c2410']],
    ['iron', 'Iron', ['#101214', '#6d737a', '#2b2f34', '#8b9198', '#15171a']],
    ['steel', 'Blued steel', ['#0e1622', '#8fb2d6', '#30465f', '#c3d9ef', '#111a26']],
    ['obsidian', 'Obsidian', ['#050507', '#4a4a58', '#141418', '#6e6e80', '#08080a']],
    ['wood', 'Wood', ['#2b170a', '#a8733f', '#5e3a1b', '#c58e55', '#331c0c']],
    ['bone', 'Bone', ['#5c5440', '#f3ead2', '#bdb08c', '#fffaf0', '#6a604a']],
    ['jade', 'Jade', ['#0d3324', '#8fe0b6', '#2f8a62', '#c2f5da', '#103a2a']],
    ['crimson', 'Crimson lacquer', ['#3a0508', '#f07a80', '#a5121c', '#ffb0b4', '#45070b']],
    ['azure', 'Azure lacquer', ['#071a3a', '#7ab4f0', '#1450a5', '#b0d6ff', '#0a2045']],
    ['violet', 'Amethyst', ['#250a3a', '#c99af0', '#6a24a5', '#e6c8ff', '#2c0c45']]
  ];
  const STYLES = [['ring', 'Plain band'], ['double', 'Double band'], ['studded', 'Studded'], ['rope', 'Rope'], ['laurel', 'Laurel'],
    ['gems', 'Set with gems'], ['thorns', 'Thorns'], ['runes', 'Runes'], ['cog', 'Cogwheel'], ['none', 'No frame']];
  // older tokens' frame names were materials alone: a plain band of it
  const parseFrame = f => { if (!f || f === 'none') return { style: 'none', mat: 'gold' }; const [a, b] = String(f).split(':'); return b ? { style: a, mat: b } : { style: 'ring', mat: a }; };
  const BAND = { ring: 0.07, double: 0.085, studded: 0.085, rope: 0.08, laurel: 0.11, gems: 0.08, thorns: 0.11, runes: 0.09, cog: 0.11 };
  const lastFrame = () => { try { return localStorage.getItem('vtt-stamp-frame') || 'ring:gold'; } catch (e) { return 'ring:gold'; } };
  const keepFrame = f => { try { localStorage.setItem('vtt-stamp-frame', f); } catch (e) { /* not kept */ } };
  const loadImg = src => new Promise((res, rej) => {
    const im = new Image(); im.crossOrigin = 'anonymous';
    im.onload = () => res(im); im.onerror = () => rej(new Error('That picture could not be loaded'));
    im.src = src;
  });
  // the first guess: the circle covers the picture's short side; on a tall picture it sits high, where faces usually are
  const guess = im => ({ zoom: 1, cx: 0.5, cy: im.naturalHeight > im.naturalWidth * 1.1 ? 0.36 : 0.5 });
  // a metal's sheen across the band
  function sheen(g, S, c) { const gr = g.createLinearGradient(0, 0, S, S); gr.addColorStop(0, c[1]); gr.addColorStop(0.3, c[2]); gr.addColorStop(0.5, c[3]); gr.addColorStop(0.75, c[2]); gr.addColorStop(1, c[4]); return gr; }
  // draw the token onto a canvas context of size S. v = { zoom, cx, cy } (centre as a fraction of the picture); bg: behind it
  function paint(g, im, v, frame, S, bg) {
    const F = parseFrame(frame), mat = (MATERIALS.find(m => m[0] === F.mat) || MATERIALS[0])[2];
    const W = im.naturalWidth, H = im.naturalHeight, r = S / 2;
    const fw = F.style === 'none' ? 0 : S * (BAND[F.style] || 0.07);   // the band's width
    const inner = r - fw * (F.style === 'laurel' || F.style === 'thorns' || F.style === 'cog' ? 0.62 : 0.5);   // the picture's edge
    const base = S / Math.min(W, H) * v.zoom;               // picture px → canvas px
    g.clearRect(0, 0, S, S);
    g.save(); g.beginPath(); g.arc(r, r, Math.max(4, inner), 0, Math.PI * 2); g.clip();
    g.fillStyle = bg || '#222'; g.fillRect(0, 0, S, S);
    g.drawImage(im, r - v.cx * W * base, r - v.cy * H * base, W * base, H * base);
    // a soft shadow inside the frame, so the picture sits in it
    if (fw) { const sh = g.createRadialGradient(r, r, inner * 0.78, r, r, inner); sh.addColorStop(0, 'rgba(0,0,0,0)'); sh.addColorStop(1, 'rgba(0,0,0,.38)'); g.fillStyle = sh; g.fillRect(0, 0, S, S); }
    g.restore();
    if (!fw) return;
    const metal = sheen(g, S, mat), dark = mat[0], lw = Math.max(1, S * 0.008);
    const band = (rad, w) => { g.lineWidth = w; g.strokeStyle = metal; g.beginPath(); g.arc(r, r, rad, 0, Math.PI * 2); g.stroke();
      g.lineWidth = lw; g.strokeStyle = dark; g.beginPath(); g.arc(r, r, rad + w / 2 - lw / 2, 0, Math.PI * 2); g.stroke(); g.beginPath(); g.arc(r, r, rad - w / 2 + lw / 2, 0, Math.PI * 2); g.stroke(); };
    const around = (n, fn, from) => { for (let i = 0; i < n; i++) { const a = (from || -Math.PI / 2) + i * Math.PI * 2 / n; fn(a, r + Math.cos(a) * 0, r + Math.sin(a) * 0); } };
    const at = (a, rad) => [r + Math.cos(a) * rad, r + Math.sin(a) * rad];
    switch (F.style) {
      case 'ring': band(r - fw / 2, fw); break;
      case 'double': band(r - fw * 0.22, fw * 0.4); band(r - fw * 0.78, fw * 0.3); break;
      case 'studded': {
        band(r - fw / 2, fw);
        around(16, a => { const [x, y] = at(a, r - fw / 2); const rr = fw * 0.26, gr = g.createRadialGradient(x - rr * 0.35, y - rr * 0.35, rr * 0.1, x, y, rr);
          gr.addColorStop(0, mat[3]); gr.addColorStop(0.6, mat[2]); gr.addColorStop(1, mat[0]); g.fillStyle = gr; g.beginPath(); g.arc(x, y, rr, 0, Math.PI * 2); g.fill(); g.lineWidth = lw * 0.8; g.strokeStyle = dark; g.stroke(); });
        break;
      }
      case 'rope': {
        band(r - fw / 2, fw);
        const n = 40, rad = r - fw / 2;
        g.lineCap = 'round';
        for (let i = 0; i < n; i++) {
          const a0 = i * Math.PI * 2 / n, a1 = a0 + Math.PI * 2 / n * 0.85, [x0, y0] = at(a0, rad + fw * 0.36), [x1, y1] = at(a1, rad - fw * 0.36);
          g.lineWidth = fw * 0.22; g.strokeStyle = dark; g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke();
          g.lineWidth = fw * 0.1; g.strokeStyle = mat[3]; g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke();
        }
        g.lineCap = 'butt';
        break;
      }
      case 'laurel': {
        band(r - fw * 0.62, fw * 0.24);
        const leaf = (a, side) => {   // a leaf leaning along the band, outward or inward
          const [x, y] = at(a, r - fw * (side > 0 ? 0.33 : 0.88)), rot = a + Math.PI / 2 + side * 0.55;
          g.save(); g.translate(x, y); g.rotate(rot);
          g.fillStyle = metal; g.strokeStyle = dark; g.lineWidth = lw;
          g.beginPath(); g.ellipse(0, 0, fw * 0.3, fw * 0.12, 0, 0, Math.PI * 2); g.fill(); g.stroke();
          g.beginPath(); g.moveTo(-fw * 0.26, 0); g.lineTo(fw * 0.26, 0); g.stroke();
          g.restore();
        };
        for (let i = 0; i < 13; i++) { const t = i / 13; for (const sgn of [1, -1]) { const a = Math.PI / 2 + sgn * (0.25 + t * (Math.PI - 0.45)); leaf(a, 1); leaf(a + sgn * 0.12, -1); } }
        // the knot at the bottom
        const [bx, by] = at(Math.PI / 2, r - fw * 0.55); g.fillStyle = metal; g.strokeStyle = dark; g.lineWidth = lw;
        g.beginPath(); g.ellipse(bx, by, fw * 0.32, fw * 0.22, 0, 0, Math.PI * 2); g.fill(); g.stroke();
        break;
      }
      case 'gems': {
        band(r - fw / 2, fw);
        const gemC = F.mat === 'crimson' || F.mat === 'jade' ? ['#d8f0ff', '#5aa0d8', '#1c4f80'] : ['#ffd0d4', '#d0303c', '#6a0a12'];
        around(4, a => { const [x, y] = at(a, r - fw / 2), k = fw * 0.62;
          g.save(); g.translate(x, y); g.rotate(a + Math.PI / 4);
          g.fillStyle = metal; g.strokeStyle = dark; g.lineWidth = lw; g.beginPath(); g.rect(-k * 0.62, -k * 0.62, k * 1.24, k * 1.24); g.fill(); g.stroke();
          const gr = g.createRadialGradient(-k * 0.2, -k * 0.2, k * 0.05, 0, 0, k * 0.5); gr.addColorStop(0, gemC[0]); gr.addColorStop(0.5, gemC[1]); gr.addColorStop(1, gemC[2]);
          g.fillStyle = gr; g.beginPath(); g.rect(-k * 0.4, -k * 0.4, k * 0.8, k * 0.8); g.fill(); g.stroke(); g.restore(); });
        break;
      }
      case 'thorns': {
        band(r - fw * 0.66, fw * 0.3);
        around(22, a => { const [x0, y0] = at(a - 0.07, r - fw * 0.55), [x1, y1] = at(a + 0.07, r - fw * 0.55), [tx, ty] = at(a + 0.05, r - 1);
          g.fillStyle = metal; g.strokeStyle = dark; g.lineWidth = lw; g.beginPath(); g.moveTo(x0, y0); g.lineTo(tx, ty); g.lineTo(x1, y1); g.closePath(); g.fill(); g.stroke(); });
        break;
      }
      case 'runes': {
        band(r - fw / 2, fw);
        g.strokeStyle = dark; g.lineWidth = Math.max(1, fw * 0.1); g.lineCap = 'round';
        around(24, (a) => { const i = Math.round((a + Math.PI / 2) / (Math.PI * 2 / 24));
          const [x0, y0] = at(a, r - fw * 0.28), [x1, y1] = at(a, r - fw * 0.72), [xm, ym] = at(a + 0.05, r - fw / 2);
          g.beginPath(); if (i % 3 === 0) { g.moveTo(x0, y0); g.lineTo(x1, y1); g.moveTo(xm, ym); g.lineTo(...at(a - 0.04, r - fw * 0.3)); }
          else if (i % 3 === 1) { g.moveTo(x0, y0); g.lineTo(xm, ym); g.lineTo(x1, y1); } else { g.arc(xm, ym, fw * 0.08, 0, Math.PI * 2); }
          g.stroke(); });
        g.lineCap = 'butt';
        break;
      }
      case 'cog': {
        around(18, a => { const k = 0.075; const p = [at(a - k, r - fw * 0.6), at(a - k * 0.7, r - 1), at(a + k * 0.7, r - 1), at(a + k, r - fw * 0.6)];
          g.fillStyle = metal; g.strokeStyle = dark; g.lineWidth = lw; g.beginPath(); g.moveTo(...p[0]); for (const q of p.slice(1)) g.lineTo(...q); g.closePath(); g.fill(); g.stroke(); });
        band(r - fw * 0.66, fw * 0.36);
        break;
      }
      default: band(r - fw / 2, fw);
    }
  }
  const toBlob = cv => new Promise((res, rej) => cv.toBlob(b => b ? res(b) : rej(new Error('The token could not be made')), 'image/png'));
  async function render(im, v, frame, name, bg) {
    const cv = document.createElement('canvas'); cv.width = cv.height = OUT;
    paint(cv.getContext('2d'), im, v, frame, OUT, bg);
    const blob = await toBlob(cv);   // throws on a picture from another site that won't allow it (a "tainted" canvas)
    return V.upload(new File([blob], (name || 'token').replace(/[^\w-]+/g, '_').slice(0, 40) + '-token.png', { type: 'image/png' }));
  }
  // save it as the character's token, and put it on their tokens that still show the old picture
  async function useToken(ch, url) {
    const old = new Set([ch.token, ch.avatar, null, undefined, ''].filter(x => x !== undefined));
    await V.op({ t: 'char.update', id: ch.id, patch: { token: url } });
    const sc = state.scene; if (!sc) return;
    const ops = [...sc.tokens.values()].filter(t => t.sheet === ch.id && (old.has(t.img) || !t.img))
      .map(t => ({ t: 'token.update', scene: sc.id, id: t.id, patch: { img: url } }));
    if (ops.length) await V.op({ t: 'batch', ops }).catch(() => {});
  }

  V.charTokenImg = async function (ch) {
    if (!ch) return null;
    if (ch.token) return ch.token;
    if (!ch.avatar) return null;
    const mine = V.isGM() || (ch.owners || []).includes(state.me.id);
    if (!mine) return ch.avatar;
    try {
      const im = await loadImg(ch.avatar);
      const url = await render(im, guess(im), lastFrame(), ch.name);
      await V.op({ t: 'char.update', id: ch.id, patch: { token: url } });
      return url;
    } catch (e) { return ch.avatar; }
  };

  // the same stamp for one token on the table (its settings: right-click › Token settings): a picture to frame,
  // and what to do with the finished token
  V.stampTokenImage = function (src, name, use, done) {
    return V.stampTokenFor({ id: null, name: name || 'the token', avatar: src }, done, use);
  };
  V.stampTokenFor = async function (ch, done, useOwn) {
    const src = ch.avatar || ch.token;
    if (!src) return V.toast('Add a picture first: the token is made from it.', true);
    let im;
    try { im = await loadImg(src); } catch (e) { return V.toast(e.message, true); }
    const v = guess(im); let frame = lastFrame(), bg = '#222222';
    const S = 300, cv = h('canvas', { width: S * 2, height: S * 2, class: 'stampcv', title: 'Drag to move the picture, scroll to zoom' });
    const g = cv.getContext('2d');
    const draw = () => paint(g, im, v, frame, S * 2, bg);
    const zoom = h('input', { type: 'range', min: 1, max: 5, step: 0.01, value: 1, oninput: e => { v.zoom = +e.target.value; draw(); drawFrames(); } });
    const frames = h('div', { class: 'stampframes' }), mats = h('div', { class: 'stampmats' });
    const mini = (fr, title, on, pick) => { const c = h('canvas', { width: 96, height: 96, class: 'stampfr' + (on ? ' on' : ''), title, onclick: pick }); paint(c.getContext('2d'), im, v, fr, 96, bg); return c; };
    const drawFrames = () => {
      const F = parseFrame(frame);
      frames.replaceChildren(...STYLES.map(([st, name]) => mini(st === 'none' ? 'none' : st + ':' + F.mat, name, F.style === st, () => { frame = st === 'none' ? 'none' : st + ':' + F.mat; drawFrames(); draw(); })));
      mats.replaceChildren(...MATERIALS.map(([id, name, c]) => h('button', { class: 'stampmat' + (id === F.mat && F.style !== 'none' ? ' on' : ''), title: name,
        style: `background: linear-gradient(135deg, ${c[1]}, ${c[2]} 45%, ${c[3]} 60%, ${c[4]})`, onclick: () => { frame = (F.style === 'none' ? 'ring' : F.style) + ':' + id; drawFrames(); draw(); } })));
    };
    drawFrames();
    const bgIn = h('input', { type: 'color', value: bg, title: 'Behind the picture (where it doesn’t reach, or shows through)', oninput: e => { bg = e.target.value; draw(); drawFrames(); } });
    // drag to pan: canvas px → picture fraction
    cv.addEventListener('pointerdown', e => {
      cv.setPointerCapture(e.pointerId);
      const sx = e.clientX, sy = e.clientY, ox = v.cx, oy = v.cy;
      const per = (S / Math.min(im.naturalWidth, im.naturalHeight)) * v.zoom;   // screen px per picture px
      const move = ev => { v.cx = ox - (ev.clientX - sx) / per / im.naturalWidth; v.cy = oy - (ev.clientY - sy) / per / im.naturalHeight; draw(); };
      const up = () => { cv.removeEventListener('pointermove', move); cv.removeEventListener('pointerup', up); };
      cv.addEventListener('pointermove', move); cv.addEventListener('pointerup', up);
    });
    cv.addEventListener('wheel', e => { e.preventDefault(); v.zoom = V.clamp(v.zoom * (e.deltaY < 0 ? 1.08 : 1 / 1.08), 1, 5); zoom.value = v.zoom; draw(); }, { passive: false });
    const modal = $m(); const close = () => { modal.hidden = true; modal.replaceChildren(); };
    const useBtn = h('button', { class: 'btn primary', onclick: async () => {
      useBtn.disabled = true; useBtn.textContent = 'Saving…';
      try { const url = await render(im, v, frame, ch.name, bg); keepFrame(frame); if (useOwn) await useOwn(url); else await useToken(ch, url); close(); V.toast(`${ch.name}’s token is ready.`); if (done) done(url); }
      catch (e) { useBtn.disabled = false; useBtn.textContent = 'Use this token'; V.toast(/tainted|insecure/i.test(e.message) ? 'That picture is on another site that doesn’t allow this. Upload the picture here first (Change, in the character’s settings).' : e.message, true); }
    } }, 'Use this token');
    modal.replaceChildren(h('div', { class: 'dialog stampdlg' },
      h('div', { class: 'dh' }, h('h2', null, `Token for ${ch.name}`), h('button', { onclick: close }, '×')),
      h('div', { class: 'db' },
        h('p', { class: 'muted small' }, 'Drag the picture to put the face in the circle; scroll or use the slider to zoom. The portrait itself stays as it is.'),
        h('div', { class: 'stampwrap' }, cv),
        h('label', null, 'Zoom'), zoom,
        h('label', null, 'Frame'), frames,
        h('label', null, 'Made of'), mats,
        h('div', { class: 'row', style: 'margin-top:8px;align-items:center;gap:8px' }, h('span', { class: 'muted small' }, 'Behind the picture'), bgIn)),
      h('div', { class: 'df' },
        ch.token && !useOwn ? h('button', { class: 'btn', title: 'Go back to using the portrait for tokens', onclick: async () => { await V.op({ t: 'char.update', id: ch.id, patch: { token: null } }); close(); if (done) done(null); } }, 'Use the portrait instead') : null,
        h('div', { class: 'grow' }), h('button', { class: 'btn', onclick: close }, 'Cancel'), useBtn)));
    modal.hidden = false;
    draw();
  };
  function $m() { return document.getElementById('modal'); }
})();
