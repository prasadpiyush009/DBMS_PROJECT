require('dotenv').config();
const express = require('express');
const mysql = require('mysql2/promise');
const cors = require('cors');
const path = require('path');

const app = express();
app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

const pool = mysql.createPool({
  host: process.env.DB_HOST || 'localhost',
  user: process.env.DB_USER || 'root',
  password: process.env.DB_PASSWORD || '',
  database: process.env.DB_NAME || 'grocery_app',
  waitForConnections: true,
  connectionLimit: 10
});

// ---------- DASHBOARD ----------
app.get('/api/dashboard', async (req, res) => {
  try {
    const [[stats]] = await pool.query(`
      SELECT
        (SELECT COUNT(*) FROM customer) AS total_customers,
        (SELECT COUNT(*) FROM product) AS total_products,
        (SELECT COUNT(*) FROM orders) AS total_orders,
        (SELECT COALESCE(SUM(total_amount),0) FROM orders WHERE status != 'CANCELLED') AS total_revenue
    `);
    const [topProducts] = await pool.query(`
      SELECT * FROM vw_product_revenue ORDER BY total_revenue DESC LIMIT 5
    `);
    const [topCustomers] = await pool.query(`
      SELECT * FROM vw_customer_spend ORDER BY total_spent DESC LIMIT 5
    `);
    res.json({ stats, topProducts, topCustomers });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ---------- CATEGORIES ----------
app.get('/api/categories', async (req, res) => {
  try {
    const [rows] = await pool.query('SELECT * FROM category ORDER BY category_name');
    res.json(rows);
  } catch (err) { res.status(500).json({ error: err.message }); }
});

// ---------- SUPPLIERS ----------
app.get('/api/suppliers', async (req, res) => {
  try {
    const [rows] = await pool.query('SELECT * FROM supplier ORDER BY name');
    res.json(rows);
  } catch (err) { res.status(500).json({ error: err.message }); }
});

// ---------- PRODUCTS ----------
app.get('/api/products', async (req, res) => {
  try {
    const [rows] = await pool.query('SELECT * FROM vw_product_catalog ORDER BY product_name');
    res.json(rows);
  } catch (err) { res.status(500).json({ error: err.message }); }
});

app.post('/api/products', async (req, res) => {
  try {
    const { product_name, price, stock, category_id, supplier_id } = req.body;
    const [result] = await pool.query(
      'INSERT INTO product (product_name, price, stock, category_id, supplier_id) VALUES (?,?,?,?,?)',
      [product_name, price, stock, category_id, supplier_id]
    );
    res.status(201).json({ product_id: result.insertId });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

app.put('/api/products/:id', async (req, res) => {
  try {
    const { product_name, price, stock, category_id, supplier_id } = req.body;
    await pool.query(
      'UPDATE product SET product_name=?, price=?, stock=?, category_id=?, supplier_id=? WHERE product_id=?',
      [product_name, price, stock, category_id, supplier_id, req.params.id]
    );
    res.json({ message: 'Product updated' });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

app.delete('/api/products/:id', async (req, res) => {
  try {
    await pool.query('DELETE FROM product WHERE product_id=?', [req.params.id]);
    res.json({ message: 'Product deleted' });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

// ---------- CUSTOMERS ----------
app.get('/api/customers', async (req, res) => {
  try {
    const [rows] = await pool.query('SELECT * FROM customer ORDER BY name');
    res.json(rows);
  } catch (err) { res.status(500).json({ error: err.message }); }
});

app.post('/api/customers', async (req, res) => {
  try {
    const { name, email, phone, address } = req.body;
    const [result] = await pool.query(
      'INSERT INTO customer (name, email, phone, address) VALUES (?,?,?,?)',
      [name, email, phone, address]
    );
    res.status(201).json({ customer_id: result.insertId });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

// ---------- DELIVERY AGENTS ----------
app.get('/api/agents', async (req, res) => {
  try {
    const [rows] = await pool.query('SELECT * FROM delivery_agent ORDER BY name');
    res.json(rows);
  } catch (err) { res.status(500).json({ error: err.message }); }
});

// ---------- ORDERS ----------
app.get('/api/orders', async (req, res) => {
  try {
    const [rows] = await pool.query('SELECT * FROM vw_order_summary ORDER BY order_id DESC');
    res.json(rows);
  } catch (err) { res.status(500).json({ error: err.message }); }
});

app.get('/api/orders/:id', async (req, res) => {
  try {
    const [[order]] = await pool.query(`
      SELECT o.*, c.name AS customer_name, c.phone, c.address
      FROM orders o JOIN customer c ON o.customer_id = c.customer_id
      WHERE o.order_id = ?`, [req.params.id]);
    if (!order) return res.status(404).json({ error: 'Order not found' });

    const [items] = await pool.query(`
      SELECT oi.*, p.product_name
      FROM order_item oi JOIN product p ON oi.product_id = p.product_id
      WHERE oi.order_id = ?`, [req.params.id]);

    const [[paymentInfo]] = await pool.query('SELECT * FROM payment WHERE order_id=?', [req.params.id]);

    res.json({ order, items, payment: paymentInfo || null });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

// Create a new order with items (transaction)
app.post('/api/orders', async (req, res) => {
  const { customer_id, agent_id, items, payment_mode } = req.body;
  // items = [{ product_id, quantity }]
  if (!items || items.length === 0) {
    return res.status(400).json({ error: 'Order must contain at least one item' });
  }

  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();

    // fetch current prices & stock
    const productIds = items.map(i => i.product_id);
    const [products] = await conn.query(
      `SELECT product_id, price, stock FROM product WHERE product_id IN (${productIds.map(() => '?').join(',')})`,
      productIds
    );
    const priceMap = {};
    products.forEach(p => priceMap[p.product_id] = p);

    let total = 0;
    for (const item of items) {
      const p = priceMap[item.product_id];
      if (!p) throw new Error(`Product ${item.product_id} not found`);
      if (p.stock < item.quantity) throw new Error(`Insufficient stock for product ${item.product_id}`);
      total += p.price * item.quantity;
    }

    const [orderResult] = await conn.query(
      'INSERT INTO orders (order_date, total_amount, status, customer_id, agent_id) VALUES (CURDATE(), ?, ?, ?, ?)',
      [total, 'PLACED', customer_id, agent_id || null]
    );
    const orderId = orderResult.insertId;

    for (const item of items) {
      const p = priceMap[item.product_id];
      await conn.query(
        'INSERT INTO order_item (order_id, product_id, quantity, price) VALUES (?,?,?,?)',
        [orderId, item.product_id, item.quantity, p.price]
      );
      await conn.query(
        'UPDATE product SET stock = stock - ? WHERE product_id = ?',
        [item.quantity, item.product_id]
      );
    }

    if (payment_mode) {
      await conn.query(
        'INSERT INTO payment (order_id, amount, payment_mode, payment_status) VALUES (?,?,?,?)',
        [orderId, total, payment_mode, 'SUCCESS']
      );
      await conn.query('UPDATE orders SET status = ? WHERE order_id = ?', ['CONFIRMED', orderId]);
    }

    await conn.commit();
    res.status(201).json({ order_id: orderId, total_amount: total });
  } catch (err) {
    await conn.rollback();
    res.status(400).json({ error: err.message });
  } finally {
    conn.release();
  }
});

app.put('/api/orders/:id/status', async (req, res) => {
  try {
    const { status } = req.body;
    await pool.query('UPDATE orders SET status=? WHERE order_id=?', [status, req.params.id]);
    res.json({ message: 'Order status updated' });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log(`Grocery Management Server running on http://localhost:${PORT}`));
