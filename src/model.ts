export type Account = 'cuenta' | 'efectivo' | 'ahorros';
export type Card = 'nu' | 'rappi';
export type Method = 'cuenta' | 'efectivo' | Card;
export type Expense = { id: string; date: string; title: string; category: string; method: Method; amount: number; baseline?: boolean; obligationId?: string };
export type Obligation = {
  id: string; card: Card; title: string; amount: number; dueDate: string;
  expenseId?: string; recordedOn?: string; replacedOn?: string;
};
export type Movement =
  | { id: string; kind: 'income'; account: Account; amount: number; date: string; title: string }
  | { id: string; kind: 'transfer'; from: Account; to: Account; amount: number; date: string; title: string }
  | { id: string; kind: 'payment'; account: Account; obligationId: string; amount: number; date: string; title: string };
export type Data = {
  version: 1; ready: boolean; snapshotDate: string;
  settings: { monthlyBudget: number; nuCutoff: number; nuPaymentDay: number; rappiCutoff: number; rappiPaymentDay: number };
  opening: Record<Account, number>; monthBudgets: Record<string, number>;
  plannedIncome: { amount: number; savingsPart: number; date: string; received: boolean } | null;
  expenses: Expense[]; obligations: Obligation[]; movements: Movement[];
  balanceSnapshot?: {
    date: string;
    cuenta: number;
    ahorros: number;
    nuCutoffDate: string;
    includedOnDate: string[];
  };
};
export type BalanceAdjustment = {
  kind: 'moni-balance-adjustment';
  date: string;
  cuenta: number;
  ahorros: number;
  nu: number;
  rappi: number;
  nuCutoffDate: string;
  previousMonthSpent?: number;
  monthlyBudget?: number;
};
export const STORAGE_KEY = 'brujula-finanzas-v2';
export const CATEGORIES = ['Mercado','Comida','Transporte','Hogar','Salud','Servicios','Ocio','Compras','Educación','Otro'];
export const ACCOUNT_NAMES: Record<Account,string> = { cuenta:'Cuenta', efectivo:'Efectivo', ahorros:'Ahorros' };
export const METHOD_NAMES: Record<Method,string> = { cuenta:'Cuenta', efectivo:'Efectivo', nu:'Nu', rappi:'Rappi' };
const roundMoney = (value: number) => Math.round(value * 100) / 100;
export const moneyDecimals = (value: number) => Number.isInteger(roundMoney(value)) ? 0 : 2;
export const fmt = (value: number) => new Intl.NumberFormat('es-CO', {
  style: 'currency', currency: 'COP', minimumFractionDigits: moneyDecimals(value), maximumFractionDigits: 2,
}).format(roundMoney(value) || 0);
export const todayISO = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`; };
export const monthOf = (date: string) => date.slice(0,7);
export const monthName = (month: string) => { const [y,m] = month.split('-').map(Number); return new Intl.DateTimeFormat('es-CO',{month:'long',year:'numeric'}).format(new Date(y,m-1,1)); };
export const shiftMonth = (month: string, n: number) => { const [y,m] = month.split('-').map(Number); const d = new Date(y,m-1+n,1); return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}`; };
export const dateLabel = (date: string) => { if(!date) return 'Sin fecha'; const [y,m,d] = date.split('-').map(Number); return new Intl.DateTimeFormat('es-CO',{day:'numeric',month:'short',year:'numeric'}).format(new Date(y,m-1,d)); };
export const makeId = () => globalThis.crypto?.randomUUID?.() || `${Date.now()}-${Math.random().toString(36).slice(2)}`;
export const valueNumber = (value: FormDataEntryValue | string | number | null) => {
  const amount = Number(value);
  return Number.isSafeInteger(Math.round(amount * 100)) && amount >= 0 && roundMoney(amount) === amount ? amount : NaN;
};
export function cardDueDate(purchaseDate: string, cutoff: number, paymentDay: number) {
  const [y,m,d] = purchaseDate.split('-').map(Number);
  const cut = new Date(y,m-1+(d>cutoff?1:0),1);
  const pay = new Date(cut.getFullYear(),cut.getMonth()+(paymentDay<=cutoff?1:0),1);
  const safe = Math.min(paymentDay,new Date(pay.getFullYear(),pay.getMonth()+1,0).getDate());
  return `${pay.getFullYear()}-${String(pay.getMonth()+1).padStart(2,'0')}-${String(safe).padStart(2,'0')}`;
}
export function freshData(): Data { return { version:1,ready:false,snapshotDate:todayISO(),settings:{monthlyBudget:0,nuCutoff:15,nuPaymentDay:4,rappiCutoff:1,rappiPaymentDay:4},opening:{cuenta:0,efectivo:0,ahorros:0},monthBudgets:{},plannedIncome:null,expenses:[],obligations:[],movements:[] }; }
export function balances(data: Data): Record<Account,number> {
  const snapshot = data.balanceSnapshot;
  const b = { ...data.opening };
  if (snapshot) {
    b.cuenta = snapshot.cuenta;
    b.ahorros = snapshot.ahorros;
  }
  const includedOnDate = new Set(snapshot?.includedOnDate);
  function adjust(account: Account, delta: number, entry: {date: string; id: string}) {
    if (snapshot && account !== 'efectivo') {
      if (entry.date < snapshot.date || (entry.date === snapshot.date && includedOnDate.has(entry.id))) return;
    }
    b[account] = roundMoney(b[account] + delta);
  }
  for (const m of data.movements) {
    if (m.kind === 'income') adjust(m.account, m.amount, m);
    else if (m.kind === 'transfer') {
      adjust(m.from, -m.amount, m);
      adjust(m.to, m.amount, m);
    } else adjust(m.account, -m.amount, m);
  }
  for (const e of data.expenses) {
    if (!e.baseline && (e.method === 'cuenta' || e.method === 'efectivo')) adjust(e.method, -e.amount, e);
  }
  return b;
}
export function outstanding(data: Data, o: Obligation) {
  if (o.replacedOn) return 0;
  const paid = data.movements.filter(m => m.kind === 'payment' && m.obligationId === o.id)
    .reduce((sum, movement) => sum + movement.amount, 0);
  return Math.max(0, roundMoney(o.amount - paid));
}
export function totalDebt(data: Data, card?: Card) {
  return roundMoney(data.obligations.reduce((sum, obligation) =>
    !card || obligation.card === card ? sum + outstanding(data, obligation) : sum, 0));
}
export function monthSummary(data: Data,month: string) {
  const budget=data.monthBudgets[month]??data.settings.monthlyBudget;
  const expenses=data.expenses.filter(e=>monthOf(e.date)===month);
  const spent=roundMoney(expenses.reduce((s,e)=>s+e.amount,0));
  const due=roundMoney(data.obligations.filter(o=>o.dueDate&&monthOf(o.dueDate)===month).reduce((s,o)=>s+outstanding(data,o),0));
  const paid=roundMoney(data.movements.filter(m=>m.kind==='payment'&&monthOf(m.date)===month).reduce((s,m)=>s+m.amount,0));
  return {budget,expenses,spent,remaining:roundMoney(budget-spent),due,paid};
}
export function applyBalanceAdjustment(data: Data, input: BalanceAdjustment): boolean {
  const { date, cuenta, ahorros, nu, rappi, nuCutoffDate, previousMonthSpent, monthlyBudget } = input;
  const validDate = (value: string) => {
    const parsed = new Date(value);
    return /^\d{4}-\d{2}-\d{2}$/.test(value) && Number.isFinite(parsed.valueOf())
      && parsed.toISOString().slice(0, 10) === value;
  };
  const amounts = [cuenta, ahorros, nu, rappi];
  if (previousMonthSpent !== undefined) amounts.push(previousMonthSpent);
  if (monthlyBudget !== undefined) amounts.push(monthlyBudget);
  if (!validDate(date) || !validDate(nuCutoffDate) || nuCutoffDate < date
    || amounts.some(amount => typeof amount !== 'number' || !Number.isFinite(valueNumber(amount)))) {
    throw Error('El ajuste debe contener fechas y saldos válidos.');
  }
  const previous = data.balanceSnapshot?.date;
  if (previous === date) return false;
  if (previous && previous > date) throw Error('Ya tienes un ajuste de saldos más reciente.');

  const purchaseDates = new Map(data.expenses.map(expense => [expense.id, expense.date]));
  const toReplace = data.obligations.filter(obligation => {
    const recordedOn = obligation.recordedOn || purchaseDates.get(obligation.expenseId ?? '') || data.snapshotDate;
    return recordedOn <= date && outstanding(data, obligation) > 0;
  });
  const replacedIds = new Set(toReplace.map(obligation => obligation.id));
  if (data.movements.some(movement =>
    movement.kind === 'payment' && movement.date > date && replacedIds.has(movement.obligationId)
  )) throw Error('Este ajuste es anterior a pagos ya registrados. Usa un ajuste con fecha posterior.');

  if (!data.ready) {
    data.ready = true;
    data.snapshotDate = date;
    if (monthlyBudget !== undefined) data.settings.monthlyBudget = monthlyBudget;
    if (previousMonthSpent && !data.expenses.length) {
      data.expenses.push({
        id: makeId(), date: `${shiftMonth(monthOf(date), -1)}-24`, title: 'Consumo histórico',
        category: 'Otro', method: 'cuenta', amount: previousMonthSpent, baseline: true,
      });
    }
  }
  for (const obligation of toReplace) obligation.replacedOn = date;
  for (const [card, amount] of [['nu', nu], ['rappi', rappi]] as const) {
    if (amount === 0) continue;
    data.obligations.push({ id: makeId(), card, title: 'Saldo conciliado', amount, dueDate: '', recordedOn: date });
  }
  data.balanceSnapshot = {
    date, cuenta, ahorros, nuCutoffDate,
    includedOnDate: [...data.expenses, ...data.movements].filter(entry => entry.date === date).map(entry => entry.id),
  };
  data.settings.nuCutoff = Number(nuCutoffDate.slice(-2));
  if (data.plannedIncome && !data.plannedIncome.received && data.plannedIncome.date <= date) {
    data.plannedIncome = null;
  }
  return true;
}
export function addExpense(data: Data,input: {date:string;title:string;category:string;method:Method;amount:number;dueDate?:string;baseline?:boolean}) {
  const amount=valueNumber(input.amount);
  if(!input.date||!input.title.trim()||!Number.isFinite(amount)||amount<=0) throw Error('Completa fecha, concepto y valor mayor que cero.');
  if(!input.baseline&&(input.method==='cuenta'||input.method==='efectivo')&&input.date<data.snapshotDate) throw Error('La fecha es anterior al saldo inicial.');
  const e: Expense={id:makeId(),date:input.date,title:input.title.trim(),category:input.category||'Otro',method:input.method,amount,baseline:input.baseline};
  if(input.method==='nu'||input.method==='rappi') {
    const dueDate=input.dueDate || (input.method==='nu'?cardDueDate(e.date,data.settings.nuCutoff,data.settings.nuPaymentDay):cardDueDate(e.date,data.settings.rappiCutoff,data.settings.rappiPaymentDay));
    const o: Obligation={id:makeId(),card:input.method,title:e.title,amount,dueDate,expenseId:e.id};
    e.obligationId=o.id;data.obligations.push(o);
  }
  data.expenses.push(e);return e;
}
export function addPayment(data: Data,input:{obligationId:string;amount:number;account:Account;date:string}) {
  const o=data.obligations.find(item=>item.id===input.obligationId),amount=valueNumber(input.amount);
  if(!o||!Number.isFinite(amount)||amount<=0||amount>outstanding(data,o)) throw Error('El pago supera el saldo pendiente o no tiene un valor válido.');
  if(!input.date||input.date<data.snapshotDate||(o.recordedOn && input.date<o.recordedOn)) throw Error('La fecha del pago debe ser igual o posterior al registro del saldo.');
  const m: Movement={id:makeId(),kind:'payment',obligationId:o.id,amount,account:input.account,date:input.date,title:`Pago ${o.card==='nu'?'Nu':'Rappi'}`};data.movements.push(m);return m;
}
export function addIncome(data:Data,input:{account:Account;amount:number;date:string;title:string}) {
  const amount=valueNumber(input.amount);if(!Number.isFinite(amount)||amount<=0||!input.date||input.date<data.snapshotDate) throw Error('Revisa valor y fecha del ingreso.');
  const m:Movement={id:makeId(),kind:'income',account:input.account,amount,date:input.date,title:input.title.trim()||'Ingreso'};data.movements.push(m);return m;
}
export function addTransfer(data:Data,input:{from:Account;to:Account;amount:number;date:string}) {
  const amount=valueNumber(input.amount);if(input.from===input.to||!Number.isFinite(amount)||amount<=0||!input.date||input.date<data.snapshotDate) throw Error('Selecciona dos bolsillos distintos, valor y fecha válidos.');
  const m:Movement={id:makeId(),kind:'transfer',from:input.from,to:input.to,amount,date:input.date,title:`De ${ACCOUNT_NAMES[input.from]} a ${ACCOUNT_NAMES[input.to]}`};data.movements.push(m);return m;
}
export function removeItem(data:Data,type:'expense'|'obligation'|'movement',id:string) {
  if(type==='expense'){const e=data.expenses.find(x=>x.id===id);if(!e)return;if(e.obligationId&&data.movements.some(m=>m.kind==='payment'&&m.obligationId===e.obligationId))throw Error('Primero elimina los pagos vinculados a esta compra.');data.expenses=data.expenses.filter(x=>x.id!==id);if(e.obligationId)data.obligations=data.obligations.filter(x=>x.id!==e.obligationId);}
  else if(type==='obligation'){const o=data.obligations.find(x=>x.id===id);if(!o)return;if(o.expenseId)throw Error('Elimina la compra asociada para borrar esta obligación.');if(data.movements.some(m=>m.kind==='payment'&&m.obligationId===id))throw Error('Primero elimina los pagos de esta obligación.');data.obligations=data.obligations.filter(x=>x.id!==id);}
  else data.movements=data.movements.filter(x=>x.id!==id);
}
export function validateImport(value:unknown): Data {
  if(!value||typeof value!=='object')throw Error('El archivo no contiene datos válidos.');
  const v=value as Partial<Data>;
  if(v.version!==1||!v.settings||!v.opening||!Array.isArray(v.expenses)||!Array.isArray(v.obligations)||!Array.isArray(v.movements))throw Error('El archivo no es una copia válida de Moni.');
  return v as Data;
}
