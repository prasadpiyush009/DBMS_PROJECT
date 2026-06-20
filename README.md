
## Features
- **Dashboard** — total customers, products, orders, revenue + top products/customers
- **Products** — view all products, add new product, delete product
- **Customers** — view all customers, add new customer
- **New Order** — select customer, add multiple items, auto-calculates total, deducts stock, optional payment
- **Orders** — view all orders, click "View" for full order details, update order status

## Folder Structure
```
grocery_web/
├── server.js          -> Express backend + MySQL queries
├── package.json
├── .env.example
└── public/
    ├── index.html      -> frontend pages
    ├── style.css        -> styling
    └── app.js           -> frontend logic (fetch calls to backend API)
```# DBMS_PROJECT
