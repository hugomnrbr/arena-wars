// Supabase Edge Function: autentica jogadores usando nome de usuário + senha.
// A chave service_role fica somente no ambiente seguro da Edge Function.
import { createClient } from "npm:@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

function reply(status: number, body: Record<string, unknown>) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return reply(405, { error: "Método não permitido." });

  try {
    const { username, password } = await req.json();
    const cleanUsername = String(username || "").trim();
    const cleanPassword = String(password || "");
    if (cleanUsername.length < 3 || cleanUsername.length > 20 || !cleanPassword) {
      return reply(400, { error: "Nome ou senha inválidos." });
    }

    const supabaseUrl = Deno.env.get("SUPABASE_URL");
    const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
    const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    if (!supabaseUrl || !anonKey || !serviceRoleKey) {
      console.error("[arena-login-by-username] Variáveis de ambiente ausentes.");
      return reply(500, { error: "Login por nome ainda não está configurado." });
    }

    const admin = createClient(supabaseUrl, serviceRoleKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const publicClient = createClient(supabaseUrl, anonKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });

    // A consulta privilegiada ocorre somente no servidor; o e-mail nunca é
    // enviado ao navegador nem exposto por uma função SQL pública.
    const { data: profile, error: profileError } = await admin
      .from("profiles")
      .select("id")
      .eq("username", cleanUsername)
      .maybeSingle();

    if (profileError || !profile?.id) {
      return reply(401, { error: "Nome ou senha incorretos." });
    }

    const { data: authUser, error: userError } = await admin.auth.admin.getUserById(profile.id);
    const email = authUser?.user?.email;
    if (userError || !email) {
      return reply(401, { error: "Nome ou senha incorretos." });
    }

    const { data, error } = await publicClient.auth.signInWithPassword({
      email,
      password: cleanPassword,
    });
    if (error || !data.session || !data.user) {
      return reply(401, { error: "Nome ou senha incorretos." });
    }

    return reply(200, { session: data.session });
  } catch (error) {
    console.error("[arena-login-by-username] Falha ao autenticar.");
    return reply(400, { error: "Não foi possível processar o login." });
  }
});
