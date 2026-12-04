// Book lookup: Open Library first (free, no key), Google Books as a backup.
const API = (() => {
  const clean = s => s.replace(/[-\s]/g, '');
  const isIsbn = s => /^(97[89])?\d{9}[\dXx]$/.test(clean(s));
  const olCover = isbn => `https://covers.openlibrary.org/b/isbn/${isbn}-M.jpg?default=false`;

  async function getJson(url, ms = 8000) {
    const ctl = new AbortController();
    const t = setTimeout(() => ctl.abort(), ms);
    try {
      const r = await fetch(url, { signal: ctl.signal });
      if (!r.ok) throw new Error('HTTP ' + r.status);
      return await r.json();
    } finally { clearTimeout(t); }
  }

  /* ----- Open Library ----- */
  async function olIsbn(isbn) {
    const j = await getJson(`https://openlibrary.org/api/books?bibkeys=ISBN:${isbn}&format=json&jscmd=data`);
    const d = j['ISBN:' + isbn];
    if (!d) return null;
    return {
      title: d.title + (d.subtitle ? ': ' + d.subtitle : ''),
      author: (d.authors || []).map(a => a.name).join(', '),
      pages: d.number_of_pages || 0,
      isbn,
      cover: (d.cover && (d.cover.medium || d.cover.large)) || olCover(isbn)
    };
  }

  async function olSearch(q) {
    const j = await getJson(
      `https://openlibrary.org/search.json?q=${encodeURIComponent(q)}&limit=12&fields=title,author_name,number_of_pages_median,isbn,cover_i`
    );
    return (j.docs || []).map(d => ({
      title: d.title,
      author: (d.author_name || []).slice(0, 2).join(', '),
      pages: d.number_of_pages_median || 0,
      isbn: (d.isbn || []).find(i => i.length === 13) || (d.isbn || [])[0] || '',
      cover: d.cover_i ? `https://covers.openlibrary.org/b/id/${d.cover_i}-M.jpg` : ''
    }));
  }

  /* ----- Google Books (backup) ----- */
  function gbMap(it) {
    const v = it.volumeInfo || {};
    const ids = v.industryIdentifiers || [];
    const i13 = ids.find(i => i.type === 'ISBN_13') || ids[0];
    let cover = (v.imageLinks && (v.imageLinks.thumbnail || v.imageLinks.smallThumbnail)) || '';
    cover = cover.replace('http://', 'https://');
    return {
      title: v.title + (v.subtitle ? ': ' + v.subtitle : ''),
      author: (v.authors || []).slice(0, 2).join(', '),
      pages: v.pageCount || 0,
      isbn: i13 ? i13.identifier : '',
      cover
    };
  }
  async function gb(q) {
    const j = await getJson(`https://www.googleapis.com/books/v1/volumes?q=${encodeURIComponent(q)}&maxResults=12&printType=books`);
    return (j.items || []).map(gbMap);
  }

  /* ----- public ----- */
  async function byIsbn(isbn) {
    isbn = clean(isbn);
    try { const b = await olIsbn(isbn); if (b) return b; } catch (e) { /* fall through */ }
    const r = await gb('isbn:' + isbn);   // throws if both services are down
    return r[0] || null;
  }

  async function search(q) {
    q = q.trim();
    if (!q) return [];
    if (isIsbn(q)) { const b = await byIsbn(q); return b ? [b] : []; }
    try {
      const r = await olSearch(q);
      if (r.length) return r;
    } catch (e) { /* fall through to backup */ }
    return gb(q);
  }

  return { search, byIsbn, isIsbn };
})();
