/* Skill trees: a character's progression as a grid, a row for each level and a column for each branch (a class's own
 * features, each of its subclasses, a game's talents…), for any game. The GM makes them (the builder; for D&D 5e, "Make
 * from a class" lays out a class and every subclass the Features side has: the SRD's, or a book's); a character's owner
 * picks from them, and nothing changes until they press Apply changes: then the features go on the sheet.
 *  - rows above the character's level are locked (their level in the tree's class, for a 5e class's tree);
 *  - a node can need others first (the lines between them);
 *  - a group of nodes is "choose one" (or two…): a subclass, a path;
 *  - a node can hold options to pick from as the levels come (a fighting style, maneuvers, invocations);
 *  - "comes with the level" nodes are picked for you when the level arrives (you can still say no);
 *  - the GM can take anything, and anyone can still drag any card onto a sheet from the side panels.
 * V.openTrees() the campaign's trees · V.openTreeBuilder(tree) · V.openCharTree(charId, treeId) a character's own ·
 * V.treePicker(o) the board inside the level-up wizard · V.treeFromClass(cls, ed) · V.treesFor(ch).
 * The server checks and applies the picks (the tree.* ops in server/server.js). */
'use strict';
(function () {
const { $, h, state, on } = V;
const clone = o => JSON.parse(JSON.stringify(o));
const trees = () => (state.camp && state.camp.trees) || [];
const treeOf = id => trees().find(t => t.id === id) || null;
const charOf = id => ((state.camp && state.camp.characters) || []).find(c => c.id === id) || null;
const norm = s => String(s || '').trim().toLowerCase();
const uid = p => p + Math.random().toString(36).slice(2, 10);
const CW = 124, RH = 76, LEFT = 70, TOP = 30;   // a column, a row, the levels down the side, the branches along the top
const modal = () => $('#modal');
const close = () => { modal().hidden = true; modal().replaceChildren(); };
const sheets = () => (state.camp && state.camp.sheets) || {};
const modeOf = ch => ((sheets()[ch && ch.sheet] || {}).mode) || '';
const SYSTEMS = () => [['', 'Any game']].concat([...new Set(Object.values(sheets()).map(s => s.mode).filter(Boolean))].map(m => [m, m === '5e' ? 'D&D 5e' : V.system(m).name || m.toUpperCase()]));

// ───────── reading a tree ─────────
// a character's level for a tree: their level in its class (a 5e class's tree), else their level
const levelFor = (t, ch) => { const L = (ch && ch.levels) || { total: 0, classes: {} }; return t.system === '5e' && t.cls ? (L.classes[norm(t.cls)] || 0) : (L.total || 0); };
// how many of a group (or of a node's options) at a level: the table if there is one, else the one number
const pickAt = (pick, at, lv) => { if (!at || !at.length) return pick || 1; let k = 0; for (const [l, n] of at) if (lv >= l) k = n; return k; };
const groupOf = (t, n) => n.group ? t.groups.find(g => g.id === n.group) || null : null;
const optKey = (n, o) => n.id + ':' + o;
// the trees a character can use: their game's (or any game's), and for 5e only their own classes' (or, with a class
// they're taking: that one too)
V.treesFor = (ch, extraCls) => trees().filter(t => (!t.system || t.system === modeOf(ch))
  && (!t.cls || t.system !== '5e' || (ch && ch.levels && ch.levels.classes[norm(t.cls)] != null) || norm(t.cls) === norm(extraCls)));

// ───────── the board: rows of levels, columns of branches, the nodes and the lines between them ─────────
// o: { mode: 'build' | 'pick', lv, owned: Set, pend: Map(id → 1 | -1), sel, focus: a level to light,
//      onNode(n, e), onCell(x, level, e), onDrop(x, level, e), onMove(n, x, level), onNeed(n) }
function board(t, o) {
  const W = LEFT + t.cols * CW + 20, H = TOP + t.levels * RH + 10;
  const box = h('div', { class: 'tvb' + (o.mode === 'build' ? ' build' : ''), style: `width:${W}px;height:${H}px` });
  const cell = e => { const r = box.getBoundingClientRect(); return [Math.floor((e.clientX - r.left - LEFT) / CW), Math.floor((e.clientY - r.top - TOP) / RH) + 1]; };
  for (let l = 1; l <= t.levels; l++) box.append(h('div', { class: 'tvrow' + (o.lv != null && l <= o.lv ? ' open' : '') + (o.focus === l ? ' focus' : ''), style: `top:${TOP + (l - 1) * RH}px;height:${RH}px` },
    h('span', { class: 'tvlv' }, o.mode === 'pick' && o.lv != null && l > o.lv ? [V.ib ? lockIc() : null, ' ', String(l)] : 'Level ' + l)));
  // the branches' headings stay in sight as the levels scroll by
  const br = t.branches.slice().sort((a, b) => a.col - b.col), hdr = h('div', { class: 'tvhdr', style: `width:${W}px;height:${TOP}px` });
  br.forEach((b, i) => hdr.append(h('div', { class: 'tvbr', style: `left:${LEFT + b.col * CW}px;width:${((br[i + 1] ? br[i + 1].col : t.cols) - b.col) * CW - 6}px`, title: b.name,
    ondblclick: o.mode === 'build' && o.onBranch ? () => o.onBranch(b) : null }, b.name)));
  box.prepend(hdr);
  // the lines: from what a node needs down to it
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('class', 'tvlinks'); svg.setAttribute('width', W); svg.setAttribute('height', H);
  const at = n => [LEFT + n.x * CW + CW / 2, TOP + (n.level - 1) * RH + 30];
  const byId = new Map(t.nodes.map(n => [n.id, n]));
  for (const n of t.nodes) for (const id of n.needs) {
    const m = byId.get(id); if (!m) continue;
    const [x1, y1] = at(m), [x2, y2] = at(n), p = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    const my = (y1 + y2) / 2;
    p.setAttribute('d', x1 === x2 ? `M${x1} ${y1 + 22}L${x2} ${y2 - 22}` : `M${x1} ${y1 + 22}C${x1} ${my} ${x2} ${my} ${x2} ${y2 - 22}`);
    p.setAttribute('class', 'tvln' + (o.owned && o.owned.has(m.id) && (o.owned.has(n.id) || o.pend && o.pend.get(n.id) === 1) ? ' on' : '') + (o.sel === n.id || o.sel === m.id ? ' sel' : ''));
    svg.append(p);
  }
  box.append(svg);
  for (const n of t.nodes) box.append(nodeEl(t, n, o, at(n)));
  if (o.mode === 'build') {
    box.addEventListener('dblclick', e => { if (e.target.closest('.tvn, .tvbr')) return; const [x, l] = cell(e); if (x >= 0 && l >= 1 && o.onCell) o.onCell(x, l, e); });
    box.addEventListener('dragover', e => { if (o.onDrop) { e.preventDefault(); e.dataTransfer.dropEffect = 'copy'; } });
    box.addEventListener('drop', e => { if (!o.onDrop) return; e.preventDefault(); const [x, l] = cell(e); o.onDrop(Math.max(0, x), Math.max(1, l), e); });
  }
  box.cell = cell;
  return box;
}
function lockIc() { const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('class', 'tvlock'); s.innerHTML = '<rect x="5.5" y="10.5" width="13" height="10" rx="1.5"/><path d="M8.5 10.5V7.5a3.5 3.5 0 0 1 7 0v3"/>'; return s; }
const PAL = { subclass: 'r-very-rare', spell: null, note: 'paper', feature: 'r-rare' };
function nodePic(n) {
  if (n.kind === 'spell' && n.card && n.card.spell && V.itemPic) return V.itemPic(n.card.spell);
  const ic = n.icon && V.hasGameIcon && V.hasGameIcon(n.icon) ? n.icon : n.kind === 'subclass' ? 'crown' : n.kind === 'note' ? 'scroll-unfurled' : 'sparkles';
  return V.gameIcon ? V.gameIcon(V.hasGameIcon(ic) ? ic : 'sparkles', PAL[n.kind] || 'r-rare', 'iart gi') : h('span');
}
// a node's state for a character: own, add, del, open, lvl (above their level), need (wants another first), full (its group's taken)
function stateOf(t, n, o) {
  if (o.mode !== 'pick') return '';
  const p = o.pend && o.pend.get(n.id);
  if (p === 1) return 'add';
  if (p === -1) return 'del';
  if (o.owned.has(n.id)) return 'own';
  if (o.lv != null && n.level > o.lv) return 'lvl';
  const has = id => o.pend && o.pend.get(id) === 1 || (o.owned.has(id) && !(o.pend && o.pend.get(id) === -1));
  if (n.needs.some(id => !has(id))) return 'need';
  const g = groupOf(t, n);
  if (g && t.nodes.filter(m => m.group === g.id && has(m.id)).length >= pickAt(g.pick, g.at, o.lv)) return 'full';
  return 'open';
}
function nodeEl(t, n, o, [cx, cy]) {
  const st = stateOf(t, n, o), g = groupOf(t, n);
  const optN = o.mode === 'pick' && n.options && n.options.length ? n.options.filter(x => o.owned.has(optKey(n, x.name)) || (o.pend && o.pend.get(optKey(n, x.name)) === 1)).length : 0;
  const optWant = o.mode === 'pick' && n.options && n.options.length && (st === 'own' || st === 'add') ? pickAt(n.pick, n.pickAt, o.lv) : 0;
  const tip = [n.name, `Level ${n.level}`, g ? `${g.name}: choose ${pickAt(g.pick, g.at, 20)}` : '', n.auto ? 'Comes with the level' : '',
    st === 'lvl' ? `Opens at level ${n.level}` : st === 'need' ? 'Needs ' + n.needs.map(id => (t.nodes.find(m => m.id === id) || {}).name).filter(Boolean).join(' and ') + ' first' : st === 'full' ? `${g ? g.name : 'This group'}: taken` : ''].filter(Boolean).join(' · ');
  const el = h('div', { class: `tvn ${st} k-${n.kind}` + (o.sel === n.id ? ' sel' : '') + (n.auto ? ' auto' : '') + (g ? ' grp' : ''), style: `left:${cx - CW / 2}px;top:${cy - 26}px;width:${CW}px`, title: tip, 'data-id': n.id },
    h('button', { class: 'tvdot', type: 'button', onclick: e => o.onNode && o.onNode(n, e) }, nodePic(n),
      st === 'add' ? h('i', { class: 'tvbadge add' }, '+') : st === 'del' ? h('i', { class: 'tvbadge del' }, '−') : st === 'lvl' ? h('i', { class: 'tvbadge lk' }, lockIc()) : null,
      optWant ? h('i', { class: 'tvbadge opt' + (optN < optWant ? ' want' : '') }, `${optN}/${optWant}`) : null),
    h('span', { class: 'tvname' }, n.name));
  if (o.mode === 'build') {
    // drag to move it (to an empty cell)
    el.querySelector('.tvdot').addEventListener('pointerdown', e => {
      if (e.button !== 0) return;
      const box = el.parentNode, sx = e.clientX, sy = e.clientY, l0 = parseFloat(el.style.left), t0 = parseFloat(el.style.top);
      let moved = false;
      const mv = ev => {
        if (!moved && Math.hypot(ev.clientX - sx, ev.clientY - sy) < 5) return;
        moved = true; el.classList.add('drag');
        el.style.left = (l0 + ev.clientX - sx) + 'px'; el.style.top = (t0 + ev.clientY - sy) + 'px';
      };
      const up = ev => {
        window.removeEventListener('pointermove', mv); window.removeEventListener('pointerup', up);
        if (!moved) return;
        el.classList.remove('drag');
        const [x, l] = box.cell(ev);
        if (o.onMove) o.onMove(n, Math.max(0, x), Math.max(1, l));
        el.dataset.moved = '1'; setTimeout(() => { delete el.dataset.moved; }, 50);
      };
      window.addEventListener('pointermove', mv); window.addEventListener('pointerup', up);
    });
    el.querySelector('.tvdot').addEventListener('click', e => { if (el.dataset.moved) e.stopImmediatePropagation(); }, true);
  }
  return el;
}

// ───────── the campaign's trees (the GM's list) ─────────
// the characters of yours that can use a tree (the GM: the players' characters that can)
const mineFor = t => ((state.camp && state.camp.characters) || []).filter(ch => ch.canEdit && !ch.archived && (!V.isGM() || (ch.owners || []).length) && !/\bCR\b/.test(ch.summary || '')
  && V.treesFor(ch).includes(t)).slice(0, 4);
V.openTrees = function () {
  const gm = V.isGM();
  const draw = () => {
    const list = trees();
    modal().replaceChildren(h('div', { class: 'dialog tvlistdlg' },
      h('div', { class: 'dh' }, h('h2', null, 'Skill trees'), h('button', { onclick: close }, '×')),
      h('div', { class: 'db' },
        h('p', { class: 'muted small' }, 'A character’s progression as a tree: a row for each level, a column for each branch (a class’s own features, each subclass, any game’s talents). Players pick from them on their sheet (Skill tree) or when they level up; nothing changes until they press Apply changes.'),
        list.length ? h('div', { class: 'tvlist' }, ...list.map(t => h('div', { class: 'tvitem' },
          h('span', { class: 'tvitic' }, V.gameIcon ? V.gameIcon(t.nodes.find(n => n.icon) ? t.nodes.find(n => n.icon).icon : 'sparkles', 'r-rare') : null),
          h('span', { class: 'tvitnm' }, h('b', null, t.name), h('span', { class: 'muted small' }, [t.system === '5e' ? 'D&D 5e' : t.system ? t.system.toUpperCase() : 'Any game', t.cls, t.edition ? t.edition + ' rules' : '',
            `${t.nodes.length} nodes`, t.branches.length > 1 ? `${t.branches.length} branches` : ''].filter(Boolean).join(' · '))),
          ...mineFor(t).map(ch => h('button', { class: 'btn sm', title: `${ch.name}’s progress on it`, onclick: () => V.openCharTree(ch.id, t.id) }, ch.name)),
          gm ? V.ib('gear', 'Change', { class: 'btn sm', onclick: () => V.openTreeBuilder(t) }) : null,
          gm ? V.ib('trash', null, { class: 'btn sm', title: 'Delete this tree (Ctrl+Z puts it back)', onclick: () => { if (confirm(`Delete “${t.name}”? Characters keep what they took from it.`)) V.op({ t: 'tree.delete', id: t.id }).then(draw).catch(() => {}); } }) : null)))
          : V.emptyState ? V.emptyState({ icon: 'tree-branch', title: 'No skill trees yet', text: gm ? 'Make one from a D&D class (every subclass the Features side has), or start from nothing for any game.' : 'The GM hasn’t made any yet.' }) : null),
      gm ? h('div', { class: 'df' },
        V.ib('plus', 'New tree', { class: 'btn', onclick: () => V.openTreeBuilder(null) }),
        h('div', { class: 'grow' }),
        state.camp.mode === '5e' || Object.values(sheets()).some(s => s.mode === '5e') ? V.ib('tree', 'Make from a class…', { class: 'btn', onclick: () => fromClassDialog(draw) }) : null) : null));
    modal().hidden = false;
  };
  draw();
  const off = () => { if (!modal().hidden && modal().querySelector('.tvlistdlg')) draw(); };
  on('meta', off);
};
function fromClassDialog(after) {
  V.loadFeatures().then(() => {
    let ed = V.edition ? V.edition() : '2014';
    const classesOf = e => [...new Set(V.allFeatures(e).filter(f => f.kind === 'class' && f.cls).map(f => f.cls))].sort();
    const body = h('div', { class: 'db' }), go = h('button', { class: 'btn primary' }, 'Make them');
    const draw = () => {
      const cls = classesOf(ed), have = new Set(trees().filter(t => t.system === '5e' && t.edition === ed).map(t => norm(t.cls)));
      const ticks = cls.map(c => h('label', { class: 'tvtick' }, h('input', { type: 'checkbox', value: c, checked: !have.has(norm(c)) || null }), ' ', c,
        have.has(norm(c)) ? h('span', { class: 'muted small' }, ' (made already: another copy)') : null,
        h('span', { class: 'muted small' }, ` · ${[...new Set(V.allFeatures(ed).filter(f => f.kind === 'class' && f.cls === c && f.sub).map(f => f.sub))].length} subclasses`)));
      body.replaceChildren(h('label', null, 'Rules'), h('div', { class: 'seg' }, ...['2014', '2024'].map(k => h('button', { class: ed === k ? 'on' : null, onclick: () => { ed = k; draw(); } }, k + ' rules'))),
        h('p', { class: 'muted small' }, 'Each class’s features down the levels, then a branch for every subclass the Features side has (the SRD’s, and any book you’ve brought in), with its choices (a fighting style, maneuvers…) to pick from.'),
        h('div', { class: 'tvticks' }, ...ticks));
      go.onclick = async () => {
        const pick = [...body.querySelectorAll('input[type=checkbox]:checked')].map(x => x.value); if (!pick.length) return;
        go.disabled = true;
        try { for (const c of pick) await V.op({ t: 'tree.set', tree: V.treeFromClass(c, ed) }); V.toast(`${pick.length} skill tree${pick.length === 1 ? '' : 's'} made`); close(); V.openTrees(); }
        catch (e) { V.toast(e.message, true); go.disabled = false; }
      };
    };
    draw();
    modal().replaceChildren(h('div', { class: 'dialog' }, h('div', { class: 'dh' }, h('h2', null, 'Make trees from classes'), h('button', { onclick: () => { close(); if (after) V.openTrees(); } }, '×')),
      body, h('div', { class: 'df' }, h('div', { class: 'grow' }), go)));
    modal().hidden = false;
  }).catch(e => V.toast('Couldn’t load the features: ' + e.message, true));
}

// ───────── a D&D 5e class as a tree ─────────
// The class's own features down the left (as many columns as its busiest level needs), then a branch for each subclass
// (its first feature is the subclass itself: choose one). Features with choices get them as options, with how many at
// each level. Ability Score Improvements are notes (the level-up wizard does them).
V.treeFromClass = function (cls, ed) {
  const all = V.allFeatures(ed).filter(f => f.kind === 'class' && f.cls === cls && !(f.sub && f.name === f.sub && !f.level));   // (not a subclass's description card)
  const short = f => (V.featureShortName ? V.featureShortName(f) : f.name);
  const optsOf = f => {
    const ch = V.featureChoices ? V.featureChoices(f, 20, ed) : null; if (!ch || !ch.options.length) return null;
    const at = []; let last = -1;
    for (let l = f.level || 1; l <= 20; l++) { const c = V.featureChoices(f, l, ed); const k = c ? Math.min(c.count, ch.options.length) : 0; if (k !== last) { at.push([l, k]); last = k; } }
    return { options: ch.options.slice(0, 80).map(o => ({ name: String(o.name).slice(0, 120), text: String(o.text || '').slice(0, 20000) })), pickAt: at, pick: at.length ? at[at.length - 1][1] : 1 };
  };
  const isAsi = f => /^(ability score improvement|epic boon)$/i.test(f.name);
  const isSubPick = f => / Subclass$/.test(f.name) || /^(martial archetype|roguish archetype|primal path|bard college|divine domain|druid circle|sacred oath|ranger archetype|monastic tradition|sorcerous origin|otherworldly patron|arcane tradition|artificer specialist)$/i.test(f.name);
  const nodes = [], branches = [{ col: 0, name: cls }], groups = [];
  const nodeOf = (f, x, extra) => {
    const o = optsOf(f);
    const n = Object.assign({ id: uid('n'), name: short(f), text: String(f.text || ''), icon: f.gi || '', x, level: Math.max(1, f.level || 1), needs: [], group: '', auto: true,
      kind: isAsi(f) ? 'note' : 'feature', card: { kind: 'class', cls, sub: f.sub || '', source: f.source || '' } }, o || {}, extra || {});
    nodes.push(n); return n;
  };
  // the class's own: by level, side by side
  const core = all.filter(f => !f.sub && !f.parent).sort((a, b) => (a.level || 0) - (b.level || 0) || a.name.localeCompare(b.name));
  const seen = new Set(), byLv = new Map();
  for (const f of core) { const k = short(f).toLowerCase() + '|' + f.level; if (seen.has(k)) continue; seen.add(k); if (!byLv.has(f.level)) byLv.set(f.level, []); byLv.get(f.level).push(f); }
  const coreW = Math.max(1, Math.min(5, Math.max(...[...byLv.values()].map(l => l.length))));
  let subRoot = null;
  for (const [, list] of byLv) list.forEach((f, i) => { const n = nodeOf(f, Math.min(i, coreW - 1)); if (isSubPick(f)) subRoot = n; });
  // a branch for each subclass: the subclass itself at the level it's chosen, its features at theirs (those at that
  // same level beside it)
  const subs = [...new Set(all.filter(f => f.sub && !f.parent).map(f => f.sub))].sort((a, b) => a.localeCompare(b));
  let col = coreW;
  if (subs.length) {
    const g = { id: uid('g'), name: subRoot ? subRoot.name : 'Subclass', pick: 1, at: [] };
    groups.push(g);
    const subLv = Math.min(...all.filter(f => f.sub && !f.parent).map(f => f.level || 3));
    for (const s of subs) {
      const feats = all.filter(f => f.sub === s && !f.parent).sort((a, b) => (a.level || 0) - (b.level || 0) || a.name.localeCompare(b.name));
      const per = new Map(); for (const f of feats) per.set(Math.max(1, f.level || subLv), (per.get(Math.max(1, f.level || subLv)) || 0) + 1);
      const w = Math.max(1, Math.min(4, Math.max(1, ...[...per].map(([l, k]) => l === subLv ? k + 1 : k))));
      branches.push({ col, name: s.replace(/\s*\(.*\)$/, '') });
      const sname = s.replace(/\s*\(.*\)$/, '');
      const first = feats.find(f => (f.level || 0) === subLv) || feats[0];
      const root = { id: uid('n'), name: sname, text: `The ${sname}${/^(path|college|circle|oath|school|domain|way|tradition|patron|origin|archetype)/i.test(sname) ? '' : ' ' + (subRoot ? subRoot.name.toLowerCase().replace(/ subclass$/, '') : 'subclass')}: its features come at the levels below.${first && first.text ? '\n\n' + first.text.split('\n')[0] : ''}`,
        icon: (first && first.gi) || 'crown', x: col, level: subLv, needs: subRoot ? [subRoot.id] : [], group: g.id, auto: false, kind: 'subclass', card: { kind: 'class', cls, sub: s } };
      nodes.push(root);
      const used = new Map();
      for (const f of feats) {
        const l = Math.max(1, f.level || subLv);
        const i = (used.get(l) || 0) + (l === subLv ? 1 : 0); used.set(l, (used.get(l) || 0) + 1);
        nodeOf(f, col + Math.min(i, w - 1), { needs: [root.id] });
      }
      col += w;
    }
  }
  // two nodes in one cell: the later one moves to the next free column of its branch, else stays offset a little
  const taken = new Map();
  for (const n of nodes) {
    let k = n.x + ':' + n.level;
    if (taken.has(k)) {
      const b = branches.slice().sort((a, c) => a.col - c.col), bi = b.findIndex((x, i) => x.col <= n.x && (!b[i + 1] || b[i + 1].col > n.x));
      const end = b[bi + 1] ? b[bi + 1].col : col;
      for (let x = b[bi].col; x < end; x++) if (!taken.has(x + ':' + n.level)) { n.x = x; break; }
      k = n.x + ':' + n.level;
    }
    taken.set(k, n);
  }
  return { id: uid('k'), name: `${cls}${ed === '2024' ? ' (2024)' : ''}`, desc: `The ${cls} class and its subclasses, from the Features side.`, system: '5e', cls, edition: ed, levels: 20,
    cols: Math.max(col, coreW, 1), branches, groups, nodes };
};

// ───────── the builder (the GM's) ─────────
V.openTreeBuilder = function (src) {
  const t = src ? clone(src) : { id: uid('k'), name: 'New tree', desc: '', system: state.camp.mode === '2d6' ? '2d6' : '', cls: '', edition: '', levels: 10, cols: 4, branches: [{ col: 0, name: 'Main' }], groups: [], nodes: [] };
  t.nodes = t.nodes || []; t.branches = t.branches || []; t.groups = t.groups || [];
  for (const n of t.nodes) { n.needs = n.needs || []; n.options = n.options || []; }
  let sel = null, needMode = false, dirty = false;
  const undo = [];
  const keep = () => { undo.push(JSON.stringify(t)); if (undo.length > 60) undo.shift(); dirty = true; };
  const nodeAt = (x, l) => t.nodes.find(n => n.x === x && n.level === l);
  const grow = () => { t.cols = Math.max(t.cols, ...t.nodes.map(n => n.x + 1), 1); t.levels = Math.max(t.levels, ...t.nodes.map(n => n.level), 1); };
  const stage = h('div', { class: 'tvstage' }), insp = h('div', { class: 'tvinsp' }), head = h('div', { class: 'tvhead' });
  const newNode = (x, l, o) => {
    if (nodeAt(x, l)) return V.toast('That spot is taken', true);
    keep(); const n = Object.assign({ id: uid('n'), name: 'New node', text: '', icon: '', x, level: l, needs: [], group: '', auto: false, kind: 'feature', card: null, options: [] }, o || {});
    t.nodes.push(n); grow(); sel = n.id; draw();
  };
  const draw = () => {
    const at = stage.scrollLeft, atY = stage.scrollTop;
    stage.replaceChildren(board(t, { mode: 'build', sel,
      onNode: n => {
        if (needMode && sel && sel !== n.id) { keep(); const me = t.nodes.find(x => x.id === sel); me.needs = me.needs.includes(n.id) ? me.needs.filter(x => x !== n.id) : me.needs.concat(n.id); draw(); return; }
        sel = n.id; needMode = false; draw();
      },
      onCell: (x, l) => newNode(x, l),
      onMove: (n, x, l) => { if (nodeAt(x, l) && nodeAt(x, l) !== n) return draw(); keep(); n.x = x; n.level = l; grow(); draw(); },
      onBranch: b => { const v = prompt('The branch’s name (empty: take it away)', b.name); if (v == null) return; keep(); if (v.trim()) b.name = v.trim().slice(0, 60); else t.branches = t.branches.filter(x => x !== b); draw(); },
      onDrop: (x, l, e) => {
        const f = V.readFeatureDrag ? V.readFeatureDrag(e) : null, sp = !f && V.readSpellDrag ? V.readSpellDrag(e) : null;
        if (f && f.name) newNode(x, l, { name: f.name, text: f.text || '', icon: f.gi || '', kind: 'feature', auto: false, card: { kind: f.kind === 'race' ? 'race' : f.kind === 'class' ? 'class' : 'feat', cls: f.cls || '', sub: f.sub || '', source: f.source || '' } });
        else if (sp && sp.name) newNode(x, l, { name: sp.name, text: sp.text || '', kind: 'spell', card: { spell: sp } });
      } }));
    stage.scrollLeft = at; stage.scrollTop = atY;
    drawHead(); drawInsp();
  };
  const drawHead = () => {
    const sys = h('select', { onchange: e => { keep(); t.system = e.target.value; drawHead(); } }, ...SYSTEMS().map(([k, l]) => h('option', { value: k, selected: k === t.system || null }, l)));
    const clsIn = h('input', { value: t.cls || '', placeholder: 'Fighter', style: 'width:110px', title: 'Whose levels open the rows: a character’s level in this class (empty: their level)', onchange: e => { keep(); t.cls = e.target.value.trim(); } });
    head.replaceChildren(
      h('input', { class: 'tvtitle', value: t.name, onchange: e => { keep(); t.name = e.target.value.trim() || 'Skill tree'; } }),
      h('label', { class: 'tvf' }, 'Game ', sys),
      t.system === '5e' ? h('label', { class: 'tvf', title: 'Whose levels open the rows' }, 'Class ', clsIn) : null,
      h('label', { class: 'tvf', title: 'Rows: one for each level' }, 'Levels ', h('input', { type: 'number', min: 1, max: 40, value: t.levels, style: 'width:56px', onchange: e => { keep(); t.levels = Math.max(1, Math.min(40, +e.target.value || 1)); grow(); draw(); } })),
      h('label', { class: 'tvf' }, 'Columns ', h('input', { type: 'number', min: 1, max: 40, value: t.cols, style: 'width:56px', onchange: e => { keep(); t.cols = Math.max(1, Math.min(40, +e.target.value || 1)); grow(); draw(); } })),
      V.ib('plus', 'Branch', { class: 'btn sm', title: 'A heading over a column (a subclass, a path): double-click one to rename it', onclick: () => {
        const nm = prompt('The new branch’s name'); if (!nm) return;
        const used = new Set(t.branches.map(b => b.col)); let c = 0; while (used.has(c)) c++;
        keep(); t.branches.push({ col: Math.min(c, 39), name: nm.slice(0, 60) }); t.cols = Math.max(t.cols, c + 1); draw(); } }),
      V.ib('list', 'Groups', { class: 'btn sm', title: 'Choose-one groups: a subclass, a path', onclick: groupsDialog }),
      h('div', { class: 'grow' }),
      h('button', { class: 'btn sm', disabled: !undo.length || null, title: 'Undo (Ctrl+Z)', onclick: back }, 'Undo'),
      h('button', { class: 'btn sm primary', onclick: save }, 'Save'),
      h('button', { class: 'btn sm', onclick: () => { if (!dirty || confirm('Close without saving?')) close(); } }, 'Close'));
  };
  const back = () => { if (!undo.length) return; Object.assign(t, JSON.parse(undo.pop())); sel = t.nodes.some(n => n.id === sel) ? sel : null; draw(); };
  const save = async () => {
    try { await V.op({ t: 'tree.set', tree: t }); dirty = false; V.toast('Saved'); }
    catch (e) { V.toast(e.message, true); }
  };
  const groupsDialog = () => {
    const box = h('div', { class: 'tvgroups' });
    const redraw = () => box.replaceChildren(...t.groups.map(g => h('div', { class: 'tvgrow' },
      h('input', { value: g.name, style: 'flex:1', onchange: e => { keep(); g.name = e.target.value.trim() || 'Choose'; } }),
      h('label', { class: 'tvf' }, 'choose ', h('input', { type: 'number', min: 1, max: 60, value: g.pick, style: 'width:50px', onchange: e => { keep(); g.pick = Math.max(1, +e.target.value || 1); g.at = []; } })),
      h('span', { class: 'muted small' }, `${t.nodes.filter(n => n.group === g.id).length} in it`),
      V.ib('trash', null, { class: 'btn sm', title: 'Take the group away (its nodes stay)', onclick: () => { keep(); t.groups = t.groups.filter(x => x !== g); for (const n of t.nodes) if (n.group === g.id) n.group = ''; redraw(); draw(); } }))),
      h('button', { class: 'btn sm', onclick: () => { keep(); t.groups.push({ id: uid('g'), name: 'Choose one', pick: 1, at: [] }); redraw(); } }, '+ A group'));
    redraw();
    const pop = h('div', { class: 'tvpop' }, h('b', null, 'Groups'), h('p', { class: 'muted small' }, 'A character may take only so many of a group’s nodes: one subclass, one path. Put a node in a group from its own settings.'), box,
      h('button', { class: 'btn sm', onclick: () => { pop.remove(); drawInsp(); } }, 'Done'));
    insp.replaceChildren(pop);
  };
  const drawInsp = () => {
    const n = t.nodes.find(x => x.id === sel);
    if (!n) {
      insp.replaceChildren(h('div', { class: 'tvhelp' }, h('b', null, 'Making a tree'),
        h('p', null, 'Double-click an empty spot for a new node, or drag a feature or spell card onto the board from the side panels (the Spells tab). Drag a node to move it: its row is the level it opens at.'),
        h('p', null, 'Click a node to change it: its words, picture, what it needs first (the lines), a choose-one group, and options to pick from.'),
        h('p', null, 'Rename a branch by double-clicking its heading.'),
        h('label', null, 'About this tree'), h('textarea', { rows: 4, value: t.desc || '', oninput: e => { t.desc = e.target.value; dirty = true; } })));
      return;
    }
    const set = (k, v, redraw) => { keep(); n[k] = v; if (redraw !== false) draw(); };
    const ic = h('div', { class: 'tvic' }, nodePic(n));
    const icons = h('div', { class: 'tviconlist', hidden: true });
    const iconQ = h('input', { type: 'search', placeholder: 'Find a picture… (sword, fire, shield)', oninput: () => fillIcons() });
    const fillIcons = () => {
      const q = norm(iconQ.value).replace(/\s+/g, '-'), names = (V.gameIconNames ? V.gameIconNames() : []).filter(k => !q || k.includes(q)).slice(0, 120);
      icons.replaceChildren(...names.map(k => h('button', { class: 'tvicopt', title: k, onclick: () => set('icon', k) }, V.gameIcon(k, 'r-rare'))));
    };
    const needList = n.needs.map(id => t.nodes.find(m => m.id === id)).filter(Boolean);
    const grp = h('select', { onchange: e => {
      if (e.target.value === '+') { keep(); const g = { id: uid('g'), name: 'Choose one', pick: 1, at: [] }; t.groups.push(g); n.group = g.id; draw(); return; }
      set('group', e.target.value); } }, h('option', { value: '' }, '(none)'), ...t.groups.map(g => h('option', { value: g.id, selected: n.group === g.id || null }, `${g.name} (choose ${g.pick})`)), h('option', { value: '+' }, '+ A new group'));
    const opts = h('div', { class: 'tvopts' });
    const drawOpts = () => opts.replaceChildren(
      h('div', { class: 'row', style: 'gap:6px;align-items:center' }, h('b', null, 'Options'),
        h('span', { class: 'muted small' }, 'pick'), h('input', { type: 'number', min: 1, max: 60, value: n.pick || 1, style: 'width:50px', title: 'How many of the options a character picks (at the most)', onchange: e => { keep(); n.pick = Math.max(1, +e.target.value || 1); n.pickAt = []; } }),
        h('div', { class: 'grow' }), h('button', { class: 'btn sm', onclick: () => { keep(); n.options = (n.options || []).concat({ name: 'Option', text: '' }); drawOpts(); } }, '+ Option')),
      n.pickAt && n.pickAt.length ? h('p', { class: 'muted small' }, 'By level: ' + n.pickAt.map(([l, k]) => `${k} at ${l}`).join(', ') + ' (change “pick” to use one number)') : null,
      ...(n.options || []).map((o, i) => h('div', { class: 'tvopt' },
        h('input', { value: o.name, onchange: e => { keep(); o.name = e.target.value.trim() || 'Option'; } }),
        h('textarea', { rows: 2, value: o.text || '', placeholder: 'What it does', onchange: e => { keep(); o.text = e.target.value; } }),
        h('button', { class: 'btn sm', title: 'Take this option away', onclick: () => { keep(); n.options.splice(i, 1); drawOpts(); } }, '×'))));
    drawOpts();
    insp.replaceChildren(
      h('div', { class: 'row', style: 'gap:10px;align-items:center' }, ic, h('input', { class: 'tvnm', value: n.name, onchange: e => set('name', e.target.value.trim() || 'Node') })),
      h('div', { class: 'row', style: 'gap:6px;margin-top:6px' }, h('button', { class: 'btn sm', onclick: () => { icons.hidden = !icons.hidden; if (!icons.hidden) fillIcons(); } }, 'Picture…'),
        h('button', { class: 'btn sm' + (needMode ? ' on' : ''), title: 'Then click the nodes it needs first (click one again to undo)', onclick: () => { needMode = !needMode; drawInsp(); } }, needMode ? 'Done picking' : 'Needs…'),
        h('div', { class: 'grow' }), V.ib('trash', null, { class: 'btn sm', title: 'Delete this node (Delete key)', onclick: delNode })),
      h('div', { class: 'tvicsearch', hidden: icons.hidden || null }, iconQ), icons,
      needMode ? h('p', { class: 'tvhint' }, 'Click the nodes it needs first.') : null,
      needList.length ? h('div', { class: 'tvneeds' }, h('span', { class: 'muted small' }, 'Needs: '), ...needList.map(m => h('span', { class: 'tvchip' }, m.name, h('button', { onclick: () => set('needs', n.needs.filter(x => x !== m.id)) }, '×')))) : null,
      h('div', { class: 'tvgrid2' },
        h('label', null, 'Level', h('input', { type: 'number', min: 1, max: 40, value: n.level, onchange: e => { const l = Math.max(1, Math.min(40, +e.target.value || 1)); if (nodeAt(n.x, l) && nodeAt(n.x, l) !== n) return V.toast('That spot is taken', true); set('level', l); grow(); } })),
        h('label', null, 'What it is', h('select', { onchange: e => set('kind', e.target.value) }, ...[['feature', 'A feature (onto the sheet)'], ['subclass', 'A subclass (the sheet’s subclass)'], ['spell', 'A spell'], ['note', 'A note (nothing on the sheet)']].map(([k, l]) => h('option', { value: k, selected: n.kind === k || null }, l)))),
        h('label', null, 'Group', grp),
        h('label', { class: 'inline', title: 'Picked for the character when they reach its level (they can still say no)' }, h('input', { type: 'checkbox', checked: n.auto || null, onchange: e => set('auto', e.target.checked) }), ' Comes with the level')),
      h('label', null, 'What it does'), h('textarea', { rows: 7, value: n.text || '', onchange: e => set('text', e.target.value, false) }),
      opts);
  };
  const delNode = () => {
    const n = t.nodes.find(x => x.id === sel); if (!n) return;
    keep(); t.nodes = t.nodes.filter(x => x !== n); for (const m of t.nodes) m.needs = m.needs.filter(x => x !== n.id); sel = null; draw();
  };
  const onKey = e => {
    if (!document.body.contains(stage)) { window.removeEventListener('keydown', onKey); return; }
    if (/^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement && document.activeElement.tagName)) return;
    if ((e.key === 'Delete' || e.key === 'Backspace') && sel) { e.preventDefault(); delNode(); }
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); e.stopPropagation(); back(); }
    if (e.key === 'Escape' && (sel || needMode)) { sel = null; needMode = false; draw(); }
  };
  window.addEventListener('keydown', onKey, true);
  modal().replaceChildren(h('div', { class: 'dialog tvbuild' }, head, h('div', { class: 'tvmain' }, stage, insp)));
  modal().hidden = false;
  draw();
};

