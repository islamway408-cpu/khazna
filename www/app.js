/* خزانة — file cabinet over static hosting
   Reads projects.json (master index) then one manifest per project.
   No framework, no build step. */
'use strict';

const VERSION = '1.0.6';
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
const COLL = new Intl.Collator('ar', { numeric: true, sensitivity: 'base' });

/* ---------------- storage ---------------- */
const LS = {
  get(k, d) { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} },
  del(k) { try { localStorage.removeItem(k); } catch (e) {} }
};

const state = {
  projects: null,
  projectsTs: 0,
  manifests: {},          // id -> manifest
  manifestsTs: {},        // id -> ms
  catalog: null,          // live book catalog from raff-books
  bookFiles: {},          // bookId -> files read from the book's own book.json
  loading: false,
  error: null,
  route: { name: 'home' },
  filter: {},             // projectId -> type filter
  audio: { queue: [], i: -1, project: null, playing: false },
  prefs: {
    theme: LS.get('khazna.theme', 'ink'),
    lang: (function () {
      const v = LS.get('khazna.lang', 'ar');
      return ['en', 'fr'].indexOf(v) >= 0 ? v : 'ar';   // darija/fusha from older builds both become Arabic
    })(),
    scale: LS.get('khazna.scale', 1)
  }
};

/* ---------------- labels ---------------- */
const STR = {
  ar: {
    app: 'خزانة', tagline: 'كل ملفاتي في مكان واحد', projects: 'المشاريع', search_all: 'ابحث في كل الملفات…',
    search_in: 'ابحث في هذا المشروع…', search_hint: 'اكتب كلمة وابحث في كل الملفات', files: 'ملفات',
    total: 'الحجم', updated: 'آخر تحديث', projects_n: 'مشاريع', projects_1: 'مشروع', all: 'الكل', audio: 'صوت', image: 'صور',
    book: 'كتب', data: 'بيانات', page: 'صفحات', other: 'أخرى', open: 'فتح', play: 'تشغيل', download: 'تنزيل',
    audio_fail: 'ما قدرناش نشغّلو هاد المقطع — الملف ما كاينش فالسيرفر. جرّب التحميل.',
    copy: 'نسخ الرابط', share: 'مشاركة', open_site: 'فتح في الموقع', copied: 'تم نسخ الرابط.',
    downloaded: 'تم التنزيل في مجلد التنزيلات.', dl_browser: 'سيُفتح في المتصفح — نزّله من هناك.',
    empty_p: 'لا توجد ملفات في هذا المشروع.', empty_s: 'لا نتائج.', clear: 'إلغاء البحث',
    retry: 'إعادة المحاولة', loading: 'جارٍ التحميل…', failed: 'تعذّر جلب الفهرس.',
    offline: 'دون اتصال — هذه اللائحة محفوظة', settings: 'الإعدادات', theme: 'المظهر', lang: 'اللغة',
    size: 'حجم الخط', ink: 'حِبر', night: 'ليل', tile: 'زليج', small: 'صغير', normal: 'عادي', big: 'كبير',
    refresh: 'تحديث الفهارس', clear_cache: 'حذف الكاش', about: 'عن التطبيق',
    about_txt: 'خزانة تقرأ فهارس مشاريعك على surge وتعرضها في مكان واحد. تطبيق أندرويد ينزّل الملفات مباشرة إلى الهاتف.',
    get_apk: 'تنزيل تطبيق أندرويد', cache_cleared: 'تم حذف الكاش.', refreshed: 'تم تحديث الفهارس.',
    index_of: 'الفهرس', files_n: 'ملف', prev: 'السابق', next: 'التالي', preview: 'معاينة', close: 'إغلاق',
    not_preview: 'هذا النوع لا يُعرض هنا — نزّله.', ver: 'الإصدار', saved_at: 'محفوظ من', back: 'رجوع',
    options: 'خيارات', player: 'المشغّل', close_player: 'إغلاق المشغّل', seek: 'موضع التشغيل',
    speed: 'سرعة التشغيل', back15: '15 ثانية للخلف', fwd15: '15 ثانية للأمام', minus15: '-15 ثانية',
    plus15: '+15 ثانية', other_files: 'ملفات', title_home: 'خزانة', title_search: 'بحث — خزانة',
    a11y_file: (title, type, size) => '{title}، {type}، {size}'.replace("{title}", title).replace("{type}", type).replace("{size}", size),
    title_settings: 'الإعدادات — خزانة', a11y_row: 'ملف', books_n: 'كتب', books_1: 'كتاب', my_books: 'كتبي',
    my_projects: 'مشاريعي', books_here: 'كتب هذا المشروع', s_cover: 'الغلاف', s_audio: 'الصوت',
    s_epub: 'الكتاب (EPUB)', s_pdf: 'PDF', s_images: 'الصور', s_data: 'البيانات', s_pages: 'الصفحات',
    not_avail: 'غير متوفر', texts_g: 'النصوص', missing_lbl: 'ناقص',
    s_video: 'الفيديو', s_archive: 'الأرشيف', s_other: 'أخرى',
  },
  en: {
    app: 'Khazna', tagline: 'All my files in one place', projects: 'Projects',
    search_all: 'Search all files…', search_in: 'Search this project…',
    search_hint: 'Type a word to search every file', files: 'files', total: 'Size', updated: 'Updated',
    projects_n: 'projects', projects_1: 'project', all: 'All', audio: 'Audio', image: 'Images', book: 'Books', data: 'Data',
    page: 'Pages', other: 'Other', open: 'Open', play: 'Play', download: 'Download', copy: 'Copy link',
    audio_fail: 'This track would not play — the file is not on the server. Try downloading it.',
    share: 'Share', open_site: 'Open on the site', copied: 'Link copied.', downloaded: 'Saved to Downloads.',
    dl_browser: 'Opening in the browser — save it from there.', empty_p: 'No files in this project.',
    empty_s: 'No results.', clear: 'Clear search', retry: 'Try again', loading: 'Loading…',
    failed: 'Could not load the index.', offline: 'Offline — showing the saved list', settings: 'Settings',
    theme: 'Theme', lang: 'Language', size: 'Text size', ink: 'Ink', night: 'Night', tile: 'Tile',
    small: 'Small', normal: 'Normal', big: 'Large', refresh: 'Refresh indexes', clear_cache: 'Clear cache',
    about: 'About',
    about_txt: 'Khazna reads the manifests of your surge projects and shows them in one place. The Android app downloads files straight to your phone.',
    get_apk: 'Get the Android app', cache_cleared: 'Cache cleared.', refreshed: 'Indexes refreshed.',
    index_of: 'index', files_n: 'files', files_1: 'file', prev: 'Previous', next: 'Next', preview: 'Preview', close: 'Close',
    not_preview: 'This type does not preview here — download it.', ver: 'Version', saved_at: 'Saved from',
    back: 'Back', options: 'Options', player: 'Player', close_player: 'Close player',
    seek: 'Playback position', speed: 'Playback speed', back15: '15 seconds back',
    fwd15: '15 seconds forward', minus15: '-15 s', plus15: '+15 s', other_files: 'Files',
    a11y_file: (title, type, size) => '{title}, {type}, {size}'.replace("{title}", title).replace("{type}", type).replace("{size}", size),
    title_home: 'Khazna', title_search: 'Search — Khazna', title_settings: 'Settings — Khazna',
    a11y_row: 'File', books_n: 'books', books_1: 'book', my_books: 'My books', my_projects: 'My projects',
    books_here: 'Books in this project', s_cover: 'Cover', s_audio: 'Audio', s_epub: 'Book (EPUB)',
    s_pdf: 'PDF', s_images: 'Images', s_data: 'Data', s_pages: 'Pages', s_video: 'Video',
    not_avail: 'Not available', texts_g: 'Texts', missing_lbl: 'Missing',
    s_archive: 'Archive', s_other: 'Other',
  },
  fr: {
    app: 'Khazna', tagline: 'Tous mes fichiers au même endroit', projects: 'Projets',
    search_all: 'Rechercher dans tous les fichiers…', search_in: 'Rechercher dans ce projet…',
    search_hint: 'Tapez un mot pour chercher partout', files: 'fichiers', total: 'Taille',
    updated: 'Mis à jour', projects_n: 'projets', projects_1: 'projet', all: 'Tout', audio: 'Audio', image: 'Images',
    book: 'Livres', data: 'Données', page: 'Pages', other: 'Autres', open: 'Ouvrir', play: 'Lire',
    audio_fail: 'Impossible de lire cette piste — le fichier n’est pas sur le serveur. Essayez de le télécharger.',
    download: 'Télécharger', copy: 'Copier le lien', share: 'Partager', open_site: 'Ouvrir sur le site',
    copied: 'Lien copié.', downloaded: 'Enregistré dans Téléchargements.',
    dl_browser: 'Ouverture dans le navigateur — enregistrez-le depuis là.',
    empty_p: 'Aucun fichier dans ce projet.', empty_s: 'Aucun résultat.', clear: 'Effacer la recherche',
    retry: 'Réessayer', loading: 'Chargement…', failed: 'Impossible de charger l’index.',
    offline: 'Hors ligne — liste enregistrée', settings: 'Réglages', theme: 'Thème', lang: 'Langue',
    size: 'Taille du texte', ink: 'Encre', night: 'Nuit', tile: 'Zellige', small: 'Petit', normal: 'Normal',
    big: 'Grand', refresh: 'Actualiser les index', clear_cache: 'Vider le cache', about: 'À propos',
    about_txt: 'Khazna lit les index de vos projets surge et les affiche au même endroit. L’application Android télécharge les fichiers directement sur le téléphone.',
    get_apk: 'Télécharger l’application Android', cache_cleared: 'Cache vidé.',
    refreshed: 'Index actualisés.', index_of: 'index', files_n: 'fichiers', files_1: 'fichier', prev: 'Précédent',
    next: 'Suivant', preview: 'Aperçu', close: 'Fermer',
    not_preview: 'Ce type ne s’affiche pas ici — téléchargez-le.', ver: 'Version',
    saved_at: 'Enregistré depuis', back: 'Retour', options: 'Options', player: 'Lecteur',
    close_player: 'Fermer le lecteur', seek: 'Position de lecture', speed: 'Vitesse de lecture',
    back15: '15 secondes en arrière', fwd15: '15 secondes en avant', minus15: '-15 s', plus15: '+15 s',
    other_files: 'Fichiers', title_home: 'Khazna', title_search: 'Recherche — Khazna',
    a11y_file: (title, type, size) => '{title}, {type}, {size}'.replace("{title}", title).replace("{type}", type).replace("{size}", size),
    title_settings: 'Réglages — Khazna', a11y_row: 'Fichier', books_n: 'livres', books_1: 'livre', my_books: 'Mes livres',
    my_projects: 'Mes projets', books_here: 'Livres de ce projet', s_cover: 'Couverture', s_audio: 'Audio',
    s_epub: 'Livre (EPUB)', s_pdf: 'PDF', s_images: 'Images', s_data: 'Données', s_pages: 'Pages',
    not_avail: 'Non disponible', texts_g: 'Textes', missing_lbl: 'Manquant',
    s_video: 'Vidéo', s_archive: 'Archive', s_other: 'Autres',
  }
};

