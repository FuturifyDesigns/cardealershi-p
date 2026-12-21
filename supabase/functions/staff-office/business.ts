import type { SupabaseClient } from "npm:@supabase/supabase-js@2";
import type { Staff } from "./auth.ts";
import { httpError, today } from "./auth.ts";
import { fields, isSellerRequest, permissions, validate } from "./fields.ts";

const assert = (condition: boolean, message: string, status = 400) => {
  if (!condition) throw httpError(message, status);
};

async function writeAudit(admin: SupabaseClient, staffId: number, action: string, entity: string, recordId: number, details: string | null) {
  await admin.from("audit").insert({ staff_id: staffId, action, entity, record_id: recordId, details });
}

async function dealSummary(admin: SupabaseClient, dealId: number) {
  const { data: deal } = await admin.from("deals").select("*").eq("id", dealId).maybeSingle();
  if (!deal) throw httpError("Deal not found", 404);
  const { data: payments } = await admin.from("payments").select("*").eq("deal_id", dealId).order("id");
  const { data: instalments } = await admin.from("instalments").select("*").eq("deal_id", dealId).order("due_date");
  const paid = (payments || []).reduce((sum, p) => sum + p.amount, 0);
  let applied = paid;
  const schedule = (instalments || []).map((item) => {
    const settled = Math.min(applied, item.amount);
    applied -= settled;
    const remaining = item.amount - settled;
    const status = remaining === 0 ? "paid" : item.due_date < today() ? "overdue" : "upcoming";
    return { ...item, paid: settled, remaining, status };
  });
  return { deal, payments: payments || [], paid, schedule, balance: deal.agreed - paid,
    overdue: schedule.reduce((sum, item) => sum + (item.status === "overdue" ? item.remaining : 0), 0) };
}

async function visible(admin: SupabaseClient, table: string, staff: Staff, id?: number) {
  let query = admin.from(table).select("*").order("id", { ascending: false });
  if (id != null) query = query.eq("id", id);
  if (staff.role === "sales") {
    const scope: Record<string, string> = {
      customers: "assigned_to", leads: "assigned_to", deals: "salesperson_id", interactions: "staff_id",
    };
    if (scope[table]) query = query.eq(scope[table], staff.id);
    if (table === "leads") query = query.not("kind", "in", "(valuation,consignment)");
    if (table === "instalments" || table === "payments") {
      const { data: deals } = await admin.from("deals").select("id").eq("salesperson_id", staff.id);
      const ids = (deals || []).map((d) => d.id);
      if (!ids.length) return [];
      query = query.in("deal_id", ids);
    }
  }
  const { data } = await query;
  return data || [];
}

async function refExists(admin: SupabaseClient, table: string, id: number | null | undefined, staffOnly = false) {
  if (!id) return false;
  let q = admin.from(table).select("id").eq("id", id);
  if (staffOnly) q = q.eq("active", true);
  const { data } = await q.maybeSingle();
  return Boolean(data);
}

