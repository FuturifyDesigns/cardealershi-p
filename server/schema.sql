PRAGMA journal_mode = WAL;
PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS staff (
 id INTEGER PRIMARY KEY, email TEXT UNIQUE COLLATE NOCASE NOT NULL, name TEXT NOT NULL,
 password TEXT NOT NULL, role TEXT NOT NULL CHECK(role IN ('owner','manager','accountant','sales')),
 active INTEGER NOT NULL DEFAULT 1 CHECK(active IN (0,1)),
 must_change_password INTEGER NOT NULL DEFAULT 0 CHECK(must_change_password IN (0,1)),
 created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS sessions (
 token TEXT PRIMARY KEY, staff_id INTEGER NOT NULL REFERENCES staff(id), expires INTEGER NOT NULL,
 password_deferred INTEGER NOT NULL DEFAULT 0 CHECK(password_deferred IN (0,1))
);
CREATE TABLE IF NOT EXISTS suppliers (
 id INTEGER PRIMARY KEY, name TEXT NOT NULL, type TEXT NOT NULL, email TEXT, phone TEXT, notes TEXT,
 created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS vehicles (
 id INTEGER PRIMARY KEY, vin TEXT NOT NULL UNIQUE COLLATE NOCASE, make TEXT NOT NULL, model TEXT NOT NULL,
 year INTEGER NOT NULL, mileage INTEGER NOT NULL, transmission TEXT, fuel TEXT, colour TEXT,
 body_type TEXT, drivetrain TEXT, service_history TEXT,
 trim TEXT, condition TEXT NOT NULL CHECK(condition IN ('new','used')),
 status TEXT NOT NULL CHECK(status IN ('available','reserved','sold','incoming','hidden')),
 price INTEGER NOT NULL CHECK(price>=0), purchase_price INTEGER NOT NULL CHECK(purchase_price>=0),
 supplier_id INTEGER REFERENCES suppliers(id), description TEXT, financing TEXT, photos TEXT NOT NULL DEFAULT '[]',
 created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS customers (
 id INTEGER PRIMARY KEY, name TEXT NOT NULL, email TEXT, phone TEXT, preferences TEXT,
 assigned_to INTEGER REFERENCES staff(id), created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS leads (
 id INTEGER PRIMARY KEY, kind TEXT NOT NULL, name TEXT NOT NULL, email TEXT, phone TEXT, message TEXT,
 vehicle_id INTEGER REFERENCES vehicles(id), customer_id INTEGER REFERENCES customers(id),
 requested_at TEXT, car_details TEXT, photos TEXT NOT NULL DEFAULT '[]', assigned_to INTEGER REFERENCES staff(id),
 status TEXT NOT NULL DEFAULT 'new' CHECK(status IN ('new','contacted','approved','closed','declined')),
 follow_up TEXT, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS interactions (
 id INTEGER PRIMARY KEY, customer_id INTEGER REFERENCES customers(id), lead_id INTEGER REFERENCES leads(id),
 channel TEXT NOT NULL, notes TEXT NOT NULL, staff_id INTEGER NOT NULL REFERENCES staff(id),
 created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, CHECK(customer_id IS NOT NULL OR lead_id IS NOT NULL)
);
CREATE TABLE IF NOT EXISTS deals (
 id INTEGER PRIMARY KEY, vehicle_id INTEGER NOT NULL REFERENCES vehicles(id), customer_id INTEGER NOT NULL REFERENCES customers(id),
 salesperson_id INTEGER NOT NULL REFERENCES staff(id), agreed INTEGER NOT NULL CHECK(agreed>0),
 stage TEXT NOT NULL CHECK(stage IN ('quote','negotiating','reserved','sold','cancelled')),
 payment_type TEXT NOT NULL CHECK(payment_type IN ('cash','instalment')), notes TEXT, sold_at TEXT, supplier_id INTEGER REFERENCES suppliers(id),
 created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE UNIQUE INDEX IF NOT EXISTS single_vehicle_commitment ON deals(vehicle_id) WHERE stage IN ('reserved','sold');
CREATE TABLE IF NOT EXISTS instalments (
 id INTEGER PRIMARY KEY, deal_id INTEGER NOT NULL REFERENCES deals(id), due_date TEXT NOT NULL,
 amount INTEGER NOT NULL CHECK(amount>0), created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS payments (
 id INTEGER PRIMARY KEY, deal_id INTEGER NOT NULL REFERENCES deals(id), amount INTEGER NOT NULL CHECK(amount>0),
 method TEXT NOT NULL, reference TEXT, kind TEXT NOT NULL CHECK(kind IN ('deposit','instalment','final','payment')),
 staff_id INTEGER NOT NULL REFERENCES staff(id), created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS expenses (
 id INTEGER PRIMARY KEY, vehicle_id INTEGER REFERENCES vehicles(id), category TEXT NOT NULL,
 amount INTEGER NOT NULL CHECK(amount>0), expense_date TEXT NOT NULL, notes TEXT, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS orders (
 id INTEGER PRIMARY KEY, supplier_id INTEGER NOT NULL REFERENCES suppliers(id), vehicle_id INTEGER REFERENCES vehicles(id),
 description TEXT NOT NULL, cost INTEGER NOT NULL CHECK(cost>=0), delivery_date TEXT, status TEXT NOT NULL,
 notes TEXT, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS audit (
 id INTEGER PRIMARY KEY, staff_id INTEGER REFERENCES staff(id), action TEXT NOT NULL, entity TEXT NOT NULL,
 record_id INTEGER, details TEXT, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS notifications (
 id INTEGER PRIMARY KEY, audience TEXT NOT NULL CHECK(audience IN ('staff','customer')),
 entity TEXT NOT NULL, record_id INTEGER NOT NULL, reminder_date TEXT NOT NULL, delivered_at TEXT,
 UNIQUE(audience,entity,record_id,reminder_date)
);
CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);
