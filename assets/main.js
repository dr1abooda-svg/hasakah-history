'use strict';

const byId = (id) => document.getElementById(id);
const number = (value) => new Intl.NumberFormat('ar-SY').format(value);
const readingKey = 'hasakah-history:reading';
const draftKey = 'hasakah-history:draft';
const validArticle = /^article-[a-z0-9-]+\.html$/;

function take(key, fallback) {
  try { return JSON.parse(localStorage.getItem(key)) ?? fallback; }
  catch { return fallback; }
}
function keep(key, value) {
  try { localStorage.setItem(key, JSON.stringify(value)); return true; }
  catch { return false; }
}
function link(url, label) {
  const a = document.createElement('a');
  a.href = url;
  a.textContent = label;
  return a;
}
async function copy(text, status) {
  try {
    await navigator.clipboard.writeText(text);
    status.textContent = 'نُسخ النصّ.';
  } catch {
    const field = document.createElement('textarea');
    field.value = text;
    field.readOnly = true;
    field.setAttribute('aria-label', 'نصّ قابل للنسخ اليدوي');
    status.textContent = 'حدّدنا النصّ. يمكنك نسخه من جهازك.';
    status.append(field);
    field.focus();
    field.select();
  }
}
function copyButtons() {
  document.querySelectorAll('[data-copy]').forEach((button) => {
    const status = document.createElement('span');
    status.setAttribute('role', 'status');
    button.after(status);
    button.addEventListener('click', () => copy(button.dataset.copy, status));
  });
  document.querySelectorAll('[data-print]').forEach((button) => button.addEventListener('click', () => print()));
}
function reading() {
  const button = document.querySelector('[data-save]');
  const list = byId('saved-list');
  function getSaved() {
    const stored = take(readingKey, []);
    return Array.isArray(stored) ? stored.filter(({ path, title }) => validArticle.test(path) && typeof title === 'string') : [];
  }
  function render() {
    const saved = getSaved();
    const active = button && saved.some((item) => item.path === button.dataset.save);
    if (button) {
      button.textContent = active ? 'أزل من قائمة القراءة' : 'احفظ للقراءة';
      button.setAttribute('aria-pressed', String(active));
    }
    if (!list) return;
    byId('saved-empty').hidden = saved.length > 0;
    list.replaceChildren(...saved.map(({ path, title, hash }) => {
      const item = document.createElement('li');
      item.append(link(path + (/^#[a-z0-9-]+$/.test(hash) ? hash : ''), title));
      return item;
    }));
  }
  button?.addEventListener('click', () => {
    const path = button.dataset.save;
    const items = getSaved();
    const found = items.some((entry) => entry.path === path);
    const sections = [...document.querySelectorAll('.chapter[id]')];
    const current = sections.filter((entry) => entry.getBoundingClientRect().top < 200).at(-1);
    const hash = current ? '#' + current.id : location.hash;
    const saved = found ? items.filter((entry) => entry.path !== path) : [{ path, title: button.dataset.title, hash }, ...items];
    if (keep(readingKey, saved)) render();
    else button.textContent = 'لم يتاح الحفظ على هذا الجهاز';
  });
  render();
}
function folded(text) {
  return text.toLowerCase().normalize('NFKC').replace(/[\p{M}ـ]/gu, '')
    .replace(/[أإآٱ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه')
    .replace(/[٠-٩۰-۹]/g, (digit) => String('٠١٢٣٤٥٦٧٨٩۰۱۲۳۴۵۶۷۸۹'.indexOf(digit) % 10));
}
function search() {
  const input = byId('lookup');
  if (!input) return;
  const button = byId('lookup-go');
  const rows = window.archiveSearch;
  const params = new URLSearchParams(location.search);
  const target = byId('search-results');
  if (!target) {
    const go = () => {
      const query = input.value.trim();
      location.href = 'search.html' + (query ? '?' + new URLSearchParams({ q: query }) : '');
    };
    button.addEventListener('click', go);
    input.addEventListener('keydown', (event) => { if (event.key === 'Enter') go(); });
    return;
  }
  const filters = ['kind', 'period', 'place', 'axis'].map((key) => [key, byId('filter-' + key)]);
  for (const [key, filter] of filters) {
    const values = [...new Set(rows.map((row) => row[key]).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'ar'));
    filter.append(...values.map((value) => new Option(value, value)));
    if (values.includes(params.get(key))) filter.value = params.get(key);
  }
  input.value = params.get('q') ?? '';
  const prepared = rows.map((row) => {
    const fields = [row.title, row.summary, row.terms ?? ''];
    return { row, fields, folded: fields.map(folded) };
  });
  const status = byId('search-status');
  function results() {
    const tokens = folded(input.value.trim()).split(/\s+/).filter(Boolean);
    const matching = prepared.filter((entry) => filters.every(([key, select]) => !select.value || entry.row[key] === select.value) &&
      tokens.every((token) => entry.folded.some((field) => field.includes(token))));
    target.replaceChildren(...matching.map(({ row, fields, folded: normalized }) => {
      const card = document.createElement('article');
      card.className = 'card';
      const type = document.createElement('small');
      type.textContent = row.kind + (row.place ? ' · ' + row.place : '');
      const title = document.createElement('h3');
      title.append(link(row.path, row.title));
      const summary = document.createElement('p');
      summary.textContent = row.summary;
      card.append(type, title, summary);
      if (tokens.length) {
        const field = normalized.findIndex((value) => tokens.every((token) => value.includes(token)));
        const match = document.createElement('small');
        match.className = 'why';
        const first = Math.max(0, normalized[Math.max(field, 0)].indexOf(tokens[0]) - 28);
        const sample = field === 2 ? fields[2].slice(first, first + 100).trim() : '';
        match.textContent = ['مطابقة في العنوان', 'مطابقة في الخلاصة', 'مطابقة في الشاهد أو المتن'][field] ?? 'مطابقة في أكثر من حقل';
        if (sample) match.textContent += ' · ' + sample;
        card.append(match);
      }
      return card;
    }));
    status.textContent = matching.length ? 'عدد النتائج ' + number(matching.length) : 'لم تُطابق العبارة أيّ مادّة. جرّب رسمًا آخر للاسم أو وسّع المرشّحات.';
    const next = new URLSearchParams();
    if (input.value.trim()) next.set('q', input.value.trim());
    for (const [key, select] of filters) if (select.value) next.set(key, select.value);
    history.replaceState(null, '', location.pathname + (next.size ? '?' + next : ''));
  }
  button.addEventListener('click', results);
  input.addEventListener('input', results);
  input.addEventListener('keydown', (event) => { if (event.key === 'Enter') results(); });
  filters.forEach(([, select]) => select.addEventListener('change', results));
  results();
}

function contributions() {
  const fields = byId('draft-fields');
  if (!fields) return;
  const { version, targets } = window.archiveTargets;
  const select = byId('draft-material');
  const targetMap = new Map(targets.map(({ path, title }) => [path, title]));
  select.append(...targets.map(({ path, title }) => new Option(title, path)));
  const ids = ['kind', 'material', 'title', 'body', 'locator', 'owner', 'credit', 'name', 'read', 'keep', 'show'];
  const nodes = new Map(ids.map((id) => [id, byId('draft-' + id)]));
  const status = byId('draft-status');
  const context = byId('draft-context');
  const output = byId('draft-output');
  const text = byId('draft-text');
  const saved = take(draftKey, null);
  const initial = new URLSearchParams(location.search).get('material');

  if (saved && (!initial || initial === saved.material)) {
    for (const [id, node] of nodes) {
      if (node.type === 'checkbox') node.checked = saved[id] === true;
      else if (typeof saved[id] === 'string') node.value = saved[id];
    }
  }
  if (initial && targetMap.has(initial)) select.value = initial;
  function backLink() {
    context.replaceChildren();
    if (targetMap.has(select.value)) context.append(link(select.value, 'ارجع إلى الموضع'));
    else if (initial && !targetMap.has(initial)) context.textContent = 'هذا الموضع غير متاح. اختر موضعًا من القائمة أو أعدّ مساهمة عامّة.';
  }
  function snapshot() {
    return Object.fromEntries([...nodes].map(([id, node]) => [id, node.type === 'checkbox' ? node.checked : node.value.trim()]));
  }
  function preview() {
    for (const id of ['title', 'body']) {
      const node = nodes.get(id);
      node.setCustomValidity(node.value.trim() ? '' : 'أكمل هذا الحقل.');
      if (!node.reportValidity()) return false;
    }
    const value = snapshot();
    const lines = ['أرشيف الحسكة · مسوّدة مساهمة', 'الإصدار ' + version, value.kind, '', value.title];
    if (targetMap.has(value.material)) lines.push(targetMap.get(value.material), new URL(value.material, location.href).href);
    lines.push('', value.body, '');
    if (value.locator) lines.push('موضع الشاهد · ' + value.locator);
    if (value.owner) lines.push('صاحب الحقّ أو سند الإذن · ' + value.owner);
    lines.push('طريقة النسبة · ' + (value.credit === 'ذكر الاسم أدناه' && value.name ? value.name : 'حجب الاسم'));
    for (const [key, label] of [['read','الاطّلاع'],['keep','الحفظ'],['show','العرض']]) lines.push(label + ' · ' + (value[key] ? 'أذنت به' : 'لم آذن به'));
    text.value = lines.join('\n');
    byId('draft-print').textContent = text.value;
    output.hidden = false;
    return true;
  }
  select.addEventListener('change', backLink);
  fields.addEventListener('input', () => {
    output.hidden = true;
    status.textContent = '';
  });
  byId('draft-preview').addEventListener('click', () => { if (preview()) text.focus(); });
  byId('draft-save').addEventListener('click', () => {
    if (!preview()) return;
    status.textContent = keep(draftKey, snapshot()) ? 'حُفظت المسوّدة في هذا المتصفّح.' : 'لم يتاح الحفظ. يمكنك تنزيل النصّ.';
  });
  byId('draft-rem').addEventListener('click', () => {
    for (const [, node] of nodes) {
      if (node.type === 'checkbox') node.checked = false;
      else if (node.tagName === 'SELECT') node.selectedIndex = 0;
      else node.value = '';
    }
    if (initial && targetMap.has(initial)) select.value = initial;
    backLink();
    output.hidden = true;
    text.value = '';
    byId('draft-print').textContent = '';
    try {
      localStorage.removeItem(draftKey);
      status.textContent = 'مُحيت المسوّدة من هذه الصفحة والمتصفّح. تبقى الملفات التي سبق تنزيلها على جهازك.';
    } catch {
      status.textContent = 'مُحيت المسوّدة من الصفحة. لم يتاح التحقّق من إزالتها من تخزين المتصفّح.';
    }
  });
  byId('draft-copy').addEventListener('click', () => { if (preview()) copy(text.value, status); });
  byId('draft-print-button').addEventListener('click', () => { if (preview()) print(); });
  byId('draft-download').addEventListener('click', () => {
    if (!preview()) return;
    const url = URL.createObjectURL(new Blob([text.value], { type: 'text/plain;charset=utf-8' }));
    const download = link(url, 'نزّل النصّ');
    download.download = 'مسودة-أرشيف-الحسكة.txt';
    download.click();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
  });
  fields.hidden = false;
  backLink();
}

function atlas() {
  const canvas = byId('atlas');
  if (!canvas) return;
  const { places, rivers } = window.archiveGeography;
  const context = canvas.getContext('2d');
  const place = byId('map-place');
  const period = byId('map-period');
  const extent = byId('map-extent');
  const ticks = [];
  function draw() {
    if (!context) return;
    const { width, height } = canvas;
    context.fillStyle = '#e5efea';
    context.fillRect(0, 0, width, height);
    const local = extent.value === 'local';
    const bounds = local ? [40.675, 36.452, 40.815, 36.552] : [39.9, 35.05, 41.42, 37.35];
    const x = (lon) => 48 + (lon - bounds[0]) / (bounds[2] - bounds[0]) * (width - 96);
    const y = (lat) => height - 44 - (lat - bounds[1]) / (bounds[3] - bounds[1]) * (height - 88);
    context.strokeStyle = '#b1c5bf';
    context.fillStyle = '#496165';
    context.textAlign = 'center';
    context.font = '16px Tahoma';
    for (const lon of local ? [40.70, 40.74, 40.78] : [40, 40.5, 41]) {
      context.beginPath(); context.moveTo(x(lon), 35); context.lineTo(x(lon), height - 33); context.stroke();
      context.fillText(String(lon) + '°', x(lon), height - 10);
    }
    for (const lat of local ? [36.47, 36.5, 36.53] : [35.5, 36, 36.5, 37]) {
      context.beginPath(); context.moveTo(48, y(lat)); context.lineTo(width - 48, y(lat)); context.stroke();
      context.fillText(String(lat) + '°', 28, y(lat) + 5);
    }
    context.save();
    context.beginPath();
    context.rect(48, 44, width - 96, height - 88);
    context.clip();
    context.lineWidth = local ? 3 : 2;
    context.strokeStyle = '#287697';
    for (const { geometry } of rivers) {
      context.beginPath();
      for (const [i, [lon, lat]] of geometry.coordinates.entries()) {
        if (i === 0) context.moveTo(x(lon), y(lat));
        else context.lineTo(x(lon), y(lat));
      }
      context.stroke();
    }
    context.restore();
    ticks.length = 0;
    for (const [id, name, , lat, lon] of places) {
      const chosen = id === place.value;
      const px = x(lon), py = y(lat);
      if (px < 48 || px > width - 48 || py < 44 || py > height - 44) continue;
      ticks.push([id, px, py]);
      context.fillStyle = chosen ? '#8d5e14' : '#125e59';
      context.beginPath(); context.arc(px, py, chosen ? 9 : 6, 0, 2 * Math.PI); context.fill();
      context.fillStyle = '#102b30';
      context.font = chosen ? 'bold 23px Tahoma' : '20px Tahoma';
      context.fillText(name, px, py - 13, 125);
    }
  }
  function filter() {
    let count = 0;
    for (const row of document.querySelectorAll('[data-event-place]')) {
      row.hidden = Boolean((place.value && place.value !== row.dataset.eventPlace) ||
        (period.value && period.value !== row.dataset.period));
      if (!row.hidden) count++;
    }
    byId('map-empty').hidden = count > 0;
    draw();
  }
  canvas.addEventListener('click', (event) => {
    const bounds = canvas.getBoundingClientRect();
    const x = (event.clientX - bounds.left) * canvas.width / bounds.width;
    const y = (event.clientY - bounds.top) * canvas.height / bounds.height;
    const point = ticks.find(([, px, py]) => Math.hypot(px - x, py - y) < 20);
    if (point) {
      place.value = point[0];
      filter();
    }
  });
  place.addEventListener('change', () => {
    if (place.value && place.value !== 'unplaced') extent.value = place.value === 'hasakah' ? 'local' : 'regional';
    filter();
  });
  period.addEventListener('change', filter);
  extent.addEventListener('change', draw);
  filter();
}
document.addEventListener('DOMContentLoaded', () => {
  copyButtons();
  reading();
  search();
  contributions();
  atlas();
}, { once: true });
