/* HomeForge 0.8 – Oberfläche für Home Assistant */
(() => {
const VERSION = '0.11.0';
const MODS = {
  heating: { n: 'Heizraum', p: 'heizraum', i: 'mdi:heating-coil', re: /heiz|puffer|vorlauf|ruecklauf|rücklauf|warmwasser|kessel|boiler|w(ae|ä)rmepumpe|heat/i },
  laundry: { n: 'Waschraum', p: 'waschraum', i: 'mdi:washing-machine', re: /wasch|trockner|sp(ue|ü)l|washer|dryer|dishwash/i },
  water:   { n: 'Entkalkungsanlage', p: 'wasser', i: 'mdi:water', re: /entkalk|enthaert|enthärt|wasser(zaehler|zähler|verbrauch)|salz|softener/i },
  miner:   { n: 'Antminer', p: 'miner', i: 'mdi:pickaxe', re: /miner|hashrate|hash_rate|antminer/i },
  printer: { n: 'BambuLab 3D-Drucker', p: 'drucker', i: 'mdi:printer-3d', re: /printer|drucker|nozzle|duese|düse|bambu|octoprint|prusa/i },
  knx:     { n: 'KNX', p: 'knx', i: 'mdi:lan', re: /(?!)/, platform: 'knx' },
  heatpump:{ n: 'Wärmepumpe', p: 'waermepumpe', i: 'mdi:heat-pump', re: /w(ae|ä)rmepumpe|heat.?pump|ochsner|vitocal|luxtronik/i },
  vacuum:  { n: 'Saugroboter', p: 'sauger', i: 'mdi:robot-vacuum', re: /^vacuum\.|saugroboter/i },
  house:   { n: 'Hausansicht', p: 'haus', i: 'mdi:home-city', re: /^(person|weather)\./i },
  nas:     { n: 'UGREEN NAS', p: 'nas', i: 'mdi:nas', re: /\bnas\b|nas_|diskstation|synology|ugreen|qnap/i },
};
const ENERGY = { pv: 'PV-Erzeugung', house: 'Hausverbrauch', grid: 'Netz (+ Bezug)', battery: 'Batterie (+ Laden)', soc: 'Akkustand %' };
const DOMAINS = ['light','switch','cover','climate','fan','sensor','binary_sensor','scene','script','button','input_boolean','vacuum','number','select','input_number','input_select','water_heater'];

const areaOf = (h, id) => { const e = h.entities?.[id]; return e?.area_id || h.devices?.[e?.device_id]?.area_id || null; };
const GERAETE = /back ?ofen|oven|cavity|kochfeld|hob|nozzle|duese|düse|druckbett|cpu|disk|k(ue|ü)hl|gefrier|freezer|fridge/i;
// Reihenfolge der Etagen: Erdgeschoss, Obergeschosse, Keller, Außen, ohne Etage
function floorRank(h, f) {
  if (!f) return 100;
  const name = h.floors?.[f]?.name || f, level = h.floors?.[f]?.level;
  if (/au(ß|ss)en|garten/i.test(name)) return 90;
  if (/keller|untergescho/i.test(name)) return 50;
  if (typeof level === 'number') return level < 0 ? 50 - level : level;
  if (/erdgescho|^eg$/i.test(name)) return 0;
  const m = name.match(/(\d+)\s*\.?\s*(og|ober)/i);
  return m ? Number(m[1]) : 40;
}
const usable = (h, id) => { const e = h.entities?.[id]; return !e?.hidden && !e?.entity_category; };

function roomEntities(h, area, cfg) {
  const want = ['light','cover','climate','fan', ...(cfg.switches ? ['switch'] : [])];
  const hide = new Set(cfg.hide || []);
  return Object.keys(h.states).filter(id => areaOf(h, id) === area && usable(h, id) && !hide.has(id) &&
    (want.includes(id.split('.')[0]) || (id.startsWith('sensor.') && h.states[id].attributes.device_class === 'temperature' && !GERAETE.test(id + ' ' + (h.states[id].attributes.friendly_name || '')))))
    .sort((a, b) => want.indexOf(a.split('.')[0]) - want.indexOf(b.split('.')[0]));
}

const boardView = (title, path, icon, board, tiles, extra) => ({ title, path, icon, panel: true, cards: [{ type: 'custom:hb-board', board, tiles, ...extra }] });
function build(config, h) {
  const views = [], inRooms = new Set();
  if (config.rooms) {
    const areas = (config.areas || []).filter(a => h.areas?.[a]);
    const floors = [...new Set(areas.map(a => h.areas[a].floor_id || ''))].sort((a, b) => floorRank(h, a) - floorRank(h, b));
    for (const f of floors) {
      const tiles = areas.filter(a => (h.areas[a].floor_id || '') === f).map(a => ({ id: a, title: h.areas[a].name, icon: h.areas[a].icon || 'mdi:sofa', items: roomEntities(h, a, config) })).filter(t => t.items.length);
      tiles.forEach(t => t.items.forEach(id => inRooms.add(id)));
      if (tiles.length) views.push({ ...boardView(h.floors?.[f]?.name || 'Weitere', 'raeume-' + (f || 'haus'), h.floors?.[f]?.icon || 'mdi:floor-plan', 'raeume-' + (f || 'haus'), tiles, { confirm: !!config.confirm, scenes: true, header: h.floors?.[f]?.name || 'Räume' }), group: 'Räume' });
    }
  }
  if (config.energy) views.push({ title: 'Energie', group: 'Energie', path: 'energie', icon: 'mdi:solar-power', panel: true,
    cards: [{ type: 'custom:hb-energy', ...Object.fromEntries(Object.keys(ENERGY).map(k => [k, config['energy_' + k]])), color: config.flowcolor, invert: !!config.grid_invert, image: config.house_image }] });
  const plant = Object.fromEntries(['outside','flow','buffer','water'].map(k => [k, config['plant_' + k]]));
  let plantDone = !Object.values(plant).some(Boolean);
  for (const [k, m] of Object.entries(MODS)) {
    if (!config[k]) continue;
    let items = (config[k + '_entities'] || []).filter(id => h.states[id]);
    if (k === 'knx') items = items.filter(id => !inRooms.has(id));
    const tiles = [{ id: k, title: m.n, icon: m.i, items }];
    if (k === 'heatpump') {
      const control = (config.heatpump_control || []).filter(id => h.states[id]);
      if (control.length) { tiles[0].items = items.filter(id => !control.includes(id)); tiles[0].title = 'Werte'; tiles.unshift({ id: 'regelung', title: 'Regelung', icon: 'mdi:tune', items: control }); }
    }
    if (k === 'knx' && !items.length) continue;
    const view = { ...boardView(m.n, m.p, m.i, m.p, tiles, { confirm: true }), group: k === 'house' ? 'Haus' : 'Technik' };
    if ((k === 'heating' || k === 'heatpump') && !plantDone) { view.cards.unshift({ type: 'custom:hb-plant', ...plant }); plantDone = true; }
    if (k === 'house' && config.house_image) view.cards.unshift({ type: 'picture', image: config.house_image });
    if (k === 'house' && config.house_model) view.cards.unshift({ type: 'model', src: config.house_model });
    if (view.cards.length > 1) view.panel = false;
    views.push(view);
  }
  if (!views.length) views.push({ title: 'Start', group: 'Start', cards: [{ type: 'markdown', content: 'Noch nichts ausgewählt. Öffne **Dashboard bearbeiten** und wähle deine Bereiche.' }] });
  return { views };
}

const css = `ha-card{display:block;background:linear-gradient(160deg,#1b2744,#0f1729);color:#fff;border-radius:22px;border:1px solid rgba(255,255,255,.18);padding:14px}`;
const boardCss = `:host{display:block;background:var(--hf-bg,linear-gradient(160deg,#16213a,#0b1120));min-height:100vh;color:#fff;padding:10px 10px 90px;box-sizing:border-box;font:14px var(--primary-font-family,sans-serif)}
.g{display:grid;grid-auto-rows:1px;column-gap:10px;align-items:start}
.t{position:relative;background:var(--hf-tile,linear-gradient(160deg,#1b2744,#121b30));border:1px solid rgba(255,255,255,.16);border-radius:20px;padding:12px;box-sizing:border-box;min-width:0}
.g.ed .t{min-height:170px;border:2px dashed #5aa9ff}
.h{display:flex;gap:8px;align-items:center;font-weight:700}.pw{font-size:13px;margin-top:2px}.pw ha-icon{color:#3ddc97;--mdc-icon-size:15px}
.it{display:flex;flex-wrap:wrap;gap:6px;align-items:center;background:rgba(255,255,255,.05);border-radius:14px;padding:10px;margin-top:8px}
.n{flex:1;min-width:0;cursor:pointer;overflow-wrap:anywhere}.it .n{flex:1 1 70px}.it .cb{display:flex;gap:6px;margin-left:auto}.v{color:#8fbfff;font-size:13px}
button{border:0;border-radius:10px;padding:8px 11px;background:rgba(255,255,255,.12);color:#fff;cursor:pointer;font-size:14px}
button.on{background:var(--hf-acc,#ffc83d);color:#111}input[type=range]{width:100%}
.it select{max-width:100%;padding:8px;border-radius:10px;border:0;background:#2b3352;color:#fff}
.hd{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin-bottom:10px;padding:14px 16px;border-radius:20px;background:linear-gradient(120deg,#2b3d6b,#1a2442);border:1px solid rgba(255,255,255,.16)}
.hd .ti{flex:1;min-width:150px}.hd .ti b{display:block;font-size:20px}.chip{padding:5px 10px;border-radius:20px;background:rgba(255,255,255,.1);font-size:13px}
.hd button{display:flex;gap:6px;align-items:center;border:1px solid rgba(255,255,255,.14);border-radius:14px;font-weight:600}
.ib{width:38px;height:38px;border-radius:12px;background:rgba(255,255,255,.08);display:flex;align-items:center;justify-content:center;flex:none}.it.act .ib{background:color-mix(in srgb,var(--hf-acc,#ffc83d) 22%,transparent);color:var(--hf-acc,#ffc83d)}
.bar2{flex:1 0 100%;height:8px;border-radius:6px;background:rgba(255,255,255,.1);overflow:hidden}.bar2 i{display:block;height:100%;background:linear-gradient(90deg,#3b82f6,#7dd3fc)}
.more{width:100%;margin-top:8px}.ck{display:flex;gap:10px;align-items:center;padding:8px 0;border-bottom:1px solid #333}.box .ck input{width:22px;height:22px;flex:none}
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
const COLORS = [['acc', 'Akzentfarbe', '#ffc83d'], ['bg', 'Hintergrund', '#0b1120'], ['tile', 'Kacheln', '#1b2744']];
const FN = { light: 'Licht', switch: 'Schalter', cover: 'Rollladen', climate: 'Heizung', fan: 'Lüfter', sensor: 'Sensor', binary_sensor: 'Melder', scene: 'Szene', script: 'Skript', button: 'Taster', input_boolean: 'Umschalter', vacuum: 'Saugroboter', number: 'Zahl', select: 'Auswahl', input_number: 'Zahl', input_select: 'Auswahl', water_heater: 'Warmwasser' };
const ICONS = { light: 'mdi:lightbulb', switch: 'mdi:power-socket-de', cover: 'mdi:window-shutter', climate: 'mdi:thermostat', fan: 'mdi:fan', sensor: 'mdi:gauge', binary_sensor: 'mdi:radiobox-marked', scene: 'mdi:palette', script: 'mdi:script-text', button: 'mdi:gesture-tap-button', input_boolean: 'mdi:toggle-switch', vacuum: 'mdi:robot-vacuum', number: 'mdi:tune', input_number: 'mdi:tune', select: 'mdi:form-select', input_select: 'mdi:form-select', water_heater: 'mdi:water-boiler' };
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
// Nächster Temperaturwert: eigene Schrittweite und Grenzen, nie außerhalb dessen, was das Gerät erlaubt
function limitTemp(own, now, dir, min, max, step = 0.5) {
  const num = x => x === '' || x == null || isNaN(x) ? null : Number(x);
  const lo = Math.max(min ?? -Infinity, num(own?.min) ?? -Infinity), hi = Math.min(max ?? Infinity, num(own?.max) ?? Infinity);
  return Math.min(hi, Math.max(lo, Math.round((now + dir * (num(own?.step) || step)) * 100) / 100));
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
    this.data = { tiles: normalize(clone(saved.tiles || this.c.tiles || [])), scenes: clone(saved.scenes || []), pick: clone(saved.pick || {}) };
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
    this.head = null; if (this.c.header) { this.head = this.el('div', null, 'hd'); root.append(this.head); }
    this.grid = this.el('div', null, 'g' + (this.edit ? ' ed' : '')); root.append(this.grid);
    this.ro?.disconnect(); this.ro = new ResizeObserver(() => requestAnimationFrame(() => this.layout()));
    this.nodes = new Map();
    for (const t of this.data.tiles) this.tile(t);
    if (this.c.scenes) this.sceneTile();
    if (this.h.user?.is_admin) {
      const bar = this.el('div', null, 'bar');
      if (this.edit) bar.append(this.btn('+ Kachel', () => this.editTile(), 'green'), this.btn('Standard', async () => { if (await this.ask('Alle Anpassungen dieser Seite zurücksetzen?', 'Zurücksetzen')) { const old = this.data; this.data = { tiles: normalize(clone(this.c.tiles || [])), scenes: old.scenes, pick: old.pick }; if (await this.save()) { this.edit = false; this.render(); } } }));
      bar.append(this.btn(this.edit ? '✓ Fertig' : '▦ Anpassen', async () => { if (this.edit && !(await this.save())) return; this.edit = !this.edit; this.render(); }));
      if (this.edit && this.c.header) bar.append(this.btn('Auswahl „Alles aus / Auf / Zu“', () => this.pickDialog(), 'blue'));
      root.append(bar);
    }
    this.built = true; this.sig = this.signature(); this.fill(); this.layout();
  }
  // Geräte in den Kacheln, die zu „Alles aus“ bzw. „Auf / Zu“ gehören. Schalter erst nach Anhaken.
  group(kind) {
    const doms = kind === 'light' ? ['light', 'switch'] : ['cover'];
    return [...new Set(this.data.tiles.flatMap(t => t.items.map(i => i.e)))].filter(id => this.h.states[id] && doms.includes(id.split('.')[0]));
  }
  picked(id) { return this.data.pick[id] ?? !id.startsWith('switch.'); }
  group_do(button, kind, service) {
    const all = this.group(kind).filter(id => this.picked(id));
    const run = () => {
      for (const d of ['light', 'switch', 'cover']) {
        const ids = all.filter(id => id.startsWith(d + '.'));
        if (ids.length) this.call(d, service, { entity_id: ids });
      }
    };
    // Rückfrage nur, wenn auch Schalter mitschalten
    if (all.some(id => id.startsWith('switch.'))) this.act(button.querySelector('span'), run); else run();
  }
  header() {
    const h = this.head; h.textContent = '';
    const lights = this.group('light'), covers = this.group('cover');
    const ti = this.el('div', null, 'ti'); ti.append(this.el('b', this.c.header), this.el('span', new Date().toLocaleDateString('de-DE', { weekday: 'long', day: 'numeric', month: 'long' }), 'v')); h.append(ti);
    if (lights.length) h.append(this.el('span', lights.filter(id => this.h.states[id].state === 'on').length + ' an', 'chip'));
    if (covers.length) h.append(this.el('span', covers.filter(id => this.h.states[id].state !== 'closed').length + ' offen', 'chip'));
    const add = (text, icon, kind, service) => { const b = this.btn('', x => this.group_do(x, kind, service)); b.append(this.icon(icon), this.el('span', text)); h.append(b); };
    if (lights.length) add('Alles aus', 'mdi:lightbulb-group-off', 'light', 'turn_off');
    if (covers.length) { add('Auf', 'mdi:arrow-up-bold', 'cover', 'open_cover'); add('Zu', 'mdi:arrow-down-bold', 'cover', 'close_cover'); }
  }
  pickDialog() {
    const d = this.dialog('Was gehört zu „Alles aus“ und „Auf / Zu“?');
    for (const id of [...this.group('light'), ...this.group('cover')]) {
      const l = this.el('label', null, 'ck'), c = this.el('input'); c.type = 'checkbox'; c.checked = this.picked(id);
      c.onchange = () => { this.data.pick[id] = c.checked; };
      l.append(c, this.el('span', this.h.states[id].attributes.friendly_name || id)); d.box.append(l);
    }
    d.box.append(this.btn('Speichern', async () => { if (await this.save()) d.close(); }, 'blue'), this.btn('Abbrechen', () => { d.close(); this.reset(); this.render(); }));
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
    if (this.head) this.header();
    for (const { t, body, pw } of this.nodes.values()) {
      body.textContent = '';
      const sensors = powerSensors(this.h, t.items.map(i => i.e));
      pw.textContent = '';
      if (sensors.length) {
        const sum = sensors.reduce((a, id) => { const s = this.h.states[id], v = Number(s?.state); return isNaN(v) ? a : a + v * (s.attributes.unit_of_measurement === 'kW' ? 1000 : 1); }, 0);
        pw.append(this.icon('mdi:flash'), this.el('b', String(Math.round(sum))), ' W');
      }
      this.open ||= new Set();
      const short = !this.edit && t.items.length > 10 && !this.open.has(t.id);
      for (const item of short ? t.items.slice(0, 8) : t.items) this.row(body, item);
      if (short) body.append(this.btn('Alle ' + t.items.length + ' anzeigen', () => { this.open.add(t.id); this.fill(); }, 'more'));
      if (!t.items.length) body.append(this.el('div', 'Noch keine Schaltflächen.', 'v'));
    }
  }
  row(body, item) {
    const id = item.e, s = this.h.states[id]; if (!s) return;
    const d = id.split('.')[0], row = this.el('div', null, 'it'), name = this.el('div', null, 'n'), t = { entity_id: id }, on = s.state === 'on';
    name.append(this.el('div', item.n || s.attributes.friendly_name || id), this.el('div', this.h.formatEntityState ? this.h.formatEntityState(s) : s.state + ' ' + (s.attributes.unit_of_measurement || ''), 'v'));
    name.onclick = () => this.dispatchEvent(new CustomEvent('hass-more-info', { detail: { entityId: id }, bubbles: true, composed: true }));
    if (on || (d === 'cover' && s.state !== 'closed')) row.classList.add('act');
    const box = this.el('div', null, 'ib'); const si = this.icon(item.i || s.attributes.icon || ICONS[d] || 'mdi:shape'); if (item.c) si.style.color = item.c; box.append(si); row.append(box, name);
    if (s.state !== 'unavailable') {
      if (['light','switch','fan','input_boolean'].includes(d)) row.append(this.btn(on ? 'An' : 'Aus', b => d === 'light' ? this.call(d, 'toggle', t) : this.act(b, () => this.call(d, 'toggle', t)), on ? 'on' : ''));
      else if (d === 'cover') {
        const cb = this.el('div', null, 'cb'); row.append(cb);
        for (const [l, svc] of [['↑','open_cover'],['■','stop_cover'],['↓','close_cover']]) cb.append(this.btn(l, () => this.call(d, svc, t)));
      }
      else if (d === 'climate' && s.attributes.temperature != null) for (const [l, x] of [['−',-0.5],['+',0.5]]) row.append(this.btn(l, b => this.act(b, () => this.call(d, 'set_temperature', { ...t, temperature: limitTemp(this.all?._look?.heat, s.attributes.temperature, Math.sign(x), s.attributes.min_temp, s.attributes.max_temp) }))));
      else if (['number','input_number','water_heater'].includes(d)) {
        const a = s.attributes, water = d === 'water_heater', now = Number(water ? a.temperature : s.state);
        const step = water ? 0.5 : (/°/.test(a.unit_of_measurement || '') ? Math.max(a.step || 0.5, 0.5) : a.step || 1);
        const min = water ? a.min_temp : a.min, max = water ? a.max_temp : a.max;
        if (!isNaN(now)) for (const [l, dir] of [['−',-1],['+',1]]) row.append(this.btn(l, b => this.act(b, () => {
          const temp = water || /°/.test(a.unit_of_measurement || '');
          const v = temp ? limitTemp(this.all?._look?.heat, now, dir, min, max, step) : Math.min(max ?? Infinity, Math.max(min ?? -Infinity, Math.round((now + dir * step) * 100) / 100));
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
    if (d === 'cover' && typeof s.attributes.current_position === 'number') { const bar = this.el('div', null, 'bar2'), i = this.el('i'); i.style.width = s.attributes.current_position + '%'; bar.append(i); row.append(bar); }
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
        r.append(this.btn('Aussehen', () => {
          const n = this.dialog('Name, Symbol, Farbe'), i = this.el('input'), ic = this.el('input'), c = this.el('input'), own2 = this.el('label', null, 'ck'), use = this.el('input');
          i.placeholder = 'Name'; i.value = item.n || ''; ic.placeholder = 'Symbol, z. B. mdi:lamp (leer = Standard)'; ic.value = item.i || '';
          c.type = 'color'; c.value = item.c || '#ffc83d'; use.type = 'checkbox'; use.checked = !!item.c; c.oninput = () => { use.checked = true; };
          own2.append(use, this.el('span', 'Eigene Symbolfarbe'));
          n.box.append(i, ic, own2, c, this.btn('Speichern', () => {
            item.n = i.value.trim() || undefined; item.i = /^mdi:[a-z0-9-]+$/.test(ic.value.trim()) ? ic.value.trim() : undefined; item.c = use.checked ? c.value : undefined; n.close(); commit();
          }, 'blue'), this.btn('Abbrechen', n.close));
        }));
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

const watt = x => x == null ? '–' : Math.abs(x) >= 1000 ? (x / 1000).toFixed(1).replace('.', ',') + ' kW' : Math.round(x) + ' W';
const label = (x, y, title, val, w = 104) => `<g><rect x="${x - w / 2}" y="${y - 22}" width="${w}" height="44" rx="11" fill="#0d1630" fill-opacity=".86" stroke="#ffffff33"/><text x="${x}" y="${y - 6}" font-size="11" opacity=".75">${title}</text><text x="${x}" y="${y + 14}" font-size="16" font-weight="700">${val}</text></g>`;

class HbEnergy extends HTMLElement {
  setConfig(c) { this.c = c; this.sig = null; if (!this.shadowRoot) this.attachShadow({ mode: 'open' }); }
  getCardSize() { return 6; }
  watts(k) { const s = this.h.states[this.c[k]]; if (!s || isNaN(s.state)) return null; return Number(s.state) * (s.attributes.unit_of_measurement === 'kW' ? 1000 : 1); }
  set hass(h) {
    this.h = h;
    const v = Object.fromEntries(['pv','house','grid','battery'].map(k => [k, this.watts(k)]));
    if (v.grid != null && this.c.invert) v.grid = -v.grid;
    const soc = this.h.states[this.c.soc]; v.soc = soc && !isNaN(soc.state) ? Math.round(soc.state) : null;
    const sig = JSON.stringify(v); if (sig === this.sig) return; this.sig = sig;
    const color = this.c.color ? `rgb(${this.c.color.map(Number).join(',')})` : '#ffc83d';
    const flow = (d, w) => { const on = w != null && Math.abs(w) > 10; return `<path d="${d}" stroke="${on ? color : '#ffffff30'}" stroke-width="3" fill="none" class="${on ? 'fl' : ''}"/>`; };
    const stars = [[30,30],[80,60],[140,22],[250,40],[330,18],[360,75],[55,100],[300,105]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="1.2" fill="#fff" opacity=".6"/>`).join('');
    const house = `<rect width="400" height="300" fill="url(#sky)"/>${stars}<rect y="232" width="400" height="68" fill="#111c2f"/>
<path d="M95 150L200 78L305 150Z" fill="#3a2f45"/><path d="M128 139L196 92L232 117L166 164Z" fill="#1d4f91" stroke="#7dd3fc" stroke-width="1"/><path d="M150 124L188 150M172 108L210 134M148 152L214 104" stroke="#7dd3fc55" fill="none"/>
<rect x="112" y="150" width="176" height="90" fill="#263451"/><rect x="132" y="170" width="34" height="28" rx="2" fill="#ffd97a"/><rect x="234" y="170" width="34" height="28" rx="2" fill="#ffd97a"/><rect x="185" y="190" width="30" height="50" rx="3" fill="#141d30"/>`;
    const back = this.c.image ? `<image href="${encodeURI(this.c.image)}" width="400" height="300" preserveAspectRatio="xMidYMid slice"/>` : house;
    this.shadowRoot.innerHTML = `<style>${css}ha-card{padding:0;overflow:hidden;margin:10px}.fl{stroke-dasharray:6 8;animation:f .8s linear infinite}@keyframes f{to{stroke-dashoffset:-14}}svg{display:block;margin:auto;max-height:68vh;width:100%;fill:#fff;text-anchor:middle}text{fill:#fff}</style>
<ha-card><svg viewBox="0 0 400 300"><defs><linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#0b1330"/><stop offset="1" stop-color="#2a3f6e"/></linearGradient></defs>${back}
${flow('M110 62L180 112', v.pv)}${flow(v.grid >= 0 ? 'M62 232L112 205' : 'M112 205L62 232', v.grid)}${flow(v.battery < 0 ? 'M338 232L288 205' : 'M288 205L338 232', v.battery)}
${label(70, 52, 'PV', watt(v.pv))}${label(62, 254, v.grid != null && v.grid < 0 ? 'Einspeisung' : 'Netzbezug', watt(v.grid == null ? null : Math.abs(v.grid)))}${label(338, 254, v.soc == null ? 'Akku' : 'Akku ' + v.soc + ' %', watt(v.battery))}${label(200, 268, 'Haus', watt(v.house))}</svg></ha-card>`;
  }
}

