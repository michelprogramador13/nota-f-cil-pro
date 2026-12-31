// deno-lint-ignore-file no-explicit-any
import { createClient } from "npm:@supabase/supabase-js@2";
import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";
import { z } from "npm:zod@3";
import { DadosInvalidos, montarDps } from "./dps.ts";
import { abrirPfx, assinarDps, type Certificado, chavePkcs8 } from "./certificado.ts";
import { requisitar } from "./tls.ts";

// Endereços do leiaute 1.02:
// https://www.gov.br/nfse/pt-br/biblioteca/documentacao-tecnica/apis-prod-restrita-e-producao
const SEFIN = {
  homologacao: "https://sefin.producaorestrita.nfse.gov.br/API/SefinNacional",
  producao: "https://sefin.nfse.gov.br/v2",
};

const Pedido = z.object({
  nota_id: z.string().uuid(),
  senha_certificado: z.string().min(1).max(200),
  ambiente: z.enum(["homologacao", "producao"]),
});

const responder = (corpo: unknown, status = 200) =>
  new Response(JSON.stringify(corpo), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });

async function chamarSefin(url: string, cert: Certificado, metodo: "GET" | "POST", corpo?: string, aoEnviar?: () => void) {
  const destino = new URL(url);
  const conn = await Deno.connect({ hostname: destino.hostname, port: 443 });
  let expirou = false;
  const relogio = setTimeout(() => {
    expirou = true;
    conn.close();
  }, 45_000);
  try {
    const id = { cadeia: cert.cadeia, pkcs8: chavePkcs8(cert.chave) };
    return await requisitar(conn, destino, id, { metodo, corpo, aoEnviar });
  } catch (e) {
    throw expirou ? new Error("o servidor do governo demorou demais para responder") : e;
  } finally {
    clearTimeout(relogio);
    if (!expirou) conn.close();
  }
}

function lerJson(texto: string): any {
  try {
    return JSON.parse(texto);
  } catch {
    return null;
  }
}

