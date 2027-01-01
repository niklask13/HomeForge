/* HomeForge – Zusatzansichten: Saugroboter, Akku, Kosten, Archiv, Zeitprogramm, Waschgeräte, Hausbilder, Stockwerke */
(() => {
const el = (tag, text, cls) => { const e = document.createElement(tag); if (text != null) e.textContent = text; if (cls) e.className = cls; return e; };
const btn = (text, fn, cls) => { const b = el('button', text, cls); b.onclick = e => { e.preventDefault(); e.stopPropagation(); fn(b); }; return b; };
// Erst beim zweiten Tippen ausführen
const sure = (text, fn, cls) => btn(text, b => {
  if (b.dataset.armed) { delete b.dataset.armed; b.textContent = text; fn(b); return; }
  b.dataset.armed = '1'; b.textContent = 'Sicher?'; setTimeout(() => { delete b.dataset.armed; b.textContent = text; }, 4000);
}, cls);
const select = (options, value, fn) => {
  const s = el('select'); for (const [v, t] of options) { const o = el('option', t); o.value = v; s.append(o); }
  s.value = value ?? ''; s.onchange = () => fn(s.value); return s;
};
const num = v => v === '' || v == null || isNaN(v) ? null : Number(v);
const fmt = (v, d = 1) => v == null ? '–' : v.toLocaleString('de-DE', { maximumFractionDigits: d, minimumFractionDigits: d });
const nameOf = (h, id) => h.states[id]?.attributes.friendly_name || id;
const text = (h, id) => { const s = h.states[id]; return !s ? '–' : h.formatEntityState ? h.formatEntityState(s) : s.state + ' ' + (s.attributes.unit_of_measurement || ''); };
const errorText = e => e?.body?.message || e?.message || 'unbekannter Fehler';
const css = `:host{display:block;padding:10px;max-width:720px;margin:auto;color:#fff;box-sizing:border-box}
section{background:var(--hf-tile,#1b2744);border:1px solid rgba(255,255,255,.14);border-radius:18px;padding:12px;margin-bottom:10px}h3{margin:0 0 6px;font-size:16px}
.r{display:flex;flex-wrap:wrap;gap:8px;align-items:center;padding:6px 0}.r>span:first-child{flex:1 1 130px;min-width:0;overflow-wrap:anywhere}
button{border:0;border-radius:10px;padding:9px 13px;background:rgba(255,255,255,.12);color:#fff;cursor:pointer;font-size:14px}button.on{background:var(--hf-acc,#ffc83d);color:#111}
select,input{background:#2b3352;color:#fff;border:1px solid #555;border-radius:10px;padding:8px;font-size:16px;max-width:100%}
table{width:100%;border-collapse:collapse;font-size:14px;color:#fff}td,th{text-align:right;padding:5px 3px;border-bottom:1px solid #ffffff1c}td:first-child,th:first-child{text-align:left}
.big{font-size:30px;font-weight:700}.bar{height:12px;border-radius:8px;background:rgba(255,255,255,.1);overflow:hidden}.bar i{display:block;height:100%;background:#3ddc97}
svg{display:block;width:100%;height:110px}.plan{position:relative}.plan img{display:block;width:100%;border-radius:12px}.pin{position:absolute;transform:translate(-50%,-50%);border-radius:20px;background:#0d1630e6;border:1px solid #ffffff55;padding:6px 10px;font-size:12px;white-space:nowrap}`;

class Base extends HTMLElement {
  setConfig(c) { this.c = c; this.sig = null; if (!this.shadowRoot) this.attachShadow({ mode: 'open' }); }
  getCardSize() { return 6; }
  set hass(h) {
    this.h = h; if (this.busy) return;
    const sig = this.watch().map(e => h.states[e]?.last_updated).join(); if (sig === this.sig) return; this.sig = sig; this.redraw();
  }
  watch() { return []; }
  redraw() { this.shadowRoot.textContent = ''; this.shadowRoot.append(el('style', css)); this.draw(this.shadowRoot); }
  card(root, title) { const s = el('section'); if (title) s.append(el('h3', title)); root.append(s); return s; }
  row(parent, label, ...items) { const r = el('div', null, 'r'); r.append(el('span', label), ...items); parent.append(r); return r; }
  async run(domain, service, data) {
    try { await this.h.callService(domain, service, data); this.say(''); } catch (e) { this.say('Das hat nicht geklappt: ' + errorText(e)); }
  }
  say(msg) { let p = this.shadowRoot.querySelector('.msg'); if (!p) { p = el('p', '', 'msg'); this.shadowRoot.append(p); } p.textContent = msg; }
}

const sameDevice = (h, id, domain) => { const d = h.entities?.[id]?.device_id; return d ? Object.values(h.entities).filter(e => e.device_id === d && e.entity_id.startsWith(domain + '.') && h.states[e.entity_id]).map(e => e.entity_id) : []; };

class HbVacuum extends Base {
  watch() { return this.c.items.flatMap(id => [id, ...sameDevice(this.h, id, 'image'), ...sameDevice(this.h, id, 'camera')]); }
  draw(root) {
    const h = this.h; this.rooms ||= new Set();
    for (const id of this.c.items) {
      const s = h.states[id]; if (!s) continue;
      const c = this.card(root, nameOf(h, id));
      this.row(c, text(h, id), ...(s.attributes.battery_level != null ? [el('b', s.attributes.battery_level + ' %')] : []));
      const map = sameDevice(h, id, 'image')[0] || sameDevice(h, id, 'camera')[0], pic = h.states[map]?.attributes.entity_picture;
      if (pic) { const i = el('img'); i.src = pic; i.style.cssText = 'display:block;width:100%;max-height:45vh;object-fit:contain'; c.append(i); }
      const bar = el('div', null, 'r');
      for (const [label, service] of [['Start', 'start'], ['Pause', 'pause'], ['Zur Station', 'return_to_base'], ['Finden', 'locate']]) bar.append(btn(label, () => this.run('vacuum', service, { entity_id: id })));
      c.append(bar);
      const speeds = s.attributes.fan_speed_list;
      if (speeds) this.row(c, 'Saugstärke', select(speeds.map(x => [x, x]), s.attributes.fan_speed, v => this.run('vacuum', 'set_fan_speed', { entity_id: id, fan_speed: v })));
      const areas = Object.values(h.areas || {});
      if (areas.length) {
        c.append(el('h3', 'Räume reinigen'));
        const list = el('div', null, 'r');
        for (const a of areas) list.append(btn(a.name, b => { this.rooms.has(a.area_id) ? this.rooms.delete(a.area_id) : this.rooms.add(a.area_id); b.classList.toggle('on'); }, this.rooms.has(a.area_id) ? 'on' : ''));
        c.append(list, btn('Ausgewählte Räume reinigen', () => {
          if (!this.rooms.size) { this.say('Bitte zuerst Räume antippen.'); return; }
          this.run('vacuum', 'clean_area', { entity_id: id, cleaning_area_id: [...this.rooms] });
        }));
      }
    }
  }
}

// Langzeitwerte aus der Home-Assistant-Statistik: Änderung je Tag oder Monat
async function changes(h, ids, period, start) {
  const list = ids.filter(Boolean); if (!list.length) return {};
  const r = await h.callWS({ type: 'recorder/statistics_during_period', start_time: start.toISOString(), statistic_ids: list, period, types: ['change'], units: { energy: 'kWh' } });
  return Object.fromEntries(list.map(id => [id, (r[id] || []).map(x => ({ t: new Date(x.start), v: x.change || 0 }))]));
}
// Ersparnis: selbst verbrauchter PV-Strom zum Bezugspreis plus Einspeisevergütung
function money(pv, exp, imp, price, feed) {
  const own = pv == null ? null : Math.max(0, pv - (exp || 0));
  return { own, saved: own == null || price == null ? null : own * price, earned: exp == null || feed == null ? null : exp * feed, cost: imp == null || price == null ? null : imp * price };
}

class HbBattery extends Base {
  watch() { return [this.c.soc, this.c.power]; }
  draw(root) {
    const h = this.h, soc = num(h.states[this.c.soc]?.state), ps = h.states[this.c.power];
    const c = this.card(root, 'Akku'), watt = ps && num(ps.state) != null ? num(ps.state) * (ps.attributes.unit_of_measurement === 'kW' ? 1000 : 1) : null;
    c.append(el('div', soc == null ? '–' : Math.round(soc) + ' %', 'big'));
    const bar = el('div', null, 'bar'), i = el('i'); i.style.width = Math.max(0, Math.min(100, soc || 0)) + '%'; bar.append(i); c.append(bar);
    this.row(c, watt == null ? '' : watt > 10 ? 'Lädt' : watt < -10 ? 'Entlädt' : 'Ruht', el('b', watt == null ? '–' : fmt(Math.abs(watt), 0) + ' W'));
    const graph = this.card(root, 'Ladestand der letzten 24 Stunden'); this.graph = graph; this.history(graph);
  }
  async history(box) {
    if (!this.c.soc) return;
    if (!this.points || Date.now() - this.loaded > 300000) {
      try {
        const r = await this.h.callWS({ type: 'history/history_during_period', start_time: new Date(Date.now() - 86400000).toISOString(), entity_ids: [this.c.soc], minimal_response: true, no_attributes: true });
        this.points = (r[this.c.soc] || []).map(x => [(x.lu ?? x.lc) * 1000, num(x.s)]).filter(p => p[1] != null); this.loaded = Date.now();
      } catch (e) { box.append(el('p', 'Kein Verlauf verfügbar.')); return; }
    }
    const from = Date.now() - 86400000, xy = this.points.map(([t, v]) => (Math.max(0, (t - from) / 86400000) * 400).toFixed(1) + ',' + (100 - v).toFixed(1));
    if (xy.length < 2) { box.append(el('p', 'Noch kein Verlauf.')); return; }
    const d = el('div'); d.innerHTML = `<svg viewBox="0 0 400 100" preserveAspectRatio="none"><polyline fill="none" stroke="#3ddc97" stroke-width="2" points="${xy.join(' ')}"/></svg>`; box.append(d);
  }
}

class HbMoney extends Base {
  watch() { return []; }
  draw(root) {
    const m = this.c.money || {}, c = this.card(root, this.c.archive ? 'Archiv' : 'PV-Kosten');
    if (!m.pv && !m.imp && !m.exp) { c.append(el('p', 'Bitte unter ⚙ Einstellungen → PV-Kosten die Zähler (kWh) und Preise eintragen.')); return; }
    this.months ??= false;
    if (this.c.archive) { const r = el('div', null, 'r'); r.append(btn('30 Tage', () => { this.months = false; this.redraw(); }, this.months ? '' : 'on'), btn('12 Monate', () => { this.months = true; this.redraw(); }, this.months ? 'on' : '')); c.append(r); }
    const box = el('div', 'Lädt …'); c.append(box); this.load(box, m);
  }
  async load(box, m) {
    const now = new Date(), month = this.c.archive && this.months;
    const start = this.c.archive ? (month ? new Date(now.getFullYear(), now.getMonth() - 11, 1) : new Date(now.getFullYear(), now.getMonth(), now.getDate() - 29)) : new Date(now.getFullYear(), 0, 1);
    let data;
    try { data = await changes(this.h, [m.pv, m.imp, m.exp], month ? 'month' : 'day', start); }
    catch (e) { box.textContent = 'Keine Statistik verfügbar: ' + errorText(e); return; }
    const sum = (id, from) => !id ? null : (data[id] || []).filter(x => !from || x.t >= from).reduce((a, x) => a + x.v, 0);
    const price = num(m.price), feed = num(m.feed), table = el('table');
    const head = (...cells) => { const r = el('tr'); cells.forEach(t => r.append(el('th', t))); table.append(r); };
    const line = (...cells) => { const r = el('tr'); cells.forEach(t => r.append(el('td', t))); table.append(r); };
    box.textContent = '';
    if (!this.c.archive) {
      const spans = [['Heute', new Date(now.getFullYear(), now.getMonth(), now.getDate())], ['Monat', new Date(now.getFullYear(), now.getMonth(), 1)], ['Jahr', null]];
      const v = spans.map(([, from]) => { const pv = sum(m.pv, from), exp = sum(m.exp, from), imp = sum(m.imp, from); return { pv, exp, imp, ...money(pv, exp, imp, price, feed) }; });
      head('', ...spans.map(s => s[0]));
      for (const [label, k, unit, d] of [['PV-Ertrag', 'pv', ' kWh', 1], ['Selbst genutzt', 'own', ' kWh', 1], ['Eingespeist', 'exp', ' kWh', 1], ['Bezug', 'imp', ' kWh', 1], ['Gespart', 'saved', ' €', 2], ['Vergütung', 'earned', ' €', 2], ['Bezugskosten', 'cost', ' €', 2]])
        line(label, ...v.map(x => x[k] == null ? '–' : fmt(x[k], d) + unit));
    } else {
      const rows = new Map();
      for (const [k, id] of [['pv', m.pv], ['imp', m.imp], ['exp', m.exp]]) for (const x of data[id] || []) { const key = x.t.getTime(); rows.set(key, { ...rows.get(key), [k]: x.v }); }
      head(month ? 'Monat' : 'Tag', 'PV kWh', 'Bezug', 'Einsp.');
      for (const [t, x] of [...rows].sort((a, b) => b[0] - a[0])) line(new Date(t).toLocaleDateString('de-DE', month ? { month: 'short', year: '2-digit' } : { day: '2-digit', month: '2-digit' }), fmt(x.pv ?? null), fmt(x.imp ?? null), fmt(x.exp ?? null));
      if (!rows.size) { box.textContent = 'Noch keine Statistikwerte.'; return; }
    }
    box.append(table);
  }
}

const DAYS = [['mon', 'Mo'], ['tue', 'Di'], ['wed', 'Mi'], ['thu', 'Do'], ['fri', 'Fr'], ['sat', 'Sa'], ['sun', 'So']];
const setCall = (entity, value) => {
  const d = entity.split('.')[0];
  return d === 'water_heater' || d === 'climate' ? { action: d + '.set_temperature', target: { entity_id: entity }, data: { temperature: value } } : { action: d + '.set_value', target: { entity_id: entity }, data: { value } };
};
// Aus den Zeitfenstern wird eine gewöhnliche Home-Assistant-Automation
function planAutomation(plan, name) {
  const slots = plan.slots.filter(s => s.from && s.to && s.days.length && num(s.temp) != null);
  const triggers = [], choose = [];
  slots.forEach((s, i) => {
    for (const [kind, at, value] of [['an', s.from, num(s.temp)], ['aus', s.to, num(plan.low)]]) {
      if (value == null) continue;
      triggers.push({ trigger: 'time', at: at + ':00', id: kind + i });
      choose.push({ conditions: [{ condition: 'trigger', id: kind + i }, { condition: 'time', weekday: s.days }], sequence: [setCall(plan.entity, value)] });
    }
  });
  return { alias: 'HomeForge: Zeitprogramm ' + name, triggers, actions: [{ choose }], mode: 'queued' };
}

class HbProgram extends Base {
  watch() { return this.c.items; }
  draw(root) {
    const h = this.h;
    const temps = this.c.items.filter(id => ['number', 'input_number', 'water_heater', 'climate'].includes(id.split('.')[0]) && h.states[id]);
    if (temps.length) {
      const c = this.card(root, 'Solltemperaturen');
      for (const id of temps) {
        const s = h.states[id], a = s.attributes, heater = id.startsWith('water_heater.') || id.startsWith('climate.');
        const now = num(heater ? a.temperature : s.state); if (now == null) continue;
        const r = el('input'), out = el('b', fmt(now) + (/°/.test(a.unit_of_measurement || '') || heater ? ' °C' : ''));
        r.type = 'range'; r.min = heater ? a.min_temp : a.min; r.max = heater ? a.max_temp : a.max; r.step = heater ? 0.5 : a.step || 1; r.value = now; r.style.width = '100%';
        r.onpointerdown = () => { this.busy = true; }; r.onpointerup = r.onpointercancel = () => { this.busy = false; };
        r.oninput = () => { out.textContent = fmt(Number(r.value)); };
        const ok = sure('Übernehmen', () => { this.busy = false; const x = setCall(id, Number(r.value)); const [d, sv] = x.action.split('.'); this.run(d, sv, { ...x.target, ...x.data }); });
        this.row(c, nameOf(h, id), out, ok); c.append(r);
      }
    }
    this.program(root, temps);
  }
  program(root, temps) {
    const h = this.h, c = this.card(root, 'Zeitprogramm');
    if (!temps.length) { c.append(el('p', 'Dafür braucht die Wärmepumpe ein Gerät mit einstellbarer Temperatur.')); return; }
    if (!h.user?.is_admin) { c.append(el('p', 'Ändern dürfen nur Administratoren.')); return; }
    this.plan ||= JSON.parse(JSON.stringify(this.c.plan || { entity: temps[0], low: '', slots: [] }));
    const p = this.plan, change = () => { this.busy = true; };
    const time = (value, fn) => { const i = el('input'); i.type = 'time'; i.value = value || ''; i.onchange = () => { change(); fn(i.value); }; return i; };
    const number = (value, fn, ph) => { const i = el('input'); i.value = value ?? ''; i.placeholder = ph; i.inputMode = 'decimal'; i.style.width = '110px'; i.oninput = () => { change(); fn(i.value.replace(',', '.')); }; return i; };
    this.row(c, 'Gerät', select(temps.map(id => [id, nameOf(h, id)]), p.entity, v => { change(); p.entity = v; }));
    this.row(c, 'Außerhalb der Zeiten', number(p.low, v => { p.low = v; }, '°C'));
    p.slots.forEach((s, i) => {
      const days = el('div', null, 'r');
      for (const [k, label] of DAYS) days.append(btn(label, b => { change(); s.days = s.days.includes(k) ? s.days.filter(x => x !== k) : [...s.days, k]; b.classList.toggle('on'); }, s.days.includes(k) ? 'on' : ''));
      const times = el('div', null, 'r');
      times.append(time(s.from, v => { s.from = v; }), el('span', 'bis'), time(s.to, v => { s.to = v; }), number(s.temp, v => { s.temp = v; }, '°C'), btn('Entfernen', () => { change(); p.slots.splice(i, 1); this.redraw(); }));
      c.append(days, times);
    });
    const bar = el('div', null, 'r');
    bar.append(btn('+ Zeitfenster', () => { change(); p.slots.push({ days: DAYS.map(d => d[0]), from: '06:00', to: '08:00', temp: '' }); this.redraw(); }), sure('Speichern', () => this.save(), 'on'));
    c.append(bar);
  }
  async save() {
    const p = this.plan, auto = planAutomation(p, nameOf(this.h, p.entity)), path = 'config/automation/config/homeforge_zeitprogramm';
    try {
      if (auto.triggers.length) await this.h.callApi('POST', path, auto);
      else if (this.c.plan?.slots?.length) await this.h.callApi('DELETE', path);
      await this.c.store({ plan: p }); this.c.plan = p; this.busy = false;
      this.say(auto.triggers.length ? 'Gespeichert. Es läuft als Automation in Home Assistant.' : 'Kein vollständiges Zeitfenster, es läuft nichts.');
    } catch (e) { this.say('Das hat nicht geklappt: ' + errorText(e)); }
  }
}

// Geräte zu den gewählten Einträgen, je Gerät eine Karte
function byDevice(h, ids) {
  const out = new Map();
  for (const id of ids) {
    const d = h.entities?.[id]?.device_id || id; if (out.has(d)) continue;
    const all = h.entities?.[id]?.device_id ? Object.values(h.entities).filter(e => e.device_id === d && !e.hidden).map(e => e.entity_id) : [id];
    out.set(d, all.filter(e => h.states[e] && h.states[e].state !== 'unavailable'));
  }
  return out;
}

class HbLaundry extends Base {
  watch() { return [...byDevice(this.h, this.c.items).values()].flat(); }
  draw(root) {
    const h = this.h;
    for (const [device, ids] of byDevice(h, this.c.items)) {
      if (!ids.length) continue;
      const c = this.card(root, h.devices?.[device]?.name_by_user || h.devices?.[device]?.name || nameOf(h, device));
      const of = d => ids.filter(id => id.startsWith(d + '.'));
      for (const id of of('sensor')) if (!h.entities?.[id]?.entity_category) this.row(c, nameOf(h, id), el('b', text(h, id)));
      for (const id of of('select')) this.row(c, nameOf(h, id), select((h.states[id].attributes.options || []).map(o => [o, h.formatEntityState?.(h.states[id], o) || o]), h.states[id].state, v => this.run('select', 'select_option', { entity_id: id, option: v })));
      for (const id of of('switch')) this.row(c, nameOf(h, id), sure(h.states[id].state === 'on' ? 'An' : 'Aus', () => this.run('switch', 'toggle', { entity_id: id }), h.states[id].state === 'on' ? 'on' : ''));
      const bar = el('div', null, 'r');
      for (const id of of('button')) bar.append(sure(nameOf(h, id), () => this.run('button', 'press', { entity_id: id })));
      c.append(bar);
    }
  }
}

const SLOTS = [['std', 'Standard'], ['fru', 'Frühling'], ['som', 'Sommer'], ['her', 'Herbst'], ['win', 'Winter'], ['wei', 'Weihnachten'], ['sil', 'Silvester']];
function season(date) {
  const m = date.getMonth() + 1, d = date.getDate();
  if ((m === 12 && d >= 27) || (m === 1 && d <= 2)) return 'sil';
  if (m === 12) return 'wei';
  return m >= 3 && m <= 5 ? 'fru' : m >= 6 && m <= 8 ? 'som' : m >= 9 && m <= 11 ? 'her' : 'win';
}
// Passendes Bild: Jahreszeit und Tageszeit, sonst Standard
function houseImage(images, date, night) {
  const s = season(date), list = night ? [s + '_n', 'std_n', s, 'std'] : [s, 'std'];
  return list.map(k => images?.[k]).find(Boolean);
}

async function upload(h, file) {
  const body = new FormData(); body.append('file', file);
  const r = await h.fetchWithAuth('/api/image/upload', { method: 'POST', body });
  if (!r.ok) throw new Error('Hochladen abgelehnt (' + r.status + ')');
  return `/api/image/serve/${(await r.json()).id}/original`;
}

async function uploadModel(h, file, extra) {
  const body = new FormData(); body.append('file', file);
  const r = await h.fetchWithAuth('/api/file_upload', { method: 'POST', body });
  if (!r.ok) throw new Error('Hochladen abgelehnt (' + r.status + ')');
  return h.callWS({ type: 'homeforge/house_model', file_id: (await r.json()).file_id, ...extra });
}

const isModel = f => /\.(glb|zip)$/i.test(f.name);
const load3d = () => {
  if (document.querySelector('script[data-homeforge-3d]')) return;
  const sc = el('script'); sc.type = 'module'; sc.dataset.homeforge3d = ''; sc.src = 'https://cdn.jsdelivr.net/npm/@google/model-viewer@4.0.0/dist/model-viewer.min.js'; document.head.append(sc);
};

class HbFloor extends Base {
  watch() { return this.c.floor.pins.map(p => p.e); }
  draw(root) {
    const h = this.h, f = this.c.floor, c = this.card(root, f.n || 'Stockwerk');
    const add = async pos => {
      f.pins = f.pins.filter(p => p.e !== this.place);
      f.pins.push({ e: this.place, ...pos });
      this.place = ''; this.busy = false; try { await this.c.store(); } catch (e) { this.say('Speichern ging nicht.'); } this.redraw();
    };
    const pinFor = p => {
      const s = h.states[p.e]; if (!s) return null;
      const d = p.e.split('.')[0], on = s.state === 'on' || s.state === 'open';
      return btn((s.attributes.friendly_name || p.e) + (d === 'sensor' ? ' ' + text(h, p.e) : ''), () => {
        if (d === 'light') this.run(d, 'toggle', { entity_id: p.e });
        else this.dispatchEvent(new CustomEvent('hass-more-info', { detail: { entityId: p.e }, bubbles: true, composed: true }));
      }, on ? 'pin on' : 'pin');
    };
    if (this.paint) { c.append(this.paint); return; }
    if (f.model) {
      load3d();
      // Der Betrachter bleibt erhalten, damit Drehung und Zoom beim Aktualisieren stehen bleiben
      if (this.mv?.getAttribute('src') !== f.model) {
        const mv = this.mv = el('model-viewer'); let from;
        mv.setAttribute('src', f.model); mv.setAttribute('camera-controls', ''); mv.setAttribute('touch-action', 'pan-y'); mv.setAttribute('alt', '3D-Modell ' + (f.n || 'Stockwerk'));
        mv.style.cssText = 'display:block;width:100%;height:60vh;max-height:520px';
        mv.addEventListener('pointerdown', ev => { from = [ev.clientX, ev.clientY]; });
        mv.addEventListener('click', ev => {
          if (!this.place || ev.target !== mv || (from && Math.hypot(ev.clientX - from[0], ev.clientY - from[1]) > 8)) return;
          const hit = mv.positionAndNormalFromPoint?.(ev.clientX, ev.clientY);
          if (!hit) { this.say('Bitte direkt auf das Modell tippen.'); return; }
          this.add({ p: String(hit.position), n: String(hit.normal) });
        });
      }
      this.add = add; this.mv.textContent = '';
      f.pins.forEach((p, i) => {
        const pin = p.p && pinFor(p); if (!pin) return;
        pin.slot = 'hotspot-' + i + '-' + p.e.replace('.', '-'); pin.dataset.position = p.p; pin.dataset.normal = p.n; this.mv.append(pin);
      });
      c.append(this.mv);
    } else {
      const box = el('div', null, 'plan'), img = el('img');
      img.src = f.img; box.append(img);
      if (this.place) img.onclick = ev => {
        const r = img.getBoundingClientRect();
        add({ x: Math.round((ev.clientX - r.left) / r.width * 1000) / 10, y: Math.round((ev.clientY - r.top) / r.height * 1000) / 10 });
      };
      for (const p of f.pins) {
        const pin = p.x != null && pinFor(p); if (!pin) continue;
        pin.style.left = p.x + '%'; pin.style.top = p.y + '%'; box.append(pin);
      }
      c.append(box);
    }
    if (!h.user?.is_admin) return;
    if (f.model && window.HomeForgePaint) this.row(c, 'Aussehen', btn('🎨 Oberflächen aus Foto', () => {
      const leave = () => { this.paint = null; this.busy = false; this.sig = null; this.redraw(); };
      this.paint = window.HomeForgePaint.editor({
        kit: api.kit, url: f.model, name: f.n || 'Stockwerk', close: leave,
        save: async file => { f.model = (await uploadModel(this.h, file, { floor: true })).url; await this.c.store(); },
      });
      this.redraw(); this.busy = true;
    }));
    const all = Object.keys(h.states).filter(id => ['light', 'cover', 'climate', 'switch', 'sensor', 'binary_sensor'].includes(id.split('.')[0]) && !h.entities?.[id]?.entity_category);
    this.row(c, this.place ? 'Jetzt auf die Stelle tippen' : f.model ? 'Gerät auf das Modell setzen' : 'Gerät auf das Bild setzen', select([['', 'Gerät wählen'], ...all.map(id => [id, nameOf(h, id)]).sort((a, b) => a[1].localeCompare(b[1]))], this.place || '', v => { this.place = v; this.busy = false; this.redraw(); this.busy = !!v; }));
    if (f.pins.length) this.row(c, 'Zuletzt gesetztes Gerät', sure('Entfernen', async () => { f.pins.pop(); try { await this.c.store(); } catch (e) { this.say('Speichern ging nicht.'); } this.redraw(); }));
  }
}

// Ergänzt die Ansichten der Oberfläche
function views(list, cfg, look, h, store) {
  const card = (type, data) => ({ type: 'custom:hb-' + type, ...data });
  const items = k => (cfg[k + '_entities'] || []).filter(id => h.states[id]);
  const at = path => list.find(v => v.path === path);
  const add = (path, title, group, cards) => list.push({ title, path, group, cards });
  const vac = items('vacuum').filter(id => id.startsWith('vacuum.'));
  if (cfg.vacuum && vac.length && at('sauger')) { at('sauger').cards.unshift(card('vacuum', { items: vac })); at('sauger').panel = false; }
  if (cfg.laundry && items('laundry').length && at('waschraum')) at('waschraum').cards = [card('laundry', { items: items('laundry') })];
  if (cfg.heatpump && at('waermepumpe')) at('waermepumpe').cards.push(card('program', { items: [...items('heatpump'), ...(cfg.heatpump_control || [])].filter((x, i, a) => a.indexOf(x) === i), plan: look.plan, store }));
  if (cfg.energy) {
    add('akku', 'Akku', 'Energie', [card('battery', { soc: cfg.energy_soc, power: cfg.energy_battery })]);
    add('kosten', 'PV-Kosten', 'Energie', [card('money', { money: look.money })]);
    add('archiv', 'Archiv', 'Energie', [card('money', { money: look.money, archive: true })]);
    const energy = at('energie');
    if (energy && look.images) {
      const pic = houseImage(look.images, new Date(), h.states['sun.sun']?.state === 'below_horizon');
      if (pic) energy.cards = energy.cards.map(c => c.type === 'custom:hb-energy' ? { ...c, image: pic } : c);
    }
  }
  if (h.user?.is_admin) add('bauen', 'Neue Automation', 'Automationen', [card('builder', {})]);
  (look.floors || []).forEach((f, i) => { if (f.img || f.model) add('stockwerk' + i, f.n || 'Stockwerk ' + (i + 1), 'Stockwerke', [card('floor', { floor: f, store: () => store({ floors: look.floors }) })]); });
  return list;
}

// Abschnitte auf der Einstellungsseite
function settings(panel, card, line, look) {
  look.money ||= {}; look.images ||= {}; look.floors ||= [];
  const h = () => panel.h;
  const cost = card('PV-Kosten');
  for (const [k, label] of [['pv', 'Zähler PV-Ertrag (kWh)'], ['imp', 'Zähler Netzbezug (kWh)'], ['exp', 'Zähler Einspeisung (kWh)']]) line(cost, label, panel.picker(look.money[k], v => { look.money[k] = v; }, ['sensor']));
  for (const [k, label, ph] of [['price', 'Strompreis (€ je kWh)', '0,32'], ['feed', 'Vergütung (€ je kWh)', '0,08']]) line(cost, label, panel.field(look.money[k], v => { look.money[k] = v.replace(',', '.'); }, ph));
  const file = (current, done) => {
    const box = el('span'), input = el('input'), state = el('b', current ? '✓ ' : ''); input.type = 'file'; input.accept = 'image/jpeg,image/png,image/gif';
    input.onchange = async () => { if (!input.files[0]) return; state.textContent = 'Lädt … '; try { done(await upload(h(), input.files[0])); state.textContent = '✓ '; } catch (e) { state.textContent = errorText(e) + ' '; } };
    box.append(state, input); return box;
  };
  const model = card('3D-Modell des Hauses');
  model.append(el('p', '.glb-Datei oder die ZIP aus der Scan-App wählen. Sie wird sofort gespeichert und erscheint oben unter „Haus“.'));
  const input = el('input'), info = el('p', panel.cfg?.house_model ? '✓ Ein Modell ist hinterlegt.' : ''), remove = btn('Modell entfernen', async b => {
    if (b.textContent !== 'Wirklich?') { b.textContent = 'Wirklich?'; return; }
    try { await h().callWS({ type: 'homeforge/house_model' }); info.textContent = 'Entfernt.'; b.hidden = true; } catch (e) { info.textContent = errorText(e); }
  });
  input.type = 'file'; input.accept = '.glb,.zip'; remove.hidden = !panel.cfg?.house_model;
  input.onchange = async () => {
    const f = input.files[0]; if (!f) return;
    if (!isModel(f)) { info.textContent = 'Bitte eine .glb-Datei oder die ZIP aus der Scan-App wählen.'; return; }
    info.textContent = 'Lädt …';
    try {
      await uploadModel(h(), f);
      info.textContent = '✓ Gespeichert.'; remove.hidden = false;
    } catch (e) { info.textContent = errorText(e); }
  };
  model.append(input, info, remove);
  const pics = card('Hausbilder nach Jahreszeit (Energiefluss)');
  pics.append(el('p', 'Fehlt ein Bild, wird „Standard“ gezeigt. Nachtbilder erscheinen nach Sonnenuntergang.'));
  for (const [k, label] of SLOTS) for (const [suffix, time] of [['', 'Tag'], ['_n', 'Nacht']]) {
    const key = k + suffix, r = line(pics, label + ' · ' + time, file(look.images[key], url => { look.images[key] = url; }));
    r.append(btn('✕', () => { delete look.images[key]; r.querySelector('b').textContent = ''; }));
  }
  // Ein Stockwerk nimmt ein Bild oder ein 3D-Modell
  const floorFile = f => {
    const box = el('span'), input = el('input'), state = el('b', f.model ? '✓ 3D ' : f.img ? '✓ Bild ' : '');
    input.type = 'file'; input.accept = 'image/jpeg,image/png,image/gif,.glb,.zip';
    input.onchange = async () => {
      const x = input.files[0]; if (!x) return; state.textContent = 'Lädt … ';
      try {
        if (isModel(x)) { f.model = (await uploadModel(h(), x, { floor: true })).url; f.img = ''; state.textContent = '✓ 3D '; }
        else { f.img = await upload(h(), x); f.model = ''; state.textContent = '✓ Bild '; }
      } catch (e) { state.textContent = errorText(e) + ' '; }
    };
    box.append(state, input); return box;
  };
  const floors = card('Stockwerke mit Bedienung'), rows = el('div');
  floors.append(el('p', 'Lade je Stockwerk ein Bild (Grundriss) oder ein 3D-Modell (.glb oder ZIP aus der Scan-App) hoch. Nach dem Speichern setzt du die Geräte direkt darauf.'), rows);
  const draw = () => {
    rows.textContent = '';
    look.floors.forEach((f, i) => {
      const r = el('div', null, 'item');
      r.append(panel.field(f.n, v => { f.n = v; }, 'Name, z. B. Erdgeschoss'), floorFile(f), btn('Entfernen', b => { if (b.textContent !== 'Wirklich?') { b.textContent = 'Wirklich?'; return; } look.floors.splice(i, 1); draw(); }));
      rows.append(r);
    });
  };
  draw(); floors.append(btn('+ Stockwerk', () => { look.floors.push({ n: '', img: '', pins: [] }); draw(); }));
}

const api = { views, settings, money, season, houseImage, planAutomation, kit: { el, btn, sure, select, Base, errorText } };
if (typeof customElements !== 'undefined') {
  for (const [name, type] of [['vacuum', HbVacuum], ['battery', HbBattery], ['money', HbMoney], ['program', HbProgram], ['laundry', HbLaundry], ['floor', HbFloor]]) if (!customElements.get('hb-' + name)) customElements.define('hb-' + name, type);
  window.HomeForgeExtras = api;
}
if (typeof module !== 'undefined') module.exports = api;
})();
