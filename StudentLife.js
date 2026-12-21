// Page navigation and shared helpers
function byId(id) {
  return document.getElementById(id);
}
const page = location.pathname.split('/').pop().replace('.html', '') || 'home';
const current = ['index', 'Customers'].includes(page) ? 'home' : page;
const topics = {
  protests: 'Student protests',
  women: 'Women in college',
  campus: 'Campus life',
  activism: 'Civil rights',
  classrooms: 'In the classroom',
};
const types = {
  photo: 'Photo or print',
  book: 'Book or text',
  film: 'Film or video',
  audio: 'Audio',
  poster: 'Poster',
  newspaper: 'Newspaper',
  manuscript: 'Manuscript',
  interview: 'Interview',
  web: 'Web archive',
  periodical: 'Periodical',
  map: 'Map',
  software: 'Software',
  collection: 'Collection',
};

function make(tag, text, style = '') {
  const node = document.createElement(tag);
  node.textContent = text;
  node.className = style;
  return node;
}

async function getData(path) {
  return fetch(path, { signal: AbortSignal.timeout(22000) }).then((result) => {
    if (!result.ok) throw new Error('Request failed');
    return result.json();
  });
}

function label(item) {
  return (item.date || item.year || 'Undated') + ' · ' + (types[item.type] || 'Record');
}

function imageFor(item, large = false) {
  const image = new Image();
  image.alt = large ? item.title : '';
  if (!large) image.loading = 'lazy';
  if (item.source === 'archive') image.className = 'archive';
  image.onerror = () => image.replaceWith(make('span', large ? '' : types[item.type] || 'Record'));
  image.src = item.image;
  return image;
}

// Home uses the same featured data as Search.
let featured = [];
async function home() {
  try {
    featured = await getData('/api/featured');
    const photo = featured[0];
    byId('hero').src = photo.image;
    byId('hero').onerror = () => (byId('hero').hidden = true);
    byId('feature').onclick = () => openRecord(photo);
    const covers = ['2024639946', '90711146', '2026162986', '95519382', '2004668395'];
    Object.keys(topics).forEach((key, index) => {
      const item = featured.find((record) => record.id === covers[index]);
      const link = make('a', '', 'topic swiper-slide');
      link.href = '/search.html?topic=' + key;
      link.append(imageFor(item), make('h3', topics[key]));
      byId('topics').append(link);
    });
    if (typeof Swiper === 'undefined') {
      byId('next').hidden = byId('prev').hidden = true;
      return;
    }
    new Swiper('.swiper', {
      slidesPerView: 1.15,
      spaceBetween: 22,
      rewind: true,
      navigation: { prevEl: '#prev', nextEl: '#next', addIcons: false },
      a11y: { prevSlideMessage: 'Previous topic', nextSlideMessage: 'Next topic' },
      breakpoints: { 550: { slidesPerView: 2 }, 850: { slidesPerView: 3 } },
    });
  } catch {
    byId('homeMessage').textContent =
      'Topics are unavailable. Use the search box to find a record.';
  }
}

// Notebook. Keep unsent changes in this browser until Supabase accepts them.
let saved = [];
let pending = [];
let key;
let syncing = false;
let timer;
const dialog = byId('detail');
let openItem;
let originalNote = '';

function findSaved(url) {
  return saved.find((item) => item.url === url);
}

function remember() {
  if (!key) throw new Error('Allow browser storage to save notes.');
  localStorage.setItem('archiveRecords', JSON.stringify({ saved, pending }));
}

function readNotebook() {
  try {
    key = localStorage.getItem('archiveNotebook') || crypto.randomUUID();
    localStorage.setItem('archiveNotebook', key);
    const data = JSON.parse(localStorage.getItem('archiveRecords') || '{}');
    saved = data.saved || [];
    pending = data.pending || [];
  } catch {
    key = '';
    byId('storage').textContent = 'Allow browser storage to use your notebook.';
  }
  refreshNotebook();
}

