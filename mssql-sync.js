const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { spawn, execFile, execFileSync } = require('child_process');

const SQL_FILE_PATH = path.join(__dirname, 'NoirCreamShop_SQLServer.sql');
const SNAPSHOT_FILE_PATH = path.join(__dirname, 'db-snapshot.json');
const DB_FILE_PATH = path.join(__dirname, 'shop.db');
const TOKEN_FILE_PATH = path.join(__dirname, '.github-token');
const SYNC_STATE_PATH = path.join(__dirname, '.sync-state.json');
const GITHUB_REPO = process.env.GITHUB_REPO || 'sahapapsir-glitch/noir-cream-shop';
const GITHUB_BRANCH = process.env.GITHUB_BRANCH || 'main';
const DEFAULT_INSTANCE = process.env.MSSQL_SERVER || '.\\SQLEXPRESS01';
const DATABASE_NAME = process.env.MSSQL_DATABASE || 'NoirCreamShop';

function cleanTokenString(raw) {
  return String(raw || '').trim().replace(/^["']+|["']+$/g, '').trim();
}

function atomicWriteFileSync(filePath, content, encoding = 'utf8') {
  const tmpPath = `${filePath}.${process.pid}.${Date.now()}.tmp`;
  try {
    fs.writeFileSync(tmpPath, content, encoding);
    fs.renameSync(tmpPath, filePath);
  } catch {
    try { if (fs.existsSync(tmpPath)) fs.unlinkSync(tmpPath); } catch {}
    fs.writeFileSync(filePath, content, encoding);
  }
}

function readSyncState() {
  try {
    if (fs.existsSync(SYNC_STATE_PATH)) {
      return JSON.parse(fs.readFileSync(SYNC_STATE_PATH, 'utf8'));
    }
  } catch {}
  return null;
}

function writeSyncState(patch = {}) {
  try {
    const prev = readSyncState() || {};
    const next = { ...prev, ...patch, updatedAt: new Date().toISOString() };
    atomicWriteFileSync(SYNC_STATE_PATH, JSON.stringify(next), 'utf8');
  } catch {}
}

function getGitHubTokenInfo() {
  const envTok = cleanTokenString(
    process.env.GITHUB_TOKEN ||
    process.env.github_token ||
    process.env.GH_TOKEN ||
    process.env.gh_token ||
    ''
  );
  let fileTok = '';
  try {
    if (fs.existsSync(TOKEN_FILE_PATH)) {
      fileTok = cleanTokenString(fs.readFileSync(TOKEN_FILE_PATH, 'utf8'));
    }
  } catch {}
  if (envTok) return { token: envTok, source: 'env' };
  if (fileTok) return { token: fileTok, source: 'file' };
  return { token: '', source: 'none' };
}

function getGitHubToken() {
  return getGitHubTokenInfo().token;
}

function setGitHubToken(token) {
  const clean = String(token || '').trim();
  if (!clean) {
    try { if (fs.existsSync(TOKEN_FILE_PATH)) fs.unlinkSync(TOKEN_FILE_PATH); } catch {}
    delete process.env.GITHUB_TOKEN;
    delete process.env.github_token;
    return '';
  }
  process.env.GITHUB_TOKEN = clean;
  try { fs.writeFileSync(TOKEN_FILE_PATH, clean, { encoding: 'utf8', mode: 0o600 }); } catch {}
  return clean;
}

function hasLocalGitRepo() {
  return fs.existsSync(path.join(__dirname, '.git'));
}

function isRenderEnvironment() {
  return Boolean(process.env.RENDER || process.env.RENDER_EXTERNAL_URL || process.env.RENDER_SERVICE_ID);
}

function getGitHeadSnapshotChecksum() {
  if (!hasLocalGitRepo()) return null;
  try {
    const raw = execFileSync('git', ['show', 'HEAD:db-snapshot.json'], {
      cwd: __dirname,
      encoding: 'utf8',
      timeout: 2500,
      stdio: ['ignore', 'pipe', 'ignore']
    });
    const parsed = JSON.parse(raw);
    return parsed?.checksum || null;
  } catch {
    return null;
  }
}

function getGitAheadCount() {
  if (!hasLocalGitRepo()) return 0;
  try {
    const out = execFileSync('git', ['rev-list', '--count', `origin/${GITHUB_BRANCH}..HEAD`], {
      cwd: __dirname,
      encoding: 'utf8',
      timeout: 2500,
      stdio: ['ignore', 'pipe', 'ignore']
    }).trim();
    return parseInt(out, 10) || 0;
  } catch {
    return 0;
  }
}

function hasLocalUnsyncedDbState(currentChecksum) {
  const syncState = readSyncState();
  if (hasLocalGitRepo() && !isRenderEnvironment()) {
    const headChecksum = getGitHeadSnapshotChecksum();
    if (headChecksum) {
      if (headChecksum !== currentChecksum) {
        return { unsynced: true, reason: 'git-uncommitted-db' };
      }
      if (getGitAheadCount() > 0) {
        return { unsynced: true, reason: 'git-unpushed-commit' };
      }
      return { unsynced: false };
    }
  }
  if (!isRenderEnvironment() && syncState?.lastSyncedChecksum && syncState.lastSyncedChecksum !== currentChecksum) {
    return { unsynced: true, reason: 'local-dirty-checksum' };
  }
  if (!isRenderEnvironment() && syncState?.pendingLocal) {
    return { unsynced: true, reason: 'pending-local-flag' };
  }
  return { unsynced: false };
}

// ลำดับตารางเรียงตาม Foreign Key Dependency (Parent -> Child)
const TABLE_SCHEMAS = [
  {
    name: 'admin',
    sqlName: 'dbo.admin',
    identity: 'admin_id',
    columns: ['admin_id', 'name', 'email', 'phone', 'password_hash'],
    types: { admin_id: 'int', name: 'nvarchar', email: 'nvarchar', phone: 'nvarchar', password_hash: 'nvarchar' }
  },
  {
    name: 'employee',
    sqlName: 'dbo.employee',
    identity: 'employee_id',
    columns: ['employee_id', 'first_name', 'last_name', 'email', 'phone', 'position', 'address'],
    types: { employee_id: 'int', first_name: 'nvarchar', last_name: 'nvarchar', email: 'nvarchar', phone: 'nvarchar', position: 'nvarchar', address: 'nvarchar' }
  },
  {
    name: 'coupon',
    sqlName: 'dbo.coupon',
    identity: null,
    columns: ['code', 'type', 'value', 'min_total', 'active'],
    types: { code: 'nvarchar', type: 'nvarchar', value: 'decimal', min_total: 'decimal', active: 'bit' }
  },
  {
    name: 'supplier',
    sqlName: 'dbo.supplier',
    identity: 'supplier_id',
    columns: ['supplier_id', 'name', 'contact_name', 'phone', 'email', 'address', 'employee_id', 'admin_id'],
    types: { supplier_id: 'int', name: 'nvarchar', contact_name: 'nvarchar', phone: 'nvarchar', email: 'nvarchar', address: 'nvarchar', employee_id: 'int', admin_id: 'int' }
  },
  {
    name: 'customer',
    sqlName: 'dbo.customer',
    identity: 'customer_id',
    columns: ['customer_id', 'first_name', 'last_name', 'phone', 'email', 'address', 'admin_id', 'password_hash', 'created_at'],
    types: { customer_id: 'int', first_name: 'nvarchar', last_name: 'nvarchar', phone: 'nvarchar', email: 'nvarchar', address: 'nvarchar', admin_id: 'int', password_hash: 'nvarchar', created_at: 'datetime' }
  },
  {
    name: 'address',
    sqlName: 'dbo.address',
    identity: 'address_id',
    columns: ['address_id', 'customer_id', 'recipient', 'phone', 'house_no', 'village', 'road', 'subdistrict', 'district', 'province', 'postal_code', 'is_default'],
    types: { address_id: 'int', customer_id: 'int', recipient: 'nvarchar', phone: 'nvarchar', house_no: 'nvarchar', village: 'nvarchar', road: 'nvarchar', subdistrict: 'nvarchar', district: 'nvarchar', province: 'nvarchar', postal_code: 'nvarchar', is_default: 'bit' }
  },
  {
    name: 'product',
    sqlName: 'dbo.product',
    identity: 'product_id',
    columns: ['product_id', 'name', 'category', 'description', 'status', 'stock', 'quantity', 'price', 'supplier_id', 'employee_id', 'image_url', 'is_featured', 'created_at'],
    types: { product_id: 'int', name: 'nvarchar', category: 'nvarchar', description: 'nvarchar', status: 'nvarchar', stock: 'int', quantity: 'int', price: 'decimal', supplier_id: 'int', employee_id: 'int', image_url: 'nvarchar', is_featured: 'bit', created_at: 'datetime' }
  },
  {
    name: 'product_variant',
    sqlName: 'dbo.product_variant',
    identity: 'variant_id',
    columns: ['variant_id', 'product_id', 'size', 'color', 'color_hex', 'image_url', 'price', 'stock', 'stock_quantity', 'sku'],
    types: { variant_id: 'int', product_id: 'int', size: 'nvarchar', color: 'nvarchar', color_hex: 'nvarchar', image_url: 'nvarchar', price: 'decimal', stock: 'int', stock_quantity: 'int', sku: 'nvarchar' }
  },
  {
    name: 'cart_item',
    sqlName: 'dbo.cart_item',
    identity: 'cart_id',
    columns: ['cart_id', 'customer_id', 'variant_id', 'product_id', 'quantity', 'total_price'],
    types: { cart_id: 'int', customer_id: 'int', variant_id: 'int', product_id: 'int', quantity: 'int', total_price: 'decimal' }
  },
  {
    name: 'order',
    sqlName: 'dbo.[order]',
    identity: 'order_id',
    columns: ['order_id', 'customer_id', 'product_id', 'order_date', 'status', 'subtotal', 'discount', 'shipping_fee', 'total_price', 'coupon_code', 'ship_name', 'ship_phone', 'ship_address'],
    types: { order_id: 'int', customer_id: 'int', product_id: 'int', order_date: 'datetime', status: 'nvarchar', subtotal: 'decimal', discount: 'decimal', shipping_fee: 'decimal', total_price: 'decimal', coupon_code: 'nvarchar', ship_name: 'nvarchar', ship_phone: 'nvarchar', ship_address: 'nvarchar' }
  },
  {
    name: 'order_item',
    sqlName: 'dbo.order_item',
    identity: 'order_item_id',
    columns: ['order_item_id', 'order_id', 'variant_id', 'product_id', 'quantity', 'unit_price', 'total_price'],
    types: { order_item_id: 'int', order_id: 'int', variant_id: 'int', product_id: 'int', quantity: 'int', unit_price: 'decimal', total_price: 'decimal' }
  },
  {
    name: 'payment',
    sqlName: 'dbo.payment',
    identity: 'payment_id',
    columns: ['payment_id', 'order_id', 'method', 'status', 'amount', 'paid_at'],
    types: { payment_id: 'int', order_id: 'int', method: 'nvarchar', status: 'nvarchar', amount: 'decimal', paid_at: 'datetime' }
  },
  {
    name: 'shipment',
    sqlName: 'dbo.shipment',
    identity: 'shipment_id',
    columns: ['shipment_id', 'tracking_no', 'payment_id', 'order_id', 'product_id', 'carrier', 'status', 'shipping_address', 'shipped_at'],
    types: { shipment_id: 'int', tracking_no: 'nvarchar', payment_id: 'int', order_id: 'int', product_id: 'int', carrier: 'nvarchar', status: 'nvarchar', shipping_address: 'nvarchar', shipped_at: 'datetime' }
  },
  {
    name: 'review',
    sqlName: 'dbo.review',
    identity: 'review_id',
    columns: ['review_id', 'customer_id', 'product_id', 'first_name', 'last_name', 'rating', 'comment', 'review_date', 'created_at'],
    types: { review_id: 'int', customer_id: 'int', product_id: 'int', first_name: 'nvarchar', last_name: 'nvarchar', rating: 'int', comment: 'nvarchar', review_date: 'nvarchar', created_at: 'datetime' }
  },
  {
    name: 'wishlist',
    sqlName: 'dbo.wishlist',
    identity: null,
    columns: ['customer_id', 'product_id'],
    types: { customer_id: 'int', product_id: 'int' }
  },
  {
    name: 'review_like',
    sqlName: 'dbo.review_like',
    identity: null,
    columns: ['customer_id', 'review_id', 'created_at'],
    types: { customer_id: 'int', review_id: 'int', created_at: 'datetime' }
  }
];

function formatSqlValue(val, type) {
  if (val === null || val === undefined) return 'NULL';
  if (type === 'bit') return val ? '1' : '0';
  if (type === 'int' || type === 'decimal') {
    const n = Number(val);
    return Number.isFinite(n) ? String(n) : '0';
  }
  if (type === 'datetime') {
    const s = String(val).trim();
    if (!s) return 'NULL';
    return `'${s.replace(/'/g, "''")}'`;
  }
  return `N'${String(val).replace(/'/g, "''")}'`;
}

function normalizeDateStr(val) {
  if (val === null || val === undefined || val === '') return null;
  const s = String(val).trim();
  if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}/.test(s)) {
    return s.slice(0, 19).replace('T', ' ');
  }
  return s;
}

