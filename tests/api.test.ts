// Black-box tests of the GraphQL API running behind nginx (`make test`).
// The read-only checks expect the seed data: they never touch accounts of
// Alice, Bob or Charlie. Mutation tests use other seeded accounts and only
// compare values relative to what they read first, so they can be re-run.

import assert from 'node:assert/strict';
import { before, describe, test } from 'node:test';

const API_URL = process.env.API_URL ?? 'http://localhost:3000/graphql';

interface GraphQLResponse<T> {
  data?: T | null;
  errors?: { message: string; extensions?: { code?: string } }[];
}

async function gql<T>(
  query: string,
  variables: Record<string, unknown> = {},
): Promise<GraphQLResponse<T>> {
  const res = await fetch(API_URL, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ query, variables }),
  });
  return (await res.json()) as GraphQLResponse<T>;
}

function errorCode(res: GraphQLResponse<unknown>): string | undefined {
  return res.errors?.[0]?.extensions?.code;
}

// Money as integer cents, to compare amounts without floats.
function cents(amount: string): number {
  const [int, frac = ''] = amount.replace('-', '').split('.');
  const value = Number(int) * 100 + Number(frac.padEnd(2, '0'));
  return amount.startsWith('-') ? -value : value;
}

function money(value: number): string {
  const abs = Math.abs(value);
  const frac = String(abs % 100).padStart(2, '0');
  return `${value < 0 ? '-' : ''}${Math.floor(abs / 100)}.${frac}`;
}

// Probe GraphQL through nginx before running assertions against the seed.
before(async () => {
  for (let attempt = 1; ; attempt++) {
    try {
      const res = await gql<{ __typename: string }>('{ __typename }');
      if (res.data) return;
    } catch {
      // not up yet
    }
    if (attempt === 60) throw new Error(`API at ${API_URL} is not reachable`);
    await new Promise((resolve) => setTimeout(resolve, 1000));
  }
});

const USER_QUERY = /* GraphQL */ `
  query ($name: String!, $timeZone: String! = "UTC") {
    user(name: $name) {
      name
      accounts {
        id
        currency
        balance
        available
      }
      monthlyStats(timeZone: $timeZone) {
        month
        currency
        income
        expense
        count
      }
    }
  }
`;

interface UserData {
  user: {
    name: string;
    accounts: {
      id: number;
      currency: string;
      balance: string;
      available: string;
    }[];
    monthlyStats: {
      month: string;
      currency: string;
      income: string;
      expense: string;
      count: number;
    }[];
  } | null;
}

const account = (
  id: number,
  currency: string,
  balance: string,
  available: string,
) => ({
  id,
  currency,
  balance,
  available,
});

const stat = (
  month: string,
  currency: string,
  income: string,
  expense: string,
  count: number,
) => ({
  month,
  currency,
  income,
  expense,
  count,
});

const SEEDED: Record<string, NonNullable<UserData['user']>> = {
  Alice: {
    name: 'Alice',
    accounts: [
      account(101, 'USD', '5723.68', '5423.68'),
      account(102, 'USD', '501.23', '301.23'),
      account(103, 'EUR', '972.62', '972.62'),
      account(104, 'GBP', '0.00', '0.00'),
    ],
    monthlyStats: [
      stat('2025-12', 'USD', '2500.10', '0.00', 1),
      stat('2026-01', 'USD', '2500.40', '215.66', 7),
      stat('2026-02', 'EUR', '1012.00', '59.97', 4),
      stat('2026-02', 'USD', '76.78', '1062.34', 10),
      stat('2026-03', 'EUR', '0.70', '-19.89', 3),
      stat('2026-03', 'USD', '2500.10', '64.50', 2),
      stat('2026-12', 'USD', '0.00', '9.97', 1),
    ],
  },
  Bob: {
    name: 'Bob',
    accounts: [
      account(201, 'USD', '620.57', '560.57'),
      account(202, 'EUR', '309.40', '309.40'),
      account(203, 'EUR', '150.00', '116.67'),
    ],
    monthlyStats: [
      stat('2026-01', 'USD', '1800.00', '250.00', 2),
      stat('2026-02', 'EUR', '460.00', '0.00', 1),
      stat('2026-02', 'USD', '125.00', '575.25', 3),
      stat('2026-03', 'EUR', '0.10', '0.70', 2),
      stat('2026-03', 'USD', '10.00', '489.18', 6),
      stat('2026-04', 'USD', '0.00', '0.00', 2),
    ],
  },
  Charlie: {
    name: 'Charlie',
    accounts: [
      account(301, 'USD', '1047.23', '1047.23'),
      account(302, 'GBP', '0.00', '0.00'),
    ],
    monthlyStats: [
      stat('2026-01', 'USD', '1250.00', '77.77', 3),
      stat('2026-02', 'USD', '0.00', '245.00', 2),
      stat('2026-03', 'USD', '0.00', '-120.00', 1),
    ],
  },
};

