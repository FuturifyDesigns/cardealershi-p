import { createClient } from "npm:@supabase/supabase-js@2";
import { httpError, identifyStaff, json, requireStaff, today } from "./auth.ts";
import { dealSummary, visible } from "./business.ts";
import { isSellerRequest, validate } from "./fields.ts";

const assert = (condition: unknown, message: string, status = 400) => {
  if (!condition) throw httpError(message, status);
};

export async function staffVehicles(req: Request) {
  const { staff, admin } = await requireStaff(req);
  const salesFields = "id,make,model,year,trim,mileage,condition,colour,status,price,photos";
  const { data, error } = await admin.from("vehicles").select(staff.role === "sales" ? salesFields : "*")
    .eq("demo_stock", false).order("id", { ascending: false });
  if (error) throw httpError("Unable to load showroom records", 500);
  return json(data || []);
}

export async function passwordChange(req: Request) {
  const { staff, admin, user } = await identifyStaff(req);
  const body = await req.json();
  const current = typeof body.current === "string" ? body.current : "";
  const password = typeof body.password === "string" ? body.password : "";
  assert(password.length >= 16 && password.length <= 72, "Use a password of 16 to 72 characters");
  assert(current && current !== password, "Choose a new password different from your current one");
  const verifier = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!,
    { auth: { persistSession: false, autoRefreshToken: false } });
  const checked = await verifier.auth.signInWithPassword({ email: staff.email, password: current });
  assert(!checked.error && checked.data.user?.id === user.id, "Current password is incorrect", 403);
  const { error } = await admin.auth.admin.updateUserById(user.id, { password });
  if (error) throw httpError(error.message);
  if (staff.must_change_password) {
    const { error: staffError } = await admin.from("staff").update({ must_change_password: false }).eq("id", staff.id);
    if (staffError) throw httpError("The password changed, but staff access is still locked. Contact the manager.", 500);
  }
  return json({ ok: true, temporary: staff.must_change_password });
}

export async function manageTeam(req: Request, action: "create" | "update") {
  const { staff, admin } = await requireStaff(req, ["manager"]);
  const body = await req.json();
  const permitted = ["sales","accountant"];
  const role = String(body.role || "sales");
  assert(permitted.includes(role),"Choose Salesperson or Accountant");
  if (action === "update") {
    const { data: profile } = await admin.from("staff").select("role").eq("id",body.id).maybeSingle();
    assert(profile && permitted.includes(profile.role),"This staff account cannot be changed by the Manager",403);
    const changes: {role:string;active?:boolean} = {role};
    if (typeof body.active === "boolean" || body.active === 0 || body.active === 1) changes.active=Boolean(body.active);
    const {error} = await admin.from("staff").update(changes).eq("id",body.id);
    if (error) throw httpError(error.message);
    await admin.from("audit").insert({staff_id:staff.id,action:"update staff access",entity:"staff",record_id:body.id});
    return json({ok:true});
  }
  const email=String(body.email || "").trim().toLowerCase();
  const name=String(body.name || "").trim();
  const password=typeof body.password==="string" ? body.password : "";
  assert(name && name.length<=140 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) && email.length<=254,"Enter a name and valid email address");
  assert(password.length>=16 && password.length<=72,"Use a temporary password of 16 to 72 characters");
  const result = await admin.auth.admin.createUser({email,password,email_confirm:true});
  if (result.error || !result.data.user) throw httpError("Unable to create this sign-in. Check whether the email is in use.");
  const authUserId=result.data.user.id;
  const {data,error}=await admin.from("staff").insert({auth_user_id:authUserId,email,name,role,active:true,must_change_password:true}).select("id").single();
  if (error) {
    await admin.auth.admin.deleteUser(authUserId);
    throw httpError("Unable to create the staff profile");
  }
  await admin.from("audit").insert({staff_id:staff.id,action:"create staff account",entity:"staff",record_id:data.id});
  return json({id:data.id},201);
}

