-- Sample "shop" schema used by the examples in this cheat sheet.
-- Load it into an empty database to follow along:
--   mysql -u root -p -e "CREATE DATABASE shop"
--   mysql -u root -p shop < sql/sample-schema.sql

CREATE TABLE customers (
  id         INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  name       VARCHAR(100) NOT NULL,
  email      VARCHAR(190) NOT NULL UNIQUE,
  city       VARCHAR(60)  NULL,
  created_at DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE products (
  id         INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  sku        VARCHAR(32)   NOT NULL UNIQUE,
  name       VARCHAR(120)  NOT NULL,
  category   VARCHAR(40)   NOT NULL,
  price      DECIMAL(10,2) NOT NULL,
  stock      INT           NOT NULL DEFAULT 0,
  attributes JSON          NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE orders (
  id          INT UNSIGNED  NOT NULL AUTO_INCREMENT PRIMARY KEY,
  customer_id INT UNSIGNED  NOT NULL,
  status      ENUM('pending','paid','shipped','cancelled') NOT NULL DEFAULT 'pending',
  total       DECIMAL(10,2) NOT NULL DEFAULT 0,
  created_at  DATETIME      NOT NULL,
  CONSTRAINT fk_orders_customer FOREIGN KEY (customer_id) REFERENCES customers (id),
  INDEX idx_orders_status_created (status, created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE order_items (
  order_id   INT UNSIGNED  NOT NULL,
  product_id INT UNSIGNED  NOT NULL,
  qty        INT UNSIGNED  NOT NULL,
  unit_price DECIMAL(10,2) NOT NULL,
  PRIMARY KEY (order_id, product_id),
  CONSTRAINT fk_items_order   FOREIGN KEY (order_id)   REFERENCES orders (id) ON DELETE CASCADE,
  CONSTRAINT fk_items_product FOREIGN KEY (product_id) REFERENCES products (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE employees (
  id         INT UNSIGNED  NOT NULL PRIMARY KEY,
  name       VARCHAR(100)  NOT NULL,
  department VARCHAR(40)   NOT NULL,
  salary     DECIMAL(10,2) NOT NULL,
  manager_id INT UNSIGNED  NULL,
  CONSTRAINT fk_employees_manager FOREIGN KEY (manager_id) REFERENCES employees (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

INSERT INTO customers (id, name, email, city, created_at) VALUES
  (1, 'Ayesha Khan',  'ayesha@example.com', 'Lahore',     '2026-01-05 10:00:00'),
  (2, 'Bilal Ahmed',  'bilal@example.com',  'Karachi',    '2026-02-11 12:30:00'),
  (3, 'Sara Malik',   'sara@example.com',   'Lahore',     '2026-03-20 09:15:00'),
  (4, 'Usman Tariq',  'usman@example.com',  'Islamabad',  '2026-04-02 16:45:00'),
  (5, 'Hina Raza',    'hina@example.com',   NULL,         '2026-05-18 08:00:00');

INSERT INTO products (id, sku, name, category, price, stock, attributes) VALUES
  (1, 'KB-01',  'Mechanical Keyboard', 'peripherals', 8500.00, 12, '{"color": "black", "switches": "brown", "wireless": false}'),
  (2, 'MS-02',  'Wireless Mouse',      'peripherals', 2500.00, 40, '{"color": "white", "dpi": 1600, "wireless": true}'),
  (3, 'MN-27',  '27in Monitor',        'displays',   55000.00,  5, '{"size": 27, "panel": "IPS", "ports": ["HDMI", "DP"]}'),
  (4, 'HD-01',  'USB-C Hub',           'accessories', 4200.00,  0, NULL),
  (5, 'CB-03',  'HDMI Cable',          'accessories',  900.00, 75, '{"length_m": 2}');

INSERT INTO orders (id, customer_id, status, total, created_at) VALUES
  (1, 1, 'paid',      11000.00, '2026-06-01 10:00:00'),
  (2, 1, 'shipped',   55000.00, '2026-06-15 14:20:00'),
  (3, 2, 'paid',       3400.00, '2026-06-20 11:05:00'),
  (4, 3, 'pending',    8500.00, '2026-07-02 18:40:00'),
  (5, 3, 'cancelled',  2500.00, '2026-07-03 09:00:00'),
  (6, 4, 'paid',      59200.00, '2026-07-10 13:30:00'),
  (7, 2, 'shipped',    1800.00, '2026-08-01 17:00:00');

INSERT INTO order_items (order_id, product_id, qty, unit_price) VALUES
  (1, 1, 1, 8500.00), (1, 2, 1, 2500.00),
  (2, 3, 1, 55000.00),
  (3, 2, 1, 2500.00), (3, 5, 1, 900.00),
  (4, 1, 1, 8500.00),
  (5, 2, 1, 2500.00),
  (6, 3, 1, 55000.00), (6, 4, 1, 4200.00),
  (7, 5, 2, 900.00);

INSERT INTO employees (id, name, department, salary, manager_id) VALUES
  (1, 'Zara (CEO)',   'management',  900000.00, NULL),
  (2, 'Imran',        'engineering', 450000.00, 1),
  (3, 'Fatima',       'engineering', 320000.00, 2),
  (4, 'Ali',          'engineering', 320000.00, 2),
  (5, 'Nadia',        'sales',       280000.00, 1),
  (6, 'Kamran',       'sales',       210000.00, 5),
  (7, 'Mehwish',      'engineering', 250000.00, 3);
