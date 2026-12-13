'use strict';
const DB = {
  stores: ['accounts', 'tx', 'meta'],
  open() {
    return new Promise((ok, no) => {
      const r = indexedDB.open('daftar', 1);
      r.onupgradeneeded = () => DB.stores.forEach(s => r.result.createObjectStore(s, { keyPath: 'id' }));
      r.onsuccess = () => { DB.db = r.result; ok(); };
      r.onerror = () => no(r.error);
    });
  },
  run(stores, mode, fn) {
    return new Promise((ok, no) => {
      const t = DB.db.transaction(stores, mode);
      const req = fn(t);
      t.oncomplete = () => ok(req && req.result);
      t.onerror = t.onabort = () => no(t.error);
    });
  },
  all: s => DB.run(s, 'readonly', t => t.objectStore(s).getAll()),
  stamp: old => Math.max(Date.now(), (old?.updatedAt || 0) + 1),
  change(s, id, make) {
    return DB.run(s, 'readwrite', t => {
      const o = t.objectStore(s), r = o.get(id);
      r.onsuccess = () => { const v = make(r.result); if (v) o.put(v); };
    });
  },
  put: (s, v) => DB.change(s, v.id, old => ({ ...v, updatedAt: DB.stamp(old) })),
  // الحذف علامة وليس إزالة، حتى ينتقل إلى الأجهزة الأخرى
  del: (s, id) => DB.change(s, id, old => old && { ...old, deleted: true, updatedAt: DB.stamp(old) }),
  // دمج ذري: الأحدث يفوز لكل سجل
  merge: data => DB.run(DB.stores, 'readwrite', t => DB.stores.forEach(s => {
    const o = t.objectStore(s);
    data[s].forEach(v => {
      const r = o.get(v.id);
      r.onsuccess = () => {
        const old = r.result, a = v.updatedAt || 0, b = old?.updatedAt || 0;
        if (!old || a > b || (a === b && JSON.stringify(v) > JSON.stringify(old))) o.put(v);
      };
    });
  }))
};