const LANGS = ['ar', 'en', 'fr'];
const LANG = () => (LANGS.indexOf(state.prefs.lang) >= 0 ? state.prefs.lang : 'ar');
const t = k => (STR[LANG()] || STR.ar)[k] || k;
const pl = (n, k) => { const one = (STR[LANG()] || STR.ar)[k.replace(/_n$/, '_1')]; return n === 1 && one ? one : t(k); };

/* ---------------- formatting ---------------- */
function bytes(n) {
  if (!n && n !== 0) return '';
  const u = LANG() === 'ar' ? ['بايت', 'كيلو', 'ميغا', 'غيغا'] : (LANG() === 'fr' ? ['o', 'Ko', 'Mo', 'Go'] : ['B', 'KB', 'MB', 'GB']);
  let i = 0, v = n;
  while (v >= 1024 && i < u.length - 1) { v /= 1024; i++; }
  return (i === 0 ? v : v.toFixed(v < 10 ? 1 : 0)) + ' ' + u[i];
}
function fmtDate(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  if (isNaN(d)) return '';
  const p = n => String(n).padStart(2, '0');
  return `${d.getFullYear()}/${p(d.getMonth() + 1)}/${p(d.getDate())}`;
}
function fmtTime(s) {
  if (!isFinite(s)) return '0:00';
  const m = Math.floor(s / 60), x = Math.floor(s % 60);
  return m + ':' + String(x).padStart(2, '0');
}
/* durations are shown rounded to the nearest second, the way players do;
   playback position stays floored so it never reads ahead of the audio */
