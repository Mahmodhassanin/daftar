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
  put: (s, v) => DB.run(s, 'readwrite', t => t.objectStore(s).put(v)),
  del: (s, id) => DB.run(s, 'readwrite', t => t.objectStore(s).delete(id)),
  // استبدال ذري: إما أن ينجح الاستيراد كله أو لا يتغير شيء
  replaceAll: data => DB.run(DB.stores, 'readwrite', t => DB.stores.forEach(s => {
    const o = t.objectStore(s); o.clear(); data[s].forEach(v => o.put(v));
  }))
};
