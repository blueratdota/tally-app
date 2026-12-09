import { usePeople, useCategoryStyle, CategoryLabel } from '@/lib/household';
import { useState } from 'react';
import { peso, localDate, isAdjustment } from '@/lib/format';
import type { Account, AccountType, NetWorth, PersonSpending as PS, Spending, View, Transaction } from '@/lib/api';
import type { Page } from '@/App';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { cn } from '@/lib/utils';
import { ArrowUpRight, Wallet, CreditCard, Landmark, CalendarDays } from 'lucide-react';

const dueText = (d: number) => d < 0 ? `${-d} ${d === -1 ? 'day' : 'days'} overdue` : d === 0 ? 'due today' : d === 1 ? 'due tomorrow' : `due in ${d} days`;

function PersonSpending({ name, data, onCategory }: { name: string; data: PS; onCategory: (c: string) => void }) {
  const style = useCategoryStyle();
  const top = Object.entries(data.categories).sort((a, b) => b[1] - a[1]).slice(0, 3);
  return (
    <Card className="p-5 sm:p-6">
      <div className="flex items-center gap-2 mb-4">
        <span className="flex size-8 items-center justify-center rounded-full bg-accent text-xs font-bold text-primary" aria-hidden="true">{name.split(' ').map(n => n[0]).join('').slice(0, 2)}</span>
        <span className="min-w-0 break-words text-sm font-semibold">{name}</span>
      </div>
      <div className="text-2xl font-bold tracking-tight break-all mb-5">{peso(data.total)}</div>
      {top.length ? <ul className="space-y-4">{top.map(([c, v]) => <li key={c}>
        <div className="flex flex-wrap justify-between gap-2 text-xs mb-2"><button type="button" className="rounded text-left text-muted-foreground hover:text-foreground hover:underline focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring" aria-label={`Show ${c} transactions`} onClick={() => onCategory(c)}><CategoryLabel name={c} /></button><span className="font-semibold">{peso(v)}</span></div>
        <div className="h-1.5 rounded-full bg-muted"><div className="h-full rounded-full" style={{ background: style(c).color, width: `${data.total ? v / data.total * 100 : 0}%` }} /></div>
      </li>)}</ul> : <p className="text-sm text-muted-foreground">No expenses yet this month.</p>}
    </Card>
  );
}

interface Props {
  netWorth: NetWorth;
  spending: Spending | null;
  byType: (t: AccountType) => Account[];
  setPage: (p: Page) => void;
  view: View;
  netWorthByView: Record<View, NetWorth> | null;
  onCategory: (c: string) => void;
  transactions: Transaction[];
  accountName: (id?: string) => string;
}

