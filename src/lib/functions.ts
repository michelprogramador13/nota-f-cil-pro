import { supabase } from "@/integrations/supabase/client";

const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL;
const SUPABASE_PUBLISHABLE_KEY = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;

export type ErroResposta = {
  codigo?: string;
  mensagem?: string;
  descricao?: string;
};

export type DadosResposta = {
  error?: string;
  mensagem?: string;
  success?: boolean;
  chaveAcesso?: string;
  alertas?: { mensagem?: string; descricao?: string }[];
  erros?: ErroResposta[];
  validade?: string;
  vencido?: boolean;
  nome?: string;
  [chave: string]: unknown;
};

export type RespostaFuncao = {
  ok: boolean;
  status: number;
  data: DadosResposta | null;
};

/**
 * Chama uma Edge Function e devolve o corpo JSON mesmo em respostas de erro,
 * para que a tela possa exibir a mensagem real enviada pelo servidor.
 */
export async function chamarFuncao(nome: string, corpo: unknown): Promise<RespostaFuncao> {
  const { data: { session } } = await supabase.auth.getSession();
  if (!session) throw new Error("Sua sessão expirou. Entre novamente.");

  const resposta = await fetch(`${SUPABASE_URL}/functions/v1/${nome}`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${session.access_token}`,
      apikey: SUPABASE_PUBLISHABLE_KEY,
    },
    body: JSON.stringify(corpo),
  });

  const texto = await resposta.text();
  let data: DadosResposta | null = null;
  if (texto) {
    try {
      data = JSON.parse(texto) as DadosResposta;
    } catch {
      data = { error: texto.slice(0, 500) };
    }
  }
  return { ok: resposta.ok, status: resposta.status, data };
}
