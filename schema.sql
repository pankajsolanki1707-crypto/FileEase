CREATE SCHEMA IF NOT EXISTS fileease;
REVOKE ALL ON SCHEMA fileease FROM PUBLIC;
CREATE TABLE IF NOT EXISTS fileease.orders (
  id text PRIMARY KEY,
  uid text NOT NULL,
  plan text NOT NULL CHECK (plan IN ('day','pro','year','business')),
  amount integer NOT NULL CHECK (amount > 0),
  created bigint NOT NULL,
  state text NOT NULL CHECK (state IN ('creating','pending','paid','expired','failed')),
  hold text UNIQUE,
  paid bigint,
  ends bigint
);
CREATE INDEX IF NOT EXISTS orders_user ON fileease.orders(uid, created);
CREATE TABLE IF NOT EXISTS fileease.usage (
  id text PRIMARY KEY,
  count integer NOT NULL
);
REVOKE ALL ON fileease.orders, fileease.usage FROM PUBLIC;
ALTER TABLE fileease.orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE fileease.usage ENABLE ROW LEVEL SECURITY;