function fmtDur(s) {
  if (!isFinite(s) || s <= 0) return '0:00';
  const t = Math.round(s);
  const m = Math.floor(t / 60), x = t % 60;
  return m + ':' + String(x).padStart(2, '0');
}
function esc(s) {
  return String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
function norm(s) {
  return String(s).toLowerCase()
    .replace(/[\u064B-\u0652\u0670\u0640]/g, '')
    .replace(/[أإآٱ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه')
    .replace(/\s+/g, ' ').trim();
}
function urlOf(project, file) {
  if (file.url) return file.url;   // a file that lives on another host (audio, or a book read from the catalog)
  return project.baseUrl + file.path.split('/').map(encodeURIComponent).join('/');
}

/* ---------------- icons ---------------- */
const ICON = {
  audio: '<svg viewBox="0 0 24 24"><path d="M9 18V6l10-2v12"/><circle cx="6.5" cy="18" r="2.5"/><circle cx="16.5" cy="16" r="2.5"/></svg>',
  image: '<svg viewBox="0 0 24 24"><rect x="3" y="4" width="18" height="16" rx="2.5"/><circle cx="8.5" cy="9.5" r="1.6"/><path d="m4 17 5-5 4.5 4.5L17 13l3 3"/></svg>',
  book: '<svg viewBox="0 0 24 24"><path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H19v15.5H6.5A2.5 2.5 0 0 0 4 21z"/><path d="M4 18.5V21"/></svg>',
  data: '<svg viewBox="0 0 24 24"><path d="M8 4h8l4 4v12H8z"/><path d="M16 4v4h4"/><path d="M11 12h5M11 16h5"/></svg>',
  page: '<svg viewBox="0 0 24 24"><rect x="3.5" y="4" width="17" height="16" rx="2.5"/><path d="M3.5 9h17M8 4v16"/></svg>',
  other: '<svg viewBox="0 0 24 24"><path d="M14 3v5h5"/><path d="M6 3h8l5 5v13H6z"/></svg>',
  search: '<svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="6.5"/><path d="m16 16 4 4"/></svg>',
  back: '<svg viewBox="0 0 24 24"><path d="M15 5l-7 7 7 7"/></svg>',
  dots: '<svg viewBox="0 0 24 24"><circle cx="12" cy="5" r="1.4"/><circle cx="12" cy="12" r="1.4"/><circle cx="12" cy="19" r="1.4"/></svg>',
  play: '<svg viewBox="0 0 24 24"><path d="M8 5.5v13l11-6.5z"/></svg>',
  pause: '<svg viewBox="0 0 24 24"><rect x="7" y="5" width="3.5" height="14" rx="1"/><rect x="13.5" y="5" width="3.5" height="14" rx="1"/></svg>',
  prev: '<svg viewBox="0 0 24 24"><path d="M18 6v12L9 12z"/><path d="M6 5v14"/></svg>',
  next: '<svg viewBox="0 0 24 24"><path d="M6 6v12l9-6z"/><path d="M18 5v14"/></svg>',
  down: '<svg viewBox="0 0 24 24"><path d="M12 4v11"/><path d="m7.5 10.5 4.5 4.5 4.5-4.5"/><path d="M5 20h14"/></svg>',
  link: '<svg viewBox="0 0 24 24"><path d="M10 13a4 4 0 0 0 5.7 0l2.3-2.3a4 4 0 0 0-5.7-5.7L11 6.3"/><path d="M14 11a4 4 0 0 0-5.7 0L6 13.3a4 4 0 0 0 5.7 5.7l1.3-1.3"/></svg>',
  share: '<svg viewBox="0 0 24 24"><path d="M12 15V4"/><path d="m8 8 4-4 4 4"/><path d="M5 14v5a1.5 1.5 0 0 0 1.5 1.5h11A1.5 1.5 0 0 0 19 19v-5"/></svg>',
  ext: '<svg viewBox="0 0 24 24"><path d="M14 4h6v6"/><path d="M20 4 11 13"/><path d="M19 14v5.5A1.5 1.5 0 0 1 17.5 21h-12A1.5 1.5 0 0 1 4 19.5v-12A1.5 15 15 0 0 1 5.5 6H11"/></svg>',
  gear: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.9l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-2.9 1.2V21a2 2 0 1 1-4 0v-.1A1.7 1.7 0 0 0 7 19.4a1.7 1.7 0 0 0-1.9.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1A1.7 1.7 0 0 0 3 14.1H3a2 2 0 1 1 0-4h.1A1.7 1.7 0 0 0 4.6 7a1.7 1.7 0 0 0-.3-1.9l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1A1.7 1.7 0 0 0 9 2.6h0A2 2 0 1 1 13 2.6v.1a1.7 1.7 0 0 0 2.9 1.2l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1A1.7 1.7 0 0 0 21 9h0a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1.2z"/></svg>',
  refresh: '<svg viewBox="0 0 24 24"><path d="M20 12a8 8 0 1 1-2.3-5.7"/><path d="M20 4v5h-5"/></svg>',
  close: '<svg viewBox="0 0 24 24"><path d="m6 6 12 12M18 6 6 18"/></svg>',
  folder: '<svg viewBox="0 0 24 24"><path d="M3 7.5A2 2 0 0 1 5 5.5h4l2 2.5h6a2 2 0 0 1 2 2V18a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/></svg>'
};

/* ---------------- data ---------------- */
async function getJSON(url, timeout = 15000) {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), timeout);
  try {
    const r = await fetch(url, { signal: ctl.signal, cache: 'no-cache' });
    if (!r.ok) throw new Error('HTTP ' + r.status);
    return await r.json();
  } finally { clearTimeout(timer); }
}

async function loadProjects(force) {
  if (!force && state.projects) return state.projects;
  const cached = LS.get('khazna.projects', null);
  if (cached && !state.projects) { state.projects = cached.d; state.projectsTs = cached.ts; }
  try {
    const d = await getJSON('projects.json?t=' + Date.now());
    state.projects = d; state.projectsTs = Date.now();
    LS.set('khazna.projects', { ts: state.projectsTs, d });
    state.error = null;
  } catch (e) {
    if (!state.projects) state.error = e.message || 'fetch';
  }
  return state.projects;
}

async function loadManifest(project, force) {
  const cached = LS.get('khazna.m.' + project.id, null);
  if (cached && (!state.manifests[project.id] || force === false)) {
    state.manifests[project.id] = cached.d;
    state.manifestsTs[project.id] = cached.ts;
  }
  if (!force && state.manifests[project.id] && Date.now() - (state.manifestsTs[project.id] || 0) < 5 * 60 * 1000) {
    return state.manifests[project.id];
  }
  const src = project.mirror || (project.baseUrl + '_manifest.json');
  try {
    const d = await getJSON(src + '?t=' + Date.now());
    state.manifests[project.id] = d;
    state.manifestsTs[project.id] = Date.now();
    LS.set('khazna.m.' + project.id, { ts: state.manifestsTs[project.id], d });
    return d;
  } catch (e) {
    if (state.manifests[project.id]) return state.manifests[project.id];
    try {
      const d = await getJSON(project.manifest);
      state.manifests[project.id] = d;
      state.manifestsTs[project.id] = Date.now();
      LS.set('khazna.m.' + project.id, { ts: state.manifestsTs[project.id], d });
      return d;
    } catch (e2) { return null; }
  }
}

/* ---------------- the live book catalog ----------------
   The list of books is not written anywhere in this app: it is read from the
   catalog the books themselves publish, on every open. A new book shows up
   here the moment it lands on raff-books, with no rebuild of this app.
   projects.json still says where each project lives and what files it holds;
   it no longer decides which books exist. */
const CATALOG_URL = 'https://raff-books.surge.sh/books/catalog.json';
const BOOKS_BASE = 'https://raff-books.surge.sh/books/';
const SERIES = 'أعوام بدّلت العالم';
const BOOK_TTL = 6 * 60 * 60 * 1000;   // a book's own file list is re-read at most every 6 h

async function loadCatalog() {
  try {
    const d = await getJSON(CATALOG_URL + '?t=' + Date.now(), 12000);
    if (d && Array.isArray(d.books)) {
      state.catalog = d;
      LS.set('khazna.catalog', { ts: Date.now(), d });
    }
  } catch (e) {
    // no network or no CORS: the last catalog we saw still lists the books
    if (!state.catalog) { const c = LS.get('khazna.catalog', null); if (c && c.d) state.catalog = c.d; }
  }
  return state.catalog;
}

function coverUrl(cb) {
  if (!cb || !cb.cover) return '';
  const q = cb.coverVer ? '?v=' + encodeURIComponent(cb.coverVer) : '';
  return BOOKS_BASE + encodeURIComponent(cb.id) + '/' + String(cb.cover).split('/').map(encodeURIComponent).join('/') + q;
}

function partNo(id) {
  const m = /-j(\d+)$/.exec(String(id || ''));
  return m ? parseInt(m[1], 10) : 0;
}

function catalogBook(cb) {
  return {
    id: cb.id, title: cb.title || cb.id, subtitle: cb.subtitle || '', author: cb.author || '',
    cover: coverUrl(cb), prefix: 'books/' + cb.id + '/',
    count: (cb.sections || 0) + 2,          // refined from the book's own book.json
    bytes: cb.size || 0, kinds: {}, missing: [],
    series: SERIES, order: partNo(cb.id), dynamic: true,
    textSize: cb.textSize || 0, coverSize: cb.coverSize || 0, audioHost: cb.audioHost || ''
  };
}

function mergeCatalog(projects) {
  const cat = state.catalog;
  if (!cat || !Array.isArray(cat.books) || !projects) return false;
  const ps = projects.projects || [];
  let host = ps.find(p => String(p.domain || '').replace(/^https?:\/\//, '').replace(/\/$/, '') === 'raff-books.surge.sh');
  if (!host) {
    host = { id: 'raff-books', title: 'مكتبة الكتب', domain: 'raff-books.surge.sh', baseUrl: 'https://raff-books.surge.sh/', books: [], count: 0, totalBytes: 0 };
    ps.push(host);
  }
  if (!host.books) host.books = [];
  const byId = {};
  ps.forEach(p => (p.books || []).forEach(b => { byId[b.id] = { p, b }; }));
  if (!host.__extra) {          // what the project holds outside its books (catalog.json …)
    let ec = host.count || 0, eb = host.totalBytes || 0;
    host.books.forEach(b => { ec -= b.count || 0; eb -= b.bytes || 0; });
    host.__extra = { count: Math.max(0, ec), bytes: Math.max(0, eb) };
  }
  let changed = false;
  cat.books.forEach(cb => {
    if (!cb || !cb.id) return;
    const hit = byId[cb.id];
    if (hit) {                  // a book we already list: refresh what the catalog owns
      const b = hit.b;
      if (cb.title && b.title !== cb.title) { b.title = cb.title; changed = true; }
      if (cb.subtitle && b.subtitle !== cb.subtitle) { b.subtitle = cb.subtitle; changed = true; }
      const c = coverUrl(cb);
      if (c && b.cover !== c) { b.cover = c; changed = true; }
      /* the catalog is the only place that says where a book's audio is hosted;
         a book already listed in projects.json has no audioHost of its own, and
         without it its audio files were dropped and the project's old manifest
         was shown instead. */
      if (cb.audioHost && b.audioHost !== cb.audioHost) { b.audioHost = cb.audioHost; changed = true; }
      if (cb.textSize && b.textSize !== cb.textSize) { b.textSize = cb.textSize; changed = true; }
      if (cb.coverSize && b.coverSize !== cb.coverSize) { b.coverSize = cb.coverSize; changed = true; }
      if (!b.series && partNo(cb.id)) { b.series = SERIES; b.order = partNo(cb.id); changed = true; }
      return;
    }
    const b = catalogBook(cb);
    host.books.push(b);
    byId[b.id] = { p: host, b };
    changed = true;
  });
  if (changed) recountHost(host);
  return changed;
}

function recountHost(host) {
  if (!host || !host.books) return;
  const x = host.__extra || { count: 0, bytes: 0 };
  host.count = x.count + host.books.reduce((a, b) => a + (b.count || 0), 0);
  host.totalBytes = x.bytes + host.books.reduce((a, b) => a + (b.bytes || 0), 0);
  if (!host.cover && host.books[0]) host.cover = host.books[0].cover;
}

/* a book's own book.json says which files it has: text, cover, every audio part */
function bookFilesFromBook(book, d) {
  const out = [];
  const base = BOOKS_BASE + encodeURIComponent(book.id) + '/';
  const g = book.title;
  const sections = (d && Array.isArray(d.sections)) ? d.sections : [];
  const aud = (d && Array.isArray(d.audioFiles)) ? d.audioFiles : [];
  const host = (d && d.audioHost) || book.audioHost;
  out.push({ path: 'books/' + book.id + '/book.json', size: book.textSize || 0, type: 'data',
    mime: 'application/json', title: 'نص الكتاب والتوقيت', group: g, url: base + 'book.json' });
  out.push({ path: 'books/' + book.id + '/cover.jpg', size: book.coverSize || 0, type: 'image',
    mime: 'image/jpeg', title: t('s_cover'), group: g, url: base + 'cover.jpg' });
  const dir = String((d && d.audioDir) || '');   // where this book's audio sits on its host, when the book says so
  const enc = s => String(s).split('/').map(encodeURIComponent).join('/');
  aud.forEach((a, i) => {
    const p = a.p || '';
    if (!p || !host) return;
    const m = /-c(\d+)(?:-([a-z]))?\.mp3$/i.exec(p);
    let title = 'المقطع ' + i;
    if (sections.length === aud.length && sections[i] && sections[i].title) title = 'المقطع ' + i + ' — ' + sections[i].title;
    else if (m && sections[+m[1]]) title = 'المقطع ' + i + ' — ' + sections[+m[1]].title + (m[2] ? ' (' + (m[2].toLowerCase() === 'a' ? 'أ' : 'ب') + ')' : '');
    /* books are published at three different depths: host/<audioDir><p>, host/<p>,
       or host/books/<id>/<p>. Nothing in the catalog says which, so keep every
       address that could be the file and let the player walk them. */
    const urls = [];
    const add = u => { if (u && urls.indexOf(u) < 0) urls.push(u); };
    if (dir) add('https://' + host + '/' + enc(p.indexOf(dir) === 0 ? p : dir + p));
    add('https://' + host + '/' + enc(p));
    add('https://' + host + '/books/' + encodeURIComponent(book.id) + '/' + enc(p));
    out.push({ path: p, size: a.size || 0, dur: a.dur, type: 'audio', mime: 'audio/mpeg', title,
      group: g, url: urls[0], urls });
  });
  return out;
}

async function loadBookFiles(book, project, force) {
  if (!book || !book.dynamic) return null;
  if (!force && state.bookFiles[book.id]) return state.bookFiles[book.id];
  const key = 'khazna.bk.' + book.id;
  const cached = LS.get(key, null);
  if (!force && cached && Array.isArray(cached.files) && Date.now() - (cached.ts || 0) < BOOK_TTL) {
    state.bookFiles[book.id] = cached.files;
    return cached.files;
  }
  try {
    const d = await getJSON(BOOKS_BASE + encodeURIComponent(book.id) + '/book.json?t=' + Date.now(), 15000);
    const files = bookFilesFromBook(book, d);
    state.bookFiles[book.id] = files;
    LS.set(key, { ts: Date.now(), files });
    book.count = files.length;
    book.bytes = files.reduce((a, f) => a + (f.size || 0), 0);
    if (project) recountHost(project);
    return files;
  } catch (e) {
    if (cached && Array.isArray(cached.files)) { state.bookFiles[book.id] = cached.files; return cached.files; }
    return null;
  }
}

function dynamicBooks() {
  const out = [];
  (state.projects?.projects || []).forEach(p => (p.books || []).forEach(b => { if (b.dynamic) out.push({ p, b }); }));
  return out;
}

/* every file of a project, including the books it reads from the catalog */
function projectFiles(project) {
  const out = [];
  const m = state.manifests[project.id];
  if (m && Array.isArray(m.files)) out.push(...m.files);
  (project.books || []).forEach(b => { if (b.dynamic && state.bookFiles[b.id]) out.push(...state.bookFiles[b.id]); });
  return out;
}

function allFiles() {
  const out = [];
  (state.projects?.projects || []).forEach(p => {
    const m = state.manifests[p.id];
    if (m && Array.isArray(m.files)) m.files.forEach(f => out.push({ p, f }));
    (p.books || []).forEach(b => {
      if (b.dynamic && state.bookFiles[b.id]) state.bookFiles[b.id].forEach(f => out.push({ p, f }));
    });
  });
  return out;
}

function grouped(files) {
  const map = new Map();
  files.forEach(f => {
    const g = f.group || t('other_files');
    if (!map.has(g)) map.set(g, []);
    map.get(g).push(f);
  });
  const order = { audio: 0, book: 1, image: 2, data: 3, page: 4, other: 5 };
  return Array.from(map.entries())
    .map(([name, list]) => {
      list.sort((a, b) => COLL.compare(a.title, b.title));
      const rank = Math.min(...list.map(f => order[f.type] ?? 9));
      return { name, list, rank };
    })
    .sort((a, b) => a.rank - b.rank || COLL.compare(a.name, b.name));
}

/* ---------------- router ---------------- */
function go(hash, replace) {
  if (replace) location.replace(hash); else location.hash = hash;
}
function parseRoute() {
  const h = location.hash.replace(/^#/, '') || '/';
  if (h.startsWith('/b/')) {
    const parts = h.slice(3).split('?')[0].split('/');
    return { name: 'project', id: decodeURIComponent(parts[0] || ''), book: decodeURIComponent(parts[1] || '') };
  }
  if (h.startsWith('/p/')) return { name: 'project', id: decodeURIComponent(h.slice(3).split('?')[0]) };
  if (h === '/settings' || h.startsWith('/settings?')) return { name: 'settings' };
  if (h === '/s' || h.startsWith('/s?')) {
    const q = new URLSearchParams(h.split('?')[1] || '').get('q') || '';
    return { name: 'search', q };
  }
  return { name: 'home' };
}

/* ---------------- boot shell ----------------
   The page must never be blank: a loader paints before app.js arrives, and if
   the app cannot render we say so with a retry instead of leaving white space. */
let bootTimer = null;
function hideBoot() {
  const b = $('#boot');
  if (bootTimer) { clearTimeout(bootTimer); bootTimer = null; }
  if (!b || b.classList.contains('off')) return;
  b.classList.add('off');
  setTimeout(() => { if (b.parentNode) b.remove(); }, 280);
}
function bootFail(err) {
  const b = $('#boot');
  if (!b) { location.reload(); return; }
  const v = $('#view');
  if (v && v.children.length) return;   // the app is up; do not cover it
  b.classList.remove('off');
  b.classList.add('failed');
  const t = $('.bt', b), btn = $('#boot-retry');
  if (t) t.textContent = 'تعذر التحميل';
  if (btn) { btn.hidden = false; btn.onclick = () => location.reload(); }
  console.error('[khazna]', err);
}

async function render() {
  state.route = parseRoute();
  const view = $('#view');
  let job;
  if (state.route.name === 'home') job = renderHome(view);
  else if (state.route.name === 'project') job = renderProject(view, state.route.id, state.route.book);
  else if (state.route.name === 'search') job = renderSearch(view, state.route.q);
  else job = renderSettings(view);
  try {
    await job;
    hideBoot();
  } catch (e) {
    bootFail(e);
  }
}

/* ---------------- views ---------------- */
function bar(title, sub, backHash, actions = '') {
  return `<header class="appbar">
    <div class="row">
      ${backHash ? `<button class="iconbtn back" aria-label="${esc(t('back'))}" data-nav="${backHash}" aria-label="${esc(t('back'))}">${ICON.back}</button>` : ''}
      <div style="flex:1;min-width:0">
        <h1>${esc(title)}</h1>
        ${sub ? `<p class="sub">${sub}</p>` : ''}
      </div>
      ${actions}
    </div>
  </header>`;
}

function searchBox(placeholder, value = '', id = 'q') {
  return `<div class="search">${ICON.search}
    <input id="${id}" type="search" inputmode="search" autocomplete="off" placeholder="${esc(placeholder)}" value="${esc(value)}">
    <button class="clear" data-clear="${id}" hidden>${t('clear')}</button>
  </div>`;
}

async function renderHome(view) {
  document.title = t('title_home');
  view.innerHTML = bar(t('app'), esc(t('tagline')), null,
    `<button class="iconbtn" data-refresh aria-label="${esc(t('refresh'))}">${ICON.refresh}</button>` +
    `<button class="iconbtn" data-nav="#/settings" aria-label="${esc(t('settings'))}">${ICON.gear}</button>`) +
    `<main>${searchBox(t('search_all'))}<div id="home-body">
      <div class="skel" style="margin-top:16px"></div><div class="skel" style="margin-top:10px"></div>
    </div></main>`;
  wireSearch('q', q => go('#/s?q=' + encodeURIComponent(q)));

  await loadProjects(false);
  if (state.projects) { await loadCatalog(); mergeCatalog(state.projects); }
  const body = $('#home-body');
  if (!state.projects) {
    body.innerHTML = stateHTML('⚠️', t('failed'), state.error || '', `<button class="btn" data-retry>${t('retry')}</button>`);
    $('[data-retry]', body).onclick = () => { state.error = null; loadProjects(true).then(render); };
    return;
  }
  const ps = state.projects.projects || [];
  const books = [];
  ps.forEach((p, pi) => (p.books || []).forEach((b, bi) => books.push({ p, b, pi, bi })));
  // a series (سطح النجوم 1·2·3) stays together, in order, whatever project each book lives in
  books.sort((x, y) => {
    const sx = x.b.series ? 0 : 1, sy = y.b.series ? 0 : 1;
    if (sx !== sy) return sx - sy;
    if (sx === 0) {
      const c = String(x.b.series).localeCompare(String(y.b.series), 'ar');
      if (c) return c;
      return (x.b.order || 0) - (y.b.order || 0);
    }
    return x.pi - y.pi || x.bi - y.bi;
  });
  // a project that holds books lives on the books shelf only
  const projs = ps.filter(p => !(p.books || []).length);
  const nFiles = ps.reduce((a, p) => a + (p.count || 0), 0);
  const nBytes = ps.reduce((a, p) => a + (p.totalBytes || 0), 0);
  const cached = !navigator.onLine;

  body.innerHTML = `
    ${cached ? `<div class="offline-bar">${esc(t('offline'))} · ${fmtDate(new Date(state.projectsTs).toISOString())}</div>` : ''}
    <div class="slim">${slimHTML(books.length, projs.length)}</div>
    ${books.length ? `<div class="section-title">${t('my_books')}<span class="count num">${books.length}</span></div>
      <div class="shelf">${books.map(({ p, b }) => bookCard(p, b)).join('')}</div>` : ''}
    <div class="section-title">${t('my_projects')}<span class="count num">${projs.length}</span></div>
    <div class="shelf">${projs.map(p => projectCard(p)).join('')}</div>
    ${projs.length ? '' : stateHTML('📂', t('empty_p'), '', '')}
  `;
  $$('[data-book]', body).forEach(el => el.onclick = () => go('#/b/' + el.dataset.book));
  $$('[data-proj]', body).forEach(el => el.onclick = () => go('#/p/' + el.dataset.proj));
  $('[data-refresh]')?.addEventListener('click', async (e) => {
    e.currentTarget.style.opacity = .4;
    await loadProjects(true);
    await loadCatalog();
    mergeCatalog(state.projects);
    for (const p of (state.projects?.projects || [])) await loadManifest(p, true);
    for (const { p, b } of dynamicBooks()) await loadBookFiles(b, p, true);
    toast(t('refreshed'));
    render();
  });
  setTimeout(() => { ps.forEach(p => { if (!state.manifests[p.id]) loadManifest(p); }); }, 120);
  setTimeout(refineCounts, 200);
}

/* the shelf paints at once from the catalog; each book's own list then fills in
   the exact count and size without a reload */
function refineCounts() {
  const jobs = dynamicBooks().filter(({ b }) => !state.bookFiles[b.id]).map(({ p, b }) => loadBookFiles(b, p));
  if (!jobs.length) return;
  Promise.all(jobs).then(() => {
    if (state.route.name !== 'home') return;
    (state.projects?.projects || []).forEach(p => (p.books || []).forEach(b => {
      const el = document.querySelector('[data-book="' + p.id + '/' + b.id + '"] .cm');
      if (el) el.innerHTML = `<span class="num">${b.count}</span> ${pl(b.count, 'files_n')} · <span class="num">${bytes(b.bytes)}</span>`;
    }));
    const slim = document.querySelector('.slim');
    const ps = state.projects?.projects || [];
    if (slim) {
      const nBooks = ps.reduce((a, p) => a + (p.books || []).length, 0);
      slim.innerHTML = slimHTML(nBooks, ps.filter(p => !(p.books || []).length).length);
    }
  });
}

function slimHTML(nBooks, nProjs) {
  const ps = state.projects?.projects || [];
  const nFiles = ps.reduce((a, p) => a + (p.count || 0), 0);
  const nBytes = ps.reduce((a, p) => a + (p.totalBytes || 0), 0);
  return `<span class="num">${nBooks}</span> ${pl(nBooks, 'books_n')} · <span class="num">${nProjs}</span> ${pl(nProjs, 'projects_n')} · <span class="num">${nFiles}</span> ${pl(nFiles, 'files_n')} · <span class="num">${bytes(nBytes)}</span>`;
}

function bookCard(p, b) {
  return `<button class="card bookcard" data-book="${esc(p.id)}/${esc(b.id)}">
    <span class="cover">
      ${b.cover ? `<img src="${esc(b.cover)}" alt="" loading="lazy" onerror="this.parentNode.classList.add('nocover')">` : ''}
      <span class="fallback"><span class="ft">${esc(b.title)}</span></span>
    </span>
    <span class="ct">${esc(b.title)}</span>
    <span class="cm"><span class="num">${b.count}</span> ${pl(b.count, 'files_n')} · <span class="num">${bytes(b.bytes)}</span></span>
  </button>`;
}

function projectCard(p) {
  return `<button class="card projcard" data-proj="${esc(p.id)}">
    <span class="cover wide">
      ${p.cover ? `<img src="${esc(p.cover)}" alt="" loading="lazy" onerror="this.parentNode.classList.add('nocover')">` : ''}
      <span class="fallback"><span class="mark">✻</span><span class="ft">${esc(p.title)}</span></span>
    </span>
    <span class="ct">${esc(p.title)}</span>
    <span class="cm"><span class="num">${p.count || 0}</span> ${pl(p.count || 0, 'files_n')} · <span class="num">${bytes(p.totalBytes)}</span></span>
    <span class="cd ltr">${esc(p.domain)}</span>
  </button>`;
}

/* kind = what the file *is*, finer than manifest type: cover / epub / pdf are their own shelves */
function kindOf(f) {
  const p = (f.path || '').toLowerCase();
  if (f.type === 'image' && /(^|[\/_-])cover([._-]|$)/.test(p)) return 'cover';
  if (f.mime === 'application/pdf' || p.endsWith('.pdf')) return 'pdf';
  if (f.mime === 'application/epub+zip' || p.endsWith('.epub')) return 'epub';
  return f.type || 'other';
}

const KIND_ORDER = ['cover', 'audio', 'pdf', 'epub', 'image', 'data', 'page', 'video', 'archive', 'other'];
/* these four (plus the image shelf) are always shown, even when empty */
const ALWAYS = ['cover', 'audio', 'pdf', 'epub', 'image'];
const KIND_ICON = { cover: 'image', epub: 'book', pdf: 'book', archive: 'other', video: 'other' };
const KIND_LABEL = { cover: 's_cover', audio: 's_audio', epub: 's_epub', pdf: 's_pdf', image: 's_images', data: 's_data', page: 's_pages', video: 's_video', archive: 's_archive', other: 's_other' };

function sectionsOf(files) {
  const map = new Map();
  files.forEach(f => {
    const k = kindOf(f);
    if (!map.has(k)) map.set(k, []);
    map.get(k).push(f);
  });
  return KIND_ORDER.filter(k => map.has(k) || ALWAYS.includes(k)).map(k => {
    const list = (map.get(k) || []).slice().sort((a, b) => COLL.compare(a.title, b.title));
    return { kind: k, list, bytes: list.reduce((a, f) => a + (f.size || 0), 0) };
  });
}

async function renderProject(view, id, bookId) {
  if (!state.projects) await loadProjects(false);
  if (state.projects && !state.catalog) { await loadCatalog(); mergeCatalog(state.projects); }
  const project = (state.projects?.projects || []).find(p => p.id === id);
  if (!project) {
    view.innerHTML = bar(t('app'), '', '#/') + `<main>${stateHTML('⚠️', t('failed'), state.error || id, `<button class="btn" data-nav="#/">${t('retry')}</button>`)}</main>`;
    wireNav(view);
    return;
  }
  const book = bookId ? (project.books || []).find(b => b.id === bookId) : null;
  // a project that holds catalog books: read their own lists so the counts are real, not estimated
  const dyn = (project.books || []).filter(b => b.dynamic && (!bookId || b.id === bookId));
  if (dyn.length) { await Promise.all(dyn.map(b => loadBookFiles(b, project))); recountHost(project); }
  if (book && book.dynamic) await loadBookFiles(book, project);   // exact count, size and file list
  const title = book ? book.title : project.title;
  document.title = title + ' — ' + t('app');

  const head = book
    ? `<div class="hero">
         <span class="herocover">${book.cover ? `<img src="${esc(book.cover)}" alt="">` : `<span class="fallback"><span class="ft">${esc(book.title)}</span></span>`}</span>
         <span class="herotext">
           <h2>${esc(book.title)}</h2>
           ${book.subtitle ? `<p class="sub">${esc(book.subtitle)}</p>` : ''}
           <p class="meta"><span class="num">${book.count}</span> ${pl(book.count, 'files_n')} · <span class="num">${bytes(book.bytes)}</span></p>
           ${(book.missing || []).length ? `<p class="miss">${t('missing_lbl')}: ${book.missing.map(k => t(KIND_LABEL[k] || 's_other')).join(' · ')}</p>` : ''}
         </span>
       </div>`
    : `<div class="hero compact">
         <span class="herocover wide">${project.cover ? `<img src="${esc(project.cover)}" alt="">` : `<span class="fallback"><span class="mark">✻</span><span class="ft">${esc(project.title)}</span></span>`}</span>
         <span class="herotext">
           <h2>${esc(project.title)}</h2>
           <p class="meta ltr">${esc(project.domain)}</p>
           <p class="meta"><span class="num">${project.count || 0}</span> ${pl(project.count || 0, 'files_n')} · <span class="num">${bytes(project.totalBytes)}</span></p>
         </span>
       </div>`;

  view.innerHTML = bar(project.title, book ? (book.subtitle || '') : '', '#/',
    `<button class="iconbtn" data-refresh aria-label="${esc(t('refresh'))}">${ICON.refresh}</button>`) +
    `<main>${head}${searchBox(t('search_in'), '', 'pq')}<div id="proj-body"><div class="skel" style="margin-top:16px"></div></div></main>`;
  wireNav(view);
  wireSearch('pq', q => paintCollection($('#proj-body'), project, book, q));
  $('[data-refresh]').onclick = async (e) => {
    e.currentTarget.style.opacity = .4;
    await loadManifest(project, true);
    if (book && book.dynamic) await loadBookFiles(book, project, true);
    toast(t('refreshed'));
    render();
  };

  const m = (book && book.dynamic)
    ? { files: state.bookFiles[book.id] || [] }
    : (state.manifests[project.id] || await loadManifest(project, false));
  const body = $('#proj-body');
  if (book && book.dynamic && !(state.bookFiles[book.id] || []).length) {
    body.innerHTML = stateHTML('⚠️', t('failed'), book.title, `<button class="btn" data-retry>${t('retry')}</button>`);
    $('[data-retry]', body).onclick = async () => { await loadBookFiles(book, project, true); render(); };
    return;
  }
  if (!m) {
    body.innerHTML = stateHTML('⚠️', t('failed'), project.domain, `<button class="btn" data-retry>${t('retry')}</button>`);
    $('[data-retry]', body).onclick = async () => { await loadManifest(project, true); render(); };
    return;
  }
  paintCollection(body, project, book, '');
}

function filesFor(project, book) {
  if (book && book.dynamic) return state.bookFiles[book.id] || [];
  const m = state.manifests[project.id];
  if (!m) return [];
  return book ? m.files.filter(f => f.path.startsWith(book.prefix)) : m.files;
}

function paintCollection(body, project, book, q) {
  const all = filesFor(project, book);
  const head = book ? '' : (project.books || []).length
    ? `<div class="section-title">${t('books_here')}<span class="count num">${project.books.length}</span></div>
       <div class="shelf small">${project.books.map(b => bookCard(project, b)).join('')}</div>` : '';
  let files = all;
  if (q) {
    const nq = norm(q);
    files = files.filter(f => norm(f.title + ' ' + f.path).includes(nq));
  }
  const secs = sectionsOf(files);
  if (!secs.length && !book) {
    body.innerHTML = head + stateHTML(q ? '🔍' : '📂', q ? t('empty_s') : t('empty_p'), q || '', q ? `<button class="btn ghost" data-clearq>${t('clear')}</button>` : '');
  } else {
    body.innerHTML = head + secs.map(s => `
      ${s.kind === 'pdf' ? `<div class="section-title">${t('texts_g')}</div>` : ''}
      <section class="block${s.list.length ? '' : ' isempty'}" data-kind="${s.kind}">
        <header class="bhead">
          <span class="ftile ${KIND_ICON[s.kind] || s.kind}">${ICON[KIND_ICON[s.kind] || s.kind] || ICON.other}</span>
          <span class="bt">${t(KIND_LABEL[s.kind] || 's_other')}</span>
          <span class="bn num">${s.list.length ? `${s.list.length} · ${bytes(s.bytes)}` : ''}</span>
        </header>
        ${s.list.length === 0 ? `<div class="notavail">${t('not_avail')}</div>` : ''}
        ${s.kind === 'cover' ? `<div class="coverstrip">${s.list.map(f => `<button class="cimg" data-path="${esc(f.path)}"><img src="${esc(urlOf(project, f))}" alt="" loading="lazy"></button>`).join('')}</div>` : ''}
        <div class="files">${s.list.map(f => rowHTML(project, f)).join('')}</div>
      </section>`).join('');
  }
  if (head) $$('[data-book]', body).forEach(el => el.onclick = () => go('#/b/' + el.dataset.book));
  $('[data-clearq]', body)?.addEventListener('click', () => { const i = $('#pq'); if (i) i.value = ''; paintCollection(body, project, book, ''); });
  $$('.cimg', body).forEach(el => el.onclick = () => {
    const f = all.find(x => x.path === el.dataset.path);
    if (f) openViewer(project, [f], 0);
  });
  wireRows(body, project, all);
}

function rowHTML(project, f) {
  return `<div class="frow" role="button" tabindex="0" data-path="${esc(f.path)}" aria-label="${esc((STR[LANG()].a11y_file || STR.ar.a11y_file)(f.title, t(f.type) || f.type, bytes(f.size)))}">
    <span class="ftile ${f.type}">${ICON[f.type] || ICON.other}</span>
    <span class="ftext"><span class="t">${esc(f.title)}</span><span class="p">${esc(f.path)}</span></span>
    <span class="fsize">${f.dur ? `<span class="dur num">${fmtDur(f.dur)}</span> · ` : ''}${bytes(f.size)}</span>
    <button class="fmenu" data-menu="${esc(f.path)}" aria-label="${esc(t('options'))}">${ICON.dots}</button>
  </div>`;
}

function wireRows(scope, project, files) {
  const list = files || (state.manifests[project.id]?.files || []);
  $$('.frow', scope).forEach(row => {
    const file = list.find(f => f.path === row.dataset.path);
    if (!file) return;
    const open = () => openFile(project, file);
    row.addEventListener('click', e => { if (!e.target.closest('[data-menu]')) open(); });
    row.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); open(); } });
    let timer;
    row.addEventListener('touchstart', () => { timer = setTimeout(() => openMenu(project, file), 520); }, { passive: true });
    ['touchend', 'touchmove', 'touchcancel'].forEach(ev => row.addEventListener(ev, () => clearTimeout(timer), { passive: true }));
    $('[data-menu]', row).addEventListener('click', e => { e.stopPropagation(); openMenu(project, file); });
  });
}