function listarErros(status: number, dados: any): { codigo?: string; mensagem: string }[] {
  const lista = dados?.erros ?? dados?.erro ?? dados?.Erros ?? dados?.Erro;
  const itens = Array.isArray(lista) ? lista : lista ? [lista] : [];
  const erros = itens.map((e: any) => {
    if (typeof e === "string") return { mensagem: e };
    const mensagem = [e?.descricao ?? e?.Descricao ?? e?.mensagem ?? e?.Mensagem, e?.complemento ?? e?.Complemento]
      .filter(Boolean).join(" - ");
    return { codigo: e?.codigo ?? e?.Codigo, mensagem: mensagem || "Rejeição sem descrição" };
  });
  if (erros.length) return erros;
  if (status === 403 || status === 496) {
    return [{ mensagem: "O governo recusou o certificado digital. Confira se é um e-CNPJ A1 ICP-Brasil válido." }];
  }
  const texto = typeof dados === "string" ? dados : dados?.message ?? dados?.detail;
  if (texto) return [{ mensagem: String(texto) }];
  return [{ mensagem: `O sistema do governo respondeu com o erro ${status}. Tente novamente mais tarde.` }];
}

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
  if (!pedido.success) return responder({ error: "Dados inválidos", campos: pedido.error.flatten().fieldErrors }, 400);
  const { nota_id, senha_certificado, ambiente } = pedido.data;

  const atualizar = async (valores: Record<string, unknown>) => {
    const { error } = await supabase.from("notas_fiscais").update(valores).eq("id", nota_id).eq("user_id", user.id);
    if (error) console.error("emitir-nfse: falha ao gravar a nota:", error.message);
    return !error;
  };

  // Reserva a nota: duas chamadas simultâneas não transmitem a mesma nota.
  const { data: nota, error: erroNota } = await supabase.from("notas_fiscais")
    .update({ status: "enviando", ambiente, mensagem_erro: null })
    .eq("id", nota_id).eq("user_id", user.id).eq("status", "processando")
    .select().maybeSingle();
  if (erroNota) return responder({ error: "Não foi possível ler a nota: " + erroNota.message }, 500);
  if (!nota) return responder({ error: "Nota não encontrada ou já enviada." }, 409);

  const recusar = async (mensagem: string, status = 400) => {
    await atualizar({ status: "erro", mensagem_erro: mensagem });
    return responder({ error: mensagem }, status);
  };

  try {
    const { data: perfil } = await supabase.from("profiles").select("*").eq("user_id", user.id).maybeSingle();
    if (!perfil) return await recusar("Preencha os dados da empresa em Configurações.");

    const { data: registro } = await supabase.from("certificados").select("*")
      .eq("user_id", user.id).eq("ativo", true).maybeSingle();
    if (!registro) return await recusar("Envie seu certificado A1 na página Certificado A1.");
    const { data: arquivo } = await supabase.storage.from("certificados").download(registro.storage_path);
    if (!arquivo) return await recusar("Não foi possível abrir o arquivo do certificado. Envie-o novamente.");

    let cert: Certificado;
    try {
      cert = abrirPfx(new Uint8Array(await arquivo.arrayBuffer()), senha_certificado);
    } catch (e) {
      console.error("emitir-nfse: certificado não abriu:", (e as Error).message);
      return await recusar("Não foi possível abrir o certificado. Confira a senha e se o arquivo é um A1 válido.");
    }
    await supabase.from("certificados").update({ validade: cert.validade.toISOString() }).eq("id", registro.id);
    if (cert.validade < new Date()) {
      return await recusar(`Seu certificado venceu em ${cert.validade.toLocaleDateString("pt-BR")}. Envie um certificado válido.`);
    }

    const { id, infDps } = montarDps(perfil, nota, ambiente, new Date());
    const xml = assinarDps(id, infDps, cert);
    const gzip = new Response(new Blob([xml]).stream().pipeThrough(new CompressionStream("gzip")));
    const bytes = new Uint8Array(await gzip.arrayBuffer());
    let bin = "";
    for (const b of bytes) bin += String.fromCharCode(b);

    let enviado = false;
    let resposta;
    try {
      resposta = await chamarSefin(`${SEFIN[ambiente]}/nfse`, cert, "POST", JSON.stringify({ dpsXmlGZipB64: btoa(bin) }), () => {
        enviado = true;
      });
    } catch (e) {
      const motivo = (e as Error).message;
      console.error("emitir-nfse: falha na conexão:", motivo);
      if (!enviado) return await recusar("Não foi possível conectar ao sistema do governo: " + motivo, 502);

      // A resposta se perdeu depois do envio: a nota pode ter sido gerada, então consulta antes de concluir.
      const consulta = await chamarSefin(`${SEFIN[ambiente]}/dps/${id}`, cert, "GET").catch(() => null);
      const chave = consulta?.status === 200 ? lerJson(consulta.corpo)?.chaveAcesso : null;
      if (chave) {
        await atualizar({ status: "emitida", chave_acesso: chave });
        return responder({ success: true, chaveAcesso: chave });
      }
      const mensagem = "A conexão caiu durante o envio e não foi possível confirmar o resultado. " +
        "Confira no portal da NFS-e antes de emitir de novo, para não duplicar a nota.";
      await atualizar({ status: "incerta", mensagem_erro: mensagem });
      return responder({ error: mensagem }, 502);
    }

    const dados = lerJson(resposta.corpo);
    console.log("emitir-nfse: resposta da Sefin", resposta.status, "ambiente", ambiente);
    if ((resposta.status === 200 || resposta.status === 201) && dados?.chaveAcesso) {
      const salvo = await atualizar({
        status: "emitida",
        chave_acesso: dados.chaveAcesso,
        nfse_xml_gzip_b64: dados.nfseXmlGZipB64 ?? null,
      });
      return responder({
        success: true,
        chaveAcesso: dados.chaveAcesso,
        alertas: [
          ...(dados.alertas ?? []),
          ...(salvo ? [] : [{ mensagem: "A nota foi emitida, mas não foi salva aqui. Guarde a chave de acesso." }]),
        ],
      });
    }

    const erros = listarErros(resposta.status, dados);
    console.error("emitir-nfse: rejeitada", resposta.status, JSON.stringify(erros));
    await atualizar({
      status: "rejeitada",
      mensagem_erro: erros.map((e) => (e.codigo ? `[${e.codigo}] ` : "") + e.mensagem).join("\n").slice(0, 2000),
    });
    return responder({ success: false, erros });
  } catch (e) {
    if (e instanceof DadosInvalidos) return await recusar(e.message);
    console.error("emitir-nfse: erro inesperado:", (e as Error).stack ?? e);
    const motivo = ((e as Error)?.message ?? String(e)).slice(0, 500);
    return await recusar(`Erro inesperado ao preparar a nota: ${motivo}. Nada foi enviado ao governo.`, 500);
  }
});
