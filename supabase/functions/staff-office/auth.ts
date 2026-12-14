import { createClient, SupabaseClient } from "npm:@supabase/supabase-js@2";

export const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "GET, POST, PUT, PATCH, DELETE, OPTIONS",
  "Access-Control-Max-Age": "86400",
};

export type Staff = { id: number; email: string; name: string; role: string; active: boolean; must_change_password: boolean };

export function clients(req: Request) {
  const authHeader = req.headers.get("Authorization") || "";
  const url = Deno.env.get("SUPABASE_URL")!;
  const anon = Deno.env.get("SUPABASE_ANON_KEY")!;
  const userClient = createClient(url, anon, { global: { headers: { Authorization: authHeader } } });
  const admin = createClient(url, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  return { userClient, admin, authHeader };
}

export async function identifyStaff(req: Request) {
  const { userClient, admin } = clients(req);
  const { data: { user }, error } = await userClient.auth.getUser();
  if (error || !user) throw httpError("Sign in required", 401);
  const { data: staff } = await admin.from("staff").select("id,email,name,role,active,must_change_password").eq("auth_user_id", user.id).eq("active", true).maybeSingle();
  if (!staff) throw httpError("Sign in required", 401);
  return { staff: staff as Staff, admin, userClient, user };
}

export async function requireStaff(req: Request, roles?: string[]) {
  const { staff, admin, userClient } = await identifyStaff(req);
  if (staff.must_change_password) {
    const { data, error } = await userClient.rpc("temporary_password_deferred");
    if (error || data !== true) throw httpError("Change your temporary password or skip for this sign-in", 403);
  }
  if (roles && !roles.includes(staff.role)) throw httpError("Your role cannot access this", 403);
  return { staff, admin, userClient };
}

export function httpError(message: string, status = 400): Error {
  return Object.assign(new Error(message), { status });
}

export function json(data: unknown, status = 200) {
  return new Response(JSON.stringify(data), { status, headers: { ...cors, "Content-Type": "application/json" } });
}

export function today() {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Gaborone" }).format(new Date());
}