async function renderSearch(view, q) {
  document.title = t('title_search');
  view.innerHTML = bar(t('app'), '', '#/', '') + `<main>${searchBox(t('search_all'), q)}<div id="s-body">
    <div class="skel" style="margin-top:16px"></div></div></main>`;
  wireNav(view);
  const input = $('#q');
  input.focus();
  wireSearch('q', val => {
    if (val) history.replaceState(null, '', '#/s?q=' + encodeURIComponent(val));
    else history.replaceState(null, '', '#/');
    paintSearch($('#s-body'), val);
  });
  await loadProjects(false);
  if (state.projects) { await loadCatalog(); mergeCatalog(state.projects); }
  const ps = state.projects?.projects || [];
  await Promise.all(ps.map(p => state.manifests[p.id] ? null : loadManifest(p)));
  await Promise.all(dynamicBooks().map(({ p, b }) => state.bookFiles[b.id] ? null : loadBookFiles(b, p)));
  paintSearch($('#s-body'), q);
}

function paintSearch(body, q) {
  if (!q) {
    body.innerHTML = stateHTML('🔍', t('search_hint'), '', '');
    return;
  }
  const nq = norm(q);
  const all = allFiles();
  const hits = all.filter(({ p, f }) =>
    norm(f.title).includes(nq) || norm(f.path).includes(nq) || norm(p.title).includes(nq));
  if (!hits.length) {
    body.innerHTML = stateHTML('🔍', t('empty_s'), q, `<button class="btn ghost" data-clearq>${t('clear')}</button>`);
    $('[data-clearq]', body).onclick = () => { go('#/'); };
    return;
  }
  body.innerHTML = `<div class="section-title">${hits.length} ${t('files_n')}</div>
    <div class="files">${hits.slice(0, 200).map(({ p, f }) => `
      <div class="frow" role="button" tabindex="0" data-p="${esc(p.id)}" data-path="${esc(f.path)}">
        <span class="ftile ${f.type}">${ICON[f.type] || ICON.other}</span>
        <span class="ftext"><span class="t">${esc(f.title)}</span><span class="p">${esc(p.title)} · ${esc(f.path)}</span></span>
        <span class="fsize">${f.dur ? `<span class="dur num">${fmtDur(f.dur)}</span> · ` : ''}${bytes(f.size)}</span>
        <button class="fmenu" data-menu="${esc(f.path)}" aria-label="${esc(t('options'))}">${ICON.dots}</button>
      </div>`).join('')}</div>`;
  $$('.frow', body).forEach(row => {
    const p = (state.projects.projects || []).find(x => x.id === row.dataset.p);
    const f = all.find(x => x.p.id === row.dataset.p && x.f.path === row.dataset.path)?.f;
    if (!f || !p) return;
    row.addEventListener('click', e => { if (!e.target.closest('[data-menu]')) openFile(p, f); });
    $('[data-menu]', row).addEventListener('click', e => { e.stopPropagation(); openMenu(p, f); });
  });
}

