Deno.serve(async (request) => {
  const authorization = request.headers.get("Authorization") || "";
  const apikey = request.headers.get("apikey") || Deno.env.get("SUPABASE_ANON_KEY")!;
  const headers = {
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Content-Type": "application/json",
  };
  if (request.method === "OPTIONS") return new Response(null, { headers });
  if (request.method !== "POST") return new Response(JSON.stringify({error:"Method not allowed"}),{headers,status:405});
  const result = await fetch(Deno.env.get("SUPABASE_URL") + "/functions/v1/staff-office/create-staff", {
    method:"POST", headers:{Authorization:authorization,apikey,"Content-Type":"application/json"},
    body:await request.text(),
  });
  return new Response(result.body,{headers,status:result.status});
});
