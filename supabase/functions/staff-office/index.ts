import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { cors, json, requireStaff, today, httpError } from "./auth.ts";
import { saveRecord, deleteRecord, dealSummary, visible } from "./business.ts";
import { exportDocument } from "./pdf.ts";
import { linkCustomer, manageTeam, passwordChange, remindStaff, reviewSubmission, staffVehicles } from "./office-flows.ts";

const money = (value: number) =>
  "BWP " + (value / 100).toLocaleString("en-BW", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const reference = (kind: string, id: number) => `${kind}-${new Date().getFullYear()}-${String(id).padStart(5, "0")}`;

async function brand(admin: ReturnType<typeof requireStaff> extends Promise<infer T> ? T["admin"] : never) {
  const { data } = await admin.from("settings").select("value").eq("key", "brand").maybeSingle();
  try { return JSON.parse(data?.value || "{}"); } catch { return {}; }
}

function parseFilters(url: URL) {
  const filters: Record<string, string | null> = {
    from: url.searchParams.get("from"),
    to: url.searchParams.get("to"),
    vehicle: url.searchParams.get("vehicle"),
    salesperson: url.searchParams.get("salesperson"),
    supplier: url.searchParams.get("supplier"),
  };
  if (filters.from && filters.to && filters.from > filters.to) throw httpError("The end date must follow the start date");
  return filters;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: cors });
  try {
    const url = new URL(req.url);
    const path = url.pathname.replace(/.*\/staff-office/, "") || "/";
    if (req.method === "GET" && path === "/staff-vehicles") return await staffVehicles(req);
    if (req.method === "GET" && path === "/reminders") return await remindStaff(req);
    if (req.method === "POST" && path === "/change-password") return await passwordChange(req);
    if (req.method === "POST" && path === "/link-customer") return await linkCustomer(req);
    if (req.method === "POST" && path === "/review-seller") return await reviewSubmission(req);
    if (req.method === "POST" && path === "/create-staff") return await manageTeam(req,"create");
    if (req.method === "POST" && path === "/update-staff") return await manageTeam(req,"update");
    if (path === "/export-formats" && req.method === "GET") {
      await requireStaff(req);
      return json({ formats: ["pdf", "docx"] });
    }
    if (path === "/reports" && req.method === "GET") {
      const { admin, userClient } = await requireStaff(req, ["owner", "manager", "accountant"]);
      const filters = parseFilters(url);
      const { data, error } = await userClient.rpc("dealership_report", { p_filters: filters });
      if (error) throw httpError(error.message, 500);
      const format = url.searchParams.get("format");
      if (format === "pdf" || format === "docx") {
        const brandInfo = await brand(admin);
        const rows = data.rows || [];
        const lines: [string, unknown][] = [
          ["Sale date range", (filters.from || "Start") + " to " + (filters.to || "Today")],
          ["Sales revenue", money(data.totals.revenue)], ["Acquisition cost", money(data.totals.acquisition)],
          ["Vehicle expenses", money(data.totals.vehicleExpenses)], ["Vehicle profit", money(data.totals.profit)],
          ["Overhead", money(data.totals.overhead)], ["Net after overhead", money(data.totals.net)],
          ...rows.map((row: Record<string, unknown>) => [
            String(row.sold_at) + " · " + row.vehicle,
            row.salesperson + " | " + row.supplier + " | Sale " + money(row.revenue as number) + " | Profit " + money(row.profit as number),
          ]),
          ...(data.stock || []).map((row: Record<string, unknown>) => ["Current stock · " + row.status, row.count]),
          ...(data.movement || []).map((row: Record<string, unknown>) => [row.month + " stock movement · " + row.status, row.count]),
          ...(data.engagement || []).map((row: Record<string, unknown>) => ["Enquiries · " + row.kind + " · " + row.status, row.count]),
          ...(data.interactionActivity || []).map((row: Record<string, unknown>) => [row.month + " customer interactions", row.count]),
        ];
        return exportDocument("Dealership report", "REPORT-" + today(), lines, brandInfo, today(), format, cors);
      }
      return json(data);
    }
    const docMatch = path.match(/^\/documents\/([^/]+)\/(\d+)$/);
    if (docMatch && req.method === "GET") {
      const [, type, idText] = docMatch;
      const id = Number(idText);
      const { staff, admin } = await requireStaff(req);
      const brandInfo = await brand(admin);
      const format = url.searchParams.get("format") || "pdf";
      assert(format === "pdf" || format === "docx", "Choose PDF or Word");
      if (type === "purchase-order") {
        assert(staff.role !== "sales" && (await visible(admin, "orders", staff, id)).length, "Order not found", 404);
        const { data: order } = await admin.from("orders").select("*").eq("id", id).single();
        const { data: supplier } = await admin.from("suppliers").select("name,email").eq("id", order.supplier_id).single();
        return exportDocument("Purchase order", reference("PO", id), [
          ["Supplier", supplier?.name], ["Supplier email", supplier?.email], ["Order status", order.status],
          ["Vehicle or items", order.description], ["Order value", money(order.cost)], ["Expected delivery", order.delivery_date], ["Notes", order.notes || "No additional notes"],
          ["Authorisation", "Approved by: ______________________________   Date: __________"],
        ], brandInfo, today(), format, cors);
      }
      if (!["quotation", "sales-contract", "receipt", "statement"].includes(type)) throw httpError("Document not found", 404);
      let dealId = id;
      let payment: Record<string, unknown> | null = null;
      if (type === "receipt") {
        const visiblePayments = await visible(admin, "payments", staff, id);
        payment = visiblePayments[0] || null;
        if (!payment) throw httpError("Payment not found", 404);
        dealId = Number(payment.deal_id);
      }
      assert((await visible(admin, "deals", staff, dealId)).length, "Deal not found", 404);
      const { data: deal } = await admin.from("deals").select("*").eq("id", dealId).single();
      const { data: customer } = await admin.from("customers").select("name,email,phone").eq("id", deal.customer_id).single();
      const { data: vehicle } = await admin.from("vehicles").select("make,model,year,vin,mileage,condition").eq("id", deal.vehicle_id).single();
      const summary = await dealSummary(admin, dealId);
      const common: [string, unknown][] = [
        ["Customer", customer.name], ["Contact", [customer.email, customer.phone].filter(Boolean).join("  |  ")],
        ["Vehicle", [vehicle.year, vehicle.make, vehicle.model].join(" ")], ["VIN", vehicle.vin],
      ];
      let title = "Vehicle quotation";
      let ref = reference("QUOTE", dealId);
      let lines: [string, unknown][] = [];
      if (payment) {
        title = "Payment receipt";
        ref = reference("REC", id);
        lines = [
          ...common, ["Payment date", String(payment.created_at).slice(0, 10)], ["Received", money(payment.amount as number)],
          ["Method", payment.method], ["Payment type", payment.kind], ["Reference", payment.reference],
          ["Outstanding balance", money(summary.balance)],
        ];
      } else if (type === "statement") {
        title = "Customer payment statement";
        ref = reference("STM", dealId);
        lines = [
          ...common, ["Agreed amount", money(deal.agreed)], ["Total paid", money(summary.paid)], ["Outstanding", money(summary.balance)],
          ["Overdue", money(summary.overdue)],
          ...summary.payments.map((p: Record<string, unknown>) => ["Payment #" + p.id, String(p.created_at).slice(0, 10) + " | " + p.kind + " | " + p.method + " | " + money(p.amount as number)]),
          ...summary.schedule.map((item) => ["Due " + item.due_date, money(item.amount) + " scheduled, " + money(item.remaining) + " outstanding (" + item.status + ")"]),
        ];
      } else if (type === "sales-contract") {
        assert(deal.stage === "sold", "Finalise the sale before generating its contract", 409);
        title = "Vehicle sales contract";
        ref = reference("SALE", dealId);
        lines = [
          ...common, ["Sale date", deal.sold_at], ["Mileage and condition", vehicle.mileage + " km, " + vehicle.condition],
          ["Agreed sale price", money(deal.agreed)], ["Payment terms", deal.payment_type],
          ["Paid and balance", money(summary.paid) + " paid | " + money(summary.balance) + " outstanding"],
          ["Terms and conditions", deal.notes || "The vehicle is sold subject to the agreed payment terms and dealership verification of the information supplied."],
          ...summary.schedule.map((i) => ["Scheduled due date", i.due_date + " | " + money(i.amount)]),
          ["Buyer signature", "___________________________________________   Date __________"],
          ["Dealership representative", "___________________________________________   Date __________"],
        ];
      } else {
        lines = [
          ...common, ["Quoted price", money(deal.agreed)], ["Payment option", deal.payment_type], ["Quote validity", "Valid for 7 days from the issue date, subject to vehicle availability."],
          ["Terms and notes", deal.notes || "Price excludes any separately agreed registration, licensing or finance charges."],
          ["Next step", "Contact Santa Motors to confirm availability, arrange a viewing and accept this quotation."],
        ];
      }
      return exportDocument(title, ref, lines, brandInfo, today(), format, cors);
    }
    if (path === "/save-record" && req.method === "POST") {
      const { staff, admin } = await requireStaff(req);
      const body = await req.json();
      const table = String(body.table || "");
      const id = body.id != null ? Number(body.id) : null;
      const changes = { ...(body.changes || body) } as Record<string, unknown>;
      delete changes.table;
      delete changes.id;
      const result = await saveRecord(admin, staff, table, id, changes);
      return json(result, id ? 200 : 201);
    }
    if (path === "/delete-record" && req.method === "POST") {
      const { staff, admin } = await requireStaff(req);
      const body = await req.json();
      const table = String(body.table || "");
      const id = Number(body.id);
      assert(Number.isFinite(id), "Record not found", 404);
      return json(await deleteRecord(admin, staff, table, id));
    }
    throw httpError("Endpoint not found", 404);
  } catch (error) {
    const err = error as Error & { status?: number };
    return json({ error: err.message || "Request failed" }, err.status || 400);
  }
});

function assert(condition: boolean, message: string, status = 400) {
  if (!condition) throw httpError(message, status);
}