async function send(method, body) {
  const path = method === 'POST' ? '/api/save' : '/api/notebook';
  const response = await fetch(path, {
    method,
    headers: { 'Content-Type': 'application/json', 'X-Notebook-Key': key },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(12000),
  });
  if (response.status === 503) throw new Error('local');
  if (!response.ok) throw new Error('sync');
  return response.json();
}

async function syncNotebook() {
  if (syncing || !key) return;
  syncing = true;
  byId('storage').textContent = 'Checking Supabase…';
  try {
    while (pending.length) {
      const change = pending[0];
      const url = change.url;
      if (change.action === 'remove') await send('DELETE', { url });
      else {
        const item = findSaved(url);
        const body = { url, title: item.title };
        if (change.action === 'note' || item.note) body.note = item.note;
        await send('POST', body);
      }
      pending = pending.filter((entry) => entry !== change);
      remember();
    }
    const rows = await send('GET');
    if (!pending.length) {
      saved = rows.map((row) => ({ ...findSaved(row.url), ...row }));
      remember();
    }
    byId('storage').textContent = 'Saved in Supabase and this browser.';
  } catch (error) {
    byId('storage').textContent =
      error.message === 'local'
        ? 'Saved in this browser. Supabase is not configured.'
        : 'Showing this browser’s copy. Sync is pending.';
    const retry = make('button', 'Sync now', 'text');
    retry.onclick = syncNotebook;
    byId('storage').append(retry);
    return;
  } finally {
    syncing = false;
    refreshNotebook();
  }
  if (pending.length) syncNotebook();
}

function changeRecord(item, action, note = '') {
  const oldSaved = saved;
  const oldPending = pending;
  saved = saved.filter((row) => row.url !== item.url);
  if (action !== 'remove') saved.unshift({ ...item, note });
  pending = pending.filter((row) => row.url !== item.url);
  pending.push({ url: item.url, action });
  try {
    remember();
  } catch {
    saved = oldSaved;
    pending = oldPending;
    alert('Unable to save. Check your browser storage.');
    return false;
  }
  refreshNotebook();
  syncNotebook();
  return true;
}

function toggle(item) {
  const remove = Boolean(findSaved(item.url));
  if (remove && !confirm('Remove this record and its note from your notebook?')) return;
  if (!changeRecord(item, remove ? 'remove' : 'add')) return;
  if (remove && dialog.open) dialog.close();
  const message = remove ? 'Record removed.' : 'Record saved.';
  if (dialog.open)
    byId('feedback').textContent = message + ' Select Save note to keep your writing.';
  else {
    byId('toast').textContent = message;
    clearTimeout(timer);
    timer = setTimeout(() => (byId('toast').textContent = ''), 2600);
  }
}

function refreshNotebook() {
  byId('count').textContent = saved.length ? ' (' + saved.length + ')' : '';
  for (const button of document.querySelectorAll('#results .save')) mark(button);
  if (dialog.open)
    byId('bookmark').textContent = findSaved(openItem.url) ? 'Remove from notebook' : 'Save record';
  if (current !== 'notebook') return;
  byId('empty').hidden = saved.length > 0;
  byId('download').hidden = !saved.length;
  byId('saved').replaceChildren();
  for (const item of saved) byId('saved').append(card(item));
}

byId('download').onclick = () => {
  const lines = saved.map((item) =>
    [item.title, label(item), item.by, item.url, item.note].filter(Boolean).join('\n')
  );
  const file = new Blob([lines.join('\n\n')], { type: 'text/plain;charset=utf-8' });
  const link = document.createElement('a');
  link.href = URL.createObjectURL(file);
  link.download = 'Student-Life-Notes.txt';
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
};

// Record cards and the shared detail window
function mark(button) {
  const selected = Boolean(findSaved(button.dataset.url));
  button.textContent = selected ? 'Saved' : 'Save';
  button.setAttribute('aria-pressed', selected);
  button.setAttribute('aria-label', button.textContent + ' · ' + button.dataset.title);
}

