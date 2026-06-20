-- =====================================================================
-- GROCERY MANAGEMENT APPLICATION
-- File: 01_schema.sql
-- Purpose: Database creation, tables, constraints, indexes, views
-- Engine: MySQL 8.0+
-- =====================================================================

DROP DATABASE IF EXISTS grocery_app;
CREATE DATABASE grocery_app CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE grocery_app;

-- ---------------------------------------------------------------------
-- 1. CATEGORY
-- ---------------------------------------------------------------------
CREATE TABLE category (
    category_id     INT AUTO_INCREMENT PRIMARY KEY,
    category_name   VARCHAR(60) NOT NULL UNIQUE,
    description     VARCHAR(255)
);

-- ---------------------------------------------------------------------
-- 2. SUPPLIER
-- ---------------------------------------------------------------------
CREATE TABLE supplier (
    supplier_id     INT AUTO_INCREMENT PRIMARY KEY,
    name            VARCHAR(100) NOT NULL,
    contact_no      VARCHAR(15) NOT NULL,
    address         VARCHAR(255)
);

-- ---------------------------------------------------------------------
-- 3. CUSTOMER
-- ---------------------------------------------------------------------
CREATE TABLE customer (
    customer_id      INT AUTO_INCREMENT PRIMARY KEY,
    name             VARCHAR(100) NOT NULL,
    email            VARCHAR(100) NOT NULL UNIQUE,
    phone            VARCHAR(15) NOT NULL UNIQUE,
    address          VARCHAR(255),
    registered_date  DATE NOT NULL DEFAULT (CURRENT_DATE)
);

-- ---------------------------------------------------------------------
-- 4. DELIVERY_AGENT
-- ---------------------------------------------------------------------
CREATE TABLE delivery_agent (
    agent_id     INT AUTO_INCREMENT PRIMARY KEY,
    name         VARCHAR(100) NOT NULL,
    phone        VARCHAR(15) NOT NULL UNIQUE,
    vehicle_no   VARCHAR(20) NOT NULL
);

-- ---------------------------------------------------------------------
-- 5. PRODUCT  (N:1 with CATEGORY, N:1 with SUPPLIER)
-- ---------------------------------------------------------------------
CREATE TABLE product (
    product_id     INT AUTO_INCREMENT PRIMARY KEY,
    product_name   VARCHAR(100) NOT NULL,
    price           DECIMAL(10,2) NOT NULL CHECK (price >= 0),
    stock           INT NOT NULL DEFAULT 0 CHECK (stock >= 0),
    category_id     INT NOT NULL,
    supplier_id     INT NOT NULL,
    CONSTRAINT fk_product_category FOREIGN KEY (category_id)
        REFERENCES category(category_id) ON UPDATE CASCADE ON DELETE RESTRICT,
    CONSTRAINT fk_product_supplier FOREIGN KEY (supplier_id)
        REFERENCES supplier(supplier_id) ON UPDATE CASCADE ON DELETE RESTRICT
);

-- ---------------------------------------------------------------------
-- 6. ORDERS  (N:1 with CUSTOMER, N:1 with DELIVERY_AGENT)
--    Renamed from ORDER -> orders ("ORDER" is a reserved keyword)
-- ---------------------------------------------------------------------
CREATE TABLE orders (
    order_id        INT AUTO_INCREMENT PRIMARY KEY,
    order_date      DATE NOT NULL DEFAULT (CURRENT_DATE),
    total_amount    DECIMAL(10,2) NOT NULL DEFAULT 0 CHECK (total_amount >= 0),
    status          ENUM('PLACED','CONFIRMED','SHIPPED','DELIVERED','CANCELLED')
                        NOT NULL DEFAULT 'PLACED',
    customer_id     INT NOT NULL,
    agent_id        INT,                       -- nullable until assigned
    CONSTRAINT fk_orders_customer FOREIGN KEY (customer_id)
        REFERENCES customer(customer_id) ON UPDATE CASCADE ON DELETE RESTRICT,
    CONSTRAINT fk_orders_agent FOREIGN KEY (agent_id)
        REFERENCES delivery_agent(agent_id) ON UPDATE CASCADE ON DELETE SET NULL
);

