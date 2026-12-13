import { httpError } from "./auth.ts";

const assert = (condition: boolean, message: string) => {
  if (!condition) throw httpError(message);
};

const string = (max: number, required = false) => (value: unknown) => {
  assert(value == null || typeof value === "string", "Enter text");
  const result = (value ?? "").toString().trim();
  assert(result.length <= max && (!required || result.length > 0), "Enter a valid value");
  return result || null;
};

const integer = (min: number, max: number) => (value: unknown) => {
  const numeric = typeof value === "number" || (typeof value === "string" && /^\d+$/.test(value));
  assert(numeric && Number.isSafeInteger(Number(value)) && Number(value) >= min && Number(value) <= max,
    `Enter a whole number from ${min} to ${max}`);
  return Number(value);
};

export const isSellerRequest = (kind: string) => ["valuation", "consignment"].includes(kind);

export const cash = (min = 0) => (value: unknown) => {
  if (typeof value === "number" && Number.isInteger(value)) {
    assert(value >= min, "Amount must be greater than zero");
    return value;
  }
  assert(/^\d{1,9}(\.\d{1,2})?$/.test(String(value)), "Enter a valid amount in pula");
  const [whole, fraction = ""] = String(value).split(".");
  const cents = Number(whole) * 100 + Number(fraction.padEnd(2, "0"));
  assert(cents >= min, "Amount must be greater than zero");
  return cents;
};

export const choice = (...values: string[]) => (value: unknown) => {
  assert(values.includes(String(value)), "Choose a valid option");
  return String(value);
};

export const email = (value: unknown) => {
  const result = string(254)(value)?.toLowerCase() ?? null;
  assert(!result || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(result), "Enter a valid email address");
  return result;
};

export const date = (value: unknown) => {
  if (!value) return null;
  assert(typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value), "Enter a valid date");
  const timestamp = new Date(value);
  assert(Number.isFinite(timestamp.getTime()) && timestamp.toISOString().slice(0, 10) === value, "Enter a valid date");
  return value;
};

const requiredDate = (value: unknown) => {
  const result = date(value);
  assert(result, "Enter a date");
  return result;
};

const photos = (value: unknown) => {
  const arr = Array.isArray(value) ? value : [];
  assert(arr.length <= 8, "Upload up to eight image files");
  assert(arr.every((item) => typeof item === "string" && item.length > 0 && (item.startsWith("https://") || item.startsWith("/"))),
    "Upload image files only");
  return arr;
};

const t = string;

export const fields: Record<string, Record<string, (v: unknown) => unknown>> = {
  vehicles: {
    vin: (v) => t(24, true)(v).toUpperCase(), make: t(70, true), model: t(70, true), trim: t(80),
    year: integer(1900, new Date().getFullYear() + 1), mileage: integer(0, 3000000), transmission: t(35), fuel: t(35), colour: t(40),
    condition: choice("new", "used"), status: choice("available", "reserved", "sold", "incoming", "hidden"),
    price: cash(), purchase_price: cash(), supplier_id: integer(1, Number.MAX_SAFE_INTEGER), description: t(4000), financing: t(2000), photos,
  },
  suppliers: { name: t(140, true), type: choice("Supplier", "Auction", "Private seller", "Trade-in"), email, phone: t(36), notes: t(2000) },
  customers: { name: t(140, true), email, phone: t(36), preferences: t(2000), assigned_to: integer(1, Number.MAX_SAFE_INTEGER) },
  leads: {
    kind: choice("enquiry", "test-drive", "reservation", "valuation", "consignment", "contact"), name: t(140, true), email, phone: t(36),
    message: t(3000), vehicle_id: integer(1, Number.MAX_SAFE_INTEGER), customer_id: integer(1, Number.MAX_SAFE_INTEGER), requested_at: date,
    car_details: t(1000), photos, assigned_to: integer(1, Number.MAX_SAFE_INTEGER),
    status: choice("new", "contacted", "approved", "closed", "declined"), follow_up: date,
  },
  interactions: {
    customer_id: integer(1, Number.MAX_SAFE_INTEGER), lead_id: integer(1, Number.MAX_SAFE_INTEGER),
    channel: choice("Email", "Phone", "WhatsApp", "In person", "Other"), notes: t(3000, true),
  },
  deals: {
    vehicle_id: integer(1, Number.MAX_SAFE_INTEGER), customer_id: integer(1, Number.MAX_SAFE_INTEGER),
    salesperson_id: integer(1, Number.MAX_SAFE_INTEGER), agreed: cash(1),
    stage: choice("quote", "negotiating", "reserved", "sold", "cancelled"),
    payment_type: choice("cash", "instalment"), notes: t(4000),
  },
  instalments: { deal_id: integer(1, Number.MAX_SAFE_INTEGER), due_date: requiredDate, amount: cash(1) },
  payments: {
    deal_id: integer(1, Number.MAX_SAFE_INTEGER), amount: cash(1),
    method: choice("Cash", "Bank transfer", "Card", "Mobile money", "Other"),
    reference: t(140), kind: choice("deposit", "instalment", "final", "payment"),
  },
  expenses: {
    vehicle_id: integer(1, Number.MAX_SAFE_INTEGER),
    category: choice("Repairs", "Transport", "Preparation", "Marketing", "Administration", "Other"),
    amount: cash(1), expense_date: requiredDate, notes: t(2000),
  },
  orders: {
    supplier_id: integer(1, Number.MAX_SAFE_INTEGER), vehicle_id: integer(1, Number.MAX_SAFE_INTEGER),
    description: t(2000, true), cost: cash(), delivery_date: date,
    status: choice("draft", "ordered", "in-transit", "received", "cancelled"), notes: t(2000),
  },
};

export const permissions: Record<string, [string, string]> = {
  vehicles: ["owner manager accountant sales", "owner manager"],
  suppliers: ["owner manager accountant", "owner manager"],
  customers: ["owner manager accountant sales", "owner manager sales"],
  leads: ["owner manager sales", "owner manager sales"],
  interactions: ["owner manager sales", "owner manager sales"],
  deals: ["owner manager accountant sales", "owner manager sales"],
  instalments: ["owner manager accountant sales", "owner manager accountant"],
  payments: ["owner manager accountant sales", "owner manager accountant sales"],
  expenses: ["owner manager accountant", "owner manager accountant"],
  orders: ["owner manager accountant", "owner manager"],
};

export function validate(table: string, body: Record<string, unknown>, partial: boolean) {
  const schema = fields[table];
  assert(schema && body && typeof body === "object" && !Array.isArray(body), "Invalid form");
  return Object.fromEntries(
    Object.entries(schema)
      .filter(([key]) => !partial || Object.hasOwn(body, key))
      .map(([key, parse]) => {
        try {
          return [key, parse(body[key])];
        } catch (error) {
          const err = error as Error;
          throw httpError(key.replaceAll("_", " ") + ". " + err.message);
        }
      }),
  );
}