const express = require('express');
const bodyParser = require('body-parser');
const supabaseClient = require('@supabase/supabase-js');
const dotenv = require('dotenv');
const path = require('node:path');

const app = express();
const port = Number(process.env.PORT || 3000);
dotenv.config();

app.use(bodyParser.json());

// Vercel also has a separate Supabase integration. Keep each URL and key together.
let supabaseUrl = process.env.SUPABASE_URL;
let supabaseKey = process.env.SUPABASE_KEY || process.env.SUPABASE_PUBLISHABLE_KEY;

// The notebook uses the original project with the saved_items table.
if (process.env.NOTEBOOK_SUPABASE_URL || process.env.NOTEBOOK_SUPABASE_PUBLISHABLE_KEY) {
  supabaseUrl = process.env.NOTEBOOK_SUPABASE_URL;
  supabaseKey = process.env.NOTEBOOK_SUPABASE_PUBLISHABLE_KEY;
}
supabaseUrl = supabaseUrl?.trim().replace(/\/rest\/v1\/?$/, '');
supabaseKey = supabaseKey?.trim();

// Only serve these public files. Keep the server and configuration private.
function sendAsset(res, file) {
  res.sendFile(path.basename(file), { root: path.dirname(file) });
}

const pages = ['/', '/index.html', '/Customers.html', '/search.html', '/notebook.html', '/about.html', '/help.html'];
app.get(pages, (req, res) => {
  sendAsset(res, path.join(__dirname, 'StudentLife.html'));
});

app.get('/StudentLife.html', (req, res) => res.redirect('/'));

// The HTML file still requests Customers.js from the Week 13 template.
app.get(['/Customers.js', '/StudentLife.js'], (req, res) => {
  sendAsset(res, path.join(__dirname, 'StudentLife.js'));
});

// Full paths let the Vercel builder include the chart and slider files.
app.get('/chart.js', (req, res) => {
  sendAsset(res, path.join(__dirname, 'node_modules/chart.js/dist/chart.umd.min.js'));
});

app.get('/swiper.js', (req, res) => {
  sendAsset(res, path.join(__dirname, 'node_modules/swiper/swiper-bundle.min.js'));
});

app.get('/swiper.css', (req, res) => {
  sendAsset(res, path.join(__dirname, 'node_modules/swiper/swiper-bundle.min.css'));
});

app.get('/api/search', async (req, res) => {
  await search(req, res);
});

app.get('/api/record', async (req, res) => {
  await record(req, res);
});

app.get('/api/featured', (req, res) => {
  collection(req, res);
});

app.get('/api/image', async (req, res) => {
  await thumbnail(req, res);
});

app.get('/api/notebook', async (req, res) => {
  await notebook(req, res, supabaseUrl, supabaseKey);
});

app.post('/api/save', async (req, res) => {
  await notebook(req, res, supabaseUrl, supabaseKey);
});

app.delete('/api/notebook', async (req, res) => {
  await notebook(req, res, supabaseUrl, supabaseKey);
});

// Archive data
const archiveTypes = {
  book: 'texts',
  photo: 'image',
  film: 'movies',
  audio: 'audio',
  web: 'web',
  software: 'software',
  collection: 'collection',
};
const libraryTypes = {
  book: 'book',
  photo: 'photo, print, drawing',
  newspaper: 'newspaper',
  manuscript: 'manuscript/mixed material',
  audio: 'sound recording',
  film: 'film, video',
  map: 'map',
  web: 'web archive',
  periodical: 'periodical',
  interview: 'personal narrative',
  poster: 'photo, print, drawing',
};
const validId = /^[a-zA-Z0-9_-][a-zA-Z0-9_.-]{0,254}$/;

// Short descriptions of 30 Library of Congress records. Their original IDs link back to the catalog.

