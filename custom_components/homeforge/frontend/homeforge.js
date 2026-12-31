/* HomeForge 0.4 – Oberfläche für Home Assistant */
(() => {
const VERSION = '0.4.1';
const MODS = {
  heating: { n: 'Heizraum', p: 'heizraum', i: 'mdi:heating-coil', re: /heiz|puffer|vorlauf|ruecklauf|rücklauf|warmwasser|kessel|boiler|w(ae|ä)rmepumpe|heat/i },
  laundry: { n: 'Waschraum', p: 'waschraum', i: 'mdi:washing-machine', re: /wasch|trockner|sp(ue|ü)l|washer|dryer|dishwash/i },
  water:   { n: 'Wasser', p: 'wasser', i: 'mdi:water', re: /entkalk|enthaert|enthärt|wasser(zaehler|zähler|verbrauch)|salz|softener/i },
  miner:   { n: 'Miner', p: 'miner', i: 'mdi:pickaxe', re: /miner|hashrate|hash_rate|antminer/i },
  printer: { n: '3D-Drucker', p: 'drucker', i: 'mdi:printer-3d', re: /printer|drucker|nozzle|duese|düse|bambu|octoprint|prusa/i },
  knx:     { n: 'KNX', p: 'knx', i: 'mdi:lan', re: /(?!)/, platform: 'knx' },
  heatpump:{ n: 'Wärmepumpe', p: 'waermepumpe', i: 'mdi:heat-pump', re: /w(ae|ä)rmepumpe|heat.?pump|ochsner|vitocal|luxtronik/i },
  vacuum:  { n: 'Saugroboter', p: 'sauger', i: 'mdi:robot-vacuum', re: /^vacuum\.|saugroboter/i },
  house:   { n: 'Hausansicht', p: 'haus', i: 'mdi:home-city', re: /^(person|weather)\./i },
  nas:     { n: 'NAS', p: 'nas', i: 'mdi:nas', re: /\bnas\b|nas_|diskstation|synology|ugreen|qnap/i },
};
const ENERGY = { pv: 'PV-Erzeugung', house: 'Hausverbrauch', grid: 'Netz (+ Bezug)', battery: 'Batterie (+ Laden)', soc: 'Akkustand %' };
const DOMAINS = ['light','switch','cover','climate','fan','sensor','binary_sensor','scene','script','button','input_boolean','vacuum','number','select','input_number','input_select','water_heater'];

const areaOf = (h, id) => { const e = h.entities?.[id]; return e?.area_id || h.devices?.[e?.device_id]?.area_id || null; };
const usable = (h, id) => { const e = h.entities?.[id]; return !e?.hidden && !e?.entity_category; };

function roomEntities(h, area, cfg) {
  const want = ['light','cover','climate','fan', ...(cfg.switches ? ['switch'] : [])];
  const hide = new Set(cfg.hide || []);
  return Object.keys(h.states).filter(id => areaOf(h, id) === area && usable(h, id) && !hide.has(id) &&
    (want.includes(id.split('.')[0]) || (id.startsWith('sensor.') && h.states[id].attributes.device_class === 'temperature')))
    .sort((a, b) => want.indexOf(a.split('.')[0]) - want.indexOf(b.split('.')[0]));
}

const boardView = (title, path, icon, board, tiles, extra) => ({ title, path, icon, panel: true, cards: [{ type: 'custom:hb-board', board, tiles, ...extra }] });
function build(config, h) {
  const views = [];
  if (config.rooms) {
    const areas = (config.areas || []).filter(a => h.areas?.[a]);
    for (const f of [...new Set(areas.map(a => h.areas[a].floor_id || ''))]) {
      const tiles = areas.filter(a => (h.areas[a].floor_id || '') === f).map(a => ({ id: a, title: h.areas[a].name, icon: h.areas[a].icon || 'mdi:sofa', items: roomEntities(h, a, config) })).filter(t => t.items.length);
      if (tiles.length) views.push(boardView(h.floors?.[f]?.name || 'Räume', 'raeume-' + (f || 'haus'), h.floors?.[f]?.icon || 'mdi:floor-plan', 'raeume-' + (f || 'haus'), tiles, { confirm: !!config.confirm, scenes: true }));
    }
  }
  if (config.energy) views.push({ title: 'Energie', path: 'energie', icon: 'mdi:solar-power', panel: true,
    cards: [{ type: 'custom:hb-energy', ...Object.fromEntries(Object.keys(ENERGY).map(k => [k, config['energy_' + k]])), color: config.flowcolor }] });
  for (const [k, m] of Object.entries(MODS)) {
    if (!config[k]) continue;
    const items = (config[k + '_entities'] || []).filter(id => h.states[id]);
    const tiles = [{ id: k, title: m.n, icon: m.i, items }];
    if (k === 'heatpump') {
      const control = (config.heatpump_control || []).filter(id => h.states[id]);
      if (control.length) { tiles[0].items = items.filter(id => !control.includes(id)); tiles[0].title = 'Werte'; tiles.unshift({ id: 'regelung', title: 'Regelung', icon: 'mdi:tune', items: control }); }
    }
    const view = boardView(m.n, m.p, m.i, m.p, tiles, { confirm: true });
    if (k === 'house' && config.house_image) view.cards.unshift({ type: 'picture', image: config.house_image });
    if (k === 'house' && config.house_model) view.cards.unshift({ type: 'model', src: config.house_model });
    if (view.cards.length > 1) view.panel = false;
    views.push(view);
  }
  if (!views.length) views.push({ title: 'Start', cards: [{ type: 'markdown', content: 'Noch nichts ausgewählt. Öffne **Dashboard bearbeiten** und wähle deine Bereiche.' }] });
  return { views };
}

const css = `ha-card{display:block;background:linear-gradient(160deg,#1b2744,#0f1729);color:#fff;border-radius:22px;border:1px solid rgba(255,255,255,.18);padding:14px}`;
const boardCss = `:host{display:block;background:linear-gradient(160deg,#16213a,#0b1120);min-height:100vh;color:#fff;padding:10px 10px 90px;box-sizing:border-box;font:14px var(--primary-font-family,sans-serif)}
.g{display:grid;grid-auto-rows:1px;column-gap:10px;align-items:start}
.t{position:relative;background:linear-gradient(160deg,#1b2744,#121b30);border:1px solid rgba(255,255,255,.16);border-radius:20px;padding:12px;box-sizing:border-box;min-width:0}
.g.ed .t{min-height:170px;border:2px dashed #5aa9ff}
.h{display:flex;gap:8px;align-items:center;font-weight:700}.pw{font-size:13px;margin-top:2px}.pw ha-icon{color:#3ddc97;--mdc-icon-size:15px}
.it{display:flex;flex-wrap:wrap;gap:6px;align-items:center;background:rgba(255,255,255,.05);border-radius:14px;padding:10px;margin-top:8px}
.n{flex:1;min-width:0;cursor:pointer;overflow-wrap:anywhere}.v{color:#8fbfff;font-size:13px}
button{border:0;border-radius:10px;padding:8px 11px;background:rgba(255,255,255,.12);color:#fff;cursor:pointer;font-size:14px}
button.on{background:#ffc83d;color:#111}input[type=range]{width:100%}
.it select{max-width:100%;padding:8px;border-radius:10px;border:0;background:#2b3352;color:#fff}
.sc{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-top:8px}.sc button{padding:14px 6px}
.o{position:absolute;inset:0;background:rgba(10,18,32,.82);border-radius:inherit;display:flex;flex-direction:column;gap:6px;align-items:center;justify-content:safe center;overflow:auto;z-index:2}
.z{touch-action:none;cursor:grab;background:#0a84ff;user-select:none;-webkit-user-select:none}
.bar{position:fixed;right:14px;bottom:calc(14px + env(safe-area-inset-bottom));display:flex;gap:8px;z-index:5}.bar button{background:#2b3352;border:1px solid rgba(255,255,255,.35);border-radius:24px;padding:13px 16px}
.dlg{position:fixed;inset:0;z-index:100;background:#000b;display:flex;align-items:center;justify-content:center}
.box{width:min(480px,96%);max-height:92%;overflow:auto;background:#1c1c1e;border-radius:16px;padding:14px;display:flex;flex-direction:column;gap:8px;box-sizing:border-box}
.box input,.box select{padding:9px;border-radius:10px;border:1px solid #555;background:#2c2c2e;color:#fff;font-size:16px;width:100%;box-sizing:border-box}
.box input[type=color]{height:44px;padding:2px}.row{display:flex;gap:8px;align-items:center;border-bottom:1px solid #333;padding:5px 0}.row>div{flex:1;min-width:0;overflow-wrap:anywhere}.row select{width:120px}.row input{width:80px}
.red{background:#c0392b}.blue{background:#0a84ff}.green{background:#2f9e44}`;

const STORE = 'homeforge';
const FN = { light: 'Licht', switch: 'Schalter', cover: 'Rollladen', climate: 'Heizung', fan: 'Lüfter', sensor: 'Sensor', binary_sensor: 'Melder', scene: 'Szene', script: 'Skript', button: 'Taster', input_boolean: 'Umschalter', vacuum: 'Saugroboter', number: 'Zahl', select: 'Auswahl', input_number: 'Zahl', input_select: 'Auswahl', water_heater: 'Warmwasser' };
const uid = () => 'k' + Math.random().toString(36).slice(2, 9);
const clone = x => JSON.parse(JSON.stringify(x));
function normalize(tiles) { return tiles.map(t => ({ id: t.id || uid(), title: t.title, icon: t.icon || 'mdi:home', color: t.color || '#ffffff', w: t.w || 1, x: t.x ?? null, items: (t.items || []).map(i => typeof i === 'string' ? { e: i } : i) })); }
// Kacheln lückenlos in Spalten setzen. list: [{w,x,h}] in Reihenfolge
function pack(list, cols, gap) {
  const H = Array(cols).fill(0);
  return list.map(t => {
    const w = Math.min(cols, Math.max(1, t.w)), top = k => Math.max(...H.slice(k, k + w));
    let x = t.x;
    if (x == null) { x = 0; for (let k = 1; k <= cols - w; k++) if (top(k) < top(x)) x = k; }
    x = Math.max(0, Math.min(cols - w, x));
    const y = top(x), n = Math.max(1, Math.ceil(t.h + gap)); H.fill(y + n, x, x + w);
    return { x, y, w, n };
  });
}
function powerSensors(h, ids) {
  const out = new Set(), isPower = id => h.states[id]?.attributes.device_class === 'power';
  for (const id of ids) {
    if (isPower(id)) { out.add(id); continue; }
    const dev = h.entities?.[id]?.device_id; if (!dev) continue;
    for (const e of Object.values(h.entities)) if (e.device_id === dev && isPower(e.entity_id)) out.add(e.entity_id);
  }
  return [...out];
}
function sceneCalls(actions) {
  return Object.entries(actions || {}).flatMap(([id, a]) => {
    const d = id.split('.')[0], t = { entity_id: id }, v = a.v === '' || a.v == null ? null : Number(a.v);
    if (d === 'cover') return a.m === 'pos' ? [[d, 'set_cover_position', { ...t, position: v ?? 50 }]] : [[d, a.m === 'auf' ? 'open_cover' : 'close_cover', t]];
    if (d === 'climate') return [[d, 'set_hvac_mode', { ...t, hvac_mode: a.m === 'aus' ? 'off' : 'heat' }], ...(a.m === 'an' && v ? [[d, 'set_temperature', { ...t, temperature: v }]] : [])];
    return [[d, a.m === 'aus' ? 'turn_off' : 'turn_on', d === 'light' && a.m === 'an' && v ? { ...t, brightness_pct: v } : t]];
  });
}

class HbBoard extends HTMLElement {
  setConfig(c) { this.c = c; this.edit = false; if (!this.shadowRoot) this.attachShadow({ mode: 'open' }); this.built = false; }
  getCardSize() { return 12; }
  set hass(h) {
    this.h = h;
    if (!this.loading) { this.loading = true; h.callWS({ type: 'frontend/get_system_data', key: STORE }).then(r => r?.value || {}, () => ({})).then(all => { this.all = all; this.reset(); this.render(); }); return; }
    if (!this.built || this.busy) return;
    const sig = this.signature(); if (sig !== this.sig) { this.sig = sig; this.fill(); }
  }
  connectedCallback() { this.onResize = () => this.layout(); window.addEventListener('resize', this.onResize); }
  disconnectedCallback() { window.removeEventListener('resize', this.onResize); }
  reset() {
    const saved = this.all[this.c.board] || {};
    this.data = { tiles: normalize(clone(saved.tiles || this.c.tiles || [])), scenes: clone(saved.scenes || []) };
  }
  signature() { return this.data.tiles.flatMap(t => [...t.items.map(i => i.e), ...powerSensors(this.h, t.items.map(i => i.e))]).map(e => this.h.states[e]?.last_updated).join(); }
  async save() {
    const all = { ...this.all, [this.c.board]: clone(this.data) };
    try { await this.h.callWS({ type: 'frontend/set_system_data', key: STORE, value: all }); this.all = all; return true; }
    catch (e) { this.ask('Speichern ging nicht. Ändern dürfen nur Administratoren.', 'Verstanden'); return false; }
  }
  el(tag, text, cls) { const e = document.createElement(tag); if (text != null) e.textContent = text; if (cls) e.className = cls; return e; }
  btn(text, fn, cls) { const b = this.el('button', text, cls); b.onclick = e => { e.stopPropagation(); fn(b); }; return b; }
  icon(name) { const i = this.el('ha-icon'); i.setAttribute('icon', name); return i; }
  dialog(title) {
    const ov = this.el('div', null, 'dlg'), box = this.el('div', null, 'box'); ov.append(box); box.append(this.el('b', title));
    this.shadowRoot.append(ov); return { box, close: () => ov.remove() };
  }
  ask(text, yes = 'Löschen') {
    return new Promise(done => {
      const d = this.dialog(text);
      d.box.append(this.btn(yes, () => { d.close(); done(true); }, yes === 'Löschen' ? 'red' : 'blue'), this.btn('Abbrechen', () => { d.close(); done(false); }));
    });
  }
  // Schaltbefehl, bei Bedarf erst nach zweitem Tippen
  act(button, call) {
    if (this.c.confirm && button.dataset.armed !== '1') {
      const old = button.textContent; button.dataset.armed = '1'; button.textContent = 'Sicher?';
      setTimeout(() => { button.dataset.armed = ''; button.textContent = old; }, 4000); return;
    }
    button.dataset.armed = ''; call();
  }
  call(d, s, data) { this.h.callService(d, s, data); }

  render() {
    const root = this.shadowRoot; root.textContent = '';
    root.append(this.el('style', boardCss));
    this.grid = this.el('div', null, 'g' + (this.edit ? ' ed' : '')); root.append(this.grid);
    this.ro?.disconnect(); this.ro = new ResizeObserver(() => requestAnimationFrame(() => this.layout()));
    this.nodes = new Map();
    for (const t of this.data.tiles) this.tile(t);
    if (this.c.scenes) this.sceneTile();
    if (this.h.user?.is_admin) {
      const bar = this.el('div', null, 'bar');
      if (this.edit) bar.append(this.btn('+ Kachel', () => this.editTile(), 'green'), this.btn('Standard', async () => { if (await this.ask('Alle Anpassungen dieser Seite zurücksetzen?', 'Zurücksetzen')) { const old = this.data; this.data = { tiles: normalize(clone(this.c.tiles || [])), scenes: old.scenes }; if (await this.save()) { this.edit = false; this.render(); } } }));
      bar.append(this.btn(this.edit ? '✓ Fertig' : '▦ Anpassen', async () => { if (this.edit && !(await this.save())) return; this.edit = !this.edit; this.render(); }));
      root.append(bar);
    }
    this.built = true; this.sig = this.signature(); this.fill(); this.layout();
  }
  tile(t) {
    const card = this.el('div', null, 't'), head = this.el('div', null, 'h'), ic = this.icon(t.icon), body = this.el('div'), pw = this.el('div', null, 'pw');
    ic.style.color = t.color; head.append(ic, this.el('span', t.title)); card.append(head, pw, body);
    if (this.edit) {
      const o = this.el('div', null, 'o'), drag = this.btn('✥ ziehen', () => {}, 'z'), width = this.el('div');
      width.append(this.btn('−', () => { t.w = Math.max(1, t.w - 1); this.layout(); }), ' Breite ', this.btn('+', () => { t.w = Math.min(this.cols, t.w + 1); this.layout(); }));
      o.append(drag, this.btn('Flächen + / −', () => this.addDialog(t), 'green'), this.btn('Überschrift / Symbol', () => this.editTile(t)), this.btn('Löschen', async () => {
        if (!(await this.ask('Kachel „' + t.title + '“ wirklich endgültig löschen?'))) return;
        this.data.tiles = this.data.tiles.filter(x => x !== t); if (await this.save()) this.render();
      }, 'red'), width);
      card.append(o); this.dragging(drag, t, card);
    }
    this.grid.append(card); this.nodes.set(t.id, { t, card, body, pw }); this.ro.observe(card);
  }
  dragging(handle, t, card) {
    handle.onpointerdown = e => { e.preventDefault(); this.busy = true; handle.setPointerCapture(e.pointerId); };
    handle.onpointermove = e => {
      if (!this.busy) return;
      const r = this.grid.getBoundingClientRect(), step = (r.width + 10) / this.cols, w = Math.min(t.w, this.cols);
      const x = Math.max(0, Math.min(this.cols - w, Math.floor((e.clientX - r.left) / step - (w - 1) / 2)));
      const others = this.data.tiles.filter(o => o !== t);
      const next = others.filter(o => { const p = this.pos.get(o.id); return p && p.x < x + w && p.x + p.w > x; })
        .map(o => ({ o, q: this.nodes.get(o.id).card.getBoundingClientRect() })).sort((a, b) => a.q.top - b.q.top).find(a => a.q.top + a.q.height / 2 > e.clientY);
      if (next) others.splice(others.indexOf(next.o), 0, t); else others.push(t);
      t.x = x; this.data.tiles = others; this.layout();
    };
    handle.onpointerup = handle.onpointercancel = () => { this.busy = false; };
  }
  layout() {
    if (!this.grid?.isConnected) return;
    const width = this.grid.clientWidth; if (!width) return;
    const cols = Math.max(1, Math.floor((width + 10) / 230));
    if (cols !== this.cols) { this.cols = cols; this.grid.style.gridTemplateColumns = `repeat(${cols},minmax(0,1fr))`; }
    // Beim ersten Anpassen die aktuellen Spalten festhalten, damit Ziehen vorhersehbar ist
    const list = [...this.data.tiles.map(t => ({ id: t.id, t, card: this.nodes.get(t.id)?.card })), ...(this.scene ? [{ id: 'scenes', t: { w: 1, x: null }, card: this.scene }] : [])].filter(a => a.card);
    const placed = pack(list.map(a => ({ w: a.t.w, x: a.t.x, h: a.card.offsetHeight })), cols, 10);
    this.pos = new Map();
    placed.forEach((p, i) => {
      const a = list[i]; this.pos.set(a.id, p);
      a.card.style.gridColumn = `${p.x + 1} / span ${p.w}`; a.card.style.gridRow = `${p.y + 1} / span ${p.n}`;
    });
  }
  fill() {
    for (const { t, body, pw } of this.nodes.values()) {
      body.textContent = '';
      const sensors = powerSensors(this.h, t.items.map(i => i.e));
      pw.textContent = '';
      if (sensors.length) {
        const sum = sensors.reduce((a, id) => { const s = this.h.states[id], v = Number(s?.state); return isNaN(v) ? a : a + v * (s.attributes.unit_of_measurement === 'kW' ? 1000 : 1); }, 0);
        pw.append(this.icon('mdi:flash'), this.el('b', String(Math.round(sum))), ' W');
      }
      for (const item of t.items) this.row(body, item);
      if (!t.items.length) body.append(this.el('div', 'Noch keine Schaltflächen.', 'v'));
    }
  }
  row(body, item) {
    const id = item.e, s = this.h.states[id]; if (!s) return;
    const d = id.split('.')[0], row = this.el('div', null, 'it'), name = this.el('div', null, 'n'), t = { entity_id: id }, on = s.state === 'on';
    name.append(this.el('div', item.n || s.attributes.friendly_name || id), this.el('div', this.h.formatEntityState ? this.h.formatEntityState(s) : s.state + ' ' + (s.attributes.unit_of_measurement || ''), 'v'));
    name.onclick = () => this.dispatchEvent(new CustomEvent('hass-more-info', { detail: { entityId: id }, bubbles: true, composed: true }));
    row.append(name);
    if (s.state !== 'unavailable') {
      if (['light','switch','fan','input_boolean'].includes(d)) row.append(this.btn(on ? 'An' : 'Aus', b => this.act(b, () => this.call(d, 'toggle', t)), on ? 'on' : ''));
      else if (d === 'cover') for (const [l, svc] of [['↑','open_cover'],['■','stop_cover'],['↓','close_cover']]) row.append(this.btn(l, b => svc === 'stop_cover' ? this.call(d, svc, t) : this.act(b, () => this.call(d, svc, t))));
      else if (d === 'climate' && s.attributes.temperature != null) for (const [l, x] of [['−',-0.5],['+',0.5]]) row.append(this.btn(l, b => this.act(b, () => this.call(d, 'set_temperature', { ...t, temperature: s.attributes.temperature + x }))));
      else if (['number','input_number','water_heater'].includes(d)) {
        const a = s.attributes, water = d === 'water_heater', now = Number(water ? a.temperature : s.state);
        const step = water ? 0.5 : (/°/.test(a.unit_of_measurement || '') ? Math.max(a.step || 0.5, 0.5) : a.step || 1);
        const min = water ? a.min_temp : a.min, max = water ? a.max_temp : a.max;
        if (!isNaN(now)) for (const [l, dir] of [['−',-1],['+',1]]) row.append(this.btn(l, b => this.act(b, () => {
          const v = Math.min(max ?? Infinity, Math.max(min ?? -Infinity, Math.round((now + dir * step) * 100) / 100));
          this.call(d, water ? 'set_temperature' : 'set_value', water ? { ...t, temperature: v } : { ...t, value: v });
        })));
      }
      else if (d === 'select' || d === 'input_select') {
        const pick = this.el('select');
        for (const o of s.attributes.options || []) { const x = this.el('option', o); x.value = o; pick.append(x); }
        pick.value = s.state;
        pick.onchange = async () => {
          const v = pick.value; pick.value = s.state; this.busy = true;
          if (!this.c.confirm || await this.ask('Wirklich auf „' + v + '“ stellen?', 'Ändern')) this.call(d, 'select_option', { ...t, option: v });
          this.busy = false;
        };
        row.append(pick);
      }
      else if (d === 'scene' || d === 'script') row.append(this.btn('Start', b => this.act(b, () => this.call(d, 'turn_on', t))));
      else if (d === 'button') row.append(this.btn('Drücken', b => this.act(b, () => this.call(d, 'press', t))));
      if (d === 'light' && on && s.attributes.brightness != null) {
        const r = this.el('input'); r.type = 'range'; r.min = 1; r.max = 100; r.value = Math.round(s.attributes.brightness / 2.55);
        r.onpointerdown = () => { this.busy = true; }; r.onpointerup = r.onpointercancel = () => { this.busy = false; };
        r.onchange = () => { this.busy = false; this.call('light', 'turn_on', { ...t, brightness_pct: Number(r.value) }); }; row.append(r);
      }
    }
    body.append(row);
  }
  editTile(t) {
    const d = this.dialog(t ? 'Kachel ändern' : 'Neue Kachel');
    const title = this.el('input'); title.placeholder = 'Überschrift'; title.value = t?.title || '';
    const icon = this.el('input'); icon.placeholder = 'Symbol, z. B. mdi:sofa'; icon.value = t?.icon || 'mdi:home';
    const icons = this.el('div');
    ['home','sofa','bed','silverware-fork-knife','countertop','shower','desk','stairs','garage','car','balcony','flower','washing-machine','heating-coil','lightbulb','star'].forEach(n => { const b = this.btn('', () => { icon.value = 'mdi:' + n; }); b.append(this.icon('mdi:' + n)); icons.append(b); });
    const color = this.el('input'); color.type = 'color'; color.value = t?.color || '#ffffff';
    d.box.append(title, icons, icon, this.el('div', 'Farbe des Symbols'), color, this.btn(t ? 'Speichern' : 'Anlegen', async () => {
      if (!title.value.trim()) { title.placeholder = 'Bitte eine Überschrift eingeben'; return; }
      const values = { title: title.value.trim(), icon: /^mdi:[a-z0-9-]+$/.test(icon.value) ? icon.value : 'mdi:home', color: color.value };
      let tile = t; if (tile) Object.assign(tile, values); else { tile = normalize([values])[0]; this.data.tiles.push(tile); }
      if (await this.save()) { d.close(); this.render(); if (!t) this.addDialog(tile); }
    }, 'blue'), this.btn('Abbrechen', d.close));
  }
  addDialog(tile) {
    const h = this.h, d = this.dialog(tile.title + ' – Schaltflächen'), own = this.el('div'), res = this.el('div');
    const q = this.el('input'); q.placeholder = 'Suchen';
    const sel = () => this.el('select'), sR = sel(), sD = sel(), sF = sel();
    const all = Object.keys(h.states).filter(id => DOMAINS.includes(id.split('.')[0]));
    const dev = id => h.entities?.[id]?.device_id || '';
    const fill = (s, label, items) => {
      const v = s.value; s.textContent = '';
      for (const [value, text] of [['', label], ...items.sort((a, b) => a[1].localeCompare(b[1]))]) { const o = this.el('option', text); o.value = value; s.append(o); }
      s.value = items.some(i => i[0] === v) ? v : '';
    };
    const options = () => {
      fill(sR, 'Alle Räume', [...new Set(all.map(id => areaOf(h, id)).filter(Boolean))].map(a => [a, h.areas?.[a]?.name || a]));
      fill(sD, 'Alle Geräte', [...new Set(all.filter(id => !sR.value || areaOf(h, id) === sR.value).map(dev).filter(Boolean))].map(x => [x, h.devices?.[x]?.name_by_user || h.devices?.[x]?.name || x]));
      fill(sF, 'Alle Funktionen', [...new Set(all.map(id => id.split('.')[0]))].map(x => [x, FN[x] || x]));
    };
    const line = (text, sub, label, fn) => { const r = this.el('div', null, 'row'), m = this.el('div'); m.append(this.el('div', text), this.el('div', sub, 'v')); r.append(m, this.btn(label, fn)); return r; };
    const commit = async () => { if (await this.save()) { this.render(); this.shadowRoot.append(d.box.parentNode); mine(); search(); } };
    const mine = () => {
      own.textContent = '';
      tile.items.forEach(item => {
        const r = line(item.n || h.states[item.e]?.attributes.friendly_name || item.e, item.e, 'Löschen', async () => { if (await this.ask('„' + (item.n || item.e) + '“ aus der Kachel löschen?')) { tile.items = tile.items.filter(x => x !== item); commit(); } });
        r.append(this.btn('Name', () => { const n = this.dialog('Neuer Name'), i = this.el('input'); i.value = item.n || ''; n.box.append(i, this.btn('Speichern', () => { item.n = i.value.trim() || undefined; n.close(); commit(); }, 'blue'), this.btn('Abbrechen', n.close)); }));
        own.append(r);
      });
    };
    const search = () => {
      res.textContent = '';
      const text = q.value.trim().toLowerCase();
      if (text.length < 2 && !sR.value && !sD.value && !sF.value) { res.append(this.el('div', 'Filter wählen oder mindestens 2 Buchstaben eingeben.', 'v')); return; }
      const hit = all.filter(id => (text.length >= 2 || usable(h, id)) && (!sR.value || areaOf(h, id) === sR.value) && (!sD.value || dev(id) === sD.value) && (!sF.value || id.split('.')[0] === sF.value) &&
        (text.length < 2 || (id + ' ' + (h.states[id].attributes.friendly_name || '')).toLowerCase().includes(text)) && !tile.items.some(i => i.e === id));
      if (hit.length > 60) res.append(this.el('div', hit.length + ' Treffer, die ersten 60 werden gezeigt.', 'v'));
      if (!hit.length) res.append(this.el('div', 'Nichts gefunden.', 'v'));
      hit.slice(0, 60).forEach(id => res.append(line(h.states[id].attributes.friendly_name || id, (FN[id.split('.')[0]] || '') + ' · ' + id, 'Hinzufügen', () => { tile.items.push({ e: id }); commit(); })));
    };
    options(); sR.onchange = () => { options(); search(); }; sD.onchange = sF.onchange = q.oninput = search;
    d.box.append(own, q, sR, sD, sF, res, this.btn('Fertig', d.close, 'blue'));
    mine(); search();
  }
  sceneTile() {
    const card = this.el('div', null, 't'), head = this.el('div', null, 'h'), grid = this.el('div', null, 'sc');
    head.append(this.icon('mdi:palette-outline'), this.el('span', 'Szenen'));
    if (this.h.user?.is_admin) head.append(this.btn('✎ Anpassen', () => this.sceneEditor()));
    for (const s of this.data.scenes) {
      const b = this.btn('', x => this.act(x.querySelector('span'), () => sceneCalls(s.a).forEach(c => this.call(...c))));
      const i = this.icon(s.ic); i.style.color = s.c; b.append(i, this.el('br'), this.el('span', s.n)); grid.append(b);
    }
    card.append(head, grid); this.grid.append(card); this.scene = card; this.ro.observe(card);
  }
  sceneEditor(index = 0) {
    const d = this.dialog('Szenen'), list = clone(this.data.scenes); let cur = index;
    const items = [...new Set(this.data.tiles.flatMap(t => t.items.map(i => i.e)))].filter(id => ['light','switch','cover','climate','fan'].includes(id.split('.')[0]) && this.h.states[id]);
    const draw = () => {
      d.box.textContent = '';
      const tabs = this.el('div'); list.forEach((s, i) => tabs.append(this.btn(s.n, () => { cur = i; draw(); }, i === cur ? 'blue' : '')));
      tabs.append(this.btn('+ Neu', () => { list.push({ n: 'Neue Szene', ic: 'mdi:palette', c: '#5aa9ff', a: {} }); cur = list.length - 1; draw(); }, 'green'));
      d.box.append(tabs);
      const s = list[cur];
      if (s) {
        const name = this.el('input'); name.value = s.n; name.onchange = () => { s.n = name.value.trim() || 'Szene'; };
        const icon = this.el('input'); icon.value = s.ic; icon.onchange = () => { if (/^mdi:[a-z0-9-]+$/.test(icon.value)) s.ic = icon.value; };
        const color = this.el('input'); color.type = 'color'; color.value = s.c; color.onchange = () => { s.c = color.value; };
        d.box.append(name, icon, color, this.el('div', 'Was passiert? („–“ = bleibt wie es ist)'));
        for (const id of items) {
          const dom = id.split('.')[0], a = s.a[id] || { m: '' }, r = this.el('div', null, 'row'), sel = this.el('select'), num = this.el('input');
          for (const [v, text] of dom === 'cover' ? [['','–'],['auf','Auf'],['zu','Zu'],['pos','Position']] : [['','–'],['an','An'],['aus','Aus']]) { const o = this.el('option', text); o.value = v; sel.append(o); }
          sel.value = a.m; num.type = 'number'; num.value = a.v ?? ''; num.placeholder = dom === 'climate' ? '°C' : '%';
          num.style.visibility = a.m === 'pos' || (a.m === 'an' && ['light','climate'].includes(dom)) ? 'visible' : 'hidden';
          sel.onchange = () => { if (sel.value) s.a[id] = { m: sel.value, v: num.value }; else delete s.a[id]; num.style.visibility = sel.value === 'pos' || (sel.value === 'an' && ['light','climate'].includes(dom)) ? 'visible' : 'hidden'; };
          num.onchange = () => { if (s.a[id]) s.a[id].v = num.value; };
          r.append(this.el('div', this.h.states[id].attributes.friendly_name || id), sel, num); d.box.append(r);
        }
        d.box.append(this.btn('Szene löschen', async () => { if (await this.ask('Szene „' + s.n + '“ wirklich löschen?')) { list.splice(cur, 1); cur = 0; draw(); } }, 'red'));
      }
      d.box.append(this.btn('Speichern', async () => { this.data.scenes = list; if (await this.save()) { d.close(); this.render(); } }, 'blue'), this.btn('Abbrechen', d.close));
    };
    draw();
  }
}

class HbEnergy extends HTMLElement {
  setConfig(c) { this.c = c; if (!this.shadowRoot) this.attachShadow({ mode: 'open' }); }
  getCardSize() { return 6; }
  watts(k) { const s = this.h.states[this.c[k]]; if (!s || isNaN(s.state)) return null; return Number(s.state) * (s.attributes.unit_of_measurement === 'kW' ? 1000 : 1); }
  set hass(h) {
    this.h = h;
    const v = Object.fromEntries(['pv','house','grid','battery','soc'].map(k => [k, this.watts(k)]));
    const sig = JSON.stringify(v); if (sig === this.sig) return; this.sig = sig;
    const f = x => x == null ? '–' : Math.abs(x) >= 1000 ? (x / 1000).toFixed(1).replace('.', ',') + ' kW' : Math.round(x) + ' W';
    const node = (x, y, label, val) => `<circle cx="${x}" cy="${y}" r="46" fill="#16213a" stroke="#5aa9ff"/><text x="${x}" y="${y - 8}" font-size="12">${label}</text><text x="${x}" y="${y + 14}" font-size="16" font-weight="700">${val}</text>`;
    // toHouse: Fluss zeigt zur Mitte
    const line = (x, y, w, toHouse) => `<path d="M${toHouse ? `${x} ${y}L180 180` : `180 180L${x} ${y}`}" stroke="${w != null && Math.abs(w) > 10 ? (this.c.color ? `rgb(${this.c.color.map(Number).join(',')})` : '#ffc83d') : '#33415f'}" stroke-width="4" fill="none" class="${w != null && Math.abs(w) > 10 ? 'fl' : ''}"/>`;
    this.shadowRoot.innerHTML = `<style>${css}.fl{stroke-dasharray:8 8;animation:f .8s linear infinite}@keyframes f{to{stroke-dashoffset:-16}}svg{display:block;margin:auto;max-width:520px;width:100%;fill:#fff;text-anchor:middle}text{fill:#fff}</style>
<ha-card><svg viewBox="0 0 360 360">${line(180, 55, v.pv, true)}${line(55, 180, v.grid, v.grid >= 0)}${line(305, 180, v.battery, v.battery < 0)}
${node(180, 55, 'PV', f(v.pv))}${node(55, 180, 'Netz', f(v.grid))}${node(305, 180, v.soc == null ? 'Akku' : 'Akku ' + Math.round(v.soc) + ' %', f(v.battery))}${node(180, 180, 'Haus', f(v.house))}</svg></ha-card>`;
  }
}

class HbPanel extends HTMLElement {
  set panel(p) { this.cfg = p.config; this.sig = null; this.draw(); }
  set narrow(n) { this._narrow = n; }
  set hass(h) { this.h = h; if (!this.drawn) this.draw(); else for (const c of this.cards || []) c.hass = h; }
  el(tag, text) { const e = document.createElement(tag); if (text != null) e.textContent = text; return e; }
  draw() {
    if (!this.h || !this.cfg) return;
    if (!this.shadowRoot) this.attachShadow({ mode: 'open' });
    const root = this.shadowRoot, views = build(this.cfg, this.h).views; root.textContent = '';
    this.active = Math.min(this.active || 0, views.length - 1);
    const style = this.el('style', ':host{display:block;min-height:100vh;background:#0b1120;color:#fff;font:14px var(--primary-font-family,sans-serif)}nav{position:sticky;top:0;z-index:20;display:flex;gap:6px;overflow-x:auto;background:#16213a;padding:calc(8px + env(safe-area-inset-top)) 8px 8px}button{flex:none;border:0;border-radius:10px;padding:9px 13px;background:rgba(255,255,255,.1);color:#fff;cursor:pointer}button.on{background:#0a84ff}a{flex:none;border-radius:10px;padding:9px 13px;background:rgba(255,255,255,.1);color:#fff;text-decoration:none;margin-left:auto}model-viewer{display:block;width:100%;height:55vh}.empty{padding:20px}');
    const nav = this.el('nav'), menu = this.el('button', '☰');
    menu.onclick = () => this.dispatchEvent(new CustomEvent('hass-toggle-menu', { bubbles: true, composed: true })); nav.append(menu);
    views.forEach((v, i) => { const b = this.el('button', v.title); if (i === this.active) b.className = 'on'; b.onclick = () => { this.active = i; this.draw(); }; nav.append(b); });
    const help = this.el('a', '❓ Problem melden');
    help.href = 'https://github.com/niklask13/HomeForge/issues/new?template=problem.yml&version=' + encodeURIComponent('HomeForge ' + VERSION + ', Home Assistant ' + (this.h.config?.version || '?'));
    help.target = '_blank'; help.rel = 'noopener noreferrer'; nav.append(help);
    const main = this.el('div'); this.cards = [];
    for (const c of views[this.active].cards) {
      if (c.type === 'markdown') { const t = this.el('div', 'Noch nichts ausgewählt. Einstellungen → Geräte & Dienste → HomeForge → Konfigurieren.'); t.className = 'empty'; main.append(t); }
      else if (c.type === 'picture') { const img = this.el('img'); img.src = c.image; img.style.cssText = 'display:block;width:100%;max-height:55vh;object-fit:contain'; main.append(img); }
      else if (c.type === 'model') {
        if (!document.querySelector('script[data-homeforge-3d]')) { const sc = this.el('script'); sc.type = 'module'; sc.dataset.homeforge3d = ''; sc.src = 'https://cdn.jsdelivr.net/npm/@google/model-viewer@4.0.0/dist/model-viewer.min.js'; document.head.append(sc); }
        const mv = this.el('model-viewer'); mv.setAttribute('src', c.src); mv.setAttribute('camera-controls', ''); mv.setAttribute('touch-action', 'pan-y'); mv.setAttribute('alt', '3D-Modell des Hauses'); main.append(mv);
      }
      else { const card = document.createElement(c.type.slice(7)); card.setConfig(c); card.hass = this.h; main.append(card); this.cards.push(card); }
    }
    root.append(style, nav, main); this.drawn = true;
  }
}
if (typeof customElements !== 'undefined' && !customElements.get('homeforge-panel')) {
  customElements.define('hb-board', HbBoard);
  customElements.define('hb-energy', HbEnergy);
  customElements.define('homeforge-panel', HbPanel);
}
if (typeof module !== 'undefined') module.exports = { build, MODS, pack, sceneCalls, powerSensors };
})();
