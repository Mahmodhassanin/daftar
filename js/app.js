'use strict';
const store = {
  get: k => { try { return localStorage.getItem(k); } catch { return null; } },
  set: (k, v) => { try { localStorage.setItem(k, v); } catch {} }
};
const defaults = () => ({
  categories: { id: 'categories', expense: ['طعام','نقل','تسوق','فواتير','صحة','ترفيه','أخرى'], income: ['راتب','عمل حر','هدية','أخرى'] },
  budgets: { id: 'budgets', map: {} }
});

App.toast = msg => {
  U.$('#toast').textContent = msg;
  clearTimeout(App.timer);
  App.timer = setTimeout(() => U.$('#toast').textContent = '', 3500);
};
App.sheet = (title, body, save, remove) => {
  const d = U.$('#sheet');
  d.innerHTML = `<form><h2>${title}</h2>${body}<p role="alert" class="out"></p><div class="actions"><button class="primary">حفظ</button><button type="button" id="cancel">إلغاء</button>${remove ? '<button type="button" id="remove" class="danger">حذف</button>' : ''}</div></form>`;
  const form = d.querySelector('form');
  const done = async fn => {
    try { await fn(); d.close(); await App.load(); App.toast('تم الحفظ'); App.Sync.later(); }
    catch (e) { form.querySelector('[role=alert]').textContent = e.message; }
  };
  form.onsubmit = e => { e.preventDefault(); done(() => save(Object.fromEntries(new FormData(form)))); };
  d.querySelector('#cancel').onclick = () => d.close();
  if (remove) d.querySelector('#remove').onclick = () => confirm('تأكيد الحذف؟') && done(remove);
  d.showModal();
};

App.load = async () => {
  const [accounts, tx, meta] = await Promise.all(DB.stores.map(DB.all));
  const live = tx.filter(t => !t.deleted), used = new Set(live.flatMap(t => [t.accountId, t.toId]));
  // الحساب المحذوف يبقى ظاهراً إن أضاف مستخدم آخر معاملة عليه
  Object.assign(App.state, { accounts: accounts.filter(a => !a.deleted || used.has(a.id)), tx: live, meta: { ...defaults(), ...Object.fromEntries(meta.map(m => [m.id, m])) } });
  App.render();
};
App.render = () => {
  const page = location.hash.slice(1) || 'home';
  App.Reports.destroy();
  document.querySelectorAll('#nav a').forEach(a => a.classList.toggle('on', a.hash === '#' + page));
  const pages = { home: () => App.Reports.home(), tx: () => App.Tx.render(), accounts: () => App.Accounts.render(), reports: () => App.Reports.render(), settings: App.settings };
  (pages[page] || pages.home)();
};

