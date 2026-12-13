'use strict';
App.Reports = {
  month: U.today().slice(0, 7), yearly: false, charts: [],
  // لا تُجمع العملات المختلفة معاً: كل تقرير بعملة العرض المختارة
  items() { return App.state.tx.filter(t => t.type !== 'transfer' && App.Accounts.get(t.accountId)?.currency === App.state.currency); },
  sum: (list, type) => list.reduce((s, t) => s + (t.type === type ? t.amount : 0), 0),
  byCategory(list) {
    return list.filter(t => t.type === 'expense').reduce((m, t) => m.set(t.category, (m.get(t.category) || 0) + t.amount), new Map());
  },
  home() {
    const c = App.state.currency, m = U.today().slice(0, 7), list = this.items().filter(t => t.date.startsWith(m));
    const inc = this.sum(list, 'income'), exp = this.sum(list, 'expense'), spent = this.byCategory(list);
    const total = App.state.accounts.filter(a => a.currency === c).reduce((s, a) => s + App.Accounts.balance(a), 0);
    const budgets = Object.entries(App.state.meta.budgets.map).filter(([k]) => k.startsWith(c + '|')).map(([k, limit]) => {
      const cat = k.slice(c.length + 1), used = spent.get(cat) || 0;
      return `<p>${U.esc(cat)}: ${U.money(used, c)} من ${U.money(limit, c)} ${used > limit ? '<b class="out">تجاوزت الميزانية</b>' : ''}<progress class="${used > limit ? 'over' : ''}" max="${limit}" value="${used}"></progress></p>`;
    }).join('');
    U.$('#view').innerHTML = `<section class="hero">إجمالي الأصول<b>${U.money(total, c)}</b></section>
      <div class="stats"><div>إيرادات الشهر<b class="in">${U.money(inc, c)}</b></div><div>مصروفات الشهر<b class="out">${U.money(exp, c)}</b></div><div>صافي التدفق<b class="${inc < exp ? 'out' : 'in'}">${U.money(inc - exp, c)}</b></div></div>
      ${budgets ? `<h2>ميزانية الشهر</h2><div class="box">${budgets}</div>` : ''}
      <h2>آخر المعاملات</h2>${App.Tx.list([...App.state.tx].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 5), 'اضغط + لتسجيل أول معاملة.')}`;
  },
  render() {
    const c = App.state.currency, k = U.scale(c), all = this.items();
    const list = all.filter(t => t.date.startsWith(this.month));
    U.$('#view').innerHTML = `<div class="filters"><input type="month" id="month" value="${this.month}" aria-label="الشهر"><button id="mode">${this.yearly ? 'عرض يومي' : 'عرض شهري للسنة'}</button></div>
      <h2>المصروفات حسب الفئة</h2><div class="box"><canvas id="pie"></canvas><div id="shares"></div></div>
      <h2>${this.yearly ? 'الاتجاه الشهري' : 'الاتجاه اليومي'}</h2><div class="box"><canvas id="bar"></canvas></div>`;
    U.$('#month').onchange = e => { this.month = e.target.value || this.month; App.render(); };
    U.$('#mode').onclick = () => { this.yearly = !this.yearly; App.render(); };
    const cats = [...this.byCategory(list)].sort((a, b) => b[1] - a[1]), total = this.sum(list, 'expense');
    U.$('#shares').innerHTML = cats.map(([n, v]) => `<p>${U.esc(n)}: ${U.money(v, c)} (${Math.round(v / total * 100)}%)</p>`).join('') || '<p>لا توجد مصروفات في هذا الشهر.</p>';
    if (!window.Chart) return App.toast('تعذر تحميل المخططات. اتصل بالإنترنت مرة واحدة');
    const year = this.month.slice(0, 4), [y, mo] = this.month.split('-').map(Number);
    const keys = Array.from({ length: this.yearly ? 12 : new Date(y, mo, 0).getDate() }, (_, i) => `${this.yearly ? year : this.month}-${String(i + 1).padStart(2, '0')}`);
    const series = type => keys.map(key => this.sum(all.filter(t => t.date.startsWith(key)), type) / k);
    Chart.defaults.color = getComputedStyle(document.body).color;
    this.charts = [
      new Chart(U.$('#pie'), { type: 'doughnut', data: { labels: cats.map(x => x[0]), datasets: [{ data: cats.map(x => x[1] / k), backgroundColor: ['#0f766e','#e0a526','#b4232f','#3b6fb6','#7c5cbf','#5e8c31','#d9682b','#64748b'] }] } }),
      new Chart(U.$('#bar'), { type: 'bar', data: { labels: keys.map(x => +x.slice(-2)), datasets: [{ label: 'إيرادات', data: series('income'), backgroundColor: '#16a34a' }, { label: 'مصروفات', data: series('expense'), backgroundColor: '#dc4453' }] } })
    ];
  },
  destroy() { this.charts.forEach(c => c.destroy()); this.charts = []; }
};