-- ---------------------------------------------------------------------
-- 7. ORDER_ITEM  (composite key, N:1 with ORDERS, N:1 with PRODUCT)
-- ---------------------------------------------------------------------
CREATE TABLE order_item (
    order_id     INT NOT NULL,
    product_id   INT NOT NULL,
    quantity     INT NOT NULL CHECK (quantity > 0),
    price        DECIMAL(10,2) NOT NULL CHECK (price >= 0),  -- price at time of sale
    PRIMARY KEY (order_id, product_id),
    CONSTRAINT fk_orderitem_order FOREIGN KEY (order_id)
        REFERENCES orders(order_id) ON UPDATE CASCADE ON DELETE CASCADE,
    CONSTRAINT fk_orderitem_product FOREIGN KEY (product_id)
        REFERENCES product(product_id) ON UPDATE CASCADE ON DELETE RESTRICT
);

-- ---------------------------------------------------------------------
-- 8. PAYMENT  (1:1 with ORDERS)
-- ---------------------------------------------------------------------
CREATE TABLE payment (
    payment_id      INT AUTO_INCREMENT PRIMARY KEY,
    order_id        INT NOT NULL UNIQUE,         -- UNIQUE enforces 1:1
    amount          DECIMAL(10,2) NOT NULL CHECK (amount >= 0),
    payment_mode    ENUM('CASH','CARD','UPI','NET_BANKING','WALLET') NOT NULL,
    payment_status  ENUM('PENDING','SUCCESS','FAILED','REFUNDED') NOT NULL DEFAULT 'PENDING',
    payment_date    DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_payment_order FOREIGN KEY (order_id)
        REFERENCES orders(order_id) ON UPDATE CASCADE ON DELETE CASCADE
);

-- =====================================================================
-- INDEXES (beyond those auto-created for PK/UNIQUE/FK)
-- =====================================================================
CREATE INDEX idx_product_category ON product(category_id);
CREATE INDEX idx_product_supplier ON product(supplier_id);
CREATE INDEX idx_orders_customer   ON orders(customer_id);
CREATE INDEX idx_orders_agent      ON orders(agent_id);
CREATE INDEX idx_orders_date       ON orders(order_date);
CREATE INDEX idx_orderitem_product ON order_item(product_id);

-- =====================================================================
-- ALTER OPERATIONS (demonstrating ALTER usage as required)
-- =====================================================================
ALTER TABLE customer ADD COLUMN loyalty_points INT NOT NULL DEFAULT 0;
ALTER TABLE product  ADD COLUMN is_active TINYINT(1) NOT NULL DEFAULT 1;
ALTER TABLE orders    MODIFY COLUMN status ENUM('PLACED','CONFIRMED','SHIPPED','DELIVERED','CANCELLED','RETURNED')
                        NOT NULL DEFAULT 'PLACED';

-- =====================================================================
-- VIEWS
-- =====================================================================

-- View 1: Order summary with customer & payment info
CREATE VIEW vw_order_summary AS
SELECT
    o.order_id,
    c.name          AS customer_name,
    o.order_date,
    o.status,
    o.total_amount,
    p.payment_mode,
    p.payment_status
FROM orders o
JOIN customer c ON o.customer_id = c.customer_id
LEFT JOIN payment p ON p.order_id = o.order_id;

-- View 2: Product catalog with category & supplier
CREATE VIEW vw_product_catalog AS
SELECT
    pr.product_id,
    pr.product_name,
    pr.price,
    pr.stock,
    cat.category_name,
    sup.name AS supplier_name
FROM product pr
JOIN category cat ON pr.category_id = cat.category_id
JOIN supplier sup ON pr.supplier_id = sup.supplier_id;

-- View 3: Revenue per product (aggregate view)
CREATE VIEW vw_product_revenue AS
SELECT
    pr.product_id,
    pr.product_name,
    SUM(oi.quantity)              AS units_sold,
    SUM(oi.quantity * oi.price)   AS total_revenue
FROM order_item oi
JOIN product pr ON oi.product_id = pr.product_id
GROUP BY pr.product_id, pr.product_name;

-- View 4: Customer order count & spend
CREATE VIEW vw_customer_spend AS
SELECT
    c.customer_id,
    c.name,
    COUNT(o.order_id)          AS total_orders,
    COALESCE(SUM(o.total_amount), 0) AS total_spent
FROM customer c
LEFT JOIN orders o ON o.customer_id = c.customer_id
GROUP BY c.customer_id, c.name;
