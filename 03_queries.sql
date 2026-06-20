-- =====================================================================
-- File: 03_queries.sql
-- Purpose: Demonstrate advanced SQL usage (Joins, Nested Queries,
--          Aggregate Functions, GROUP BY/HAVING, View usage)
-- =====================================================================
USE grocery_app;

-- ---------------------------------------------------------------------
-- A. JOIN QUERIES
-- ---------------------------------------------------------------------

-- A1. Inner join: list every order with customer name and order status
SELECT o.order_id, c.name AS customer_name, o.order_date, o.status, o.total_amount
FROM orders o
INNER JOIN customer c ON o.customer_id = c.customer_id
ORDER BY o.order_date;

-- A2. Multi-table join: order items with product, category and supplier details
SELECT oi.order_id, p.product_name, cat.category_name, sup.name AS supplier_name,
       oi.quantity, oi.price, (oi.quantity * oi.price) AS line_total
FROM order_item oi
JOIN product p   ON oi.product_id = p.product_id
JOIN category cat ON p.category_id = cat.category_id
JOIN supplier sup ON p.supplier_id = sup.supplier_id
ORDER BY oi.order_id;

-- A3. Left join: every delivery agent with the count of orders delivered
-- (agents with zero deliveries still appear)
SELECT da.agent_id, da.name, COUNT(o.order_id) AS orders_delivered
FROM delivery_agent da
LEFT JOIN orders o ON o.agent_id = da.agent_id AND o.status = 'DELIVERED'
GROUP BY da.agent_id, da.name
ORDER BY orders_delivered DESC;

-- A4. Join across orders -> payment to find unpaid / failed payments
SELECT o.order_id, c.name AS customer_name, o.status, p.payment_status
FROM orders o
JOIN customer c ON o.customer_id = c.customer_id
LEFT JOIN payment p ON p.order_id = o.order_id
WHERE p.payment_status IS NULL OR p.payment_status = 'FAILED';

-- ---------------------------------------------------------------------
-- B. NESTED (SUBQUERY) QUERIES
-- ---------------------------------------------------------------------

-- B1. Customers who have spent more than the average total order value
SELECT name, email
FROM customer
WHERE customer_id IN (
    SELECT customer_id
    FROM orders
    GROUP BY customer_id
    HAVING SUM(total_amount) > (
        SELECT AVG(total_amount) FROM orders
    )
);

-- B2. Products that have never been ordered (correlated NOT EXISTS)
SELECT p.product_id, p.product_name
FROM product p
WHERE NOT EXISTS (
    SELECT 1 FROM order_item oi WHERE oi.product_id = p.product_id
);

-- B3. Find the most expensive product in each category using a subquery
SELECT p.product_name, p.price, p.category_id
FROM product p
WHERE p.price = (
    SELECT MAX(p2.price)
    FROM product p2
    WHERE p2.category_id = p.category_id
);

-- B4. Orders whose total amount exceeds the average order amount of their own customer
SELECT o.order_id, o.customer_id, o.total_amount
FROM orders o
WHERE o.total_amount > (
    SELECT AVG(o2.total_amount)
    FROM orders o2
    WHERE o2.customer_id = o.customer_id
);

-- ---------------------------------------------------------------------
-- C. AGGREGATE FUNCTIONS
-- ---------------------------------------------------------------------

-- C1. Total revenue, average order value, number of orders
SELECT COUNT(*) AS total_orders,
       SUM(total_amount) AS total_revenue,
       ROUND(AVG(total_amount),2) AS avg_order_value,
       MIN(total_amount) AS smallest_order,
       MAX(total_amount) AS largest_order
FROM orders
WHERE status != 'CANCELLED';

-- C2. Stock value per category (price * stock aggregated)
SELECT cat.category_name, SUM(p.price * p.stock) AS inventory_value
FROM product p
JOIN category cat ON p.category_id = cat.category_id
GROUP BY cat.category_name
ORDER BY inventory_value DESC;

-- ---------------------------------------------------------------------
-- D. GROUP BY / HAVING
-- ---------------------------------------------------------------------

-- D1. Customers with more than 1 order, showing order count & total spend
SELECT c.customer_id, c.name, COUNT(o.order_id) AS order_count,
       SUM(o.total_amount) AS total_spent
FROM customer c
JOIN orders o ON o.customer_id = c.customer_id
GROUP BY c.customer_id, c.name
HAVING COUNT(o.order_id) > 1
ORDER BY total_spent DESC;

-- D2. Products that sold more than 10 total units across all orders
SELECT p.product_name, SUM(oi.quantity) AS total_units_sold
FROM order_item oi
JOIN product p ON oi.product_id = p.product_id
GROUP BY p.product_name
HAVING SUM(oi.quantity) > 10
ORDER BY total_units_sold DESC;

-- D3. Suppliers whose products generate average price above 200
SELECT sup.name, ROUND(AVG(p.price),2) AS avg_product_price, COUNT(p.product_id) AS num_products
FROM supplier sup
JOIN product p ON p.supplier_id = sup.supplier_id
GROUP BY sup.name
HAVING AVG(p.price) > 200
ORDER BY avg_product_price DESC;

-- ---------------------------------------------------------------------
-- E. VIEW-BASED QUERIES (using the views created in 01_schema.sql)
-- ---------------------------------------------------------------------

-- E1. Top 5 revenue-generating products (via vw_product_revenue)
SELECT * FROM vw_product_revenue
ORDER BY total_revenue DESC
LIMIT 5;

-- E2. Top 5 customers by total spend (via vw_customer_spend)
SELECT * FROM vw_customer_spend
ORDER BY total_spent DESC
LIMIT 5;

-- E3. Full order summary for a specific customer (via vw_order_summary)
SELECT * FROM vw_order_summary
WHERE customer_name = 'Aarav Sharma';

-- E4. Browse catalog of a specific category (via vw_product_catalog)
SELECT * FROM vw_product_catalog
WHERE category_name = 'Dairy & Eggs'
ORDER BY price;
