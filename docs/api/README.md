# REST API Reference

The Django backend exposes a local REST API at `http://127.0.0.1:<port>/api/` (default `8000` in dev).

## Authentication

Protected endpoints require a JWT access token in the `Authorization` header:

```text
Authorization: Bearer <access_token>
```

Expired or invalid tokens return `401 Unauthorized`.

## Pagination & Errors

List endpoints return paginated JSON:

```json
{
  "count": 142,
  "next": "http://127.0.0.1:8000/api/inventory/items/?page=2",
  "previous": null,
  "results": []
}
```

Validation errors return `400 Bad Request` with field error details.

## API Modules

- `/api/auth/token/` and `/api/auth/token/refresh/` — JWT login and token refresh
- `/api/accounts/` — [Accounts & Auth](./accounts-and-auth.md)
- `/api/billing/` & `/api/rates/` — [Billing & Rates](./billing-and-rates.md)
- `/api/inventory/` & `/api/customers/` — [Inventory & Customers](./inventory-and-customers.md)
- `/api/orders/` — Custom orders
- `/api/payments/` — Advance payments, ledger, cash book
- `/api/old-purchases/` — Old metal purchase vouchers
- `/api/dues/` — Customer dues
- `/api/marketing/` — WhatsApp templates and logs
- `/api/health` — Health check
