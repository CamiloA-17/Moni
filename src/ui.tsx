import React from 'react';
import { cn } from './lib/utils';
import { NumberTicker } from './components/magicui/number-ticker';
import { fmt, moneyDecimals } from './model';

export const inputClass = 'mt-1.5 min-h-11 w-full rounded-xl border border-[#3b5150] bg-[#142223] px-3 py-2.5 text-sm text-[#f1f5ed] scheme-dark placeholder:text-[#9ab1a7] outline-none focus:border-[#c1ec72] focus:ring-2 focus:ring-[#c1ec72]/20 disabled:opacity-50';

export const buttonClass = {
  primary: 'inline-flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-xl bg-[#c1ec72] px-4 py-2.5 text-sm font-bold text-[#172318] transition-colors hover:bg-[#d4f598] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#c1ec72] disabled:cursor-not-allowed disabled:opacity-50',
  secondary: 'inline-flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-xl bg-[#2a403a] px-4 py-2.5 text-sm font-semibold text-[#f1f5ed] transition-colors hover:bg-[#37534a] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#c1ec72]',
  ghost: 'inline-flex cursor-pointer items-center justify-center gap-1 rounded-lg px-2 py-1.5 text-sm font-semibold text-[#89dacb] transition-colors hover:bg-[#294039] hover:text-[#b9eee4] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#c1ec72]',
  danger: 'inline-flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-xl bg-[#4d3231] px-4 py-2.5 text-sm font-semibold text-[#ffd5cf] transition-colors hover:bg-[#65403d] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#f39a91]',
  icon: 'inline-grid size-9 cursor-pointer place-items-center rounded-lg text-[#afc4bb] transition-colors hover:bg-[#2d403d] hover:text-[#f1f5ed] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#c1ec72]',
};

export function Input({ className, ...props }: React.InputHTMLAttributes<HTMLInputElement>) {
  return <input className={cn(inputClass, className)} {...props} />;
}

export function Select({ className, children, ...props }: React.SelectHTMLAttributes<HTMLSelectElement>) {
  return <select className={cn(inputClass, className)} {...props}>{children}</select>;
}

export function Field({ className, children }: { className?: string; children: React.ReactNode }) {
  return <label className={cn('block text-xs font-semibold text-[#d7e7d9]', className)}>{children}</label>;
}

export function Button({ variant = 'primary', className, children, ...props }: React.ButtonHTMLAttributes<HTMLButtonElement> & { variant?: keyof typeof buttonClass }) {
  return <button className={cn(buttonClass[variant], className)} {...props}>{children}</button>;
}

export function CurrencyTicker({ value, className }: { value: number; className?: string }) {
  return <span aria-label={fmt(value)} className={cn('whitespace-nowrap font-bold tracking-tight tabular-nums', className)}>{value < 0 ? '−' : ''}$ <NumberTicker key={value} aria-hidden="true" value={Math.abs(value)} startValue={Math.abs(value)} decimalPlaces={moneyDecimals(value)} className="tracking-tight text-inherit dark:text-inherit" /></span>;
}