describe('Query.user', () => {
  for (const [name, expected] of Object.entries(SEEDED)) {
    test(`${name}: balances and monthly stats`, async () => {
      const res = await gql<UserData>(USER_QUERY, { name });
      assert.equal(res.errors, undefined);
      assert.deepEqual(res.data?.user, expected);
    });
  }

  test('monthly stats add up to the balances', async () => {
    for (const name of Object.keys(SEEDED)) {
      const { data } = await gql<UserData>(USER_QUERY, { name });
      const user = data?.user;
      assert.ok(user);
      for (const currency of new Set(user.accounts.map((a) => a.currency))) {
        const balance = user.accounts
          .filter((a) => a.currency === currency)
          .reduce((sum, a) => sum + cents(a.balance), 0);
        const net = user.monthlyStats
          .filter((s) => s.currency === currency)
          .reduce((sum, s) => sum + cents(s.income) - cents(s.expense), 0);
        assert.equal(net, balance, `${name} ${currency}`);
      }
    }
  });

  test('matches the name exactly', async () => {
    const res = await gql<Record<string, { name: string } | null>>(`{
      lower: user(name: "alice") { name }
      upper: user(name: "Alice") { name }
      prefix: user(name: "Ali") { name }
    }`);
    assert.deepEqual(res.data, {
      lower: { name: 'alice' },
      upper: { name: 'Alice' },
      prefix: null,
    });
  });

  test('a user without accounts', async () => {
    const res = await gql<UserData>(USER_QUERY, { name: 'Dave' });
    assert.deepEqual(res.data?.user, {
      name: 'Dave',
      accounts: [],
      monthlyStats: [],
    });
  });

  test('months are cut in the requested time zone', async () => {
    const res = await gql<UserData>(USER_QUERY, {
      name: 'Alice',
      timeZone: 'America/New_York',
    });
    const january = res.data?.user?.monthlyStats.find(
      (s) => s.month === '2026-01' && s.currency === 'USD',
    );
    // Three transactions made on the evening of Jan 31 in New York are
    // already February in UTC.
    assert.deepEqual(january, stat('2026-01', 'USD', '2501.93', '228.00', 10));
  });

  test('rejects an unknown time zone', async () => {
    const res = await gql<UserData>(USER_QUERY, {
      name: 'Alice',
      timeZone: 'Mars/Olympus',
    });
    assert.equal(errorCode(res), 'BAD_USER_INPUT');
  });

  test('lists transactions with signed amounts', async () => {
    const res = await gql<{
      user: {
        accounts: {
          transactions: { id: number; amount: string; status: string }[];
        }[];
      };
    }>(
      `{ user(name: "Charlie") { accounts { transactions { id amount status } } } }`,
    );
    const [usd] = res.data?.user.accounts ?? [];
    assert.deepEqual(usd?.transactions.slice(0, 3), [
      { id: 58, amount: '1000.00', status: 'COMPLETED' },
      { id: 41, amount: '250.00', status: 'COMPLETED' },
      { id: 59, amount: '-77.77', status: 'COMPLETED' },
    ]);
  });
});

// Accounts that the read-only tests do not look at.
const ALICE_JR_USD = 1001;
const CHARLOTTE_USD = 501;
const CORNER_STORE_EUR = 802;

async function balanceOf(
  accountId: number,
): Promise<{ balance: number; available: number }> {
  const owner = { [ALICE_JR_USD]: 'Alice Jr', [CHARLOTTE_USD]: 'Charlotte' }[
    accountId
  ];
  const res = await gql<UserData>(USER_QUERY, { name: owner });
  const acc = res.data?.user?.accounts.find((a) => a.id === accountId);
  assert.ok(acc, `account ${accountId}`);
  return { balance: cents(acc.balance), available: cents(acc.available) };
}

const DEPOSIT = `mutation ($accountId: Int!, $amount: Decimal!) {
  deposit(input: { accountId: $accountId, amount: $amount }) { id amount status accountFromId accountToId }
}`;
const WITHDRAW = `mutation ($accountId: Int!, $amount: Decimal!) {
  withdraw(input: { accountId: $accountId, amount: $amount }) { id amount }
}`;
const TRANSFER = `mutation ($from: Int!, $to: Int!, $amount: Decimal!) {
  transfer(input: { fromAccountId: $from, toAccountId: $to, amount: $amount }) { id amount }
}`;

