'use strict';
App.Tx = {
  filter: { from: '', to: '', category: '', account: '' },
  row(t) {
    const a = App.Accounts.get(t.accountId), to = App.Accounts.get(t.toId);
    const title = t.type === 'transfer' ? `تحويل إلى ${to?.name}` : t.category;
    const cls = { income: 'in', expense: 'out', transfer: '' }[t.type];
    const sign = { income: '+', expense: '−', transfer: '⇄ ' }[t.type];
    return `<button class="row" data-act="tx" data-id="${U.esc(t.id)}"><span>${U.esc(a?.icon)}</span><span>${U.esc(title)}<small>${U.date(t.date)}، ${U.esc(a?.name)} ${U.esc(t.note)}</small></span><b class="${cls}">${sign}${U.money(t.amount, a.currency)}</b></button>`;
  },
  list(items, empty) {
    return `<div class="ledger">${[...items].sort((a, b) => b.date.localeCompare(a.date) || b.id.localeCompare(a.id)).map(this.row).join('') || `<p class="row">${empty}</p>`}</div>`;
  },
  filtered() {
    const f = this.filter;
    return App.state.tx.filter(t => (!f.from || t.date >= f.from) && (!f.to || t.date <= f.to) &&
      (!f.category || t.category === f.category) && (!f.account || t.accountId === f.account || t.toId === f.account));
  },
  render() {
    const f = this.filter, c = App.state.meta.categories;
    const cats = [...new Set([...c.expense, ...c.income, ...App.state.tx.map(t => t.category).filter(Boolean)])];
    U.$('#view').innerHTML = `<div class="filters">
      <label>من<input type="date" data-filter="from" value="${f.from}"></label><label>إلى<input type="date" data-filter="to" value="${f.to}"></label>
      <select data-filter="category" aria-label="الفئة">${U.options([['', 'كل الفئات'], ...cats.map(x => [x, x])], f.category)}</select>
      <select data-filter="account" aria-label="الحساب">${U.options([['', 'كل الحسابات'], ...App.state.accounts.map(a => [a.id, a.name])], f.account)}</select></div>
      ${this.list(this.filtered(), 'لا توجد معاملات مطابقة.')}`;
  },
  form(id) {
    const s = App.state, t = s.tx.find(x => x.id === id);
    if (!s.accounts.length) { App.toast('أضف حساباً أولاً'); return App.Accounts.form(); }
    const accs = s.accounts.map(a => [a.id, `${a.name} (${a.currency})`]);
    const from = t && App.Accounts.get(t.accountId), to = t && App.Accounts.get(t.toId);
    App.sheet(t ? 'تعديل المعاملة' : 'معاملة جديدة', `
      <label>النوع<select name="type">${U.options([['expense','مصروف'],['income','إيراد'],['transfer','تحويل']], t?.type || 'expense')}</select></label>
      <label>المبلغ<input name="amount" required inputmode="decimal" value="${t ? t.amount / U.scale(from.currency) : ''}"></label>
      <label data-for="expense income">الفئة<select name="category"></select></label>
      <label>الحساب<select name="accountId">${U.options(accs, t?.accountId)}</select></label>
      <label data-for="transfer">إلى حساب<select name="toId">${U.options(accs, t?.toId)}</select></label>
      <label data-for="transfer">المبلغ المستلم (عند اختلاف العملة)<input name="toAmount" inputmode="decimal" value="${to ? t.toAmount / U.scale(to.currency) : ''}"></label>
      <label>التاريخ<input type="date" name="date" required value="${t?.date || U.today()}"></label>
      <label>ملاحظات<input name="note" maxlength="200" value="${U.esc(t?.note)}"></label>`,
      async f => {
        const a = App.Accounts.get(f.accountId), b = App.Accounts.get(f.toId), transfer = f.type === 'transfer';
        const amount = U.toMinor(f.amount, a.currency);
        if (amount <= 0) throw new Error('المبلغ يجب أن يكون أكبر من صفر');
        const v = { id: t?.id || U.uid(), type: f.type, amount, accountId: a.id, date: f.date, note: f.note.trim(), category: transfer ? '' : f.category };
        if (transfer) {
          if (a.id === b.id) throw new Error('اختر حسابين مختلفين');
          if (a.currency !== b.currency && !f.toAmount) throw new Error('أدخل المبلغ المستلم');
          v.toId = b.id;
          v.toAmount = a.currency === b.currency ? amount : U.toMinor(f.toAmount, b.currency);
          if (v.toAmount <= 0) throw new Error('المبلغ المستلم غير صحيح');
        }
        await DB.put('tx', v);
      },
      t && (() => DB.del('tx', id)));
    const form = U.$('#sheet form');
    const sync = () => {
      const type = form.type.value, list = s.meta.categories[type] || [];
      form.querySelectorAll('[data-for]').forEach(e => e.hidden = !e.dataset.for.includes(type));
      const all = t?.type === type && t.category && !list.includes(t.category) ? [...list, t.category] : list;
      form.category.innerHTML = U.options(all.map(x => [x, x]), t?.category);
    };
    form.type.onchange = sync; sync();
  }
};
