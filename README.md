# adonis-email-guard

AdonisJS v7 package for email validation and a DB-backed suppression list.

- Syntax / MX / disposable / spam-trap / optional SMTP RCPT-TO checks
- Suppression CRUD with configurable table name
- Suppression table auto-created on boot (opt-out via config)
- Container binding: `emailGuard`

## Requirements

- AdonisJS `^7.0.0`
- `@adonisjs/lucid` `^22.0.0`
- Node.js `>=20.6.0`

## Install

```bash
node ace add @ezycourse/adonis-email-guard
```

This installs the package, copies `config/email_guard.ts` into your app, and
registers the provider in `adonisrc.ts`.

To do it manually:

```bash
npm i @ezycourse/adonis-email-guard
node ace configure @ezycourse/adonis-email-guard
```

## Configuration

`config/email_guard.ts`:

```ts
import { defineConfig } from '@ezycourse/adonis-email-guard'

export default defineConfig({
  tableName: 'email_suppressions',
  autoCreateTable: true,
  // connection: 'primary',
  validator: {
    checkSmtp: false,
    smtpTimeoutMs: 5000,
  },
  extraDisposableDomains: [],
  extraSpamTrapDomains: [],
})
```

## Usage

```ts
import emailGuard from '@ezycourse/adonis-email-guard/services/main'

// validate only
const v = await emailGuard.validate('user@gmial.com')
// v.valid → false, v.suggestion → 'user@gmail.com'

// validate + suppression lookup in one call
const c = await emailGuard.check('user@example.com', { recordFailures: true })
if (!c.valid || c.suppressed) return // do not send

// suppression CRUD
await emailGuard.suppress('bounce@x.com', 'bounce', 'webhook', { provider: 'postmark' })
await emailGuard.isSuppressed('bounce@x.com') // true
await emailGuard.find('bounce@x.com')
await emailGuard.unsuppress('bounce@x.com')
```

You can also resolve it from the container:

```ts
import app from '@adonisjs/core/services/app'

const guard = await app.container.make('emailGuard')
```

## API

### `validate(email, options?)`

| Option            | Default | Notes                                                              |
| ----------------- | ------- | ------------------------------------------------------------------ |
| `checkSmtp`       | `false` | RCPT-TO probe on the MX host. Many networks block port 25.         |
| `fromAddress`     | derived | `MAIL FROM` value when `checkSmtp` is true.                        |
| `smtpTimeoutMs`   | `5000`  | Per-step socket timeout.                                           |

Returns `{ valid, email, reason?, checks, suggestion?, mxHost? }`.

### `check(email, options?)`

`validate` + suppression lookup. With `recordFailures: true`, failures are
inserted into the suppression list with `source: 'validator'`.

### Suppression

| Method                                          | Description                                          |
| ----------------------------------------------- | ---------------------------------------------------- |
| `suppress(email, reason?, source?, metadata?)`  | Upsert.                                              |
| `unsuppress(email)`                             | Delete. Returns `true` if a row was removed.         |
| `isSuppressed(email)`                           | Boolean lookup.                                      |
| `find(email)`                                   | Row or `null`.                                       |
| `ensureTable()`                                 | Idempotent `CREATE TABLE IF NOT EXISTS`.             |

## Suppression table schema

| Column      | Type             |
| ----------- | ---------------- |
| `id`        | bigint, PK       |
| `email`     | varchar(320), unique |
| `reason`    | varchar(64), nullable, indexed |
| `source`    | varchar(64), nullable, indexed |
| `metadata`  | json, nullable   |
| `created_at`| timestamptz      |
| `updated_at`| timestamptz      |

## License

MIT
