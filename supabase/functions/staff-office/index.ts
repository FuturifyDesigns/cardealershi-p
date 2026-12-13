import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { cors, json, requireStaff, today, httpError } from "./auth.ts";
import { saveRecord, dealSummary, visible } from "./business.ts";
import PDFDocument from "npm:pdfkit@0.15.2";

const money = (value: number) =>
  "BWP " + (value / 100).toLocaleString("en-BW", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

async function buildPdf(title: string, reference: string, lines: [string, unknown][], brand: Record<string, string | undefined>, generated: string) {
  const chunks: Uint8Array[] = [];
  const document = new PDFDocument({ size: "A4", margin: 50, bufferPages: true, info: { Title: title, Author: brand.name || "Motorhouse" } });
  document.on("data", (chunk: Uint8Array) => chunks.push(chunk));
  const done = new Promise<Uint8Array>((resolve) => {
    document.on("end", () => {
      const total = chunks.reduce((n, c) => n + c.length, 0);
      const out = new Uint8Array(total);
      let offset = 0;
      for (const c of chunks) { out.set(c, offset); offset += c.length; }
      resolve(out);
    });
  });
  document.rect(0, 0, 595, 124).fill("#17231e");
  document.fillColor("#ffffff").font("Helvetica-Bold").fontSize(21).text(brand.name || "Motorhouse", 50, 42);
  document.font("Helvetica").fontSize(10).fillColor("#d9e2d8").text([brand.location, brand.email, brand.phone].filter(Boolean).join("   |   "));
  document.y = 151;
  document.fillColor("#17231e").fontSize(24).font("Helvetica-Bold").text(title);
  document.font("Helvetica").fontSize(10).text(reference + "   |   Generated " + generated).moveDown(1.6);
  for (const [label, value] of lines) {
    document.font("Helvetica-Bold").fontSize(10).text(label);
    document.font("Helvetica").fontSize(11).text(String(value ?? "—")).moveDown(0.67);
  }
  const pages = document.bufferedPageRange();
  for (let page = pages.start; page < pages.start + pages.count; page++) {
    document.switchToPage(page);
    const bottom = document.page.margins.bottom;
    document.page.margins.bottom = 0;
    document.fontSize(8).fillColor("#57685f").text((brand.name || "Motorhouse") + "  /  " + reference + "  /  " + (page + 1), 50, document.page.height - 35);
    document.page.margins.bottom = bottom;
  }
  document.end();
  return done;
}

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
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  try {
    const url = new URL(req.url);
    const path = url.pathname.replace(/.*\/staff-office/, "") || "/";
    if (path === "/reports" && req.method === "GET") {
      const { admin, userClient } = await requireStaff(req, ["owner", "manager", "accountant"]);
      const filters = parseFilters(url);
      const { data, error } = await userClient.rpc("dealership_report", { p_filters: filters });
      if (error) throw httpError(error.message, 500);
      const format = url.searchParams.get("format");
      if (format === "pdf") {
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
        const pdf = await buildPdf("Dealership report", "REPORT-" + today(), lines, brandInfo, today());
        return new Response(pdf, {
          headers: { ...cors, "Content-Type": "application/pdf", "Content-Disposition": 'attachment; filename="dealership-report.pdf"' },
        });
      }
      return json(data);
    }
    const docMatch = path.match(/^\/documents\/([^/]+)\/(\d+)$/);
    if (docMatch && req.method === "GET") {
      const [, type, idText] = docMatch;
      const id = Number(idText);
      const { staff, admin } = await requireStaff(req);
      const brandInfo = await brand(admin);
      if (type === "purchase-order") {
        assert(staff.role !== "sales" && (await visible(admin, "orders", staff, id)).length, "Order not found", 404);
        const { data: order } = await admin.from("orders").select("*").eq("id", id).single();
        const { data: supplier } = await admin.from("suppliers").select("name,email").eq("id", order.supplier_id).single();
        const pdf = await buildPdf("Purchase order", "PO-" + id, [
          ["Supplier", supplier?.name], ["Supplier email", supplier?.email], ["Order status", order.status],
          ["Vehicle or items", order.description], ["Cost", money(order.cost)], ["Expected delivery", order.delivery_date], ["Notes", order.notes],
          ["Approved by", "Name and signature ______________________________   Date __________"],
        ], brandInfo, today());
        return pdfResponse(pdf, "purchase-order-" + id + ".pdf");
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
      let ref = "QUOTE-" + dealId;
      let lines: [string, unknown][] = [];
      if (payment) {
        title = "Payment receipt";
        ref = "REC-" + id;
        lines = [
          ...common, ["Payment date", String(payment.created_at).slice(0, 10)], ["Received", money(payment.amount as number)],
          ["Method", payment.method], ["Payment type", payment.kind], ["Reference", payment.reference],
          ["Outstanding balance", money(summary.balance)],
        ];
      } else if (type === "statement") {
        title = "Customer payment statement";
        ref = "STM-" + dealId;
        lines = [
          ...common, ["Agreed amount", money(deal.agreed)], ["Total paid", money(summary.paid)], ["Outstanding", money(summary.balance)],
          ["Overdue", money(summary.overdue)],
          ...summary.payments.map((p: Record<string, unknown>) => ["Payment #" + p.id, String(p.created_at).slice(0, 10) + " | " + p.kind + " | " + p.method + " | " + money(p.amount as number)]),
          ...summary.schedule.map((item) => ["Due " + item.due_date, money(item.amount) + " scheduled, " + money(item.remaining) + " outstanding (" + item.status + ")"]),
        ];
      } else if (type === "sales-contract") {
        assert(deal.stage === "sold", "Finalise the sale before generating its contract", 409);
        title = "Vehicle sales contract";
        ref = "SALE-" + dealId;
        lines = [
          ...common, ["Sale date", deal.sold_at], ["Mileage and condition", vehicle.mileage + " km, " + vehicle.condition],
          ["Agreed sale price", money(deal.agreed)], ["Payment terms", deal.payment_type],
          ["Paid and balance", money(summary.paid) + " paid | " + money(summary.balance) + " outstanding"],
          ["Agreed terms and conditions", deal.notes],
          ...summary.schedule.map((i) => ["Scheduled due date", i.due_date + " | " + money(i.amount)]),
          ["Buyer signature", "___________________________________________   Date __________"],
          ["Dealership representative", "___________________________________________   Date __________"],
        ];
      } else {
        lines = [
          ...common, ["Quoted price", money(deal.agreed)], ["Payment option", deal.payment_type], ["Validity and terms", deal.notes],
          ["Next step", "Contact the dealership to confirm availability and accept the quote."],
        ];
      }
      const pdf = await buildPdf(title, ref, lines, brandInfo, today());
      return pdfResponse(pdf, ref.toLowerCase() + ".pdf");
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
    throw httpError("Endpoint not found", 404);
  } catch (error) {
    const err = error as Error & { status?: number };
    return json({ error: err.message || "Request failed" }, err.status || 400);
  }
});

function assert(condition: boolean, message: string, status = 400) {
  if (!condition) throw httpError(message, status);
}

function pdfResponse(pdf: Uint8Array, filename: string) {
  return new Response(pdf, {
    headers: { ...cors, "Content-Type": "application/pdf", "Content-Disposition": `attachment; filename="${filename}"` },
  });
}