export async function saveRecord(admin: SupabaseClient, staff: Staff, table: string, id: number | null, input: Record<string, unknown>) {
  for (const key of Object.keys(input)) {
    if (input[key] === "") input[key] = null;
  }
  assert(Object.hasOwn(permissions, table), "Your role cannot change this record", 403);
  assert(permissions[table][1].split(" ").includes(staff.role), "Your role cannot change this record", 403);
  assert(!id || table !== "payments", "Payment records are permanent once saved", 409);

  const values = validate(table, input, Boolean(id)) as Record<string, unknown>;
  const changes = { ...values };
  const old = id ? (await visible(admin, table, staff, id))[0] : null;
  assert(!id || old, "Record not found", 404);
  const next = { ...(old || {}), ...changes };

  if (table === "leads" && isSellerRequest(String(next.kind)) && (!old || !isSellerRequest(String(old.kind)))) {
    assert(!next.vehicle_id && !["approved", "declined"].includes(String(next.status)), "Use the seller review workflow to publish or decline");
  }
  if (table === "leads" && old && isSellerRequest(String(old.kind))) {
    assert(next.kind === old.kind && next.vehicle_id === old.vehicle_id, "Use the seller review workflow to link a listing");
    assert(next.status === old.status || !["approved", "declined"].includes(String(next.status)), "Use the seller review buttons to approve or decline");
    assert(!["declined", "closed"].includes(String(old.status)) || next.status === old.status, "This seller request is closed");
  }
  if (staff.role === "sales") {
    if (["customers", "leads"].includes(table)) changes.assigned_to = staff.id;
    if (table === "deals") {
      changes.salesperson_id = staff.id;
      assert((await visible(admin, "customers", staff, Number(next.customer_id))).length, "Choose a customer assigned to you", 403);
    }
    if (table === "payments") assert((await visible(admin, "deals", staff, Number(next.deal_id))).length, "Deal not found", 404);
    if (table === "interactions") {
      assert(!next.customer_id || (await visible(admin, "customers", staff, Number(next.customer_id))).length, "Customer not found", 404);
      assert(!next.lead_id || (await visible(admin, "leads", staff, Number(next.lead_id))).length, "Lead not found", 404);
    }
    if (table === "leads" && next.customer_id) {
      assert((await visible(admin, "customers", staff, Number(next.customer_id))).length, "Customer not found", 404);
    }
  }
  if (table === "leads" && !isSellerRequest(String(next.kind)) && !["closed","declined"].includes(String(next.status))) {
    const assignee = changes.assigned_to ?? next.assigned_to;
    const { data: salesperson } = assignee ? await admin.from("staff").select("id").eq("id", assignee)
      .eq("active", true).eq("role", "sales").maybeSingle() : { data: null };
    assert(salesperson, "Assign an active salesperson");
    assert(next.follow_up, "Enter a follow-up date");
  }
  if (table === "interactions") {
    assert(next.customer_id || next.lead_id, "Choose a lead or customer");
    changes.staff_id = staff.id;
  }
  if (table === "vehicles") {
    const { data: commitment } = await admin.from("deals").select("stage").eq("vehicle_id", id).in("stage", ["reserved", "sold"]).maybeSingle();
    assert(!commitment || !changes.status || changes.status === commitment.stage, "Change availability from the linked deal");
    assert(next.status !== "sold" || commitment?.stage === "sold" || old?.status === "sold", "Finalise a sale from Sales & quotes");
    if (["available", "reserved"].includes(String(next.status))) {
      const photos = Array.isArray(next.photos) ? next.photos : [];
      assert(photos.length, "Upload at least one image file for showroom vehicles");
    }
    for (const key of ["supplier_id"]) {
      if (changes[key] != null) assert(await refExists(admin, "suppliers", Number(changes[key])), "Choose an existing record");
    }
  }
  if (table === "payments" || table === "instalments") {
    const { data: deal } = await admin.from("deals").select("*").eq("id", next.deal_id).single();
    assert(deal, "Deal not found", 404);
    assert(deal.stage === "reserved" || deal.stage === "sold", "Reserve or finalise the deal first");
    if (table === "payments") {
      const summary = await dealSummary(admin, deal.id);
      assert(Number(next.amount) <= summary.balance, "Payment exceeds the outstanding balance");
      changes.staff_id = staff.id;
    } else {
      assert(deal.payment_type === "instalment", "Select instalments on the deal first");
      const { data: rows } = await admin.from("instalments").select("amount").eq("deal_id", deal.id).neq("id", id || 0);
      const scheduled = (rows || []).reduce((s, r) => s + r.amount, 0);
      assert(scheduled + Number(next.amount) <= deal.agreed, "Schedule would exceed the agreed sale price");
    }
  }
  if (table === "orders") {
    if (old?.status === "received") {
      assert(next.status === "received" && old.vehicle_id === next.vehicle_id && old.cost === next.cost &&
        old.supplier_id === next.supplier_id, "A received order retains its vehicle, acquisition cost and supplier");
    }
    if (next.status === "received" && next.vehicle_id && old?.status !== "received") {
      const { data: vehicle } = await admin.from("vehicles").select("status,photos").eq("id", next.vehicle_id).single();
      const { data: existing } = await admin.from("orders").select("id").eq("vehicle_id", next.vehicle_id).eq("status", "received").neq("id", id || 0).maybeSingle();
      assert(vehicle && vehicle.status !== "sold" && !existing, "Vehicle already has a received order or a final sale", 409);
      const vehicleUpdate: Record<string, unknown> = { purchase_price: next.cost, supplier_id: next.supplier_id };
      if (vehicle.status === "incoming" && Array.isArray(vehicle.photos) && vehicle.photos.some(Boolean)) vehicleUpdate.status = "available";
      await admin.from("vehicles").update(vehicleUpdate).eq("id", next.vehicle_id);
      await writeAudit(admin, staff.id, "receive purchase", "vehicles", next.vehicle_id, String(vehicleUpdate.status ?? ""));
    }
  }
  if (table === "deals") {
    assert(!old || !["sold", "cancelled"].includes(old.stage), "Finalised and cancelled deals are read-only");
    const { data: vehicle } = await admin.from("vehicles").select("*").eq("id", next.vehicle_id).single();
    const summary = old ? await dealSummary(admin, id!) : null;
    const paid = summary?.paid || 0;
    const { data: instRows } = old ? await admin.from("instalments").select("amount").eq("deal_id", id!) : { data: [] };
    const scheduled = (instRows || []).reduce((s, r) => s + r.amount, 0);
    assert(!old || old.vehicle_id === next.vehicle_id, "Create a new deal for a different vehicle");
    assert(!paid || old.customer_id === next.customer_id, "A deal with payments must retain its customer");
    assert(Number(next.agreed) >= Math.max(paid, scheduled), "Agreed price must cover payments and the instalment schedule");
    assert(!paid || ["reserved", "sold"].includes(String(next.stage)), "A deal with payments must remain reserved or be finalised");
    assert(!scheduled || next.payment_type === "instalment", "Remove scheduled instalments before switching to cash");
    if (["reserved", "sold"].includes(String(next.stage))) {
      const { data: conflict } = await admin.from("deals").select("id").eq("vehicle_id", vehicle.id).neq("id", id || 0).in("stage", ["reserved", "sold"]).maybeSingle();
      assert(!conflict && ["available", "reserved"].includes(vehicle.status), "Vehicle is unavailable", 409);
      await admin.from("vehicles").update({ status: next.stage }).eq("id", vehicle.id);
      await writeAudit(admin, staff.id, "availability", "vehicles", vehicle.id, String(next.stage));
    } else if (old?.stage === "reserved") {
      await admin.from("vehicles").update({ status: "available" }).eq("id", vehicle.id);
      await writeAudit(admin, staff.id, "availability", "vehicles", vehicle.id, "available");
    }
    if (next.stage === "sold") {
      changes.sold_at = today();
      changes.supplier_id = vehicle.supplier_id;
    }
  }

  let recordId = id;
  if (id) {
    const { error } = await admin.from(table).update(changes).eq("id", id);
    if (error) throw httpError(error.message, 400);
    await writeAudit(admin, staff.id, "update", table, id, String(next.status ?? next.stage ?? "") || null);
  } else {
    const { data, error } = await admin.from(table).insert(changes).select("id").single();
    if (error) throw httpError(error.message, 400);
    recordId = data.id;
    await writeAudit(admin, staff.id, "create", table, recordId, String(next.status ?? next.stage ?? "") || null);
  }
  const catalogue = table === "vehicles" || table === "deals" || table === "orders";
  return { id: recordId, catalogue };
}