const featured = [
  {
    id: '2017828912',
    year: 1942,
    type: 'photo',
    topics: ['campus'],
    title: 'Howard University students on the steps',
    by: 'John Collier Jr.',
    tags: 'Washington DC dormitory African American students college HBCU',
    description:
      'A group of students sits outside a campus building in Washington, D.C., in the winter of 1942. Look at where each person faces and what they carry.',
    photo: 'https://tile.loc.gov/storage-services/service/pnp/fsa/8d44000/8d44800/8d44886v.jpg',
  },
  {
    id: '2024639946',
    year: 1967,
    type: 'photo',
    topics: ['protests', 'campus'],
    title: 'Students protest CIA recruitment at Howard University',
    by: 'Marion S. Trikosko',
    tags: 'Washington DC college students activism demonstration campus African American HBCU',
    description:
      'Students gather around a speaker outside on March 14, 1967. Signs and microphones offer clues about the audience for this protest.',
    photo: 'https://tile.loc.gov/storage-services/service/pnp/ppmsca/89300/89365r.jpg',
  },
  {
    id: '90711146',
    year: 1899,
    type: 'photo',
    topics: ['women', 'classrooms'],
    title: 'Young women reading in a school library',
    tags: 'Washington DC college students normal school teaching books library teacher training',
    description:
      'Women read together at a long table in a Washington, D.C., teacher training school. Look for the reader closest to the photographer.',
    photo: 'https://cdn.loc.gov/service/pnp/cph/3c00000/3c00000/3c00200/3c00288r.jpg',
  },
  {
    id: '2026162986',
    year: 1981,
    type: 'photo',
    topics: ['campus'],
    title: 'Students at Gallaudet College',
    by: 'Marion S. Trikosko',
    tags: 'Washington DC student life dining cafeteria deaf education conversation',
    description:
      'A group of students at Gallaudet College gathers around a table. The photographer recorded this conversation on October 5, 1981.',
    photo: 'https://tile.loc.gov/storage-services/service/pnp/ppmsca/98600/98634r.jpg',
  },
  {
    id: '2015648392',
    year: 1970,
    type: 'poster',
    topics: ['protests'],
    title: 'National Student Antiwar Conference',
    by: 'Student Mobilization Committee to End the War in Vietnam',
    tags: 'activism student protests war peace campus demonstrations Vietnam Washington DC',
    description:
      'A poster for an antiwar conference pairs two views of a crowd with a demand to bring troops home. Who was the poster asking to join?',
  },
  {
    id: 'cph.3a23349',
    year: 1913,
    type: 'photo',
    topics: ['women', 'campus'],
    title: 'An outdoor basketball game at Vassar College',
    by: 'E. L. Wolven',
    tags: 'women students athletics basketball sports Poughkeepsie New York',
    description:
      'Vassar students play basketball outdoors in front of a small audience. A handwritten caption dates the photograph to spring 1913.',
    photo:
      'https://tile.loc.gov/storage-services/service/pnp/cph/3a20000/3a23000/3a23300/3a23349r.jpg',
  },
  {
    id: '2024270775/1931-05-27/ed-1',
    year: 1931,
    type: 'newspaper',
    topics: ['campus'],
    title: 'Das deutsche Blatt des West Virginia State College',
    tags: 'newspapers publications West Virginia African American HBCU German student writing',
    description:
      'This German-language student newspaper appeared on May 27, 1931, in Institute, West Virginia. Which subjects did its editors choose for the front page?',
  },
  {
    id: '95517764',
    year: 1934,
    type: 'photo',
    topics: ['protests', 'activism'],
    title: 'Howard University students picket the National Crime Conference',
    tags: 'college students civil rights African American black students Washington DC anti lynching activism demonstration',
    description:
      'Students in Washington, D.C., challenged conference organizers over their refusal to discuss lynching as a national crime.',
  },
  {
    id: '2014704987',
    year: 1917,
    type: 'photo',
    topics: ['women', 'campus'],
    title: 'Marconi and Hunter College students',
    by: 'Bain News Service',
    tags: 'women radio education New York students science technology World War I',
    description:
      'Students in a radio class for women pose with inventor Guglielmo Marconi. Compare the people in the image with the names in the catalog.',
    photo: 'https://cdn.loc.gov/service/pnp/ggbain/24800/24805r.jpg',
  },
  {
    id: '2015669178',
    year: 2013,
    type: 'interview',
    topics: ['women', 'protests', 'activism'],
    title: 'Joan Trumpauer Mulholland remembers the sit-ins',
    by: 'Joan Trumpauer Mulholland, interviewed by John Dittmer',
    tags: 'student protests women in college Duke Tougaloo civil rights freedom rides 1961 oral history interview activism sit ins',
    description:
      'Mulholland recalls joining sit-ins while studying at Duke, taking part in the Freedom Rides and attending Tougaloo College.',
  },
  {
    id: '2001705877',
    year: 1899,
    date: 'c. 1899',
    type: 'photo',
    topics: ['campus'],
    title: 'Students at Berea College, Kentucky',
    tags: 'students group portrait Kentucky African American education college',
    description:
      'Students pose in rows outside a brick building. This photograph belongs to a collection assembled for the 1900 Paris Exposition.',
    photo: 'https://cdn.loc.gov/service/pnp/cph/3b10000/3b16000/3b16700/3b16754r.jpg',
  },
  {
    id: '2015649391',
    year: 1970,
    type: 'poster',
    topics: ['protests'],
    title: 'The Street Wall Journal',
    tags: 'strike student protest demonstrations college movement campus activism',
    description:
      'This poster uses the format of a newspaper to address student protest and strikes. Read the headline before looking at the smaller text.',
  },
  {
    id: '97510089',
    year: 1899,
    date: 'c. 1899',
    type: 'photo',
    topics: ['women', 'campus', 'classrooms'],
    title: 'Cutting and fitting in Greensboro',
    tags: 'women in college students North Carolina sewing clothing class African American agricultural mechanical',
    description:
      'Students practice cutting and fitting clothing at the Agricultural and Mechanical College in Greensboro, North Carolina.',
    photo: 'https://cdn.loc.gov/service/pnp/cph/3c10000/3c18000/3c18900/3c18917r.jpg',
  },
  {
    id: '2015669142',
    year: 2011,
    type: 'interview',
    topics: ['protests', 'activism'],
    title: 'Thomas Walter Gaither on organizing as a student',
    by: 'Thomas Walter Gaither, interviewed by Joseph Mosnier',
    tags: 'student protests activism civil rights freedom rides NAACP Claflin College South Carolina sit ins',
    description:
      'Gaither describes leading a college NAACP chapter and recalls the sit-ins in Orangeburg, South Carolina.',
  },
  {
    id: '2002697881',
    year: 1943,
    type: 'photo',
    topics: ['campus'],
    title: 'High school recess at Manzanar',
    by: 'Ansel Adams',
    tags: 'school students California Japanese American incarceration education relocation center World War II',
    description:
      "Students walk between buildings at the Manzanar incarceration camp in California. What would a student's own account add to this view?",
    photo: 'https://tile.loc.gov/storage-services/service/pnp/ppprs/00300/00338r.jpg',
  },
  {
    id: 'cph.3a37804',
    year: 1915,
    type: 'photo',
    topics: ['women', 'campus'],
    title: 'Commencement at Barnard College',
    tags: 'college graduation students women New York caps gowns commencement',
    description:
      'Graduates in caps and gowns walk down the steps between large columns at Barnard College in June 1915.',
  },
  {
    id: '2021644113',
    year: 2019,
    type: 'photo',
    topics: ['protests'],
    title: 'Students join a climate strike on Capitol Hill',
    by: 'Vivianne Peckham',
    tags: 'Washington DC student protests demonstrations school climate change environment activism',
    description:
      'On March 15, student activists carried decorated parachutes to the U.S. Capitol. The messages on the fabric became part of the demonstration.',
    photo: 'https://tile.loc.gov/storage-services/service/pnp/ppbd/01200/01231r.jpg',
  },
  {
    id: '2018722815',
    year: 1944,
    type: 'photo',
    topics: ['women', 'campus', 'classrooms'],
    title: 'Inside the Connecticut College for Women library',
    by: 'Gottscho-Schleisner, Inc.',
    tags: 'New London campus study students library architecture books',
    description:
      'A view of the college library in New London, Connecticut, from September 1944. Look at how the room arranges spaces for reading.',
    photo: 'https://tile.loc.gov/storage-services/service/pnp/gsc/5a19000/5a19200/5a19210r.jpg',
  },
  {
    id: '2014703091',
    year: 1915,
    date: 'c. 1915–1920',
    type: 'photo',
    topics: ['campus'],
    title: 'Waseda University students in Japan',
    by: 'Bain News Service',
    tags: 'college students Japan portrait university',
    description:
      "The catalog credits the Flickr Commons community with helping identify the students' university. The date remains approximate.",
  },
  {
    id: '95519382',
    year: 1947,
    type: 'photo',
    topics: ['protests', 'activism'],
    title: 'NAACP youth and students march in Houston',
    tags: 'civil rights Texas segregation laws demonstration signs activism student protests African American',
    description:
      'Young NAACP members carry signs opposing segregation laws in Texas. Which messages did the photographer include?',
    photo: 'https://tile.loc.gov/storage-services/service/pnp/ds/17200/17211r.jpg',
  },
  {
    id: '2008680515',
    year: 1909,
    type: 'poster',
    topics: ['women', 'campus'],
    title: 'Wee sma’ hours',
    by: 'Sadie Wendell Mitchell',
    tags: 'college women dormitory students poster illustration social life',
    description:
      'A lithograph imagines three young women socializing late at night. The catalog describes the women as likely college students.',
  },
  {
    id: '2016655418',
    year: 2015,
    type: 'interview',
    topics: ['protests', 'women', 'activism'],
    title: 'Judy Richardson on joining the student movement',
    by: 'Judy Richardson, interviewed by Emilye Crosby',
    tags: 'Swarthmore College women SNCC student protests activism freedom summer Maryland civil rights African American',
    description:
      'Richardson recalls entering Swarthmore College in 1962 and joining the Student Nonviolent Coordinating Committee. She recorded this account in Silver Spring, Maryland.',
  },
  {
    id: '2009633339',
    year: 1954,
    type: 'photo',
    topics: ['protests'],
    title: 'Students rise to protest',
    tags: 'Greek students University of Athens demonstration Greece activism signs',
    description:
      'Students form a human pyramid above a demonstration at the University of Athens. What does the height of the camera reveal about the crowd?',
  },
  {
    id: '98513419',
    year: 1965,
    type: 'photo',
    topics: ['protests', 'campus'],
    title: 'Students oppose the Vietnam War at the University of Texas',
    tags: 'Vietnam war peace campus students antiwar protests activism Students for a Democratic Society',
    description:
      'Students carry a mock casket as others jeer. The scene captures different reactions to an antiwar demonstration on the same campus.',
  },
  {
    id: 'rbcmiller001250',
    year: 1908,
    type: 'manuscript',
    topics: ['women', 'protests'],
    title: 'College Women on Dr. Abbott’s Trail',
    tags: 'suffrage voting rights New York College Equal Suffrage League college students activism demonstration',
    description:
      "A clipping from the Miller suffrage scrapbooks describes a New York demonstration in support of women's voting rights.",
  },
  {
    id: '2004668395',
    year: 1899,
    date: 'c. 1899',
    type: 'photo',
    topics: ['campus', 'classrooms'],
    title: 'A history lesson in Washington, D.C.',
    tags: 'public school student life children classroom school history Washington DC',
    description:
      'A class gathers around a model during a lesson about the Pilgrims. Which perspectives appear in the scene on the chalkboard?',
    photo:
      'https://tile.loc.gov/storage-services/service/pnp/cph/3b10000/3b15000/3b15800/3b15807r.jpg',
  },
  {
    id: '2019679510',
    year: 1920,
    date: 'c. 1920–1950',
    type: 'photo',
    topics: ['women', 'campus'],
    title: 'On the way to class at Dunbarton College',
    by: 'Theodor Horydczak',
    tags: 'students campus life outdoors Washington DC',
    description:
      'Students follow a path across the grounds at Dunbarton College. The catalog gives a range of about three decades for this photograph.',
    photo: 'https://cdn.loc.gov/service/pnp/thc/5a43000/5a43000/5a43079r.jpg',
  },
  {
    id: '2009632261',
    year: 1970,
    type: 'photo',
    topics: ['protests', 'campus'],
    title: 'Kent State',
    by: 'John Paul Filo',
    tags: 'Kent State University Ohio student protests demonstrations antiwar Vietnam National Guard',
    description:
      'Filo photographed the aftermath of the Ohio National Guard shooting at Kent State University on May 4, 1970. The original photograph shows a student who died.',
  },
  {
    id: '2025163178',
    year: 1965,
    date: '1965–1970',
    type: 'photo',
    topics: ['protests'],
    title: 'A Chicano Movement protest for education reform',
    tags: 'students walkouts East Los Angeles Chicano movement California rights school activism',
    description:
      'Protesters in Los Angeles hold signs behind a fence. The photographer framed their faces, hands and fragments of their messages.',
  },
  {
    id: '16025281',
    year: 1916,
    type: 'book',
    topics: ['women', 'campus'],
    title: 'A Book of Vassar Verse',
    by: 'The Vassar Miscellany Monthly',
    tags: 'college students women New York poetry writing literature publications',
    description:
      "A collection of verse published in Poughkeepsie, New York. Compare the students' writing with a photograph of the same college.",
  },
];