class HbPlant extends HTMLElement {
  setConfig(c) { this.c = c; this.sig = null; if (!this.shadowRoot) this.attachShadow({ mode: 'open' }); }
  getCardSize() { return 5; }
  set hass(h) {
    const read = k => { const s = h.states[this.c[k]]; return !s || isNaN(s.state) ? '–' : Number(s.state).toFixed(1).replace('.', ',') + ' °C'; };
    const v = ['outside','flow','buffer','water'].map(read), sig = v.join(); if (sig === this.sig) return; this.sig = sig;
    const pipe = (d, c) => `<path d="${d}" stroke="${c}" stroke-width="7" fill="none" stroke-linejoin="round"/>`;
    const tank = (x, fill) => `<rect x="${x}" y="55" width="64" height="130" rx="30" fill="url(#${fill})" stroke="#ffffff55"/>`;
    this.shadowRoot.innerHTML = `<style>${css}ha-card{padding:0;overflow:hidden;margin:10px}svg{display:block;margin:auto;max-height:68vh;width:100%;fill:#fff;text-anchor:middle}text{fill:#fff}</style>
<ha-card><svg viewBox="0 0 400 230"><defs><linearGradient id="warm" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#c2410c"/><stop offset="1" stop-color="#3b4a6b"/></linearGradient><linearGradient id="blau" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#b45309"/><stop offset="1" stop-color="#1e40af"/></linearGradient></defs>
<rect width="400" height="230" fill="#141c30"/><rect y="200" width="400" height="30" fill="#0d1424"/>
${pipe('M100 100H138V35H222V55', '#ef4444')}${pipe('M222 185V205H120V150H100', '#3b82f6')}${pipe('M222 35H332V55', '#ef4444')}${pipe('M332 185V205H222', '#3b82f6')}
<rect x="30" y="80" width="70" height="105" rx="8" fill="#3a4664" stroke="#ffffff55"/><circle cx="65" cy="120" r="24" fill="none" stroke="#cbd5e1" stroke-width="3"/><path d="M65 98V142M43 120H87" stroke="#cbd5e1" stroke-width="3"/><rect x="42" y="156" width="46" height="8" rx="3" fill="#cbd5e1"/>
${tank(190, 'warm')}${tank(300, 'blau')}
${label(65, 40, 'Außen', v[0], 80)}${label(138, 122, 'Vorlauf', v[1], 68)}${label(222, 122, 'Puffer', v[2], 68)}${label(332, 122, 'Warmwasser', v[3], 84)}</svg></ha-card>`;
  }
}