App.theme = () => {
  const t = store.get('theme') || 'auto';
  document.documentElement.dataset.theme = t === 'auto' ? (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light') : t;
};
App.settings = () => {
  const S = App.Sync;
  U.$('#view').innerHTML = `<h2>Google Drive</h2><div class="box"><p>${S.folder ? 'المجلد مربوط. آخر مزامنة: ' + U.esc(store.get('lastSync') || 'لم تتم') : 'غير مربوط'}</p><div class="actions"><button data-act="drive">إعداد الربط</button><button data-act="newFolder">إنشاء مجلد مشترك</button><button data-act="sync">مزامنة الآن</button>${S.folder ? '<button data-act="share">نسخ رابط المجلد</button>' : ''}</div></div><h2>المظهر</h2><select id="theme">${U.options([['auto','حسب الجهاز'],['light','فاتح'],['dark','داكن']], store.get('theme') || 'auto')}</select>
    <h2>التخصيص</h2><div class="actions"><button data-act="categories">الفئات</button><button data-act="budgets">الميزانيات الشهرية</button></div>
    <h2>البيانات</h2><div class="actions"><button data-act="export">نسخة احتياطية JSON</button><button data-act="csv">تصدير CSV لإكسل</button><label>استعادة نسخة<input type="file" id="import" accept=".json"></label></div>`;
  U.$('#theme').onchange = e => { store.set('theme', e.target.value); App.theme(); };
  U.$('#import').onchange = e => App.import(e.target.files[0]);
};

App.validate = d => {
  const str = v => typeof v === 'string', int = Number.isSafeInteger, list = v => Array.isArray(v) && v.every(str);
  const ok = d?.app === 'daftar' && [d.accounts, d.tx, d.meta].every(x => Array.isArray(x) && x.every(r => r && (r.updatedAt === undefined || int(r.updatedAt)))) &&
    d.accounts.every(a => str(a.id) && str(a.name) && str(a.icon) && U.currencies.includes(a.currency) && int(a.initial));
  const ids = ok && new Set(d.accounts.map(a => a.id));
  return ok && d.tx.every(t => str(t.id) && ['income','expense','transfer'].includes(t.type) && int(t.amount) && t.amount > 0 &&
      ids.has(t.accountId) && /^\d{4}-\d{2}-\d{2}$/.test(t.date) && str(t.category) && str(t.note) &&
      (t.type !== 'transfer' || (ids.has(t.toId) && int(t.toAmount) && t.toAmount > 0))) &&
    d.meta.every(m => (m.id === 'categories' && list(m.expense) && list(m.income)) ||
      (m.id === 'budgets' && m.map && Object.values(m.map).every(v => int(v) && v > 0)));
};
App.import = async file => {
  try {
    const data = JSON.parse(await file.text());
    if (!App.validate(data)) throw new Error();
    if (!confirm('ستُستبدل كل البيانات الحالية. متابعة؟')) return;
    const now = Date.now() + 1, next = {};
    for (const s of DB.stores) {
      const keep = new Set(data[s].map(r => r.id));
      const gone = (await DB.all(s)).filter(r => !keep.has(r.id)).map(r => ({ ...r, deleted: true }));
      next[s] = [...data[s], ...gone].map(r => ({ ...r, updatedAt: now }));
    }
    await DB.merge(next); await App.load(); App.toast('تمت الاستعادة'); App.Sync.later();
  } catch { App.toast('الملف غير صالح ولم يتغير شيء'); }
};

const actions = {
  drive() {
    const S = App.Sync;
    App.sheet('ربط Google Drive', `<label>Client ID<input name="clientId" dir="ltr" required value="${U.esc(S.clientId)}"></label><label>رابط المجلد المشترك (اتركه فارغاً لإنشاء مجلد)<input name="folder" dir="ltr" value="${U.esc(S.folder)}"></label>`, async f => {
      const folder = f.folder.trim().match(/[-\w]{15,}/)?.[0] || '';
      if (f.folder.trim() && !folder) throw new Error('رابط المجلد غير صحيح');
      if (folder !== S.folder && App.state.tx.length && !confirm('ستُدمج بيانات هذا الجهاز مع دفتر المجلد. متابعة؟')) throw new Error('لم يتغير الربط');
      store.set('clientId', f.clientId.trim()); store.set('folder', folder); S.token = ''; S.loadGoogle();
    });
  },
  newFolder() {
    const S = App.Sync;
    if (S.folder) return App.toast('يوجد مجلد مربوط بالفعل');
    S.signIn(async () => {
      try {
        const f = await S.create({ name: 'دفتري المشترك', mimeType: 'application/vnd.google-apps.folder' });
        store.set('folder', f.id); await S.run(); App.render();
      } catch (e) { App.toast(e.message); }
    });
  },
  sync() {
    if (!App.Sync.folder) return App.toast('اربط مجلداً من الإعدادات أولاً');
    App.Sync.signIn(() => App.Sync.run());
  },
  share() {
    const url = 'https://drive.google.com/drive/folders/' + App.Sync.folder;
    navigator.clipboard.writeText(url).then(() => App.toast('نُسخ الرابط. شارك المجلد من Drive بصلاحية محرر'), () => prompt('رابط المجلد', url));
  },
  account: id => App.Accounts.form(id),
  tx: id => App.Tx.form(id),
  export() {
    const { accounts, tx, meta } = App.state;
    U.download(`daftar-${U.today()}.json`, JSON.stringify({ app: 'daftar', version: 1, accounts, tx, meta: Object.values(meta) }), 'application/json');
  },
  csv() {
    const cell = v => { let s = String(v ?? ''); if (/^[=+\-@]/.test(s)) s = "'" + s; return `"${s.replace(/"/g, '""')}"`; };
    const rows = [['التاريخ','النوع','المبلغ','العملة','الفئة','الحساب','إلى حساب','المبلغ المستلم','ملاحظات']].concat(App.state.tx.map(t => {
      const a = App.Accounts.get(t.accountId), b = App.Accounts.get(t.toId);
      return [t.date, { income: 'إيراد', expense: 'مصروف', transfer: 'تحويل' }[t.type], t.amount / U.scale(a.currency), a.currency, t.category, a.name, b?.name, b ? t.toAmount / U.scale(b.currency) : '', t.note];
    }));
    U.download('daftar.csv', '\ufeff' + rows.map(r => r.map(cell).join(',')).join('\r\n'), 'text/csv');
  },
  categories() {
    const c = App.state.meta.categories;
    App.sheet('الفئات (كل فئة في سطر)', `<label>المصروفات<textarea name="expense" rows="7">${U.esc(c.expense.join('\n'))}</textarea></label><label>الإيرادات<textarea name="income" rows="5">${U.esc(c.income.join('\n'))}</textarea></label>`, async f => {
      const lines = s => [...new Set(s.split('\n').map(x => x.trim()).filter(Boolean))];
      const v = { id: 'categories', expense: lines(f.expense), income: lines(f.income) };
      if (!v.expense.length || !v.income.length) throw new Error('أضف فئة واحدة على الأقل في كل قائمة');
      await DB.put('meta', v);
    });
  },
  budgets() {
    const c = App.state.currency, map = { ...App.state.meta.budgets.map }, cats = App.state.meta.categories.expense;
    App.sheet(`الميزانيات الشهرية (${c})`, cats.map((n, i) => `<label>${U.esc(n)}<input name="b${i}" inputmode="decimal" value="${map[c + '|' + n] ? map[c + '|' + n] / U.scale(c) : ''}" placeholder="بلا حد"></label>`).join(''), async f => {
      cats.forEach((n, i) => {
        const v = f['b' + i] ? U.toMinor(f['b' + i], c) : 0;
        if (v > 0) map[c + '|' + n] = v; else delete map[c + '|' + n];
      });
      await DB.put('meta', { id: 'budgets', map });
    });
  }
};

document.addEventListener('click', e => {
  const b = e.target.closest('[data-act]');
  if (b) actions[b.dataset.act](b.dataset.id);
});
document.addEventListener('change', e => {
  const k = e.target.dataset.filter;
  if (k) { App.Tx.filter[k] = e.target.value; App.render(); }
});
U.$('#fab').onclick = () => App.Tx.form();

addEventListener('online', () => App.Sync.run(true));
setInterval(() => document.hidden || App.Sync.run(true), 60000);

(async () => {
  App.theme();
  if (App.Sync.clientId) App.Sync.loadGoogle();
  App.state.currency = store.get('currency') || 'EGP';
  const sel = U.$('#currency');
  sel.innerHTML = U.options(U.currencies.map(c => [c, c]), App.state.currency);
  sel.onchange = () => { App.state.currency = sel.value; store.set('currency', sel.value); App.render(); };
  if ('serviceWorker' in navigator && location.protocol.startsWith('http')) navigator.serviceWorker.register('sw.js').catch(console.warn);
  try {
    await DB.open(); await App.load();
    addEventListener('hashchange', App.render);
    navigator.storage?.persist?.();
  } catch (e) { U.$('#view').textContent = 'تعذر فتح قاعدة البيانات. جرّب متصفحاً آخر أو أوقف التصفح الخفي.'; console.error(e); }
})();