export default function Dashboard({ netWorth, spending, byType, setPage, view, netWorthByView, onCategory, transactions, accountName }: Props) {
  const PEOPLE = usePeople();
  const today = localDate();
  const currentMonth = today.slice(0, 7);
  const [month, setMonth] = useState(currentMonth);
  const entries = transactions.filter(tx => tx.date <= today && !isAdjustment(tx));
  const months = [...new Set([currentMonth, ...entries.map(tx => tx.date.slice(0, 7))])].sort().reverse();
  const selectedMonth = months.includes(month) ? month : currentMonth;
  const weeks = Array.from({ length: 5 }, () => ({ income: 0, expense: 0 }));
  for (const tx of entries) {
    if (!tx.date.startsWith(selectedMonth) || tx.type === 'transfer') continue;
    const week = Math.min(4, Math.floor((Number(tx.date.slice(8)) - 1) / 7));
    weeks[week][tx.type] += Number(tx.amount);
  }
  const totals = weeks.reduce((sum, week) => ({ income: sum.income + week.income, expense: sum.expense + week.expense }), { income: 0, expense: 0 });
  const scale = Math.max(1, ...weeks.flatMap(week => [week.income, week.expense]));
  const cards = byType('creditcard')
    .filter(a => (a.current ?? 0) > 0 && a.daysUntilDue != null)
    .map(a => ({ ...a, days: a.daysUntilDue! }))
    .sort((a, b) => a.days - b.days);
  const empty = !netWorth.savings && !netWorth.cardDebt && !netWorth.loanDebt;

  return (
    <div className="space-y-7 sm:space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div><h1 className="text-3xl font-bold tracking-tight">Overview</h1></div>
        <span className="text-xs text-muted-foreground flex items-center gap-2"><CalendarDays className="size-4" aria-hidden="true" />{new Date(localDate() + 'T12:00:00').toLocaleDateString('en-PH', { month: 'long', year: 'numeric' })}</span>
      </div>

      <div className="overview-top">
      <section className="balance-hero relative isolate overflow-hidden rounded-3xl p-6 text-white sm:p-8" aria-label="Net worth summary">
        <div className="relative z-10">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-6">
            <span className="text-sm text-white/75">Total net worth</span>
            <span className="inline-flex max-w-full items-center gap-2 rounded-full border border-white/15 px-3 py-1.5 text-[11px] text-white/80"><span className="size-1.5 shrink-0 rounded-full bg-[#d6efbd]" /><span className="truncate">{view === 'all' ? 'Your household' : PEOPLE[view]}</span></span>
          </div>
          <div className="text-[clamp(30px,6vw,56px)] font-semibold leading-tight tracking-[-0.04em] break-all">{peso(netWorth.netWorth)}</div>
          {view === 'all' && netWorthByView && (() => {
            // Shared accounts belong to neither person, so show them as the remainder to make the parts add up.
            const shared = netWorthByView.all.netWorth - netWorthByView.p1.netWorth - netWorthByView.p2.netWorth;
            const parts: [string, number][] = [[PEOPLE.p1, netWorthByView.p1.netWorth], [PEOPLE.p2, netWorthByView.p2.netWorth], ...(Math.abs(shared) >= 0.005 ? [['Shared', shared] as [string, number]] : [])];
            return <dl className={cn('mt-4 grid gap-3 border-t border-white/15 pt-4', parts.length === 3 ? 'grid-cols-2 sm:grid-cols-3' : 'grid-cols-2')}>
              {parts.map(([name, value]) => <div key={name} className="min-w-0"><dt className="truncate text-xs text-white/65">{name}</dt><dd className="text-lg font-semibold tracking-tight break-all sm:text-xl">{peso(value)}</dd></div>)}
            </dl>;
          })()}
          <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
            <p className="text-xs text-white/65">Savings minus credit card and loan balances</p>
            <Button variant="ghost" onClick={() => setPage('insights')} className="rounded-full bg-white/10 text-white hover:bg-white/20 hover:text-white px-4">Explore insights<ArrowUpRight aria-hidden="true" /></Button>
          </div>
        </div>
      </section>
      <Card className="p-5 sm:p-6" role="region" aria-labelledby="cash-flow-title">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 id="cash-flow-title" className="font-semibold">Cash flow</h2>
          <select className="rounded-md border bg-card px-2 py-1 text-xs" aria-label="Cash flow month" value={selectedMonth} onChange={event => setMonth(event.target.value)}>
            {months.map(value => <option key={value} value={value}>{new Date(value + '-01T12:00:00').toLocaleDateString('en-PH', { month: 'long', year: 'numeric' })}</option>)}
          </select>
        </div>
        <div className="my-5 flex flex-wrap gap-x-7 gap-y-3">
          <div><span className="text-xs text-muted-foreground">Income</span><p className="text-lg font-semibold">{peso(totals.income)}</p></div>
          <div><span className="text-xs text-muted-foreground">Expenses</span><p className="text-lg font-semibold">{peso(totals.expense)}</p></div>
        </div>
        <div className="cash-flow-chart" role="img" aria-label={weeks.map((week, index) => `Week ${index + 1}: income ${peso(week.income)}, expenses ${peso(week.expense)}`).join('. ')}>
          {weeks.map((week, index) => <div key={index} className="cash-flow-column">
            <div className="cash-flow-bars">
              <span style={{ height: `${week.income / scale * 100}%` }} title={`Income: ${peso(week.income)}`} />
              <span style={{ height: `${week.expense / scale * 100}%` }} title={`Expenses: ${peso(week.expense)}`} />
            </div>
            <span className="text-[10px] text-muted-foreground">{['01–07', '08–14', '15–21', '22–28', '29–31'][index]}</span>
          </div>)}
        </div>
      </Card>
      </div>
      {empty && <p className="text-sm text-muted-foreground">Start with a savings account to bring your overview to life. <button className="font-semibold text-primary underline underline-offset-4" onClick={() => setPage('savings')}>Add an account</button></p>}

      <section className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4" aria-label="Balances">
        {[
          { label: 'Savings', amount: netWorth.savings, icon: Wallet, page: 'savings' as Page, note: 'Across your savings accounts', tone: 'text-primary' },
          { label: 'Credit card debt', amount: netWorth.cardDebt, icon: CreditCard, page: 'creditcards' as Page, note: 'Billed + not yet billed', tone: 'text-foreground' },
          { label: 'Loans', amount: netWorth.loanDebt, icon: Landmark, page: 'loans' as Page, note: 'Remaining loan balance', tone: 'text-foreground' }
        ].map(({ label, amount, icon: Icon, page, note, tone }, i) => (
          <Card key={page} className={cn('p-4 sm:p-5', i === 0 && 'col-span-2 sm:col-span-1')}>
            <div className="flex items-center justify-between gap-2 mb-4"><span className="flex size-9 items-center justify-center rounded-xl bg-muted text-primary"><Icon className="size-[18px]" aria-hidden="true" /></span><Button variant="ghost" size="icon" className="-mr-2 text-muted-foreground" aria-label={`View ${label.toLowerCase()}`} onClick={() => setPage(page)}><ArrowUpRight aria-hidden="true" /></Button></div>
            <p className="text-xs text-muted-foreground mb-2">{label}</p>
            <p className={cn('text-xl sm:text-2xl font-bold tracking-tight break-all', tone)}>{peso(amount)}</p>
            <p className="text-[11px] text-muted-foreground mt-2">{note}</p>
          </Card>
        ))}
      </section>
      {netWorth.futureDebt > 0 && <p className="text-xs text-muted-foreground rounded-xl border border-dashed px-4 py-3">Upcoming installments: <span className="font-semibold text-foreground">{peso(netWorth.futureDebt)}</span> · Total card debt including these: {peso(netWorth.cardDebt + netWorth.futureDebt)}</p>}

      <div className="grid gap-7 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
        <div className="min-w-0 space-y-7">
        <Card className="p-5 sm:p-6">
          <div className="mb-3 flex items-center justify-between gap-2"><h2 className="font-semibold">Recent transactions</h2><Button variant="ghost" size="sm" onClick={() => setPage('transactions')}>View all<ArrowUpRight aria-hidden="true" /></Button></div>
          {entries.length ? <ul className="divide-y">{entries.slice(0, 5).map(tx => <li key={tx.id} className="flex items-start justify-between gap-3 py-3">
            <div className="min-w-0"><p className="break-words text-sm font-medium">{tx.description}</p><p className="mt-1 text-xs text-muted-foreground">{tx.type === 'transfer' ? `${accountName(tx.from_account_id)} → ${accountName(tx.to_account_id)}` : accountName(tx.from_account_id || tx.to_account_id)}</p></div>
            <span className={cn('shrink-0 text-xs font-semibold', tx.type === 'income' && 'text-primary', tx.type === 'expense' && 'text-destructive')}>{tx.type === 'income' ? '+' : tx.type === 'expense' ? '−' : ''}{peso(tx.amount)}</span>
          </li>)}</ul> : <p className="py-4 text-sm text-muted-foreground">No transactions yet.</p>}
        </Card>
        {spending && <section className="min-w-0">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
            <div><h2 className="text-lg font-bold tracking-tight">This month's spending</h2>{view === 'all' && <p className="text-xs text-muted-foreground mt-1">{peso(spending.total)} together</p>}</div>
            <Button variant="ghost" size="sm" className="text-primary" onClick={() => setPage('transactions')}>View activity<ArrowUpRight aria-hidden="true" /></Button>
          </div>
          <div className={cn('grid gap-3', view === 'all' ? 'sm:grid-cols-2' : 'grid-cols-1')}>
            {view !== 'p2' && <PersonSpending name={PEOPLE.p1} data={spending.p1} onCategory={onCategory} />}
            {view !== 'p1' && <PersonSpending name={PEOPLE.p2} data={spending.p2} onCategory={onCategory} />}
            {view === 'all' && spending.shared?.total > 0 && <PersonSpending name="Joint" data={spending.shared} onCategory={onCategory} />}
          </div>
        </section>}
        </div>
        <section className="min-w-0">
          <div className="flex items-center justify-between gap-2 mb-4"><h2 className="text-lg font-bold tracking-tight">Coming due</h2><Button variant="ghost" size="sm" className="text-primary" onClick={() => setPage('creditcards')}>View cards<ArrowUpRight aria-hidden="true" /></Button></div>
          <Card>
            {cards.length ? <ul className="divide-y">{cards.map(a => <li key={a.id} className="flex flex-wrap items-center justify-between gap-3 p-5">
              <div className="min-w-0 flex-1"><p className="font-semibold text-sm break-words">{a.name}</p><p className={cn('mt-1 text-xs', a.days <= 3 ? 'text-destructive' : 'text-muted-foreground')}>{dueText(a.days)}</p></div>
              <span className="text-sm font-bold break-all">{peso(a.current)}</span>
            </li>)}</ul> : <p className="p-6 text-sm text-muted-foreground">No billed card payments due.</p>}
          </Card>
        </section>
      </div>
    </div>
  );
}
