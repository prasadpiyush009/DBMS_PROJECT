const API = '/api';
let categories = [], suppliers = [], customers = [], agents = [], products = [];

// ---------- TAB SWITCHING ----------
document.querySelectorAll('.tab-btn').forEach(btn => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
    document.querySelectorAll('.tab-panel').forEach(p => p.classList.remove('active'));
    btn.classList.add('active');
    document.getElementById(btn.dataset.tab).classList.add('active');
    loadTab(btn.dataset.tab);
  });
});

function loadTab(tab) {
  if (tab === 'dashboard') loadDashboard();
  if (tab === 'products') loadProducts();
  if (tab === 'customers') loadCustomers();
  if (tab === 'new-order') loadNewOrderForm();
  if (tab === 'orders') loadOrders();
}

async function api(path, opts) {
  const res = await fetch(API + path, opts);
  if (!res.ok) {
    const err = await res.json().catch(() => ({ error: 'Request failed' }));
    throw new Error(err.error || 'Request failed');
  }
  return res.json();
}

function money(n) { return '₹' + Number(n).toFixed(2); }

// ---------- DASHBOARD ----------
async function loadDashboard() {
  try {
    const data = await api('/dashboard');
    document.getElementById('stat-customers').textContent = data.stats.total_customers;
    document.getElementById('stat-products').textContent = data.stats.total_products;
    document.getElementById('stat-orders').textContent = data.stats.total_orders;
    document.getElementById('stat-revenue').textContent = money(data.stats.total_revenue);

    const tp = document.querySelector('#top-products-table tbody');
    tp.innerHTML = data.topProducts.map(p =>
      `<tr><td>${p.product_name}</td><td>${p.units_sold}</td><td>${money(p.total_revenue)}</td></tr>`
    ).join('') || '<tr><td colspan="3">No data yet</td></tr>';

    const tc = document.querySelector('#top-customers-table tbody');
    tc.innerHTML = data.topCustomers.map(c =>
      `<tr><td>${c.name}</td><td>${c.total_orders}</td><td>${money(c.total_spent)}</td></tr>`
    ).join('') || '<tr><td colspan="3">No data yet</td></tr>';
  } catch (e) { console.error(e); }
}

// ---------- PRODUCTS ----------
async function loadProducts() {
  try {
    products = await api('/products');
    const tbody = document.querySelector('#products-table tbody');
    tbody.innerHTML = products.map(p => `
      <tr>
        <td>${p.product_id}</td>
        <td>${p.product_name}</td>
        <td>${p.category_name}</td>
        <td>${p.supplier_name}</td>
        <td>${money(p.price)}</td>
        <td>${p.stock}</td>
        <td><button class="btn-secondary" onclick="deleteProduct(${p.product_id})">Delete</button></td>
      </tr>`).join('');
  } catch (e) { console.error(e); }
}

async function deleteProduct(id) {
  if (!confirm('Delete this product?')) return;
  try { await api('/products/' + id, { method: 'DELETE' }); loadProducts(); }
  catch (e) { alert(e.message); }
}

document.getElementById('open-add-product').addEventListener('click', async () => {
  await ensureLookups();
  document.getElementById('np-category').innerHTML = categories.map(c => `<option value="${c.category_id}">${c.category_name}</option>`).join('');
  document.getElementById('np-supplier').innerHTML = suppliers.map(s => `<option value="${s.supplier_id}">${s.name}</option>`).join('');
  openModal('modal-add-product');
});