for (const item of featured) {
  const path = item.id.startsWith('cph.') ? 'resource' : 'item';
  item.url = 'https://www.loc.gov/' + path + '/' + item.id + '/';
  item.source = 'loc';
  if (item.photo) item.image = '/api/image?url=' + encodeURIComponent(item.photo);
}

function collection(req, res) {
  res.setHeader('Cache-Control', 'public, max-age=600');
  return res.json(featured);
}

function plain(value) {
  if (Array.isArray(value)) value = value.join(', ');
  return String(value || '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/\s+/g, ' ')
    .trim();
}

function yearOf(date) {
  const match = plain(date)
    .replace(/[\[\]]/g, '')
    .match(/\b[12]\d{3}\b/);
  return match ? Number(match[0]) : null;
}

async function readJSON(url, timeout = 15000) {
  const response = await fetch(url, { signal: AbortSignal.timeout(timeout) });
  if (!response.ok) throw new Error('Catalog unavailable');
  return response.json();
}

// Internet Archive search and metadata use the same record layout.
function archiveRecord(item) {
  const id = item.identifier;
  return {
    id,
    source: 'archive',
    url: 'https://archive.org/details/' + id,
    title: (plain(item.title) || id).slice(0, 4000),
    type: Object.keys(archiveTypes).find((key) => archiveTypes[key] === item.mediatype) || 'other',
    year: yearOf(item.date || item.year),
    by: plain(item.creator).slice(0, 500),
    image: '/api/image?id=' + id,
    description: plain(item.description).slice(0, 1500),
  };
}

async function searchArchive(input) {
  const url = new URL('https://archive.org/advancedsearch.php');
  let phrase = '"' + input.q + '"';
  if (input.type) phrase += ' AND mediatype:' + archiveTypes[input.type];
  if (input.from || input.to)
    phrase += ' AND year:[' + (input.from || 1000) + ' TO ' + (input.to || 2100) + ']';
  url.search = new URLSearchParams({ q: phrase, page: input.page, rows: 25, output: 'json' });
  for (const field of [
    'identifier',
    'title',
    'date',
    'year',
    'mediatype',
    'creator',
    'description',
  ]) {
    url.searchParams.append('fl[]', field);
  }
  if (input.sort) url.searchParams.set('sort[]', input.sort === 'date' ? 'date asc' : 'date desc');
  const data = await readJSON(url);
  const items = data.response.docs.filter((item) => validId.test(item.identifier || ''));
  return { records: items.map(archiveRecord), more: input.page * 25 < data.response.numFound };
}

async function record(req, res) {
  const id = req.query.id;
  if (typeof id !== 'string' || !validId.test(id))
    return res.status(400).json({ error: 'Invalid record ID.' });
  try {
    const data = await readJSON('https://archive.org/metadata/' + id);
    if (!data.metadata) throw new Error();
    const item = archiveRecord({ ...data.metadata, identifier: id });
    item.subjects = plain(data.metadata.subject).slice(0, 1000);
    const files = (data.files || []).filter((file) => file.name && !file.private);
    item.fileCount = files.length;
    item.files = files.slice(0, 12).map((file) => ({
      name: file.name,
      url:
        'https://archive.org/download/' +
        id +
        '/' +
        file.name.split('/').map(encodeURIComponent).join('/'),
    }));
    return res.json(item);
  } catch {
    return res.status(502).json({ error: 'Open the original record for more information.' });
  }
}

// Accept links from the Library of Congress only.
function locLink(value) {
  if (!value || typeof value !== 'string') return '';
  try {
    const url = new URL(value, 'https://www.loc.gov');
    if (url.username || url.password || url.port || !/^https?:$/.test(url.protocol)) return '';
    if (url.hostname !== 'loc.gov' && !url.hostname.endsWith('.loc.gov')) return '';
    url.protocol = 'https:';
    return url.href;
  } catch {
    return '';
  }
}

function libraryRecord(item) {
  const url = locLink(item.links?.item || item.url || item.id);
  const format = plain(item.original_format).toLowerCase();
  let type = Object.keys(libraryTypes).find((key) => libraryTypes[key] === format) || 'other';
  if (item.links?.item) type = 'photo';
  if (/poster/i.test(item.medium || '') || item.subject?.includes('posters')) type = 'poster';
  if (item.subject?.includes('interviews')) type = 'interview';
  const images = [item.image?.full, item.image?.thumb, item.image_url].flat().map(locLink);
  const photo =
    images.find((link) => /r\.jpg/i.test(link)) ||
    images.find((link) => /\.(jpg|png|jpeg)/i.test(link));
  return {
    url,
    source: 'loc',
    type,
    title: (plain(item.title) || 'Untitled').slice(0, 4000),
    year: yearOf(item.created_published_date || item.date),
    image: photo ? '/api/image?url=' + encodeURIComponent(photo) : '',
    by: plain(item.creator || item.contributor).slice(0, 500),
    description: plain(item.medium || item.item?.summary || item.description).slice(0, 1500),
  };
}

async function searchLibrary(input) {
  const url = new URL('https://www.loc.gov/search/');
  url.search = new URLSearchParams({
    q: input.q,
    fo: 'json',
    at: 'results,pagination',
    c: 25,
    sp: input.page,
  });
  if (input.from || input.to)
    url.searchParams.set('dates', (input.from || 1000) + '/' + (input.to || 2100));
  if (input.sort) url.searchParams.set('sb', input.sort);
  if (input.type) url.searchParams.set('fa', 'original-format:' + libraryTypes[input.type]);
  if (input.type === 'poster') url.searchParams.set('fa', 'subject:posters');
  if (input.type === 'interview') url.searchParams.set('fa', 'subject:interviews');

  // Pictures have a second Library catalog. Keep later pages in the same collection.
  const visual = !input.type || ['photo', 'poster'].includes(input.type);
  if (!visual || input.catalog !== 'pictures') {
    try {
      const data = await readJSON(url, visual ? 6000 : 12000);
      const records = data.results.map(libraryRecord).filter((item) => item.url);
      return { records, more: Boolean(data.pagination?.next) };
    } catch (error) {
      if (!visual || input.page > 1) throw error;
    }
  }
  const pictures = new URL('https://www.loc.gov/pictures/search/');
  pictures.search = new URLSearchParams({ q: input.q, fo: 'json' });
  if (input.page > 1) pictures.searchParams.set('sp', input.page);
  const data = await readJSON(pictures, 10000);
  const records = data.results.map(libraryRecord).filter((item) => {
    if (!item.url || (input.type === 'poster' && item.type !== 'poster')) return false;
    if (input.from && (!item.year || item.year < input.from)) return false;
    if (input.to && (!item.year || item.year > input.to)) return false;
    return true;
  });
  return { records, more: Boolean(data.pages?.next), catalog: 'pictures' };
}

async function search(req, res) {
  const input = { ...req.query };
  const bad = (error) => res.status(400).json({ error });
  if (Object.values(input).some((value) => typeof value !== 'string'))
    return bad('Use each field once.');
  input.q = (input.q || '').replace(/["\\]/g, ' ').trim();
  input.page = Number(input.page || 1);
  input.scope = input.scope || 'archive';
  if (!input.q || input.q.length > 120) return bad('Enter a topic of up to 120 characters.');
  if (!Number.isInteger(input.page) || input.page < 1 || input.page > 100000)
    return bad('Invalid page.');
  if (!['archive', 'loc'].includes(input.scope)) return bad('Choose a catalog.');
  const types = input.scope === 'archive' ? archiveTypes : libraryTypes;
  if (input.type && !Object.hasOwn(types, input.type)) return bad('Choose a material type.');
  for (const year of [input.from, input.to]) {
    if (year && (!/^\d{4}$/.test(year) || year < 1000 || year > 2100))
      return bad('Check your years.');
  }
  if (input.from && input.to && input.from > input.to) return bad('Check the order of your years.');
  if (input.sort && !['date', 'date_desc'].includes(input.sort)) return bad('Choose a sort order.');
  try {
    const data = input.scope === 'loc' ? await searchLibrary(input) : await searchArchive(input);
    res.setHeader('Cache-Control', 'public, max-age=300');
    return res.json(data);
  } catch {
    return res.status(502).json({ error: 'The catalog did not respond.' });
  }
}

// A thumbnail request only goes to an archive image service.
async function thumbnail(req, res) {
  const { id, url } = req.query;
  let target;
  if (typeof id === 'string' && validId.test(id)) {
    target = 'https://archive.org/services/img/' + id;
  } else if (typeof url === 'string' && url.length <= 2000 && locLink(url) === url) {
    const host = new URL(url).hostname;
    if (['cdn.loc.gov', 'tile.loc.gov', 'www.loc.gov', 'chroniclingamerica.loc.gov'].includes(host))
      target = url;
  }
  if (!target) return res.status(400).json({ error: 'Choose a valid image.' });
  try {
    const signal = AbortSignal.timeout(10000);
    for (let step = 0; step < 4; step++) {
      const reply = await fetch(target, { signal, redirect: 'manual' });
      if (reply.status >= 300 && reply.status < 400 && reply.headers.get('location')) {
        const next = new URL(reply.headers.get('location'), target);
        if (
          next.protocol !== 'https:' ||
          next.port ||
          next.username ||
          next.password ||
          !/^(?:[a-z0-9-]+\.)*(archive\.org|loc\.gov)$/.test(next.hostname)
        )
          break;
        target = next.href;
        continue;
      }
      const type = reply.headers.get('content-type')?.split(';')[0];
      if (!reply.ok || !['image/jpeg', 'image/png', 'image/webp', 'image/gif'].includes(type))
        break;
      if (Number(reply.headers.get('content-length')) > 4000000) break;
      const bytes = new Uint8Array(await reply.arrayBuffer());
      if (bytes.length > 4000000) break;
      res.setHeader('Content-Type', type);
      res.setHeader('Cache-Control', 'public, max-age=86400');
      return res.end(bytes);
    }
  } catch {
    // The card shows a document icon if the source has no preview.
  }
  return res.status(404).end();
}

// The browser keeps its own random key. Supabase checks it on every request.
function allowedRecord(url) {
  if (typeof url !== 'string' || !url || url.length > 1800) return false;
  if (locLink(url) === url) return true;
  const prefix = 'https://archive.org/details/';
  return url.startsWith(prefix) && validId.test(url.slice(prefix.length));
}

// The same browser key opens any notes saved with the previous version.
async function notebookOwner(key) {
  const input = new TextEncoder().encode('Bearer ' + key);
  const bytes = await crypto.subtle.digest('SHA-256', input);
  return Array.from(new Uint8Array(bytes), (n) => n.toString(16).padStart(2, '0')).join('');
}

function restoreRecord(row) {
  const item = featured.find((record) => record.url === row.url);
  if (item) return { ...item, ...row };
  if (row.url.startsWith('https://archive.org/details/')) {
    const id = row.url.split('/').pop();
    return { ...row, id, source: 'archive', image: '/api/image?id=' + id };
  }
  return { ...row, source: 'loc' };
}

async function notebook(req, res, supabaseUrl, supabaseKey) {
  res.setHeader('Cache-Control', 'no-store');
  const key = req.headers['x-notebook-key'];
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(key || '')) {
    return res.status(401).json({ error: 'Missing notebook key.' });
  }

  const { url, title, note } = req.body || {};
  if (req.method !== 'GET' && !allowedRecord(url)) {
    return res.status(400).json({ error: 'Choose a record from one of the two archives.' });
  }
  if (
    req.method === 'POST' &&
    (typeof title !== 'string' ||
      !title.trim() ||
      title.length > 4000 ||
      (note !== undefined && (typeof note !== 'string' || note.length > 3000)))
  ) {
    return res.status(400).json({ error: 'Check the title and note length.' });
  }

  if (!supabaseUrl || !supabaseKey) return res.status(503).json({ code: 'local' });

  try {
    // Each request sends its own key. Supabase also checks ownership on every row.
    const supabase = supabaseClient.createClient(supabaseUrl, supabaseKey, {
      auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
      global: { headers: { 'x-notebook-key': key } },
    });
    const owner = await notebookOwner(key);
    const deadline = AbortSignal.timeout(10000);

    if (req.method === 'GET') {
      const rows = [];
      let count;
      do {
        const result = await supabase
          .from('saved_items')
          .select('title,url,note', { count: 'exact' })
          .eq('owner', owner)
          .order('title')
          .order('url')
          .range(rows.length, rows.length + 499)
          .abortSignal(deadline);
        if (result.error) throw result.error;
        if (!result.data.length) break;
        rows.push(...result.data);
        count = result.count;
      } while (rows.length < count);
      return res.json(rows.filter((row) => allowedRecord(row.url)).map(restoreRecord));
    }

    if (req.method === 'POST') {
      // A plain bookmark leaves any existing note alone.
      const { error } = await supabase
        .from('saved_items')
        .upsert(
          { owner, url, title, note: note || '' },
          {
            onConflict: 'owner,url',
            ignoreDuplicates: note === undefined,
          }
        )
        .abortSignal(deadline);
      if (error) throw error;
      return res.json({ saved: true });
    }

    const { error } = await supabase
      .from('saved_items')
      .delete()
      .eq('owner', owner)
      .eq('url', url)
      .abortSignal(deadline);
    if (error) throw error;
    return res.json({ saved: false });
  } catch (error) {
    console.error('Supabase notebook request failed', req.method, error.code || error.name || 'unknown');
    return res.status(502).json({ error: 'The notebook could not sync. Try again.' });
  }
}

// Server routes and tests
app.use('/api', (req, res) => res.status(404).json({ error: 'Unknown API route.' }));
app.use((error, req, res, next) => {
  res.status(error.status || 500).json({ error: 'Check your request.' });
});

// These checks use sample records and leave the database alone.
function runTests() {
  const assert = require('node:assert/strict');
  assert.equal(featured.length, 30);
  assert.equal(new Set(featured.map((item) => item.url)).size, 30);
  assert.ok(featured.every((item) => allowedRecord(item.url)));
  assert.ok(allowedRecord('https://archive.org/details/a-new-daym'));
  assert.ok(!allowedRecord('https://loc.gov.example.com/item/123/'));
  assert.equal(yearOf('undated'), null);
  assert.equal(yearOf('[1917]'), 1917);
  assert.equal(archiveRecord({ identifier: 'demo', mediatype: 'texts' }).type, 'book');
  const poster = libraryRecord({
    medium: 'poster',
    created_published_date: '1917',
    created: '2020',
  });
  assert.equal(poster.year, 1917);
  assert.equal(poster.type, 'poster');
  console.log('All 10 checks passed.');
}

if (process.argv.includes('--test')) {
  runTests();
} else if (require.main === module) {
  app.listen(port, () => {
    console.log(`App is available on port: ${port}`);
  });
}

module.exports = app;
