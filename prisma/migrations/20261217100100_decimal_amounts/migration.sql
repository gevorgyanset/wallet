ALTER TABLE "transactions"
  ALTER COLUMN "amount" SET DATA TYPE DECIMAL(18,2) USING round("amount"::numeric, 2),
  ALTER COLUMN "created_at" SET DEFAULT CURRENT_TIMESTAMP;

ALTER TABLE "transactions"
  ADD CONSTRAINT "transactions_amount_check" CHECK ("amount" > 0),
  ADD CONSTRAINT "transactions_accounts_check" CHECK (
    ("account_from" IS NOT NULL OR "account_to" IS NOT NULL)
    AND "account_from" IS DISTINCT FROM "account_to"
  ),
  ADD CONSTRAINT "transactions_parent_check" CHECK ("parent_id" < "id");

CREATE UNIQUE INDEX "users_name_key" ON "users"("name");

CREATE INDEX "accounts_user_id_idx" ON "accounts"("user_id");
CREATE INDEX "transactions_account_from_idx" ON "transactions"("account_from");
CREATE INDEX "transactions_account_to_idx" ON "transactions"("account_to");
CREATE INDEX "transactions_parent_id_idx" ON "transactions"("parent_id");