function card(item) {
  const box = make('article', '');
  const open = make('button', '', 'open');
  const cover = make('span', '', 'cover');
  if (item.image) cover.append(imageFor(item));
  else cover.textContent = types[item.type] || 'Record';
  open.append(cover, make('span', label(item), 'meta'), make('h3', item.title));
  open.onclick = () => openRecord(item);
  const save = make('button', 'Save', 'save');
  save.dataset.url = item.url;
  save.dataset.title = item.title;
  mark(save);
  save.onclick = () => toggle(item);
  box.append(open, save);
  if (current === 'notebook') {
    if (item.note) box.append(make('p', item.note, 'note'));
    const edit = make('button', item.note ? 'Edit note' : 'Add note', 'text');
    edit.onclick = () => {
      openRecord(item);
      byId('note').focus();
    };
    box.append(edit);
  }
  return box;
}

async function openRecord(item) {
  openItem = item;
  originalNote = findSaved(item.url)?.note || '';
  byId('info').textContent = label(item);
  byId('title').textContent = item.title;
  byId('preview').replaceChildren();
  if (item.image) byId('preview').append(imageFor(item, true));
  byId('description').textContent = item.description || '';
  byId('credit').textContent = item.by || '';
  byId('subjects').textContent = '';
  byId('files').replaceChildren();
  byId('original').href = item.url;
  byId('original').textContent =
    item.source === 'archive' ? 'View at Internet Archive' : 'View at Library of Congress';
  byId('note').value = originalNote;
  byId('prompt').textContent =
    item.type === 'photo'
      ? 'Who appears in the frame? Whose account would help explain the scene?'
      : 'Whose point of view is represented here? Which sources do we need?';
  byId('feedback').textContent = '';
  byId('bookmark').textContent = findSaved(item.url) ? 'Remove from notebook' : 'Save record';
  dialog.showModal();
  dialog.scrollTop = 0;
  if (item.source !== 'archive') return;
  byId('files').textContent = 'Checking the original record…';
  try {
    const data = await getData('/api/record?id=' + encodeURIComponent(item.id));
    if (item !== openItem || !dialog.open) return;
    byId('info').textContent = label(data);
    byId('credit').textContent = data.by || item.by || '';
    byId('description').textContent = data.description || item.description || '';
    byId('subjects').textContent = data.subjects ? 'Subjects · ' + data.subjects : '';
    byId('files').replaceChildren();
    if (data.fileCount) {
      const list = make('details', '');
      list.append(make('summary', 'Available files (' + data.fileCount + ')'));
      for (const file of data.files) {
        const link = make('a', file.name);
        link.href = file.url;
        link.target = '_blank';
        link.rel = 'noopener';
        list.append(link);
      }
      if (data.fileCount > data.files.length)
        list.append(make('p', 'Open the original to see all files.'));
      byId('files').append(list);
    }
  } catch {
    if (openItem === item) byId('files').textContent = 'Open the original for more details.';
  }
}

byId('bookmark').onclick = () => toggle(openItem);
function saveNote() {
  const note = byId('note').value.trim();
  if (changeRecord(openItem, 'note', note)) {
    originalNote = note;
    byId('note').value = note;
    byId('feedback').textContent = 'Note saved.';
  }
}

byId('note').oninput = () =>
  (byId('feedback').textContent = byId('note').value === originalNote ? '' : 'Unsaved changes');
byId('close').onclick = () => {
  if (byId('note').value === originalNote || confirm('Discard unsaved changes?')) dialog.close();
};
dialog.oncancel = (event) => {
  event.preventDefault();
  byId('close').click();
};

// Read the search filters from the address so Back and Reload work.
const params = new URLSearchParams(location.search);
const form = byId('filters');
const fields = form.elements;
const formats = {
  archive: ['book', 'photo', 'film', 'audio', 'web', 'software', 'collection'],
  loc: [
    'photo',
    'newspaper',
    'manuscript',
    'book',
    'interview',
    'poster',
    'periodical',
    'film',
    'audio',
    'map',
    'web',
  ],
  featured: ['photo', 'newspaper', 'manuscript', 'book', 'interview', 'poster'],
};
const topic = Object.hasOwn(topics, params.get('topic')) ? params.get('topic') : '';
let scope = topic ? 'featured' : params.get('scope') || 'archive';
if (!Object.hasOwn(formats, scope)) scope = 'archive';
let records = [];
let showing = 9;
let pageNumber = 1;
let more = false;
let pictures = false;
let chart;

