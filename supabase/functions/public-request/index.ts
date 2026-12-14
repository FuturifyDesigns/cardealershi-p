import { createClient } from "npm:@supabase/supabase-js@2";

const headers = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "apikey, authorization, content-type, x-client-info",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Content-Type": "application/json",
  "Cache-Control": "no-store",
};

const kinds = ["enquiry", "test-drive", "reservation", "valuation", "consignment", "contact"];
const respond = (body: unknown, status = 200) => new Response(JSON.stringify(body), { headers, status });
const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);

function reject(message: string, status = 400): never {
  throw Object.assign(new Error(message), { status });
}

function field(form: FormData, key: string, max: number) {
  const value = form.get(key);
  if (value != null && typeof value !== "string") return reject("Invalid " + key);
  const text = value?.trim() || "";
  if (text.length > max) return reject("Shorten the " + key.replaceAll("_", " ") + " field");
  return text || null;
}

async function imageExtension(file: File) {
  if (file.size > 5 * 1024 * 1024) return reject("Each image must be 5 MB or smaller");
  const bytes = new Uint8Array(await file.slice(0, 12).arrayBuffer());
  if (file.type === "image/jpeg" && bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255) return "jpg";
  if (file.type === "image/png" && [137, 80, 78, 71, 13, 10, 26, 10].every((byte, i) => bytes[i] === byte)) return "png";
  if (file.type === "image/webp" && String.fromCharCode(...bytes.slice(0, 4)) === "RIFF" &&
      String.fromCharCode(...bytes.slice(8, 12)) === "WEBP") return "webp";
  return reject("Upload JPEG, PNG or WebP photos only");
}

Deno.serve(async (request) => {
  if (request.method === "OPTIONS") return new Response(null, { headers });
  if (request.method !== "POST") return respond({ error: "Method not allowed" }, 405);
  if (Number(request.headers.get("content-length") || 0) > 42 * 1024 * 1024) return respond({ error: "The submission is too large" }, 413);
  const uploaded: string[] = [];
  try {
    const form = await request.formData().catch(() => reject("Invalid request"));
    if (form.get("website")) return reject("Invalid request");
    const kind = field(form, "kind", 30);
    if (!kind || !kinds.includes(kind)) return reject("Choose a valid request type");
    const name = field(form, "name", 140);
    const email = field(form, "email", 254)?.toLowerCase() || null;
    const phone = field(form, "phone", 36);
    const message = field(form, "message", 3000);
    if (!name || (!email && !phone)) return reject("Enter your name and at least one contact method");
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return reject("Enter a valid email address");
    if (phone && !/^\+?[\d\s().-]{7,36}$/.test(phone)) return reject("Enter a valid telephone number");
    if (kind === "contact" && !message) return reject("Enter a message");

    const seller = kind === "valuation" || kind === "consignment";
    const files = form.getAll("files").filter((file): file is File => file instanceof File && file.size > 0);
    const carDetails = seller ? field(form, "car_details", 1000) : null;
    let vehicleId: number | null = null;
    let requestedAt: string | null = null;
    if (seller) {
      if (!carDetails || !files.length || files.length > 8) return reject("Enter vehicle details and upload one to eight photos");
      const extensions = await Promise.all(files.map(imageExtension));
      for (const [i, file] of files.entries()) {
        const path = crypto.randomUUID() + "." + extensions[i];
        const { error } = await admin.storage.from("seller-submissions").upload(path, file, { contentType: file.type });
        if (error) return reject("Unable to upload vehicle photos. Try again.", 503);
        uploaded.push(path);
      }
    } else if (kind !== "contact") {
      vehicleId = Number(field(form, "vehicle_id", 18));
      if (!Number.isSafeInteger(vehicleId) || vehicleId < 1) return reject("Choose a listed vehicle");
      const { data: vehicle } = await admin.from("vehicles").select("status").eq("id", vehicleId).eq("demo_stock", false).maybeSingle();
      if (!vehicle || (!["available","reserved"].includes(vehicle.status)) ||
          (kind === "reservation" && vehicle.status !== "available")) return reject("This vehicle is no longer available for this request", 409);
      if (kind === "test-drive" || kind === "reservation") {
        requestedAt = field(form, "requested_at", 10);
        const now = new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Gaborone" }).format(new Date());
        const date = requestedAt ? new Date(requestedAt) : null;
        if (!requestedAt || !/^\d{4}-\d{2}-\d{2}$/.test(requestedAt) || !date ||
            !Number.isFinite(date.getTime()) || date.toISOString().slice(0, 10) !== requestedAt || requestedAt < now) {
          return reject("Choose a date from today onwards");
        }
      }
    }
    const { data, error } = await admin.from("leads").insert({
      kind, name, email, phone, message, vehicle_id: vehicleId, requested_at: requestedAt,
      car_details: carDetails, status: "new", photos: uploaded.map(path => "seller-submissions/" + path),
    }).select("id").single();
    if (error) return reject("Unable to save your request. Try again.", 503);
    return respond({ id: data.id }, 201);
  } catch (error) {
    if (uploaded.length) await admin.storage.from("seller-submissions").remove(uploaded);
    const failure = error as Error & { status?: number };
    return respond({ error: failure.status ? failure.message : "Unable to submit request" }, failure.status || 500);
  }
});
