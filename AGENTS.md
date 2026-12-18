# Agent guide

Commit messages and `DECISIONS.md` follow the `git-commit` and `decisions`
skills in `.claude/skills/`. The other project rules are below.

- TypeScript strict mode, no `any`.
- Code, comments and docs in English.
- Store amounts as `NUMERIC(18,2)` in PostgreSQL, use `Decimal` in TypeScript
  and return strings from GraphQL. Never convert monetary amounts to `number`.
- For every debit, lock the source account row with `FOR NO KEY UPDATE`, check
  available funds and record the debit in one database transaction. Never rely
  on in-memory state to coordinate debits.
- Create fresh DataLoaders for each request. Never share cached results across
  requests.
- Leave applied migrations untouched. Put any further changes in a new
  migration.
- Run `npm run lint` and `make test` before committing.
- Design decisions are logged in `DECISIONS.md` following the `decisions`
  skill; the rationale in it belongs to the owner.