function renderSettings(view) {
  document.title = t('title_settings');
  view.innerHTML = bar(t('settings'), '', '#/', '') + `<main>
    <div class="set-card">
      <div class="set-row"><span class="lab">${t('theme')}</span>
        <span class="seg" data-seg="theme">
          ${['ink', 'night', 'tile'].map(k => `<button data-v="${k}" aria-pressed="${state.prefs.theme === k}">${t(k)}</button>`).join('')}
        </span></div>
      <div class="set-row"><span class="lab">${t('lang')}</span>
        <span class="seg" data-seg="lang">
          <button data-v="ar" aria-pressed="${LANG() === 'ar'}">العربية</button>
          <button data-v="en" aria-pressed="${LANG() === 'en'}">English</button>
          <button data-v="fr" aria-pressed="${LANG() === 'fr'}">Français</button>
        </span></div>
      <div class="set-row"><span class="lab">${t('size')}</span>
        <span class="seg" data-seg="scale">
          ${[['0.94', t('small')], ['1', t('normal')], ['1.08', t('big')]].map(([v, l]) => `<button data-v="${v}" aria-pressed="${String(state.prefs.scale) === v}">${l}</button>`).join('')}
        </span></div>
    </div>
    <div class="set-card">
      <button class="set-row" style="width:100%" data-act="refresh"><span class="lab">${t('refresh')}<span class="hint">${(state.projects?.projects || []).length} ${t('projects_n')} · ${(state.projects?.projects || []).reduce((a, p) => a + (p.count || 0), 0)} ${t('files_n')}</span></span>${ICON.refresh}</button>
      <button class="set-row" style="width:100%" data-act="clearcache"><span class="lab">${t('clear_cache')}<span class="hint">${t('index_of')}</span></span>${ICON.close}</button>
    </div>
    <div class="set-card">
      <a class="set-row" style="width:100%;text-decoration:none" href="download/khazna-${VERSION}.apk"><span class="lab">${t('get_apk')}<span class="hint ltr">APK · ${VERSION}</span></span>${ICON.down}</a>
    </div>
    <div class="about">
      <div class="mark">✻</div>
      <div>${t('app')} — ${t('ver')} ${VERSION}</div>
      <div style="margin-top:6px">${t('about_txt')}</div>
    </div>
  </main>`;
  wireNav(view);
  $$('.seg', view).forEach(seg => {
    const key = seg.dataset.seg;
    $$('button', seg).forEach(b => b.onclick = () => {
      state.prefs[key] = key === 'scale' ? parseFloat(b.dataset.v) : b.dataset.v;
      LS.set('khazna.' + key, state.prefs[key]);
      applyPrefs();
      render();
    });
  });
  $('[data-act="refresh"]', view).onclick = async () => {
    await loadProjects(true);
    for (const p of (state.projects?.projects || [])) await loadManifest(p, true);
    toast(t('refreshed'));
  };
  $('[data-act="clearcache"]', view).onclick = () => {
    Object.keys(localStorage).filter(k => k.startsWith('khazna.')).forEach(k => LS.del(k));
    toast(t('cache_cleared'));
  };
}