export async function deleteRecord(admin: SupabaseClient, staff: Staff, table: string, id: number) {
  assert(Object.hasOwn(permissions, table), "Your role cannot change this record", 403);
  assert(permissions[table][1].split(" ").includes(staff.role), "Your role cannot change this record", 403);
  const deletable = ["interactions", "leads", "customers", "suppliers", "expenses", "orders", "payments", "instalments"];
  assert(deletable.includes(table), "This record cannot be deleted", 403);
  const rows = await visible(admin, table, staff, id);
  const record = rows[0];
  assert(record, "Record not found", 404);
  if (table === "orders") assert(record.status !== "received", "Received purchase orders cannot be deleted", 409);
  if (table === "customers") {
    const { data: deals } = await admin.from("deals").select("id").eq("customer_id", id).limit(1);
    assert(!deals?.length, "Remove or reassign linked sales before deleting this customer", 409);
  }
  if (table === "suppliers") {
    const { data: vehicles } = await admin.from("vehicles").select("id").eq("supplier_id", id).limit(1);
    const { data: orders } = await admin.from("orders").select("id").eq("supplier_id", id).limit(1);
    assert(!vehicles?.length && !orders?.length, "This supplier is linked to vehicles or purchase orders", 409);
  }
  if (table === "leads") {
    await admin.from("interactions").delete().eq("lead_id", id);
  }
  if (table === "customers") {
    await admin.from("interactions").delete().eq("customer_id", id);
  }
  const { error } = await admin.from(table).delete().eq("id", id);
  if (error) throw httpError(error.message, 400);
  await writeAudit(admin, staff.id, "delete", table, id, String(record.status ?? record.stage ?? record.channel ?? "") || null);
  return { ok: true, catalogue: false };
}

export { dealSummary, visible };