function fillTypes() {
  fields.type.replaceChildren(new Option('All materials', ''));
  for (const name of formats[fields.scope.value]) fields.type.add(new Option(types[name], name));
}

function dateLink(start, end) {
  const next = new URLSearchParams(params);
  next.set('from', start);
  next.set('to', end);
  return '/search.html?' + next;
}

function searchRecords() {
  if (fields.from.value && fields.to.value && Number(fields.from.value) > Number(fields.to.value)) {
    fields.to.setCustomValidity('Enter an end year at or after the start year.');
    fields.to.reportValidity();
    return;
  }
  const next = new URLSearchParams(new FormData(form));
  next.set('q', fields.q.value.trim());
  if (!next.get('q')) next.set('scope', 'featured');
  if (topic && next.get('q') === topics[topic] && fields.scope.value === 'featured')
    next.set('topic', topic);
  location.href = '/search.html?' + next;
}

async function startSearch() {
  fields.scope.value = scope;
  fillTypes();
  fields.scope.onchange = fillTypes;
  fields.q.value =
    topics[topic] || params.get('q') || (scope === 'featured' ? '' : 'college students');
  fields.type.value = params.get('type') || '';
  fields.from.value = params.get('from') || '';
  fields.to.value = params.get('to') || '';
  fields.sort.value = params.get('sort') || '';
  byId('heading').textContent =
    topics[topic] || (scope === 'featured' ? 'Featured records' : 'Search results');
  const reset = new URLSearchParams({ q: fields.q.value, scope });
  if (topic) reset.set('topic', topic);
  byId('reset').href = '/search.html?' + reset;
  byId('clear').href = dateLink('', '');
  byId('clear').hidden = !fields.from.value && !fields.to.value;

  form.oninput = () => fields.to.setCustomValidity('');
  fields.sort.onchange = () => form.requestSubmit();
  byId('status').textContent = 'Loading records…';
  try {
    featured = await getData('/api/featured');
  } catch {
    if (scope === 'featured') {
      byId('status').textContent = 'The collection did not load. Please reload the page.';
      return;
    }
  }
  if (scope === 'featured') {
    records = featuredMatches();
    byId('status').textContent = '';
    showResults();
  } else loadPage();
}

function featuredMatches() {
  const words = fields.q.value
    .toLowerCase()
    .split(/\s+/)
    .filter((word) => !['in', 'the', 'of'].includes(word));
  return featured.filter((item) => {
    if (fields.type.value && item.type !== fields.type.value) return false;
    if (fields.from.value && item.year < fields.from.value) return false;
    if (fields.to.value && item.year > fields.to.value) return false;
    if (topic) return item.topics.includes(topic);
    const labels = item.topics.map((name) => topics[name]);
    const text = [item.title, item.year, item.by, item.tags, item.description, ...labels]
      .join(' ')
      .toLowerCase();
    return words.every((word) => text.includes(word));
  });
}

async function loadPage() {
  const status = byId('status');
  const source = scope === 'archive' ? 'Internet Archive' : 'Library of Congress';
  byId('more').disabled = true;
  status.textContent = 'Searching ' + source + '…';
  if (pageNumber === 1 && scope === 'loc') {
    records = featuredMatches();
    if (records.length) {
      status.textContent += ' Browse these featured matches while you wait.';
      showResults();
    }
  }
  try {
    const query = new URLSearchParams(params);
    query.set('q', params.get('q') || 'college students');
    query.set('scope', scope);
    query.set('page', pageNumber);
    if (pictures) query.set('catalog', 'pictures');
    const data = await getData('/api/search?' + query);
    if (pageNumber === 1) records = [];
    for (const item of data.records) {
      if (!records.some((row) => row.url === item.url)) records.push(item);
    }
    more = data.more;
    pageNumber++;
    pictures = data.catalog === 'pictures';
    status.textContent = pictures
      ? 'Live results from Library of Congress Prints and Photographs. The main catalog did not respond. Dates and sorting apply to loaded pages.'
      : '';
  } catch {
    if (pageNumber === 1) {
      records = featuredMatches();
      status.textContent = source + ' did not respond. Showing featured matches only.';
    } else status.textContent = 'The next page did not load.';
    const retry = make('button', 'Retry', 'text');
    retry.onclick = loadPage;
    status.append(retry);
  }
  byId('more').disabled = false;
  showResults();
}

