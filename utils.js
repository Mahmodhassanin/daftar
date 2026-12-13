'use strict';
const App = { state: { accounts: [], tx: [], meta: {}, currency: 'EGP' } };
const U = {
  currencies: ['EGP','SAR','AED','USD','EUR','GBP','KWD','CNY'],
  $: s => document.querySelector(s),
  esc: s => String(s ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`),
  uid: () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8),
  // المبالغ تُخزَّن أعداداً صحيحة (قروش/فلوس) لتجنب أخطاء الكسور
  scale: c => 10 ** new Intl.NumberFormat('en', { style: 'currency', currency: c }).resolvedOptions().maximumFractionDigits,
  toMinor(v, c) {
    const s = String(v).trim().replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d)).replace('٫', '.').replace(/[,٬\s]/g, '');
    const n = /^-?(\d+(\.\d*)?|\.\d+)$/.test(s) ? Math.round(Number(s) * U.scale(c)) : NaN;
    if (!Number.isSafeInteger(n)) throw new Error('أدخل مبلغاً صحيحاً');
    return n;
  },
  money: (n, c) => new Intl.NumberFormat('ar-EG', { style: 'currency', currency: c }).format(n / U.scale(c)),
  today() { const d = new Date(); return new Date(d - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 10); },
  date: s => new Date(s + 'T00:00').toLocaleDateString('ar-EG', { day: 'numeric', month: 'short', year: 'numeric' }),
  options: (list, sel) => list.map(([v, t]) => `<option value="${U.esc(v)}" ${v === sel ? 'selected' : ''}>${U.esc(t)}</option>`).join(''),
  download(name, text, type) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([text], { type }));
    a.download = name; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }
};