function getSnapshot(db) {
  const tables = {};
  const counts = {};
  for (const t of TABLE_SCHEMAS) {
    const orderCol = t.identity || t.columns[0];
    const rows = db.prepare(`SELECT ${t.columns.join(', ')} FROM "${t.name}" ORDER BY ${orderCol}`).all();
    tables[t.name] = rows;
    counts[t.name] = rows.length;
  }
  const views = {
    Orders: db.prepare('SELECT * FROM Orders ORDER BY order_id').all(),
    Order_Detail: db.prepare('SELECT * FROM Order_Detail ORDER BY order_detail_id').all()
  };
  const checksum = crypto.createHash('sha256').update(JSON.stringify(tables)).digest('hex').slice(0, 16);
  return {
    instance: DEFAULT_INSTANCE,
    database: DATABASE_NAME,
    timestamp: new Date().toISOString(),
    checksum,
    counts,
    tables,
    views
  };
}

function generateSqlServerScript(db, snapshot = null) {
  const snap = snapshot || getSnapshot(db);
  const lines = [];

  lines.push(`-- ============================================================================`);
  lines.push(`-- NOIR & CREAM CLOTHING SHOP — REALTIME MICROSOFT SQL SERVER DATABASE`);
  lines.push(`-- Instance: ${DEFAULT_INSTANCE} | Database: [${DATABASE_NAME}]`);
  lines.push(`-- Checksum: ${snap.checksum} | Updated: ${snap.timestamp}`);
  lines.push(`-- Compatible with: Microsoft SQL Server 2017+, 2022, 2025 & SSMS 20/21/22`);
  lines.push(`-- ============================================================================`);
  lines.push(``);
  lines.push(`USE master;`);
  lines.push(`GO`);
  lines.push(``);
  lines.push(`IF NOT EXISTS (SELECT name FROM sys.databases WHERE name = N'${DATABASE_NAME}')`);
  lines.push(`BEGIN`);
  lines.push(`    CREATE DATABASE [${DATABASE_NAME}] COLLATE Thai_100_CI_AS;`);
  lines.push(`END`);
  lines.push(`GO`);
  lines.push(``);
  lines.push(`USE [${DATABASE_NAME}];`);
  lines.push(`GO`);
  lines.push(``);
  lines.push(`-- ============================================================================`);
  lines.push(`-- 1. CREATE TABLES (16 TABLES MATCHING ER DIAGRAM & DATA DICTIONARY)`);
  lines.push(`-- ============================================================================`);
  lines.push(`IF OBJECT_ID('dbo.employee', 'U') IS NULL`);
  lines.push(`BEGIN`);
  lines.push(`    CREATE TABLE dbo.employee (`);
  lines.push(`        employee_id INT IDENTITY(1,1) PRIMARY KEY,`);
  lines.push(`        first_name  NVARCHAR(100) NOT NULL,`);
  lines.push(`        last_name   NVARCHAR(100) NOT NULL,`);
  lines.push(`        email       NVARCHAR(150),`);
  lines.push(`        phone       NVARCHAR(40),`);
  lines.push(`        position    NVARCHAR(120),`);
  lines.push(`        address     NVARCHAR(600)`);
  lines.push(`    );`);
  lines.push(`END`);
  lines.push(`GO`);
  lines.push(``);
  lines.push(`IF OBJECT_ID('dbo.admin', 'U') IS NULL`);
  lines.push(`BEGIN`);
  lines.push(`    CREATE TABLE dbo.admin (`);
  lines.push(`        admin_id      INT IDENTITY(1,1) PRIMARY KEY,`);
  lines.push(`        name          NVARCHAR(150) NOT NULL,`);
  lines.push(`        email         NVARCHAR(150) NOT NULL UNIQUE,`);
  lines.push(`        phone         NVARCHAR(40),`);
  lines.push(`        password_hash NVARCHAR(255) NOT NULL`);
  lines.push(`    );`);
  lines.push(`END`);
  lines.push(`GO`);
  lines.push(``);
  lines.push(`IF OBJECT_ID('dbo.supplier', 'U') IS NULL`);
  lines.push(`BEGIN`);
  lines.push(`    CREATE TABLE dbo.supplier (`);
  lines.push(`        supplier_id  INT IDENTITY(1,1) PRIMARY KEY,`);
  lines.push(`        name         NVARCHAR(150) NOT NULL,`);
  lines.push(`        contact_name NVARCHAR(120),`);
  lines.push(`        phone        NVARCHAR(40),`);
  lines.push(`        email        NVARCHAR(150),`);
  lines.push(`        address      NVARCHAR(600),`);
  lines.push(`        employee_id  INT NULL FOREIGN KEY REFERENCES dbo.employee(employee_id),`);
  lines.push(`        admin_id     INT NULL FOREIGN KEY REFERENCES dbo.admin(admin_id)`);
  lines.push(`    );`);
  lines.push(`END`);
  lines.push(`GO`);
  lines.push(``);
  lines.push(`IF OBJECT_ID('dbo.product', 'U') IS NULL`);
  lines.push(`BEGIN`);
  lines.push(`    CREATE TABLE dbo.product (`);
  lines.push(`        product_id  INT IDENTITY(1,1) PRIMARY KEY,`);
  lines.push(`        name        NVARCHAR(250) NOT NULL,`);
  lines.push(`        category    NVARCHAR(100) NOT NULL,`);
  lines.push(`        description NVARCHAR(MAX),`);
  lines.push(`        status      NVARCHAR(30) NOT NULL DEFAULT 'active',`);
  lines.push(`        stock       INT NOT NULL DEFAULT 0,`);
  lines.push(`        quantity    INT NOT NULL DEFAULT 0,`);
  lines.push(`        price       DECIMAL(10,2) NOT NULL DEFAULT 0,`);
  lines.push(`        supplier_id INT NULL FOREIGN KEY REFERENCES dbo.supplier(supplier_id),`);
  lines.push(`        employee_id INT NULL FOREIGN KEY REFERENCES dbo.employee(employee_id),`);
  lines.push(`        image_url   NVARCHAR(MAX),`);
  lines.push(`        is_featured BIT NOT NULL DEFAULT 0,`);
  lines.push(`        created_at  DATETIME2 NOT NULL DEFAULT GETDATE()`);
  lines.push(`    );`);
  lines.push(`END`);
  lines.push(`GO`);
  lines.push(``);
  lines.push(`IF OBJECT_ID('dbo.product_variant', 'U') IS NULL`);
  lines.push(`BEGIN`);
  lines.push(`    CREATE TABLE dbo.product_variant (`);
  lines.push(`        variant_id     INT IDENTITY(1,1) PRIMARY KEY,`);
  lines.push(`        product_id     INT NOT NULL FOREIGN KEY REFERENCES dbo.product(product_id) ON DELETE CASCADE,`);
  lines.push(`        size           NVARCHAR(40) NOT NULL,`);
  lines.push(`        color          NVARCHAR(80) NOT NULL,`);
  lines.push(`        color_hex      NVARCHAR(30),`);
  lines.push(`        image_url      NVARCHAR(MAX),`);
  lines.push(`        price          DECIMAL(10,2) NOT NULL,`);
  lines.push(`        stock          INT NOT NULL DEFAULT 0,`);
  lines.push(`        stock_quantity INT NOT NULL DEFAULT 0,`);
  lines.push(`        sku            NVARCHAR(80) UNIQUE`);
  lines.push(`    );`);
  lines.push(`END`);
  lines.push(`GO`);
  lines.push(``);
  lines.push(`IF OBJECT_ID('dbo.customer', 'U') IS NULL`);
  lines.push(`BEGIN`);
  lines.push(`    CREATE TABLE dbo.customer (`);
  lines.push(`        customer_id   INT IDENTITY(1,1) PRIMARY KEY,`);
  lines.push(`        first_name    NVARCHAR(100) NOT NULL,`);
  lines.push(`        last_name     NVARCHAR(100) NOT NULL,`);
  lines.push(`        phone         NVARCHAR(40),`);
  lines.push(`        email         NVARCHAR(150) NOT NULL UNIQUE,`);
  lines.push(`        address       NVARCHAR(600),`);
  lines.push(`        admin_id      INT NULL FOREIGN KEY REFERENCES dbo.admin(admin_id),`);
  lines.push(`        password_hash NVARCHAR(255) NOT NULL,`);
  lines.push(`        created_at    DATETIME2 NOT NULL DEFAULT GETDATE()`);
  lines.push(`    );`);
  lines.push(`END`);
  lines.push(`GO`);
  lines.push(``);
  lines.push(`IF OBJECT_ID('dbo.address', 'U') IS NULL`);
  lines.push(`BEGIN`);
  lines.push(`    CREATE TABLE dbo.address (`);
  lines.push(`        address_id  INT IDENTITY(1,1) PRIMARY KEY,`);
  lines.push(`        customer_id INT NOT NULL FOREIGN KEY REFERENCES dbo.customer(customer_id) ON DELETE CASCADE,`);
  lines.push(`        recipient   NVARCHAR(150),`);
  lines.push(`        phone       NVARCHAR(40),`);
  lines.push(`        house_no    NVARCHAR(250),`);
  lines.push(`        village     NVARCHAR(250),`);
  lines.push(`        road        NVARCHAR(250),`);
  lines.push(`        subdistrict NVARCHAR(120),`);
  lines.push(`        district    NVARCHAR(120),`);
  lines.push(`        province    NVARCHAR(120),`);
  lines.push(`        postal_code NVARCHAR(20),`);
  lines.push(`        is_default  BIT NOT NULL DEFAULT 0`);
  lines.push(`    );`);
  lines.push(`END`);
  lines.push(`GO`);
  lines.push(``);
  lines.push(`IF OBJECT_ID('dbo.cart_item', 'U') IS NULL`);
  lines.push(`BEGIN`);
  lines.push(`    CREATE TABLE dbo.cart_item (`);
  lines.push(`        cart_id     INT IDENTITY(1,1) PRIMARY KEY,`);
  lines.push(`        customer_id INT NOT NULL FOREIGN KEY REFERENCES dbo.customer(customer_id) ON DELETE CASCADE,`);
  lines.push(`        variant_id  INT NOT NULL FOREIGN KEY REFERENCES dbo.product_variant(variant_id) ON DELETE CASCADE,`);
  lines.push(`        product_id  INT NULL FOREIGN KEY REFERENCES dbo.product(product_id),`);
  lines.push(`        quantity    INT NOT NULL DEFAULT 1,`);
  lines.push(`        total_price DECIMAL(10,2) NOT NULL DEFAULT 0,`);
  lines.push(`        CONSTRAINT UQ_Cart_Customer_Variant UNIQUE (customer_id, variant_id)`);
  lines.push(`    );`);
  lines.push(`END`);
  lines.push(`GO`);
  lines.push(``);
  lines.push(`IF OBJECT_ID('dbo.coupon', 'U') IS NULL`);
  lines.push(`BEGIN`);
  lines.push(`    CREATE TABLE dbo.coupon (`);
  lines.push(`        code      NVARCHAR(50) PRIMARY KEY,`);
  lines.push(`        type      NVARCHAR(20) NOT NULL,`);
  lines.push(`        value     DECIMAL(10,2) NOT NULL,`);
  lines.push(`        min_total DECIMAL(10,2) NOT NULL DEFAULT 0,`);
  lines.push(`        active    BIT NOT NULL DEFAULT 1`);
  lines.push(`    );`);
  lines.push(`END`);
  lines.push(`GO`);
  lines.push(``);
  lines.push(`IF OBJECT_ID('dbo.[order]', 'U') IS NULL`);
  lines.push(`BEGIN`);
  lines.push(`    CREATE TABLE dbo.[order] (`);
  lines.push(`        order_id     INT IDENTITY(1,1) PRIMARY KEY,`);
  lines.push(`        customer_id  INT NOT NULL FOREIGN KEY REFERENCES dbo.customer(customer_id),`);
  lines.push(`        product_id   INT NULL FOREIGN KEY REFERENCES dbo.product(product_id),`);
  lines.push(`        order_date   DATETIME2 NOT NULL DEFAULT GETDATE(),`);
  lines.push(`        status       NVARCHAR(40) NOT NULL DEFAULT 'pending',`);
  lines.push(`        subtotal     DECIMAL(10,2) NOT NULL DEFAULT 0,`);
  lines.push(`        discount     DECIMAL(10,2) NOT NULL DEFAULT 0,`);
  lines.push(`        shipping_fee DECIMAL(10,2) NOT NULL DEFAULT 0,`);
  lines.push(`        total_price  DECIMAL(10,2) NOT NULL DEFAULT 0,`);
  lines.push(`        coupon_code  NVARCHAR(50),`);
  lines.push(`        ship_name    NVARCHAR(150),`);
  lines.push(`        ship_phone   NVARCHAR(40),`);
  lines.push(`        ship_address NVARCHAR(600)`);
  lines.push(`    );`);
  lines.push(`END`);
  lines.push(`GO`);
  lines.push(``);
  lines.push(`IF OBJECT_ID('dbo.order_item', 'U') IS NULL`);
  lines.push(`BEGIN`);
  lines.push(`    CREATE TABLE dbo.order_item (`);
  lines.push(`        order_item_id INT IDENTITY(1,1) PRIMARY KEY,`);
  lines.push(`        order_id      INT NOT NULL FOREIGN KEY REFERENCES dbo.[order](order_id) ON DELETE CASCADE,`);
  lines.push(`        variant_id    INT NOT NULL FOREIGN KEY REFERENCES dbo.product_variant(variant_id),`);
  lines.push(`        product_id    INT NULL FOREIGN KEY REFERENCES dbo.product(product_id),`);
  lines.push(`        quantity      INT NOT NULL,`);
  lines.push(`        unit_price    DECIMAL(10,2) NOT NULL,`);
  lines.push(`        total_price   DECIMAL(10,2) NOT NULL DEFAULT 0`);
  lines.push(`    );`);
  lines.push(`END`);
  lines.push(`GO`);
  lines.push(``);
  lines.push(`IF OBJECT_ID('dbo.payment', 'U') IS NULL`);
  lines.push(`BEGIN`);
  lines.push(`    CREATE TABLE dbo.payment (`);
  lines.push(`        payment_id INT IDENTITY(1,1) PRIMARY KEY,`);
  lines.push(`        order_id   INT NOT NULL FOREIGN KEY REFERENCES dbo.[order](order_id) ON DELETE CASCADE,`);
  lines.push(`        method     NVARCHAR(80) NOT NULL,`);
  lines.push(`        status     NVARCHAR(40) NOT NULL DEFAULT 'pending',`);
  lines.push(`        amount     DECIMAL(10,2) NOT NULL,`);
  lines.push(`        paid_at    DATETIME2 NULL`);
  lines.push(`    );`);
  lines.push(`END`);
  lines.push(`GO`);
  lines.push(``);
  lines.push(`IF OBJECT_ID('dbo.shipment', 'U') IS NULL`);
  lines.push(`BEGIN`);
  lines.push(`    CREATE TABLE dbo.shipment (`);
  lines.push(`        shipment_id      INT IDENTITY(1,1) PRIMARY KEY,`);
  lines.push(`        tracking_no      NVARCHAR(80),`);
  lines.push(`        payment_id       INT NOT NULL FOREIGN KEY REFERENCES dbo.payment(payment_id) ON DELETE CASCADE,`);
  lines.push(`        order_id         INT NOT NULL FOREIGN KEY REFERENCES dbo.[order](order_id),`);
  lines.push(`        product_id       INT NULL FOREIGN KEY REFERENCES dbo.product(product_id),`);
  lines.push(`        carrier          NVARCHAR(80),`);
  lines.push(`        status           NVARCHAR(40) NOT NULL DEFAULT 'preparing',`);
  lines.push(`        shipping_address NVARCHAR(600),`);
  lines.push(`        shipped_at       DATETIME2 NULL`);
  lines.push(`    );`);
  lines.push(`END`);
  lines.push(`GO`);
  lines.push(``);
  lines.push(`IF OBJECT_ID('dbo.review', 'U') IS NULL`);
  lines.push(`BEGIN`);
  lines.push(`    CREATE TABLE dbo.review (`);
  lines.push(`        review_id   INT IDENTITY(1,1) PRIMARY KEY,`);
  lines.push(`        customer_id INT NOT NULL FOREIGN KEY REFERENCES dbo.customer(customer_id) ON DELETE CASCADE,`);
  lines.push(`        product_id  INT NOT NULL FOREIGN KEY REFERENCES dbo.product(product_id) ON DELETE CASCADE,`);
  lines.push(`        first_name  NVARCHAR(100),`);
  lines.push(`        last_name   NVARCHAR(100),`);
  lines.push(`        rating      INT NOT NULL CHECK(rating BETWEEN 1 AND 5),`);
  lines.push(`        comment     NVARCHAR(MAX),`);
  lines.push(`        review_date NVARCHAR(40) DEFAULT '',`);
  lines.push(`        created_at  DATETIME2 NOT NULL DEFAULT GETDATE(),`);
  lines.push(`        CONSTRAINT UQ_Review_Customer_Product UNIQUE(customer_id, product_id)`);
  lines.push(`    );`);
  lines.push(`END`);
  lines.push(`GO`);
  lines.push(``);
  lines.push(`IF OBJECT_ID('dbo.wishlist', 'U') IS NULL`);
  lines.push(`BEGIN`);
  lines.push(`    CREATE TABLE dbo.wishlist (`);
  lines.push(`        customer_id INT NOT NULL FOREIGN KEY REFERENCES dbo.customer(customer_id) ON DELETE CASCADE,`);
  lines.push(`        product_id  INT NOT NULL FOREIGN KEY REFERENCES dbo.product(product_id) ON DELETE CASCADE,`);
  lines.push(`        PRIMARY KEY (customer_id, product_id)`);
  lines.push(`    );`);
  lines.push(`END`);
  lines.push(`GO`);
  lines.push(``);
  lines.push(`IF OBJECT_ID('dbo.review_like', 'U') IS NULL`);
  lines.push(`BEGIN`);
  lines.push(`    CREATE TABLE dbo.review_like (`);
  lines.push(`        customer_id INT NOT NULL FOREIGN KEY REFERENCES dbo.customer(customer_id),`);
  lines.push(`        review_id   INT NOT NULL FOREIGN KEY REFERENCES dbo.review(review_id) ON DELETE CASCADE,`);
  lines.push(`        created_at  DATETIME2 NOT NULL DEFAULT GETDATE(),`);
  lines.push(`        PRIMARY KEY (customer_id, review_id)`);
  lines.push(`    );`);
  lines.push(`END`);
  lines.push(`GO`);
  lines.push(``);
  lines.push(`-- ============================================================================`);
  lines.push(`-- 1B. AUTO-WIDEN COLUMNS ON EXISTING SQL SERVER DATABASES (PREVENT TRUNCATION)`);
  lines.push(`-- ============================================================================`);
  const widenRules = [
    ['dbo.employee', 'first_name', 'NVARCHAR(100) NOT NULL', 200],
    ['dbo.employee', 'last_name', 'NVARCHAR(100) NOT NULL', 200],
    ['dbo.employee', 'email', 'NVARCHAR(150) NULL', 300],
    ['dbo.employee', 'phone', 'NVARCHAR(40) NULL', 80],
    ['dbo.employee', 'position', 'NVARCHAR(120) NULL', 240],
    ['dbo.employee', 'address', 'NVARCHAR(600) NULL', 1200],
    ['dbo.supplier', 'name', 'NVARCHAR(150) NOT NULL', 300],
    ['dbo.supplier', 'contact_name', 'NVARCHAR(120) NULL', 240],
    ['dbo.supplier', 'phone', 'NVARCHAR(40) NULL', 80],
    ['dbo.supplier', 'email', 'NVARCHAR(150) NULL', 300],
    ['dbo.supplier', 'address', 'NVARCHAR(600) NULL', 1200],
    ['dbo.product', 'name', 'NVARCHAR(250) NOT NULL', 500],
    ['dbo.product', 'category', 'NVARCHAR(100) NOT NULL', 200],
    ['dbo.product', 'image_url', 'NVARCHAR(MAX) NULL', -1],
    ['dbo.product_variant', 'size', 'NVARCHAR(40) NOT NULL', 80],
    ['dbo.product_variant', 'color', 'NVARCHAR(80) NOT NULL', 160],
    ['dbo.product_variant', 'color_hex', 'NVARCHAR(30) NULL', 60],
    ['dbo.product_variant', 'image_url', 'NVARCHAR(MAX) NULL', -1],
    ['dbo.customer', 'first_name', 'NVARCHAR(100) NOT NULL', 200],
    ['dbo.customer', 'last_name', 'NVARCHAR(100) NOT NULL', 200],
    ['dbo.customer', 'phone', 'NVARCHAR(40) NULL', 80],
    ['dbo.customer', 'address', 'NVARCHAR(600) NULL', 1200],
    ['dbo.address', 'recipient', 'NVARCHAR(150) NULL', 300],
    ['dbo.address', 'phone', 'NVARCHAR(40) NULL', 80],
    ['dbo.address', 'house_no', 'NVARCHAR(250) NULL', 500],
    ['dbo.address', 'village', 'NVARCHAR(250) NULL', 500],
    ['dbo.address', 'road', 'NVARCHAR(250) NULL', 500],
    ['dbo.address', 'subdistrict', 'NVARCHAR(120) NULL', 240],
    ['dbo.address', 'district', 'NVARCHAR(120) NULL', 240],
    ['dbo.address', 'province', 'NVARCHAR(120) NULL', 240],
    ['dbo.address', 'postal_code', 'NVARCHAR(20) NULL', 40],
    ['dbo.[order]', 'coupon_code', 'NVARCHAR(50) NULL', 100],
    ['dbo.[order]', 'ship_name', 'NVARCHAR(150) NULL', 300],
    ['dbo.[order]', 'ship_phone', 'NVARCHAR(40) NULL', 80],
    ['dbo.[order]', 'ship_address', 'NVARCHAR(600) NULL', 1200],
    ['dbo.shipment', 'tracking_no', 'NVARCHAR(80) NULL', 160],
    ['dbo.shipment', 'carrier', 'NVARCHAR(80) NULL', 160],
    ['dbo.shipment', 'shipping_address', 'NVARCHAR(600) NULL', 1200],
    ['dbo.review', 'first_name', 'NVARCHAR(100) NULL', 200],
    ['dbo.review', 'last_name', 'NVARCHAR(100) NULL', 200]
  ];
  lines.push(`IF COL_LENGTH('dbo.product_variant', 'image_url') IS NULL`);
  lines.push(`    ALTER TABLE dbo.product_variant ADD image_url NVARCHAR(MAX) NULL;`);
  for (const [tbl, col, colDef, minBytes] of widenRules) {
    const cond = minBytes === -1
      ? `max_length <> -1`
      : `max_length > 0 AND max_length < ${minBytes}`;
    lines.push(`IF EXISTS (SELECT 1 FROM sys.columns WHERE object_id = OBJECT_ID('${tbl}') AND name = '${col}' AND ${cond})`);
    lines.push(`    ALTER TABLE ${tbl} ALTER COLUMN ${col} ${colDef};`);
  }
  lines.push(`GO`);
  lines.push(``);
  lines.push(`-- ============================================================================`);
  lines.push(`-- 2. CREATE VIEWS (Data Dictionary Compatibility: Orders & Order_Detail)`);
  lines.push(`-- ============================================================================`);
  lines.push(`CREATE OR ALTER VIEW dbo.Orders AS`);
  lines.push(`SELECT`);
  lines.push(`    order_id,`);
  lines.push(`    customer_id,`);
  lines.push(`    order_date,`);
  lines.push(`    total_price AS total_amount,`);
  lines.push(`    status AS order_status`);
  lines.push(`FROM dbo.[order];`);
  lines.push(`GO`);
  lines.push(``);
  lines.push(`CREATE OR ALTER VIEW dbo.Order_Detail AS`);
  lines.push(`SELECT`);
  lines.push(`    order_item_id AS order_detail_id,`);
  lines.push(`    order_id,`);
  lines.push(`    product_id,`);
  lines.push(`    quantity,`);
  lines.push(`    unit_price`);
  lines.push(`FROM dbo.order_item;`);
  lines.push(`GO`);
  lines.push(``);
  lines.push(`-- ============================================================================`);
  lines.push(`-- 3. REALTIME DATA SYNCHRONIZATION (ATOMIC TRANSACTION)`);
  lines.push(`-- ============================================================================`);
  lines.push(`SET NOCOUNT ON;`);
  lines.push(`BEGIN TRANSACTION;`);
  lines.push(``);

  // ลบข้อมูลเก่าตามลำดับ Child -> Parent เพื่อไม่ให้ติด Foreign Key
  for (let i = TABLE_SCHEMAS.length - 1; i >= 0; i--) {
    lines.push(`DELETE FROM ${TABLE_SCHEMAS[i].sqlName};`);
  }
  lines.push(``);

  // ใส่ข้อมูลล่าสุดตามลำดับ Parent -> Child
  for (const t of TABLE_SCHEMAS) {
    const rows = snap.tables[t.name] || [];
    if (!rows.length) continue;

    lines.push(`-- ตาราง ${t.sqlName} (${rows.length} รายการ)`);
    if (t.identity) {
      lines.push(`SET IDENTITY_INSERT ${t.sqlName} ON;`);
    }
    const colList = t.columns.join(', ');
    for (let i = 0; i < rows.length; i += 50) {
      const chunk = rows.slice(i, i + 50);
      lines.push(`INSERT INTO ${t.sqlName} (${colList}) VALUES`);
      chunk.forEach((r, idx) => {
        const vals = t.columns.map((c) => formatSqlValue(r[c], t.types[c])).join(', ');
        lines.push(`(${vals})${idx === chunk.length - 1 ? ';' : ','}`);
      });
    }
    if (t.identity) {
      lines.push(`SET IDENTITY_INSERT ${t.sqlName} OFF;`);
    }
    lines.push(``);
  }

  lines.push(`COMMIT TRANSACTION;`);
  lines.push(`SET NOCOUNT OFF;`);
  lines.push(`GO`);
  lines.push(``);
  lines.push(`-- ============================================================================`);
  lines.push(`-- 4. VERIFY REALTIME SUMMARY`);
  lines.push(`-- ============================================================================`);
  lines.push(
    TABLE_SCHEMAS.map((t, idx) =>
      `${idx === 0 ? 'SELECT ' : 'UNION ALL SELECT '}'${t.name}' AS Table_Name, COUNT(*) AS Total_Records FROM ${t.sqlName}`
    ).join('\n') + ';'
  );
  lines.push(`GO`);
  lines.push(``);

  return lines.join('\n');
}

