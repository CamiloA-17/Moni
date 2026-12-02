# Moni

Moni is a personal finance progressive web app for tracking monthly spending, credit card bills, and money held in separate wallets. The interface is in Spanish and amounts are shown in Colombian pesos (COP).

## What you can do

- Set a recurring budget and override it for individual months.
- Record purchases by date, category, and payment method.
- Track Nu and Rappi balances, estimated due dates, and partial payments. A purchase counts toward the budget in the month you make it. A card payment reduces the debt and the wallet it comes from.
- Track bank account, cash, and savings balances, and record income and transfers between wallets.
- Reconcile wallet and card balances against your records while keeping your transaction history.

## Run Moni locally

Use Node.js 22 or newer with npm.

```bash
npm ci
npm run dev
```

Open the local URL printed by Vite. On first launch, set your budget and opening balances, or import an existing backup. You can add opening card debt and expected income during setup.

To test and build the app:

```bash
npm test
npm run build
npm run preview
```

The production build goes to `dist/`. To install Moni on a phone, serve that directory over HTTPS and use your browser's install or add-to-home-screen option. Load the production app while online so its service worker can cache the files for offline use.

## Backups

Moni stores your records in the current browser. Go to **Ajustes → Exportar copia** to download a JSON backup and **Ajustes → Importar copia o ajuste** to load it on another device. Export a backup before clearing your browser data.

## Stack and license

Built with React, TypeScript, Vite, Tailwind CSS, and Magic UI. Moni is released under the [MIT License](LICENSE). The included Magic UI components have their own [MIT notice](licenses/magic-ui.txt).