// ───────── a character's own tree ─────────
// what a character has of a tree: what they took (the server keeps it), and the nodes whose features are on their sheet already
function sheetNames(ch, attrs) {
  const out = new Set(), a = attrs || {}, f = (sheets()[ch.sheet] || {}).features;
  const sec = /^dnd5e/.test(ch.sheet) ? 'traits' : f && f.section, nm = /^dnd5e/.test(ch.sheet) ? 'name' : (f && f.name) || 'name';
  if (!sec) return out;
  const re = new RegExp(`^repeating_${sec}_(-[^_]+)_${nm}$`, 'i');
  for (const [k, v] of Object.entries(a)) if (re.test(k) && v) out.add(norm(v));
  if (/^dnd5e/.test(ch.sheet) && a.subclass) out.add('sub:' + norm(a.subclass));
  return out;
}
const fetchAttrs = cid => new Promise(res => {
  let done = false; const t = setTimeout(() => { if (!done) { done = true; res({}); } }, 4000);
  V.once('charState', c => { if (done) return; done = true; clearTimeout(t); res(Object.assign({}, (c && c.attrs) || {})); });
  V.send({ t: 'charOpen', char: cid }).catch(() => { if (!done) { done = true; clearTimeout(t); res({}); } });
});
V.fetchCharAttrs = fetchAttrs;
// what they own: { owned: Set (node ids and "node:option" keys), onSheet: Set (owned only by being on the sheet) }
function ownedOf(t, ch, attrs) {
  const took = new Set(((ch.trees || {})[t.id]) || []), names = sheetNames(ch, attrs), onSheet = new Set();
  for (const n of t.nodes) {
    if (took.has(n.id)) continue;
    const there = n.kind === 'subclass' ? names.has('sub:' + norm(n.name)) : n.kind !== 'note' && names.has(norm(n.name));
    if (there) { took.add(n.id); onSheet.add(n.id); }
    for (const o of n.options || []) if (!took.has(optKey(n, o.name)) && (names.has(norm(`${n.name}: ${o.name}`)) || names.has(norm(o.name)))) { took.add(optKey(n, o.name)); onSheet.add(optKey(n, o.name)); }
  }
  return { owned: took, onSheet };
}
// The picking: o { t, ch, lv, owned, pend (Map), onSheet, mayRemove, gm, onchange() } → { el, redraw }
function picker(o) {
  const t = o.t, wrap = h('div', { class: 'tvpick' }), stage = h('div', { class: 'tvstage' }), info = h('div', { class: 'tvinfo' });
  let sel = null;
  const has = id => o.pend.get(id) === 1 || (o.owned.has(id) && o.pend.get(id) !== -1);
  const toggle = n => {
    const st = stateOf(t, n, { mode: 'pick', lv: o.lv, owned: o.owned, pend: o.pend });
    if (st === 'add') {
      o.pend.delete(n.id); for (const x of n.options || []) o.pend.delete(optKey(n, x.name));
      for (let more = true; more;) { more = false; for (const [k, v] of [...o.pend]) { const m = t.nodes.find(x => x.id === k); if (v === 1 && m && m.needs.some(id => !has(id))) { o.pend.delete(k); more = true; } } }   // (what needed it)
    }
    else if (st === 'del') o.pend.delete(n.id);
    else if (st === 'own') {
      if (!o.mayRemove) return V.toast('Taken already', true);
      const dep = t.nodes.find(m => has(m.id) && m.needs.includes(n.id)); if (dep) return V.toast(`${dep.name} needs it`, true);
      o.pend.set(n.id, -1); for (const x of n.options || []) if (o.owned.has(optKey(n, x.name))) o.pend.set(optKey(n, x.name), -1); else o.pend.delete(optKey(n, x.name));
    } else if (st === 'open' || (o.gm && st !== '')) {
      o.pend.set(n.id, 1);
      autoPicks(t, o.lv, o.owned, o.pend, o.autoLevel);   // (what comes with it: a subclass's features at their level)
    } else if (st === 'full') {
      // a choose-one group: this one instead of the one picked
      const g = groupOf(t, n), other = t.nodes.find(m => m.group === g.id && o.pend.get(m.id) === 1);
      if (other && pickAt(g.pick, g.at, o.lv) === 1) {
        o.pend.delete(other.id);
        for (const [k, v] of [...o.pend]) { const m = t.nodes.find(x => x.id === k); if (v === 1 && m && m.needs.includes(other.id)) o.pend.delete(k); }   // (and what came with it)
        o.pend.set(n.id, 1); autoPicks(t, o.lv, o.owned, o.pend, o.autoLevel);
      }
      else return V.toast(`${g.name}: ${pickAt(g.pick, g.at, o.lv)} at most`, true);
    } else if (st === 'lvl') return V.toast(`${n.name} opens at level ${n.level}`, true);
    else if (st === 'need') return V.toast(`${n.name} needs ${n.needs.map(id => (t.nodes.find(m => m.id === id) || {}).name).join(' and ')} first`, true);
    redraw(); if (o.onchange) o.onchange();
  };
  const drawInfo = () => {
    const n = t.nodes.find(x => x.id === sel);
    if (!n) { info.replaceChildren(h('p', { class: 'muted small' }, 'Click a node to read it; click it again to take it (or give it back). Nothing changes until you apply your changes.'), legend()); return; }
    const st = stateOf(t, n, { mode: 'pick', lv: o.lv, owned: o.owned, pend: o.pend }), g = groupOf(t, n);
    const want = pickAt(n.pick, n.pickAt, o.lv), mineOpts = (n.options || []).filter(x => has(optKey(n, x.name)));
    const md = s => { const d = h('div', { class: 'tvtext' }); d.innerHTML = V.itemTextHTML ? V.itemTextHTML(s || '') : String(s || '').replace(/[<&]/g, c => ({ '<': '&lt;', '&': '&amp;' })[c]); return d; };
    info.replaceChildren(
      h('div', { class: 'row', style: 'gap:10px;align-items:center' }, h('span', { class: 'tvic sm' }, nodePic(n)), h('div', null, h('b', null, n.name),
        h('div', { class: 'muted small' }, [`Level ${n.level}`, g ? `${g.name}: choose ${pickAt(g.pick, g.at, o.lv) || pickAt(g.pick, g.at, 20)}` : '', n.auto ? 'comes with the level' : '', o.onSheet.has(n.id) ? 'on the sheet already' : ''].filter(Boolean).join(' · ')))),
      h('div', { class: 'tvstate ' + st }, { own: 'Theirs', add: 'Taking it', del: 'Giving it back', open: 'Free to take', lvl: `Opens at level ${n.level}`, need: 'Needs ' + n.needs.map(id => (t.nodes.find(m => m.id === id) || {}).name).join(' and ') + ' first', full: g ? `${g.name}: picked` : '' }[st] || ''),
      st === 'open' || st === 'add' || st === 'own' || st === 'del' || st === 'full' || (o.gm && st) ? h('button', { class: 'btn sm' + (st === 'open' || st === 'full' ? ' primary' : ''), onclick: () => toggle(n) },
        { own: 'Give it back', add: 'Don’t take it', del: 'Keep it', open: 'Take it', full: 'Take this one instead', lvl: 'Take it anyway (GM)', need: 'Take it anyway (GM)' }[st] || 'Take it') : null,
      n.options && n.options.length && (st === 'own' || st === 'add') ? h('div', { class: 'tvoptpick' },
        h('b', null, `Choose ${want}`), h('span', { class: 'muted small' }, `  ${mineOpts.length} chosen`),
        ...n.options.map(x => { const k = optKey(n, x.name), on_ = has(k), was = o.owned.has(k);
          return h('label', { class: 'tvoptrow' + (on_ ? ' on' : ''), title: String(x.text || '').slice(0, 500) },
            h('input', { type: 'checkbox', checked: on_ || null, onchange: e => {
              if (e.target.checked) { if (mineOpts.length >= want && !o.gm) { e.target.checked = false; return V.toast(`${want} at most at level ${o.lv}`, true); } if (was) o.pend.delete(k); else o.pend.set(k, 1); }
              else { if (was) { if (!o.mayRemove) { e.target.checked = true; return V.toast('Taken already', true); } o.pend.set(k, -1); } else o.pend.delete(k); }
              redraw(); if (o.onchange) o.onchange(); } }), ' ', x.name); })) : null,
      md(n.text));
  };
  const legend = () => h('div', { class: 'tvlegend' }, ...[['own', 'Theirs'], ['add', 'Taking'], ['open', 'Free to take'], ['lvl', 'Not yet (level)'], ['need', 'Needs another first']].map(([k, l]) => h('span', { class: 'tvleg ' + k }, h('i'), l)));
  const redraw = () => {
    const sx = stage.scrollLeft, sy = stage.scrollTop;
    stage.replaceChildren(board(t, { mode: 'pick', lv: o.lv, owned: o.owned, pend: o.pend, sel, focus: o.focus, onNode: n => { if (sel === n.id) toggle(n); else { sel = n.id; redraw(); } } }));
    stage.scrollLeft = sx; stage.scrollTop = sy;
    drawInfo();
  };
  wrap.append(stage, info);
  redraw();
  // start at their level's row
  setTimeout(() => { stage.scrollTop = Math.max(0, TOP + (Math.max(1, o.focus || o.lv || 1) - 3) * RH); }, 0);
  return { el: wrap, redraw };
}
// the nodes that come with the levels they have (not taken yet, nothing in the way): picked for them to start with
function autoPicks(t, lv, owned, pend, onlyLevel) {
  let more = true;
  while (more) {
    more = false;
    for (const n of t.nodes) {
      if (!n.auto || owned.has(n.id) || pend.has(n.id) || n.level > lv || (onlyLevel && n.level !== onlyLevel)) continue;
      if (stateOf(t, n, { mode: 'pick', lv, owned, pend }) !== 'open') continue;
      pend.set(n.id, 1); more = true;
    }
  }
}
V.openCharTree = async function (cid, tid) {
  const ch0 = charOf(cid); if (!ch0) return;
  const list = V.treesFor(ch0);
  if (!list.length) {
    const gm = V.isGM();
    return V.toast(gm ? 'No skill tree for them yet: make one in Skill trees (the Features side), or from their class' : 'The GM hasn’t made a skill tree for this character yet', !gm);
  }
  let t = (tid && treeOf(tid)) || list[0];
  const attrs = await fetchAttrs(cid);
  const gm = V.isGM();
  let ch = charOf(cid), lv, own, pend, pk;
  const body = h('div', { class: 'tvview' }), foot = h('div', { class: 'df' }), sum = h('span', { class: 'muted small' });
  const apply = h('button', { class: 'btn primary', onclick: async () => {
    const add = [...pend].filter(([, v]) => v === 1).map(([k]) => k), remove = [...pend].filter(([, v]) => v === -1).map(([k]) => k);
    const known = [...own.onSheet].filter(k => !pend.has(k));   // (what's on the sheet already gets written down too)
    if (!add.length && !remove.length) return;
    apply.disabled = true;
    try { await V.op({ t: 'tree.apply', char: cid, tree: t.id, add, remove, known }); V.toast('Done: it’s on the sheet'); setTimeout(start, 150); }
    catch (e) { V.toast(e.message, true); apply.disabled = false; }
  } }, 'Apply changes');
  const reset = h('button', { class: 'btn', onclick: () => { pend.clear(); pk.redraw(); count(); } }, 'Undo changes');
  const count = () => {
    const a = [...pend.values()].filter(v => v === 1).length, r = [...pend.values()].filter(v => v === -1).length;
    sum.textContent = a || r ? [a ? `${a} to take` : '', r ? `${r} to give back` : ''].filter(Boolean).join(', ') : 'No changes yet';
    apply.disabled = !a && !r; reset.disabled = !a && !r;
  };
  const start = () => {
    ch = charOf(cid) || ch; t = treeOf(t.id) || t;
    lv = levelFor(t, ch); own = ownedOf(t, ch, attrs); pend = new Map();
    autoPicks(t, lv, own.owned, pend);
    pk = picker({ t, ch, lv, owned: own.owned, onSheet: own.onSheet, pend, mayRemove: true, gm, focus: lv, onchange: count });
    const pickT = list.length > 1 ? h('select', { onchange: e => { t = treeOf(e.target.value); start(); } }, ...list.map(x => h('option', { value: x.id, selected: x.id === t.id || null }, x.name))) : null;
    body.replaceChildren(h('div', { class: 'tvbar' }, pickT, h('span', { class: 'muted small' }, `${ch.name} · level ${lv}${t.cls ? ' ' + t.cls : ''}${t.desc ? ' · ' + t.desc : ''}`),
      gm ? V.ib('gear', 'Change the tree', { class: 'btn sm', onclick: () => V.openTreeBuilder(t) }) : null), pk.el);
    count();
  };
  foot.append(sum, h('div', { class: 'grow' }), reset, apply);
  modal().replaceChildren(h('div', { class: 'dialog tvdlg' }, h('div', { class: 'dh' }, h('h2', null, 'Skill tree'), h('button', { onclick: close }, '×')), body, foot));
  modal().hidden = false;
  start();
};

// ───────── inside the level-up wizard: the new level's picks ─────────
// o { t, ch, attrs, lv: the level they're reaching, onchange({ add, known }) } → element
V.treePicker = function (o) {
  const own = ownedOf(o.t, o.ch, o.attrs || {}), pend = new Map();
  autoPicks(o.t, o.lv, own.owned, pend);   // (the new level's, and any from before they never took)
  const keys = () => ({ add: [...pend].filter(([, v]) => v === 1).map(([k]) => k), known: [...own.onSheet].filter(k => !pend.has(k)) });
  const pk = picker({ t: o.t, ch: o.ch, lv: o.lv, owned: own.owned, onSheet: own.onSheet, pend, mayRemove: false, gm: V.isGM(), focus: o.lv, onchange: () => o.onchange && o.onchange(keys()) });
  if (o.onchange) o.onchange(keys());
  pk.el.pend = pend;
  return pk.el;
};

// a Skill trees button for the Features side (and anywhere else that wants one)
V.treesButton = () => V.ib('tree', 'Skill trees', { class: 'btn sm', title: 'Skill trees: class and subclass progression (any game’s), for characters to pick from', onclick: () => V.openTrees() });
on('meta', () => { /* (the trees arrive with the campaign) */ });
})();