function showResults() {
  if (fields.sort.value) {
    const order = fields.sort.value === 'date' ? 1 : -1;
    records.sort((a, b) => {
      if (!a.year || !b.year) return Number(!a.year) - Number(!b.year);
      return order * (a.year - b.year);
    });
  }
  byId('results').replaceChildren();
  for (const item of records.slice(0, showing)) byId('results').append(card(item));
  byId('total').textContent =
    records.length + (records.length === 1 ? ' record' : ' records') + (more ? ' loaded' : '');
  if (!records.length) {
    const link = make('a', 'Browse all featured records');
    link.href = '/search.html?scope=featured';
    byId('results').append(link);
  }
  byId('more').hidden = showing >= records.length && !more;
  drawChart();
}

byId('more').onclick = () => {
  const anotherPage = showing >= records.length && more;
  showing += 9;
  if (anotherPage) loadPage();
  else showResults();
};

// The timeline uses loaded records only. Each bar also has a keyboard-friendly date link.
function drawChart() {
  if (chart) chart.destroy();
  const start = Number(params.get('from')) || 1000;
  const end = Number(params.get('to')) || 2100;
  const years = records.map((item) => item.year).filter((year) => year >= start && year <= end);
  byId('timeline').hidden = !years.length;
  if (!years.length) return;
  const first = params.get('from') ? start : Math.min(...years);
  const last = params.get('to') ? end : Math.max(...years);
  const step = [1, 5, 10, 20, 50, 100, 200].find((size) => (last - first) / size < 14) || 500;
  const periods = [];
  byId('dates').replaceChildren();
  for (let year = Math.floor(first / step) * step; year <= last; year += step) {
    const low = Math.max(start, year);
    const high = Math.min(end, year + step - 1);
    const count = years.filter((y) => y >= low && y <= high).length;
    const name = low === high ? String(low) : low + '–' + high;
    const link = make('a', name + ' · ' + count);
    link.href = dateLink(low, high);
    byId('dates').append(link);
    periods.push({ name, count, link });
  }
  byId('chartNote').textContent =
    years.length +
    ' of ' +
    records.length +
    ' loaded records have dates in this range. Select a bar or date to narrow your search.';
  if (typeof Chart === 'undefined') {
    byId('chart').parentElement.hidden = true;
    byId('dates').parentElement.open = true;
    return;
  }
  chart = new Chart(byId('chart'), {
    type: 'bar',
    data: {
      labels: periods.map((period) => period.name),
      datasets: [
        {
          label: 'Records',
          data: periods.map((period) => period.count),
          backgroundColor: '#80283c',
          maxBarThickness: 80,
        },
      ],
    },
    options: {
      maintainAspectRatio: false,
      animation: false,
      plugins: { legend: { display: false } },
      scales: {
        y: { beginAtZero: true, ticks: { precision: 0 } },
        x: { grid: { display: false } },
      },
      onClick(event, bars) {
        if (bars.length) periods[bars[0].index].link.click();
      },
    },
  });
}

function loadArchiveData() {
  byId(current).hidden = false;
  const activeLink = document.querySelector(
    'nav a[href="' + (current === 'home' ? '/' : location.pathname) + '"]'
  );
  activeLink.setAttribute('aria-current', 'page');
  document.title = activeLink.textContent.trim() + ' | Student Life Archive';
  readNotebook();
  if (current === 'home') home();
  if (current === 'search') startSearch();
  if (['home', 'search', 'notebook'].includes(current)) syncNotebook();
}

window.addEventListener('online', syncNotebook);
window.addEventListener('pageshow', (event) => {
  if (event.persisted) {
    readNotebook();
    syncNotebook();
  }
});
window.addEventListener('storage', (event) => {
  if (event.key === 'archiveRecords' && !syncing) readNotebook();
});

window.onload = loadArchiveData;
