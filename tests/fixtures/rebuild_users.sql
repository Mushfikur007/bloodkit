PRAGMA foreign_keys=OFF;
CREATE TABLE __new_users(id INTEGER PRIMARY KEY, name TEXT NOT NULL, email TEXT, created_at TEXT);
INSERT INTO __new_users(id,name,email,created_at) SELECT id,name,email,created_at FROM users;
DROP TABLE users;
ALTER TABLE __new_users RENAME TO users;
ALTER TABLE products ADD COLUMN sku TEXT;
CREATE INDEX orders_user ON orders(user_id);
