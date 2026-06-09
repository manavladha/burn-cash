-- Burn Cash — Initial Schema
-- All money values stored in paise (1 INR = 100 paise)

CREATE TABLE IF NOT EXISTS users (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  username    TEXT    NOT NULL UNIQUE COLLATE NOCASE,
  display_name TEXT   NOT NULL,
  pin_hash    TEXT    NOT NULL,
  pin_salt    TEXT    NOT NULL,
  created_at  INTEGER NOT NULL DEFAULT (unixepoch())
);

CREATE TABLE IF NOT EXISTS expenses (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id      INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  amount_paise INTEGER NOT NULL CHECK(amount_paise > 0),
  category     TEXT    NOT NULL DEFAULT 'other',
  -- bucket: need | want | hotm (heat of the moment)
  bucket       TEXT    NOT NULL DEFAULT 'need' CHECK(bucket IN ('need', 'want', 'hotm')),
  note         TEXT,
  expense_date TEXT    NOT NULL, -- ISO date YYYY-MM-DD
  card_id      INTEGER REFERENCES credit_cards(id) ON DELETE SET NULL,
  created_at   INTEGER NOT NULL DEFAULT (unixepoch())
);

CREATE TABLE IF NOT EXISTS credit_cards (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id      INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name         TEXT    NOT NULL,
  -- billing_day: day of month when bill generates (1-31)
  billing_day  INTEGER NOT NULL DEFAULT 1 CHECK(billing_day BETWEEN 1 AND 31),
  -- due_day: day of month payment is due
  due_day      INTEGER NOT NULL DEFAULT 20 CHECK(due_day BETWEEN 1 AND 31),
  credit_limit_paise INTEGER,
  created_at   INTEGER NOT NULL DEFAULT (unixepoch())
);

CREATE TABLE IF NOT EXISTS budgets (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id      INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  category     TEXT    NOT NULL,
  amount_paise INTEGER NOT NULL CHECK(amount_paise > 0),
  -- month: YYYY-MM format
  month        TEXT    NOT NULL,
  created_at   INTEGER NOT NULL DEFAULT (unixepoch()),
  UNIQUE(user_id, category, month)
);

CREATE TABLE IF NOT EXISTS emis (
  id                  INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id             INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name                TEXT    NOT NULL,
  total_paise         INTEGER NOT NULL CHECK(total_paise > 0),
  monthly_paise       INTEGER NOT NULL CHECK(monthly_paise > 0),
  total_installments  INTEGER NOT NULL CHECK(total_installments > 0),
  paid_installments   INTEGER NOT NULL DEFAULT 0,
  start_date          TEXT    NOT NULL, -- YYYY-MM-DD
  card_id             INTEGER REFERENCES credit_cards(id) ON DELETE SET NULL,
  created_at          INTEGER NOT NULL DEFAULT (unixepoch())
);

CREATE TABLE IF NOT EXISTS recurring_expenses (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id      INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  amount_paise INTEGER NOT NULL CHECK(amount_paise > 0),
  category     TEXT    NOT NULL DEFAULT 'other',
  bucket       TEXT    NOT NULL DEFAULT 'need' CHECK(bucket IN ('need', 'want', 'hotm')),
  note         TEXT,
  -- frequency: daily | weekly | monthly
  frequency    TEXT    NOT NULL CHECK(frequency IN ('daily', 'weekly', 'monthly')),
  next_due     TEXT    NOT NULL, -- YYYY-MM-DD
  active       INTEGER NOT NULL DEFAULT 1, -- 0 = paused
  created_at   INTEGER NOT NULL DEFAULT (unixepoch())
);

CREATE TABLE IF NOT EXISTS splits (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id      INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title        TEXT    NOT NULL,
  total_paise  INTEGER NOT NULL CHECK(total_paise > 0),
  split_date   TEXT    NOT NULL, -- YYYY-MM-DD
  settled      INTEGER NOT NULL DEFAULT 0,
  created_at   INTEGER NOT NULL DEFAULT (unixepoch())
);

CREATE TABLE IF NOT EXISTS split_participants (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  split_id     INTEGER NOT NULL REFERENCES splits(id) ON DELETE CASCADE,
  name         TEXT    NOT NULL,
  amount_paise INTEGER NOT NULL CHECK(amount_paise > 0),
  settled_at   INTEGER -- NULL = not settled
);

-- Indexes for common queries
CREATE INDEX IF NOT EXISTS idx_expenses_user_date   ON expenses(user_id, expense_date DESC);
CREATE INDEX IF NOT EXISTS idx_expenses_user_card   ON expenses(user_id, card_id);
CREATE INDEX IF NOT EXISTS idx_budgets_user_month   ON budgets(user_id, month);
CREATE INDEX IF NOT EXISTS idx_emis_user            ON emis(user_id);
CREATE INDEX IF NOT EXISTS idx_recurring_user_due   ON recurring_expenses(user_id, next_due);
CREATE INDEX IF NOT EXISTS idx_splits_user          ON splits(user_id);