export async function remindStaff(req: Request) {
  const { staff, admin } = await requireStaff(req);
  const date = today();
  const upcoming = new Date(date + "T00:00:00Z");
  upcoming.setUTCDate(upcoming.getUTCDate() + 3);
  const cutoff = upcoming.toISOString().slice(0, 10);
  const leads = staff.role === "accountant" ? [] : await visible(admin, "leads", staff);
  const items = leads.filter(lead=>lead.follow_up && lead.follow_up <= cutoff && !["closed","declined"].includes(lead.status))
    .map(lead=>({entity:"leads",id:lead.id,date:lead.follow_up,label:"Follow up with "+lead.name}));
  if (staff.role !== "sales") {
    const { data, error } = await admin.from("instalments").select("deal_id").lte("due_date", cutoff);
    if (error) throw httpError("Unable to load instalment reminders",500);
    for (const id of new Set((data || []).map(row=>row.deal_id))) {
      const summary = await dealSummary(admin,id);
      for (const instalment of summary.schedule.filter(row=>row.remaining > 0 && row.due_date <= cutoff)) {
        items.push({entity:"instalments",id:instalment.id,date:instalment.due_date,label:"Payment due on deal #"+id});
      }
    }
  }
  return json(items.sort((a,b)=>a.date.localeCompare(b.date)).map(item=>({...item,overdue:item.date<date})));
}

export async function linkCustomer(req: Request) {
  const { staff, admin } = await requireStaff(req, ["owner","manager","sales"]);
  const { id } = await req.json();
  assert(Number.isSafeInteger(id) && id > 0,"Invalid lead");
  const [lead] = await visible(admin, "leads", staff, id);
  assert(lead && !isSellerRequest(lead.kind),"Buyer lead not found",404);
  if (lead.customer_id) return json({id:lead.customer_id});
  assert(lead.assigned_to && lead.follow_up, "Assign a salesperson and enter a follow-up date first");
  const { data,error } = await admin.from("leads").update({customer_id:null}).eq("id",id).select("customer_id").single();
  if (error) throw httpError(error.message);
  return json({id:data.customer_id});
}

export async function reviewSubmission(req: Request) {
  const { staff, admin } = await requireStaff(req, ["owner", "manager"]);
  const { id, decision, vehicle } = await req.json();
  assert(Number.isSafeInteger(id) && id > 0 && ["publish","decline"].includes(decision),"Invalid review");
  const { data: lead } = await admin.from("leads").select("kind,photos,vehicle_id,status").eq("id",id).maybeSingle();
  assert(lead && isSellerRequest(lead.kind),"Seller request not found",404);
  assert(!lead.vehicle_id && !["approved","closed","declined"].includes(lead.status),"This request has already been resolved",409);
  let listing: Record<string,unknown> | null = null;
  const uploaded: string[] = [];
  try {
    if (decision === "publish") {
      assert(vehicle && Array.isArray(vehicle.photos) && vehicle.photos.length >= 1 && vehicle.photos.length <= 8 &&
        vehicle.photos.every((path: unknown)=>typeof path === "string" && lead.photos.includes(path)),
      "Select one or more photos from this submission");
      listing = validate("vehicles",{...vehicle,status:"available",photos:[]},false);
      assert(Number(listing.price) > 0,"Enter an asking price");
      const publicPhotos:string[] = [];
      for (const path of new Set<string>(vehicle.photos)) {
        if (!path.startsWith("seller-submissions/")) {
          const url = new URL(path);
          const project = new URL(Deno.env.get("SUPABASE_URL")!);
          assert(url.origin === project.origin && url.pathname.startsWith("/storage/v1/object/public/vehicle-photos/"),
            "This older submission contains a photo that cannot be published");
          publicPhotos.push(path);
          continue;
        }
        const key = path.slice("seller-submissions/".length);
        const { data: blob, error: downloadError } = await admin.storage.from("seller-submissions").download(key);
        if (downloadError || !blob) throw httpError("A submitted photo could not be opened",500);
        const destination = "showroom/" + crypto.randomUUID() + "." + key.split(".").at(-1);
        const { error } = await admin.storage.from("vehicle-photos").upload(destination,blob,{ contentType:blob.type });
        if (error) throw httpError("A submitted photo could not be published",500);
        uploaded.push(destination);
        publicPhotos.push(admin.storage.from("vehicle-photos").getPublicUrl(destination).data.publicUrl);
      }
      listing.photos=publicPhotos;
    }
    const { data,error } = await admin.rpc("finalize_seller_review",{p_staff_id:staff.id,p_lead_id:id,p_decision:decision,p_vehicle:listing});
    if (error) throw httpError(error.message,error.code==="23505"?409:400);
    return json(data);
  } catch (error) {
    if (uploaded.length) await admin.storage.from("vehicle-photos").remove(uploaded);
    throw error;
  }
}
