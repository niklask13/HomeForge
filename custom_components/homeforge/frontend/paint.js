/* HomeForge – Oberflächen aus einem Foto auf das 3D-Modell übernehmen.
   Das Foto bleibt im Browser; im Modell landen nur Farben oder kleine Ausschnitte. */
(() => {
const KINDS = { floor: 'Boden', wall: 'Wand', door: 'Tür', glass: 'Fenster', soft: 'Sofa/Bett', wood: 'Holz', appl: 'Gerät', white: 'Weißes Teil', dark: 'Dunkles Teil', misc: 'Gegenstand' };
const kindOf = name => String(name).split(':')[0];
const label = name => KINDS[kindOf(name)] || 'Fläche';

function readGlb(buffer) {
  const view = new DataView(buffer);
  if (view.getUint32(0, true) !== 0x46546c67) throw new Error('Das ist keine .glb-Datei.');
  const length = view.getUint32(12, true), doc = JSON.parse(new TextDecoder().decode(new Uint8Array(buffer, 20, length)));
  const start = 20 + length, bin = start + 8 <= buffer.byteLength ? new Uint8Array(buffer.slice(start + 8, start + 8 + view.getUint32(start, true))) : new Uint8Array(0);
  return { doc, bin };
}

function writeGlb({ doc, bin }) {
  const size = Math.ceil(bin.length / 4) * 4;
  doc.buffers = doc.buffers?.length ? doc.buffers : [{}]; doc.buffers[0].byteLength = size;
  let json = new TextEncoder().encode(JSON.stringify(doc));
  const padded = new Uint8Array(Math.ceil(json.length / 4) * 4).fill(32); padded.set(json); json = padded;
  const out = new Uint8Array(28 + json.length + size), view = new DataView(out.buffer);
  [0x46546c67, 2, out.length, json.length, 0x4e4f534a].forEach((v, i) => view.setUint32(i * 4, v, true));
  out.set(json, 20); view.setUint32(20 + json.length, size, true); view.setUint32(24 + json.length, 0x004e4942, true); out.set(bin, 28 + json.length);
  return out;
}

// Nicht mehr benutzte Bilder entfernen, damit die Datei nicht bei jedem Versuch wächst
function prune(model) {
  const { doc } = model, used = new Set((doc.materials || []).map(m => m.pbrMetallicRoughness?.baseColorTexture?.index));
  const dead = (doc.images || []).map((im, i) => i).filter(i => doc.images[i].name === 'hf' && !(doc.textures || []).some((t, k) => t.source === i && used.has(k)));
  for (const i of dead.reverse()) {
    const v = doc.images[i].bufferView, view = doc.bufferViews[v], from = view.byteOffset || 0, len = Math.ceil(view.byteLength / 4) * 4;
    const bin = new Uint8Array(model.bin.length - len); bin.set(model.bin.subarray(0, from)); bin.set(model.bin.subarray(from + len), from); model.bin = bin;
    doc.bufferViews.splice(v, 1);
    for (const b of doc.bufferViews) if ((b.byteOffset || 0) > from) b.byteOffset -= len;
    for (const a of doc.accessors || []) if (a.bufferView > v) a.bufferView--;
    for (const im of doc.images) if (im.bufferView > v) im.bufferView--;
    const textures = doc.textures.map((t, k) => t.source === i ? -1 : k).filter(k => k >= 0);
    for (const m of doc.materials) { const t = m.pbrMetallicRoughness?.baseColorTexture; if (t) t.index = textures.indexOf(t.index); }
    doc.textures = textures.map(k => doc.textures[k]);
    for (const t of doc.textures) if (t.source > i) t.source--;
    doc.images.splice(i, 1);
  }
  for (const k of ['textures', 'images']) if (doc[k] && !doc[k].length) delete doc[k];
}

const linear = c => { c /= 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
const targets = (doc, name, all) => (doc.materials || []).filter(m => m.name === name || (all && kindOf(m.name) === kindOf(name)));
const pbr = m => (m.pbrMetallicRoughness ||= {});
const alpha = m => pbr(m).baseColorFactor?.[3] ?? 1;

function setColor(model, name, rgb, all) {
  for (const m of targets(model.doc, name, all)) { pbr(m).baseColorFactor = [...rgb.map(linear), alpha(m)]; delete pbr(m).baseColorTexture; }
  prune(model);
}

// Muster gibt es nur, wenn die Fläche Texturkoordinaten hat (neu hochgeladene Scans)
const canPattern = (doc, name, all) => {
  const ids = new Set(targets(doc, name, all).map(m => doc.materials.indexOf(m)));
  const parts = (doc.meshes || []).flatMap(m => m.primitives).filter(p => ids.has(p.material));
  return parts.length > 0 && parts.every(p => p.attributes.TEXCOORD_0 != null);
};

function setPattern(model, name, jpeg, all) {
  const { doc } = model, offset = Math.ceil(model.bin.length / 4) * 4, bin = new Uint8Array(offset + Math.ceil(jpeg.length / 4) * 4);
  bin.set(model.bin); bin.set(jpeg, offset); model.bin = bin;
  (doc.bufferViews ||= []).push({ buffer: 0, byteOffset: offset, byteLength: jpeg.length });
  (doc.images ||= []).push({ name: 'hf', mimeType: 'image/jpeg', bufferView: doc.bufferViews.length - 1 });
  // Gespiegelt wiederholen, damit man die Kanten des Ausschnitts kaum sieht
  (doc.samplers ||= []); let sampler = doc.samplers.findIndex(s => s.wrapS === 33648);
  if (sampler < 0) sampler = doc.samplers.push({ wrapS: 33648, wrapT: 33648 }) - 1;
  (doc.textures ||= []).push({ sampler, source: doc.images.length - 1 });
  for (const m of targets(doc, name, all)) { pbr(m).baseColorFactor = [1, 1, 1, alpha(m)]; pbr(m).baseColorTexture = { index: doc.textures.length - 1 }; }
  prune(model);
}

// Der Editor: oben im Modell eine Fläche antippen, darunter im Foto die passende Stelle
function editor({ kit, url, name, save, close }) {
  const { el, btn, select } = kit;
  const box = el('div'), info = el('p', 'Lädt …'), mv = el('model-viewer'), photo = el('canvas'), input = el('input');
  let model, picked = '', all = false, pattern = false, shown = '', from;
  const history = [];
  const show = () => {
    const next = URL.createObjectURL(new Blob([writeGlb(model)], { type: 'model/gltf-binary' }));
    mv.setAttribute('src', next); if (shown) URL.revokeObjectURL(shown); shown = next;
  };
  const done = () => { if (shown) URL.revokeObjectURL(shown); close(); };
  mv.setAttribute('camera-controls', ''); mv.setAttribute('touch-action', 'pan-y'); mv.setAttribute('alt', '3D-Modell');
  mv.style.cssText = 'display:block;width:100%;height:45vh;max-height:420px';
  mv.addEventListener('pointerdown', ev => { from = [ev.clientX, ev.clientY]; });
  mv.addEventListener('click', ev => {
    if (from && Math.hypot(ev.clientX - from[0], ev.clientY - from[1]) > 8) return;
    const hit = mv.materialFromPoint?.(ev.clientX, ev.clientY);
    if (!hit) { info.textContent = 'Bitte direkt auf eine Fläche tippen.'; return; }
    picked = hit.name; info.textContent = '✓ Ausgewählt: ' + label(picked) + '. Tippe jetzt im Foto auf die passende Stelle.';
  });
  input.type = 'file'; input.accept = 'image/*'; photo.style.cssText = 'display:none;width:100%;border-radius:12px;cursor:crosshair';
  input.onchange = () => {
    const file = input.files[0]; if (!file) return;
    const img = new Image(), src = URL.createObjectURL(file);
    img.onload = () => {
      const scale = Math.min(1, 1600 / Math.max(img.width, img.height));
      photo.width = Math.round(img.width * scale); photo.height = Math.round(img.height * scale);
      photo.getContext('2d').drawImage(img, 0, 0, photo.width, photo.height); photo.style.display = 'block'; URL.revokeObjectURL(src);
    };
    img.onerror = () => { info.textContent = 'Dieses Bildformat kann der Browser nicht lesen. Bitte JPG oder PNG.'; URL.revokeObjectURL(src); };
    img.src = src;
  };
  const crop = (x, y) => {
    const side = Math.max(24, Math.round(Math.min(photo.width, photo.height) * 0.2)), c = document.createElement('canvas'); c.width = c.height = 256;
    const sx = Math.max(0, Math.min(photo.width - side, x - side / 2)), sy = Math.max(0, Math.min(photo.height - side, y - side / 2));
    c.getContext('2d').drawImage(photo, sx, sy, side, side, 0, 0, 256, 256);
    return Uint8Array.from(atob(c.toDataURL('image/jpeg', 0.82).split(',')[1]), ch => ch.charCodeAt(0));
  };
  const average = (x, y) => {
    const d = photo.getContext('2d').getImageData(Math.max(0, x - 4), Math.max(0, y - 4), 9, 9).data, sum = [0, 0, 0]; let n = 0;
    for (let i = 0; i < d.length; i += 4) if (d[i + 3]) { sum[0] += d[i]; sum[1] += d[i + 1]; sum[2] += d[i + 2]; n++; }
    return sum.map(v => v / (n || 1));
  };
  photo.onclick = ev => {
    if (!model) return;
    if (!picked) { info.textContent = 'Tippe zuerst oben im Modell auf eine Fläche.'; return; }
    const r = photo.getBoundingClientRect(), x = Math.round((ev.clientX - r.left) / r.width * photo.width), y = Math.round((ev.clientY - r.top) / r.height * photo.height);
    history.push({ doc: JSON.stringify(model.doc), bin: model.bin }); if (history.length > 15) history.shift();
    let note = '✓ Übernommen.';
    if (pattern && canPattern(model.doc, picked, all)) setPattern(model, picked, crop(x, y), all);
    else {
      setColor(model, picked, average(x, y), all);
      if (pattern) note = '✓ Nur die Farbe übernommen. Für Muster bitte die Scan-ZIP neu hochladen.';
    }
    info.textContent = note; show();
  };
  const check = el('input'); check.type = 'checkbox'; check.onchange = () => { all = check.checked; };
  const row = (text, item) => { const r = el('div', null, 'r'); r.append(el('span', text), item); return r; };
  const saveBtn = btn('Speichern', async b => {
    if (!model || b.disabled) return; b.disabled = true; info.textContent = 'Speichert …';
    try { await save(new File([writeGlb(model)], 'haus.glb')); done(); } catch (e) { info.textContent = kit.errorText(e); b.disabled = false; }
  }, 'on');
  box.append(el('p', 'Tippe im Modell auf eine Fläche, dann im Foto auf die Stelle mit der passenden Farbe.'), mv, info,
    row('Übernehmen als', select([['color', 'Nur Farbe'], ['pattern', 'Muster (z. B. Holz, Fliesen)']], 'color', v => { pattern = v === 'pattern'; })),
    row('Auf alle dieser Art (z. B. alle Wände)', check), row('Foto vom Raum', input), photo);
  const actions = el('div', null, 'r');
  actions.append(saveBtn, btn('Rückgängig', () => { const last = history.pop(); if (!last) return; model = { doc: JSON.parse(last.doc), bin: last.bin }; show(); }), btn('Abbrechen', done));
  box.append(actions);
  fetch(url, { cache: 'no-store' }).then(r => { if (!r.ok) throw new Error('Modell nicht gefunden (' + r.status + ')'); return r.arrayBuffer(); })
    .then(b => { model = readGlb(b); info.textContent = 'Tippe oben auf eine Fläche von ' + name + '.'; show(); })
    .catch(e => { info.textContent = kit.errorText(e); });
  return box;
}

window.HomeForgePaint = { readGlb, writeGlb, setColor, setPattern, canPattern, editor };
})();