function applySnapshotToSqlite(db, incomingTables, syncHelpers = {}) {
  if (!incomingTables || typeof incomingTables !== 'object') {
    throw new Error('ข้อมูลตารางไม่ถูกต้อง');
  }
  db.exec('PRAGMA foreign_keys = OFF;');
  db.exec('BEGIN;');
  try {
    for (let i = TABLE_SCHEMAS.length - 1; i >= 0; i--) {
      const t = TABLE_SCHEMAS[i];
      if (Array.isArray(incomingTables[t.name])) {
        db.prepare(`DELETE FROM "${t.name}"`).run();
      }
    }
    for (const t of TABLE_SCHEMAS) {
      const rows = incomingTables[t.name];
      if (!Array.isArray(rows) || !rows.length) continue;
      const placeholders = t.columns.map(() => '?').join(',');
      const stmt = db.prepare(`INSERT INTO "${t.name}" (${t.columns.join(',')}) VALUES (${placeholders})`);
      for (const r of rows) {
        const vals = t.columns.map((c) => {
          let v = r[c];
          if (v === undefined || v === null) return null;
          const typ = t.types[c];
          if (typ === 'bit') return v === true || v === 1 || v === '1' || v === 'true' ? 1 : 0;
          if (typ === 'int') {
            const n = parseInt(v, 10);
            return Number.isFinite(n) ? n : null;
          }
          if (typ === 'decimal') {
            const n = Number(v);
            return Number.isFinite(n) ? n : 0;
          }
          if (typ === 'datetime') return normalizeDateStr(v);
          return String(v);
        });
        stmt.run(...vals);
      }
    }
    db.exec('COMMIT;');
  } catch (e) {
    db.exec('ROLLBACK;');
    throw e;
  } finally {
    db.exec('PRAGMA foreign_keys = ON;');
  }
}