document.getElementById('save-product').addEventListener('click', async () => {
  const body = {
    product_name: document.getElementById('np-name').value,
    price: parseFloat(document.getElementById('np-price').value),
    stock: parseInt(document.getElementById('np-stock').value),
    category_id: document.getElementById('np-category').value,
    supplier_id: document.getElementById('np-supplier').value
  };
  if (!body.product_name || !body.price) return alert('Please fill name and price');
  try {
    await api('/products', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    closeModal('modal-add-product');
    loadProducts();
  } catch (e) { alert(e.message); }
});

// ---------- CUSTOMERS ----------
async function loadCustomers() {
  try {
    customers = await api('/customers');
    const tbody = document.querySelector('#customers-table tbody');
    tbody.innerHTML = customers.map(c => `
      <tr><td>${c.customer_id}</td><td>${c.name}</td><td>${c.email}</td><td>${c.phone}</td><td>${c.address || ''}</td></tr>
    `).join('');
  } catch (e) { console.error(e); }
}

document.getElementById('open-add-customer').addEventListener('click', () => openModal('modal-add-customer'));

document.getElementById('save-customer').addEventListener('click', async () => {
  const body = {
    name: document.getElementById('nc-name').value,
    email: document.getElementById('nc-email').value,
    phone: document.getElementById('nc-phone').value,
    address: document.getElementById('nc-address').value
  };
  if (!body.name || !body.email || !body.phone) return alert('Please fill name, email and phone');
  try {
    await api('/customers', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    closeModal('modal-add-customer');
    loadCustomers();
  } catch (e) { alert(e.message); }
});

// ---------- LOOKUPS ----------
async function ensureLookups() {
  if (categories.length === 0) categories = await api('/categories');
  if (suppliers.length === 0) suppliers = await api('/suppliers');
  if (customers.length === 0) customers = await api('/customers');
  if (agents.length === 0) agents = await api('/agents');
  if (products.length === 0) products = await api('/products');
}

// ---------- NEW ORDER ----------
async function loadNewOrderForm() {
  await ensureLookups();
  document.getElementById('order-customer').innerHTML = customers.map(c => `<option value="${c.customer_id}">${c.name}</option>`).join('');
  document.getElementById('order-agent').innerHTML = '<option value="">-- Not assigned yet --</option>' +
    agents.map(a => `<option value="${a.agent_id}">${a.name} (${a.vehicle_no})</option>`).join('');
  document.getElementById('order-items').innerHTML = '';
  addItemRow();
  updateOrderTotal();
  document.getElementById('order-message').textContent = '';
}

function addItemRow() {
  const row = document.createElement('div');
  row.className = 'order-item-row';
  row.innerHTML = `
    <select class="item-product">${products.map(p => `<option value="${p.product_id}" data-price="${p.price}">${p.product_name} (${money(p.price)})</option>`).join('')}</select>
    <input type="number" class="item-qty" value="1" min="1">
    <button type="button" onclick="this.parentElement.remove(); updateOrderTotal();">✕</button>
  `;
  document.getElementById('order-items').appendChild(row);
  row.querySelector('.item-product').addEventListener('change', updateOrderTotal);
  row.querySelector('.item-qty').addEventListener('input', updateOrderTotal);
  updateOrderTotal();
}

document.getElementById('add-item-row').addEventListener('click', addItemRow);

function updateOrderTotal() {
  let total = 0;
  document.querySelectorAll('.order-item-row').forEach(row => {
    const sel = row.querySelector('.item-product');
    const price = parseFloat(sel.options[sel.selectedIndex]?.dataset.price || 0);
    const qty = parseInt(row.querySelector('.item-qty').value || 0);
    total += price * qty;
  });
  document.getElementById('order-total').textContent = money(total);
}

document.getElementById('submit-order').addEventListener('click', async () => {
  const items = [...document.querySelectorAll('.order-item-row')].map(row => ({
    product_id: row.querySelector('.item-product').value,
    quantity: parseInt(row.querySelector('.item-qty').value)
  }));
  const body = {
    customer_id: document.getElementById('order-customer').value,
    agent_id: document.getElementById('order-agent').value || null,
    payment_mode: document.getElementById('order-payment-mode').value || null,
    items
  };
  const msg = document.getElementById('order-message');
  try {
    const result = await api('/orders', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    msg.textContent = `Order #${result.order_id} placed successfully! Total: ${money(result.total_amount)}`;
    msg.className = 'msg-success';
    products = []; // force stock refresh
    loadNewOrderForm();
  } catch (e) {
    msg.textContent = 'Error: ' + e.message;
    msg.className = 'msg-error';
  }
});

// ---------- ORDERS ----------
async function loadOrders() {
  try {
    const orders = await api('/orders');
    const tbody = document.querySelector('#orders-table tbody');
    tbody.innerHTML = orders.map(o => `
      <tr>
        <td>${o.order_id}</td>
        <td>${o.customer_name}</td>
        <td>${new Date(o.order_date).toLocaleDateString()}</td>
        <td><span class="badge badge-${o.status}">${o.status}</span></td>
        <td>${money(o.total_amount)}</td>
        <td>${o.payment_status || 'Unpaid'}</td>
        <td><button class="btn-secondary" onclick="viewOrder(${o.order_id})">View</button></td>
      </tr>`).join('');
  } catch (e) { console.error(e); }
}

async function viewOrder(id) {
  try {
    const data = await api('/orders/' + id);
    const body = document.getElementById('order-detail-body');
    body.innerHTML = `
      <p><strong>Customer:</strong> ${data.order.customer_name} (${data.order.phone})</p>
      <p><strong>Address:</strong> ${data.order.address || '-'}</p>
      <p><strong>Date:</strong> ${new Date(data.order.order_date).toLocaleDateString()}</p>
      <p><strong>Status:</strong>
        <select id="status-select">
          ${['PLACED','CONFIRMED','SHIPPED','DELIVERED','CANCELLED','RETURNED'].map(s =>
            `<option value="${s}" ${s===data.order.status?'selected':''}>${s}</option>`).join('')}
        </select>
        <button class="btn-secondary" onclick="updateStatus(${id})">Update</button>
      </p>
      <table>
        <thead><tr><th>Product</th><th>Qty</th><th>Price</th><th>Subtotal</th></tr></thead>
        <tbody>
          ${data.items.map(i => `<tr><td>${i.product_name}</td><td>${i.quantity}</td><td>${money(i.price)}</td><td>${money(i.price*i.quantity)}</td></tr>`).join('')}
        </tbody>
      </table>
      <p style="margin-top:10px"><strong>Total:</strong> ${money(data.order.total_amount)}</p>
      <p><strong>Payment:</strong> ${data.payment ? `${data.payment.payment_mode} - ${data.payment.payment_status}` : 'Not paid yet'}</p>
    `;
    openModal('modal-order-detail');
  } catch (e) { alert(e.message); }
}

async function updateStatus(id) {
  const status = document.getElementById('status-select').value;
  try {
    await api(`/orders/${id}/status`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ status }) });
    closeModal('modal-order-detail');
    loadOrders();
  } catch (e) { alert(e.message); }
}

// ---------- MODALS ----------
function openModal(id) { document.getElementById(id).classList.add('active'); }
function closeModal(id) { document.getElementById(id).classList.remove('active'); }
document.querySelectorAll('[data-close-modal]').forEach(btn =>
  btn.addEventListener('click', () => btn.closest('.modal-overlay').classList.remove('active'))
);

// ---------- INIT ----------
loadDashboard();
