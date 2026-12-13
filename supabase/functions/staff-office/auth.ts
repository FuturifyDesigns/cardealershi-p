import { createClient, SupabaseClient } from "npm:@supabase/supabase-js@2";

export const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

export type Staff = { id: number; email: string; name: string; role: string; active: boolean };

export function clients(req: Request) {
  const authHeader = req.headers.get("Authorization") || "";
  const url = Deno.env.get("SUPABASE_URL")!;
  const anon = Deno.env.get("SUPABASE_ANON_KEY")!;
  const userClient = createClient(url, anon, { global: { headers: { Authorization: authHeader } } });
  const admin = createClient(url, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  return { userClient, admin, authHeader };
}

export async function requireStaff(req: Request, roles?: string[]): Promise<{ staff: Staff; admin: SupabaseClient; userClient: SupabaseClient }> {
  const { userClient, admin } = clients(req);
  const { data: { user }, error } = await userClient.auth.getUser();
  if (error || !user) throw httpError("Sign in required", 401);
  const { data: staff } = await admin.from("staff").select("id,email,name,role,active").eq("auth_user_id", user.id).eq("active", true).maybeSingle();
  if (!staff) throw httpError("Sign in required", 401);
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