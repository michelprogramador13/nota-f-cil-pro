// deno-lint-ignore-file no-explicit-any
import { createClient } from "npm:@supabase/supabase-js@2";
import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";
import { z } from "npm:zod@3";
import { abrirPfx } from "../emitir-nfse/certificado.ts";

const responder = (corpo: unknown, status = 200) =>
  new Response(JSON.stringify(corpo), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });

const Pedido = z.object({
  senha_certificado: z.string().min(1).max(200),
  pfx_base64: z.string().min(1).max(5_000_000),
});

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });

  const authorization = req.headers.get("Authorization");
  if (!authorization) return responder({ error: "Não autorizado" }, 401);
  const supabase = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!, {
    global: { headers: { Authorization: authorization } },
  });
  const { data: { user } } = await supabase.auth.getUser(authorization.replace(/^Bearer\s+/i, ""));
  if (!user) return responder({ error: "Sua sessão expirou. Entre novamente." }, 401);

  const pedido = Pedido.safeParse(await req.json().catch(() => null));
  if (!pedido.success) return responder({ error: "Informe a senha e o arquivo do certificado." }, 400);

  try {
    const bin = atob(pedido.data.pfx_base64);
    const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0));
    const cert = abrirPfx(bytes, pedido.data.senha_certificado);
    return responder({
      validade: cert.validade.toISOString(),
      vencido: cert.validade < new Date(),
    });
  } catch (e) {
    console.error("validar-certificado: certificado não abriu:", (e as Error).message);
    return responder({ error: "Não foi possível abrir o certificado. Confira a senha e se o arquivo é um certificado A1 (.pfx/.p12) válido." }, 400);
  }
});
