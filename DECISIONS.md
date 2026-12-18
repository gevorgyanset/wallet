# Decisions

Why this project is built the way it is, in the owner's own words.


## Money type

Chosen: PostgreSQL stores `DECIMAL(18,2)` (`prisma/schema.prisma`). GraphQL
returns strings such as `"10.50"` (`src/common/decimal.ts`).

I keep amounts as `Decimal` in the application so I can add and subtract them
exactly. PostgreSQL's `DECIMAL(18,2)` and `NUMERIC(18,2)` mean the same thing.
That gives me up to 16 digits before the decimal point and two after it.

I return a string so a JavaScript client can read the amount without converting
it to a binary floating-point number. With a GraphQL `Float`, the README would
show `"balance": 10.5` in place of `"balance": "10.50"`. The trailing zero
only affects how the value looks. Floating-point arithmetic can also affect
the result. In JavaScript, `0.1 + 0.2` gives `0.30000000000000004`.

## Primary keys and seed data

Chosen: The seed sets IDs explicitly. The next ID in each table is `MAX(id) + 1`
after `prisma/migrations/20261217100000_fix_id_sequences/migration.sql` runs.

The seed inserts transaction IDs `1` through `70` explicitly, so it never
advances the sequence behind the `SERIAL` column. `Query.user` works fine, but
the first deposit, withdrawal or transfer would try to reuse ID `1` and fail
with a duplicate key error on `transactions_pkey`.

Since the seed migration had already run, I added a separate migration to
reset all three sequences. For `transactions`, the fix looks like this.

```sql
SELECT setval(
  pg_get_serial_sequence('transactions', 'id'),
  COALESCE(MAX("id"), 0) + 1,
  false
) FROM "transactions";
```

Passing `false` tells PostgreSQL to return the value I set on the next call to
`nextval`. That gives me `71` for the seeded transactions and `1` for an empty
table. I don't rely on IDs being consecutive. A rollback can leave a gap.

## Balance and available

Chosen: `balance` sums completed entries. `available` subtracts outgoing holds
with no child transaction (`src/accounts/accounts.service.ts`).

For `balance`, I add incoming `COMPLETED` amounts and subtract outgoing ones.
For `available`, I also subtract outgoing `HELD` amounts as long as no child
transaction points to the hold through `parent_id`. Incoming holds don't affect
either figure because the money hasn't arrived yet.

Here's how that works for Alice's account `102`.

| ID | Transaction | Change in `balance` | Change in `available` |
| --- | --- | ---: | ---: |
| 6 | Transfer from 101 | +1000.00 | +1000.00 |
| 30 | Deposit | +1.23 | +1.23 |
| 31 | Transfer to 101 | −500.00 | −500.00 |
| 32 | Hold on a transfer to 101 | 0.00 | −200.00 |
| | **Total** | **501.23** | **301.23** |