// แปลงคำสั่ง T-SQL (เช่น SELECT TOP 10 * FROM dbo.[order]) ให้รันบน SQLite ได้ด้วย
function translateTSqlToSqlite(sql) {
  let s = String(sql || '').trim();
  s = s.replace(/^\s*USE\s+[\[\]\w]+\s*;?\s*$/gim, '');
  s = s.replace(/^\s*GO\s*$/gim, '');
  s = s.replace(/\bdbo\.\[(\w+)\]/gi, '"$1"');
  s = s.replace(/\bdbo\.(\w+)/gi, '"$1"');
  s = s.replace(/\[order\]/gi, '"order"');
  s = s.replace(/\[(\w+)\]/g, '"$1"');
  s = s.replace(/\bN'/g, "'");
  s = s.replace(/\bGETDATE\s*\(\s*\)/gi, "datetime('now','localtime')");
  // SELECT TOP N ... -> SELECT ... LIMIT N
  const topMatch = s.match(/^\s*SELECT\s+TOP\s+(\d+)\s+([\s\S]+?)(?:;\s*)?$/i);
  if (topMatch && !/\bLIMIT\s+\d+/i.test(s)) {
    s = `SELECT ${topMatch[2]} LIMIT ${topMatch[1]}`;
  }
  return s.trim();
}

async function restoreFromGitHubIfNewer(db, force = false) {
  try {
    let localSnap = null;
    if (fs.existsSync(SNAPSHOT_FILE_PATH)) {
      try {
        localSnap = JSON.parse(fs.readFileSync(SNAPSHOT_FILE_PATH, 'utf8'));
      } catch {}
    }

    const currentSnap = getSnapshot(db);
    if (!force) {
      const unsynced = hasLocalUnsyncedDbState(currentSnap.checksum);
      if (unsynced.unsynced) {
        writeSyncState({ pendingLocal: true });
        return {
          restored: false,
          hasPendingLocal: true,
          reason: unsynced.reason,
          checksum: currentSnap.checksum
        };
      }
      if (!getGitHubToken() && !hasLocalGitRepo() && !isRenderEnvironment()) {
        const sState = readSyncState();
        if (!sState?.lastSyncedChecksum) {
          writeSyncState({ lastSyncedChecksum: currentSnap.checksum, pendingLocal: false });
        }
        return { restored: false, skipped: 'standalone-local', checksum: currentSnap.checksum };
      }
    }

    const token = getGitHubToken();
    const apiHeaders = {
      'User-Agent': 'NoirCreamShop-Sync/1.0',
      'Cache-Control': 'no-cache',
      'Accept': 'application/vnd.github.v3.raw',
      'X-GitHub-Api-Version': '2022-11-28'
    };
    if (token) {
      apiHeaders['Authorization'] = `Bearer ${token}`;
    }

    let res = await fetch(
      `https://api.github.com/repos/${GITHUB_REPO}/contents/db-snapshot.json?ref=${GITHUB_BRANCH}&t=${Date.now()}`,
      { headers: apiHeaders, signal: AbortSignal.timeout(8000) }
    ).catch(() => null);

    if (!res || !res.ok) {
      res = await fetch(
        `https://raw.githubusercontent.com/${GITHUB_REPO}/${GITHUB_BRANCH}/db-snapshot.json?t=${Date.now()}`,
        {
          headers: { 'User-Agent': 'NoirCreamShop-Sync/1.0', 'Cache-Control': 'no-cache' },
          signal: AbortSignal.timeout(8000)
        }
      );
    }
    if (!res.ok) return { restored: false, status: res.status };

    const remoteSnap = await res.json();
    if (!remoteSnap || !remoteSnap.tables || typeof remoteSnap.tables !== 'object') {
      return { restored: false };
    }

    if (remoteSnap.checksum && remoteSnap.checksum === currentSnap.checksum) {
      writeSyncState({ lastSyncedChecksum: currentSnap.checksum, pendingLocal: false });
      return { restored: false, checksum: currentSnap.checksum };
    }

    const remoteTime = new Date(remoteSnap.timestamp || 0).getTime();
    const localTime = new Date(localSnap?.timestamp || 0).getTime();

    const shouldRestore =
      force ||
      (remoteSnap.checksum &&
        remoteSnap.checksum !== currentSnap.checksum &&
        ((!localSnap && isRenderEnvironment()) || (localSnap && remoteTime > localTime)));

    if (shouldRestore) {
      applySnapshotToSqlite(db, remoteSnap.tables);
      try { db.exec('PRAGMA wal_checkpoint(TRUNCATE);'); } catch {}
      const snapStr = JSON.stringify(remoteSnap);
      atomicWriteFileSync(SNAPSHOT_FILE_PATH, snapStr, 'utf8');
      const script = generateSqlServerScript(db, remoteSnap);
      atomicWriteFileSync(SQL_FILE_PATH, script, 'utf8');
      writeSyncState({
        lastSyncedChecksum: remoteSnap.checksum,
        pendingLocal: false,
        lastSyncedAt: new Date().toISOString()
      });
      return {
        restored: true,
        checksum: remoteSnap.checksum,
        timestamp: remoteSnap.timestamp,
        counts: remoteSnap.counts
      };
    }
    if (localTime >= remoteTime && !readSyncState()?.lastSyncedChecksum) {
      writeSyncState({ lastSyncedChecksum: currentSnap.checksum, pendingLocal: false });
    }
    return { restored: false, checksum: currentSnap.checksum };
  } catch (e) {
    return { restored: false, error: e.message };
  }
}

async function pushToGitHubViaApi(reason, token) {
  const apiBase = `https://api.github.com/repos/${GITHUB_REPO}`;
  const headers = {
    'Authorization': `Bearer ${token}`,
    'Accept': 'application/vnd.github+json',
    'Content-Type': 'application/json',
    'User-Agent': 'NoirCreamShop-Sync/1.0',
    'X-GitHub-Api-Version': '2022-11-28'
  };

  const ghFetch = async (endpoint, options = {}) => {
    const r = await fetch(`${apiBase}${endpoint}`, {
      ...options,
      headers: { ...headers, ...(options.headers || {}) },
      signal: AbortSignal.timeout(15000)
    });
    if (!r.ok) {
      const errText = await r.text().catch(() => '');
      throw new Error(`GitHub API ${r.status}: ${errText.slice(0, 160)}`);
    }
    return r.json();
  };

  // 1. ดึง Commit ล่าสุดของ Branch
  const refData = await ghFetch(`/git/ref/heads/${GITHUB_BRANCH}`);
  const latestCommitSha = refData.object.sha;
  const commitData = await ghFetch(`/git/commits/${latestCommitSha}`);
  const baseTreeSha = commitData.tree.sha;

  // 2. สร้าง Blobs สำหรับไฟล์ฐานข้อมูลทั้ง 3 ไฟล์
  const filesToSync = [
    {
      path: 'db-snapshot.json',
      content: fs.readFileSync(SNAPSHOT_FILE_PATH, 'utf8'),
      encoding: 'utf-8'
    },
    {
      path: 'NoirCreamShop_SQLServer.sql',
      content: fs.readFileSync(SQL_FILE_PATH, 'utf8'),
      encoding: 'utf-8'
    }
  ];

  if (fs.existsSync(DB_FILE_PATH)) {
    filesToSync.push({
      path: 'shop.db',
      content: fs.readFileSync(DB_FILE_PATH).toString('base64'),
      encoding: 'base64'
    });
  }

  const treeItems = [];
  for (const f of filesToSync) {
    const blob = await ghFetch('/git/blobs', {
      method: 'POST',
      body: JSON.stringify({ content: f.content, encoding: f.encoding })
    });
    treeItems.push({
      path: f.path,
      mode: '100644',
      type: 'blob',
      sha: blob.sha
    });
  }

  // 3. สร้าง Tree และ Commit ใหม่ (ใส่ [skip render] เพื่อไม่ให้ Render รีสตาร์ทขณะใช้งาน)
  const newTree = await ghFetch('/git/trees', {
    method: 'POST',
    body: JSON.stringify({ base_tree: baseTreeSha, tree: treeItems })
  });

  if (newTree.sha === baseTreeSha) {
    return { ok: true, mode: 'github-api', commitSha: latestCommitSha.slice(0, 7), skipped: true };
  }

  const cleanReason = String(reason || 'update').replace(/[\r\n]+/g, ' ').slice(0, 80);
  const newCommit = await ghFetch('/git/commits', {
    method: 'POST',
    body: JSON.stringify({
      message: `Auto-sync database (${cleanReason}) [skip render]`,
      tree: newTree.sha,
      parents: [latestCommitSha]
    })
  });

  await ghFetch(`/git/refs/heads/${GITHUB_BRANCH}`, {
    method: 'PATCH',
    body: JSON.stringify({ sha: newCommit.sha, force: false })
  });

  return {
    ok: true,
    mode: 'github-api',
    commitSha: newCommit.sha.slice(0, 7)
  };
}

function pushToGitHubViaLocalGit(reason, liveSnapshotText = '', liveScriptText = '') {
  return new Promise((resolve, reject) => {
    if (!hasLocalGitRepo()) {
      return reject(new Error('ไม่พบโฟลเดอร์ .git และยังไม่ได้ตั้งค่า GITHUB_TOKEN'));
    }
    const cleanReason = String(reason || 'update').replace(/["`$\\\r\n]/g, ' ').slice(0, 80);
    const commitMsg = `Auto-sync database (${cleanReason}) [skip render]`;

    const runGit = (args) =>
      new Promise((res, rej) => {
        execFile('git', args, { cwd: __dirname, timeout: 25000 }, (err, stdout, stderr) => {
          if (err) return rej(new Error((stderr || stdout || err.message).trim()));
          res(stdout.trim());
        });
      });

    (async () => {
      try {
        const gitDirPath = path.join(__dirname, '.git');
        if (fs.existsSync(path.join(gitDirPath, 'MERGE_HEAD'))) {
          await runGit(['merge', '--abort']).catch(() => {});
        }
        if (fs.existsSync(path.join(gitDirPath, 'rebase-merge')) || fs.existsSync(path.join(gitDirPath, 'rebase-apply'))) {
          throw new Error('พบสถานะ git rebase ค้างในเครื่อง — กรุณารัน git rebase --abort ก่อนซิงค์ (ข้อมูล shop.db ยังปลอดภัย)');
        }

        await runGit(['add', 'shop.db', 'NoirCreamShop_SQLServer.sql', 'db-snapshot.json']);
        const statusOut = await runGit(['status', '--porcelain', 'shop.db', 'NoirCreamShop_SQLServer.sql', 'db-snapshot.json']);
        if (statusOut) {
          await runGit([
            '-c', 'user.name=Noir & Cream Bot',
            '-c', 'user.email=bot@noircreamshop.local',
            'commit', '-m', commitMsg
          ]);
        }

        const aheadCount = getGitAheadCount();
        if (!statusOut && aheadCount === 0) {
          const sha = await runGit(['rev-parse', '--short', 'HEAD']);
          return resolve({ ok: true, mode: 'local-git', commitSha: sha, skipped: true });
        }

        try {
          await runGit(['push', 'origin', GITHUB_BRANCH]);
        } catch (pushErr) {
          const msg = String(pushErr.message || '');
          if (/fetch first|non-fast-forward|rejected/i.test(msg)) {
            await runGit(['fetch', 'origin', GITHUB_BRANCH]);
            try {
              await runGit(['merge', '-s', 'ort', '-X', 'ours', '--no-edit', `origin/${GITHUB_BRANCH}`]);
            } catch {
              await runGit(['merge', '--abort']).catch(() => {});
              try {
                await runGit(['merge', '-X', 'ours', '--no-edit', `origin/${GITHUB_BRANCH}`]);
              } catch (mergeErr) {
                await runGit(['merge', '--abort']).catch(() => {});
                throw mergeErr;
              }
            }
            if (liveSnapshotText) atomicWriteFileSync(SNAPSHOT_FILE_PATH, liveSnapshotText, 'utf8');
            if (liveScriptText) atomicWriteFileSync(SQL_FILE_PATH, liveScriptText, 'utf8');
            await runGit(['add', 'NoirCreamShop_SQLServer.sql', 'db-snapshot.json']);
            const postMergeDiff = await runGit(['status', '--porcelain', 'NoirCreamShop_SQLServer.sql', 'db-snapshot.json']);
            if (postMergeDiff) {
              await runGit([
                '-c', 'user.name=Noir & Cream Bot',
                '-c', 'user.email=bot@noircreamshop.local',
                'commit', '-m', `Sync live snapshot (${cleanReason}) [skip render]`
              ]);
            }
            await runGit(['push', 'origin', GITHUB_BRANCH]);
          } else if (/could not read Username|Authentication failed|Permission|403|Repository not found/i.test(msg)) {
            throw new Error('กรุณาตั้งค่า GITHUB_TOKEN ในหน้าจัดการร้าน (ปุ่ม 🔑 ตั้งค่า GitHub Token) เพื่ออนุญาตให้อัปเดต GitHub');
          } else {
            throw pushErr;
          }
        }
        const sha = await runGit(['rev-parse', '--short', 'HEAD']);
        resolve({ ok: true, mode: 'local-git', commitSha: sha });
      } catch (e) {
        reject(e);
      }
    })();
  });
}

function createRealtimeSqlManager(db) {
  const sseClients = new Set();
  const activityLog = [];
  let lastChecksum = '';
  let ssmsStatus = {
    connected: false,
    instance: DEFAULT_INSTANCE,
    database: DATABASE_NAME,
    mode: process.platform === 'win32' ? 'windows-direct' : 'bridge-ready',
    lastSyncAt: null,
    lastError: null,
    syncCount: 0
  };

  const initTok = getGitHubTokenInfo();
  let githubStatus = {
    connected: Boolean(initTok.token || (hasLocalGitRepo() && !isRenderEnvironment())),
    repo: GITHUB_REPO,
    branch: GITHUB_BRANCH,
    mode: initTok.token ? 'github-api' : (hasLocalGitRepo() && !isRenderEnvironment() ? 'local-git' : 'token-needed'),
    hasToken: Boolean(initTok.token),
    tokenSource: initTok.source,
    hasLocalGit: hasLocalGitRepo(),
    isRender: isRenderEnvironment(),
    pendingLocal: Boolean(readSyncState()?.pendingLocal),
    syncing: false,
    lastSyncAt: null,
    lastCommitSha: null,
    lastError: null,
    syncCount: 0
  };

  let cachedSnap = null;
  let cachedMeta = null;
  let cachedScript = null;
  let cachedDataVer = null;

  function ensureCache() {
    let ver = null;
    try { ver = db.prepare('PRAGMA data_version').get()?.data_version; } catch {}
    if (!cachedSnap || (ver !== null && ver !== cachedDataVer)) {
      cachedSnap = getSnapshot(db);
      cachedScript = generateSqlServerScript(db, cachedSnap);
      cachedMeta = {
        instance: cachedSnap.instance,
        database: cachedSnap.database,
        checksum: cachedSnap.checksum,
        timestamp: cachedSnap.timestamp,
        counts: cachedSnap.counts
      };
      cachedDataVer = ver;
    }
    return cachedSnap;
  }

  function refreshGitHubCapability() {
    const tokInfo = getGitHubTokenInfo();
    const hasTok = Boolean(tokInfo.token);
    const hasGit = hasLocalGitRepo();
    const onRender = isRenderEnvironment();
    githubStatus.hasToken = hasTok;
    githubStatus.tokenSource = tokInfo.source;
    githubStatus.hasLocalGit = hasGit;
    githubStatus.isRender = onRender;
    githubStatus.connected = hasTok || (hasGit && !onRender);
    githubStatus.mode = hasTok ? 'github-api' : (hasGit && !onRender ? 'local-git' : 'token-needed');
  }

  function addLog(type, message, extra = {}) {
    const entry = {
      id: Date.now() + '-' + Math.random().toString(36).slice(2, 6),
      time: new Date().toISOString(),
      type,
      message,
      ...extra
    };
    activityLog.unshift(entry);
    if (activityLog.length > 40) activityLog.length = 40;
    return entry;
  }

  function broadcast(event, payload) {
    const msg = `event: ${event}\ndata: ${JSON.stringify(payload)}\n\n`;
    for (const res of sseClients) {
      try {
        res.write(msg);
      } catch {
        sseClients.delete(res);
      }
    }
  }

  // ซิงค์เข้า SQL Server บนเครื่อง Windows โดยตรง (ถ้ารันเซิร์ฟเวอร์บน Windows ที่มี .\SQLEXPRESS01)
  let winSyncInProgress = false;
  function pushToLocalWindowsSqlServer(scriptText) {
    if (process.platform !== 'win32' || winSyncInProgress) return;
    winSyncInProgress = true;
    const psCode = `
      $ErrorActionPreference = 'Stop'
      $instances = @('${DEFAULT_INSTANCE}', '.\\SQLEXPRESS01', 'localhost\\SQLEXPRESS01', '.\\SQLEXPRESS', 'localhost') | Select-Object -Unique
      $conn = $null
      $usedInst = $null
      foreach ($inst in $instances) {
        try {
          $c = New-Object System.Data.SqlClient.SqlConnection("Server=$inst;Database=master;Integrated Security=True;TrustServerCertificate=True;Connection Timeout=3")
          $c.Open()
          $conn = $c
          $usedInst = $inst
          break
        } catch {}
      }
      if (-not $conn) { throw "ไม่พบ SQL Server Instance (.\\SQLEXPRESS01)" }
      $script = [System.IO.File]::ReadAllText('${SQL_FILE_PATH.replace(/'/g, "''")}', [System.Text.Encoding]::UTF8)
      $batches = $script -split '(?m)^\\s*GO\\s*$'
      foreach ($b in $batches) {
        if ($b.Trim().Length -gt 0) {
          $cmd = $conn.CreateCommand()
          $cmd.CommandTimeout = 30
          $cmd.CommandText = $b
          [void]$cmd.ExecuteNonQuery()
        }
      }
      $conn.Close()
      Write-Output "OK|$usedInst"
    `;
    const child = spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', psCode]);
    let out = '', err = '';
    child.stdout.on('data', (d) => (out += d.toString()));
    child.stderr.on('data', (d) => (err += d.toString()));
    child.on('close', (code) => {
      winSyncInProgress = false;
      if (code === 0 && out.includes('OK|')) {
        const inst = out.split('OK|')[1]?.trim() || DEFAULT_INSTANCE;
        ssmsStatus.connected = true;
        ssmsStatus.instance = inst;
        ssmsStatus.mode = 'windows-direct';
        ssmsStatus.lastSyncAt = new Date().toISOString();
        ssmsStatus.lastError = null;
        ssmsStatus.syncCount++;
        broadcast('status', ssmsStatus);
      } else if (err) {
        ssmsStatus.lastError = err.trim().slice(0, 200);
      }
    });
  }

  // ซิงค์ฐานข้อมูลขึ้น GitHub อัตโนมัติ (คิวแบบ Serialize เพื่อไม่ให้ชนกันเมื่อมีคำสั่งซ้อน)
  let ghSyncTimer = null;
  let activeSyncPromise = null;
  let queuedSyncPromise = null;
  let queuedSyncReason = null;

  async function syncToGitHubNow(reason = 'manual') {
    if (ghSyncTimer) {
      clearTimeout(ghSyncTimer);
      ghSyncTimer = null;
    }
    refreshGitHubCapability();
    if (activeSyncPromise) {
      queuedSyncReason = reason;
      if (!queuedSyncPromise) {
        queuedSyncPromise = activeSyncPromise.then(() => {
          const nextR = queuedSyncReason || 'queued';
          queuedSyncReason = null;
          queuedSyncPromise = null;
          return syncToGitHubNow(nextR);
        });
      }
      return queuedSyncPromise;
    }

    activeSyncPromise = (async () => {
      githubStatus.syncing = true;
      broadcast('github_status', githubStatus);

      try {
        try { db.exec('PRAGMA wal_checkpoint(TRUNCATE);'); } catch {}
        const snap = getSnapshot(db);
        const alreadyFresh =
          cachedSnap &&
          cachedScript &&
          cachedSnap.checksum === snap.checksum &&
          fs.existsSync(SNAPSHOT_FILE_PATH) &&
          fs.existsSync(SQL_FILE_PATH);
        let snapStr, script;
        if (alreadyFresh) {
          snap.timestamp = cachedSnap.timestamp;
          snapStr = JSON.stringify(snap);
          script = cachedScript;
        } else {
          snapStr = JSON.stringify(snap);
          atomicWriteFileSync(SNAPSHOT_FILE_PATH, snapStr, 'utf8');
          script = generateSqlServerScript(db, snap);
          atomicWriteFileSync(SQL_FILE_PATH, script, 'utf8');
          cachedSnap = snap;
          cachedScript = script;
          cachedMeta = {
            instance: snap.instance,
            database: snap.database,
            checksum: snap.checksum,
            timestamp: snap.timestamp,
            counts: snap.counts
          };
        }
        try { cachedDataVer = db.prepare('PRAGMA data_version').get()?.data_version; } catch {}

        const token = getGitHubToken();
        let result;
        if (token) {
          try {
            result = await pushToGitHubViaApi(reason, token);
          } catch (apiErr) {
            // กรณีเกิด 422/409 จากการอัปเดตพร้อมกัน ให้ลองใหม่อีก 1 ครั้ง
            if (/GitHub API (409|422)/i.test(String(apiErr.message || ''))) {
              result = await pushToGitHubViaApi(reason, token);
            } else if (hasLocalGitRepo() && !isRenderEnvironment()) {
              try {
                result = await pushToGitHubViaLocalGit(reason, snapStr, script);
              } catch {
                throw apiErr;
              }
            } else {
              throw apiErr;
            }
          }
        } else if (hasLocalGitRepo() && !isRenderEnvironment()) {
          result = await pushToGitHubViaLocalGit(reason, snapStr, script);
        } else {
          throw new Error('กรุณาตั้งค่า GITHUB_TOKEN ในหน้าจัดการร้าน (ปุ่ม 🔑 ตั้งค่า GitHub Token) หรือรัน Connect_SSMS_Realtime.bat บนเครื่อง เพื่อซิงค์ขึ้น GitHub');
        }

        githubStatus.connected = true;
        githubStatus.mode = result.mode;
        githubStatus.lastSyncAt = new Date().toISOString();
        githubStatus.lastCommitSha = result.commitSha || githubStatus.lastCommitSha;
        githubStatus.lastError = null;
        githubStatus.pendingLocal = false;
        writeSyncState({
          lastSyncedChecksum: snap.checksum,
          pendingLocal: false,
          lastSyncedAt: githubStatus.lastSyncAt
        });
        if (!result.skipped) githubStatus.syncCount++;

        addLog('github', `[GITHUB] ซิงค์ฐานข้อมูลขึ้น GitHub (${GITHUB_REPO}@${GITHUB_BRANCH}) สำเร็จ [${result.commitSha || 'up-to-date'}] (${reason})`);
      } catch (e) {
        githubStatus.lastError = e.message;
        writeSyncState({ pendingLocal: true });
        githubStatus.pendingLocal = true;
        addLog('error', `[GITHUB] ซิงค์ขึ้น GitHub ไม่สำเร็จ: ${e.message}`);
      } finally {
        githubStatus.syncing = false;
        activeSyncPromise = null;
        broadcast('github_status', githubStatus);
      }
      return githubStatus;
    })();

    return activeSyncPromise;
  }

  function scheduleGitHubPush(reason = 'auto') {
    refreshGitHubCapability();
    if (!githubStatus.connected) return;
    if (ghSyncTimer) clearTimeout(ghSyncTimer);
    const isDeleteOrClear = /\b(DELETE|clear)\b/i.test(String(reason || ''));
    const delayMs = isDeleteOrClear ? 50 : 250;
    ghSyncTimer = setTimeout(() => {
      ghSyncTimer = null;
      syncToGitHubNow(reason).catch(() => {});
    }, delayMs);
  }

  async function flushPendingSync() {
    refreshGitHubCapability();
    if (ghSyncTimer) {
      clearTimeout(ghSyncTimer);
      ghSyncTimer = null;
      if (githubStatus.connected) {
        await syncToGitHubNow('Server Shutdown Sync').catch(() => {});
        return;
      }
    }
    if (activeSyncPromise) await activeSyncPromise.catch(() => {});
    if (queuedSyncPromise) await queuedSyncPromise.catch(() => {});
    if (githubStatus.connected && readSyncState()?.pendingLocal) {
      await syncToGitHubNow('Server Shutdown Sync').catch(() => {});
    }
  }

  function notifyChange(reason = 'manual', source = 'web') {
    try {
      try { db.exec('PRAGMA wal_checkpoint(TRUNCATE);'); } catch {}
      const snap = getSnapshot(db);
      const changed = snap.checksum !== lastChecksum;
      lastChecksum = snap.checksum;

      let prevChecksum = '';
      if (fs.existsSync(SNAPSHOT_FILE_PATH)) {
        try {
          const prev = JSON.parse(fs.readFileSync(SNAPSHOT_FILE_PATH, 'utf8'));
          prevChecksum = prev?.checksum || '';
          if (prev && prev.timestamp && prevChecksum === snap.checksum && reason !== 'force') {
            snap.timestamp = prev.timestamp;
          }
        } catch {}
      }

      const script = generateSqlServerScript(db, snap);
      cachedSnap = snap;
      cachedScript = script;
      cachedMeta = {
        instance: snap.instance,
        database: snap.database,
        checksum: snap.checksum,
        timestamp: snap.timestamp,
        counts: snap.counts
      };
      try { cachedDataVer = db.prepare('PRAGMA data_version').get()?.data_version; } catch {}

      atomicWriteFileSync(SQL_FILE_PATH, script, 'utf8');
      atomicWriteFileSync(SNAPSHOT_FILE_PATH, JSON.stringify(snap), 'utf8');

      const initHasNewLocalData = reason === 'init' && Boolean(prevChecksum) && prevChecksum !== snap.checksum;
      const isMutationChange = (changed && reason !== 'init' && reason !== 'seed') || initHasNewLocalData || reason === 'force';

      if (isMutationChange) {
        writeSyncState({ pendingLocal: true });
        githubStatus.pendingLocal = true;
      }

      if (changed || reason === 'init' || reason === 'force') {
        addLog('sync', `[${source.toUpperCase()}] ซิงค์ข้อมูล Realtime (${reason})`, {
          checksum: snap.checksum,
          counts: snap.counts
        });
        broadcast('db_change', {
          reason,
          source,
          checksum: snap.checksum,
          timestamp: snap.timestamp,
          counts: snap.counts
        });
        pushToLocalWindowsSqlServer(script);

        if (isMutationChange && reason !== 'shutdown') {
          scheduleGitHubPush(initHasNewLocalData ? 'Startup Local Changes' : reason);
        }
      }
      return snap;
    } catch (e) {
      console.error('SQL Sync Error:', e);
      return null;
    }
  }

  function registerBridgeHeartbeat(info = {}) {
    ssmsStatus.connected = true;
    ssmsStatus.instance = info.instance || DEFAULT_INSTANCE;
    ssmsStatus.database = info.database || DATABASE_NAME;
    ssmsStatus.mode = 'ssms-bridge-realtime';
    ssmsStatus.lastSyncAt = new Date().toISOString();
    ssmsStatus.lastError = null;
    ssmsStatus.syncCount++;
  }

  // สร้างไฟล์ .sql และ .json ครั้งแรกทันทีที่เริ่มระบบ
  notifyChange('init', 'system');

  return {
    TABLE_SCHEMAS,
    SQL_FILE_PATH,
    SNAPSHOT_FILE_PATH,
    DEFAULT_INSTANCE,
    DATABASE_NAME,
    getMeta: () => {
      ensureCache();
      return cachedMeta;
    },
    getSnapshot: () => ensureCache(),
    generateSqlServerScript: () => {
      ensureCache();
      return cachedScript;
    },
    applySnapshotToSqlite: (tables) => {
      applySnapshotToSqlite(db, tables);
      return notifyChange('ssms_push', 'ssms');
    },
    translateTSqlToSqlite,
    notifyChange,
    registerBridgeHeartbeat,
    syncToGitHubNow,
    scheduleGitHubPush,
    flushPendingSync,
    restoreFromGitHub: (force = false) => restoreFromGitHubIfNewer(db, force),
    setGitHubToken: (tok) => {
      setGitHubToken(tok);
      refreshGitHubCapability();
      return githubStatus;
    },
    getGitHubStatus: () => {
      refreshGitHubCapability();
      githubStatus.pendingLocal = Boolean(readSyncState()?.pendingLocal);
      return githubStatus;
    },
    getStatus: ({ includeLogs = true } = {}) => {
      refreshGitHubCapability();
      githubStatus.pendingLocal = Boolean(readSyncState()?.pendingLocal);
      const out = {
        ...ssmsStatus,
        github: githubStatus,
        checksum: lastChecksum,
        clients: sseClients.size
      };
      if (includeLogs) out.logs = activityLog;
      return out;
    },
    addSseClient: (res) => {
      sseClients.add(res);
      res.on('close', () => sseClients.delete(res));
    }
  };
}

module.exports = {
  TABLE_SCHEMAS,
  createRealtimeSqlManager,
  getSnapshot,
  generateSqlServerScript,
  applySnapshotToSqlite,
  translateTSqlToSqlite,
  restoreFromGitHubIfNewer,
  getGitHubToken,
  setGitHubToken
};
