import React, { useEffect, useMemo, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { ArrowLeft, ArrowRight, CalendarDays, ChartNoAxesCombined, Check, ChevronRight, Download, Plus, Settings2, Trash2, Upload, Wallet, X } from 'lucide-react';
import { ACCOUNT_NAMES, METHOD_NAMES, CATEGORIES, STORAGE_KEY, applyBalanceAdjustment, addExpense, addIncome, addPayment, addTransfer, balances, cardDueDate, dateLabel, fmt, freshData, makeId, monthName, monthOf, monthSummary, outstanding, removeItem, shiftMonth, todayISO, totalDebt, validateImport, valueNumber } from './model';
import type { Account, BalanceAdjustment, Card, Data, Method, Obligation } from './model';
import { MagicCard } from './components/magicui/magic-card';
import { Button, CurrencyTicker, Field, Input, Select } from './ui';
import { cn } from './lib/utils';
import './tailwind.css';

type View = 'inicio'|'movimientos'|'pagos'|'ajustes';
type EntryType = 'gasto'|'ingreso'|'transferencia'|'pago'|'deuda'|'previsto';
const nav: {id:View;label:string;icon:React.ComponentType<{size?:number}>}[] = [
  {id:'inicio',label:'Resumen',icon:ChartNoAxesCombined},{id:'movimientos',label:'Movimientos',icon:Wallet},{id:'pagos',label:'Pagos',icon:CalendarDays},{id:'ajustes',label:'Ajustes',icon:Settings2}
];
const accountOptions: Account[] = ['cuenta','efectivo','ahorros'];
const formatMonth = (m:string) => monthName(m).replace(/^./,c=>c.toUpperCase());
function initialData():Data { try { const raw=localStorage.getItem(STORAGE_KEY); return raw?validateImport(JSON.parse(raw)):freshData(); } catch { return freshData(); } }
function lastDay(month:string) { const [y,m]=month.split('-').map(Number); return `${month}-${String(new Date(y,m,0).getDate()).padStart(2,'0')}`; }

function Brand() { return <div className="flex items-center gap-2.5 text-xl font-bold tracking-tight"><img src="./icons/icon.svg" alt="" className="size-7" /><span>Moni</span></div>; }
function Empty({ title, detail }: { title:string; detail:string }) { return <div className="rounded-2xl bg-[#1b292a] px-5 py-8 text-center"><strong className="block text-sm">{title}</strong><p className="mt-1 text-xs text-[#afc4bb]">{detail}</p></div>; }
function CardTag({card}: {card:Card}) { return <span className={cn('inline-flex rounded-full px-2 py-0.5 text-[11px] font-bold',card === 'nu' ? 'bg-[#473760] text-[#debfff]' : 'bg-[#513e32] text-[#ffd1ad]')}>{card === 'nu' ? 'Nu' : 'Rappi'}</span>; }
function SectionHead({ title, action, onClick }: {title:string; action:string; onClick:()=>void}) { return <div className="mb-4 flex items-baseline justify-between gap-3"><h2 className="text-lg font-bold tracking-tight">{title}</h2><Button variant="ghost" className="shrink-0 text-xs" onClick={onClick}>{action} <ChevronRight size={14} /></Button></div>; }
function MiniStat({ label, value }: {label:string; value:number}) { return <div><span className="text-xs text-[#afc4bb]">{label}</span><strong className="mt-1 block text-lg font-bold tabular-nums">{fmt(value)}</strong></div>; }

function App(){
  const [data,setData]=useState<Data>(initialData);
  const [month,setMonth]=useState(monthOf(todayISO()));
  const [view,setView]=useState<View>('inicio');
  const [entry,setEntry]=useState<EntryType|null>(null);
  const [selectedObligation,setSelectedObligation]=useState('');
  const [entryMethod,setEntryMethod]=useState<Method>('cuenta');
  const [entryDate,setEntryDate]=useState(todayISO());
  const [entryDue,setEntryDue]=useState('');
  const [filter,setFilter]=useState('todos');
  const [search,setSearch]=useState('');
  const [dueEdits,setDueEdits]=useState<Record<string,string>>({});
  const [toast,setToast]=useState<{text:string;error:boolean}|null>(null);
  const [installPrompt,setInstallPrompt]=useState<any>(null);
  useEffect(()=>{ localStorage.setItem(STORAGE_KEY,JSON.stringify(data)); },[data]);
  useEffect(()=>{ if('serviceWorker' in navigator && import.meta.env.PROD) navigator.serviceWorker.register('./sw.js').catch(()=>{}); const handler=(e:Event)=>{e.preventDefault();setInstallPrompt(e);}; window.addEventListener('beforeinstallprompt',handler); return()=>window.removeEventListener('beforeinstallprompt',handler); },[]);
  useEffect(()=>{window.scrollTo(0,0);},[view,month,data.ready]);
  useEffect(()=>{if(!entry)return;document.body.classList.add('overflow-hidden');const close=(e:KeyboardEvent)=>{if(e.key==='Escape')setEntry(null);};window.addEventListener('keydown',close);return()=>{document.body.classList.remove('overflow-hidden');window.removeEventListener('keydown',close);};},[entry]);
  useEffect(()=>{ if(!toast)return; const t=setTimeout(()=>setToast(null),3600);return()=>clearTimeout(t);},[toast]);
  const summary=useMemo(()=>monthSummary(data,month),[data,month]);
  const wallet=useMemo(()=>balances(data),[data]);
  const debt=useMemo(()=>totalDebt(data),[data]);
  const liquid=wallet.cuenta+wallet.efectivo+wallet.ahorros;
  const dueMonth=data.obligations.filter(o=>o.dueDate&&monthOf(o.dueDate)===month&&outstanding(data,o)>0).sort((a,b)=>a.dueDate.localeCompare(b.dueDate));
  const show=(text:string,error=false)=>setToast({text,error});
  function commit(action:(draft:Data)=>void,success:string){try{const draft=structuredClone(data);action(draft);setData(draft);show(success);setEntry(null);}catch(e){show(e instanceof Error?e.message:'No se pudo guardar el movimiento.',true);}}
  function openEntry(type:EntryType='gasto',obligationId=''){
    setEntry(type);setSelectedObligation(obligationId);const date=type==='gasto'&&month!==monthOf(todayISO())?`${month}-01`:todayISO();setEntryDate(date);setEntryMethod('cuenta');setEntryDue('');
  }
  function startSetup(form: HTMLFormElement) {
    const fields = new FormData(form);
    const draft = freshData();
    const number = (name: string) => valueNumber(fields.get(name));
    const date = String(fields.get('snapshotDate') || todayISO());
    const budget = number('budget');
    const opening = { cuenta: number('cuenta'), efectivo: number('efectivo'), ahorros: number('ahorros') };
    const future = number('futureIncome');
    const savingsPart = number('protectedPart');
    const alreadySpent = number('alreadySpent');
    const cardBalances = { nu: number('nuBalance'), rappi: number('rappiBalance') };
    if ([budget, ...Object.values(opening), future, savingsPart, alreadySpent, ...Object.values(cardBalances)]
      .some(value => !Number.isFinite(value)) || savingsPart > future) {
      show('Revisa los montos. El ahorro previsto debe caber dentro del ingreso.', true);
      return;
    }

    draft.ready = true;
    draft.snapshotDate = date;
    draft.opening = opening;
    draft.settings.monthlyBudget = budget;
    if (future > 0) {
      const incomeDate = String(fields.get('incomeDate') || lastDay(monthOf(date)));
      if (incomeDate < date) {
        show('La fecha del ingreso previsto debe ser igual o posterior a la del saldo inicial.', true);
        return;
      }
      draft.plannedIncome = { amount: future, savingsPart, date: incomeDate, received: false };
    }
    if (alreadySpent > 0) {
      draft.expenses.push({
        id: makeId(), date, title: 'Consumo anterior al saldo inicial',
        category: 'Otro', method: 'cuenta', amount: alreadySpent, baseline: true,
      });
    }
    for (const card of ['nu', 'rappi'] as const) {
      const amount = cardBalances[card];
      if (amount > 0) {
        draft.obligations.push({
          id: makeId(), card, title: 'Saldo inicial', amount, recordedOn: date,
          dueDate: String(fields.get(`${card}Due`) || ''),
        });
      }
    }
    setData(draft);
    setMonth(monthOf(date));
    show('Tu punto de partida quedó guardado.');
  }
  function handleEntrySubmit(e:React.FormEvent<HTMLFormElement>){
    e.preventDefault();const f=new FormData(e.currentTarget),n=(key:string)=>valueNumber(f.get(key)),date=String(f.get('date')||'');
    if(entry==='gasto')commit(d=>{addExpense(d,{date,title:String(f.get('title')||''),category:String(f.get('category')||'Otro'),method:String(f.get('method')) as Method,amount:n('amount'),dueDate:String(f.get('dueDate')||'')});},'Gasto registrado en su mes y medio de pago.');
    else if(entry==='ingreso')commit(d=>{addIncome(d,{date,title:String(f.get('title')||'Ingreso'),account:String(f.get('account')) as Account,amount:n('amount')});},'Ingreso registrado.');
    else if(entry==='transferencia')commit(d=>{addTransfer(d,{date,from:String(f.get('from')) as Account,to:String(f.get('to')) as Account,amount:n('amount')});},'Dinero movido entre bolsillos.');
    else if(entry==='pago')commit(d=>{addPayment(d,{date,obligationId:String(f.get('obligationId')),account:String(f.get('account')) as Account,amount:n('amount')});},'Pago registrado sin duplicar el gasto.');
    else if(entry==='deuda')commit(d=>{const amount=n('amount'),dueDate=String(f.get('dueDate')||'');if(!Number.isFinite(amount)||amount<=0)throw Error('Ingresa un valor mayor que cero.');d.obligations.push({id:makeId(),card:String(f.get('card')) as Card,title:String(f.get('title')||'Deuda previa').trim(),amount,dueDate,recordedOn:todayISO()});},'Obligación inicial agregada.');
    else if(entry==='previsto')commit(d=>{const p=d.plannedIncome;if(!p||p.received)throw Error('Este ingreso ya fue registrado.');addIncome(d,{date,title:'Ingreso previsto',account:'cuenta',amount:p.amount});if(p.savingsPart)addTransfer(d,{date,from:'cuenta',to:'ahorros',amount:p.savingsPart});p.received=true;},'Ingreso recibido y ahorro protegido separado.');
  }
  function confirmDelete(type:'expense'|'movement'|'obligation',id:string){if(!window.confirm('¿Eliminar este registro? Esta acción no se puede deshacer.'))return;commit(d=>removeItem(d,type,id),'Registro eliminado.');}
  function saveDue(o:Obligation){const date=dueEdits[o.id]??o.dueDate;commit(d=>{const found=d.obligations.find(x=>x.id===o.id);if(found)found.dueDate=date;},'Fecha de pago actualizada.');}
  function exportData(){const blob=new Blob([JSON.stringify(data,null,2)],{type:'application/json'});const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=`moni-respaldo-${todayISO()}.json`;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000);show('Copia descargada.');}
  async function importData(file: File) {
    try {
      const parsed = JSON.parse(await file.text());
      if (parsed?.kind === 'moni-balance-adjustment') {
        const adjustment: BalanceAdjustment = parsed;
        const updated = structuredClone(data);
        if (!applyBalanceAdjustment(updated, adjustment)) {
          show('Ya aplicaste el ajuste de esta fecha.');
          return;
        }
        setData(updated);
        setView('inicio');
        setMonth(monthOf(adjustment.date));
        show('Saldos actualizados.');
        return;
      }
      const imported = validateImport(parsed);
      if (!window.confirm('¿Reemplazar todos los datos actuales por los de este archivo?')) return;
      setData(imported);
      setMonth(monthOf(todayISO()));
      show('Copia restaurada.');
    } catch (e) {
      show(e instanceof Error ? e.message : 'No se pudo abrir el archivo.', true);
    }
  }
  function importButton(label: string) {
    return <label className="inline-flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-xl bg-[#2a403a] px-4 py-2.5 text-sm font-semibold text-[#f1f5ed] hover:bg-[#37534a] focus-within:outline-2 focus-within:outline-[#c1ec72]">
      <Upload size={16} /> {label}
      <input aria-label={label} className="sr-only" type="file" accept="application/json,.json" onChange={e => {
        const file = e.target.files?.[0];
        if (file) void importData(file);
        e.target.value = '';
      }} />
    </label>;
  }
  function reset(){if(window.confirm('¿Borrar todos los datos guardados en este dispositivo? Exporta una copia antes si quieres conservarlos.')){setData(freshData());setView('inicio');show('Datos borrados.');}}
  const accountSelect = (name: string, defaultValue: Account = 'cuenta') => (
    <Select name={name} defaultValue={defaultValue}>
      {accountOptions.map(a => <option key={a} value={a}>{ACCOUNT_NAMES[a]}</option>)}
    </Select>
  );

  function entryForm() {
    const defaultDate = entry === 'previsto' ? (data.plannedIncome?.date || todayISO()) : entryDate;
    const dateField = (
      <Field>Fecha
        <Input name="date" type="date" required {...(entry === 'gasto'
          ? { value: entryDate, onChange: (e: React.ChangeEvent<HTMLInputElement>) => {
              const v = e.target.value;
              setEntryDate(v);
              setEntryDue(entryMethod === 'nu'
                ? cardDueDate(v, data.settings.nuCutoff, data.settings.nuPaymentDay)
                : entryMethod === 'rappi'
                  ? cardDueDate(v, data.settings.rappiCutoff, data.settings.rappiPaymentDay)
                  : '');
            }}
          : { defaultValue: defaultDate })} />
      </Field>
    );
    if (entry === 'gasto') return <>
      <div className="grid grid-cols-2 gap-4">
        <Field className="col-span-2">¿En qué gastaste?<Input name="title" placeholder="Ej. Mercado de la semana" autoFocus required maxLength={80} /></Field>
        <Field>Valor<Input name="amount" type="number" min="0.01" step="0.01" placeholder="0" required /></Field>
        {dateField}
        <Field>Categoría<Select name="category">{CATEGORIES.map(c => <option key={c}>{c}</option>)}</Select></Field>
        <Field>¿Con qué pagaste?
          <Select name="method" value={entryMethod} onChange={e => {
            const m = e.target.value as Method;
            setEntryMethod(m);
            setEntryDue(m === 'nu' ? cardDueDate(entryDate, data.settings.nuCutoff, data.settings.nuPaymentDay)
              : m === 'rappi' ? cardDueDate(entryDate, data.settings.rappiCutoff, data.settings.rappiPaymentDay) : '');
          }}>
            <option value="cuenta">Cuenta / transferencia</option><option value="efectivo">Efectivo</option>
            <option value="nu">Tarjeta Nu</option><option value="rappi">Tarjeta Rappi</option>
          </Select>
        </Field>
        {(entryMethod === 'nu' || entryMethod === 'rappi') && <Field className="col-span-2">Fecha estimada de pago
          <Input name="dueDate" type="date" required value={entryDue} onChange={e => setEntryDue(e.target.value)} />
        </Field>}
      </div>
      <p className="mt-4 text-xs leading-relaxed text-[#f0cb82]">El gasto descuenta el presupuesto de {formatMonth(monthOf(entryDate))}. Con tarjeta también crea una obligación para la fecha indicada.</p>
      <Button className="mt-6 w-full">Guardar gasto <ArrowRight size={16} /></Button>
    </>;
    if (entry === 'ingreso') return <>
      <div className="grid grid-cols-2 gap-4">
        <Field className="col-span-2">Concepto<Input name="title" placeholder="Ej. Salario" defaultValue="Ingreso" required /></Field>
        <Field>Valor<Input name="amount" type="number" min="0.01" step="0.01" required /></Field>{dateField}
        <Field className="col-span-2">Destino{accountSelect('account')}</Field>
      </div><Button className="mt-6 w-full">Guardar ingreso</Button>
    </>;
    if (entry === 'transferencia') return <>
      <div className="grid grid-cols-2 gap-4">
        <Field>Valor<Input name="amount" type="number" min="0.01" step="0.01" required /></Field>{dateField}
        <Field>Desde{accountSelect('from')}</Field><Field>Hacia{accountSelect('to', 'ahorros')}</Field>
      </div>
      <p className="mt-4 text-xs leading-relaxed text-[#f0cb82]">Mover dinero entre bolsillos no cambia el presupuesto ni crea gastos.</p>
      <Button className="mt-6 w-full">Mover dinero</Button>
    </>;
    if (entry === 'pago') {
      const items = data.obligations.filter(o => outstanding(data, o) > 0).sort((a,b) => (a.dueDate || '9999').localeCompare(b.dueDate || '9999'));
      const sel = selectedObligation || items[0]?.id || '';
      const current = items.find(o => o.id === sel);
      return items.length ? <>
        <div className="grid grid-cols-2 gap-4">
          <Field className="col-span-2">Obligación
            <Select name="obligationId" value={sel} onChange={e => setSelectedObligation(e.target.value)}>
              {items.map(o => <option key={o.id} value={o.id}>{o.card === 'nu' ? 'Nu' : 'Rappi'} · {o.title} · {fmt(outstanding(data, o))}</option>)}
            </Select>
          </Field>
          <Field>Valor a pagar<Input key={sel} name="amount" type="number" min="0.01" max={current ? outstanding(data, current) : undefined} step="0.01" defaultValue={current ? outstanding(data, current) : 0} required /></Field>
          {dateField}<Field className="col-span-2">Pagar desde{accountSelect('account')}</Field>
        </div>
        <p className="mt-4 text-xs leading-relaxed text-[#f0cb82]">El pago reduce la deuda y el saldo del bolsillo elegido. El consumo ya se registró al comprar.</p>
        <Button className="mt-6 w-full">Guardar pago</Button>
      </> : <Empty title="No hay obligaciones pendientes." detail="Registra una compra con tarjeta o una deuda previa." />;
    }
    if (entry === 'deuda') return <>
      <div className="grid grid-cols-2 gap-4">
        <Field className="col-span-2">Concepto<Input name="title" placeholder="Ej. Saldo anterior de Nu" required /></Field>
        <Field>Tarjeta<Select name="card"><option value="nu">Nu</option><option value="rappi">Rappi</option></Select></Field>
        <Field>Valor<Input name="amount" type="number" min="0.01" step="0.01" required /></Field>
        <Field className="col-span-2">Fecha de pago (opcional)<Input name="dueDate" type="date" /></Field>
      </div>
      <p className="mt-4 text-xs leading-relaxed text-[#f0cb82]">Una deuda previa no vuelve a descontar el presupuesto.</p>
      <Button className="mt-6 w-full">Guardar obligación</Button>
    </>;
    if (entry === 'previsto') return <>
      <div className="mb-5 rounded-xl bg-[#263b36] p-5">
        <span className="block text-xs text-[#afc4bb]">Ingreso previsto</span>
        <strong className="mt-1 block text-3xl tracking-tight text-[#c1ec72]">{fmt(data.plannedIncome?.amount || 0)}</strong>
        <span className="mt-2 block text-xs text-[#afc4bb]">Se moverán {fmt(data.plannedIncome?.savingsPart || 0)} a Ahorros.</span>
      </div>
      {dateField}<Button className="mt-6 w-full">Confirmar que recibí el ingreso</Button>
    </>;
    return null;
  }

  function expenseRows(items: Data['expenses'], limit = 5) {
    if (!items.length) return <Empty title="Aún no hay gastos en este mes." detail="Registra el primero para ver tu presupuesto en movimiento." />;
    return <div className="divide-y divide-[#2c3c3d] overflow-hidden rounded-2xl bg-[#1b292a]">
      {items.slice(0,limit).map(e => <div className="flex min-h-18 items-center gap-3 px-4 py-3.5" key={e.id}>
        <div className={cn('grid size-10 shrink-0 place-items-center rounded-xl text-[11px] font-extrabold',
          e.method === 'nu' ? 'bg-[#41355a] text-[#d6b9ff]' : e.method === 'rappi' ? 'bg-[#4b382d] text-[#ffd0a6]' : e.method === 'efectivo' ? 'bg-[#3b4b31] text-[#daf1ad]' : 'bg-[#304b4c] text-[#b8e8e2]')}>
          {e.method === 'nu' ? 'Nu' : e.method === 'rappi' ? 'Ra' : e.method === 'efectivo' ? 'Ef' : 'Cu'}
        </div>
        <div className="min-w-0 flex-1"><div className="truncate font-semibold">{e.title}</div><div className="mt-0.5 truncate text-xs text-[#afc4bb]">{dateLabel(e.date)} · {e.category} · {METHOD_NAMES[e.method]}{e.baseline ? ' · Histórico' : ''}</div></div>
        <div className="shrink-0 whitespace-nowrap text-sm font-bold tabular-nums text-[#f2b0a7]">−{fmt(e.amount)}</div>
      </div>)}
    </div>;
  }

  function dueRows(items: Obligation[], limit = 4) {
    if (!items.length) return <Empty title="Sin vencimientos registrados para este mes." detail="Puedes asignar la fecha de pago cuando la confirme el extracto." />;
    return <div className="divide-y divide-[#2c3c3d] overflow-hidden rounded-2xl bg-[#1b292a]">
      {items.slice(0,limit).map(o => <div className="px-4 py-4" key={o.id}>
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0 font-semibold"><CardTag card={o.card} /> <span className="ml-1">{o.title}</span></div>
          <strong className="shrink-0 whitespace-nowrap text-sm tabular-nums">{fmt(outstanding(data,o))}</strong>
        </div>
        <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-xs text-[#afc4bb]">
          {view === 'pagos' ? <div className="flex flex-wrap items-center gap-2">
            <Input type="date" aria-label={`Fecha de pago de ${o.title}`} className="mt-0 min-h-9 w-40 px-2 text-xs" value={dueEdits[o.id] ?? o.dueDate} onChange={e => setDueEdits(x => ({...x,[o.id]:e.target.value}))} />
            <Button type="button" variant="ghost" className="text-xs" onClick={() => saveDue(o)}>Guardar fecha</Button>
          </div> : <span>{o.dueDate ? dateLabel(o.dueDate) : 'Fecha pendiente'}</span>}
          <Button type="button" variant="ghost" className="text-xs" onClick={() => openEntry('pago',o.id)}>Registrar pago</Button>
        </div>
      </div>)}
    </div>;
  }

  function overview() {
    const percent = summary.budget ? Math.max(0, summary.spent / summary.budget * 100) : 0;
    const usedSegments = Math.min(20, Math.ceil(percent / 5));
    const ordered = [...summary.expenses].sort((a,b) => b.date.localeCompare(a.date));
    const cardProps = { gradientColor:'#2f5141', gradientFrom:'#8abd6b', gradientTo:'#547f69' };
    return <>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-[1.3fr_1fr_1fr]">
        <MagicCard {...cardProps} className="rounded-2xl sm:col-span-2 lg:col-span-1">
          <div className="flex h-full min-h-52 flex-col p-5 sm:p-6">
            <div className="flex items-start justify-between gap-3"><span className="text-sm font-semibold text-[#d2e1d6]">Presupuesto restante</span><span className="grid size-8 place-items-center rounded-lg border border-[#557057] text-[#c1ec72]"><ChartNoAxesCombined size={17} /></span></div>
            <CurrencyTicker value={summary.remaining} className={cn('mt-6 block text-3xl sm:text-4xl',summary.remaining < 0 ? 'text-[#f39a91]' : 'text-[#c1ec72]')} />
            <div className="mt-auto pt-6">
              <div className="flex gap-1" role="meter" aria-label="Presupuesto usado" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(Math.min(percent,100))}>
                {Array.from({length:20},(_,i) => <span key={i} className={cn('h-2 flex-1 rounded-sm',i < usedSegments ? (summary.remaining < 0 ? 'bg-[#f39a91]' : 'bg-[#c1ec72]') : 'bg-[#40554a]')} />)}
              </div>
              <div className="mt-3 flex justify-between gap-2 text-xs text-[#d8e8d8]"><span>Gastado <strong>{fmt(summary.spent)}</strong></span><span>De {fmt(summary.budget)}</span></div>
            </div>
          </div>
        </MagicCard>
        <MagicCard {...cardProps} className="rounded-2xl">
          <div className="flex h-full min-h-44 flex-col p-5 sm:p-6">
            <div className="flex items-start justify-between gap-3"><span className="text-sm font-semibold text-[#d2e1d6]">Vencimientos en {monthName(month).split(' ')[0]}</span><span className="grid size-8 place-items-center rounded-lg border border-[#557057] text-[#c1ec72]"><CalendarDays size={17} /></span></div>
            <CurrencyTicker value={summary.due} className={cn('mt-6 block text-2xl sm:text-3xl',summary.due > 0 ? 'text-[#f0cb82]' : 'text-[#f1f5ed]')} />
            <span className="mt-auto pt-4 text-xs text-[#afc4bb]">{data.balanceSnapshot && debt > 0 && data.obligations.some(o => !o.dueDate && outstanding(data, o) > 0)
              ? 'Hay deuda sin fecha de pago confirmada.'
              : `Pagos registrados: ${fmt(summary.paid)}`}</span>
          </div>
        </MagicCard>
        <MagicCard {...cardProps} className="rounded-2xl">
          <div className="flex h-full min-h-44 flex-col p-5 sm:p-6">
            <div className="flex items-start justify-between gap-3"><span className="text-sm font-semibold text-[#d2e1d6]">Dinero en tus bolsillos</span><span className="grid size-8 place-items-center rounded-lg border border-[#557057] text-[#c1ec72]"><Wallet size={17} /></span></div>
            <CurrencyTicker value={liquid} className="mt-6 block text-2xl text-[#f1f5ed] sm:text-3xl" />
            <span className="mt-auto pt-4 text-xs text-[#afc4bb]">Cuenta y efectivo tras cubrir la deuda: {fmt(wallet.cuenta + wallet.efectivo - debt)}</span>
          </div>
        </MagicCard>
      </div>
      {data.balanceSnapshot && <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl bg-[#263b36] px-5 py-4 text-sm">
        <div><strong className="text-[#c1ec72]">Saldos conciliados · {dateLabel(data.balanceSnapshot.date)}</strong>
          <p className="mt-1 text-xs text-[#d8e7d9]">Nu corta el {dateLabel(data.balanceSnapshot.nuCutoffDate)}.</p></div>
        <Button variant="ghost" onClick={() => setView('pagos')}>Ver deuda por tarjeta <ChevronRight size={16} /></Button>
      </div>}
      {data.plannedIncome && !data.plannedIncome.received && <div className="mt-4 flex flex-col gap-4 rounded-xl bg-[#293c34] px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
        <div><strong className="text-sm text-[#c1ec72]">Ingreso previsto · {dateLabel(data.plannedIncome.date)}</strong><p className="mt-1 text-xs leading-relaxed text-[#c4d7c8]">{fmt(data.plannedIncome.amount)} por recibir. De este valor, {fmt(data.plannedIncome.savingsPart)} se reservarán en Ahorros.</p></div>
        <Button variant="secondary" className="shrink-0" onClick={() => openEntry('previsto')}>Confirmar ingreso <ChevronRight size={17} /></Button>
      </div>}
      <div className="mt-9 grid gap-8 lg:grid-cols-[1.55fr_1fr]">
        <section className="min-w-0"><SectionHead title={`Gastos de ${monthName(month).split(' ')[0]}`} action="Ver movimientos" onClick={() => setView('movimientos')} />{expenseRows(ordered)}</section>
        <section className="min-w-0"><SectionHead title="Próximos pagos del mes" action="Ver todos" onClick={() => setView('pagos')} />{dueRows(dueMonth)}</section>
      </div>
      <div className="mt-9 grid gap-8 lg:grid-cols-[1.55fr_1fr]">
        <section className="min-w-0"><SectionHead title="Tus bolsillos" action="Mover dinero" onClick={() => openEntry('transferencia')} />
          <div className="grid grid-cols-2 gap-2 min-[375px]:grid-cols-3 sm:gap-3">{accountOptions.map(a => <div className="min-w-0 rounded-xl bg-[#1b292a] p-3 sm:p-4" key={a}><span className="block text-xs text-[#afc4bb]">{ACCOUNT_NAMES[a]}</span><strong className={cn('mt-2 block truncate text-sm font-bold tracking-tight tabular-nums sm:text-lg',a === 'ahorros' && 'text-[#c1ec72]')}>{fmt(wallet[a])}</strong></div>)}</div>
        </section>
        <div className="self-end rounded-xl bg-[#263b36] px-5 py-4 text-sm text-[#d8e7d9]"><strong className="text-[#c1ec72]">La regla de Moni</strong><p className="mt-1 text-xs leading-relaxed">Una compra cuenta en el mes en que la hiciste. El pago de la tarjeta cancela la deuda, sin gastar el presupuesto otra vez.</p></div>
      </div>
    </>;
  }

  function movements() {
    const rows = [...data.expenses.map(e => ({id:e.id,date:e.date,title:e.title,detail:`${e.category} · ${METHOD_NAMES[e.method]}${e.baseline ? ' · Histórico' : ''}`,amount:-e.amount,type:'expense' as const,filter:e.method})),
      ...data.movements.map(m => ({id:m.id,date:m.date,title:m.title,detail:m.kind === 'transfer' ? `${ACCOUNT_NAMES[m.from]} → ${ACCOUNT_NAMES[m.to]}` : m.kind === 'payment' ? `Pago desde ${ACCOUNT_NAMES[m.account]}` : `En ${ACCOUNT_NAMES[m.account]}`,amount:m.kind === 'income' ? m.amount : m.kind === 'transfer' ? 0 : -m.amount,type:'movement' as const,filter:m.kind}))]
      .filter(r => monthOf(r.date) === month && (!search || `${r.title} ${r.detail}`.toLowerCase().includes(search.toLowerCase())) && (filter === 'todos' || r.filter === filter))
      .sort((a,b) => b.date.localeCompare(a.date));
    return <>
      <div className="mb-5 flex gap-7"><MiniStat label="Gastos del mes" value={summary.spent} /><MiniStat label="Presupuesto restante" value={summary.remaining} /></div>
      <div className="mb-4 flex flex-wrap gap-2"><Input className="mt-0 min-w-44 flex-1" aria-label="Buscar movimientos" placeholder="Buscar por concepto" value={search} onChange={e => setSearch(e.target.value)} />
        <Select className="mt-0 w-full sm:w-58" aria-label="Filtrar por tipo" value={filter} onChange={e => setFilter(e.target.value)}>
          <option value="todos">Todos los movimientos</option><option value="nu">Compras Nu</option><option value="rappi">Compras Rappi</option><option value="cuenta">Compras con cuenta</option><option value="efectivo">Compras en efectivo</option><option value="income">Ingresos</option><option value="transfer">Traslados</option><option value="payment">Pagos</option>
        </Select>
      </div>
      {rows.length ? <div className="divide-y divide-[#2c3c3d] overflow-hidden rounded-2xl bg-[#1b292a]">
        {rows.map(r => <div className="flex items-center gap-3 px-4 py-4" key={`${r.type}-${r.id}`}>
          <div className="min-w-0 flex-1"><div className="truncate font-semibold">{r.title}</div><div className="mt-1 text-xs text-[#afc4bb]">{dateLabel(r.date)} · {r.detail}</div></div>
          <strong className={cn('shrink-0 text-sm tabular-nums',r.amount > 0 ? 'text-[#c1ec72]' : r.amount < 0 ? 'text-[#f2b0a7]' : 'text-[#afc4bb]')}>{r.amount === 0 ? 'Traslado' : `${r.amount < 0 ? '−' : '+'}${fmt(Math.abs(r.amount))}`}</strong>
          <Button variant="icon" aria-label={`Eliminar ${r.title}`} onClick={() => confirmDelete(r.type,r.id)}><Trash2 size={16} /></Button>
        </div>)}
      </div> : <Empty title="No hay movimientos con este filtro." detail="Prueba otro filtro o registra un nuevo movimiento." />}
    </>;
  }

  function payments() {
    const all = data.obligations.filter(o => outstanding(data,o) > 0).sort((a,b) => (a.dueDate || '9999').localeCompare(b.dueDate || '9999'));
    const others = all.filter(o => !o.dueDate || monthOf(o.dueDate) !== month);
    return <>
      <div className="mb-6 grid grid-cols-2 gap-4 sm:flex sm:flex-wrap sm:gap-7">
        <MiniStat label="Con vencimiento este mes" value={summary.due} /><MiniStat label="Deuda pendiente total" value={debt} />
        <MiniStat label="Saldo Nu" value={totalDebt(data, 'nu')} /><MiniStat label="Saldo Rappi" value={totalDebt(data, 'rappi')} />
      </div>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3"><h2 className="text-lg font-bold tracking-tight">Vence en {formatMonth(month)}</h2><Button variant="secondary" onClick={() => openEntry('deuda')}><Plus size={16} /> Deuda previa</Button></div>
      {dueRows(dueMonth,99)}
      <h2 className="mb-4 mt-9 text-lg font-bold tracking-tight">Otras obligaciones</h2>
      {others.length ? <div className="divide-y divide-[#2c3c3d] overflow-hidden rounded-2xl bg-[#1b292a]">
        {others.map(o => <div className="flex flex-col gap-3 px-4 py-4 sm:flex-row sm:items-center sm:justify-between" key={o.id}>
          <div className="min-w-0 flex-1"><div className="font-semibold"><CardTag card={o.card} /> <span className="ml-1">{o.title}</span></div><div className="mt-1 text-xs text-[#afc4bb]">{o.expenseId ? 'Compra registrada' : o.recordedOn === data.balanceSnapshot?.date ? 'Saldo al conciliar' : 'Saldo inicial'} · Pendiente {fmt(outstanding(data,o))}</div></div>
          <div className="flex flex-wrap items-center gap-2"><Input type="date" aria-label={`Fecha de pago de ${o.title}`} className="mt-0 min-h-9 w-40 px-2 text-xs" value={dueEdits[o.id] ?? o.dueDate} onChange={e => setDueEdits(x => ({...x,[o.id]:e.target.value}))} />
            <Button variant="ghost" className="text-xs" onClick={() => saveDue(o)}>Guardar</Button>
            <Button variant="icon" aria-label={`Pagar ${o.title}`} onClick={() => openEntry('pago',o.id)}><Check size={16} /></Button>
            {!o.expenseId && <Button variant="icon" aria-label={`Eliminar ${o.title}`} onClick={() => confirmDelete('obligation',o.id)}><Trash2 size={16} /></Button>}
          </div>
        </div>)}
      </div> : <Empty title="No hay otras obligaciones." detail="Las compras nuevas con tarjeta aparecerán aquí." />}
      <div className="mt-5 rounded-xl bg-[#263b36] px-5 py-4 text-sm text-[#d8e7d9]"><strong className="text-[#c1ec72]">Sobre las fechas estimadas</strong><p className="mt-1 text-xs leading-relaxed">Nu corta el día {data.settings.nuCutoff} y Rappi el {data.settings.rappiCutoff}. Comprueba cada extracto y corrige la fecha de pago cuando el banco la confirme.</p></div>
    </>;
  }

  function settings() {
    const panelClass = 'mb-5 rounded-2xl bg-[#1b292a] p-5 sm:p-6';
    const helperClass = 'mb-5 mt-1 text-sm leading-relaxed text-[#afc4bb]';
    return <>
      <section className={panelClass}><h2 className="text-lg font-bold">Presupuestos</h2><p className={helperClass}>El límite general se repite cada mes. Puedes cambiar solo {formatMonth(month)}.</p>
        <form key={`budget-${month}`} onSubmit={e => {e.preventDefault();const f=new FormData(e.currentTarget);commit(d => {const v=valueNumber(f.get('global'));if(!Number.isFinite(v))throw Error('Ingresa un presupuesto válido.');d.settings.monthlyBudget=v;const local=f.get('local');if(local !== '' && local !== null){const n=valueNumber(local);if(!Number.isFinite(n))throw Error('El presupuesto del mes no es válido.');d.monthBudgets[month]=n;}else delete d.monthBudgets[month];},'Presupuestos guardados.');}}>
          <div className="grid gap-4 sm:grid-cols-2"><Field>Límite general mensual<Input name="global" type="number" min="0" step="0.01" defaultValue={data.settings.monthlyBudget} required /></Field><Field>Límite solo para {monthName(month).split(' ')[0]}<Input name="local" type="number" min="0" step="0.01" placeholder="Usar límite general" defaultValue={data.monthBudgets[month] ?? ''} /></Field></div>
          <Button className="mt-5">Guardar presupuestos</Button>
        </form>
      </section>
      <section className={panelClass}><h2 className="text-lg font-bold">Fechas de tarjetas</h2><p className={helperClass}>Estas fechas estiman obligaciones futuras. Puedes corregir cada vencimiento en Pagos.</p>
        <form onSubmit={e => {e.preventDefault();const f=new FormData(e.currentTarget);commit(d => {for(const key of ['nuCutoff','nuPaymentDay','rappiCutoff','rappiPaymentDay'] as const){const v=valueNumber(f.get(key));if(v < 1 || v > 28)throw Error('Usa un día entre 1 y 28.');d.settings[key]=v;}},'Fechas de tarjetas guardadas.');}}>
          <div className="grid gap-4 sm:grid-cols-2"><Field>Corte Nu<Input name="nuCutoff" type="number" min="1" max="28" defaultValue={data.settings.nuCutoff} /></Field><Field>Pago Nu<Input name="nuPaymentDay" type="number" min="1" max="28" defaultValue={data.settings.nuPaymentDay} /></Field><Field>Corte Rappi<Input name="rappiCutoff" type="number" min="1" max="28" defaultValue={data.settings.rappiCutoff} /></Field><Field>Pago Rappi (estimado)<Input name="rappiPaymentDay" type="number" min="1" max="28" defaultValue={data.settings.rappiPaymentDay} /></Field></div>
          <Button className="mt-5">Guardar fechas</Button>
        </form>
      </section>
      <section className={panelClass}><h2 className="text-lg font-bold">Saldos iniciales</h2><p className={helperClass}>Son los valores que tenías el {dateLabel(data.snapshotDate)}. Cambiarlos ajusta el saldo actual sin modificar los movimientos registrados.</p>
        {data.balanceSnapshot && <p className={helperClass}>Cuenta y Ahorros parten del saldo conciliado el {dateLabel(data.balanceSnapshot.date)}.</p>}
        <form onSubmit={e => {e.preventDefault();const f=new FormData(e.currentTarget);commit(d => {for(const a of accountOptions){if(d.balanceSnapshot && a !== 'efectivo')continue;const v=valueNumber(f.get(a));if(!Number.isFinite(v))throw Error('Revisa los saldos iniciales.');d.opening[a]=v;}},'Saldos iniciales actualizados.');}}>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{accountOptions.map(a => <Field key={a}>{ACCOUNT_NAMES[a]}<Input name={a} type="number" min="0" step="0.01" defaultValue={data.balanceSnapshot && a !== 'efectivo' ? data.balanceSnapshot[a] : data.opening[a]} disabled={!!data.balanceSnapshot && a !== 'efectivo'} required /></Field>)}</div>
          <Button className="mt-5">Guardar saldos</Button>
        </form>
      </section>
      <section className={panelClass}><h2 className="text-lg font-bold">Tus datos</h2><p className={helperClass}>Se guardan únicamente en este navegador. Exporta una copia para llevarlos a otro dispositivo.</p>
        <div className="flex flex-wrap gap-2"><Button variant="secondary" onClick={exportData}><Download size={16} /> Exportar copia</Button>
          {importButton('Importar copia o ajuste')}
          {installPrompt && <Button variant="secondary" onClick={async () => {await installPrompt.prompt();setInstallPrompt(null);}}>Instalar aplicación</Button>}
          <Button variant="danger" onClick={reset}>Borrar datos</Button>
        </div>
      </section>
      <p className="text-xs leading-relaxed text-[#afc4bb]">Moni funciona sin cuenta ni servidor. Para usar los mismos datos en el celular, exporta la copia e impórtala allí. La instalación PWA requiere HTTPS o localhost.</p>
    </>;
  }

  return <div className="min-h-screen bg-[#10191a] font-sans text-[#f1f5ed] selection:bg-[#c1ec72] selection:text-[#172318]">
    {!data.ready ? <div className="min-h-screen px-5 py-7 sm:px-8 lg:px-16">
      <div className="mx-auto max-w-7xl"><Brand />
        <div className="grid min-h-[calc(100vh-100px)] items-center gap-10 py-10 lg:grid-cols-[1fr_minmax(390px,510px)] lg:gap-20">
          <div className="max-w-xl"><h1 className="text-5xl leading-[1.04] font-bold tracking-[-.04em] sm:text-6xl lg:text-7xl">Tu dinero,<br /><span className="text-[#c1ec72]">con fecha clara.</span></h1>
            <p className="mt-7 max-w-[65ch] text-base leading-relaxed text-[#c5d9ce]">Una compra afecta el presupuesto del mes en que la hiciste. Si pagaste con tarjeta, también crea una obligación para su fecha de pago. Así puedes ver ambas cosas sin sumar el gasto dos veces.</p>
            <div className="mt-9 flex flex-col gap-2 rounded-xl bg-[#263a34] px-5 py-4 text-sm text-[#c5d9ce] sm:flex-row sm:gap-5"><strong className="shrink-0 text-[#c1ec72]">Antes de empezar</strong><span>Ingresa los saldos de hoy o importa una copia si ya usabas Moni.</span></div>
          </div>
          <form className="rounded-2xl bg-[#1b292a] p-5 shadow-[0_18px_45px_#0003] sm:p-7" onSubmit={e => {e.preventDefault();startSetup(e.currentTarget);}}>
            <h2 className="text-xl font-bold">Configura tu punto de partida</h2><p className="mb-5 mt-1 text-sm text-[#afc4bb]">El dinero previsto se suma solo cuando confirmes que lo recibiste.</p>
            <div className="grid grid-cols-2 gap-3">
              <Field>Fecha del saldo inicial<Input name="snapshotDate" type="date" defaultValue={todayISO()} required /></Field>
              <Field>Presupuesto de cada mes<Input name="budget" type="number" min="0" step="0.01" placeholder="0" required /></Field>
              <Field>Saldo en cuenta<Input name="cuenta" type="number" min="0" step="0.01" placeholder="0" /></Field>
              <Field>Efectivo<Input name="efectivo" type="number" min="0" step="0.01" placeholder="0" /></Field>
              <Field>Ahorros<Input name="ahorros" type="number" min="0" step="0.01" placeholder="0" /></Field>
              <Field>Ya gastado este mes<Input name="alreadySpent" type="number" min="0" step="0.01" placeholder="0" /></Field>
            </div>
            <details className="my-4 rounded-xl bg-[#142223] px-3 py-2">
              <summary className="cursor-pointer text-sm font-semibold text-[#d7e7d9]">Deudas e ingreso previsto (opcional)</summary>
              <div className="mt-3 grid grid-cols-2 gap-3">
                <Field>Saldo pendiente de Nu<Input name="nuBalance" type="number" min="0" step="0.01" placeholder="0" /></Field>
                <Field>Vencimiento de Nu<Input name="nuDue" type="date" /></Field>
                <Field>Saldo pendiente de Rappi<Input name="rappiBalance" type="number" min="0" step="0.01" placeholder="0" /></Field>
                <Field>Vencimiento de Rappi<Input name="rappiDue" type="date" /></Field>
                <Field>Ingreso previsto<Input name="futureIncome" type="number" min="0" step="0.01" placeholder="0" /></Field>
                <Field>De ese ingreso, para ahorro<Input name="protectedPart" type="number" min="0" step="0.01" placeholder="0" /></Field>
                <Field className="col-span-2">Fecha prevista de ingreso<Input name="incomeDate" type="date" /></Field>
              </div>
            </details>
            <Button className="mt-4 w-full">Empezar a llevar el control <ArrowRight size={16} /></Button>
            <div className="mt-3 flex justify-center">{importButton('Importar copia o ajuste')}</div>
          </form>
        </div>
      </div>
    </div> : <div className="min-h-screen md:flex">
      <aside className="sticky top-0 hidden h-screen w-56 shrink-0 flex-col border-r border-[#273638] bg-[#152021] px-4 py-7 md:flex">
        <div className="px-3"><Brand /></div><p className="mb-3 mt-14 px-3 text-[10px] font-extrabold tracking-[.16em] text-[#94ada3]">TU ESPACIO</p>
        <nav className="grid gap-1" aria-label="Navegación principal">{nav.map(n => <button key={n.id} className={cn('flex cursor-pointer items-center gap-3 rounded-xl px-3 py-3 text-left text-sm font-semibold transition-colors',view === n.id ? 'bg-[#2e4138] text-[#c1ec72]' : 'text-[#afc4bb] hover:bg-[#223231] hover:text-[#f1f5ed]')} onClick={() => setView(n.id)}><n.icon size={18} />{n.label}</button>)}</nav>
        <div className="mt-auto border-t border-[#304244] px-3 pt-5 text-xs text-[#afc4bb]"><span className="mr-2 inline-block size-2 rounded-full bg-[#c1ec72]" />Guardado en este dispositivo<br /><small className="ml-4 text-[#91a99e]">Exporta una copia en Ajustes</small></div>
      </aside>
      <main className="min-w-0 flex-1">
        <header className="flex h-17 items-center justify-between border-b border-[#273638] px-4 sm:px-6 lg:h-19 lg:px-10">
          <div className="md:hidden"><Brand /></div>
          <div className="hidden items-center gap-4 text-sm font-bold md:flex"><span>{nav.find(n => n.id === view)?.label}</span><span className="h-5 w-px bg-[#304244]" /><span className="font-normal text-[#afc4bb]">Tus finanzas en orden</span></div>
          <Button aria-label="Nuevo movimiento" className="size-10 px-0 md:h-11 md:w-auto md:px-4" onClick={() => openEntry('gasto')}><Plus size={18} /><span className="hidden md:inline">Nuevo movimiento</span></Button>
        </header>
        <div className="mx-auto max-w-375 px-4 pb-28 pt-7 sm:px-6 lg:px-10 lg:pb-18 lg:pt-9">
          <div className="mb-7 flex flex-wrap items-center justify-between gap-4"><div><h1 className="text-2xl font-bold tracking-tight sm:text-3xl">{formatMonth(month)}</h1><p className="mt-1.5 text-xs text-[#afc4bb] sm:text-sm">{view === 'inicio' ? 'Lo que gastaste, lo que debes y lo que tienes.' : view === 'movimientos' ? 'Todo lo que pasó en este mes.' : view === 'pagos' ? 'Las obligaciones siguen su fecha de pago.' : 'Personaliza tu forma de llevar el control.'}</p></div>
            <div className="flex items-center rounded-xl bg-[#1b292a] p-1"><Button variant="icon" aria-label="Mes anterior" onClick={() => setMonth(shiftMonth(month,-1))}><ArrowLeft size={17} /></Button><Button variant="ghost" className="text-xs text-[#afc4bb]" onClick={() => setMonth(monthOf(todayISO()))}>Hoy</Button><Button variant="icon" aria-label="Mes siguiente" onClick={() => setMonth(shiftMonth(month,1))}><ArrowRight size={17} /></Button></div>
          </div>
          {view === 'inicio' ? overview() : view === 'movimientos' ? movements() : view === 'pagos' ? payments() : settings()}
        </div>
      </main>
      <nav className="fixed right-0 bottom-0 left-0 z-20 grid grid-cols-4 border-t border-[#2d403f] bg-[#172424] pb-[env(safe-area-inset-bottom)] md:hidden" aria-label="Navegación móvil">{nav.map(n => <button key={n.id} className={cn('flex min-h-16 cursor-pointer flex-col items-center justify-center gap-1 text-[10px] font-semibold',view === n.id ? 'text-[#c1ec72]' : 'text-[#afc4bb]')} onClick={() => setView(n.id)}><n.icon size={20} /><span>{n.label}</span></button>)}</nav>
    </div>}
    {entry && <div className="fixed inset-0 z-30 grid items-end bg-[#08100e]/85 sm:place-items-center sm:p-4" onMouseDown={e => {if(e.target === e.currentTarget)setEntry(null);}}>
      <div role="dialog" aria-modal="true" aria-label="Nuevo movimiento" className="max-h-[92vh] w-full overflow-y-auto rounded-t-2xl border border-[#3c514e] bg-[#1b292a] pb-[env(safe-area-inset-bottom)] shadow-[0_22px_80px_#0008] sm:max-w-xl sm:rounded-2xl sm:pb-0">
        <div className="flex items-start justify-between gap-3 px-5 pt-5 pb-4 sm:px-6"><div><h2 className="text-xl font-bold">{entry === 'previsto' ? 'Confirmar ingreso' : 'Nuevo movimiento'}</h2><p className="mt-1 text-xs text-[#afc4bb]">Registra lo que ocurrió. Moni hará las cuentas.</p></div><Button variant="icon" onClick={() => setEntry(null)} aria-label="Cerrar"><X size={19} /></Button></div>
        {entry !== 'previsto' && <div className="flex gap-1 overflow-x-auto border-b border-[#304244] px-4" role="tablist" aria-label="Tipo de movimiento">{([['gasto','Gasto'],['ingreso','Ingreso'],['transferencia','Mover dinero'],['pago','Pagar tarjeta'],['deuda','Deuda previa']] as const).map(([id,label]) => <button key={id} type="button" className={cn('shrink-0 cursor-pointer border-b-2 px-3 py-3 text-xs font-bold',entry === id ? 'border-[#c1ec72] text-[#c1ec72]' : 'border-transparent text-[#afc4bb] hover:text-[#f1f5ed]')} onClick={() => openEntry(id)} role="tab" aria-selected={entry === id}>{label}</button>)}</div>}
        <form className="px-5 py-5 sm:px-6 sm:pb-6" onSubmit={handleEntrySubmit}>{entryForm()}</form>
      </div>
    </div>}
    {toast && <div role="status" aria-live="polite" className={cn('fixed bottom-22 left-1/2 z-40 max-w-[90vw] -translate-x-1/2 rounded-xl px-4 py-3 text-center text-sm shadow-[0_10px_25px_#0005] md:bottom-6',toast.error ? 'bg-[#5a3331] text-[#ffe0d9]' : 'bg-[#324a40] text-[#f1f5ed]')}>{toast.text}</div>}
  </div>;
}

createRoot(document.getElementById('root')!).render(<App />);