Account `101` shows why the child matters. Transaction #24 captured `64.50`
of the `80.00` held by #23. The capture closed the entire hold. Deducting
the hold again would count the same payment twice. The `FAILED` child
(#26) closed hold #25 without a debit.

The only active outgoing hold is #22 for `300.00`. Hold #27 is incoming.
That leaves `5423.68` available out of a balance of `5723.68`.

## Monthly stats

Chosen: Completed entries are grouped by local month (UTC by default) and
currency. Transfers between the user’s own accounts are excluded. The first
transaction in a chain determines whether later entries adjust income or expense
(`src/users/monthly-stats.service.ts`).

I use UTC by default. The seed doesn't specify a time zone for each user, and
`timestamptz` doesn't keep the original offset. Transaction #11 happened at
`2026-01-31 23:30 -05:00`, which is already February 1 in UTC. If I query
`monthlyStats(timeZone: "America/New_York")`, it falls in January.

I count only `COMPLETED` entries. Transfers between a user's own accounts,
like Alice's #6 and #31, would inflate both income and expenses, so I skip them.

For refunds and chargebacks, I follow `parent_id` back to the first transaction
using a recursive CTE. If the original payment was outgoing, a refund reduces
expenses. If it was incoming, sending the money back reduces income. Bob's
payment (#46), refund (#52) and second debit (#53) leave him with `400.00` in
expenses across the three entries (`400 − 400 + 400`).

I record each adjustment in the month it happens. Charlie got a refund in March
for a February purchase, so his March expenses came to `-120.00`. His February
totals stayed the same.

I return one row per month and currency. There are no exchange rates in the
data. The two FX Desk entries are separate transactions, so #19 counts as an
expense of `1100.00 USD` and #20 as income of `1012.00 EUR`.

## Mutations and concurrency

Chosen: Withdrawals and transfers lock the source account with `FOR NO KEY
UPDATE`, check available funds and insert the debit in one database transaction
(`src/transactions/transactions.service.ts`).

With `100.00` available, two requests to withdraw `80.00` could both pass the
funds check and leave the account at `-60.00`. An in-memory queue on one
replica can't stop a request running on the other.

Both `withdraw` and `transfer` lock the source account first. I calculate
`available` in a separate SQL statement **after** acquiring the lock. The second
request waits for the first to commit. At `READ COMMITTED`, each statement
gets a fresh snapshot, so the second balance query sees the debit. With only
`20.00` left, the second withdrawal fails.

I chose `FOR NO KEY UPDATE` because it serializes debits from the same account
and allows the `FOR KEY SHARE` lock PostgreSQL takes on the destination account
when it checks the foreign key. With `FOR UPDATE`, two transfers in opposite
directions could deadlock. Deposits only add funds, so I skip the explicit
lock for those.

I sent 12 concurrent withdrawals through nginx, each for a third of the
available funds. Three succeeded and nine returned `INSUFFICIENT_FUNDS`.
When I removed the lock for a control run, five went through and the account
went negative.

## Nested data in GraphQL

Chosen: For a user with accounts, the README query without `transactions` makes
four reads. It fetches the user, the accounts, balances for all accounts and
monthly totals. Request-scoped loaders share the account and balance reads
(`src/accounts/loaders.ts`, `src/users/users.resolver.ts`).

I use `@ResolveField` for nested fields. If the client only asks for the user's
name, none of the account or transaction resolvers run.

For the README query, I counted four SQL reads.

1. `Query.user` looks up the user by name.
2. `User.accounts` and `User.monthlyStats` share one lookup for the accounts.
3. `Account.balance` and `Account.available` share one query that calculates both
   amounts for every account. I use `SUM ... FILTER` for completed entries and
   `NOT EXISTS` to find outgoing holds with no child.
4. `User.monthlyStats` runs one aggregate query for the monthly totals.

Adding `Account.transactions` brings the count to five. DataLoader collects the
account IDs, and my batch function fetches the history in one query and groups
it by account. I create fresh loaders for each request so the next request
can't reuse a balance cached before a deposit.

## Database initialization

Chosen: Compose waits for PostgreSQL, runs `prisma migrate deploy` in the
`migrate` service and starts both replicas only after it succeeds
(`docker-compose.yml`).

I put the Prisma CLI and the migrations in a separate Docker stage. Compose
starts a single `migrate` container once PostgreSQL passes its health check.
Both replicas wait for `service_completed_successfully`. If a migration fails,
neither starts. I can check what went wrong with `docker compose logs migrate`.

Neither replica runs migrations, so starting them together doesn't create a
race. On subsequent runs, Prisma checks `_prisma_migrations` and skips anything
it has already applied. In production I'd run the same command in a single
CI/CD step or a Kubernetes Job before rolling out the replicas.

I also removed the `make down` call that wiped the database on every `make up`.
I switched to `--abort-on-container-failure` because `--abort-on-container-exit`
stopped the whole stack as soon as `migrate` exited successfully.

## Dockerfile

Chosen: The runtime stage copies `package.json`, pruned dependencies and `dist`
into a Node 24 Alpine image. It runs `node dist/main.js` as the `node` user
(`Dockerfile`).

My final image was **285 MB**. The API took **about one second** from container
start to `Listening on port 3000`.

In the `deps` stage, I run `npm ci --ignore-scripts` to install dependencies
from the lockfile without running their install scripts. In `build`, I run
`prisma generate` explicitly, compile the NestJS app and prune the dependencies.

I initially used `npm prune --omit=dev`. That left the Prisma CLI and TypeScript
in my image. Adding `--omit=optional` cut the image size from 540 MB to 285 MB.

The API still needs the generated Prisma Client and the PostgreSQL adapter.
The CLI stays in the `migrate` image. I leave the source, tests, `.git` and
`.env` out of the runtime image. The app runs without root privileges. Starting
Node directly lets it receive `SIGTERM` so Nest's shutdown hooks can close the
database connections. The health check runs `SELECT 1`.

## Template conventions

Chosen: One NestJS app uses feature modules (`src/app.module.ts`). Seed data
stays in Prisma migrations. The build generates the client (`Dockerfile`), and
API tests use `node:test` (`tests/api.test.ts`).

I kept `users`, `accounts` and `transactions` in one NestJS app. For one query
and three mutations, I didn't see a reason to introduce microservices, TCP
calls or CQRS. A transfer fits in a single database transaction.

Here's how I handled the other conventions in `.claude/skills`.

| Area | What I did | Why |
| --- | --- | --- |
| GraphQL types | Used strings for money and left `numberScalarMode` at its default. | A global integer setting would affect unrelated fields. |
| Concurrency | Used PostgreSQL row locks and skipped the in-memory queue and 30-second cache. | Replicas don't share memory. A cached balance can be stale right after a withdrawal. |
| Data loading | Batched reads in field resolvers. | A broad `include` would load the entire history even for a name lookup. |
| Migrations | Kept the seed in migrations and left applied migrations untouched. | A new migration fixes the sequences even where the seed already ran. |
| Build | Generated Prisma Client at build time and separated the migration and runtime stages. | Generated code stays out of Git, and the API image doesn't need the Prisma CLI. |
| Runtime | Kept `enableShutdownHooks()` and chose port `3000` over `3917` for the API. | Nest closes connections on shutdown, and the API listens on the port nginx expects. |
| Tests | Kept `tests/` and switched from Jest to `node:test`. | The built-in runner handles ESM without another dependency. |
| TypeScript | Kept strict mode and fixed the `noImplicitAny: false` override. | The override weakened the checks required by `AGENTS.md`. |

I also kept the convention of writing commit messages in the imperative.

I removed the seven skills that conflicted with the implementation,
kept `decisions` and `git-commit`, and moved the project-specific
rules to `AGENTS.md`.

## What I delegated

Chosen: The author wrote the implementation and ran `make up`, `make test`
and `npm run lint`.

I wrote the application and made the final decisions on the schema, the
account locks, the GraphQL resolvers and the deployment setup. I also chose
which error codes to expose to clients and how to keep internal errors private.

I used AI to talk through the design, review my code and help with comments.
I also used it to check the technical details in my answers and to translate
and edit this document.

I ran 18 black-box API tests through nginx. They cover balances and monthly
totals for Alice, Bob and Charlie, exact name matching, time zone boundaries,
mutation errors and concurrent withdrawals. One test adds up income minus
expenses across all months for each currency and compares the result with the
sum of the account balances in that currency.

I checked the nginx logs to confirm that both replicas handled requests and
counted the SQL queries in PostgreSQL. I also tested startup with an empty
database and ran ESLint, the TypeScript compiler, Prettier and `npm audit`.

Before using this in production, I'd add authentication, account ownership
checks and idempotency keys for retries. I'd also paginate transaction history
and address the GraphQL Tools dependency flagged by the audit.
