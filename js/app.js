(() => {
  const $ = s => document.querySelector(s);
  const shelvesEl = $('#shelves');

  let books = [];
  let filter = 'all';
  let current = null;       // book being edited in the detail sheet
  let currentIsNew = false;

  /* ---------- helpers ---------- */
  function h(tag, cls, text) {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  }
  function hash(str) {
    let x = 2166136261;
    for (let i = 0; i < str.length; i++) { x ^= str.charCodeAt(i); x = Math.imul(x, 16777619); }
    return x >>> 0;
  }
  const rnd = (seed, n) => ((hash(seed + ':' + n) % 1000) / 1000);
  const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

  function toast(msg) {
    const t = $('#toast');
    t.textContent = msg; t.hidden = false;
    t.classList.remove('show'); void t.offsetWidth; t.classList.add('show');
    clearTimeout(toast.t);
    toast.t = setTimeout(() => { t.hidden = true; }, 2200);
  }

  /* ---------- book looks (seeded by title so they stay stable) ---------- */
  const PALETTE = [
    ['#7a1f2b', '#e8c872'], ['#1f4d3a', '#f0dfa0'], ['#23375e', '#f2d58a'],
    ['#5b3a1e', '#e9c98a'], ['#3b2a57', '#e9d28c'], ['#a24b22', '#fbe8b5'],
    ['#2f5560', '#f3e2a9'], ['#6b6b2a', '#f7efc0'], ['#8a2d4b', '#f6dfa4'],
    ['#222222', '#d8b45a'], ['#b8892f', '#3a2410'], ['#e9dcc0', '#7a1f2b']
  ];
  const FONTS = [
    'Georgia, serif', '"Palatino Linotype", Palatino, serif',
    '"Trebuchet MS", sans-serif', '"Courier New", monospace',
    'Impact, "Arial Narrow", sans-serif', '"Times New Roman", serif'
  ];

  function look(b) {
    const k = b.id;
    const [bg, fg] = PALETTE[hash(k) % PALETTE.length];
    const pages = b.pages || (180 + Math.floor(rnd(k, 1) * 320));
    return {
      bg, fg,
      font: FONTS[hash(k + 'f') % FONTS.length],
      w: Math.round(Math.max(28, Math.min(58, 20 + pages / 14))),
      hgt: Math.round(128 + rnd(k, 2) * 44),
      band: rnd(k, 3) > 0.45,
      lean: rnd(k, 4) > 0.86
    };
  }

  function fitTitle(title, hgt, reserve) {
    const max = hgt - 36 - reserve;
    let size = 13;
    const len = title.length;
    while (size > 8 && len * size * 0.58 > max) size--;
    return size;
  }

  /* ---------- rendering ---------- */
  function makeSpine(b) {
    const L = look(b);
    const el = h('button', 'book');
    el.style.setProperty('--w', L.w + 'px');
    el.style.setProperty('--h', L.hgt + 'px');
    el.style.setProperty('--bg', L.bg);
    el.style.setProperty('--fg', L.fg);
    el.setAttribute('aria-label', b.title);
    el.dataset.id = b.id;

    const face = h('div', 'spine');
    if (L.band) { face.appendChild(h('i', 'band b1')); face.appendChild(h('i', 'band b2')); }
    const t = h('span', 'st', b.title);
    t.style.fontFamily = L.font;
    const reserve = b.status === 'done' ? 22 : 0;
    t.style.fontSize = fitTitle(b.title, L.hgt, reserve) + 'px';
    t.style.maxHeight = (L.hgt - 40 - reserve) + 'px';
    face.appendChild(t);
    if (b.author && L.w > 34) {
      const a = h('span', 'sa', b.author.split(',')[0]);
      a.style.maxHeight = (L.hgt - 40 - reserve) + 'px';
      face.appendChild(a);
    }
    if (b.status === 'done') {
      face.appendChild(h('b', 'star-sticker', b.rating ? String(b.rating) : '★'));
    }
    el.appendChild(face);
    if (b.status === 'reading') el.appendChild(h('u', 'ribbon'));
    el.addEventListener('click', () => pull(el, b));
    return { el, w: L.w + 4, lean: L.lean };
  }

  function makeStackBook(b, i) {
    const L = look(b);
    const el = h('button', 'flat');
    el.style.setProperty('--bg', L.bg);
    el.style.setProperty('--fg', L.fg);
    el.style.setProperty('--w', (150 + Math.round(rnd(b.id, 5) * 50)) + 'px');
    el.style.setProperty('--shift', (Math.round(rnd(b.id, 6) * 24) - 12) + 'px');
    el.style.fontFamily = L.font;
    el.textContent = b.title;
    el.addEventListener('click', () => pull(el, b));
    return el;
  }

  function plank() { return h('div', 'plank'); }

  function render() {
    shelvesEl.textContent = '';
    const list = books.slice().sort((a, b) => a.added - b.added);
    if (filter === 'wish') { renderWishboard(list.filter(b => b.status === 'wish')); updateStats(); return; }
    const want = list.filter(b => b.status === 'want');
    const rest = list.filter(b => b.status !== 'want' && b.status !== 'wish');

    const showWant = filter === 'all' || filter === 'want';
    const shelfBooks = rest.filter(b => filter === 'all' || b.status === filter);

    if (showWant && want.length) {
      const wrap = h('div', 'shelf stackshelf');
      wrap.appendChild(h('div', 'shelf-label', 'To-read pile'));
      const pile = h('div', 'pile');
      want.forEach((b, i) => pile.appendChild(makeStackBook(b, i)));
      wrap.appendChild(pile);
      wrap.appendChild(plank());
      shelvesEl.appendChild(wrap);
    }

    // pack spines into rows by measured width
    const avail = shelvesEl.clientWidth - 40;
    const rows = [[]];
    let used = 0;
    shelfBooks.forEach(b => {
      const s = makeSpine(b);
      if (used + s.w > avail && rows[rows.length - 1].length) { rows.push([]); used = 0; }
      rows[rows.length - 1].push(s);
      used += s.w;
    });

    rows.forEach((row, ri) => {
      const wrap = h('div', 'shelf');
      const line = h('div', 'row');
      row.forEach((s, i) => {
        if (s.lean && i === row.length - 1 && row.length > 1) s.el.classList.add('lean');
        line.appendChild(s.el);
      });
      wrap.appendChild(line);
      wrap.appendChild(plank());
      shelvesEl.appendChild(wrap);
    });

    if (!books.some(b => b.status !== 'wish')) {
      const e = h('div', 'empty');
      e.appendChild(h('p', 'big', 'Dusty in here.'));
      e.appendChild(h('p', '', 'Tap the + to put your first book on the shelf.'));
      shelvesEl.prepend(e);
    } else if (!shelfBooks.length && !(showWant && want.length)) {
      shelvesEl.prepend(h('div', 'empty', 'Nothing here yet.'));
    }
    updateStats();
  }

  /* ---------- wishlist ---------- */
  function normalizeUrl(raw) {
    raw = (raw || '').trim();
    if (!raw) return '';
    if (!/^[a-z][a-z0-9+.-]*:/i.test(raw)) raw = 'https://' + raw;
    try {
      const u = new URL(raw);
      return (u.protocol === 'http:' || u.protocol === 'https:') ? u.href : null;
    } catch (e) { return null; }
  }
  function shopName(link) {
    try { return new URL(link).hostname.replace(/^www\./, ''); } catch (e) { return ''; }
  }

  function makeWishCard(b) {
    const L = look(b);
    const card = h('div', 'wish');
    card.style.setProperty('--tilt', ((rnd(b.id, 7) - .5) * 3).toFixed(2) + 'deg');
    card.appendChild(h('i', 'pin'));

    const top = h('button', 'wish-top');
    top.type = 'button';
    const th = h('div', 'wthumb');
    th.style.background = L.bg; th.style.color = L.fg;
    if (b.cover) {
      const im = new Image(); im.alt = ''; im.src = b.cover;
      im.onerror = () => im.remove();
      th.appendChild(im);
    }
    th.appendChild(h('span', '', b.title.slice(0, 18)));
    const tx = h('div', 'wtext');
    tx.appendChild(h('strong', '', b.title));
    tx.appendChild(h('span', '', b.author || 'Unknown author'));
    if (b.price) tx.appendChild(h('em', 'price', b.price));
    top.append(th, tx);
    top.addEventListener('click', () => openDetail(b, false));
    card.appendChild(top);

    if (b.link) {
      const a = h('a', 'buy', 'Buy \u00b7 ' + shopName(b.link));
      a.href = b.link; a.target = '_blank'; a.rel = 'noopener noreferrer';
      card.appendChild(a);
    } else {
      const bt = h('button', 'buy nolink', '+ Add buy link');
      bt.type = 'button';
      bt.addEventListener('click', () => openDetail(b, false));
      card.appendChild(bt);
    }
    return card;
  }

  function renderWishboard(list) {
    const board = h('div', 'board');
    board.appendChild(h('div', 'shelf-label', 'Wishlist \u00b7 books I want to buy'));
    if (!list.length) {
      const e = h('div', 'empty');
      e.appendChild(h('p', 'big', 'Nothing on the wishlist.'));
      e.appendChild(h('p', '', 'Tap + and choose Wishlist to save a book you want, with a link to buy it.'));
      board.appendChild(e);
    }
    list.forEach(b => board.appendChild(makeWishCard(b)));
    shelvesEl.appendChild(board);
  }

  function updateStats() {
    const done = books.filter(b => b.status === 'done').length;
    const reading = books.filter(b => b.status === 'reading').length;
    const want = books.filter(b => b.status === 'want').length;
    const wish = books.filter(b => b.status === 'wish').length;
    const own = books.length - wish;
    $('#stats').textContent = `${own} books · ${done} finished · ${reading} reading · ${want} to read · ${wish} on wishlist`;
    const wb = document.querySelector('#filters [data-f="wish"]');
    if (wb) wb.textContent = wish ? `Wishlist (${wish})` : 'Wishlist';
  }

  /* ---------- sheets ---------- */
  function openSheet(id) {
    const s = $(id);
    s.hidden = false;
    requestAnimationFrame(() => requestAnimationFrame(() => s.classList.add('open')));
    document.body.classList.add('noscroll');
  }
  function closeSheet(s) {
    if (s.id === 'sheet-add') stopScan();
    s.classList.remove('open');
    setTimeout(() => { s.hidden = true; }, 260);
    if (![...document.querySelectorAll('.sheet.open')].some(x => x !== s)) document.body.classList.remove('noscroll');
  }
  document.querySelectorAll('.sheet').forEach(s => {
    s.addEventListener('click', e => { if (e.target === s) closeSheet(s); });
  });
  document.querySelectorAll('[data-close]').forEach(b =>
    b.addEventListener('click', () => closeSheet(b.closest('.sheet'))));

  /* ---------- detail sheet ---------- */
  function pull(el, b) {
    el.classList.add('pulled');
    setTimeout(() => { el.classList.remove('pulled'); openDetail(b, false); }, 220);
  }

  function renderCover(b) {
    const box = $('#d-cover');
    box.textContent = '';
    const L = look(b);
    const fallback = () => {
      box.textContent = '';
      box.style.background = L.bg;
      box.style.color = L.fg;
      box.style.fontFamily = L.font;
      box.appendChild(h('span', 'fc-title', b.title || 'Untitled'));
      box.appendChild(h('span', 'fc-author', b.author || ''));
    };
    box.style.background = '';
    if (b.cover) {
      const img = new Image();
      img.alt = b.title;
      img.onload = () => { if (img.naturalWidth < 20) fallback(); };
      img.onerror = fallback;
      img.src = b.cover;
      box.appendChild(img);
    } else fallback();
    const wrap = box.parentElement;
    wrap.classList.remove('flip'); void wrap.offsetWidth; wrap.classList.add('flip');
  }

  function renderStars(n) {
    const box = $('#d-stars');
    box.textContent = '';
    for (let i = 1; i <= 5; i++) {
      const s = h('button', 'star' + (i <= n ? ' on' : ''), '★');
      s.type = 'button';
      s.addEventListener('click', () => {
        current.rating = current.rating === i ? 0 : i;
        renderStars(current.rating);
      });
      box.appendChild(s);
    }
  }

  function setSeg(status) {
    document.querySelectorAll('#d-status button').forEach(b => b.classList.toggle('on', b.dataset.s === status));
  }
  function syncWishFields() {
    const w = current.status === 'wish';
    $('#wish-fields').hidden = !w;
    $('#d-got').hidden = !w || currentIsNew;
    $('.stars').hidden = w;
  }
  document.querySelectorAll('#d-status button').forEach(b =>
    b.addEventListener('click', () => { current.status = b.dataset.s; setSeg(current.status); syncWishFields(); }));
  let gotIt = false;
  $('#d-got').addEventListener('click', () => {
    current.status = 'want'; setSeg('want'); syncWishFields();
    gotIt = true;
    $('#d-save').click();
  });

  function openDetail(b, isNew) {
    current = Object.assign({}, b);
    currentIsNew = isNew;
    $('#d-title').value = current.title || '';
    $('#d-author').value = current.author || '';
    $('#d-pages').value = current.pages || '';
    $('#d-notes').value = current.notes || '';
    $('#d-link').value = current.link || '';
    $('#d-price').value = current.price || '';
    syncWishFields();
    $('#d-delete').textContent = isNew ? 'Cancel' : 'Remove';
    setSeg(current.status);
    renderStars(current.rating || 0);
    renderCover(current);
    openSheet('#sheet-book');
  }

  $('#d-save').addEventListener('click', async () => {
    current.title = $('#d-title').value.trim() || 'Untitled';
    current.author = $('#d-author').value.trim();
    current.pages = parseInt($('#d-pages').value, 10) || 0;
    current.notes = $('#d-notes').value;
    current.price = $('#d-price').value.trim();
    const link = normalizeUrl($('#d-link').value);
    if (link === null) { toast('That link does not look right'); return; }
    current.link = link;
    await DB.put(current);
    const i = books.findIndex(x => x.id === current.id);
    if (i >= 0) books[i] = current; else books.push(current);
    closeSheet($('#sheet-book'));
    render();
    toast(current.status === 'wish' ? 'Added to wishlist' : (currentIsNew || gotIt) ? 'On the shelf!' : 'Saved');
    gotIt = false;
  });

  $('#d-delete').addEventListener('click', async () => {
    if (!currentIsNew) {
      if (!confirm('Remove this book from your shelf?')) return;
      await DB.del(current.id);
      books = books.filter(x => x.id !== current.id);
      render();
    }
    closeSheet($('#sheet-book'));
  });

  /* ---------- add flow ---------- */
  let addMode = 'own';
  function setAddMode(m) {
    addMode = m;
    document.querySelectorAll('#add-mode button').forEach(b => b.classList.toggle('on', b.dataset.m === m));
  }
  $('#add-mode').addEventListener('click', e => { const b = e.target.closest('button'); if (b) setAddMode(b.dataset.m); });

  function newBook(data) {
    return {
      id: uid(),
      title: data.title || '', author: data.author || '', pages: data.pages || 0,
      isbn: data.isbn || '', cover: data.cover || '',
      status: addMode === 'wish' ? 'wish' : 'want', rating: 0, notes: '', link: '', price: '', added: Date.now()
    };
  }

  function addFromResult(r) {
    const dup = books.find(b => (r.isbn && b.isbn === r.isbn) ||
      (b.title.toLowerCase() === r.title.toLowerCase() && b.author === r.author));
    if (dup) { toast('Already on your shelf'); return; }
    closeSheet($('#sheet-add'));
    setTimeout(() => openDetail(newBook(r), true), 280);
  }

  async function runSearch() {
    const q = $('#q').value;
    const msg = $('#add-msg'), ul = $('#results');
    ul.textContent = '';
    if (!q.trim()) return;
    msg.textContent = 'Searching the library...';
    try {
      const res = await API.search(q);
      msg.textContent = res.length ? '' : 'No luck. Try another spelling, or add it manually.';
      res.forEach(r => {
        const li = h('li', 'result');
        const img = h('div', 'rthumb');
        if (r.cover) { const im = new Image(); im.src = r.cover; im.alt = ''; im.onerror = () => im.remove(); img.appendChild(im); }
        const txt = h('div', 'rtext');
        txt.appendChild(h('strong', '', r.title));
        txt.appendChild(h('span', '', r.author || 'Unknown author'));
        li.append(img, txt);
        li.addEventListener('click', () => addFromResult(r));
        ul.appendChild(li);
      });
    } catch (e) {
      msg.textContent = 'Could not reach the library. Check your connection.';
    }
  }

  let st;
  $('#q').addEventListener('input', () => { clearTimeout(st); st = setTimeout(runSearch, 450); });
  $('#q').addEventListener('keydown', e => { if (e.key === 'Enter') { clearTimeout(st); runSearch(); $('#q').blur(); } });

  $('#btn-manual').addEventListener('click', () => {
    const t = $('#q').value.trim();
    closeSheet($('#sheet-add'));
    setTimeout(() => openDetail(newBook({ title: API.isIsbn(t) ? '' : t }), true), 280);
  });

  /* ---------- scan ---------- */
  function stopScan() {
    Scan.stop();
    $('#scan-box').hidden = true;
  }
  $('#btn-scan-stop').addEventListener('click', stopScan);

  $('#btn-scan').addEventListener('click', async () => {
    const msg = $('#add-msg');
    $('#results').textContent = '';
    msg.textContent = 'Point the camera at the barcode on the back of the book.';
    $('#scan-box').hidden = false;
    try {
      await Scan.start($('#video'), async code => {
        stopScan();
        msg.textContent = 'Found ' + code + '. Looking it up...';
        try {
          const b = await API.byIsbn(code);
          if (b) addFromResult(b);
          else { msg.textContent = 'Barcode ' + code + ' is not in the library. Add it manually.'; $('#q').value = code; }
        } catch (e) { msg.textContent = 'Could not reach the library.'; }
      });
    } catch (e) {
      stopScan();
      msg.textContent = 'Camera unavailable: allow camera access in Safari, or type the ISBN instead.';
    }
  });

  /* ---------- main buttons ---------- */
  $('#btn-add').addEventListener('click', () => {
    $('#q').value = ''; $('#results').textContent = ''; $('#add-msg').textContent = '';
    setAddMode(filter === 'wish' ? 'wish' : 'own');
    openSheet('#sheet-add');
  });
  $('#btn-menu').addEventListener('click', () => { updateStats(); openSheet('#sheet-menu'); });

  $('#filters').addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    filter = b.dataset.f;
    document.querySelectorAll('#filters button').forEach(x => x.classList.toggle('on', x === b));
    b.scrollIntoView({ inline: 'center', block: 'nearest', behavior: 'smooth' });
    render();
  });

  /* ---------- backup ---------- */
  $('#btn-export').addEventListener('click', () => {
    const blob = new Blob([JSON.stringify({ app: 'myshelf', version: 1, books }, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'my-shelf-backup.json';
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  });

  $('#file-import').addEventListener('change', async e => {
    const f = e.target.files[0]; if (!f) return;
    try {
      const data = JSON.parse(await f.text());
      const list = Array.isArray(data) ? data : data.books;
      if (!Array.isArray(list)) throw new Error('bad file');
      const have = new Set(books.map(b => b.id));
      const add = list.filter(b => b && b.id && b.title && !have.has(b.id));
      await DB.putMany(add);
      books = books.concat(add);
      render();
      closeSheet($('#sheet-menu'));
      toast(`Imported ${add.length} book${add.length === 1 ? '' : 's'}`);
    } catch (err) { toast('That file did not look like a backup'); }
    e.target.value = '';
  });

  /* ---------- boot ---------- */
  let rt;
  window.addEventListener('resize', () => { clearTimeout(rt); rt = setTimeout(render, 150); });

  (async function init() {
    DB.persist();
    try { books = await DB.all(); } catch (e) { books = []; toast('Storage unavailable'); }
    render();
    if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
  })();
})();
