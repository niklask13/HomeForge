/* HomeForge – Automationen bauen: beschreiben oder zusammenklicken */
(() => {
const ACT = ['light', 'switch', 'fan', 'input_boolean', 'media_player'];
const nameOf = (h, id) => h.states[id]?.attributes.friendly_name || id;
const dom = id => id.split('.')[0];
const areaOf = (h, id) => { const e = h.entities?.[id]; const a = e?.area_id || h.devices?.[e?.device_id]?.area_id; return a ? h.areas?.[a]?.name || '' : ''; };
const visible = h => Object.keys(h.states).filter(id => { const e = h.entities?.[id]; return !e || (!e.hidden && !e.entity_category); });
const dc = (h, id) => h.states[id].attributes.device_class || '';

// Welche Geräte zu welchem Auslöser bzw. welcher Aktion passen
function pool(h, kind) {
  const f = {
    on: id => ['binary_sensor', 'light', 'switch', 'input_boolean', 'fan', 'media_player', 'cover'].includes(dom(id)),
    above: id => ['sensor', 'number', 'input_number'].includes(dom(id)) && !isNaN(parseFloat(h.states[id].state)),
    done: id => dom(id) === 'sensor' && dc(h, id) === 'power',
    button: id => dom(id) === 'input_button',
    person: id => dom(id) === 'person',
    turn: id => ACT.includes(dom(id)),
    cover: id => dom(id) === 'cover',
    scene: id => dom(id) === 'scene' || dom(id) === 'script',
    vacuum: id => dom(id) === 'vacuum',
    temp: id => dom(id) === 'climate' || (['number', 'input_number'].includes(dom(id)) && /°/.test(h.states[id].attributes.unit_of_measurement || '')),
  }[kind === 'off' ? 'on' : kind === 'below' ? 'above' : ['arrive', 'leave'].includes(kind) ? 'person' : kind];
  return f ? visible(h).filter(f).sort((a, b) => nameOf(h, a).localeCompare(nameOf(h, b))) : [];
}

// ---------- Satzerkennung ----------
const GENERIC = /^(licht|lichter|lampe|decke|sensor|rollladen|rolladen|rollo|fenster|tür|kontakt|bewegung|melder|temperatur|leistung|steckdose|schalter|eg|og|kg)$/;
const words = s => s.toLowerCase().replace(/rolladen/g, 'rollladen').split(/[^a-zäöüß0-9]+/).filter(Boolean);
// Bester Treffer; bei Gleichstand oder nur allgemeinen Wörtern bleibt die Auswahl offen
function match(h, ids, clause, prefer) {
  const text = ' ' + words(clause).join(' ') + ' ', floor = text.match(/ (eg|og|kg) /)?.[1];
  const scored = ids.map(id => {
    const area = areaOf(h, id), all = [...new Set(words(nameOf(h, id) + ' ' + area))];
    let score = 0, special = 0;
    for (const w of all) {
      const hit = w.length > 2 ? text.includes(w) : text.includes(' ' + w + ' ');
      if (hit) { score += w.length; if (!GENERIC.test(w)) special++; } else score -= 0.2;
    }
    if (floor && all.some(w => /^(eg|og|kg)$/.test(w)) && !all.includes(floor)) score -= 50;
    if (prefer?.(id)) score += 2;
    return { id, score, special };
  }).filter(x => x.score > 0).sort((a, b) => b.special - a.special || b.score - a.score);
  if (ids.length === 1) return ids[0];
  const [a, b] = scored;
  if (!a || (!a.special && b) || (b && a.special === b.special && a.score - b.score < 0.1)) return '';
  return a.id;
}
const time = (h, m) => String(Math.min(23, +h)).padStart(2, '0') + ':' + String(Math.min(59, +(m || 0))).padStart(2, '0');

// Name eines Knopfs aus „den knopf test drücke“, „den test knopf“ oder „den testknopf“
const NOISE = /^(den|der|die|das|ein|einen|neuen|ich|wenn|auf|drück\w*|gedrückt|betätig\w*|knopf|button|taster?)$/;
function buttonTrigger(h, t) {
  const m = t.match(/([a-zäöüß0-9]*)(?:knopf|button|taster?)\b/), after = t.slice(m.index + m[0].length).trim().split(/[ ,]+/)[0] || '';
  const before = t.slice(0, m.index).trim().split(/ +/).pop() || '';
  const word = [m[1], after, before].find(w => w && !NOISE.test(w)) || '';
  const clean = w => w.replace(/[^a-zäöüß0-9]/g, '').replace(/(knopf|button|taster?)$/, '');
  const found = word && pool(h, 'button').find(id => clean(nameOf(h, id).toLowerCase()) === word);
  if (found) return { type: 'button', entity: found, newName: '' };
  // „Testknopf“ statt nur „Test“, damit der Knopf nicht mit gleichnamigen Geräten verwechselt wird
  return { type: 'button', entity: '', newName: word ? word.charAt(0).toUpperCase() + word.slice(1) + 'knopf' : 'Mein Knopf' };
}
function parseTrigger(h, t) {
  let m;
  if (/(knopf|button|taster?)\b/.test(t) && /drück|betätig/.test(t)) return buttonTrigger(h, t);
  if (/sonnenuntergang|sonne untergeht|dunkel wird/.test(t)) return { type: 'sunset' };
  if (/sonnenaufgang|sonne aufgeht|hell wird/.test(t)) return { type: 'sunrise' };
  if ((m = t.match(/\bum (\d{1,2})(?:[:.](\d{2}))? ?(uhr)?/))) return { type: 'time', at: time(m[1], m[2]) };
  if (/heim ?komm|nach ?hause|ankomm|ankommt|daheim/.test(t) || /verlässt|verlasse|weggeh|weg ist|aus dem haus/.test(t)) {
    const type = /verl|weg|aus dem haus/.test(t) ? 'leave' : 'arrive', people = pool(h, 'person');
    const me = /\bich\b/.test(t) ? people.find(id => h.states[id].attributes.user_id === h.user?.id) : '';
    return { type, entity: me || match(h, people, t) };
  }
  if ((m = t.match(/(über|mehr als|höher als|wärmer als|heißer als|unter|weniger als|kälter als|niedriger als) (-?\d+(?:[.,]\d+)?)/))) {
    const type = /unter|weniger|kälter|niedriger/.test(m[1]) ? 'below' : 'above';
    const want = /grad|°|warm|kalt|heiß|temperatur/.test(t) ? 'temperature' : /watt|\bw\b|leistung/.test(t) ? 'power' : /akku|batterie|prozent|%/.test(t) ? 'battery' : '';
    const ids = pool(h, 'above').filter(id => !want || dc(h, id) === want);
    return { type, value: Number(m[2].replace(',', '.')), entity: match(h, ids, t.replace(m[0], '')) };
  }
  if (/fertig/.test(t)) return { type: 'done', entity: match(h, pool(h, 'done'), t) };
  const off = /geschlossen|zugemacht|\bzu\b|ausgeht|ausgeschaltet|\baus\b/.test(t), type = off ? 'off' : 'on';
  let ids = pool(h, 'on');
  const classes = /bewegung|jemand|anwesen/.test(t) ? ['motion', 'occupancy', 'presence'] : /fenster/.test(t) ? ['window', 'opening'] : /\btür|haustür|\btor\b|garage/.test(t) ? ['door', 'garage_door', 'opening'] : null;
  if (classes) ids = ids.filter(id => dom(id) === 'binary_sensor' && classes.includes(dc(h, id)));
  return { type, entity: match(h, ids, t) };
}

function parseAction(h, c, last, userName) {
  let m;
  if (/push|nachricht|benachrichtig|bescheid|sag mir|informier|erinner|schick|meld/.test(c)) {
    const text = (c.match(/["„](.+?)["“]/) || c.match(/\bdass (.+)$/) || [])[1] || '';
    const phones = Object.keys(h.services?.notify || {}).filter(s => s.startsWith('mobile_app_'));
    const who = phones.find(s => words(s.replace('mobile_app_', '')).some(w => w.length > 3 && !/phone|iphone|pro|max/.test(w) && c.includes(w)))
      || phones.find(s => userName && s.includes(userName)) || (phones.length === 1 ? phones[0] : '');
    return { type: 'notify', who, text };
  }
  if (/saug/.test(c)) return { type: 'vacuum', entities: [match(h, pool(h, 'vacuum'), c)].filter(Boolean) };
  if (/szene/.test(c)) return { type: 'scene', entities: [match(h, pool(h, 'scene'), c)].filter(Boolean) };
  if ((m = c.match(/auf (\d+(?:[.,]\d+)?) ?(grad|°)/))) return { type: 'temp', value: Number(m[1].replace(',', '.')), entities: [match(h, pool(h, 'temp'), c)].filter(Boolean) };
  const cover = /rol+l?[aä]den|rollo|jalousie|markise|sonnenschutz|beschattung/.test(c) || (/hoch|runter|schlie|öffne/.test(c) && last === 'cover');
  const light = /licht|lampe|leuchte/.test(c);
  let type, kind;
  if (cover) {
    kind = 'cover';
    if ((m = c.match(/(\d{1,3}) ?(%|prozent)/))) type = 'position';
    else type = /runter|schlie|\bzu\b|\bab\b|\brein\b|einfahr/.test(c) ? 'close' : /hoch|öffne|\bauf\b|\braus\b|ausfahr/.test(c) ? 'open' : '';
  } else {
    kind = 'turn';
    type = /\baus\b|ausschalten|ausmachen|abschalten/.test(c) ? 'off' : /\ban\b|\bein\b|einschalten|anmachen|anschalten/.test(c) ? 'on' : '';
  }
  if (!type) return null;
  let ids = pool(h, kind);
  if (light) ids = ids.filter(id => dom(id) === 'light');
  let entities;
  // „alle“ gilt nur für Lichter und Rollläden, nie für Schalter
  if (/\balle\b|sämtliche|überall/.test(c) && (cover || light || /lichter/.test(c))) {
    const named = Object.values(h.areas || {}).filter(a => c.includes(a.name.toLowerCase())).map(a => a.name);
    const floor = c.match(/\b(eg|og|kg)\b/)?.[1];
    entities = ids.filter(id => (cover || dom(id) === 'light') && (!named.length || named.includes(areaOf(h, id))) && (!floor || words(nameOf(h, id) + ' ' + areaOf(h, id)).includes(floor)));
    if (cover && /rol+l?[aä]den|rollo/.test(c)) entities = entities.filter(id => !['awning', 'garage', 'gate', 'door'].includes(dc(h, id)));
  } else entities = [match(h, ids, c, light ? null : id => dom(id) === 'light' && light)].filter(Boolean);
  const action = { type, entities };
  if (type === 'position') action.value = Math.min(100, +m[1]);
  return action;
}

const shorten = s => { s = s.trim(); return s.length > 60 ? s.slice(0, 60).replace(/[\s,]+\S*$/, '') : s; };
// Wochentage aus dem Satz holen („samstag und sonntag“, „montag bis freitag“, „werktags“, „am wochenende“)
const DAYS = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'];
const DAY = '(montag|dienstag|mittwoch|donnerstag|freitag|samstag|sonnabend|sonntag)s?';
const dayIndex = w => w === 'sonnabend' ? 5 : ['montag', 'dienstag', 'mittwoch', 'donnerstag', 'freitag', 'samstag', 'sonntag'].indexOf(w);
function takeDays(t) {
  const days = new Set(), add = (a, b) => { for (let i = a; ; i = (i + 1) % 7) { days.add(i); if (i === b) break; } };
  const lead = '(?:(?:immer |jeden |jede |am |an |von )+)?';
  t = t.replace(new RegExp(lead + '\\b' + DAY + ' bis ' + DAY + '\\b', 'g'), (_, a, b) => { add(dayIndex(a), dayIndex(b)); return ' '; });
  t = t.replace(new RegExp(lead + '\\b' + DAY + '(?:(?:,| und| sowie| oder) (?:am )?' + DAY + ')*\\b', 'g'), m => { for (const x of m.matchAll(new RegExp(DAY, 'g'))) days.add(dayIndex(x[1])); return ' '; });
  t = t.replace(/(?:(?:immer|jedes|am|an) )*(?:wochenenden?)\b/g, () => { add(5, 6); return ' '; });
  t = t.replace(/(?:(?:immer|jeden|an) )*(?:unter der woche|werktags|werktagen|werktag|wochentags)\b/g, () => { add(0, 4); return ' '; });
  t = t.replace(/\b(?:täglich|jeden tag)\b/g, ' ');
  return [t.replace(/\s+/g, ' '), days.size === 7 ? [] : [...days].sort().map(i => DAYS[i])];
}
function parse(h, input) {
  let t = ' ' + input.trim().toLowerCase().replace(/\s+/g, ' ').replace(/[.!]+$/, '') + ' ';
  const model = { name: shorten(input), trigger: { type: '' }, condition: { type: '' }, actions: [], offAfter: 0, days: [] };
  let m;
  [t, model.days] = takeDays(t);
  if ((m = t.match(/ (?:für|nach) (\d+|eine[rn]?) (sekunden?|minuten?|stunden?)(?: wieder(?: aus(?:schalten)?)?)?/))) {
    const n = /^\d/.test(m[1]) ? +m[1] : 1;
    model.offAfter = /stunde/.test(m[2]) ? n * 60 : /sekunde/.test(m[2]) ? n / 60 : n; t = t.replace(m[0], ' ');
  }
  if ((m = t.match(/(?:aber )?(?:nur )?(?:zwischen|von) (\d{1,2})(?:[:.](\d{2}))?(?: uhr)? (?:und|bis) (\d{1,2})(?:[:.](\d{2}))?(?: uhr)?/))) {
    model.condition = { type: 'between', from: time(m[1], m[2]), to: time(m[3], m[4]) }; t = t.replace(m[0], ' ');
  } else if ((m = t.match(/(?:aber )?(?:und )?(?:nur )?(?:wenn es dunkel ist|bei dunkelheit|nachts|in der nacht|im dunkeln)/))) { model.condition = { type: 'night' }; t = t.replace(m[0], ' '); }
  else if ((m = t.match(/(?:nur )?(?:wenn es hell ist|tagsüber|am tag)/))) { model.condition = { type: 'day' }; t = t.replace(m[0], ' '); }
  t = t.replace(/\s+/g, ' ').trim();
  let when = '', then = '';
  if ((m = t.match(/^(?:wenn|sobald|falls) (.+?)(?:,| dann ) ?(.+)$/))) [, when, then] = m;
  else if ((m = t.match(/^(.+?),? (?:wenn|sobald|falls) (.+)$/))) [, then, when] = m;
  else if ((m = t.match(/((?:um \d{1,2}(?:[:.]\d{2})?(?: uhr)?)|(?:bei|nach|zum) sonnen(?:unter|auf)gang)/))) { when = m[1]; then = t.replace(m[1], ' '); }
  else if ((m = t.match(/^(?:wenn|sobald|falls) (.+)$/))) {
    // ohne Komma: vor dem ersten Gerätewort der Aktion trennen
    const cut = m[1].search(/ (?=(?:dann|alle|schalte|mach|fahr|schick|sag) )/);
    when = cut > 0 ? m[1].slice(0, cut) : m[1]; then = cut > 0 ? m[1].slice(cut + 1) : '';
  } else then = t;
  if (when) model.trigger = parseTrigger(h, when.trim());
  if (model.trigger.type === 'button') model.name = (model.trigger.newName || nameOf(h, model.trigger.entity)) + ' gedrückt';
  const userName = words(h.user?.name || '')[0];
  let last = '';
  for (const part of then.replace(/^dann /, '').split(/ und | sowie |, (?!dass)/)) {
    const c0 = part.trim();
    const a = part.trim() && parseAction(h, ' ' + part.trim() + ' ', last, userName);
    if (!a) continue;
    if (a.type === 'notify' && !a.text) a.text = /test.?(push|nachricht)/.test(c0) ? 'Test-Push von HomeForge.' : model.trigger.type === 'done' && model.trigger.entity ? nameOf(h, model.trigger.entity).replace(/ (Leistung|Power)$/i, '') + ' ist fertig.' : 'Ausgelöst: ' + model.name;
    last = ['open', 'close', 'position'].includes(a.type) ? 'cover' : a.type; model.actions.push(a);
  }
  return model;
}

// ---------- KI (nur wenn in Home Assistant eingerichtet) ----------
async function askAI(h, agent, input) {
  const ids = ['turn', 'cover', 'scene', 'vacuum', 'temp', 'person', 'on', 'above'].flatMap(k => pool(h, k));
  const want = words(input).filter(w => w.length > 3);
  const list = [...new Set(ids)].map(id => ({ id, line: id + ' = ' + nameOf(h, id) + (areaOf(h, id) ? ' (' + areaOf(h, id) + ')' : '') }))
    .map(x => ({ ...x, score: want.filter(w => x.line.toLowerCase().includes(w)).length + (/^(light|cover|person)\./.test(x.id) ? 0.5 : 0) }))
    .sort((a, b) => b.score - a.score).slice(0, 350).map(x => x.line);
  const phones = Object.keys(h.services?.notify || {}).filter(s => s.startsWith('mobile_app_'));
  const instructions = `Übersetze den Wunsch in JSON. Antworte nur mit JSON, ohne Erklärung.
Schema: {"name":"","trigger":{"type":"button|time|sunset|sunrise|above|below|on|off|done|arrive|leave","entity":"","value":0,"at":"HH:MM"},"condition":{"type":"|night|day|between","from":"HH:MM","to":"HH:MM"},"actions":[{"type":"on|off|open|close|position|notify|scene|vacuum|temp","entities":[""],"value":0,"who":"","text":""}],"offAfter":0,"days":[]}
days: mon,tue,wed,thu,fri,sat,sun (leer = jeden Tag).
button: Knopf drücken; gibt es ihn noch nicht, entity leer lassen und newName setzen. on/off: an bzw. aus (Bewegung, offen = on). done: Gerät fertig (Leistungssensor). offAfter: Minuten bis wieder aus. who: einer von ${phones.join(', ')}.
Verwende nur entity_ids aus der Liste. Wunsch: ${input}
Liste:
${list.join('\n')}`;
  const r = await h.callWS({ type: 'call_service', domain: 'ai_task', service: 'generate_data', service_data: { task_name: 'HomeForge Automation', entity_id: agent, instructions }, return_response: true });
  const text = String(r?.response?.data ?? '');
  return clean(h, JSON.parse(text.slice(text.indexOf('{'), text.lastIndexOf('}') + 1)));
}
const TRIGGERS = ['button', 'time', 'sunset', 'sunrise', 'above', 'below', 'on', 'off', 'done', 'arrive', 'leave'];
const ACTIONS = { on: 'turn', off: 'turn', open: 'cover', close: 'cover', position: 'cover', notify: null, scene: 'scene', vacuum: 'vacuum', temp: 'temp' };
// Nur Bekanntes übernehmen: erfundene Geräte und Aktionen fallen heraus
function clean(h, raw) {
  const type = TRIGGERS.includes(raw.trigger?.type) ? raw.trigger.type : '';
  const trigger = { ...raw.trigger, type };
  if (trigger.entity && !pool(h, type).includes(trigger.entity)) trigger.entity = '';
  const actions = (Array.isArray(raw.actions) ? raw.actions : []).filter(a => a.type in ACTIONS).map(a => {
    if (a.type === 'notify') return { type: 'notify', who: h.services?.notify?.[a.who] && String(a.who).startsWith('mobile_app_') ? a.who : '', text: String(a.text || '') };
    const ok = pool(h, ACTIONS[a.type]);
    return { type: a.type, value: Number(a.value) || 0, entities: (a.entities || []).filter(id => ok.includes(id)) };
  });
  const condition = ['night', 'day', 'between'].includes(raw.condition?.type) ? raw.condition : { type: '' };
  const days = (Array.isArray(raw.days) ? raw.days : []).filter(d => DAYS.includes(d));
  return { name: String(raw.name || '').slice(0, 60), trigger, condition, actions, offAfter: Number(raw.offAfter) || 0, days };
}

// ---------- Modell → Home-Assistant-Automation ----------
const need = { time: ['at'], sunset: [], sunrise: [], above: ['entity', 'value'], below: ['entity', 'value'], button: [], on: ['entity'], off: ['entity'], done: ['entity'], arrive: ['entity'], leave: ['entity'] };
function missing(m) {
  const out = [], t = m.trigger;
  if (!t.type) out.push('Wann soll es passieren?');
  else if (need[t.type].some(k => t[k] === '' || t[k] == null || (k === 'value' && isNaN(t[k])))) out.push('Beim „Wenn“ fehlt eine Angabe.');
  if (t.type === 'button' && !t.entity && !t.newName?.trim()) out.push('Welcher Knopf? Wähle einen oder gib einen Namen ein.');
  if (!m.actions.length) out.push('Was soll passieren?');
  m.actions.forEach((a, i) => {
    if (a.type === 'notify' ? !a.who || !a.text : !a.entities?.length) out.push('Bei Aktion ' + (i + 1) + ' fehlt ' + (a.type === 'notify' ? 'Empfänger oder Text.' : 'das Gerät.'));
    else if (['position', 'temp'].includes(a.type) && (a.value === '' || isNaN(a.value))) out.push('Bei Aktion ' + (i + 1) + ' fehlt der Wert.');
  });
  return out;
}
const isOpen = (h, id) => dom(id) === 'cover' ? ['open', 'closed'] : ['on', 'off'];
function toConfig(h, m) {
  const t = m.trigger;
  const trigger = t.type === 'time' ? { trigger: 'time', at: t.at + ':00' }
    : t.type === 'sunset' || t.type === 'sunrise' ? { trigger: 'sun', event: t.type }
    : t.type === 'above' || t.type === 'below' ? { trigger: 'numeric_state', entity_id: t.entity, [t.type]: Number(t.value) }
    : t.type === 'button' ? { trigger: 'state', entity_id: t.entity, not_from: ['unavailable'], not_to: ['unavailable', 'unknown'] }
    : t.type === 'done' ? { trigger: 'numeric_state', entity_id: t.entity, below: 5, for: { minutes: 3 } }
    : t.type === 'arrive' ? { trigger: 'state', entity_id: t.entity, to: 'home' }
    : t.type === 'leave' ? { trigger: 'state', entity_id: t.entity, from: 'home' }
    : { trigger: 'state', entity_id: t.entity, from: isOpen(h, t.entity)[t.type === 'on' ? 1 : 0], to: isOpen(h, t.entity)[t.type === 'on' ? 0 : 1] };
  const c = m.condition, conditions = c.type === 'night' ? [{ condition: 'state', entity_id: 'sun.sun', state: 'below_horizon' }]
    : c.type === 'day' ? [{ condition: 'state', entity_id: 'sun.sun', state: 'above_horizon' }]
    : c.type === 'between' ? [{ condition: 'time', after: c.from + ':00', before: c.to + ':00' }] : [];
  if (m.days?.length) conditions.push({ condition: 'time', weekday: m.days });
  const actions = m.actions.flatMap(a => {
    const target = { entity_id: a.entities };
    if (a.type === 'notify') return [{ action: 'notify.' + a.who, data: { title: m.name || 'Zuhause', message: a.text } }];
    if (a.type === 'on' || a.type === 'off') return [{ action: 'homeassistant.turn_' + a.type, target }];
    if (a.type === 'open' || a.type === 'close') return [{ action: 'cover.' + a.type + '_cover', target }];
    if (a.type === 'position') return [{ action: 'cover.set_cover_position', target, data: { position: Number(a.value) } }];
    if (a.type === 'vacuum') return [{ action: 'vacuum.start', target }];
    if (a.type === 'scene') return a.entities.map(id => ({ action: dom(id) + '.turn_on', target: { entity_id: id } }));
    return a.entities.map(id => dom(id) === 'climate' ? { action: 'climate.set_temperature', target: { entity_id: id }, data: { temperature: Number(a.value) } } : { action: dom(id) + '.set_value', target: { entity_id: id }, data: { value: Number(a.value) } });
  });
  const lit = m.actions.filter(a => a.type === 'on').flatMap(a => a.entities);
  if (m.offAfter > 0 && lit.length) actions.push({ delay: { seconds: Math.round(m.offAfter * 60) } }, { action: 'homeassistant.turn_off', target: { entity_id: lit } });
  return { alias: m.name || 'Neue Automation', description: 'Mit HomeForge erstellt', triggers: [trigger], conditions, actions, mode: 'restart' };
}

const api = { parse, toConfig, missing, clean, pool };
if (typeof window !== 'undefined') window.HomeForgeBuilder = api;
if (typeof customElements === 'undefined' || !window.HomeForgeExtras?.kit) return;

// ---------- Oberfläche ----------
const { el, btn, sure, select, Base, errorText } = window.HomeForgeExtras.kit;
const empty = () => ({ name: '', trigger: { type: '' }, condition: { type: '' }, actions: [], offAfter: 0, days: [] });
let draft = empty(), said = '';
const T = [['', 'bitte wählen'], ['button', 'ein Knopf wird gedrückt'], ['time', 'Uhrzeit'], ['sunset', 'Sonnenuntergang'], ['sunrise', 'Sonnenaufgang'], ['on', 'etwas geht an / auf'], ['off', 'etwas geht aus / zu'], ['above', 'Wert steigt über'], ['below', 'Wert fällt unter'], ['done', 'Gerät ist fertig (Strom)'], ['arrive', 'jemand kommt heim'], ['leave', 'jemand geht weg']];
const A = [['on', 'Einschalten'], ['off', 'Ausschalten'], ['open', 'Rollladen auf'], ['close', 'Rollladen zu'], ['position', 'Rollladen auf %'], ['notify', 'Push schicken'], ['scene', 'Szene / Skript'], ['vacuum', 'Saugen starten'], ['temp', 'Temperatur stellen']];
const C = [['', 'immer'], ['night', 'nur wenn es dunkel ist'], ['day', 'nur tagsüber'], ['between', 'nur zwischen']];

class HbBuilder extends Base {
  watch() { return Object.keys(this.h.states).filter(id => id.startsWith('input_button.')); }
  input(value, type, fn, ph) { const i = el('input'); i.type = type; i.value = value ?? ''; i.placeholder = ph || ''; i.oninput = () => fn(i.value); return i; }
  // Auswahl mit Suchfeld, weil es sehr viele Geräte gibt
  picker(ids, value, fn) {
    const box = el('span'), find = el('input'), s = el('select'); find.placeholder = 'Suchen …'; box.className = 'pick';
    const fill = () => {
      s.textContent = ''; const q = find.value.toLowerCase();
      const add = (v, t) => { const o = el('option', t); o.value = v; s.append(o); };
      add('', 'Gerät wählen');
      for (const id of ids) { const a = areaOf(this.h, id), t = nameOf(this.h, id) + (a ? ' · ' + a : ''); if (id === value || (t + ' ' + id).toLowerCase().includes(q)) add(id, t); }
      s.value = value || '';
    };
    find.oninput = fill; s.onchange = () => { value = s.value; fn(value); }; fill(); box.append(find, s); return box;
  }
  draw(root) {
    const h = this.h, m = draft;
    root.append(el('style', '.pick{display:flex;flex:1 1 100%;flex-direction:column;gap:6px}textarea{width:100%;box-sizing:border-box;min-height:76px;background:#2b3352;color:#fff;border:1px solid #555;border-radius:10px;padding:10px;font:16px inherit}.warn{color:#ffb020}'));
    const say = this.card(root, 'Beschreibe, was passieren soll'), box = el('textarea');
    box.value = said; box.placeholder = 'z. B. Wenn Bewegung im Flur, Licht Flur an für 2 Minuten, nur nachts'; box.oninput = () => { said = box.value; };
    const info = el('p');
    const agents = Object.keys(h.states).filter(id => id.startsWith('ai_task.'));
    const make = btn('Automation vorschlagen', async b => {
      if (!said.trim()) return; b.disabled = true; info.textContent = 'Einen Moment …';
      try { draft = agents.length ? await askAI(h, agents[0], said) : parse(h, said); if (!draft.name) draft.name = shorten(said); }
      catch (e) { draft = parse(h, said); this.note = 'Die KI hat nicht geantwortet, ich habe den Satz selbst gelesen.'; }
      this.redraw(); this.shadowRoot.querySelector('.form')?.scrollIntoView({ behavior: 'smooth' });
    }, 'on');
    say.append(box, make, info);
    say.append(el('p', agents.length ? 'Die Beschreibung wird an deine KI (' + nameOf(h, agents[0]) + ') geschickt, zusammen mit den Gerätenamen.' : 'Ohne KI versteht HomeForge einfache Sätze wie „Um 22 Uhr alle Lichter aus“ oder „Wenn die Waschmaschine fertig ist, schick mir eine Push“. Für freie Sätze richte in Home Assistant eine KI mit „AI Task“ ein.'));

    const when = this.card(root, '1. Wenn …'); when.classList.add('form');
    const t = m.trigger;
    this.row(when, 'Auslöser', select(T, t.type, v => { m.trigger = { type: v }; this.redraw(); }));
    if (['on', 'off', 'above', 'below', 'done', 'arrive', 'leave'].includes(t.type)) this.row(when, ['arrive', 'leave'].includes(t.type) ? 'Person' : 'Gerät', this.picker(pool(h, t.type), t.entity, v => { t.entity = v; }));
    if (t.type === 'button') {
      this.row(when, 'Knopf', this.picker(pool(h, 'button'), t.entity, v => { t.entity = v; t.newName = ''; this.redraw(); }));
      if (!t.entity) this.row(when, 'oder neuen Knopf anlegen', this.input(t.newName, 'text', v => { t.newName = v; }, 'Name des Knopfs'));
    }
    if (t.type === 'time') this.row(when, 'Um', this.input(t.at, 'time', v => { t.at = v; }));
    if (t.type === 'above' || t.type === 'below') this.row(when, 'Wert', this.input(t.value, 'number', v => { t.value = v === '' ? '' : Number(v); }));
    this.row(when, 'Nur wenn', select(C, m.condition.type, v => { m.condition = { type: v, from: '22:00', to: '06:00' }; this.redraw(); }));
    if (m.condition.type === 'between') this.row(when, 'Von / bis', this.input(m.condition.from, 'time', v => { m.condition.from = v; }), this.input(m.condition.to, 'time', v => { m.condition.to = v; }));

    m.days ||= [];
    this.row(when, 'An diesen Tagen' + (m.days.length ? '' : ' (jeden Tag)'), ...['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'].map((label, i) => {
      const d = DAYS[i], on = m.days.includes(d);
      return btn(label, () => { m.days = DAYS.filter(x => x === d ? !on : m.days.includes(x)); this.redraw(); }, on ? 'on' : '');
    }));

    const then = this.card(root, '2. Dann …');
    m.actions.forEach((a, i) => {
      const part = el('div'); part.style.borderBottom = '1px solid #ffffff1c';
      this.row(part, 'Aktion ' + (i + 1), select(A, a.type, v => { m.actions[i] = v === 'notify' ? { type: v, who: '', text: '' } : { type: v, entities: [] }; this.redraw(); }), btn('✕', () => { m.actions.splice(i, 1); this.redraw(); }));
      if (a.type === 'notify') {
        const phones = Object.keys(h.services?.notify || {}).filter(s => s.startsWith('mobile_app_'));
        this.row(part, 'An', select([['', 'Handy wählen'], ...phones.map(p => [p, p.replace('mobile_app_', '').replace(/_/g, ' ')])], a.who, v => { a.who = v; }));
        this.row(part, 'Text', this.input(a.text, 'text', v => { a.text = v; }, 'Nachricht'));
      } else {
        a.entities ||= [];
        a.entities.forEach((id, k) => this.row(part, nameOf(h, id), btn('entfernen', () => { a.entities.splice(k, 1); this.redraw(); })));
        this.row(part, a.entities.length ? 'Weiteres Gerät' : 'Gerät', this.picker(pool(h, ACTIONS[a.type]).filter(id => !a.entities.includes(id)), '', v => { if (v) { a.entities.push(v); this.redraw(); } }));
        if (a.type === 'position' || a.type === 'temp') this.row(part, a.type === 'temp' ? 'Temperatur °C' : 'Position % (100 = offen)', this.input(a.value, 'number', v => { a.value = v === '' ? '' : Number(v); }));
      }
      then.append(part);
    });
    then.append(btn('+ Aktion', () => { m.actions.push({ type: 'on', entities: [] }); this.redraw(); }));
    if (m.actions.some(a => a.type === 'on')) this.row(then, 'Nach … Minuten wieder aus (0 = anlassen)', this.input(m.offAfter, 'number', v => { m.offAfter = Number(v) || 0; }));

    const save = this.card(root, '3. Speichern'), out = el('p', this.note || '', 'warn'); this.note = '';
    this.row(save, 'Name', this.input(m.name, 'text', v => { m.name = v; }, 'Name der Automation'));
    save.append(el('p', 'Nach dem Speichern ist die Automation sofort aktiv. Ausschalten oder löschen kannst du sie unter ⚙ Einstellungen → Automationen.'), sure('Automation speichern', async () => {
      const gaps = missing(m); if (gaps.length) { out.textContent = gaps.join(' '); return; }
      try {
        if (m.trigger.type === 'button' && !m.trigger.entity) {
          // Knopf als Helfer anlegen und seine Entität nachschlagen
          const made = await h.callWS({ type: 'input_button/create', name: m.trigger.newName.trim() });
          const entry = (await h.callWS({ type: 'config/entity_registry/list' })).find(e => e.platform === 'input_button' && e.unique_id === made.id);
          m.trigger.entity = entry?.entity_id || 'input_button.' + made.id; m.trigger.newName = '';
        }
        await h.callApi('POST', 'config/automation/config/homeforge_bau_' + Date.now(), toConfig(h, m));
        this.note = '✓ Gespeichert und aktiv.' + (m.trigger.type === 'button' ? ' Deinen Knopf findest du unten unter „Meine Knöpfe“.' : ''); draft = empty(); said = ''; this.redraw();
      } catch (e) { out.textContent = 'Speichern ging nicht: ' + errorText(e); }
    }, 'on'), btn('Verwerfen', () => { draft = empty(); said = ''; this.redraw(); }), out);

    const buttons = pool(h, 'button');
    if (buttons.length) {
      const mine = this.card(root, 'Meine Knöpfe');
      for (const id of buttons) this.row(mine, nameOf(h, id), btn('Drücken', () => this.run('input_button', 'press', { entity_id: id }), 'on'));
    }
  }
}
if (!customElements.get('hb-builder')) customElements.define('hb-builder', HbBuilder);
})();
