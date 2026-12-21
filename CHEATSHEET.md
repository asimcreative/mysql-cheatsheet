# MySQL 8 Cheat Sheet

MySQL 8 essentials: DDL, DML, joins, aggregation, window functions, CTEs, JSON functions, indexes and EXPLAIN, transactions, users and privileges, backups and common gotchas.

Searchable version with instant search, filters and copy buttons: **https://asimcreative.github.io/mysql-cheatsheet/**

Every SQL example runs against MySQL 8.4 LTS with the [sample shop schema](https://github.com/asimcreative/mysql-cheatsheet/blob/main/sql/sample-schema.sql) loaded, and the result shown is the real output of the mysql client. Shell commands (mysqldump and friends) are not run by the verifier.

> This file is built from `data/mysql.json` by `npm run build`. Edit the JSON, not this file.

## Contents

- [Databases and tables](#databases-and-tables) (11)
- [Data types](#data-types) (7)
- [Insert, update, delete](#insert-update-delete) (10)
- [Select and filter](#select-and-filter) (11)
- [Joins and subqueries](#joins-and-subqueries) (12)
- [Aggregation](#aggregation) (7)
- [Window functions](#window-functions) (7)
- [CTEs](#ctes) (6)
- [JSON](#json) (8)
- [Indexes and EXPLAIN](#indexes-and-explain) (12)
- [Transactions and locking](#transactions-and-locking) (10)
- [Users and privileges](#users-and-privileges) (8)
- [Backup and restore](#backup-and-restore) (10)
- [Server admin](#server-admin) (9)
- [Common gotchas](#common-gotchas) (16)

## Databases and tables

Create, alter and drop databases and tables. Constraints, generated columns, foreign keys.

<a id="create-database"></a>

### Create and select a database

<sub>[permalink](https://asimcreative.github.io/mysql-cheatsheet/#create-database)</sub>

Create a database with an explicit character set and collation, then make it the default.

```sql
CREATE DATABASE IF NOT EXISTS blog
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_0900_ai_ci;

USE blog;
SELECT DATABASE();

DROP DATABASE blog;
```

Result:

```text
+------------+
| DATABASE() |
+------------+
| blog       |
+------------+
```

- `utf8mb4` is real UTF-8 (emoji included) and the default in MySQL 8.0. Never use `utf8`/`utf8mb3` for new work.
- `utf8mb4_0900_ai_ci` is accent- and case-insensitive. Use `utf8mb4_0900_as_cs` or `utf8mb4_bin` for exact matching.

<a id="create-table"></a>

### CREATE TABLE with keys and constraints

<sub>[permalink](https://asimcreative.github.io/mysql-cheatsheet/#create-table)</sub>

A typical table: auto-increment primary key, NOT NULL columns, defaults, a unique key and a CHECK.

```sql
CREATE TABLE users (
  id         BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  email      VARCHAR(190)    NOT NULL,
  name       VARCHAR(100)    NOT NULL,
  age        TINYINT UNSIGNED NULL,
  is_active  BOOLEAN         NOT NULL DEFAULT TRUE,
  created_at TIMESTAMP       NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP       NULL ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_users_email (email),
  CONSTRAINT chk_users_age CHECK (age BETWEEN 13 AND 120)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

SHOW COLUMNS FROM users;
```

Result:

```text
+------------+------------------+------+-----+-------------------+-----------------------------+
| Field      | Type             | Null | Key | Default           | Extra                       |
+------------+------------------+------+-----+-------------------+-----------------------------+
| id         | bigint unsigned  | NO   | PRI | NULL              | auto_increment              |
| email      | varchar(190)     | NO   | UNI | NULL              |                             |
| name       | varchar(100)     | NO   |     | NULL              |                             |
| age        | tinyint unsigned | YES  |     | NULL              |                             |
| is_active  | tinyint(1)       | NO   |     | 1                 |                             |
| created_at | timestamp        | NO   |     | CURRENT_TIMESTAMP | DEFAULT_GENERATED           |
| updated_at | timestamp        | YES  |     | NULL              | on update CURRENT_TIMESTAMP |
+------------+------------------+------+-----+-------------------+-----------------------------+
```

- `CHECK` constraints are enforced since MySQL 8.0.16. Older versions parsed and silently ignored them.
- InnoDB is the default engine; naming it just documents intent.

<a id="foreign-keys"></a>

### Foreign keys with ON DELETE / ON UPDATE

<sub>[permalink](https://asimcreative.github.io/mysql-cheatsheet/#foreign-keys)</sub>

Keep child rows consistent with their parent. Choose what happens when the parent goes away.

```sql
CREATE TABLE posts (
  id      INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  title   VARCHAR(200) NOT NULL
);

CREATE TABLE comments (
  id      INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  post_id INT UNSIGNED NOT NULL,
  body    TEXT NOT NULL,
  CONSTRAINT fk_comments_post FOREIGN KEY (post_id)
    REFERENCES posts (id) ON DELETE CASCADE ON UPDATE CASCADE
);

INSERT INTO posts (title) VALUES ('Hello');
INSERT INTO comments (post_id, body) VALUES (1, 'First!'), (1, 'Nice');

DELETE FROM posts WHERE id = 1;
SELECT COUNT(*) AS comments_left FROM comments;
```

Result:

```text
+---------------+
| comments_left |
+---------------+
|             0 |
+---------------+
```

- Actions: `RESTRICT`/`NO ACTION` (default, block the change), `CASCADE`, `SET NULL` (column must be nullable).
- The child column must have the same type and signedness as the parent column. MySQL creates an index on it if none exists.

<a id="alter-table"></a>

### ALTER TABLE: add, change, rename, drop

<sub>[permalink](https://asimcreative.github.io/mysql-cheatsheet/#alter-table)</sub>

The everyday schema changes in one place.

```sql
ALTER TABLE customers
  ADD COLUMN phone VARCHAR(20) NULL AFTER email,
  ADD INDEX idx_customers_city (city);

ALTER TABLE customers MODIFY COLUMN phone VARCHAR(30) NULL;     -- change type, keep name
ALTER TABLE customers RENAME COLUMN phone TO mobile;            -- 8.0+
ALTER TABLE customers CHANGE COLUMN mobile cell VARCHAR(30) NULL; -- rename + type
ALTER TABLE customers DROP COLUMN cell, DROP INDEX idx_customers_city;
RENAME TABLE customers TO clients, clients TO customers;

SELECT COUNT(*) FROM customers;
```

Result:

```text
+----------+
| COUNT(*) |
+----------+
|        5 |
+----------+
```

- `MODIFY` and `CHANGE` replace the whole column definition: repeat `NOT NULL`, `DEFAULT` and comments or you lose them.
- Many changes run online (`ALGORITHM=INPLACE` or `INSTANT`). Adding a column with `ALGORITHM=INSTANT` is near instant since 8.0.12 (at any position since 8.0.29).

<a id="show-create-table"></a>

### Inspect a table: SHOW CREATE TABLE, DESCRIBE

<sub>[permalink](https://asimcreative.github.io/mysql-cheatsheet/#show-create-table)</sub>

See the exact definition MySQL uses, including indexes, constraints and defaults.

```sql
SHOW CREATE TABLE order_items\G
```

Result:

```text
*************************** 1. row ***************************
       Table: order_items
Create Table: CREATE TABLE `order_items` (
  `order_id` int unsigned NOT NULL,
  `product_id` int unsigned NOT NULL,
  `qty` int unsigned NOT NULL,
  `unit_price` decimal(10,2) NOT NULL,
  PRIMARY KEY (`order_id`,`product_id`),
  KEY `fk_items_product` (`product_id`),
  CONSTRAINT `fk_items_order` FOREIGN KEY (`order_id`) REFERENCES `orders` (`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_items_product` FOREIGN KEY (`product_id`) REFERENCES `products` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci
```

- `\G` prints rows vertically, handy for long values. `DESCRIBE t` (or `SHOW COLUMNS FROM t`) gives a quick column overview.

<a id="generated-columns"></a>

### Generated columns

<sub>[permalink](https://asimcreative.github.io/mysql-cheatsheet/#generated-columns)</sub>

A column computed from other columns, either VIRTUAL (computed on read) or STORED (saved on write).

```sql
ALTER TABLE order_items
  ADD COLUMN line_total DECIMAL(12,2)
    GENERATED ALWAYS AS (qty * unit_price) STORED;

SELECT order_id, product_id, qty, unit_price, line_total
FROM order_items
WHERE order_id = 1;
```

Result:

```text
+----------+------------+-----+------------+------------+
| order_id | product_id | qty | unit_price | line_total |
+----------+------------+-----+------------+------------+
|        1 |          1 |   1 |    8500.00 |    8500.00 |
|        1 |          2 |   1 |    2500.00 |    2500.00 |
+----------+------------+-----+------------+------------+
```

- Both kinds can be indexed (on InnoDB). Use them to index an expression or a JSON field.
- You cannot write to a generated column directly.

<a id="truncate-drop"></a>

### TRUNCATE vs DELETE vs DROP

<sub>[permalink](https://asimcreative.github.io/mysql-cheatsheet/#truncate-drop)</sub>

`DELETE` removes rows one by one, `TRUNCATE` empties the table fast, `DROP` removes the table itself.

```sql
CREATE TABLE logs (id INT AUTO_INCREMENT PRIMARY KEY, msg VARCHAR(50));
INSERT INTO logs (msg) VALUES ('a'), ('b');

TRUNCATE TABLE logs;               -- resets AUTO_INCREMENT
INSERT INTO logs (msg) VALUES ('c');
SELECT * FROM logs;

DROP TABLE IF EXISTS logs;
```

Result:

```text
+----+------+
| id | msg  |
+----+------+
|  1 | c    |
+----+------+
```

- `TRUNCATE` is DDL: it cannot be rolled back and causes an implicit commit. It fails on a table referenced by a foreign key.
- `DELETE` without `WHERE` keeps the AUTO\_INCREMENT counter and fires triggers.

<a id="create-table-like-as"></a>

### Copy a table: CREATE TABLE ... LIKE and ... AS SELECT

<sub>[permalink](https://asimcreative.github.io/mysql-cheatsheet/#create-table-like-as)</sub>

`LIKE` copies the structure with indexes; `AS SELECT` copies data but not indexes or keys.

```sql
CREATE TABLE customers_backup LIKE customers;
INSERT INTO customers_backup SELECT * FROM customers;

CREATE TABLE lahore_customers AS
  SELECT id, name FROM customers WHERE city = 'Lahore';

SELECT * FROM lahore_customers ORDER BY id;
```

Result:

```text
+----+-------------+
| id | name        |
+----+-------------+
|  1 | Ayesha Khan |
|  3 | Sara Malik  |
+----+-------------+
```

<a id="views"></a>

### Views

<sub>[permalink](https://asimcreative.github.io/mysql-cheatsheet/#views)</sub>

Save a query under a name and select from it like a table.

```sql
CREATE OR REPLACE VIEW paid_orders AS
  SELECT o.id, c.name AS customer, o.total
  FROM orders o
  JOIN customers c ON c.id = o.customer_id
  WHERE o.status = 'paid';

SELECT * FROM paid_orders ORDER BY id;
```

Result:

```text
+----+-------------+----------+
| id | customer    | total    |
+----+-------------+----------+
|  1 | Ayesha Khan | 11000.00 |
|  3 | Bilal Ahmed |  3400.00 |
|  6 | Usman Tariq | 59200.00 |
+----+-------------+----------+
```

- A view stores the query, not the data. Every select re-runs it, so indexes on the base tables still matter.

<a id="stored-procedure"></a>

### Stored procedure

<sub>[permalink](https://asimcreative.github.io/mysql-cheatsheet/#stored-procedure)</sub>

Server-side routine with parameters. Change the client delimiter so the body can contain semicolons.

```sql
DELIMITER //
CREATE PROCEDURE customer_orders(IN p_customer_id INT, OUT p_count INT)
BEGIN
  SELECT COUNT(*) INTO p_count FROM orders WHERE customer_id = p_customer_id;
END //
DELIMITER ;

CALL customer_orders(1, @n);
SELECT @n AS orders_for_customer_1;
```

Result:

```text
+-----------------------+
| orders_for_customer_1 |
+-----------------------+
|                     2 |
+-----------------------+
```

- `DELIMITER` is a mysql client command, not SQL. GUI tools and drivers usually do not need it.

<a id="triggers"></a>

### Triggers

<sub>[permalink](https://asimcreative.github.io/mysql-cheatsheet/#triggers)</sub>

Run SQL automatically before or after INSERT, UPDATE or DELETE on a table.

```sql
CREATE TABLE stock_log (
  product_id INT UNSIGNED,
  old_stock  INT,
  new_stock  INT
);

CREATE TRIGGER trg_products_stock
AFTER UPDATE ON products
FOR EACH ROW
  INSERT INTO stock_log VALUES (OLD.id, OLD.stock, NEW.stock);

UPDATE products SET stock = stock - 2 WHERE id = 1;
SELECT * FROM stock_log;
```

Result:

```text
+------------+-----------+-----------+
| product_id | old_stock | new_stock |
+------------+-----------+-----------+
|          1 |        12 |        10 |
+------------+-----------+-----------+
```

- `OLD` and `NEW` refer to the row before and after the change. Multi-statement bodies need `BEGIN ... END` and a `DELIMITER` change.

## Data types

Picking the right column type for numbers, text, dates, booleans and enums.

<a id="numeric-types"></a>

### Integers and DECIMAL

<sub>[permalink](https://asimcreative.github.io/mysql-cheatsheet/#numeric-types)</sub>

Use integer types for counts and ids, `DECIMAL` for money. `FLOAT`/`DOUBLE` are approximate.

```sql
CREATE TABLE prices (
  a FLOAT,
  b DOUBLE,
  c DECIMAL(10,2)
);
INSERT INTO prices VALUES (0.1, 0.1, 0.1);

SELECT a + 0.2 = 0.3 AS float_ok,
       b + 0.2 = 0.3 AS double_ok,
       c + 0.2 = 0.3 AS decimal_ok
FROM prices;
```

Result:

```text
+----------+-----------+------------+
| float_ok | double_ok | decimal_ok |
+----------+-----------+------------+
|        0 |         0 |          1 |
+----------+-----------+------------+
```

- Ranges: `TINYINT` 1 byte (-128..127 or 0..255 unsigned), `SMALLINT` 2, `MEDIUMINT` 3, `INT` 4 (about ±2.1 billion), `BIGINT` 8.
- `DECIMAL(10,2)` stores exactly 10 digits, 2 after the point: up to 99,999,999.99.
- Display widths like `INT(11)` are deprecated and do nothing (except `TINYINT(1)` as a boolean hint).

<a id="string-types"></a>

### CHAR, VARCHAR and TEXT

<sub>[permalink](https://asimcreative.github.io/mysql-cheatsheet/#string-types)</sub>

`VARCHAR(n)` for most strings, `CHAR(n)` for fixed-length codes, `TEXT` types for long content.

```sql
CREATE TABLE strings_demo (
  code CHAR(3),
  name VARCHAR(50),
  bio  TEXT
);
INSERT INTO strings_demo VALUES ('PK ', 'Ayesha ', REPEAT('x', 1000));

SELECT CONCAT('[', code, ']') AS code,
       CONCAT('[', name, ']') AS name,
       LENGTH(bio) AS bio_bytes
FROM strings_demo;
```

Result:

```text
+------+-----------+-----------+
| code | name      | bio_bytes |
+------+-----------+-----------+
| [PK] | [Ayesha ] |      1000 |
+------+-----------+-----------+
```

- `CHAR` strips trailing spaces on read; `VARCHAR` keeps them.
- `n` counts characters, not bytes. With utf8mb4 one character can take up to 4 bytes, which matters for index length limits (3072 bytes).
- TEXT sizes: `TINYTEXT` 255 B, `TEXT` 64 KB, `MEDIUMTEXT` 16 MB, `LONGTEXT` 4 GB. TEXT columns cannot have a default value except as an expression (8.0.13+).

<a id="datetime-vs-timestamp"></a>

### DATETIME vs TIMESTAMP

<sub>[permalink](https://asimcreative.github.io/mysql-cheatsheet/#datetime-vs-timestamp)</sub>

`TIMESTAMP` is stored in UTC and converted to the session time zone; `DATETIME` is stored as written.

```sql
CREATE TABLE times (dt DATETIME, ts TIMESTAMP);

SET time_zone = '+00:00';
INSERT INTO times VALUES ('2026-12-16 10:00:00', '2026-12-16 10:00:00');

SET time_zone = '+05:00';
SELECT dt, ts FROM times;
```

Result:

```text
+---------------------+---------------------+
| dt                  | ts                  |
+---------------------+---------------------+
| 2026-12-16 10:00:00 | 2026-12-16 15:00:00 |
+---------------------+---------------------+
```

- `TIMESTAMP` only covers 1970-01-01 to 2038-01-19 UTC. Prefer `DATETIME` for dates far in the past or future.
- Add fractional seconds with `DATETIME(3)` or `TIMESTAMP(6)`.

<a id="date-types"></a>

### DATE, TIME, YEAR

<sub>[permalink](https://asimcreative.github.io/mysql-cheatsheet/#date-types)</sub>

Store only what you need: a calendar date, a time of day (or duration), or a year.

```sql
SELECT CAST('2026-12-16 18:30:00' AS DATE) AS d,
       CAST('2026-12-16 18:30:00' AS TIME) AS t,
       CAST('838:59:59' AS TIME)           AS max_time,
       YEAR('2026-12-16')                  AS y;
```

Result:

```text
+------------+----------+-----------+------+
| d          | t        | max_time  | y    |
+------------+----------+-----------+------+
| 2026-12-16 | 18:30:00 | 838:59:59 | 2026 |
+------------+----------+-----------+------+
```

- `TIME` can hold durations up to 838:59:59, not just a clock time.

<a id="boolean-type"></a>

### BOOLEAN is TINYINT(1)

<sub>[permalink](https://asimcreative.github.io/mysql-cheatsheet/#boolean-type)</sub>

`BOOLEAN` and `BOOL` are aliases for `TINYINT(1)`. `TRUE` is 1 and `FALSE` is 0.

```sql
CREATE TABLE flags (active BOOLEAN);
INSERT INTO flags VALUES (TRUE), (FALSE), (5);

SELECT active, active IS TRUE AS is_true, active = TRUE AS equals_true FROM flags;
```

Result:

```text
+--------+---------+-------------+
| active | is_true | equals_true |
+--------+---------+-------------+
|      1 |       1 |           1 |
|      0 |       0 |           0 |
|      5 |       1 |           0 |
+--------+---------+-------------+
```

- Any non-zero value is truthy, but `= TRUE` only matches 1. Use `IS TRUE` or plain `WHERE active`.

<a id="enum-type"></a>

### ENUM

<sub>[permalink](https://asimcreative.github.io/mysql-cheatsheet/#enum-type)</sub>

A string column limited to a fixed list. Compact, but changing the list needs an ALTER TABLE.

```sql
SELECT status, COUNT(*) AS n
FROM orders
GROUP BY status
ORDER BY status;
```

Result:

```text
+-----------+---+
| status    | n |
+-----------+---+
| pending   | 1 |
| paid      | 3 |
| shipped   | 2 |
| cancelled | 1 |
+-----------+---+
```

- ENUM values sort by their position in the definition (`pending`, `paid`, `shipped`, `cancelled`), not alphabetically.
- In strict mode inserting a value outside the list is an error. A lookup table with a foreign key is more flexible.

<a id="uuid-binary"></a>

### UUIDs stored as BINARY(16)

<sub>[permalink](https://asimcreative.github.io/mysql-cheatsheet/#uuid-binary)</sub>

Store UUIDs compactly and index-friendly with `UUID_TO_BIN()` and `BIN_TO_UUID()`.

```sql
CREATE TABLE sessions (
  id BINARY(16) PRIMARY KEY,
  user_id INT
);

INSERT INTO sessions VALUES (UUID_TO_BIN('6ccd780c-baba-1026-9564-5b8c656024db', 1), 1);

SELECT BIN_TO_UUID(id, 1) AS id, LENGTH(id) AS bytes FROM sessions;
```

Result:

```text
+--------------------------------------+-------+
| id                                   | bytes |
+--------------------------------------+-------+
| 6ccd780c-baba-1026-9564-5b8c656024db |    16 |
+--------------------------------------+-------+
```

- The second argument `1` swaps the time parts of a version 1 UUID so new values are roughly sequential, which keeps the clustered index compact.
- `BINARY(16)` takes 16 bytes versus 36 characters for `CHAR(36)`.

## Insert, update, delete

Writing data: multi-row inserts, upserts, joins in UPDATE and DELETE.

<a id="insert-rows"></a>

### INSERT one or many rows

<sub>[permalink](https://asimcreative.github.io/mysql-cheatsheet/#insert-rows)</sub>

List the columns, then one or more value tuples. Multi-row inserts are much faster than many single inserts.

```sql
INSERT INTO customers (name, email, city)
VALUES ('Omar Farooq', 'omar@example.com', 'Multan'),
       ('Iqra Javed',  'iqra@example.com', 'Lahore');

SELECT LAST_INSERT_ID() AS first_new_id, ROW_COUNT() AS inserted;
```

Result:

```text
+--------------+----------+
| first_new_id | inserted |
+--------------+----------+
|            6 |        2 |
+--------------+----------+
```

- For a multi-row insert `LAST_INSERT_ID()` returns the id of the first row inserted, not the last.
- MySQL has no `RETURNING` clause. Read `LAST_INSERT_ID()` (or `PDO::lastInsertId()`) right after the insert, on the same connection.

<a id="insert-select"></a>

### INSERT ... SELECT

<sub>[permalink](https://asimcreative.github.io/mysql-cheatsheet/#insert-select)</sub>

Insert the result of a query, for archiving or copying rows between tables.

```sql
CREATE TABLE order_archive LIKE orders;

INSERT INTO order_archive
SELECT * FROM orders WHERE status = 'cancelled';

SELECT id, status, total FROM order_archive;
```

Result:

```text
+----+-----------+---------+
| id | status    | total   |
+----+-----------+---------+
|  5 | cancelled | 2500.00 |
+----+-----------+---------+
```

<a id="upsert"></a>

### Upsert: INSERT ... ON DUPLICATE KEY UPDATE

<sub>MySQL 8.0.19+ · [permalink](https://asimcreative.github.io/mysql-cheatsheet/#upsert)</sub>

Insert a row, or update it when it would violate a primary or unique key. Refer to the new values through a row alias.

```sql
INSERT INTO products (sku, name, category, price, stock)
VALUES ('MS-02', 'Wireless Mouse', 'peripherals', 2700.00, 10) AS new
ON DUPLICATE KEY UPDATE
  price = new.price,
  stock = products.stock + new.stock;

SELECT sku, price, stock FROM products WHERE sku = 'MS-02';
```

Result:

```text
+-------+---------+-------+
| sku   | price   | stock |
+-------+---------+-------+
| MS-02 | 2700.00 |    50 |
+-------+---------+-------+
```

- The `AS new` row alias arrived in 8.0.19. The older `VALUES(col)` function still works but is deprecated since 8.0.20.
- Qualify the existing value with the table name (`products.stock`): a bare `stock` is ambiguous once the alias exists.
- Affected rows: 1 for an insert, 2 for an update, 0 when the row already had those values.

<a id="insert-ignore-replace"></a>

### INSERT IGNORE and REPLACE

<sub>[permalink](https://asimcreative.github.io/mysql-cheatsheet/#insert-ignore-replace)</sub>

`INSERT IGNORE` skips rows that would cause duplicate-key errors; `REPLACE` deletes the old row and inserts the new one.

```sql
INSERT IGNORE INTO customers (id, name, email) VALUES (1, 'Duplicate', 'dup@example.com');

REPLACE INTO customers (id, name, email, city, created_at)
VALUES (5, 'Hina Raza', 'hina@example.com', 'Quetta', '2026-05-18 08:00:00');

SELECT id, name, city FROM customers WHERE id IN (1, 5);
```

Result:

```text
Warning (Code 1062): Duplicate entry '1' for key 'customers.PRIMARY'
+----+-------------+--------+
| id | name        | city   |
+----+-------------+--------+
|  1 | Ayesha Khan | Lahore |
|  5 | Hina Raza   | Quetta |
+----+-------------+--------+
```

- `INSERT IGNORE` also downgrades other errors (bad values, too long strings) to warnings. Prefer an upsert when you can.
- `REPLACE` is a delete plus an insert: it fires delete triggers, can cascade foreign keys and gives the row a new AUTO\_INCREMENT id if you do not pass one.

<a id="update-basic"></a>

### UPDATE with expressions

<sub>[permalink](https://asimcreative.github.io/mysql-cheatsheet/#update-basic)</sub>

Change rows matching a condition. Columns can reference their current value.

```sql
UPDATE products
SET price = ROUND(price * 1.10, -1),
    stock = stock + 5
WHERE category = 'accessories';

SELECT sku, price, stock FROM products WHERE category = 'accessories' ORDER BY sku;
```

Result:

```text
+-------+---------+-------+
| sku   | price   | stock |
+-------+---------+-------+
| CB-03 |  990.00 |    80 |
| HD-01 | 4620.00 |     5 |
+-------+---------+-------+
```

- Run the `WHERE` as a `SELECT` first. In the mysql client, `--safe-updates` refuses UPDATE and DELETE without a key in the `WHERE` clause.

<a id="update-join"></a>

### UPDATE with a JOIN

<sub>[permalink](https://asimcreative.github.io/mysql-cheatsheet/#update-join)</sub>

Update rows in one table using values from another.

```sql
UPDATE orders o
JOIN customers c ON c.id = o.customer_id
SET o.status = 'shipped'
WHERE c.city = 'Karachi' AND o.status = 'paid';

SELECT o.id, c.city, o.status
FROM orders o JOIN customers c ON c.id = o.customer_id
WHERE c.city = 'Karachi'
ORDER BY o.id;
```

Result:

```text
+----+---------+---------+
| id | city    | status  |
+----+---------+---------+
|  3 | Karachi | shipped |
|  7 | Karachi | shipped |
+----+---------+---------+
```

<a id="delete-join"></a>

### DELETE with a JOIN

<sub>[permalink](https://asimcreative.github.io/mysql-cheatsheet/#delete-join)</sub>

Delete rows based on a related table. Name the table(s) to delete from before `FROM`.

```sql
DELETE oi
FROM order_items oi
JOIN orders o ON o.id = oi.order_id
WHERE o.status = 'cancelled';

SELECT COUNT(*) AS items_left FROM order_items;
```

Result:

```text
+------------+
| items_left |
+------------+
|          9 |
+------------+
```

<a id="delete-duplicates"></a>

### Delete duplicate rows, keep one

<sub>MySQL 8.0+ · [permalink](https://asimcreative.github.io/mysql-cheatsheet/#delete-duplicates)</sub>

Number the copies with `ROW_NUMBER()`, delete all but the first, then add a unique key so the duplicates cannot come back.

<details><summary>Setup used for this result</summary>

```sql
CREATE TABLE subscribers (
  id INT PRIMARY KEY AUTO_INCREMENT,
  email VARCHAR(100) NOT NULL,
  city VARCHAR(50) NOT NULL
);
INSERT INTO subscribers (email, city)
VALUES ('ali@example.com', 'Lahore'),
       ('sana@example.com', 'Karachi'),
       ('ali@example.com', 'Lahore'),
       ('omar@example.com', 'Multan'),
       ('ALI@example.com', 'Karachi');
```

</details>

```sql
-- subscribers(id, email, city); keeps the lowest id of each email
DELETE s
FROM subscribers AS s
JOIN (
  SELECT id, ROW_NUMBER() OVER (PARTITION BY email ORDER BY id) AS copy_no
  FROM subscribers
) AS numbered ON numbered.id = s.id
WHERE numbered.copy_no > 1;

ALTER TABLE subscribers ADD UNIQUE KEY uq_subscribers_email (email);

SELECT id, email, city FROM subscribers ORDER BY id;
```

Result:

```text
+----+------------------+---------+
| id | email            | city    |
+----+------------------+---------+
|  1 | ali@example.com  | Lahore  |
|  2 | sana@example.com | Karachi |
|  4 | omar@example.com | Multan  |
+----+------------------+---------+
```

- Run the derived table as a plain `SELECT` first to see which rows would go, and take a backup: `DELETE` on a big table is hard to undo.
- `ORDER BY id DESC` keeps the newest copy instead of the oldest.
- MySQL 5.7 has no window functions; use a self-join there: `DELETE a FROM subscribers a JOIN subscribers b ON a.email = b.email AND a.id > b.id;`.

<a id="update-order-limit"></a>

### UPDATE or DELETE with ORDER BY and LIMIT

<sub>[permalink](https://asimcreative.github.io/mysql-cheatsheet/#update-order-limit)</sub>

Touch only the first N rows in a given order, e.g. to delete old rows in batches.

```sql
DELETE FROM orders
WHERE status = 'cancelled'
ORDER BY created_at
LIMIT 1000;

SELECT ROW_COUNT() AS deleted;
```

Result:

```text
+---------+
| deleted |
+---------+
|       1 |
+---------+
```

- Batching big deletes (repeat until 0 rows) keeps transactions short, limits lock time and replica lag.
- Single-table statements only: multi-table UPDATE and DELETE do not accept ORDER BY or LIMIT.

<a id="values-row"></a>

### VALUES and TABLE statements

<sub>MySQL 8.0.19+ · [permalink](https://asimcreative.github.io/mysql-cheatsheet/#values-row)</sub>

`VALUES ROW(...)` builds rows without a table; `TABLE t` is shorthand for `SELECT * FROM t`.

```sql
VALUES ROW(1, 'one'), ROW(2, 'two');

TABLE customers ORDER BY id LIMIT 2;
```

Result:

```text
+----------+----------+
| column_0 | column_1 |
+----------+----------+
|        1 | one      |
|        2 | two      |
+----------+----------+
+----+-------------+--------------------+---------+---------------------+
| id | name        | email              | city    | created_at          |
+----+-------------+--------------------+---------+---------------------+
|  1 | Ayesha Khan | ayesha@example.com | Lahore  | 2026-01-05 10:00:00 |
|  2 | Bilal Ahmed | bilal@example.com  | Karachi | 2026-02-11 12:30:00 |
+----+-------------+--------------------+---------+---------------------+
```

## Select and filter

Filtering, sorting, paging, CASE, NULL handling, set operations and common functions.

<a id="select-where"></a>

### SELECT with WHERE, IN, BETWEEN, LIKE

<sub>[permalink](https://asimcreative.github.io/mysql-cheatsheet/#select-where)</sub>

The filtering operators you use every day.

```sql
SELECT id, name, category, price
FROM products
WHERE category IN ('peripherals', 'accessories')
  AND price BETWEEN 1000 AND 9000
  AND name LIKE '%e%'
ORDER BY price DESC;
```

Result:

```text
+----+---------------------+-------------+---------+
| id | name                | category    | price   |
+----+---------------------+-------------+---------+
|  1 | Mechanical Keyboard | peripherals | 8500.00 |
|  2 | Wireless Mouse      | peripherals | 2500.00 |
+----+---------------------+-------------+---------+
```

- `BETWEEN a AND b` includes both ends.
- In `LIKE`, `%` matches any run of characters and `_` exactly one. Escape them with a backslash: `LIKE '100\%'`.

<a id="order-limit-offset"></a>

### ORDER BY, LIMIT and OFFSET

<sub>[permalink](https://asimcreative.github.io/mysql-cheatsheet/#order-limit-offset)</sub>

Sort, then page through results.

```sql
SELECT id, name, price
FROM products
ORDER BY price DESC, id
LIMIT 2 OFFSET 1;
```

Result:

```text
+----+---------------------+---------+
| id | name                | price   |
+----+---------------------+---------+
|  1 | Mechanical Keyboard | 8500.00 |
|  4 | USB-C Hub           | 4200.00 |
+----+---------------------+---------+
```

- `LIMIT 1, 2` is the same as `LIMIT 2 OFFSET 1` (offset first in the comma form).
- Large offsets are slow because skipped rows are still read. For deep pages use keyset pagination: `WHERE id > :last_id ORDER BY id LIMIT 20`.
- Always add a unique column (like `id`) to `ORDER BY`, or rows with equal values may come back in any order.

<a id="null-handling"></a>

### NULL: IS NULL, COALESCE, IFNULL, \<=\>

<sub>[permalink](https://asimcreative.github.io/mysql-cheatsheet/#null-handling)</sub>

NULL means unknown, so `= NULL` never matches. Use the NULL-aware operators.

```sql
SELECT name,
       city,
       city IS NULL            AS no_city,
       COALESCE(city, 'n/a')   AS city_or_default,
       city <=> NULL           AS null_safe_equal
FROM customers
WHERE id IN (4, 5)
ORDER BY id;
```

Result:

```text
+-------------+-----------+---------+-----------------+-----------------+
| name        | city      | no_city | city_or_default | null_safe_equal |
+-------------+-----------+---------+-----------------+-----------------+
| Usman Tariq | Islamabad |       0 | Islamabad       |               0 |
| Hina Raza   | NULL      |       1 | n/a             |               1 |
+-------------+-----------+---------+-----------------+-----------------+
```

- `COALESCE()` takes any number of arguments and returns the first non-NULL one. `IFNULL(a, b)` takes exactly two.
- `<=>` is "NULL-safe equals": `NULL <=> NULL` is 1, `NULL = NULL` is NULL.

<a id="case-expression"></a>

### CASE and IF()

<sub>[permalink](https://asimcreative.github.io/mysql-cheatsheet/#case-expression)</sub>

Conditional values inside a query.

```sql
SELECT name,
       stock,
       CASE
         WHEN stock = 0 THEN 'out of stock'
         WHEN stock < 10 THEN 'low'
         ELSE 'ok'
       END AS stock_level,
       IF(price > 10000, 'premium', 'standard') AS tier
FROM products
ORDER BY id;
```

Result:

```text
+---------------------+-------+--------------+----------+
| name                | stock | stock_level  | tier     |
+---------------------+-------+--------------+----------+
| Mechanical Keyboard |    12 | ok           | standard |
| Wireless Mouse      |    40 | ok           | standard |
| 27in Monitor        |     5 | low          | premium  |
| USB-C Hub           |     0 | out of stock | standard |
| HDMI Cable          |    75 | ok           | standard |
+---------------------+-------+--------------+----------+
```

<a id="distinct"></a>

### DISTINCT

<sub>[permalink](https://asimcreative.github.io/mysql-cheatsheet/#distinct)</sub>

Remove duplicate rows from the result. Applies to the whole selected row.

```sql
SELECT DISTINCT city
FROM customers
WHERE city IS NOT NULL
ORDER BY city;

SELECT COUNT(DISTINCT city) AS cities FROM customers;
```

Result:

```text
+-----------+
| city      |
+-----------+
| Islamabad |
| Karachi   |
| Lahore    |
+-----------+
+--------+
| cities |
+--------+
|      3 |
+--------+
```

- `COUNT(DISTINCT col)` ignores NULLs.

<a id="string-functions"></a>

### String functions

<sub>[permalink](https://asimcreative.github.io/mysql-cheatsheet/#string-functions)</sub>

Concatenate, cut, pad, search and replace text.

```sql
SELECT CONCAT(name, ' <', email, '>')        AS contact,
       CONCAT_WS(', ', name, city)           AS name_city,
       UPPER(LEFT(name, 3))                  AS code,
       SUBSTRING_INDEX(email, '@', -1)       AS domain,
       LPAD(id, 5, '0')                      AS padded_id,
       REPLACE(email, 'example', 'mail')     AS replaced
FROM customers
WHERE id IN (1, 5)
ORDER BY id;
```

Result:

```text
+----------------------------------+---------------------+------+-------------+-----------+-----------------+
| contact                          | name_city           | code | domain      | padded_id | replaced        |
+----------------------------------+---------------------+------+-------------+-----------+-----------------+
| Ayesha Khan <ayesha@example.com> | Ayesha Khan, Lahore | AYE  | example.com | 00001     | ayesha@mail.com |
| Hina Raza <hina@example.com>     | Hina Raza           | HIN  | example.com | 00005     | hina@mail.com   |
+----------------------------------+---------------------+------+-------------+-----------+-----------------+
```

- `CONCAT()` returns NULL if any argument is NULL; `CONCAT_WS()` skips NULLs (see the second row).
- `LENGTH()` counts bytes, `CHAR_LENGTH()` counts characters.

<a id="date-functions"></a>

### Date and time functions

<sub>[permalink](https://asimcreative.github.io/mysql-cheatsheet/#date-functions)</sub>

Format, add, subtract and diff dates.

```sql
SELECT DATE_FORMAT('2026-12-16 18:05:00', '%d %b %Y, %h:%i %p') AS formatted,
       DATE_ADD('2026-12-16', INTERVAL 1 MONTH)                 AS plus_month,
       '2026-01-31' + INTERVAL 1 MONTH                           AS end_of_feb,
       DATEDIFF('2026-12-25', '2026-12-16')                      AS days_left,
       TIMESTAMPDIFF(HOUR, '2026-12-16 08:00', '2026-12-17 10:30') AS hours,
       LAST_DAY('2026-02-10')                                    AS last_day,
       DAYNAME('2026-12-16')                                     AS weekday;
```

Result:

```text
+-----------------------+------------+------------+-----------+-------+------------+-----------+
| formatted             | plus_month | end_of_feb | days_left | hours | last_day   | weekday   |
+-----------------------+------------+------------+-----------+-------+------------+-----------+
| 16 Dec 2026, 06:05 PM | 2027-01-16 | 2026-02-28 |         9 |    26 | 2026-02-28 | Wednesday |
+-----------------------+------------+------------+-----------+-------+------------+-----------+
```

- Adding a month to Jan 31 clamps to the last day of February.
- `NOW()` is the statement start time; `SYSDATE()` is the exact call time. `CURDATE()` is today's date.
- Filter on ranges, not functions: `created_at >= '2026-06-01' AND created_at < '2026-07-01'` can use an index, `MONTH(created_at) = 6` cannot.

<a id="regexp"></a>

### REGEXP\_LIKE, REGEXP\_REPLACE, REGEXP\_SUBSTR

<sub>MySQL 8.0.4+ · [permalink](https://asimcreative.github.io/mysql-cheatsheet/#regexp)</sub>

Regular expressions with the ICU library: match, replace and extract.

```sql
SELECT sku,
       REGEXP_LIKE(sku, '^[A-Z]{2}-0[0-9]$')   AS matches,
       REGEXP_REPLACE(sku, '[0-9]+', '#')      AS masked,
       REGEXP_SUBSTR(name, '[0-9]+')           AS first_number
FROM products
ORDER BY id;
```

Result:

```text
+-------+---------+--------+--------------+
| sku   | matches | masked | first_number |
+-------+---------+--------+--------------+
| KB-01 |       1 | KB-#   | NULL         |
| MS-02 |       1 | MS-#   | NULL         |
| MN-27 |       0 | MN-#   | 27           |
| HD-01 |       1 | HD-#   | NULL         |
| CB-03 |       1 | CB-#   | NULL         |
+-------+---------+--------+--------------+
```

- `col REGEXP 'pattern'` (or `RLIKE`) is the operator form of `REGEXP_LIKE()`.

<a id="union"></a>

### UNION and UNION ALL

<sub>[permalink](https://asimcreative.github.io/mysql-cheatsheet/#union)</sub>

Stack the results of two queries. `UNION` removes duplicates, `UNION ALL` keeps them and is faster.

```sql
SELECT city FROM customers WHERE city = 'Lahore'
UNION ALL
SELECT 'Lahore'
UNION
SELECT 'Karachi'
ORDER BY city;
```

Result:

```text
+---------+
| city    |
+---------+
| Karachi |
| Lahore  |
+---------+
```

- Each `SELECT` must return the same number of columns. Column names come from the first one.
- Mixing them: a `UNION` (distinct) removes duplicates from everything to its left.

<a id="intersect-except"></a>

### INTERSECT and EXCEPT

<sub>MySQL 8.0.31+ · [permalink](https://asimcreative.github.io/mysql-cheatsheet/#intersect-except)</sub>

Rows in both results, or rows in the first result but not the second.

```sql
-- Customers who have orders
SELECT id FROM customers
INTERSECT
SELECT customer_id FROM orders
ORDER BY id;

-- Customers without orders
SELECT id FROM customers
EXCEPT
SELECT customer_id FROM orders;
```

Result:

```text
+----+
| id |
+----+
|  1 |
|  2 |
|  3 |
|  4 |
+----+
+----+
| id |
+----+
|  5 |
+----+
```

- Before 8.0.31 use `IN`/`EXISTS` and `NOT EXISTS` (or a `LEFT JOIN ... IS NULL`).

<a id="cast-convert"></a>

### CAST and type conversion

<sub>[permalink](https://asimcreative.github.io/mysql-cheatsheet/#cast-convert)</sub>

Convert between strings, numbers, dates and JSON explicitly instead of relying on implicit rules.

```sql
SELECT CAST('42' AS UNSIGNED)          AS to_int,
       CAST(3.75 AS SIGNED)            AS rounded,
       CAST('2026-12-16' AS DATE)      AS to_date,
       CAST(19.5 AS CHAR)              AS to_string,
       CAST('{"a": 1}' AS JSON)        AS to_json,
       CONVERT('abc' USING utf8mb4)    AS converted;
```

Result:

```text
+--------+---------+------------+-----------+----------+-----------+
| to_int | rounded | to_date    | to_string | to_json  | converted |
+--------+---------+------------+-----------+----------+-----------+
|     42 |       4 | 2026-12-16 | 19.5      | {"a": 1} | abc       |
+--------+---------+------------+-----------+----------+-----------+
```

- Casting a decimal to `SIGNED` rounds it (3.75 becomes 4).

## Joins and subqueries

Inner, outer, self and anti joins, EXISTS, derived tables and LATERAL.

<a id="inner-join"></a>

### INNER JOIN

<sub>[permalink](https://asimcreative.github.io/mysql-cheatsheet/#inner-join)</sub>

Rows that have a match in both tables.

```sql
SELECT o.id AS order_id, c.name, o.status, o.total
FROM orders o
INNER JOIN customers c ON c.id = o.customer_id
WHERE o.status <> 'cancelled'
ORDER BY o.id
LIMIT 4;
```

Result:

```text
+----------+-------------+---------+----------+
| order_id | name        | status  | total    |
+----------+-------------+---------+----------+
|        1 | Ayesha Khan | paid    | 11000.00 |
|        2 | Ayesha Khan | shipped | 55000.00 |
|        3 | Bilal Ahmed | paid    |  3400.00 |
|        4 | Sara Malik  | pending |  8500.00 |
+----------+-------------+---------+----------+
```

- `JOIN` alone means `INNER JOIN`. Index the join columns (foreign keys are indexed automatically).

<a id="left-join"></a>

### LEFT JOIN

<sub>[permalink](https://asimcreative.github.io/mysql-cheatsheet/#left-join)</sub>

All rows from the left table, with NULLs where the right table has no match.

```sql
SELECT c.name, COUNT(o.id) AS orders
FROM customers c
LEFT JOIN orders o ON o.customer_id = c.id
GROUP BY c.id, c.name
ORDER BY c.id;
```

Result:

```text
+-------------+--------+
| name        | orders |
+-------------+--------+
| Ayesha Khan |      2 |
| Bilal Ahmed |      2 |
| Sara Malik  |      2 |
| Usman Tariq |      1 |
| Hina Raza   |      0 |
+-------------+--------+
```

- Count a column from the right table (`COUNT(o.id)`), not `COUNT(*)`, or customers without orders count as 1.
- A condition on the right table belongs in `ON`. Putting it in `WHERE` turns the LEFT JOIN back into an inner join.

<a id="left-join-filter-gotcha"></a>

### Filtering a LEFT JOIN: ON vs WHERE

<sub>[permalink](https://asimcreative.github.io/mysql-cheatsheet/#left-join-filter-gotcha)</sub>

Same condition, different place, different result.

```sql
-- Condition in ON: every customer kept, only paid orders joined
SELECT c.name, o.id AS paid_order
FROM customers c
LEFT JOIN orders o ON o.customer_id = c.id AND o.status = 'paid'
WHERE c.id IN (3, 4)
ORDER BY c.id;

-- Condition in WHERE: customers without a paid order disappear
SELECT c.name, o.id AS paid_order
FROM customers c
LEFT JOIN orders o ON o.customer_id = c.id
WHERE c.id IN (3, 4) AND o.status = 'paid'
ORDER BY c.id;
```

Result:

```text
+-------------+------------+
| name        | paid_order |
+-------------+------------+
| Sara Malik  |       NULL |
| Usman Tariq |          6 |
+-------------+------------+
+-------------+------------+
| name        | paid_order |
+-------------+------------+
| Usman Tariq |          6 |
+-------------+------------+
```

<a id="anti-join"></a>

### Rows without a match: NOT EXISTS / LEFT JOIN IS NULL

<sub>[permalink](https://asimcreative.github.io/mysql-cheatsheet/#anti-join)</sub>

Find customers who never ordered, products never sold, and so on.

```sql
SELECT c.id, c.name
FROM customers c
WHERE NOT EXISTS (SELECT 1 FROM orders o WHERE o.customer_id = c.id);

SELECT p.sku, p.name
FROM products p
LEFT JOIN order_items oi ON oi.product_id = p.id
WHERE oi.product_id IS NULL;
```

Result:

```text
+----+-----------+
| id | name      |
+----+-----------+
|  5 | Hina Raza |
+----+-----------+
```

- Avoid `NOT IN (subquery)` when the subquery can return NULL: it then matches nothing (see Common gotchas).

<a id="exists-semi-join"></a>

### EXISTS and IN subqueries

<sub>[permalink](https://asimcreative.github.io/mysql-cheatsheet/#exists-semi-join)</sub>

Keep rows that have at least one match, without duplicating them like a join would.

```sql
SELECT name
FROM customers c
WHERE EXISTS (
  SELECT 1 FROM orders o
  WHERE o.customer_id = c.id AND o.total > 50000
);

SELECT name FROM products
WHERE id IN (SELECT product_id FROM order_items WHERE qty > 1);
```

Result:

```text
+-------------+
| name        |
+-------------+
| Ayesha Khan |
| Usman Tariq |
+-------------+
+------------+
| name       |
+------------+
| HDMI Cable |
+------------+
```

<a id="self-join"></a>

### Self join

<sub>[permalink](https://asimcreative.github.io/mysql-cheatsheet/#self-join)</sub>

Join a table to itself, e.g. employees to their managers.

```sql
SELECT e.name AS employee, m.name AS manager
FROM employees e
LEFT JOIN employees m ON m.id = e.manager_id
ORDER BY e.id;
```

Result:

```text
+------------+------------+
| employee   | manager    |
+------------+------------+
| Zara (CEO) | NULL       |
| Imran      | Zara (CEO) |
| Fatima     | Imran      |
| Ali        | Imran      |
| Nadia      | Zara (CEO) |
| Kamran     | Nadia      |
| Mehwish    | Fatima     |
+------------+------------+
```

<a id="multi-join"></a>

### Joining several tables

<sub>[permalink](https://asimcreative.github.io/mysql-cheatsheet/#multi-join)</sub>

Chain joins to walk from orders to items to products.

```sql
SELECT o.id AS order_id, c.name AS customer, p.name AS product, oi.qty
FROM orders o
JOIN customers c    ON c.id = o.customer_id
JOIN order_items oi ON oi.order_id = o.id
JOIN products p     ON p.id = oi.product_id
WHERE o.id IN (1, 6)
ORDER BY o.id, p.id;
```

Result:

```text
+----------+-------------+---------------------+-----+
| order_id | customer    | product             | qty |
+----------+-------------+---------------------+-----+
|        1 | Ayesha Khan | Mechanical Keyboard |   1 |
|        1 | Ayesha Khan | Wireless Mouse      |   1 |
|        6 | Usman Tariq | 27in Monitor        |   1 |
|        6 | Usman Tariq | USB-C Hub           |   1 |
+----------+-------------+---------------------+-----+
```

<a id="cross-join"></a>

### CROSS JOIN

<sub>[permalink](https://asimcreative.github.io/mysql-cheatsheet/#cross-join)</sub>

Every combination of rows from both sides. Useful for building grids or calendars.

```sql
SELECT s.size, col.color
FROM (SELECT 'S' AS size UNION ALL SELECT 'M') s
CROSS JOIN (SELECT 'red' AS color UNION ALL SELECT 'blue') col
ORDER BY s.size DESC, col.color DESC;
```

Result:

```text
+------+-------+
| size | color |
+------+-------+
| S    | red   |
| S    | blue  |
| M    | red   |
| M    | blue  |
+------+-------+
```

<a id="full-outer-join"></a>

### FULL OUTER JOIN (emulated)

<sub>[permalink](https://asimcreative.github.io/mysql-cheatsheet/#full-outer-join)</sub>

MySQL has no FULL OUTER JOIN. Combine a LEFT and a RIGHT join with UNION.

```sql
CREATE TABLE a (id INT);
CREATE TABLE b (id INT);
INSERT INTO a VALUES (1), (2);
INSERT INTO b VALUES (2), (3);

SELECT a.id AS a_id, b.id AS b_id FROM a LEFT JOIN b ON b.id = a.id
UNION
SELECT a.id, b.id FROM a RIGHT JOIN b ON b.id = a.id
ORDER BY COALESCE(a_id, b_id);
```

Result:

```text
+------+------+
| a_id | b_id |
+------+------+
|    1 | NULL |
|    2 |    2 |
| NULL |    3 |
+------+------+
```

<a id="derived-table"></a>

### Derived tables (subquery in FROM)

<sub>[permalink](https://asimcreative.github.io/mysql-cheatsheet/#derived-table)</sub>

Aggregate first, then join or filter the aggregated result.

```sql
SELECT c.name, t.spent
FROM (
  SELECT customer_id, SUM(total) AS spent
  FROM orders
  WHERE status <> 'cancelled'
  GROUP BY customer_id
) AS t
JOIN customers c ON c.id = t.customer_id
ORDER BY t.spent DESC;
```

Result:

```text
+-------------+----------+
| name        | spent    |
+-------------+----------+
| Ayesha Khan | 66000.00 |
| Usman Tariq | 59200.00 |
| Sara Malik  |  8500.00 |
| Bilal Ahmed |  5200.00 |
+-------------+----------+
```

- Every derived table needs an alias. A CTE (`WITH`) is often easier to read.

<a id="lateral-join"></a>

### LATERAL derived tables

<sub>MySQL 8.0.14+ · [permalink](https://asimcreative.github.io/mysql-cheatsheet/#lateral-join)</sub>

A subquery in FROM that can reference columns of tables to its left, e.g. "latest order per customer".

```sql
SELECT c.name, last_order.id AS last_order_id, last_order.created_at
FROM customers c
JOIN LATERAL (
  SELECT o.id, o.created_at
  FROM orders o
  WHERE o.customer_id = c.id
  ORDER BY o.created_at DESC
  LIMIT 1
) AS last_order
ORDER BY c.id;
```

Result:

```text
+-------------+---------------+---------------------+
| name        | last_order_id | created_at          |
+-------------+---------------+---------------------+
| Ayesha Khan |             2 | 2026-06-15 14:20:00 |
| Bilal Ahmed |             7 | 2026-08-01 17:00:00 |
| Sara Malik  |             5 | 2026-07-03 09:00:00 |
| Usman Tariq |             6 | 2026-07-10 13:30:00 |
+-------------+---------------+---------------------+
```

<a id="correlated-subquery"></a>

### Correlated subquery in SELECT

<sub>[permalink](https://asimcreative.github.io/mysql-cheatsheet/#correlated-subquery)</sub>

A subquery that runs per outer row. Fine for small results; check EXPLAIN for big ones.

```sql
SELECT p.name,
       (SELECT COALESCE(SUM(oi.qty), 0)
        FROM order_items oi
        WHERE oi.product_id = p.id) AS units_sold
FROM products p
ORDER BY units_sold DESC, p.id;
```

Result:

```text
+---------------------+------------+
| name                | units_sold |
+---------------------+------------+
| Wireless Mouse      |          3 |
| HDMI Cable          |          3 |
| Mechanical Keyboard |          2 |
| 27in Monitor        |          2 |
| USB-C Hub           |          1 |
+---------------------+------------+
```

## Aggregation

GROUP BY, HAVING, conditional counts, GROUP\_CONCAT and ROLLUP.

<a id="aggregate-functions"></a>

### COUNT, SUM, AVG, MIN, MAX

<sub>[permalink](https://asimcreative.github.io/mysql-cheatsheet/#aggregate-functions)</sub>

Summaries over all rows, or per group with GROUP BY.

```sql
SELECT COUNT(*)            AS orders,
       COUNT(DISTINCT customer_id) AS customers,
       SUM(total)          AS revenue,
       ROUND(AVG(total), 2) AS avg_order,
       MIN(created_at)     AS first_order,
       MAX(total)          AS biggest
FROM orders
WHERE status <> 'cancelled';
```

Result:

```text
+--------+-----------+-----------+-----------+---------------------+----------+
| orders | customers | revenue   | avg_order | first_order         | biggest  |
+--------+-----------+-----------+-----------+---------------------+----------+
|      6 |         4 | 138900.00 |  23150.00 | 2026-06-01 10:00:00 | 59200.00 |
+--------+-----------+-----------+-----------+---------------------+----------+
```

- `COUNT(*)` counts rows; `COUNT(col)` counts non-NULL values of `col`.
- On zero rows `SUM()` returns NULL, not 0. Wrap it: `COALESCE(SUM(x), 0)`.

<a id="group-by-having"></a>

### GROUP BY and HAVING

<sub>[permalink](https://asimcreative.github.io/mysql-cheatsheet/#group-by-having)</sub>

`WHERE` filters rows before grouping, `HAVING` filters groups after aggregation.

```sql
SELECT customer_id,
       COUNT(*)   AS orders,
       SUM(total) AS spent
FROM orders
WHERE status <> 'cancelled'
GROUP BY customer_id
HAVING SUM(total) > 10000
ORDER BY spent DESC;
```

Result:

```text
+-------------+--------+----------+
| customer_id | orders | spent    |
+-------------+--------+----------+
|           1 |      2 | 66000.00 |
|           4 |      1 | 59200.00 |
+-------------+--------+----------+
```

- Since MySQL 8.0, `GROUP BY` no longer sorts implicitly. Add `ORDER BY` when order matters.

<a id="find-duplicates"></a>

### Find duplicate rows

<sub>[permalink](https://asimcreative.github.io/mysql-cheatsheet/#find-duplicates)</sub>

Group by the columns that should be unique and keep the groups with more than one row.

<details><summary>Setup used for this result</summary>

```sql
CREATE TABLE subscribers (
  id INT PRIMARY KEY AUTO_INCREMENT,
  email VARCHAR(100) NOT NULL,
  city VARCHAR(50) NOT NULL
);
INSERT INTO subscribers (email, city)
VALUES ('ali@example.com', 'Lahore'),
       ('sana@example.com', 'Karachi'),
       ('ali@example.com', 'Lahore'),
       ('omar@example.com', 'Multan'),
       ('ALI@example.com', 'Karachi');
```

</details>

```sql
-- subscribers(id, email, city)
SELECT email, COUNT(*) AS copies, GROUP_CONCAT(id ORDER BY id) AS ids
FROM subscribers
GROUP BY email
HAVING COUNT(*) > 1;
```

Result:

```text
+-----------------+--------+-------+
| email           | copies | ids   |
+-----------------+--------+-------+
| ali@example.com |      3 | 1,3,5 |
+-----------------+--------+-------+
```

- The comparison follows the column's collation. With the default `utf8mb4_0900_ai_ci`, `ali@example.com` and `ALI@example.com` count as the same value.
- For duplicates over several columns, list all of them in `GROUP BY`, for example `GROUP BY email, city`.
- To see the full rows, join the table back to this query on `email`.

<a id="conditional-aggregation"></a>

### Conditional counts and pivots

<sub>[permalink](https://asimcreative.github.io/mysql-cheatsheet/#conditional-aggregation)</sub>

Count or sum only matching rows inside one query, turning rows into columns.

```sql
SELECT DATE_FORMAT(created_at, '%Y-%m') AS month,
       COUNT(*)                          AS orders,
       SUM(status = 'paid')              AS paid,
       SUM(status = 'shipped')           AS shipped,
       SUM(CASE WHEN status = 'cancelled' THEN total ELSE 0 END) AS cancelled_value
FROM orders
GROUP BY month
ORDER BY month;
```

Result:

```text
+---------+--------+------+---------+-----------------+
| month   | orders | paid | shipped | cancelled_value |
+---------+--------+------+---------+-----------------+
| 2026-06 |      3 |    2 |       1 |            0.00 |
| 2026-07 |      3 |    1 |       0 |         2500.00 |
| 2026-08 |      1 |    0 |       1 |            0.00 |
+---------+--------+------+---------+-----------------+
```

- A comparison is 1 or 0 in MySQL, so `SUM(condition)` counts matches. `COUNT(CASE WHEN ... THEN 1 END)` is the portable form.

<a id="group-concat"></a>

### GROUP\_CONCAT

<sub>[permalink](https://asimcreative.github.io/mysql-cheatsheet/#group-concat)</sub>

Join the values of each group into one string.

```sql
SELECT city,
       GROUP_CONCAT(name ORDER BY name SEPARATOR ', ') AS customers
FROM customers
WHERE city IS NOT NULL
GROUP BY city
ORDER BY city;
```

Result:

```text
+-----------+-------------------------+
| city      | customers               |
+-----------+-------------------------+
| Islamabad | Usman Tariq             |
| Karachi   | Bilal Ahmed             |
| Lahore    | Ayesha Khan, Sara Malik |
+-----------+-------------------------+
```

- Results are cut at `group_concat_max_len` (1024 bytes by default) with only a warning. Raise it with `SET SESSION group_concat_max_len = 1000000;`.
- For JSON output use `JSON_ARRAYAGG()`.

<a id="with-rollup"></a>

### WITH ROLLUP subtotals

<sub>[permalink](https://asimcreative.github.io/mysql-cheatsheet/#with-rollup)</sub>

Add subtotal and grand total rows. `GROUPING()` tells you which rows are totals.

```sql
SELECT IF(GROUPING(category), 'ALL', category) AS category_label,
       SUM(stock) AS units
FROM products
GROUP BY category WITH ROLLUP;
```

Result:

```text
+----------------+-------+
| category_label | units |
+----------------+-------+
| accessories    |    75 |
| displays       |     5 |
| peripherals    |    52 |
| ALL            |   132 |
+----------------+-------+
```

- `GROUPING()` is available since 8.0.1. Since 8.0.12 you can also `ORDER BY` a rollup query.

<a id="only-full-group-by"></a>

### ONLY\_FULL\_GROUP\_BY and ANY\_VALUE()

<sub>[permalink](https://asimcreative.github.io/mysql-cheatsheet/#only-full-group-by)</sub>

Every selected column must be grouped or aggregated. `ANY_VALUE()` says "any row's value is fine".

```sql
SELECT customer_id, status, COUNT(*) FROM orders GROUP BY customer_id;

SELECT customer_id, ANY_VALUE(status) AS some_status, COUNT(*) AS orders
FROM orders
GROUP BY customer_id
ORDER BY customer_id
LIMIT 2;
```

Result:

```text
ERROR 1055 (42000): Expression #2 of SELECT list is not in GROUP BY clause and contains nonaggregated column 'cheatsheet_verify.orders.status' which is not functionally dependent on columns in GROUP BY clause; this is incompatible with sql_mode=only_full_group_by
+-------------+-------------+--------+
| customer_id | some_status | orders |
+-------------+-------------+--------+
|           1 | paid        |      2 |
|           2 | paid        |      2 |
+-------------+-------------+--------+
```

- `ONLY_FULL_GROUP_BY` is in the default `sql_mode` since 5.7. Fix the query rather than removing the mode.
- Columns that are functionally dependent on the GROUP BY key (e.g. `c.name` when grouping by the primary key `c.id`) are allowed.

## Window functions

Ranking, running totals, LAG/LEAD and top-N per group without self joins (MySQL 8.0+).

<a id="row-number-rank"></a>

### ROW\_NUMBER, RANK, DENSE\_RANK

<sub>MySQL 8.0+ · [permalink](https://asimcreative.github.io/mysql-cheatsheet/#row-number-rank)</sub>

Number rows within an ordering. They differ only in how ties are handled.

```sql
SELECT name,
       salary,
       ROW_NUMBER() OVER (ORDER BY salary DESC, id) AS row_num,
       RANK()       OVER w AS rnk,
       DENSE_RANK() OVER w AS dense
FROM employees
WINDOW w AS (ORDER BY salary DESC)
ORDER BY salary DESC, id;
```

Result:

```text
+------------+-----------+---------+-----+-------+
| name       | salary    | row_num | rnk | dense |
+------------+-----------+---------+-----+-------+
| Zara (CEO) | 900000.00 |       1 |   1 |     1 |
| Imran      | 450000.00 |       2 |   2 |     2 |
| Fatima     | 320000.00 |       3 |   3 |     3 |
| Ali        | 320000.00 |       4 |   3 |     3 |
| Nadia      | 280000.00 |       5 |   5 |     4 |
| Mehwish    | 250000.00 |       6 |   6 |     5 |
| Kamran     | 210000.00 |       7 |   7 |     6 |
+------------+-----------+---------+-----+-------+
```

- Ties (Fatima and Ali): `ROW_NUMBER` still gives distinct numbers, `RANK` repeats then skips (3, 3, 5), `DENSE_RANK` repeats without gaps (3, 3, 4).
- Give `ROW_NUMBER()` a unique tie-breaker (`id` here), or tied rows may be numbered in any order.
- A named `WINDOW` clause avoids repeating the same `OVER (...)` definition.
- `RANK` became a reserved word in 8.0.2: quote it with backticks if you use it as a column name.

<a id="partition-by"></a>

### PARTITION BY: per-group calculations

<sub>MySQL 8.0+ · [permalink](https://asimcreative.github.io/mysql-cheatsheet/#partition-by)</sub>

Restart the window for each group while keeping every row (unlike GROUP BY).

```sql
SELECT department,
       name,
       salary,
       RANK() OVER (PARTITION BY department ORDER BY salary DESC) AS dept_rank,
       ROUND(AVG(salary) OVER (PARTITION BY department), 0)    AS dept_avg
FROM employees
ORDER BY department, dept_rank, name;
```

Result:

```text
+-------------+------------+-----------+-----------+----------+
| department  | name       | salary    | dept_rank | dept_avg |
+-------------+------------+-----------+-----------+----------+
| engineering | Imran      | 450000.00 |         1 |   335000 |
| engineering | Ali        | 320000.00 |         2 |   335000 |
| engineering | Fatima     | 320000.00 |         2 |   335000 |
| engineering | Mehwish    | 250000.00 |         4 |   335000 |
| management  | Zara (CEO) | 900000.00 |         1 |   900000 |
| sales       | Nadia      | 280000.00 |         1 |   245000 |
| sales       | Kamran     | 210000.00 |         2 |   245000 |
+-------------+------------+-----------+-----------+----------+
```

<a id="top-n-per-group"></a>

### Top N per group

<sub>MySQL 8.0+ · [permalink](https://asimcreative.github.io/mysql-cheatsheet/#top-n-per-group)</sub>

Rank inside each group in a CTE, then keep the first N ranks.

```sql
WITH ranked AS (
  SELECT department, name, salary,
         ROW_NUMBER() OVER (PARTITION BY department ORDER BY salary DESC, id) AS rn
  FROM employees
)
SELECT department, name, salary
FROM ranked
WHERE rn <= 2
ORDER BY department, rn;
```

Result:

```text
+-------------+------------+-----------+
| department  | name       | salary    |
+-------------+------------+-----------+
| engineering | Imran      | 450000.00 |
| engineering | Fatima     | 320000.00 |
| management  | Zara (CEO) | 900000.00 |
| sales       | Nadia      | 280000.00 |
| sales       | Kamran     | 210000.00 |
+-------------+------------+-----------+
```

- Window functions cannot appear in `WHERE`; filter in an outer query or CTE like this.

<a id="running-total"></a>

### Running totals and moving averages

<sub>MySQL 8.0+ · [permalink](https://asimcreative.github.io/mysql-cheatsheet/#running-total)</sub>

Aggregate over a sliding frame of rows ordered by date.

```sql
SELECT id,
       DATE(created_at) AS day,
       total,
       SUM(total) OVER (ORDER BY created_at) AS running_total,
       ROUND(AVG(total) OVER (ORDER BY created_at ROWS BETWEEN 2 PRECEDING AND CURRENT ROW), 2) AS moving_avg_3
FROM orders
WHERE status <> 'cancelled'
ORDER BY created_at;
```

Result:

```text
+----+------------+----------+---------------+--------------+
| id | day        | total    | running_total | moving_avg_3 |
+----+------------+----------+---------------+--------------+
|  1 | 2026-06-01 | 11000.00 |      11000.00 |     11000.00 |
|  2 | 2026-06-15 | 55000.00 |      66000.00 |     33000.00 |
|  3 | 2026-06-20 |  3400.00 |      69400.00 |     23133.33 |
|  4 | 2026-07-02 |  8500.00 |      77900.00 |     22300.00 |
|  6 | 2026-07-10 | 59200.00 |     137100.00 |     23700.00 |
|  7 | 2026-08-01 |  1800.00 |     138900.00 |     23166.67 |
+----+------------+----------+---------------+--------------+
```

- With `ORDER BY` and no frame, the default frame is `RANGE BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW`: rows with the same sort value are added together.

<a id="lag-lead"></a>

### LAG and LEAD

<sub>MySQL 8.0+ · [permalink](https://asimcreative.github.io/mysql-cheatsheet/#lag-lead)</sub>

Read a value from the previous or next row, e.g. to compute differences.

```sql
SELECT id,
       DATE(created_at) AS day,
       total,
       LAG(total) OVER (ORDER BY created_at)          AS prev_total,
       total - LAG(total, 1, 0) OVER (ORDER BY created_at) AS change_from_prev,
       LEAD(DATE(created_at)) OVER (ORDER BY created_at) AS next_day
FROM orders
WHERE customer_id IN (1, 2)
ORDER BY created_at;
```

Result:

```text
+----+------------+----------+------------+------------------+------------+
| id | day        | total    | prev_total | change_from_prev | next_day   |
+----+------------+----------+------------+------------------+------------+
|  1 | 2026-06-01 | 11000.00 |       NULL |         11000.00 | 2026-06-15 |
|  2 | 2026-06-15 | 55000.00 |   11000.00 |         44000.00 | 2026-06-20 |
|  3 | 2026-06-20 |  3400.00 |   55000.00 |        -51600.00 | 2026-08-01 |
|  7 | 2026-08-01 |  1800.00 |    3400.00 |         -1600.00 | NULL       |
+----+------------+----------+------------+------------------+------------+
```

- `LAG(expr, offset, default)`: the default replaces NULL when there is no previous row.

<a id="first-last-value-ntile"></a>

### FIRST\_VALUE, NTILE, PERCENT\_RANK

<sub>MySQL 8.0+ · [permalink](https://asimcreative.github.io/mysql-cheatsheet/#first-last-value-ntile)</sub>

Compare each row with the best in its group, split rows into buckets, or get a percentile.

```sql
SELECT name,
       salary,
       FIRST_VALUE(name) OVER (ORDER BY salary DESC) AS top_earner,
       NTILE(3)          OVER (ORDER BY salary DESC, id) AS bucket,
       ROUND(PERCENT_RANK() OVER (ORDER BY salary), 2) AS pct_rank
FROM employees
ORDER BY salary DESC, id;
```

Result:

```text
+------------+-----------+------------+--------+----------+
| name       | salary    | top_earner | bucket | pct_rank |
+------------+-----------+------------+--------+----------+
| Zara (CEO) | 900000.00 | Zara (CEO) |      1 |        1 |
| Imran      | 450000.00 | Zara (CEO) |      1 |     0.83 |
| Fatima     | 320000.00 | Zara (CEO) |      1 |      0.5 |
| Ali        | 320000.00 | Zara (CEO) |      2 |      0.5 |
| Nadia      | 280000.00 | Zara (CEO) |      2 |     0.33 |
| Mehwish    | 250000.00 | Zara (CEO) |      3 |     0.17 |
| Kamran     | 210000.00 | Zara (CEO) |      3 |        0 |
+------------+-----------+------------+--------+----------+
```

- For `LAST_VALUE()` set the frame to `ROWS BETWEEN UNBOUNDED PRECEDING AND UNBOUNDED FOLLOWING`, otherwise the frame ends at the current row.

<a id="share-of-total"></a>

### Share of total with an empty OVER()

<sub>MySQL 8.0+ · [permalink](https://asimcreative.github.io/mysql-cheatsheet/#share-of-total)</sub>

`OVER ()` makes the whole result one window, so each row can be compared with the grand total.

```sql
SELECT category,
       SUM(price * stock) AS stock_value,
       ROUND(100 * SUM(price * stock) / SUM(SUM(price * stock)) OVER (), 1) AS pct
FROM products
GROUP BY category
ORDER BY stock_value DESC;
```

Result:

```text
+-------------+-------------+------+
| category    | stock_value | pct  |
+-------------+-------------+------+
| displays    |   275000.00 | 50.5 |
| peripherals |   202000.00 | 37.1 |
| accessories |    67500.00 | 12.4 |
+-------------+-------------+------+
```

- Window functions run after `GROUP BY`, so an aggregate can be wrapped in a window function, as in `SUM(SUM(x)) OVER ()`.

## CTEs

Common table expressions with WITH, including recursive queries for series and trees (MySQL 8.0+).

<a id="cte-basic"></a>

### WITH: common table expressions

<sub>MySQL 8.0+ · [permalink](https://asimcreative.github.io/mysql-cheatsheet/#cte-basic)</sub>

Name a subquery and use it like a table in the main query. Several CTEs can build on each other.

```sql
WITH paid AS (
  SELECT customer_id, total
  FROM orders
  WHERE status IN ('paid', 'shipped')
),
per_customer AS (
  SELECT customer_id, SUM(total) AS spent, COUNT(*) AS orders
  FROM paid
  GROUP BY customer_id
)
SELECT c.name, p.orders, p.spent
FROM per_customer p
JOIN customers c ON c.id = p.customer_id
ORDER BY p.spent DESC;
```

Result:

```text
+-------------+--------+----------+
| name        | orders | spent    |
+-------------+--------+----------+
| Ayesha Khan |      2 | 66000.00 |
| Usman Tariq |      1 | 59200.00 |
| Bilal Ahmed |      2 |  5200.00 |
+-------------+--------+----------+
```

- A CTE can be referenced several times in the same statement, which a derived table cannot.

<a id="recursive-numbers"></a>

### Recursive CTE: number series

<sub>MySQL 8.0+ · [permalink](https://asimcreative.github.io/mysql-cheatsheet/#recursive-numbers)</sub>

Generate rows from nothing: an anchor row plus a recursive step until a condition stops it.

```sql
WITH RECURSIVE seq (n) AS (
  SELECT 1
  UNION ALL
  SELECT n + 1 FROM seq WHERE n < 5
)
SELECT n, n * n AS square FROM seq;
```

Result:

```text
+------+--------+
| n    | square |
+------+--------+
|    1 |      1 |
|    2 |      4 |
|    3 |      9 |
|    4 |     16 |
|    5 |     25 |
+------+--------+
```

- Recursion stops at `cte_max_recursion_depth` (default 1000) with error 3636. Raise it per session for bigger series.

<a id="recursive-dates"></a>

### Recursive CTE: fill date gaps

<sub>MySQL 8.0+ · [permalink](https://asimcreative.github.io/mysql-cheatsheet/#recursive-dates)</sub>

Build a calendar and LEFT JOIN the data to it so days without rows show up as zero.

```sql
WITH RECURSIVE days (d) AS (
  SELECT DATE '2026-07-01'
  UNION ALL
  SELECT d + INTERVAL 1 DAY FROM days WHERE d < '2026-07-05'
)
SELECT days.d AS day, COUNT(o.id) AS orders
FROM days
LEFT JOIN orders o ON DATE(o.created_at) = days.d
GROUP BY days.d
ORDER BY days.d;
```

Result:

```text
+------------+--------+
| day        | orders |
+------------+--------+
| 2026-07-01 |      0 |
| 2026-07-02 |      1 |
| 2026-07-03 |      1 |
| 2026-07-04 |      0 |
| 2026-07-05 |      0 |
+------------+--------+
```

<a id="recursive-tree"></a>

### Recursive CTE: walk a hierarchy

<sub>MySQL 8.0+ · [permalink](https://asimcreative.github.io/mysql-cheatsheet/#recursive-tree)</sub>

Traverse a parent/child table (org chart, categories, comments) with depth and path.

```sql
WITH RECURSIVE org AS (
  SELECT id, name, manager_id, 0 AS depth, CAST(name AS CHAR(200)) AS path
  FROM employees
  WHERE manager_id IS NULL
  UNION ALL
  SELECT e.id, e.name, e.manager_id, org.depth + 1, CONCAT(org.path, ' > ', e.name)
  FROM employees e
  JOIN org ON e.manager_id = org.id
)
SELECT CONCAT(REPEAT('  ', depth), name) AS tree, depth, path
FROM org
ORDER BY path;
```

Result:

```text
+---------------+-------+---------------------------------------+
| tree          | depth | path                                  |
+---------------+-------+---------------------------------------+
| Zara (CEO)    |     0 | Zara (CEO)                            |
|   Imran       |     1 | Zara (CEO) > Imran                    |
|     Ali       |     2 | Zara (CEO) > Imran > Ali              |
|     Fatima    |     2 | Zara (CEO) > Imran > Fatima           |
|       Mehwish |     3 | Zara (CEO) > Imran > Fatima > Mehwish |
|   Nadia       |     1 | Zara (CEO) > Nadia                    |
|     Kamran    |     2 | Zara (CEO) > Nadia > Kamran           |
+---------------+-------+---------------------------------------+
```

- Cast the anchor column wide enough (`CAST(... AS CHAR(200))`): the column type comes from the anchor, and longer recursive values would be cut off or fail in strict mode.

<a id="recursive-ancestors"></a>

### Recursive CTE: all ancestors of a node

<sub>MySQL 8.0+ · [permalink](https://asimcreative.github.io/mysql-cheatsheet/#recursive-ancestors)</sub>

Walk upwards from one row to the root, e.g. breadcrumbs for a category.

```sql
WITH RECURSIVE chain AS (
  SELECT id, name, manager_id FROM employees WHERE id = 7
  UNION ALL
  SELECT e.id, e.name, e.manager_id
  FROM employees e
  JOIN chain ON e.id = chain.manager_id
)
SELECT GROUP_CONCAT(name ORDER BY id SEPARATOR ' < ') AS reports_to_chain
FROM chain;
```

Result:

```text
+---------------------------------------+
| reports_to_chain                      |
+---------------------------------------+
| Zara (CEO) < Imran < Fatima < Mehwish |
+---------------------------------------+
```

<a id="cte-in-update-delete"></a>

### CTEs with UPDATE and DELETE

<sub>MySQL 8.0+ · [permalink](https://asimcreative.github.io/mysql-cheatsheet/#cte-in-update-delete)</sub>

A WITH clause can feed a multi-table UPDATE or DELETE.

```sql
WITH sold AS (
  SELECT product_id, SUM(qty) AS units
  FROM order_items
  GROUP BY product_id
)
UPDATE products p
JOIN sold s ON s.product_id = p.id
SET p.stock = GREATEST(p.stock - s.units, 0);

SELECT sku, stock FROM products ORDER BY id;
```

Result:

```text
+-------+-------+
| sku   | stock |
+-------+-------+
| KB-01 |    10 |
| MS-02 |    37 |
| MN-27 |     3 |
| HD-01 |     0 |
| CB-03 |    72 |
+-------+-------+
```

## JSON

The JSON column type, path operators, JSON\_TABLE and indexing JSON values.

<a id="json-extract-operators"></a>

### Read JSON: -\>, -\>\> and JSON\_EXTRACT

<sub>[permalink](https://asimcreative.github.io/mysql-cheatsheet/#json-extract-operators)</sub>

`->` returns JSON (strings keep their quotes), `->>` returns unquoted text.

```sql
SELECT sku,
       attributes->'$.color'           AS color_json,
       attributes->>'$.color'          AS color,
       attributes->>'$.ports[0]'       AS first_port,
       JSON_EXTRACT(attributes, '$.dpi') AS dpi
FROM products
WHERE attributes IS NOT NULL
ORDER BY id;
```

Result:

```text
+-------+------------+-------+------------+------+
| sku   | color_json | color | first_port | dpi  |
+-------+------------+-------+------------+------+
| KB-01 | "black"    | black | NULL       | NULL |
| MS-02 | "white"    | white | NULL       | 1600 |
| MN-27 | NULL       | NULL  | HDMI       | NULL |
| CB-03 | NULL       | NULL  | NULL       | NULL |
+-------+------------+-------+------------+------+
```

- `col->>'$.path'` is shorthand for `JSON_UNQUOTE(JSON_EXTRACT(col, '$.path'))`.
- Paths: `$.key`, `$.list[0]`, `$.list[last]`, `$."key with spaces"`, `$**.key` (any depth).

<a id="json-filter"></a>

### Filter on JSON values

<sub>[permalink](https://asimcreative.github.io/mysql-cheatsheet/#json-filter)</sub>

Compare extracted values in WHERE. Unquote strings, and mind the JSON boolean type.

```sql
SELECT sku, name
FROM products
WHERE attributes->>'$.color' = 'white'
   OR attributes->'$.wireless' = TRUE;

SELECT sku FROM products WHERE JSON_CONTAINS(attributes->'$.ports', '"HDMI"');
```

Result:

```text
+-------+----------------+
| sku   | name           |
+-------+----------------+
| MS-02 | Wireless Mouse |
+-------+----------------+
+-------+
| sku   |
+-------+
| MN-27 |
+-------+
```

- `JSON_CONTAINS()` needs a JSON value as the candidate: `'"HDMI"'` (a JSON string), not `'HDMI'`.

<a id="json-build"></a>

### Build JSON: JSON\_OBJECT, JSON\_ARRAY, JSON\_ARRAYAGG

<sub>[permalink](https://asimcreative.github.io/mysql-cheatsheet/#json-build)</sub>

Return API-ready JSON straight from SQL.

```sql
SELECT JSON_OBJECT(
         'id', c.id,
         'name', c.name,
         'orders', JSON_ARRAYAGG(JSON_OBJECT('id', o.id, 'total', o.total))
       ) AS customer
FROM customers c
JOIN orders o ON o.customer_id = c.id
WHERE c.id = 1
GROUP BY c.id, c.name;
```

Result:

```text
+----------------------------------------------------------------------------------------------------------+
| customer                                                                                                 |
+----------------------------------------------------------------------------------------------------------+
| {"id": 1, "name": "Ayesha Khan", "orders": [{"id": 1, "total": 11000.00}, {"id": 2, "total": 55000.00}]} |
+----------------------------------------------------------------------------------------------------------+
```

- `JSON_OBJECTAGG(key, value)` builds one object from rows. The order of elements in `JSON_ARRAYAGG()` is not guaranteed.

<a id="json-modify"></a>

### Modify JSON: JSON\_SET, JSON\_REPLACE, JSON\_REMOVE

<sub>[permalink](https://asimcreative.github.io/mysql-cheatsheet/#json-modify)</sub>

Change parts of a JSON document in place without rewriting it in application code.

```sql
UPDATE products
SET attributes = JSON_SET(attributes, '$.color', 'grey', '$.warranty_years', 2)
WHERE sku = 'KB-01';

UPDATE products
SET attributes = JSON_REMOVE(attributes, '$.switches')
WHERE sku = 'KB-01';

SELECT attributes FROM products WHERE sku = 'KB-01';
```

Result:

```text
+-----------------------------------------------------------+
| attributes                                                |
+-----------------------------------------------------------+
| {"color": "grey", "wireless": false, "warranty_years": 2} |
+-----------------------------------------------------------+
```

- `JSON_SET` inserts or replaces, `JSON_INSERT` only adds missing keys, `JSON_REPLACE` only changes existing keys.
- `JSON_ARRAY_APPEND(doc, '$.ports', 'USB')` adds to an array.

<a id="json-member-of"></a>

### MEMBER OF and JSON\_OVERLAPS

<sub>MySQL 8.0.17+ · [permalink](https://asimcreative.github.io/mysql-cheatsheet/#json-member-of)</sub>

Test whether a value is in a JSON array, or two arrays share an element.

```sql
SELECT 'DP' MEMBER OF (attributes->'$.ports')          AS has_dp,
       JSON_OVERLAPS(attributes->'$.ports', '["VGA", "HDMI"]') AS any_match
FROM products
WHERE sku = 'MN-27';
```

Result:

```text
+--------+-----------+
| has_dp | any_match |
+--------+-----------+
|      1 |         1 |
+--------+-----------+
```

- Both can use a multi-valued index (see Indexes and EXPLAIN).

<a id="json-table"></a>

### JSON\_TABLE: turn JSON into rows

<sub>MySQL 8.0.4+ · [permalink](https://asimcreative.github.io/mysql-cheatsheet/#json-table)</sub>

Expand a JSON array into a relational table you can join, filter and aggregate.

```sql
SELECT p.sku, jt.port
FROM products p,
     JSON_TABLE(
       p.attributes,
       '$.ports[*]' COLUMNS (port VARCHAR(10) PATH '$')
     ) AS jt
ORDER BY p.sku, jt.port;

SELECT *
FROM JSON_TABLE(
  '[{"sku": "A1", "qty": 2}, {"sku": "B2", "qty": 5}]',
  '$[*]' COLUMNS (
    row_no FOR ORDINALITY,
    sku VARCHAR(10) PATH '$.sku',
    qty INT PATH '$.qty'
  )
) AS items;
```

Result:

```text
+-------+------+
| sku   | port |
+-------+------+
| MN-27 | DP   |
| MN-27 | HDMI |
+-------+------+
+--------+------+------+
| row_no | sku  | qty  |
+--------+------+------+
|      1 | A1   |    2 |
|      2 | B2   |    5 |
+--------+------+------+
```

<a id="json-validation"></a>

### JSON\_VALID, JSON\_TYPE, JSON\_SCHEMA\_VALID

<sub>[permalink](https://asimcreative.github.io/mysql-cheatsheet/#json-validation)</sub>

Validate documents and inspect value types.

```sql
SELECT JSON_VALID('{"a": 1}')                    AS valid,
       JSON_VALID('{a: 1}')                      AS invalid,
       JSON_TYPE('[1, 2]')                       AS type_of,
       JSON_SCHEMA_VALID('{"type": "object", "required": ["id"]}', '{"id": 7}') AS schema_ok;
```

Result:

```text
+-------+---------+---------+-----------+
| valid | invalid | type_of | schema_ok |
+-------+---------+---------+-----------+
|     1 |       0 | ARRAY   |         1 |
+-------+---------+---------+-----------+
```

- A `JSON` column already rejects invalid JSON on insert. `JSON_SCHEMA_VALID()` (8.0.17+) can back a `CHECK` constraint.

<a id="json-pretty-keys"></a>

### JSON\_PRETTY, JSON\_KEYS, JSON\_LENGTH

<sub>[permalink](https://asimcreative.github.io/mysql-cheatsheet/#json-pretty-keys)</sub>

Explore unknown JSON: list keys, count elements, print it readably.

```sql
SELECT JSON_KEYS(attributes)              AS json_keys,
       JSON_LENGTH(attributes->'$.ports') AS ports
FROM products WHERE sku = 'MN-27';

SELECT JSON_PRETTY(attributes) AS pretty FROM products WHERE sku = 'MN-27'\G
```

Result:

```text
+----------------------------+-------+
| json_keys                  | ports |
+----------------------------+-------+
| ["size", "panel", "ports"] |     2 |
+----------------------------+-------+
*************************** 1. row ***************************
pretty: {
  "size": 27,
  "panel": "IPS",
  "ports": [
    "HDMI",
    "DP"
  ]
}
```

## Indexes and EXPLAIN

Composite and covering indexes, the leftmost prefix rule and reading EXPLAIN output.

<a id="create-index"></a>

### Create, list and drop indexes

<sub>[permalink](https://asimcreative.github.io/mysql-cheatsheet/#create-index)</sub>

Add indexes for columns you filter, join or sort on. List them from information\_schema.

```sql
CREATE INDEX idx_customers_city ON customers (city);
ALTER TABLE products ADD UNIQUE INDEX uq_products_name (name);
CREATE INDEX idx_customers_email_prefix ON customers (email(10));

SELECT index_name, seq_in_index, column_name, sub_part, non_unique
FROM information_schema.statistics
WHERE table_schema = DATABASE() AND table_name = 'customers'
ORDER BY index_name, seq_in_index;

DROP INDEX idx_customers_email_prefix ON customers;
```

Result:

```text
+----------------------------+--------------+-------------+----------+------------+
| INDEX_NAME                 | SEQ_IN_INDEX | COLUMN_NAME | SUB_PART | NON_UNIQUE |
+----------------------------+--------------+-------------+----------+------------+
| email                      |            1 | email       |     NULL |          0 |
| idx_customers_city         |            1 | city        |     NULL |          1 |
| idx_customers_email_prefix |            1 | email       |       10 |          1 |
| PRIMARY                    |            1 | id          |     NULL |          0 |
+----------------------------+--------------+-------------+----------+------------+
```

- Primary keys, unique keys and foreign keys already have indexes. Do not add duplicates.
- A prefix index (`email(10)`) is smaller but cannot cover a query or enforce full-value uniqueness.
- `SHOW INDEX FROM customers;` gives the same information plus cardinality estimates.

<a id="explain-basics"></a>

### Reading EXPLAIN

<sub>[permalink](https://asimcreative.github.io/mysql-cheatsheet/#explain-basics)</sub>

Ask MySQL how it will run a query. Check `type`, `key`, `rows` and `Extra` first.

<details><summary>Setup used for this result</summary>

```sql
SET SESSION cte_max_recursion_depth = 5000;
CREATE TABLE events (
  id         INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  user_id    INT UNSIGNED NOT NULL,
  type       VARCHAR(20)  NOT NULL,
  created_at DATETIME     NOT NULL
);
INSERT INTO events (user_id, type, created_at)
WITH RECURSIVE n (i) AS (SELECT 1 UNION ALL SELECT i + 1 FROM n WHERE i < 2000)
SELECT i % 200, ELT(1 + i % 4, 'view', 'click', 'signup', 'purchase'), '2026-01-01' + INTERVAL i MINUTE
FROM n;
ANALYZE TABLE events;
```

</details>

```sql
CREATE INDEX idx_events_user_type ON events (user_id, type);

EXPLAIN SELECT id, created_at
FROM events
WHERE user_id = 42 AND type = 'signup'\G
```

Result:

```text
*************************** 1. row ***************************
           id: 1
  select_type: SIMPLE
        table: events
   partitions: NULL
         type: ref
possible_keys: idx_events_user_type
          key: idx_events_user_type
      key_len: 86
          ref: const,const
         rows: 10
     filtered: 100.00
        Extra: NULL
```

- `type` from best to worst: `const`/`eq_ref` (one row), `ref` (index lookup), `range`, `index` (full index scan), `ALL` (full table scan).
- `key` is the index chosen; `key_len` shows how much of it is used (here 4 bytes of INT plus 82 of VARCHAR(20) utf8mb4: both columns).
- `rows` is the estimated rows to examine. `Extra: Using filesort` or `Using temporary` hint at extra work.

<a id="composite-index-leftmost"></a>

### Composite indexes and the leftmost prefix rule

<sub>[permalink](https://asimcreative.github.io/mysql-cheatsheet/#composite-index-leftmost)</sub>

An index on `(a, b)` helps queries on `a` and on `a AND b`, but not on `b` alone.

<details><summary>Setup used for this result</summary>

```sql
SET SESSION cte_max_recursion_depth = 5000;
CREATE TABLE events (
  id         INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  user_id    INT UNSIGNED NOT NULL,
  type       VARCHAR(20)  NOT NULL,
  created_at DATETIME     NOT NULL
);
INSERT INTO events (user_id, type, created_at)
WITH RECURSIVE n (i) AS (SELECT 1 UNION ALL SELECT i + 1 FROM n WHERE i < 2000)
SELECT i % 200, ELT(1 + i % 4, 'view', 'click', 'signup', 'purchase'), '2026-01-01' + INTERVAL i MINUTE
FROM n;
ANALYZE TABLE events;
```

</details>

```sql
CREATE INDEX idx_events_user_type ON events (user_id, type);

EXPLAIN SELECT * FROM events WHERE user_id = 42;      -- uses the index
EXPLAIN SELECT * FROM events WHERE type = 'click';    -- cannot: type is not leftmost
```

Result:

```text
+----+-------------+--------+------------+------+----------------------+----------------------+---------+-------+------+----------+-------+
| id | select_type | table  | partitions | type | possible_keys        | key                  | key_len | ref   | rows | filtered | Extra |
+----+-------------+--------+------------+------+----------------------+----------------------+---------+-------+------+----------+-------+
|  1 | SIMPLE      | events | NULL       | ref  | idx_events_user_type | idx_events_user_type | 4       | const |   10 |   100.00 | NULL  |
+----+-------------+--------+------------+------+----------------------+----------------------+---------+-------+------+----------+-------+
+----+-------------+--------+------------+------+---------------+------+---------+------+------+----------+-------------+
| id | select_type | table  | partitions | type | possible_keys | key  | key_len | ref  | rows | filtered | Extra       |
+----+-------------+--------+------------+------+---------------+------+---------+------+------+----------+-------------+
|  1 | SIMPLE      | events | NULL       | ALL  | NULL          | NULL | NULL    | NULL | 2000 |    10.00 | Using where |
+----+-------------+--------+------------+------+---------------+------+---------+------+------+----------+-------------+
```

- Order columns by how you query: equality columns first, then the range or sort column, e.g. `(status, created_at)` for `WHERE status = ? ORDER BY created_at`.
- Since 8.0.13 the optimizer can sometimes use a "skip scan" when the first column has few distinct values. Do not design around it.

<a id="covering-index"></a>

### Covering indexes: "Using index"

<sub>[permalink](https://asimcreative.github.io/mysql-cheatsheet/#covering-index)</sub>

When every column the query needs is in the index, MySQL never touches the table rows.

<details><summary>Setup used for this result</summary>

```sql
SET SESSION cte_max_recursion_depth = 5000;
CREATE TABLE events (
  id         INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  user_id    INT UNSIGNED NOT NULL,
  type       VARCHAR(20)  NOT NULL,
  created_at DATETIME     NOT NULL
);
INSERT INTO events (user_id, type, created_at)
WITH RECURSIVE n (i) AS (SELECT 1 UNION ALL SELECT i + 1 FROM n WHERE i < 2000)
SELECT i % 200, ELT(1 + i % 4, 'view', 'click', 'signup', 'purchase'), '2026-01-01' + INTERVAL i MINUTE
FROM n;
ANALYZE TABLE events;
```

</details>

```sql
CREATE INDEX idx_events_user_type ON events (user_id, type);

EXPLAIN SELECT user_id, type FROM events WHERE user_id = 42;
EXPLAIN SELECT user_id, type, created_at FROM events WHERE user_id = 42;
```

Result:

```text
+----+-------------+--------+------------+------+----------------------+----------------------+---------+-------+------+----------+-------------+
| id | select_type | table  | partitions | type | possible_keys        | key                  | key_len | ref   | rows | filtered | Extra       |
+----+-------------+--------+------------+------+----------------------+----------------------+---------+-------+------+----------+-------------+
|  1 | SIMPLE      | events | NULL       | ref  | idx_events_user_type | idx_events_user_type | 4       | const |   10 |   100.00 | Using index |
+----+-------------+--------+------------+------+----------------------+----------------------+---------+-------+------+----------+-------------+
+----+-------------+--------+------------+------+----------------------+----------------------+---------+-------+------+----------+-------+
| id | select_type | table  | partitions | type | possible_keys        | key                  | key_len | ref   | rows | filtered | Extra |
+----+-------------+--------+------------+------+----------------------+----------------------+---------+-------+------+----------+-------+
|  1 | SIMPLE      | events | NULL       | ref  | idx_events_user_type | idx_events_user_type | 4       | const |   10 |   100.00 | NULL  |
+----+-------------+--------+------------+------+----------------------+----------------------+---------+-------+------+----------+-------+
```

- `Extra: Using index` means the query was answered from the index alone.
- InnoDB secondary indexes always contain the primary key, so `id` is covered for free.
- Avoid `SELECT *` in hot queries: it can never be covered.

<a id="explain-analyze"></a>

### EXPLAIN ANALYZE and FORMAT=TREE

<sub>MySQL 8.0.18+ · [permalink](https://asimcreative.github.io/mysql-cheatsheet/#explain-analyze)</sub>

Run the query and show the real time and row counts for each step, next to the estimates.

<details><summary>Setup used for this result</summary>

```sql
SET SESSION cte_max_recursion_depth = 5000;
CREATE TABLE events (
  id         INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  user_id    INT UNSIGNED NOT NULL,
  type       VARCHAR(20)  NOT NULL,
  created_at DATETIME     NOT NULL
);
INSERT INTO events (user_id, type, created_at)
WITH RECURSIVE n (i) AS (SELECT 1 UNION ALL SELECT i + 1 FROM n WHERE i < 2000)
SELECT i % 200, ELT(1 + i % 4, 'view', 'click', 'signup', 'purchase'), '2026-01-01' + INTERVAL i MINUTE
FROM n;
ANALYZE TABLE events;
```

</details>

```sql
EXPLAIN FORMAT=TREE
SELECT type, COUNT(*) FROM events WHERE user_id < 10 GROUP BY type\G

EXPLAIN ANALYZE
SELECT type, COUNT(*) FROM events WHERE user_id < 10 GROUP BY type\G
```

- Output looks like `-> Table scan on events  (cost=203 rows=2000) (actual time=0.04..0.6 rows=2000 loops=1)`. Compare estimated `rows` with actual `rows`: a big gap means stale statistics (run `ANALYZE TABLE`).
- `EXPLAIN ANALYZE` really executes the query, so be careful with slow ones on production. `FORMAT=TREE` (8.0.16+) only shows the plan.

<a id="index-killers"></a>

### Things that stop an index being used

<sub>[permalink](https://asimcreative.github.io/mysql-cheatsheet/#index-killers)</sub>

Wrapping the column in a function, a leading wildcard, or comparing a string column with a number.

<details><summary>Setup used for this result</summary>

```sql
SET SESSION cte_max_recursion_depth = 5000;
CREATE TABLE events (
  id         INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  user_id    INT UNSIGNED NOT NULL,
  type       VARCHAR(20)  NOT NULL,
  created_at DATETIME     NOT NULL
);
INSERT INTO events (user_id, type, created_at)
WITH RECURSIVE n (i) AS (SELECT 1 UNION ALL SELECT i + 1 FROM n WHERE i < 2000)
SELECT i % 200, ELT(1 + i % 4, 'view', 'click', 'signup', 'purchase'), '2026-01-01' + INTERVAL i MINUTE
FROM n;
ANALYZE TABLE events;
CREATE INDEX idx_events_created ON events (created_at);
CREATE INDEX idx_events_type ON events (type);
ANALYZE TABLE events;
```

</details>

```sql
-- Function on the column: reads all 2,000 index entries (type: index)
EXPLAIN SELECT id FROM events WHERE DATE(created_at) = '2026-01-01';
-- Same filter as a range: only the matching part (type: range)
EXPLAIN SELECT id FROM events WHERE created_at >= '2026-01-01' AND created_at < '2026-01-02';

-- Leading wildcard scans everything; a fixed prefix can seek
EXPLAIN SELECT id FROM events WHERE type LIKE '%ick';
EXPLAIN SELECT id FROM events WHERE type LIKE 'cli%';
```

Result:

```text
+----+-------------+--------+------------+-------+---------------+--------------------+---------+------+------+----------+--------------------------+
| id | select_type | table  | partitions | type  | possible_keys | key                | key_len | ref  | rows | filtered | Extra                    |
+----+-------------+--------+------------+-------+---------------+--------------------+---------+------+------+----------+--------------------------+
|  1 | SIMPLE      | events | NULL       | index | NULL          | idx_events_created | 5       | NULL | 2000 |   100.00 | Using where; Using index |
+----+-------------+--------+------------+-------+---------------+--------------------+---------+------+------+----------+--------------------------+
+----+-------------+--------+------------+-------+--------------------+--------------------+---------+------+------+----------+--------------------------+
| id | select_type | table  | partitions | type  | possible_keys      | key                | key_len | ref  | rows | filtered | Extra                    |
+----+-------------+--------+------------+-------+--------------------+--------------------+---------+------+------+----------+--------------------------+
|  1 | SIMPLE      | events | NULL       | range | idx_events_created | idx_events_created | 5       | NULL | 1439 |   100.00 | Using where; Using index |
+----+-------------+--------+------------+-------+--------------------+--------------------+---------+------+------+----------+--------------------------+
+----+-------------+--------+------------+-------+---------------+-----------------+---------+------+------+----------+--------------------------+
| id | select_type | table  | partitions | type  | possible_keys | key             | key_len | ref  | rows | filtered | Extra                    |
+----+-------------+--------+------------+-------+---------------+-----------------+---------+------+------+----------+--------------------------+
|  1 | SIMPLE      | events | NULL       | index | NULL          | idx_events_type | 82      | NULL | 2000 |    11.11 | Using where; Using index |
+----+-------------+--------+------------+-------+---------------+-----------------+---------+------+------+----------+--------------------------+
+----+-------------+--------+------------+-------+-----------------+-----------------+---------+------+------+----------+--------------------------+
| id | select_type | table  | partitions | type  | possible_keys   | key             | key_len | ref  | rows | filtered | Extra                    |
+----+-------------+--------+------------+-------+-----------------+-----------------+---------+------+------+----------+--------------------------+
|  1 | SIMPLE      | events | NULL       | range | idx_events_type | idx_events_type | 82      | NULL |  500 |   100.00 | Using where; Using index |
+----+-------------+--------+------------+-------+-----------------+-----------------+---------+------+------+----------+--------------------------+
```

- Comparing a `VARCHAR` column with a number (`WHERE phone = 3001234567`) converts every row and cannot use the index. Quote the value.
- If you must filter on an expression, index the expression (functional index, next card).

<a id="functional-index"></a>

### Functional (expression) indexes

<sub>MySQL 8.0.13+ · [permalink](https://asimcreative.github.io/mysql-cheatsheet/#functional-index)</sub>

Index the result of an expression. Note the double parentheses.

<details><summary>Setup used for this result</summary>

```sql
SET SESSION cte_max_recursion_depth = 5000;
CREATE TABLE events (
  id         INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  user_id    INT UNSIGNED NOT NULL,
  type       VARCHAR(20)  NOT NULL,
  created_at DATETIME     NOT NULL
);
INSERT INTO events (user_id, type, created_at)
WITH RECURSIVE n (i) AS (SELECT 1 UNION ALL SELECT i + 1 FROM n WHERE i < 2000)
SELECT i % 200, ELT(1 + i % 4, 'view', 'click', 'signup', 'purchase'), '2026-01-01' + INTERVAL i MINUTE
FROM n;
ANALYZE TABLE events;
```

</details>

```sql
CREATE INDEX idx_events_day ON events ((DATE(created_at)));

EXPLAIN SELECT COUNT(*) FROM events WHERE DATE(created_at) = '2026-01-01';
```

Result:

```text
+----+-------------+--------+------------+------+----------------+----------------+---------+-------+------+----------+-------+
| id | select_type | table  | partitions | type | possible_keys  | key            | key_len | ref   | rows | filtered | Extra |
+----+-------------+--------+------------+------+----------------+----------------+---------+-------+------+----------+-------+
|  1 | SIMPLE      | events | NULL       | ref  | idx_events_day | idx_events_day | 4       | const | 1439 |   100.00 | NULL  |
+----+-------------+--------+------------+------+----------------+----------------+---------+-------+------+----------+-------+
```

- The query must use exactly the same expression as the index. Before 8.0.13, add a generated column and index that.

<a id="json-multi-valued-index"></a>

### Index JSON: generated column or multi-valued index

<sub>MySQL 8.0.17+ · [permalink](https://asimcreative.github.io/mysql-cheatsheet/#json-multi-valued-index)</sub>

Index a scalar inside JSON with a generated column, or every element of a JSON array with a multi-valued index.

```sql
ALTER TABLE products
  ADD COLUMN color VARCHAR(20) AS (attributes->>'$.color'),
  ADD INDEX idx_products_color (color);

CREATE INDEX idx_products_ports
  ON products ((CAST(attributes->'$.ports' AS CHAR(10) ARRAY)));

SELECT sku FROM products WHERE color = 'white';
SELECT sku FROM products WHERE 'HDMI' MEMBER OF (attributes->'$.ports');
```

Result:

```text
+-------+
| sku   |
+-------+
| MS-02 |
+-------+
+-------+
| sku   |
+-------+
| MN-27 |
+-------+
```

- Multi-valued indexes are used by `MEMBER OF`, `JSON_CONTAINS()` and `JSON_OVERLAPS()`.

<a id="invisible-index"></a>

### Invisible indexes

<sub>MySQL 8.0+ · [permalink](https://asimcreative.github.io/mysql-cheatsheet/#invisible-index)</sub>

Hide an index from the optimizer to test the impact of dropping it, without actually dropping it.

<details><summary>Setup used for this result</summary>

```sql
SET SESSION cte_max_recursion_depth = 5000;
CREATE TABLE events (
  id         INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  user_id    INT UNSIGNED NOT NULL,
  type       VARCHAR(20)  NOT NULL,
  created_at DATETIME     NOT NULL
);
INSERT INTO events (user_id, type, created_at)
WITH RECURSIVE n (i) AS (SELECT 1 UNION ALL SELECT i + 1 FROM n WHERE i < 2000)
SELECT i % 200, ELT(1 + i % 4, 'view', 'click', 'signup', 'purchase'), '2026-01-01' + INTERVAL i MINUTE
FROM n;
ANALYZE TABLE events;
```

</details>

```sql
CREATE INDEX idx_events_user ON events (user_id);
ALTER TABLE events ALTER INDEX idx_events_user INVISIBLE;

EXPLAIN SELECT * FROM events WHERE user_id = 42;

ALTER TABLE events ALTER INDEX idx_events_user VISIBLE;
```

Result:

```text
+----+-------------+--------+------------+------+---------------+------+---------+------+------+----------+-------------+
| id | select_type | table  | partitions | type | possible_keys | key  | key_len | ref  | rows | filtered | Extra       |
+----+-------------+--------+------------+------+---------------+------+---------+------+------+----------+-------------+
|  1 | SIMPLE      | events | NULL       | ALL  | NULL          | NULL | NULL    | NULL | 2000 |     0.50 | Using where |
+----+-------------+--------+------------+------+---------------+------+---------+------+------+----------+-------------+
```

- An invisible index is still maintained on writes, so switching back is instant. A primary key cannot be invisible.

<a id="descending-index"></a>

### Descending indexes for mixed sort orders

<sub>MySQL 8.0+ · [permalink](https://asimcreative.github.io/mysql-cheatsheet/#descending-index)</sub>

Real `DESC` index columns avoid a filesort when sorting one column up and another down.

<details><summary>Setup used for this result</summary>

```sql
SET SESSION cte_max_recursion_depth = 5000;
CREATE TABLE events (
  id         INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  user_id    INT UNSIGNED NOT NULL,
  type       VARCHAR(20)  NOT NULL,
  created_at DATETIME     NOT NULL
);
INSERT INTO events (user_id, type, created_at)
WITH RECURSIVE n (i) AS (SELECT 1 UNION ALL SELECT i + 1 FROM n WHERE i < 2000)
SELECT i % 200, ELT(1 + i % 4, 'view', 'click', 'signup', 'purchase'), '2026-01-01' + INTERVAL i MINUTE
FROM n;
ANALYZE TABLE events;
```

</details>

```sql
CREATE INDEX idx_events_type_created ON events (type ASC, created_at DESC);

EXPLAIN SELECT id, type, created_at
FROM events
ORDER BY type ASC, created_at DESC
LIMIT 5;
```

Result:

```text
+----+-------------+--------+------------+-------+---------------+-------------------------+---------+------+------+----------+-------------+
| id | select_type | table  | partitions | type  | possible_keys | key                     | key_len | ref  | rows | filtered | Extra       |
+----+-------------+--------+------------+-------+---------------+-------------------------+---------+------+------+----------+-------------+
|  1 | SIMPLE      | events | NULL       | index | NULL          | idx_events_type_created | 87      | NULL |    5 |   100.00 | Using index |
+----+-------------+--------+------------+-------+---------------+-------------------------+---------+------+------+----------+-------------+
```

- Before 8.0, `DESC` in an index definition was parsed but ignored.

<a id="fulltext-search"></a>

### FULLTEXT search

<sub>[permalink](https://asimcreative.github.io/mysql-cheatsheet/#fulltext-search)</sub>

Word-based search on text columns with `MATCH ... AGAINST`, much faster than `LIKE '%word%'`.

```sql
CREATE FULLTEXT INDEX ft_products_name ON products (name);

SELECT name
FROM products
WHERE MATCH(name) AGAINST('+wireless -keyboard' IN BOOLEAN MODE);

SELECT name
FROM products
WHERE MATCH(name) AGAINST('monit*' IN BOOLEAN MODE);
```

Result:

```text
Warning (Code 124): InnoDB rebuilding table to add column FTS_DOC_ID
+----------------+
| name           |
+----------------+
| Wireless Mouse |
+----------------+
+--------------+
| name         |
+--------------+
| 27in Monitor |
+--------------+
```

- The first FULLTEXT index on a table rebuilds it to add a hidden `FTS_DOC_ID` column, hence the warning.
- InnoDB ignores words shorter than `innodb_ft_min_token_size` (3) and stopwords by default.
- Natural language mode (the default) returns rows sorted by relevance; boolean mode supports `+`, `-`, `*` and quoted phrases.

<a id="unused-indexes"></a>

### Find unused and redundant indexes

<sub>[permalink](https://asimcreative.github.io/mysql-cheatsheet/#unused-indexes)</sub>

The sys schema lists indexes not used since the server started, and indexes made redundant by others.

```sql
SELECT object_schema, object_name, index_name
FROM sys.schema_unused_indexes
WHERE object_schema = DATABASE();

SELECT table_name, redundant_index_name, dominant_index_name
FROM sys.schema_redundant_indexes
WHERE table_schema = DATABASE();
```

- Usage counters reset on restart. Check after the server has run real traffic for a while, and make an index invisible before dropping it.

## Transactions and locking

COMMIT, ROLLBACK, savepoints, isolation levels and row locks.

<a id="transaction-basics"></a>

### START TRANSACTION, COMMIT, ROLLBACK

<sub>[permalink](https://asimcreative.github.io/mysql-cheatsheet/#transaction-basics)</sub>

Group statements so they all succeed or all fail. Nothing is visible to others until COMMIT.

```sql
START TRANSACTION;
UPDATE products SET stock = stock - 1 WHERE sku = 'KB-01';
INSERT INTO orders (customer_id, status, total, created_at)
  VALUES (2, 'paid', 8500, '2026-12-16 10:00:00');
ROLLBACK;

SELECT stock FROM products WHERE sku = 'KB-01';
SELECT COUNT(*) AS orders FROM orders;
```

Result:

```text
+-------+
| stock |
+-------+
|    12 |
+-------+
+--------+
| orders |
+--------+
|      7 |
+--------+
```

- Use InnoDB: MyISAM tables ignore transactions.
- In application code, wrap the work in try/catch and roll back on any exception (Laravel: `DB::transaction(fn () => ...)`).

<a id="savepoints"></a>

### SAVEPOINT and partial rollback

<sub>[permalink](https://asimcreative.github.io/mysql-cheatsheet/#savepoints)</sub>

Roll back part of a transaction while keeping the earlier work.

```sql
START TRANSACTION;
UPDATE products SET price = 9000 WHERE sku = 'KB-01';
SAVEPOINT before_mouse;
UPDATE products SET price = 1 WHERE sku = 'MS-02';
ROLLBACK TO SAVEPOINT before_mouse;
COMMIT;

SELECT sku, price FROM products WHERE sku IN ('KB-01', 'MS-02') ORDER BY sku;
```

Result:

```text
+-------+---------+
| sku   | price   |
+-------+---------+
| KB-01 | 9000.00 |
| MS-02 | 2500.00 |
+-------+---------+
```

<a id="autocommit"></a>

### autocommit

<sub>[permalink](https://asimcreative.github.io/mysql-cheatsheet/#autocommit)</sub>

By default every statement commits on its own. Turn autocommit off and you must COMMIT yourself.

```sql
SELECT @@autocommit;

SET autocommit = 0;
DELETE FROM order_items WHERE order_id = 7;
ROLLBACK;
SET autocommit = 1;

SELECT COUNT(*) AS items_for_order_7 FROM order_items WHERE order_id = 7;
```

Result:

```text
+--------------+
| @@autocommit |
+--------------+
|            1 |
+--------------+
+-------------------+
| items_for_order_7 |
+-------------------+
|                 1 |
+-------------------+
```

- With autocommit off, a forgotten open transaction holds locks and old row versions until the connection closes.

<a id="isolation-levels"></a>

### Transaction isolation levels

<sub>[permalink](https://asimcreative.github.io/mysql-cheatsheet/#isolation-levels)</sub>

Choose how much a transaction sees of other transactions' changes. InnoDB defaults to REPEATABLE READ.

```sql
SELECT @@transaction_isolation;

SET SESSION TRANSACTION ISOLATION LEVEL READ COMMITTED;
SELECT @@transaction_isolation;

-- Only for the next transaction:
SET TRANSACTION ISOLATION LEVEL SERIALIZABLE;
```

Result:

```text
+-------------------------+
| @@transaction_isolation |
+-------------------------+
| REPEATABLE-READ         |
+-------------------------+
+-------------------------+
| @@transaction_isolation |
+-------------------------+
| READ-COMMITTED          |
+-------------------------+
```

- `READ UNCOMMITTED`: can see uncommitted changes (dirty reads). Rarely a good idea.
- `READ COMMITTED`: each statement sees the latest committed data. Common choice for high-write OLTP apps.
- `REPEATABLE READ` (default): plain SELECTs in a transaction see the snapshot taken at the first read. Locking reads use next-key locks to block phantom inserts.
- `SERIALIZABLE`: plain SELECTs become locking reads (`FOR SHARE`) when autocommit is off. Safest, least concurrent.

<a id="consistent-snapshot"></a>

### REPEATABLE READ snapshot in practice

<sub>[permalink](https://asimcreative.github.io/mysql-cheatsheet/#consistent-snapshot)</sub>

Two sessions side by side: a plain SELECT keeps seeing its snapshot, a locking read sees the latest commit.

```text
Session A                                    Session B
---------------------------------------      ---------------------------------------
START TRANSACTION;
SELECT stock FROM products WHERE id = 1;
  -- 12
                                             UPDATE products SET stock = 0 WHERE id = 1;
                                             -- autocommit: committed
SELECT stock FROM products WHERE id = 1;
  -- still 12 (same snapshot)
SELECT stock FROM products WHERE id = 1
  FOR UPDATE;
  -- 0 (locking reads see the latest data)
COMMIT;
```

- This is why "read, then update based on what you read" needs `SELECT ... FOR UPDATE` (or an atomic `UPDATE ... SET stock = stock - 1 WHERE stock > 0`).

<a id="select-for-update"></a>

### SELECT ... FOR UPDATE and FOR SHARE

<sub>[permalink](https://asimcreative.github.io/mysql-cheatsheet/#select-for-update)</sub>

Lock the rows you read so nobody can change them until you commit. Prevents lost updates.

```sql
START TRANSACTION;

SELECT id, stock FROM products WHERE sku = 'MN-27' FOR UPDATE;

UPDATE products SET stock = stock - 1 WHERE sku = 'MN-27' AND stock > 0;
SELECT ROW_COUNT() AS reserved;

COMMIT;
```

Result:

```text
+----+-------+
| id | stock |
+----+-------+
|  3 |     5 |
+----+-------+
+----------+
| reserved |
+----------+
|        1 |
+----------+
```

- `FOR UPDATE` takes exclusive locks; `FOR SHARE` (8.0, formerly `LOCK IN SHARE MODE`) lets others read-lock but not write.
- Lock through an index: without one, InnoDB locks every row it scans.

<a id="skip-locked-queue"></a>

### Job queues with SKIP LOCKED

<sub>MySQL 8.0.1+ · [permalink](https://asimcreative.github.io/mysql-cheatsheet/#skip-locked-queue)</sub>

Workers grab the next unlocked job without waiting on each other. `NOWAIT` fails fast instead.

<details><summary>Setup used for this result</summary>

```sql
CREATE TABLE jobs (
  id INT AUTO_INCREMENT PRIMARY KEY,
  payload VARCHAR(50),
  status ENUM('queued', 'running', 'done') NOT NULL DEFAULT 'queued',
  INDEX idx_jobs_status (status, id)
);
INSERT INTO jobs (payload) VALUES ('send email'), ('resize image'), ('sync stock');
```

</details>

```sql
START TRANSACTION;

SELECT id, payload
FROM jobs
WHERE status = 'queued'
ORDER BY id
LIMIT 1
FOR UPDATE SKIP LOCKED;

UPDATE jobs SET status = 'running' WHERE id = 1;
COMMIT;
```

Result:

```text
+----+------------+
| id | payload    |
+----+------------+
|  1 | send email |
+----+------------+
```

- A second worker running the same SELECT at the same time skips job 1 and gets job 2. With `FOR UPDATE NOWAIT` it would get error 3572 instead of waiting.

<a id="optimistic-locking"></a>

### Optimistic locking with a version column

<sub>[permalink](https://asimcreative.github.io/mysql-cheatsheet/#optimistic-locking)</sub>

No locks held while the user edits: the UPDATE only succeeds if nobody changed the row in between.

<details><summary>Setup used for this result</summary>

```sql
ALTER TABLE products ADD COLUMN version INT UNSIGNED NOT NULL DEFAULT 1;
```

</details>

```sql
-- Both users loaded version 1. The first save wins:
UPDATE products SET price = 8000, version = version + 1
WHERE id = 1 AND version = 1;
SELECT ROW_COUNT() AS first_save;

-- The second save matches no row, so the app reports a conflict:
UPDATE products SET price = 7500, version = version + 1
WHERE id = 1 AND version = 1;
SELECT ROW_COUNT() AS second_save;
```

Result:

```text
+------------+
| first_save |
+------------+
|          1 |
+------------+
+-------------+
| second_save |
+-------------+
|           0 |
+-------------+
```

<a id="implicit-commit"></a>

### Statements that commit implicitly

<sub>[permalink](https://asimcreative.github.io/mysql-cheatsheet/#implicit-commit)</sub>

DDL such as CREATE, ALTER, DROP and TRUNCATE commits the open transaction. ROLLBACK cannot undo it.

```sql
START TRANSACTION;
INSERT INTO customers (name, email) VALUES ('Temp', 'temp@example.com');
CREATE TABLE scratch (id INT);   -- commits the INSERT above
ROLLBACK;

SELECT name FROM customers WHERE email = 'temp@example.com';
```

Result:

```text
+------+
| name |
+------+
| Temp |
+------+
```

- Other implicit commits: `CREATE USER`, `GRANT`, `LOCK TABLES`, `START TRANSACTION` itself (it commits a transaction already in progress).

<a id="deadlocks"></a>

### Deadlocks and lock waits

<sub>[permalink](https://asimcreative.github.io/mysql-cheatsheet/#deadlocks)</sub>

InnoDB detects deadlocks and rolls back one transaction (error 1213). Lock waits time out after 50 seconds (error 1205).

```sql
SELECT @@innodb_lock_wait_timeout;
SET SESSION innodb_lock_wait_timeout = 5;

-- After a deadlock, see the last one in detail:
SHOW ENGINE INNODB STATUS\G
```

- Retry the whole transaction on 1213 (`ER_LOCK_DEADLOCK`). Laravel's `DB::transaction($callback, $attempts)` can do that.
- Fewer deadlocks: keep transactions short, touch tables and rows in the same order everywhere, and index the columns in your WHERE clauses.
- Find blockers: `SELECT * FROM sys.innodb_lock_waits\G`.

## Users and privileges

Accounts, GRANT and REVOKE, roles and password policies.

<a id="create-user-grant"></a>

### Create a user and grant privileges

<sub>[permalink](https://asimcreative.github.io/mysql-cheatsheet/#create-user-grant)</sub>

Create an account for an application with only the privileges it needs on its own database.

```sql
CREATE USER 'shop_app'@'localhost' IDENTIFIED BY 'Str0ng-Passw0rd!';

GRANT SELECT, INSERT, UPDATE, DELETE ON shop.* TO 'shop_app'@'localhost';

SHOW GRANTS FOR 'shop_app'@'localhost';
```

Result:

```text
+----------------------------------------------------------------------------+
| Grants for shop_app@localhost                                              |
+----------------------------------------------------------------------------+
| GRANT USAGE ON *.* TO `shop_app`@`localhost`                               |
| GRANT SELECT, INSERT, UPDATE, DELETE ON `shop`.* TO `shop_app`@`localhost` |
+----------------------------------------------------------------------------+
```

- Since MySQL 8.0 `GRANT` no longer creates users: run `CREATE USER` first.
- No `FLUSH PRIVILEGES` needed after `CREATE USER` or `GRANT`. It is only required after editing the `mysql.*` grant tables by hand.
- Add DDL rights (`CREATE, ALTER, INDEX, DROP, REFERENCES`) only for the account that runs migrations.

<a id="user-hosts"></a>

### Account hosts: localhost, %, IP ranges

<sub>[permalink](https://asimcreative.github.io/mysql-cheatsheet/#user-hosts)</sub>

An account is a user name plus the host it connects from. Different hosts are different accounts.

```sql
CREATE USER 'report'@'localhost' IDENTIFIED BY 'Rep0rt-Local!';
CREATE USER 'report'@'10.0.0.%'  IDENTIFIED BY 'Rep0rt-Lan!';
CREATE USER 'report'@'%'         IDENTIFIED BY 'Rep0rt-Any!';

SELECT user, host FROM mysql.user WHERE user = 'report' ORDER BY host;
```

Result:

```text
+--------+-----------+
| user   | host      |
+--------+-----------+
| report | %         |
| report | 10.0.0.%  |
| report | localhost |
+--------+-----------+
```

- `%` means any host. The most specific matching host wins when someone connects.
- Connecting to `localhost` on Linux uses the Unix socket; use `127.0.0.1` to force TCP.

<a id="revoke"></a>

### REVOKE privileges

<sub>[permalink](https://asimcreative.github.io/mysql-cheatsheet/#revoke)</sub>

Take privileges away without dropping the account.

```sql
CREATE USER 'intern'@'localhost' IDENTIFIED BY 'Intern-Pass1!';
GRANT SELECT, INSERT, DELETE ON shop.* TO 'intern'@'localhost';

REVOKE DELETE ON shop.* FROM 'intern'@'localhost';
SHOW GRANTS FOR 'intern'@'localhost';
```

Result:

```text
+----------------------------------------------------------+
| Grants for intern@localhost                              |
+----------------------------------------------------------+
| GRANT USAGE ON *.* TO `intern`@`localhost`               |
| GRANT SELECT, INSERT ON `shop`.* TO `intern`@`localhost` |
+----------------------------------------------------------+
```

- `REVOKE ALL PRIVILEGES, GRANT OPTION FROM 'intern'@'localhost';` removes everything.

<a id="roles"></a>

### Roles

<sub>MySQL 8.0+ · [permalink](https://asimcreative.github.io/mysql-cheatsheet/#roles)</sub>

Group privileges into a role, grant the role to users, and make it active by default.

```sql
CREATE ROLE 'shop_read', 'shop_write';
GRANT SELECT ON shop.* TO 'shop_read';
GRANT INSERT, UPDATE, DELETE ON shop.* TO 'shop_write';

CREATE USER 'analyst'@'%' IDENTIFIED BY 'An4lyst-Pass!';
GRANT 'shop_read' TO 'analyst'@'%';
SET DEFAULT ROLE ALL TO 'analyst'@'%';

SHOW GRANTS FOR 'analyst'@'%' USING 'shop_read';
```

Result:

```text
+-------------------------------------------+
| Grants for analyst@%                      |
+-------------------------------------------+
| GRANT USAGE ON *.* TO `analyst`@`%`       |
| GRANT SELECT ON `shop`.* TO `analyst`@`%` |
| GRANT `shop_read`@`%` TO `analyst`@`%`    |
+-------------------------------------------+
```

- Without `SET DEFAULT ROLE` the user has to run `SET ROLE ...` after connecting, or nothing is active.
- Check active roles with `SELECT CURRENT_ROLE();`.

<a id="alter-user"></a>

### Change passwords, expire and lock accounts

<sub>[permalink](https://asimcreative.github.io/mysql-cheatsheet/#alter-user)</sub>

Rotate a password, force a change at next login, or lock an account without dropping it.

```sql
CREATE USER 'temp_dev'@'localhost' IDENTIFIED BY 'Old-Passw0rd!';

ALTER USER 'temp_dev'@'localhost' IDENTIFIED BY 'New-Passw0rd!';
ALTER USER 'temp_dev'@'localhost' PASSWORD EXPIRE INTERVAL 90 DAY;
ALTER USER 'temp_dev'@'localhost' ACCOUNT LOCK;

SELECT user, host, account_locked, password_lifetime, plugin
FROM mysql.user
WHERE user = 'temp_dev';
```

Result:

```text
+----------+-----------+----------------+-------------------+-----------------------+
| user     | host      | account_locked | password_lifetime | plugin                |
+----------+-----------+----------------+-------------------+-----------------------+
| temp_dev | localhost | Y              |                90 | caching_sha2_password |
+----------+-----------+----------------+-------------------+-----------------------+
```

- Change your own password with `ALTER USER USER() IDENTIFIED BY '...';`.
- `caching_sha2_password` is the default plugin since 8.0. `mysql_native_password` is deprecated, disabled by default in 8.4 and removed in 9.0, so upgrade old clients and drivers.

<a id="backup-user"></a>

### A least-privilege backup user

<sub>[permalink](https://asimcreative.github.io/mysql-cheatsheet/#backup-user)</sub>

The privileges mysqldump needs for a consistent InnoDB dump with routines, triggers and events.

```sql
CREATE USER 'backup'@'localhost' IDENTIFIED BY 'B4ckup-Pass!';
GRANT SELECT, SHOW VIEW, TRIGGER, LOCK TABLES, EVENT, PROCESS ON *.* TO 'backup'@'localhost';

SHOW GRANTS FOR 'backup'@'localhost';
```

Result:

```text
+----------------------------------------------------------------------------------------------+
| Grants for backup@localhost                                                                  |
+----------------------------------------------------------------------------------------------+
| GRANT SELECT, PROCESS, LOCK TABLES, SHOW VIEW, EVENT, TRIGGER ON *.* TO `backup`@`localhost` |
+----------------------------------------------------------------------------------------------+
```

- `PROCESS` is needed to dump tablespace info since 8.0.21 (or pass `--no-tablespaces`). Add `RELOAD` if you use `--flush-logs` or `--source-data`.

<a id="drop-rename-user"></a>

### RENAME USER and DROP USER

<sub>[permalink](https://asimcreative.github.io/mysql-cheatsheet/#drop-rename-user)</sub>

Rename an account (keeping its grants) or remove it.

```sql
CREATE USER 'old_name'@'localhost' IDENTIFIED BY 'Rename-Me1!';
RENAME USER 'old_name'@'localhost' TO 'new_name'@'localhost';

SELECT user FROM mysql.user WHERE user IN ('old_name', 'new_name');

DROP USER IF EXISTS 'new_name'@'localhost';
SELECT COUNT(*) AS left_over FROM mysql.user WHERE user = 'new_name';
```

Result:

```text
+----------+
| user     |
+----------+
| new_name |
+----------+
+-----------+
| left_over |
+-----------+
|         0 |
+-----------+
```

- Dropping a user does not kill its open connections. Find them in `SHOW PROCESSLIST` and `KILL` them if needed.

<a id="current-user-privileges"></a>

### Who am I, and what can I do?

<sub>[permalink](https://asimcreative.github.io/mysql-cheatsheet/#current-user-privileges)</sub>

`USER()` is who you claimed to be; `CURRENT_USER()` is the account MySQL matched.

```sql
SELECT USER(), CURRENT_USER();
SHOW GRANTS;
```

- Access denied errors often come from matching a different account than expected, e.g. an anonymous `''@'localhost'` account.

## Backup and restore

mysqldump and mysql client commands for backups, restores and copies.

<a id="mysqldump-database"></a>

### Back up one database with mysqldump

<sub>[permalink](https://asimcreative.github.io/mysql-cheatsheet/#mysqldump-database)</sub>

A consistent, non-blocking dump of an InnoDB database, including stored routines and events.

```bash
mysqldump -u root -p \
  --single-transaction \
  --routines --triggers --events \
  shop > shop.sql
```

- `--single-transaction` takes a consistent snapshot without locking InnoDB tables. It does not protect MyISAM tables.
- Triggers are dumped by default; routines and events are not, so pass `--routines --events`.
- For very large databases look at MySQL Shell dump utilities (`util.dumpInstance()`) or Percona XtraBackup. `mysqlpump` was deprecated in 8.0.34 and removed in 8.4.

<a id="mysqldump-several"></a>

### Dump several or all databases

<sub>[permalink](https://asimcreative.github.io/mysql-cheatsheet/#mysqldump-several)</sub>

`--databases` adds CREATE DATABASE and USE statements, so the file restores into the same names.

```bash
# Two databases
mysqldump -u root -p --single-transaction --databases shop blog > shop-blog.sql

# Everything, including users and grants (the mysql system schema)
mysqldump -u root -p --single-transaction --all-databases --routines --events > all.sql
```

- Without `--databases`, a single-database dump has no `CREATE DATABASE`, so you choose the target name when restoring.

<a id="mysqldump-schema-data"></a>

### Schema only, data only, some tables, some rows

<sub>[permalink](https://asimcreative.github.io/mysql-cheatsheet/#mysqldump-schema-data)</sub>

Dump just the structure, just the rows, chosen tables or a filtered subset.

```bash
mysqldump -u root -p --no-data shop > shop-schema.sql
mysqldump -u root -p --no-create-info shop > shop-data.sql
mysqldump -u root -p shop customers orders > shop-two-tables.sql
mysqldump -u root -p shop orders --where="created_at >= '2026-07-01'" > recent-orders.sql
mysqldump -u root -p shop --ignore-table=shop.sessions > shop-no-sessions.sql
```

<a id="mysqldump-gzip"></a>

### Compressed, dated backups

<sub>[permalink](https://asimcreative.github.io/mysql-cheatsheet/#mysqldump-gzip)</sub>

Pipe the dump through gzip and put the date in the file name.

```bash
mysqldump -u root -p --single-transaction --routines --events shop \
  | gzip > "shop-$(date +%F).sql.gz"
```

- SQL dumps compress very well, often 5 to 10 times smaller.
- Test restores regularly: a backup you have never restored is a hope, not a backup.

<a id="restore-dump"></a>

### Restore a dump

<sub>[permalink](https://asimcreative.github.io/mysql-cheatsheet/#restore-dump)</sub>

Feed the SQL file to the mysql client. Create the database first when the dump was made without `--databases`.

```bash
mysql -u root -p -e "CREATE DATABASE IF NOT EXISTS shop"
mysql -u root -p shop < shop.sql

# From a gzip file
gunzip < shop-2026-12-16.sql.gz | mysql -u root -p shop
```

- Inside the mysql client you can also run `USE shop;` and then `SOURCE /path/to/shop.sql;`.

<a id="copy-database"></a>

### Copy a database in one pipe

<sub>[permalink](https://asimcreative.github.io/mysql-cheatsheet/#copy-database)</sub>

Stream a dump straight into another database or server without a file in between.

```bash
mysql -u root -p -e "CREATE DATABASE shop_staging"
mysqldump -u root -p --single-transaction --routines --triggers shop \
  | mysql -u root -p shop_staging
```

- Each command prompts for its own password. Use an option file or a login path (below) so the prompts do not collide.

<a id="powershell-dump"></a>

### mysqldump on Windows PowerShell

<sub>[permalink](https://asimcreative.github.io/mysql-cheatsheet/#powershell-dump)</sub>

Use `--result-file` (`-r`) instead of `>`: Windows PowerShell 5.1 redirects as UTF-16, which mysql cannot restore.

```bash
mysqldump -u root -p --single-transaction shop --result-file=shop.sql

# Restore without PowerShell's < (not supported) or Get-Content re-encoding
mysql -u root -p shop -e "source shop.sql"
```

- PowerShell 7 writes UTF-8 by default, but `--result-file` is still the safe choice in scripts that might run anywhere.

<a id="dump-errors"></a>

### Fixing common mysqldump errors

<sub>[permalink](https://asimcreative.github.io/mysql-cheatsheet/#dump-errors)</sub>

Flags for the errors people hit most often on shared and managed servers.

```bash
# "Access denied; you need (at least one of) the PROCESS privilege(s)"
mysqldump --no-tablespaces -u app -p shop > shop.sql

# GTID warnings when restoring into a server with other data
mysqldump --set-gtid-purged=OFF -u root -p shop > shop.sql

# mysqldump 8 against an older server: "Unknown table 'COLUMN_STATISTICS'"
mysqldump --column-statistics=0 -u root -p shop > shop.sql
```

- `--column-statistics=0` is only needed when a MySQL 8 client dumps a 5.7 or MariaDB server.

<a id="login-path"></a>

### Passwordless scripts with mysql\_config\_editor

<sub>[permalink](https://asimcreative.github.io/mysql-cheatsheet/#login-path)</sub>

Store credentials in an obfuscated login path instead of putting passwords in scripts or cron lines.

```bash
mysql_config_editor set --login-path=backup --host=localhost --user=backup --password
mysql_config_editor print --all

mysqldump --login-path=backup --single-transaction shop | gzip > shop.sql.gz
```

- The file (`~/.mylogin.cnf`) is obfuscated, not encrypted: protect it with file permissions.
- Never pass `-pSecret` on the command line in production: it shows up in the process list and shell history.

<a id="export-csv"></a>

### Export a query to CSV or TSV

<sub>[permalink](https://asimcreative.github.io/mysql-cheatsheet/#export-csv)</sub>

Use the client in batch mode for a quick TSV, or SELECT ... INTO OUTFILE on the server.

```bash
# Tab-separated with a header row, written by the client
mysql -u root -p shop --batch -e "SELECT id, name, city FROM customers" > customers.tsv

# Server-side file; the path must be inside secure_file_priv
mysql -u root -p shop -e "SELECT id, name INTO OUTFILE '/var/lib/mysql-files/customers.csv'
  FIELDS TERMINATED BY ',' ENCLOSED BY '\"' LINES TERMINATED BY '\n' FROM customers"
```

- `SELECT @@secure_file_priv;` shows where the server may write files. An empty value means anywhere, NULL means disabled.

## Server admin

Inspecting the server: variables, processes, table sizes and the slow query log.

<a id="show-variables"></a>

### Read server settings

<sub>[permalink](https://asimcreative.github.io/mysql-cheatsheet/#show-variables)</sub>

Check a setting with `SHOW VARIABLES LIKE` or `SELECT @@name`.

```sql
SHOW VARIABLES LIKE 'character_set_server';
SELECT @@collation_server, @@sql_mode\G
```

Result:

```text
+----------------------+---------+
| Variable_name        | Value   |
+----------------------+---------+
| character_set_server | utf8mb4 |
+----------------------+---------+
*************************** 1. row ***************************
@@collation_server: utf8mb4_0900_ai_ci
        @@sql_mode: ONLY_FULL_GROUP_BY,STRICT_TRANS_TABLES,NO_ZERO_IN_DATE,NO_ZERO_DATE,ERROR_FOR_DIVISION_BY_ZERO,NO_ENGINE_SUBSTITUTION
```

- `@@global.x` is the server-wide value, `@@session.x` (or `@@x`) the value for your connection.

<a id="set-persist"></a>

### SET GLOBAL vs SET PERSIST

<sub>MySQL 8.0+ · [permalink](https://asimcreative.github.io/mysql-cheatsheet/#set-persist)</sub>

`SET GLOBAL` lasts until restart; `SET PERSIST` also writes the value to `mysqld-auto.cnf` so it survives restarts.

```sql
SET PERSIST max_connections = 300;

SELECT variable_name, variable_value
FROM performance_schema.persisted_variables
WHERE variable_name = 'max_connections';
```

Result:

```text
+-----------------+----------------+
| variable_name   | variable_value |
+-----------------+----------------+
| max_connections | 300            |
+-----------------+----------------+
```

- Undo with `RESET PERSIST max_connections;`. `SET PERSIST_ONLY` saves a value for the next start without changing the running server (for read-only variables).

<a id="processlist-kill"></a>

### Find and kill running queries

<sub>[permalink](https://asimcreative.github.io/mysql-cheatsheet/#processlist-kill)</sub>

List what every connection is doing, then stop a runaway query or connection.

```sql
SELECT id, user, host, db, command, time, state, LEFT(info, 80) AS query
FROM information_schema.processlist
WHERE command <> 'Sleep'
ORDER BY time DESC;

-- KILL QUERY 1234;   stop the statement, keep the connection
-- KILL 1234;         close the connection
```

- `SHOW FULL PROCESSLIST;` shows the same. Since 8.0.22 `performance_schema.processlist` is the non-blocking alternative.

<a id="table-sizes"></a>

### Database and table sizes

<sub>[permalink](https://asimcreative.github.io/mysql-cheatsheet/#table-sizes)</sub>

Approximate data and index size per table from information\_schema.

```sql
SELECT table_name,
       table_rows,
       ROUND(data_length / 1024 / 1024, 2)  AS data_mb,
       ROUND(index_length / 1024 / 1024, 2) AS index_mb
FROM information_schema.tables
WHERE table_schema = DATABASE()
ORDER BY data_length + index_length DESC;

SELECT table_schema,
       ROUND(SUM(data_length + index_length) / 1024 / 1024, 1) AS size_mb
FROM information_schema.tables
GROUP BY table_schema
ORDER BY size_mb DESC;
```

- `table_rows` is an estimate for InnoDB. Use `COUNT(*)` for an exact number.
- Values are cached for `information_schema_stats_expiry` seconds (default 86400). Run `ANALYZE TABLE` for fresh numbers.

<a id="analyze-check-optimize"></a>

### ANALYZE, CHECK and OPTIMIZE TABLE

<sub>[permalink](https://asimcreative.github.io/mysql-cheatsheet/#analyze-check-optimize)</sub>

Refresh index statistics, check for corruption, or rebuild a table to reclaim space.

```sql
ANALYZE TABLE orders;
CHECK TABLE orders;
OPTIMIZE TABLE orders;
```

Result:

```text
+--------------------------+---------+----------+----------+
| Table                    | Op      | Msg_type | Msg_text |
+--------------------------+---------+----------+----------+
| cheatsheet_verify.orders | analyze | status   | OK       |
+--------------------------+---------+----------+----------+
+--------------------------+-------+----------+----------+
| Table                    | Op    | Msg_type | Msg_text |
+--------------------------+-------+----------+----------+
| cheatsheet_verify.orders | check | status   | OK       |
+--------------------------+-------+----------+----------+
+--------------------------+----------+----------+-------------------------------------------------------------------+
| Table                    | Op       | Msg_type | Msg_text                                                          |
+--------------------------+----------+----------+-------------------------------------------------------------------+
| cheatsheet_verify.orders | optimize | note     | Table does not support optimize, doing recreate + analyze instead |
| cheatsheet_verify.orders | optimize | status   | OK                                                                |
+--------------------------+----------+----------+-------------------------------------------------------------------+
```

- For InnoDB, `OPTIMIZE TABLE` rebuilds the table (as the note in the result says). Useful after deleting a large share of rows.

<a id="slow-query-log"></a>

### Slow query log

<sub>[permalink](https://asimcreative.github.io/mysql-cheatsheet/#slow-query-log)</sub>

Log statements slower than a threshold, then summarize the log with mysqldumpslow.

```sql
SET GLOBAL slow_query_log = ON;
SET GLOBAL long_query_time = 1;            -- seconds, decimals allowed
SET GLOBAL log_queries_not_using_indexes = ON;

SELECT @@global.slow_query_log, @@global.long_query_time, @@global.log_queries_not_using_indexes;
```

Result:

```text
+-------------------------+--------------------------+----------------------------------------+
| @@global.slow_query_log | @@global.long_query_time | @@global.log_queries_not_using_indexes |
+-------------------------+--------------------------+----------------------------------------+
|                       1 |                 1.000000 |                                      1 |
+-------------------------+--------------------------+----------------------------------------+
```

- Find the file with `SELECT @@slow_query_log_file;`. Summarize it with `mysqldumpslow -s t -t 10 /path/to/slow.log` (top 10 by total time).
- `long_query_time` only applies to new connections; reconnect to see the effect in your own session.

<a id="top-queries"></a>

### Most expensive queries (sys schema)

<sub>[permalink](https://asimcreative.github.io/mysql-cheatsheet/#top-queries)</sub>

Statements ranked by total latency, from performance\_schema via the sys views.

```sql
SELECT query, exec_count, total_latency, rows_examined_avg
FROM sys.statement_analysis
ORDER BY total_latency DESC
LIMIT 5;
```

- `sys.statements_with_full_table_scans` and `sys.statements_with_sorting` point at missing indexes.

<a id="server-status"></a>

### Connections and uptime

<sub>[permalink](https://asimcreative.github.io/mysql-cheatsheet/#server-status)</sub>

Quick health numbers from SHOW GLOBAL STATUS.

```sql
SHOW GLOBAL STATUS
WHERE variable_name IN ('Uptime', 'Threads_connected', 'Threads_running',
                        'Max_used_connections', 'Aborted_connects', 'Slow_queries');
```

- If `Max_used_connections` is close to `max_connections`, look for connection leaks before raising the limit.

<a id="binary-log-status"></a>

### Binary logs

<sub>[permalink](https://asimcreative.github.io/mysql-cheatsheet/#binary-log-status)</sub>

Binary logging is on by default since 8.0. Check the current file and purge old ones safely.

```sql
SELECT @@log_bin, @@binlog_expire_logs_seconds;
SHOW BINARY LOGS;
-- PURGE BINARY LOGS BEFORE NOW() - INTERVAL 3 DAY;
```

- `SHOW MASTER STATUS` was replaced by `SHOW BINARY LOG STATUS` in 8.2; MySQL 8.4 only accepts the new form.
- Never delete binlog files by hand. Set `binlog_expire_logs_seconds` (default 30 days) or use `PURGE BINARY LOGS`.

## Common gotchas

Surprises that bite in production, each with the real error or result.

<a id="null-equality"></a>

### = NULL never matches

<sub>[permalink](https://asimcreative.github.io/mysql-cheatsheet/#null-equality)</sub>

Any comparison with NULL is NULL (unknown), which WHERE treats as false.

```sql
SELECT COUNT(*) AS with_equals  FROM customers WHERE city = NULL;
SELECT COUNT(*) AS with_is_null FROM customers WHERE city IS NULL;
SELECT COUNT(*) AS not_lahore   FROM customers WHERE city <> 'Lahore';
```

Result:

```text
+-------------+
| with_equals |
+-------------+
|           0 |
+-------------+
+--------------+
| with_is_null |
+--------------+
|            1 |
+--------------+
+------------+
| not_lahore |
+------------+
|          2 |
+------------+
```

- The last query returns 2, not 3: the customer with a NULL city is neither equal nor unequal to Lahore. Add `OR city IS NULL` if you want it.

<a id="not-in-null"></a>

### NOT IN with a NULL in the list returns nothing

<sub>[permalink](https://asimcreative.github.io/mysql-cheatsheet/#not-in-null)</sub>

If the subquery yields a NULL, `x NOT IN (...)` is never true. `NOT EXISTS` behaves as expected.

```sql
SELECT COUNT(*) AS not_in
FROM customers
WHERE id NOT IN (SELECT 2 UNION SELECT NULL);

SELECT COUNT(*) AS not_exists
FROM customers c
WHERE NOT EXISTS (
  SELECT 1 FROM (SELECT 2 AS id UNION SELECT NULL) x WHERE x.id = c.id
);
```

Result:

```text
+--------+
| not_in |
+--------+
|      0 |
+--------+
+------------+
| not_exists |
+------------+
|          4 |
+------------+
```

<a id="string-number-comparison"></a>

### Comparing strings with numbers

<sub>[permalink](https://asimcreative.github.io/mysql-cheatsheet/#string-number-comparison)</sub>

MySQL converts the string to a number: `'abc' = 0` is true and `'12abc' = 12` is true, with warnings.

```sql
SELECT 'abc' = 0 AS abc_is_zero, '12abc' = 12 AS prefix_match, '1e2' = 100 AS scientific;
```

Result:

```text
+-------------+--------------+------------+
| abc_is_zero | prefix_match | scientific |
+-------------+--------------+------------+
|           1 |            1 |          1 |
+-------------+--------------+------------+
Warning (Code 1292): Truncated incorrect DOUBLE value: 'abc'
Warning (Code 1292): Truncated incorrect DOUBLE value: '12abc'
```

- This also means `WHERE varchar_col = 0` matches every non-numeric value. Compare strings with quoted strings.

<a id="utf8-vs-utf8mb4"></a>

### utf8 is not real UTF-8

<sub>[permalink](https://asimcreative.github.io/mysql-cheatsheet/#utf8-vs-utf8mb4)</sub>

`utf8` (an alias of `utf8mb3`) stores at most 3 bytes per character, so emoji and some CJK characters fail.

```sql
CREATE TABLE legacy (msg VARCHAR(20)) CHARACTER SET utf8mb3;
INSERT INTO legacy VALUES ('Shabash 👍');
```

Result:

```text
Warning (Code 1287): 'utf8mb3' is deprecated and will be removed in a future release. Please use utf8mb4 instead
ERROR 1366 (HY000): Incorrect string value: '\xF0\x9F\x91\x8D' for column 'msg' at row 1
```

- Convert old tables with `ALTER TABLE t CONVERT TO CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci;` and set the connection charset to utf8mb4 too (PDO: `charset=utf8mb4` in the DSN).

<a id="collation-case-accents"></a>

### Comparisons ignore case and accents by default

<sub>[permalink](https://asimcreative.github.io/mysql-cheatsheet/#collation-case-accents)</sub>

With `utf8mb4_0900_ai_ci`, `'Ayesha' = 'AYESHA'` and `'café' = 'cafe'` are both true.

```sql
SELECT 'Ayesha' = 'AYESHA'                         AS case_insensitive,
       'café' = 'cafe'                             AS accent_insensitive,
       'Ayesha' = 'AYESHA' COLLATE utf8mb4_0900_as_cs AS case_sensitive,
       'Ayesha' = 'AYESHA' COLLATE utf8mb4_bin     AS binary_collation;
```

Result:

```text
+------------------+--------------------+----------------+------------------+
| case_insensitive | accent_insensitive | case_sensitive | binary_collation |
+------------------+--------------------+----------------+------------------+
|                1 |                  1 |              0 |                0 |
+------------------+--------------------+----------------+------------------+
```

- A UNIQUE index follows the collation too: `a@x.com` and `A@x.com` count as duplicates.

<a id="trailing-spaces"></a>

### Trailing spaces: PAD SPACE vs NO PAD

<sub>[permalink](https://asimcreative.github.io/mysql-cheatsheet/#trailing-spaces)</sub>

MySQL 8 `_0900_` collations compare trailing spaces; older collations ignore them.

```sql
SELECT 'a' = 'a '                                  AS utf8mb4_0900_ai_ci,
       'a' = 'a ' COLLATE utf8mb4_general_ci       AS utf8mb4_general_ci;
```

Result:

```text
+--------------------+--------------------+
| utf8mb4_0900_ai_ci | utf8mb4_general_ci |
+--------------------+--------------------+
|                  0 |                  1 |
+--------------------+--------------------+
```

- Upgrading from 5.7 (`utf8mb4_general_ci` or `_unicode_ci`) to the 8.0 default collation can change results and unique key behaviour.

<a id="unsigned-subtraction"></a>

### UNSIGNED subtraction below zero is an error

<sub>[permalink](https://asimcreative.github.io/mysql-cheatsheet/#unsigned-subtraction)</sub>

In strict mode an UNSIGNED result cannot go negative, so `stock - qty` can fail.

```sql
SELECT qty - 2 FROM order_items WHERE order_id = 1 AND product_id = 1;
```

Result:

```text
ERROR 1690 (22003): BIGINT UNSIGNED value is out of range in '(`cheatsheet_verify`.`order_items`.`qty` - 2)'
```

- Cast first (`CAST(qty AS SIGNED) - 2`), or guard with `WHERE qty >= 2` in updates.

<a id="division"></a>

### Division: /, DIV, % and division by zero

<sub>[permalink](https://asimcreative.github.io/mysql-cheatsheet/#division)</sub>

`/` always returns a decimal, `DIV` an integer, and dividing by zero gives NULL plus a warning.

```sql
SELECT 7 / 2 AS slash, 7 DIV 2 AS div_op, 7 % 2 AS modulo, 1 / 0 AS by_zero;
```

Result:

```text
+--------+--------+--------+---------+
| slash  | div_op | modulo | by_zero |
+--------+--------+--------+---------+
| 3.5000 |      3 |      1 |    NULL |
+--------+--------+--------+---------+
Warning (Code 1365): Division by 0
```

- Inside INSERT or UPDATE in strict mode with `ERROR_FOR_DIVISION_BY_ZERO`, division by zero is an error instead.

<a id="group-concat-truncation"></a>

### GROUP\_CONCAT silently truncates

<sub>[permalink](https://asimcreative.github.io/mysql-cheatsheet/#group-concat-truncation)</sub>

The result is cut at `group_concat_max_len` bytes (1024 by default) with only a warning.

```sql
SET SESSION group_concat_max_len = 20;
SELECT GROUP_CONCAT(name ORDER BY id) AS names FROM customers;
```

Result:

```text
+----------------------+
| names                |
+----------------------+
| Ayesha Khan,Bilal Ah |
+----------------------+
Warning (Code 1260): Row 2 was cut by GROUP_CONCAT()
```

<a id="auto-increment-gaps"></a>

### AUTO\_INCREMENT values have gaps

<sub>[permalink](https://asimcreative.github.io/mysql-cheatsheet/#auto-increment-gaps)</sub>

Ids used by rolled-back or failed inserts are not reused. Never rely on ids being consecutive.

```sql
START TRANSACTION;
INSERT INTO customers (name, email) VALUES ('Ghost', 'ghost@example.com');
ROLLBACK;

INSERT INTO customers (name, email) VALUES ('Real', 'real@example.com');
SELECT id, name FROM customers WHERE id > 5;
```

Result:

```text
+----+------+
| id | name |
+----+------+
|  7 | Real |
+----+------+
```

- Since 8.0 the counter is persisted across restarts, so it no longer drops back to `MAX(id) + 1` after a restart.

<a id="reserved-words"></a>

### New reserved words in MySQL 8

<sub>[permalink](https://asimcreative.github.io/mysql-cheatsheet/#reserved-words)</sub>

Words such as `groups`, `rank`, `row_number` and `lead` became reserved, breaking old table and column names.

```sql
CREATE TABLE groups (id INT);

CREATE TABLE `groups` (id INT, `rank` INT);
SELECT COUNT(*) AS ok FROM `groups`;
```

Result:

```text
ERROR 1064 (42000): You have an error in your SQL syntax; check the manual that corresponds to your MySQL server version for the right syntax to use near 'groups (id INT)' at line 1
+----+
| ok |
+----+
|  0 |
+----+
```

- Quote identifiers with backticks, or rename them. ORMs like Eloquent quote column names for you.

<a id="between-datetime"></a>

### BETWEEN on DATETIME misses the last day

<sub>[permalink](https://asimcreative.github.io/mysql-cheatsheet/#between-datetime)</sub>

`BETWEEN '2026-06-01' AND '2026-06-15'` stops at 00:00 on the 15th. Use a half-open range.

```sql
SELECT COUNT(*) AS with_between
FROM orders
WHERE created_at BETWEEN '2026-06-01' AND '2026-06-15';

SELECT COUNT(*) AS half_open
FROM orders
WHERE created_at >= '2026-06-01' AND created_at < '2026-06-16';
```

Result:

```text
+--------------+
| with_between |
+--------------+
|            1 |
+--------------+
+-----------+
| half_open |
+-----------+
|         2 |
+-----------+
```

<a id="strict-mode-errors"></a>

### Strict mode rejects bad data (good)

<sub>[permalink](https://asimcreative.github.io/mysql-cheatsheet/#strict-mode-errors)</sub>

With `STRICT_TRANS_TABLES` (default) too-long strings and invalid dates are errors, not silent truncation.

```sql
INSERT INTO customers (name, email) VALUES (REPEAT('x', 101), 'long@example.com');
```

Result:

```text
ERROR 1406 (22001): Data too long for column 'name' at row 1
```

- Zero dates (`'0000-00-00'`) are rejected too (`NO_ZERO_DATE`). Use NULL for "no date".
- Do not "fix" errors by removing strict mode in production; you would be storing corrupted data.

<a id="limit-in-subquery"></a>

### LIMIT inside an IN subquery

<sub>[permalink](https://asimcreative.github.io/mysql-cheatsheet/#limit-in-subquery)</sub>

MySQL does not support `IN (SELECT ... LIMIT n)`. Wrap the subquery in a derived table or use a join.

```sql
SELECT name FROM products
WHERE id IN (SELECT product_id FROM order_items ORDER BY qty DESC LIMIT 2);

SELECT name FROM products
WHERE id IN (
  SELECT product_id FROM (
    SELECT product_id FROM order_items ORDER BY qty DESC, product_id LIMIT 2
  ) AS top_items
)
ORDER BY id;
```

Result:

```text
ERROR 1235 (42000): This version of MySQL doesn't yet support 'LIMIT & IN/ALL/ANY/SOME subquery'
+---------------------+
| name                |
+---------------------+
| Mechanical Keyboard |
| HDMI Cable          |
+---------------------+
```

<a id="update-same-table-subquery"></a>

### Updating a table you also select from

<sub>[permalink](https://asimcreative.github.io/mysql-cheatsheet/#update-same-table-subquery)</sub>

A subquery on the target table in UPDATE/DELETE gives error 1093. Join to a derived table instead.

```sql
UPDATE products
SET price = price * 0.9
WHERE price > (SELECT AVG(price) FROM products);

UPDATE products p
JOIN (SELECT AVG(price) AS avg_price FROM products) a
SET p.price = p.price * 0.9
WHERE p.price > a.avg_price;

SELECT sku, price FROM products ORDER BY id;
```

Result:

```text
ERROR 1093 (HY000): You can't specify target table 'products' for update in FROM clause
+-------+----------+
| sku   | price    |
+-------+----------+
| KB-01 |  8500.00 |
| MS-02 |  2500.00 |
| MN-27 | 49500.00 |
| HD-01 |  4200.00 |
| CB-03 |   900.00 |
+-------+----------+
```

- The aggregate makes the derived table materialized, which is what allows it.

<a id="order-by-limit-nondeterministic"></a>

### ORDER BY on non-unique columns is not stable

<sub>[permalink](https://asimcreative.github.io/mysql-cheatsheet/#order-by-limit-nondeterministic)</sub>

With ties, MySQL may return tied rows in any order, so pages can repeat or skip rows.

```sql
-- Two employees earn 320000: their order is not guaranteed
SELECT name, salary FROM employees ORDER BY salary DESC LIMIT 3;

-- Add a unique tie-breaker for stable pages
SELECT name, salary FROM employees ORDER BY salary DESC, id LIMIT 3;
```

---

Built by [Muhammad Asim Saleem](https://www.asimsaleem.dev). Code: MIT. Content: CC BY 4.0.
