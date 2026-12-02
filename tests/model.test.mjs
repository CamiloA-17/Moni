import test from 'node:test';
import assert from 'node:assert/strict';
import { applyBalanceAdjustment, addExpense, addIncome, addPayment, addTransfer, balances, cardDueDate, freshData, monthSummary, outstanding, totalDebt } from '../src/model.ts';

test('Nu and Rappi purchases fall into the correct billing month', () => {
  assert.equal(cardDueDate('2026-11-15',15,4),'2026-12-04');
  assert.equal(cardDueDate('2026-11-16',15,4),'2027-01-04');
  assert.equal(cardDueDate('2026-12-01',1,4),'2026-12-04');
  assert.equal(cardDueDate('2026-12-02',1,4),'2027-01-04');
});

test('a card purchase counts in the purchase month and its payment does not count as another expense', () => {
  const d=freshData();d.snapshotDate='2026-11-01';d.opening.cuenta=500000;d.settings.monthlyBudget=1500000;
  addExpense(d,{date:'2026-11-24',title:'Mercado',category:'Mercado',method:'nu',amount:100000});
  assert.equal(monthSummary(d,'2026-11').spent,100000);
  assert.equal(monthSummary(d,'2026-11').remaining,1400000);
  assert.equal(monthSummary(d,'2026-12').spent,0);
  assert.equal(monthSummary(d,'2027-01').due,100000);
  const obligation=d.obligations[0];
  addPayment(d,{obligationId:obligation.id,amount:100000,account:'cuenta',date:'2027-01-04'});
  assert.equal(monthSummary(d,'2027-01').spent,0);
  assert.equal(monthSummary(d,'2027-01').paid,100000);
  assert.equal(outstanding(d,obligation),0);
  assert.equal(balances(d).cuenta,400000);
});

test('cash expense, income and savings transfer affect wallets exactly once', () => {
  const d=freshData();d.snapshotDate='2026-11-01';d.opening.cuenta=1200000;
  addIncome(d,{date:'2026-11-30',title:'Ingreso',account:'cuenta',amount:1500000});
  addTransfer(d,{date:'2026-11-30',from:'cuenta',to:'ahorros',amount:400000});
  addExpense(d,{date:'2026-12-03',title:'Taxi',category:'Transporte',method:'efectivo',amount:20000});
  assert.deepEqual(balances(d),{cuenta:2300000,efectivo:-20000,ahorros:400000});
  assert.equal(monthSummary(d,'2026-12').spent,20000);
  assert.equal(totalDebt(d),0);
});

test('the operating margin excludes protected savings after a planned income arrives', () => {
  const data = freshData();
  data.snapshotDate = '2025-09-24';
  data.opening.cuenta = 1200000;
  data.obligations = [
    { id: 'nu-oct', card: 'nu', title: 'Nu facturado', amount: 550000, dueDate: '2025-10-04' },
    { id: 'nu-rest', card: 'nu', title: 'Nu pendiente', amount: 850000, dueDate: '' },
    { id: 'rappi-oct', card: 'rappi', title: 'Rappi facturado', amount: 50000, dueDate: '2025-10-04' },
  ];
  assert.equal(monthSummary(data, '2025-10').due, 600000);
  addIncome(data, { date: '2025-09-30', title: 'Ingreso', account: 'cuenta', amount: 1000000 });
  addTransfer(data, { date: '2025-09-30', from: 'cuenta', to: 'ahorros', amount: 400000 });
  const wallet = balances(data);
  assert.deepEqual(wallet, { cuenta: 1800000, efectivo: 0, ahorros: 400000 });
  assert.equal(wallet.cuenta + wallet.efectivo - totalDebt(data), 350000);
});

test('a balance adjustment preserves history and later activity without inventing a payment', () => {
  const data = freshData();
  data.ready = true;
  data.snapshotDate = '2026-11-24';
  data.opening = { cuenta: 800, efectivo: 50, ahorros: 100 };
  data.plannedIncome = { amount: 200, savingsPart: 80, date: '2026-11-30', received: false };
  data.obligations = [
    { id: 'nu-statement', card: 'nu', title: 'Factura anterior', amount: 360, dueDate: '2026-12-04' },
    { id: 'rappi-statement', card: 'rappi', title: 'Factura anterior', amount: 50, dueDate: '2026-12-04' },
  ];
  addExpense(data, { date: '2026-11-29', title: 'Mercado', category: 'Mercado', method: 'cuenta', amount: 40 });
  addPayment(data, { date: '2026-12-02', obligationId: 'nu-statement', account: 'cuenta', amount: 360 });
  addIncome(data, { date: '2026-12-03', title: 'Ingreso', account: 'cuenta', amount: 20 });
  addExpense(data, { date: '2026-12-03', title: 'Transporte', category: 'Transporte', method: 'nu', amount: 10 });

  const adjustment = {
    kind: 'moni-balance-adjustment', date: '2026-12-02',
    cuenta: 550.32, ahorros: 123.06, nu: 700.83, rappi: 0, nuCutoffDate: '2026-12-15',
  };
  assert.equal(applyBalanceAdjustment(data, adjustment), true);
  assert.deepEqual(balances(data), { cuenta: 570.32, efectivo: 50, ahorros: 123.06 });
  assert.equal(data.plannedIncome, null);
  assert.equal(totalDebt(data, 'rappi'), 0);
  assert.equal(totalDebt(data, 'nu'), 710.83);
  assert.equal(monthSummary(data, '2026-12').due, 0);
  assert.equal(monthSummary(data, '2026-12').paid, 360);
  assert.equal(monthSummary(data, '2026-11').spent, 40);

  const reconciled = data.obligations.find(obligation => obligation.title === 'Saldo conciliado');
  assert.equal(reconciled.dueDate, '');
  addPayment(data, { date: '2026-12-02', obligationId: reconciled.id, account: 'cuenta', amount: 20.51 });
  assert.equal(balances(data).cuenta, 549.81);
  assert.equal(outstanding(data, reconciled), 680.32);
  assert.equal(applyBalanceAdjustment(data, adjustment), false);
  assert.equal(outstanding(data, reconciled), 680.32);
});