describe('mutations', () => {
  test('deposit adds to balance and available', async () => {
    const before = await balanceOf(ALICE_JR_USD);
    const res = await gql<{ deposit: Record<string, unknown> }>(DEPOSIT, {
      accountId: ALICE_JR_USD,
      amount: '100.10',
    });
    assert.equal(res.errors, undefined);
    assert.deepEqual(
      { ...res.data?.deposit, id: undefined },
      {
        id: undefined,
        amount: '100.10',
        status: 'COMPLETED',
        accountFromId: null,
        accountToId: ALICE_JR_USD,
      },
    );
    const after = await balanceOf(ALICE_JR_USD);
    assert.equal(after.balance, before.balance + 10010);
    assert.equal(after.available, before.available + 10010);
  });

  test('withdraw takes money out', async () => {
    await gql(DEPOSIT, { accountId: ALICE_JR_USD, amount: '10.00' });
    const before = await balanceOf(ALICE_JR_USD);
    const res = await gql(WITHDRAW, {
      accountId: ALICE_JR_USD,
      amount: '0.30',
    });
    assert.equal(res.errors, undefined);
    assert.equal((await balanceOf(ALICE_JR_USD)).balance, before.balance - 30);
  });

  test('withdraw cannot go below available', async () => {
    const before = await balanceOf(ALICE_JR_USD);
    const res = await gql(WITHDRAW, {
      accountId: ALICE_JR_USD,
      amount: money(before.available + 1),
    });
    assert.equal(errorCode(res), 'INSUFFICIENT_FUNDS');
    assert.deepEqual(await balanceOf(ALICE_JR_USD), before);
  });

  test('transfer moves money between accounts', async () => {
    await gql(DEPOSIT, { accountId: ALICE_JR_USD, amount: '5.00' });
    const from = await balanceOf(ALICE_JR_USD);
    const to = await balanceOf(CHARLOTTE_USD);
    const res = await gql(TRANSFER, {
      from: ALICE_JR_USD,
      to: CHARLOTTE_USD,
      amount: '1.99',
    });
    assert.equal(res.errors, undefined);
    assert.equal((await balanceOf(ALICE_JR_USD)).balance, from.balance - 199);
    assert.equal((await balanceOf(CHARLOTTE_USD)).balance, to.balance + 199);
  });

  test('transfer requires the same currency', async () => {
    const res = await gql(TRANSFER, {
      from: ALICE_JR_USD,
      to: CORNER_STORE_EUR,
      amount: '1.00',
    });
    assert.equal(errorCode(res), 'CURRENCY_MISMATCH');
  });

  test('transfer to the same account is rejected', async () => {
    const res = await gql(TRANSFER, {
      from: ALICE_JR_USD,
      to: ALICE_JR_USD,
      amount: '1.00',
    });
    assert.equal(errorCode(res), 'BAD_USER_INPUT');
  });

  test('unknown accounts', async () => {
    assert.equal(
      errorCode(await gql(DEPOSIT, { accountId: 999999, amount: '1.00' })),
      'NOT_FOUND',
    );
    assert.equal(
      errorCode(await gql(WITHDRAW, { accountId: 999999, amount: '1.00' })),
      'NOT_FOUND',
    );
  });

  test('invalid amounts', async () => {
    for (const amount of ['0', '0.00', '-5.00']) {
      const res = await gql(DEPOSIT, { accountId: ALICE_JR_USD, amount });
      assert.equal(errorCode(res), 'BAD_USER_INPUT', amount);
    }
    for (const amount of ['1.001', 'abc', 1.5]) {
      const res = await gql(DEPOSIT, { accountId: ALICE_JR_USD, amount });
      assert.ok(res.errors?.length, String(amount));
    }
  });

  test('concurrent withdrawals never overdraw', async () => {
    await gql(DEPOSIT, { accountId: ALICE_JR_USD, amount: '100.00' });
    const { available } = await balanceOf(ALICE_JR_USD);
    // Exactly three of these fit into what is available.
    const amount = Math.floor(available / 3);

    const results = await Promise.all(
      Array.from({ length: 12 }, () =>
        gql(WITHDRAW, { accountId: ALICE_JR_USD, amount: money(amount) }),
      ),
    );

    const succeeded = results.filter((r) => !r.errors).length;
    const rejected = results.filter(
      (r) => errorCode(r) === 'INSUFFICIENT_FUNDS',
    ).length;
    assert.equal(succeeded, 3);
    assert.equal(rejected, 9);
    assert.equal(
      (await balanceOf(ALICE_JR_USD)).available,
      available - 3 * amount,
    );
  });
});
