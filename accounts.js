'use strict';
App.Accounts = {
  get: id => App.state.accounts.find(a => a.id === id),
  balance(a) {
    return App.state.tx.reduce((sum, t) => {
      if (t.accountId === a.id) sum += t.type === 'income' ? t.amount : -t.amount;
      if (t.type === 'transfer' && t.toId === a.id) sum += t.toAmount;
      return sum;
    }, a.initial);
  },
  render() {
    U.$('#view').innerHTML = `<button class="primary" data-act="account">إضافة حساب</button><h2>حساباتك</h2><div class="ledger">${
      App.state.accounts.map(a => `<button class="row" data-act="account" data-id="${U.esc(a.id)}"><span>${U.esc(a.icon)}</span><span>${U.esc(a.name)}<small>${a.currency}</small></span><b>${U.money(this.balance(a), a.currency)}</b></button>`).join('') || '<p class="row">أضف حسابك الأول لتبدأ التسجيل.</p>'}</div>`;
  },
  form(id) {
    const a = this.get(id), used = a && App.state.tx.some(t => t.accountId === id || t.toId === id);
    const cur = a?.currency || App.state.currency;
    App.sheet(a ? 'تعديل الحساب' : 'حساب جديد', `
      <label>اسم الحساب<input name="name" required maxlength="40" value="${U.esc(a?.name)}" placeholder="نقدي، بنك، AliPay"></label>
      <label>الأيقونة<select name="icon">${U.options(['💵','🏦','💳','📱','👛','🐖'].map(i => [i, i]), a?.icon)}</select></label>
      <label>العملة<select name="currency" ${used ? 'disabled' : ''}>${U.options(U.currencies.map(c => [c, c]), cur)}</select></label>
      <label>الرصيد الابتدائي<input name="initial" inputmode="decimal" value="${a ? a.initial / U.scale(cur) : 0}"></label>`,
      async f => {
        const currency = f.currency || cur, name = f.name.trim();
        if (!name) throw new Error('اكتب اسم الحساب');
        await DB.put('accounts', { id: a?.id || U.uid(), name, icon: f.icon, currency, initial: U.toMinor(f.initial, currency) });
      },
      a && (async () => {
        if (used) throw new Error('لا يمكن حذف حساب له معاملات. احذفها أو انقلها أولاً');
        await DB.del('accounts', id);
      }));
  }
};