const stateText = (h, id) => { const s = h.states[id]; if (!s) return '–'; if (id.startsWith('calendar.')) return [s.attributes.message, s.attributes.start_time && new Date(s.attributes.start_time.replace(' ', 'T')).toLocaleDateString('de-DE', { weekday: 'short', day: '2-digit', month: '2-digit' })].filter(Boolean).join(' · ') || '–'; return h.formatEntityState ? h.formatEntityState(s) : s.state + ' ' + (s.attributes.unit_of_measurement || ''); };
const warnings = (h, list) => (list || []).filter(w => { const v = Number(h.states[w.e]?.state); return w.v !== '' && w.v != null && !isNaN(v) && (w.op === '<' ? v < Number(w.v) : v > Number(w.v)); });

class HbToday extends HTMLElement {
  setConfig(c) { this.c = c; this.sig = null; if (!this.shadowRoot) this.attachShadow({ mode: 'open' }); }
  getCardSize() { return 6; }
  set hass(h) {
    const c = this.c.look, ids = ['goals', 'waste', 'net', 'warn'].flatMap(k => (c[k] || []).map(x => x.e));
    const sig = ids.map(e => h.states[e]?.last_updated).join(); if (sig === this.sig) return; this.sig = sig;
    const el = (tag, text, cls) => { const e = document.createElement(tag); if (text != null) e.textContent = text; if (cls) e.className = cls; return e; };
    const root = this.shadowRoot; root.textContent = '';
    root.append(el('style', ':host{display:block;padding:10px;max-width:640px;margin:auto}section{background:var(--hf-tile,#1b2744);border-radius:18px;padding:12px;margin-bottom:10px}h3{margin:0 0 4px;font-size:16px}.r{display:flex;gap:8px;flex-wrap:wrap;padding:7px 0}.r span:first-child{flex:1}.bar{flex:1 0 100%;height:8px;border-radius:6px;background:rgba(255,255,255,.1);overflow:hidden}.bar i{display:block;height:100%;background:var(--hf-acc,#ffc83d)}.w{background:#c0392b}'));
    const card = (title, cls) => { const x = el('section', null, cls); x.append(el('h3', title)); root.append(x); return x; };
    const line = (parent, name, value) => { const r = el('div', null, 'r'); r.append(el('span', name), el('b', value)); parent.append(r); return r; };
    const name = x => x.n || h.states[x.e]?.attributes.friendly_name || x.e;
    const bad = warnings(h, c.warn);
    if (bad.length) { const x = card('Achtung', 'w'); for (const w of bad) line(x, name(w), stateText(h, w.e)); }
    if (c.goals?.length) {
      const x = card('Tagesziele');
      for (const g of c.goals) {
        const v = Number(h.states[g.e]?.state), z = Number(g.z), r = line(x, name(g), stateText(h, g.e) + (z ? ' von ' + String(z).replace('.', ',') : ''));
        if (z > 0 && !isNaN(v)) { const bar = el('div', null, 'bar'), i = el('i'); i.style.width = Math.max(0, Math.min(100, v / z * 100)) + '%'; bar.append(i); r.append(bar); }
      }
    }
    for (const [k, title] of [['waste', 'Müllabfuhr'], ['net', 'Netzwerk']]) if (c[k]?.length) { const x = card(title); for (const y of c[k]) line(x, name(y), stateText(h, y.e)); }
  }
}