function stateHTML(glyph, title, sub, action) {
  return `<div class="state"><div class="glyph">${glyph}</div><h3>${esc(title)}</h3>${sub ? `<p class="ltr" style="direction:rtl">${esc(sub)}</p>` : ''}${action || ''}</div>`;
}

/* ---------------- search wiring ---------------- */
function wireSearch(id, onInput) {
  const input = $('#' + id);
  if (!input) return;
  const clear = $(`[data-clear="${id}"]`);
  const sync = () => { if (clear) clear.hidden = !input.value; };
  input.addEventListener('input', () => { sync(); onInput(input.value.trim()); });
  if (clear) clear.onclick = () => { input.value = ''; sync(); onInput(''); input.focus(); };
  sync();
}

function wireNav(scope) {
  $$('[data-nav]', scope).forEach(b => b.onclick = () => go(b.dataset.nav));
}

/* ---------------- file actions ---------------- */
function openFile(project, file) {
  if (file.type === 'audio') {
    const group = projectFiles(project).filter(f => f.type === 'audio' && (f.group || '') === (file.group || ''));
    playQueue(project, group, group.findIndex(f => f.path === file.path));
    return;
  }
  if (file.type === 'image') {
    const group = projectFiles(project).filter(f => f.type === 'image' && (f.group || '') === (file.group || ''));
    openViewer(project, group, group.findIndex(f => f.path === file.path));
    return;
  }
  openMenu(project, file);
}

