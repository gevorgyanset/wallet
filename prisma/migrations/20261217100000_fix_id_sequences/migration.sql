SELECT setval(pg_get_serial_sequence('users', 'id'), COALESCE(MAX("id"), 0) + 1, false) FROM "users";
SELECT setval(pg_get_serial_sequence('accounts', 'id'), COALESCE(MAX("id"), 0) + 1, false) FROM "accounts";
SELECT setval(pg_get_serial_sequence('transactions', 'id'), COALESCE(MAX("id"), 0) + 1, false) FROM "transactions";