class HbPanel extends HTMLElement {
  set panel(p) { this.cfg = p.config; this.sig = null; this.draw(); }
  set narrow(n) { this._narrow = n; }
  set hass(h) {
    this.h = h;
    if (!this.loading) { this.loading = true; Promise.all([h.callWS({ type: 'frontend/get_system_data', key: STORE }).then(r => r?.value || {}, () => ({})), window.HomeForgeExtras ? null : import('/homeforge_static/app/extras.js?v=' + VERSION).then(() => import('/homeforge_static/app/builder.js?v=' + VERSION)).then(() => import('/homeforge_static/app/paint.js?v=' + VERSION)).catch(() => {})]).then(([all]) => { this.look = all._look || {}; this.draw(); }); return; }
    if (!this.drawn) this.draw(); else for (const c of this.cards || []) c.hass = h;
  }
  colors(look) {
    for (const [k] of COLORS) if (look[k]) this.style.setProperty('--hf-' + k, look[k]); else this.style.removeProperty('--hf-' + k);
  }
  // Einzelne Werte speichern, ohne die Einstellungsseite zu verlassen
  async store(part) {
    const all = (await this.h.callWS({ type: 'frontend/get_system_data', key: STORE }))?.value || {};
    this.look = { ...(all._look || {}), ...part };
    await this.h.callWS({ type: 'frontend/set_system_data', key: STORE, value: { ...all, _look: this.look } });
  }
  async saveLook(look) {
    try {
      const all = (await this.h.callWS({ type: 'frontend/get_system_data', key: STORE }))?.value || {};
      await this.h.callWS({ type: 'frontend/set_system_data', key: STORE, value: { ...all, _look: look } });
    } catch (e) { return false; }
    this.look = look; this.settings = false; this.draw(); return true;
  }
  settingsPage(all) {
    const page = this.el('div'), look = clone(this.look || {}); page.className = 'set'; look.views ||= {}; look.groups ||= {};
    const card = title => { const c = this.el('section'); c.append(this.el('h3', title)); page.append(c); return c; };
    const line = (parent, text, ...fields) => { const l = this.el('label'); l.append(this.el('span', text), ...fields); parent.append(l); return l; };
    const input = (type, value, fn) => { const i = this.el('input'); i.type = type; if (type === 'checkbox') i.checked = value; else i.value = value; i.oninput = () => fn(type === 'checkbox' ? i.checked : i.value.trim()); return i; };
    const colors = card('Farben');
    for (const [k, text, std] of COLORS) {
      const pick = input('color', look[k] || std, v => { look[k] = v; this.colors(look); });
      const reset = this.el('button', 'Standard'); reset.onclick = e => { e.preventDefault(); delete look[k]; pick.value = std; this.colors(look); };
      line(colors, text, pick, reset);
    }
    const groups = card('Namen der Bereiche oben');
    for (const g of [...new Set(all.map(v => v.group))]) { const i = input('text', look.groups[g] || '', v => { look.groups[g] = v; }); i.placeholder = g; line(groups, g, i); }
    const views = card('Ansichten: Name und Sichtbarkeit');
    for (const v of all) {
      const o = look.views[v.path] ||= {};
      const name = input('text', o.name || '', x => { o.name = x; }); name.placeholder = v.title;
      const shown = input('checkbox', !o.hidden, x => { o.hidden = !x; }); shown.title = 'Anzeigen';
      line(views, v.title, name, shown);
    }
    this.valueSettings(card, line, look);
    this.pushSettings(card, line);
    window.HomeForgeExtras?.settings(this, card, line, look);
    const hint = this.el('p', 'Kacheln, Symbole und einzelne Schaltflächen änderst du auf jeder Seite unten rechts über „Anpassen“.'); page.append(hint);
    const foot = this.el('div'); foot.className = 'foot';
    const ok = this.el('button', 'Speichern'); ok.className = 'on'; ok.onclick = async () => { if (!(await this.saveLook(look))) hint.textContent = 'Speichern ging nicht. Ändern dürfen nur Administratoren.'; };
    const no = this.el('button', 'Abbrechen'); no.onclick = () => { this.settings = false; this.draw(); };
    foot.append(ok, no); page.append(foot); return page;
  }
  el(tag, text) { const e = document.createElement(tag); if (text != null) e.textContent = text; return e; }
  button(text, fn) { const b = this.el('button', text); b.onclick = e => { e.preventDefault(); fn(b); }; return b; }
  field(value, fn, placeholder, type = 'text') { const i = this.el('input'); i.type = type; i.value = value ?? ''; i.placeholder = placeholder || ''; i.oninput = () => fn(i.value.trim()); return i; }
  choice(options, value, fn) {
    const s = this.el('select'); for (const [v, text] of options) { const o = this.el('option', text); o.value = v; s.append(o); }
    s.value = value ?? ''; s.onchange = () => fn(s.value); return s;
  }
  // Auswahl eines Geräts: tippen und aus den Vorschlägen wählen
  picker(value, fn, domains) {
    const id = 'l-' + (domains?.join('-') || 'alle');
    if (!this.shadowRoot.getElementById(id)) {
      const list = this.el('datalist'); list.id = id;
      for (const e of Object.keys(this.h.states).sort()) if (!domains || domains.includes(e.split('.')[0])) { const o = this.el('option', this.h.states[e].attributes.friendly_name || e); o.value = e; list.append(o); }
      this.shadowRoot.append(list);
    }
    const i = this.field(value, fn, 'Gerät suchen'); i.setAttribute('list', id); i.onchange = i.oninput; return i;
  }
  valueSettings(card, line, look) {
    const lists = [
      ['goals', 'Tagesziele', ['sensor', 'number', 'input_number'], x => [this.field(x.z, v => { x.z = v.replace(',', '.'); }, 'Ziel', 'text')]],
      ['waste', 'Müllabfuhr', ['sensor', 'calendar'], () => []],
      ['net', 'Netzwerk überwachen', ['binary_sensor', 'device_tracker', 'sensor', 'switch'], () => []],
      ['warn', 'Grenzwerte (rote Warnung)', ['sensor', 'number', 'input_number'], x => [this.choice([['>', 'über'], ['<', 'unter']], x.op || '>', v => { x.op = v; }), this.field(x.v, v => { x.v = v.replace(',', '.'); }, 'Wert')]],
    ];
    for (const [key, title, domains, extra] of lists) {
      look[key] = look[key] || [];
      const c = card(title), rows = this.el('div');
      const draw = () => {
        rows.textContent = '';
        look[key].forEach((x, i) => {
          const r = this.el('div'); r.className = 'item';
          r.append(this.field(x.n, v => { x.n = v; }, 'Name'), this.picker(x.e, v => { x.e = v; }, domains), ...extra(x), this.button('Entfernen', () => { look[key].splice(i, 1); draw(); }));
          rows.append(r);
        });
      };
      draw(); c.append(rows, this.button('+ Hinzufügen', () => { look[key].push({ n: '', e: '' }); draw(); }));
    }
    look.heat = look.heat || {};
    const heat = card('Temperaturregler');
    for (const [k, text, ph] of [['min', 'Niedrigste Temperatur', 'wie Gerät'], ['max', 'Höchste Temperatur', 'wie Gerät'], ['step', 'Schritt je Tippen', '0,5']])
      line(heat, text, this.field(look.heat[k], v => { look.heat[k] = v.replace(',', '.'); }, ph));
  }
  // Push-Meldungen und Automationen wirken sofort, unabhängig von „Speichern“
  pushSettings(card) {
    const h = this.h;
    const phones = Object.values(h.devices || {}).filter(d => d.identifiers?.some(i => i[0] === 'mobile_app')).map(d => [d.id, d.name_by_user || d.name]);
    const fail = (where, e) => { where.textContent = 'Das hat nicht geklappt: ' + (e?.body?.message || e?.message || 'unbekannter Fehler'); };
    const push = card('Neue Push-Meldung'), form = this.el('div'), note = this.el('p'); push.append(form, note);
    const x = { kind: 'window', e: '', phone: phones[0]?.[0] || '', v: '' };
    const draw = () => {
      form.textContent = ''; const win = x.kind === 'window';
      const r = this.el('div'); r.className = 'item';
      r.append(this.choice([['window', 'Fenster zu lange offen'], ['done', 'Gerät fertig']], x.kind, v => { x.kind = v; x.e = ''; x.v = ''; draw(); }),
        this.picker(x.e, v => { x.e = v; }, win ? ['binary_sensor'] : ['sensor']),
        this.field(x.v, v => { x.v = v.replace(',', '.'); }, win ? 'nach Minuten (15)' : 'fertig unter Watt (5)'),
        this.choice(phones, x.phone, v => { x.phone = v; }),
        this.button('Anlegen', async () => {
          if (!h.states[x.e] || !x.phone) { note.textContent = 'Bitte Gerät und Handy wählen.'; return; }
          const name = h.states[x.e].attributes.friendly_name || x.e;
          const input = win ? { window: x.e, minutes: Number(x.v) || 15, phone: x.phone } : { power: x.e, limit: Number(x.v) || 5, name, phone: x.phone };
          try {
            await h.callApi('POST', 'config/automation/config/homeforge_' + Date.now(), { alias: 'HomeForge: ' + name + (win ? ' offen' : ' fertig'), use_blueprint: { path: 'homeforge/' + (win ? 'fenster_offen.yaml' : 'geraet_fertig.yaml'), input } });
            note.textContent = 'Angelegt. Sie erscheint gleich unten in der Liste.'; setTimeout(list, 1500);
          } catch (e) { fail(note, e); }
        }));
      form.append(r);
    };
    if (phones.length) draw(); else form.append(this.el('p', 'Kein Handy mit der Home-Assistant-App gefunden.'));
    const autos = card('Automationen'), rows = this.el('div'), msg = this.el('p'); let q = '';
    autos.append(this.field('', v => { q = v.toLowerCase(); list(); }, 'Suchen'), rows, msg);
    const list = () => {
      rows.textContent = '';
      const all = Object.keys(this.h.states).filter(e => e.startsWith('automation.')).map(e => this.h.states[e])
        .map(s => ({ s, n: s.attributes.friendly_name || s.entity_id, own: String(s.attributes.id || '').startsWith('homeforge_') }))
        .filter(a => a.n.toLowerCase().includes(q)).sort((a, b) => b.own - a.own || a.n.localeCompare(b.n));
      for (const { s, n, own } of all) {
        const r = this.el('div'); r.className = 'item';
        const on = () => this.h.states[s.entity_id]?.state === 'on';
        const b = this.button(on() ? 'An' : 'Aus', async () => {
          const next = !on();
          try { await h.callService('automation', next ? 'turn_on' : 'turn_off', { entity_id: s.entity_id }); b.textContent = next ? 'An' : 'Aus'; b.className = next ? 'on' : ''; } catch (e) { fail(msg, e); }
        });
        if (on()) b.className = 'on';
        const t = this.el('span', n); r.append(t, b);
        if (own) {
          const path = 'config/automation/config/' + s.attributes.id;
          if (phones.length && !String(s.attributes.id).startsWith('homeforge_bau_')) r.append(this.button('Empfänger', async btn => {
            try {
              const cfg = await h.callApi('GET', path);
              btn.replaceWith(this.choice([['', 'Handy wählen'], ...phones], cfg.use_blueprint.input.phone, async v => {
                if (!v) return; cfg.use_blueprint.input.phone = v;
                try { await h.callApi('POST', path, cfg); msg.textContent = 'Empfänger geändert.'; } catch (e) { fail(msg, e); }
              }));
            } catch (e) { fail(msg, e); }
          }));
          r.append(this.button('Löschen', async btn => {
            if (btn.textContent !== 'Wirklich löschen?') { btn.textContent = 'Wirklich löschen?'; return; }
            try { await h.callApi('DELETE', path); r.remove(); } catch (e) { fail(msg, e); }
          }));
        }
        rows.append(r);
      }
      if (!all.length) rows.append(this.el('p', 'Nichts gefunden.'));
    };
    list();
  }
  draw() {
    if (!this.h || !this.cfg || !this.look) return;
    if (!this.shadowRoot) this.attachShadow({ mode: 'open' });
    const root = this.shadowRoot, look = this.look, extras = window.HomeForgeExtras, base = build(this.cfg, this.h).views;
    const all = extras ? extras.views(base, this.cfg, look, this.h, part => this.store(part)) : base; root.textContent = '';
    this.colors(look);
    let views = all.filter(v => !look.views?.[v.path]?.hidden).map(v => ({ ...v, title: look.views?.[v.path]?.name || v.title }));
    if (!views.length) views = all;
    if (['goals', 'waste', 'net', 'warn'].some(k => look[k]?.length)) views.unshift({ title: 'Heute', group: 'Heute', path: 'heute', cards: [{ type: 'custom:hb-today', look }] });
    this.active = Math.min(this.active || 0, views.length - 1);
    const style = this.el('style', ':host{display:block;min-height:100vh;background:#0b1120;color:#fff;font:14px var(--primary-font-family,sans-serif)}nav{position:sticky;top:0;z-index:20;display:flex;gap:6px;overflow-x:auto;background:#16213a;padding:calc(8px + env(safe-area-inset-top)) 8px 8px}button{flex:none;border:0;border-radius:10px;padding:9px 13px;background:rgba(255,255,255,.1);color:#fff;cursor:pointer}button.on{background:var(--hf-acc,#0a84ff)}.set{padding:10px 10px 40px;max-width:640px;margin:auto}section{background:#1b2744;border-radius:18px;padding:12px;margin-bottom:10px}h3{margin:0 0 6px;font-size:16px}label{display:flex;gap:8px;align-items:center;padding:6px 0}label span{flex:1;min-width:0;overflow-wrap:anywhere}input{background:#2b3352;color:#fff;border:1px solid #555;border-radius:10px;padding:8px;font-size:16px;width:45%}input[type=color]{width:56px;height:38px;padding:2px}input[type=checkbox]{width:22px;height:22px}.foot{display:flex;gap:8px}.item{display:flex;flex-wrap:wrap;gap:6px;align-items:center;border-bottom:1px solid #333;padding:8px 0}.item input,.item select{flex:1 1 140px;width:auto;min-width:0}.item span{flex:1 1 140px;overflow-wrap:anywhere}select{background:#2b3352;color:#fff;border:1px solid #555;border-radius:10px;padding:8px;font-size:16px;max-width:100%}a{flex:none;border-radius:10px;padding:9px 13px;background:rgba(255,255,255,.1);color:#fff;text-decoration:none;margin-left:auto}.sub{display:flex;flex-wrap:wrap;gap:6px;padding:8px 10px 0}.sub[hidden]{display:none}.sub button{border-radius:18px;padding:7px 12px}model-viewer{display:block;width:100%;height:55vh}.empty{padding:20px}');
    const nav = this.el('nav'), menu = this.el('button', '☰');
    menu.onclick = () => this.dispatchEvent(new CustomEvent('hass-toggle-menu', { bubbles: true, composed: true })); nav.append(menu);
    const current = views[this.active].group;
    for (const g of [...new Set(views.map(v => v.group))]) {
      const b = this.el('button', look.groups?.[g] || g); if (g === current && !this.settings) b.className = 'on';
      b.onclick = () => { this.settings = false; this.active = views.findIndex(v => v.group === g); this.draw(); }; nav.append(b);
    }
    if (this.h.user?.is_admin) {
      const b = this.el('button', '⚙ Einstellungen'); if (this.settings) b.className = 'on';
      b.onclick = () => { this.settings = true; this.draw(); }; nav.append(b);
    }
    const help = this.el('a', '❓ Problem melden');
    help.href = 'https://github.com/niklask13/HomeForge/issues/new?template=problem.yml&version=' + encodeURIComponent('HomeForge ' + VERSION + ', Home Assistant ' + (this.h.config?.version || '?'));
    help.target = '_blank'; help.rel = 'noopener noreferrer'; nav.append(help);
    const subnav = this.el('div'); subnav.className = 'sub';
    views.forEach((v, i) => { if (v.group !== current) return; const b = this.el('button', v.title); if (i === this.active) b.className = 'on'; b.onclick = () => { this.active = i; this.draw(); }; subnav.append(b); });
    if (subnav.children.length < 2) subnav.hidden = true;
    const main = this.el('div'); this.cards = [];
    if (this.settings) { subnav.hidden = true; main.append(this.settingsPage(all)); }
    for (const c of this.settings ? [] : views[this.active].cards) {
      if (c.type === 'markdown') { const t = this.el('div', 'Noch nichts ausgewählt. Einstellungen → Geräte & Dienste → HomeForge → Konfigurieren.'); t.className = 'empty'; main.append(t); }
      else if (c.type === 'picture') { const img = this.el('img'); img.src = c.image; img.style.cssText = 'display:block;width:100%;max-height:55vh;object-fit:contain'; main.append(img); }
      else if (c.type === 'model') {
        if (!document.querySelector('script[data-homeforge-3d]')) { const sc = this.el('script'); sc.type = 'module'; sc.dataset.homeforge3d = ''; sc.src = 'https://cdn.jsdelivr.net/npm/@google/model-viewer@4.0.0/dist/model-viewer.min.js'; document.head.append(sc); }
        const mv = this.el('model-viewer'); mv.setAttribute('src', c.src); mv.setAttribute('camera-controls', ''); mv.setAttribute('touch-action', 'pan-y'); mv.setAttribute('alt', '3D-Modell des Hauses'); main.append(mv);
      }
      else { const card = document.createElement(c.type.slice(7)); card.setConfig(c); card.hass = this.h; main.append(card); this.cards.push(card); }
    }
    root.append(style, nav, subnav, main); this.drawn = true;
  }
}
if (typeof customElements !== 'undefined' && !customElements.get('homeforge-panel')) {
  customElements.define('hb-board', HbBoard);
  customElements.define('hb-energy', HbEnergy);
  customElements.define('hb-plant', HbPlant);
  customElements.define('hb-today', HbToday);
  customElements.define('homeforge-panel', HbPanel);
}
if (typeof module !== 'undefined') module.exports = { build, MODS, pack, sceneCalls, powerSensors, limitTemp, warnings };
})();