function openMenu(project, file) {
  const url = urlOf(project, file);
  const items = [];
  if (file.type === 'audio') {
    items.push(['play', ICON.play, t('play')]);
    const cur = state.audio.queue[state.audio.i];
    if (cur && cur.path === file.path) { items.push(['back15', ICON.prev, t('minus15')]); items.push(['fwd15', ICON.next, t('plus15')]); }
  }
  if (file.type === 'image') items.push(['open', ICON.image, t('open')]);
  items.push(['download', ICON.down, t('download')]);
  items.push(['copy', ICON.link, t('copy')]);
  if (navigator.share) items.push(['share', ICON.share, t('share')]);
  items.push(['ext', ICON.ext, t('open_site')]);

  $('#sheet').innerHTML = `<div class="sheet-handle"></div>
    <div class="sheet-head"><h3>${esc(file.title)}</h3><div class="p">${esc(file.path)}</div>
      <div class="p" style="direction:rtl;text-align:start">${bytes(file.size)} · ${esc(project.title)}</div></div>
    ${items.map(([k, ic, lab]) => `<button class="sheet-item" data-a="${k}">${ic}${lab}</button>`).join('')}`;
  showSheet(true);
  $$('.sheet-item', $('#sheet')).forEach(b => b.onclick = () => {
    hideSheet();
    const a = b.dataset.a;
    if (a === 'play') openFile(project, file);
    if (a === 'open') openViewer(project, [file], 0);
    if (a === 'download') downloadFile(project, file);
    if (a === 'copy') copyText(url);
    if (a === 'share') navigator.share({ title: file.title, url }).catch(() => {});
    if (a === 'ext') window.open(url, '_blank', 'noopener');
    if (a === 'back15') { const el = au(); el.currentTime = Math.max(0, el.currentTime - 15); }
    if (a === 'fwd15') { const el = au(); el.currentTime = Math.min(el.duration || 0, el.currentTime + 15); }
  });
}

function showSheet(on) {
  $('#sheet').classList.toggle('on', on);
  $('#scrim').classList.toggle('on', on);
}
function hideSheet() { showSheet(false); }

function toast(msg) {
  const el = $('#toast');
  $('.box', el).textContent = msg;
  el.classList.add('on');
  clearTimeout(toast._t);
  toast._t = setTimeout(() => el.classList.remove('on'), 2400);
}

async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    toast(t('copied'));
  } catch (e) {
    const ta = document.createElement('textarea');
    ta.value = text; document.body.appendChild(ta); ta.select();
    try { document.execCommand('copy'); toast(t('copied')); } catch (_) { toast(text); }
    ta.remove();
  }
}

