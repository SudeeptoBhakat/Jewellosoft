# JewelloSoft Documentation

Documentation for **JewelloSoft**, an offline-first Windows desktop app for jewellery shops.

## User Guide

- [1. Getting Started](./user_guide/01-getting-started.md) — First launch, login, and main navigation.
- [2. Daily Operations](./user_guide/02-daily-operations.md) — Daily gold/silver rates, making charges, and dashboard.
- [3. Billing & Invoicing](./user_guide/03-billing-and-invoicing.md) — Invoices, estimates, GST, old metal deductions, and A4 PDFs.
- [4. Inventory Management](./user_guide/04-inventory-management.md) — Stock items, HUIDs, weights, and photos.
- [5. Customer Management](./user_guide/05-customer-management.md) — Customer profiles, history, and ledgers.
- [6. Settings & Preferences](./user_guide/06-settings-and-preferences.md) — Shop profile, watermark logo, GST, themes, and sync status.

## Developer Docs

- [System Overview](./architecture/01-system-overview.md)
- [Running Locally](./architecture/02-running-locally.md)
- [Build Process](./architecture/03-build-process.md)
- [Directory Structure](./architecture/04-directory-structure.md)
- [REST API Reference](./api/README.md)

**Offline Note:** All billing, stock, and customer data is saved locally in SQLite so the shop works without internet. When online, changes sync to Supabase in the background.
