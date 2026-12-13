'use strict';
// المزامنة: كل جهاز يكتب ملفه الخاص في المجلد المشترك ويدمج ملفات الآخرين، فلا يمسح أحد تعديلات غيره
App.Sync = {
  token: '', expires: 0, busy: false,
  api: 'https://www.googleapis.com/drive/v3/files',
  get clientId() { return store.get('clientId') || ''; },
  get folder() { return store.get('folder') || ''; },
  device() { let d = store.get('device'); if (!d) store.set('device', d = U.uid()); return d; },
  ready() { return this.token && Date.now() < this.expires; },
  loadGoogle() {
    if (window.google?.accounts || document.getElementById('gsi')) return;
    const s = document.createElement('script');
    s.id = 'gsi'; s.src = 'https://accounts.google.com/gsi/client';
    s.onerror = () => s.remove();
    document.head.append(s);
  },
  // يجب أن تُستدعى من ضغطة زر حتى لا يحجب المتصفح نافذة Google
  signIn(then) {
    if (this.ready()) return then();
    if (!this.clientId) return App.toast('أدخل Client ID من الإعدادات');
    if (!window.google?.accounts) { this.loadGoogle(); return App.toast('جارٍ تحميل Google، اضغط مرة أخرى'); }
    google.accounts.oauth2.initTokenClient({
      client_id: this.clientId,
      scope: 'https://www.googleapis.com/auth/drive',
      callback: r => {
        if (r.error) return App.toast('لم يتم تسجيل الدخول');
        this.token = r.access_token; this.expires = Date.now() + (r.expires_in - 60) * 1000;
        then();
      },
      error_callback: () => App.toast('أُغلقت نافذة تسجيل الدخول')
    }).requestAccessToken({ prompt: '' });
  },
  async call(url, options = {}) {
    const r = await fetch(url, { ...options, cache: 'no-store', headers: { ...options.headers, Authorization: 'Bearer ' + this.token } });
    if (r.status === 401) this.token = '';
    if (!r.ok) throw new Error(r.status === 404 ? 'المجلد غير موجود أو غير مشارك معك' : 'خطأ من Drive: ' + r.status);
    return r.json();
  },
  create(meta) {
    return this.call(this.api + '?supportsAllDrives=true', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(meta) });
  },
  async list() {
    const files = [];
    let page = '';
    do {
      const q = new URLSearchParams({ q: `'${this.folder}' in parents and trashed=false and name contains 'daftar-'`, fields: 'nextPageToken,files(id,name)', pageSize: 100, supportsAllDrives: true, includeItemsFromAllDrives: true, pageToken: page });
      const r = await this.call(this.api + '?' + q);
      files.push(...r.files); page = r.nextPageToken || '';
    } while (page);
    return files.filter(f => f.name.endsWith('.json'));
  },
  signature: d => DB.stores.map(s => d[s].map(r => r.id + ':' + (r.updatedAt || 0)).sort().join()).join('|'),
  async run(quiet) {
    if (this.busy || !this.folder || !this.ready() || !navigator.onLine) return;
    this.busy = true;
    try {
      await this.call(`${this.api}/${this.folder}?fields=id&supportsAllDrives=true`);
      const name = `daftar-${this.device()}.json`;
      let mine, remote = '', bad = 0;
      for (const f of await this.list()) {
        if (f.name === name) mine = f;
        const data = await this.call(`${this.api}/${f.id}?alt=media&supportsAllDrives=true`).catch(e => { if (e instanceof SyntaxError) return null; throw e; });
        if (!App.validate(data)) { bad++; continue; }
        await DB.merge(data);
        if (f.name === name) remote = this.signature(data);
      }
      const [accounts, tx, meta] = await Promise.all(DB.stores.map(DB.all));
      const local = { app: 'daftar', version: 2, accounts, tx, meta };
      if (this.signature(local) !== remote) {
        mine ||= await this.create({ name, parents: [this.folder] });
        await this.call(`https://www.googleapis.com/upload/drive/v3/files/${mine.id}?uploadType=media&supportsAllDrives=true`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(local) });
      }
      await App.load();
      store.set('lastSync', new Date().toLocaleString('ar-EG'));
      if (bad) App.toast(`تم التزامن، مع تجاهل ${bad} ملف تالف`);
      else if (!quiet) App.toast('تمت المزامنة');
    } catch (e) { App.toast('تعذرت المزامنة: ' + e.message); }
    finally { this.busy = false; }
  },
  later() { clearTimeout(this.timer); this.timer = setTimeout(() => this.run(true), 2000); }
};