function safeName(file) {
  return (file.title || file.path.split('/').pop()).replace(/[\\/:*?"<>|]+/g, '-').slice(0, 80) +
    (file.path.match(/\.[a-z0-9]+$/i)?.[0] || '');
}

async function downloadFile(project, file) {
  const url = urlOf(project, file);
  if (window.KhaznaAndroid && window.KhaznaAndroid.download) {
    window.KhaznaAndroid.download(url, safeName(file));
    toast(t('downloaded'));
    return;
  }
  toast(t('loading'));
  try {
    const r = await fetch(url);
    if (!r.ok) throw new Error('HTTP ' + r.status);
    const blob = await r.blob();
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = safeName(file);
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
    toast(t('downloaded'));
  } catch (e) {
    window.open(url, '_blank', 'noopener');
    toast(t('dl_browser'));
  }
}

/* ---------------- audio ---------------- */
const au = () => $('#au');

function playQueue(project, queue, i) {
  state.audio.queue = queue; state.audio.i = i; state.audio.project = project;
  loadTrack();
  $('#player').classList.add('on');
  document.body.style.paddingBottom = '92px';
}

/* a track can live at more than one address on its host (see bookFilesFromBook).
   The player walks that list instead of sitting at 0:00 on the first 404: an
   error event or a stall with no sound moves to the next address, and when the
   list runs out it says so in Arabic instead of staying silent. */
let track = { urls: [], k: 0, f: null, project: null, play: false, timer: null };
let audPref = { key: '', k: 0 };   // the address that worked for this book, reused for its other tracks

function loadTrack(autoplay = true) {
  const { queue, i, project } = state.audio;
  const f = queue[i];
  if (!f) return;
  const a = au();
  const urls = (Array.isArray(f.urls) && f.urls.length) ? f.urls.slice() : [urlOf(project, f)];
  const prefKey = (f.group || '') + '|' + f.path.replace(/[^/]*$/, '');
  const start = (audPref.key === prefKey && audPref.k < urls.length) ? audPref.k : 0;
  track = { urls, k: start, f, project, play: autoplay, timer: null, prefKey };
  const saved = LS.get('khazna.pos.' + f.path, 0);
  paintPlayer();
  if (autoplay && saved > 3) a.addEventListener('loadedmetadata', () => { a.currentTime = saved; }, { once: true });
  setTrackSrc();
  if ('mediaSession' in navigator) {
    navigator.mediaSession.metadata = new MediaMetadata({
      title: f.title, artist: project.title, album: f.group || ''
    });
    navigator.mediaSession.setActionHandler('play', () => a.play());
    navigator.mediaSession.setActionHandler('pause', () => a.pause());
    navigator.mediaSession.setActionHandler('previoustrack', () => step(-1));
    navigator.mediaSession.setActionHandler('nexttrack', () => step(1));
    navigator.mediaSession.setActionHandler('seekbackward', () => { a.currentTime = Math.max(0, a.currentTime - 15); });
    navigator.mediaSession.setActionHandler('seekforward', () => { a.currentTime = Math.min(a.duration || 0, a.currentTime + 15); });
  }
  $$('.frow').forEach(r => r.classList.toggle('playing', r.dataset.path === f.path));
}

function setTrackSrc() {
  const a = au();
  a.src = track.urls[track.k];
  a.load();
  try { a.currentTime = 0; } catch (e) {}
  $('#p-cur').textContent = '0:00';
  watchStall();
  if (track.play) a.play().catch(() => {});
}

function watchStall() {
  clearTimeout(track.timer);
  const a = au();
  track.timer = setTimeout(() => {
    if (track.play && !a.paused && a.currentTime < 0.4 && a.readyState < 3) nextAudioUrl();
  }, 7000);
}

function nextAudioUrl() {
  clearTimeout(track.timer);
  if (track.k + 1 < track.urls.length) {
    track.k += 1;
    setTrackSrc();
    return true;
  }
  toast(t('audio_fail'));
  paintPlayer();
  return false;
}

function paintPlayer() {
  const { queue, i, project } = state.audio;
  const f = queue[i];
  if (!f) return;
  $('#p-title').textContent = f.title;
  $('#p-sub').textContent = `${project.title} · ${i + 1}/${queue.length}`;
  $('#p-play').innerHTML = au().paused ? ICON.play : ICON.pause;
  $('#p-prev').disabled = i <= 0;
  $('#p-next').disabled = i >= queue.length - 1;
  $('#p-speed').textContent = au().playbackRate + '×';
}

function step(d) {
  const n = state.audio.i + d;
  if (n < 0 || n >= state.audio.queue.length) return;
  state.audio.i = n;
  loadTrack();
}

function initPlayer() {
  const a = au();
  a.addEventListener('timeupdate', () => {
    const f = state.audio.queue[state.audio.i];
    if (!f) return;
    if (a.currentTime > 0.4) { clearTimeout(track.timer); if (track.f) audPref = { key: track.prefKey, k: track.k }; }
    $('#p-cur').textContent = fmtTime(a.currentTime);
    $('#p-dur').textContent = fmtDur(a.duration);
    if (!a.seeking && a.duration) $('#p-seek').value = Math.round(a.currentTime / a.duration * 1000);
    if (Math.floor(a.currentTime) % 5 === 0) LS.set('khazna.pos.' + f.path, Math.floor(a.currentTime));
  });
  a.addEventListener('playing', () => clearTimeout(track.timer));
  a.addEventListener('error', () => { if (track.f && !nextAudioUrl()) paintPlayer(); });
  a.addEventListener('play', paintPlayer);
  a.addEventListener('pause', paintPlayer);
  a.addEventListener('ended', () => { if (state.audio.i < state.audio.queue.length - 1) step(1); else paintPlayer(); });
  $('#p-play').onclick = () => { a.paused ? a.play() : a.pause(); };
  $('#p-prev').onclick = () => step(-1);
  $('#p-next').onclick = () => step(1);
  $('#p-seek').oninput = e => { if (a.duration) a.currentTime = e.target.value / 1000 * a.duration; };
  $('#p-speed').onclick = () => {
    const rates = [1, 1.25, 1.5, 2, 0.75];
    const next = rates[(rates.indexOf(a.playbackRate) + 1) % rates.length];
    a.playbackRate = next;
    LS.set('khazna.rate', next);
    paintPlayer();
  };
  a.playbackRate = LS.get('khazna.rate', 1);
  $('#p-close').onclick = () => { a.pause(); $('#player').classList.remove('on'); document.body.style.paddingBottom = ''; };
  const pm = $('#p-menu'); if (pm) pm.onclick = () => { const f = state.audio.queue[state.audio.i]; if (f) openMenu(state.audio.project, f); };
}

/* ---------------- image viewer ---------------- */
const viewer = { list: [], i: 0, project: null, zoom: 1 };
function openViewer(project, list, i) {
  viewer.list = list; viewer.i = i; viewer.project = project; viewer.zoom = 1;
  $('#viewer').classList.add('on');
  paintViewer();
}
function paintViewer() {
  const f = viewer.list[viewer.i];
  if (!f) return;
  $('#v-img').src = urlOf(viewer.project, f);
  $('#v-img').style.transform = 'scale(1)';
  viewer.zoom = 1;
  $('#v-title').textContent = f.title;
  $('#v-meta').textContent = `${viewer.i + 1} / ${viewer.list.length} · ${bytes(f.size)}`;
  $('#v-prev').disabled = viewer.i <= 0;
  $('#v-next').disabled = viewer.i >= viewer.list.length - 1;
}
function initViewer() {
  $('#v-close').onclick = () => $('#viewer').classList.remove('on');
  $('#v-prev').onclick = () => { if (viewer.i > 0) { viewer.i--; paintViewer(); } };
  $('#v-next').onclick = () => { if (viewer.i < viewer.list.length - 1) { viewer.i++; paintViewer(); } };
  $('#v-dl').onclick = () => downloadFile(viewer.project, viewer.list[viewer.i]);
  $('#v-copy').onclick = () => copyText(urlOf(viewer.project, viewer.list[viewer.i]));
  const img = $('#v-img');
  img.addEventListener('dblclick', () => {
    viewer.zoom = viewer.zoom > 1 ? 1 : 2.2;
    img.style.transform = `scale(${viewer.zoom})`;
  });
  let sx = 0, sy = 0, moved = false;
  const stage = $('#viewer .stage');
  stage.addEventListener('touchstart', e => { sx = e.touches[0].clientX; sy = e.touches[0].clientY; moved = false; }, { passive: true });
  stage.addEventListener('touchmove', e => { if (Math.abs(e.touches[0].clientX - sx) > 12) moved = true; }, { passive: true });
  stage.addEventListener('touchend', e => {
    if (viewer.zoom > 1) return;
    const dx = e.changedTouches[0].clientX - sx;
    const dy = e.changedTouches[0].clientY - sy;
    if (!moved && Math.abs(dx) < 8 && Math.abs(dy) < 8) return;
    if (Math.abs(dy) > 120 && Math.abs(dx) < 80) { $('#viewer').classList.remove('on'); return; }
    if (Math.abs(dx) > 55) { dx < 0 ? $('#v-next').click() : $('#v-prev').click(); }
  }, { passive: true });
}

/* ---------------- chrome labels (static markup) ---------------- */
function paintChrome() {
  const set = (sel, text) => { const el = $(sel); if (el) el.setAttribute('aria-label', text); };
  set('#player', t('player'));
  set('#p-prev', t('prev'));
  set('#p-play', t('play'));
  set('#p-next', t('next'));
  set('#p-seek', t('seek'));
  set('#p-speed', t('speed'));
  set('#p-close', t('close_player'));
  set('#v-close', t('close'));
  set('#v-prev', t('prev'));
  set('#v-next', t('next'));
  set('#v-dl', t('download'));
  set('#v-copy', t('copy'));
}

/* ---------------- prefs ---------------- */
function applyPrefs() {
  document.documentElement.dataset.theme = state.prefs.theme;
  document.documentElement.style.setProperty('--scale', state.prefs.scale);
  document.documentElement.lang = LANG();
  document.documentElement.dir = LANG() === 'ar' ? 'rtl' : 'ltr';
  document.title = t('title_home');
  paintChrome();
}

/* ---------------- boot ---------------- */
async function boot() {
  const qs = new URLSearchParams(location.search);
  const forced = qs.get('lang');
  if (forced && LANGS.indexOf(forced) >= 0) {
    state.prefs.lang = forced;
    LS.set('khazna.lang', forced);
  }
  applyPrefs();
  loadProjects(false).then(() => { if (state.route.name === 'settings') render(); });
  initPlayer();
  initViewer();
  $('#scrim').onclick = hideSheet;
  document.addEventListener('click', e => {
    const nav = e.target.closest('[data-nav]');
    if (nav) { e.preventDefault(); go(nav.dataset.nav); }
  });
  window.addEventListener('hashchange', () => { window.scrollTo(0, 0); render(); });
  window.addEventListener('online', () => { loadProjects(true).then(render); });
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape') { hideSheet(); $('#viewer').classList.remove('on'); }
  });
  window.addEventListener('error', e => bootFail(e.error || e.message));
  window.addEventListener('unhandledrejection', e => bootFail(e.reason));
  // coming back from the background or the bfcache: repaint instead of an empty page
  window.addEventListener('pageshow', e => { if (e.persisted) render(); });
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') {
      const v = $('#view');
      if (!v || !v.children.length) render();
    }
  });
  bootTimer = setTimeout(() => {
    const v = $('#view');
    if (!v || !v.children.length) bootFail(new Error('render timeout'));
  }, 8000);
  render();
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('sw.js').catch(() => {});
  }
}
document.addEventListener('DOMContentLoaded', boot);
