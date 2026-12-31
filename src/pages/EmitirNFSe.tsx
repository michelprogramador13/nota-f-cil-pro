import { useState } from "react";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Separator } from "@/components/ui/separator";
import { Badge } from "@/components/ui/badge";
import { toast } from "sonner";
import { Send, ShieldCheck, AlertTriangle, CheckCircle } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { chamarFuncao } from "@/lib/functions";
import TomadorForm from "@/components/nfse/TomadorForm";
import ServicoForm from "@/components/nfse/ServicoForm";
import ValoresForm from "@/components/nfse/ValoresForm";

const UF_LIST = ["AC","AL","AP","AM","BA","CE","DF","ES","GO","MA","MT","MS","MG","PA","PB","PR","PE","PI","RJ","RN","RS","RO","RR","SC","SP","SE","TO"];

type ResultadoEmissao = {
  success?: boolean;
  error?: string;
  chaveAcesso?: string;
  alertas?: { mensagem?: string; descricao?: string }[];
  erros?: { codigo?: string; mensagem?: string; descricao?: string }[];
};

export type NFSeFormData = {
  tomador_doc: string;
  tomador_nome: string;
  tomador_email: string;
  tomador_telefone: string;
  tomador_inscricao_municipal: string;
  tomador_endereco: string;
  tomador_numero: string;
  tomador_complemento: string;
  tomador_bairro: string;
  tomador_cidade: string;
  tomador_uf: string;
  tomador_cep: string;
  servico_codigo: string;
  servico_cnae: string;
  servico_discriminacao: string;
  servico_nbs: string;
  ibscbs_ind_op: string;
  ibscbs_class_trib: string;
  valor_servico: string;
  valor_deducoes: string;
  aliquota_iss: string;
  valor_pis: string;
  valor_cofins: string;
  valor_inss: string;
  valor_ir: string;
  iss_retido: string;
};

export default function EmitirNFSe() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [loading, setLoading] = useState(false);
  const [senhaCertificado, setSenhaCertificado] = useState("");
  const [ambiente, setAmbiente] = useState<"homologacao" | "producao">("homologacao");
  const [resultado, setResultado] = useState<ResultadoEmissao | null>(null);

  const [form, setForm] = useState<NFSeFormData>({
    tomador_doc: "",
    tomador_nome: "",
    tomador_email: "",
    tomador_telefone: "",
    tomador_inscricao_municipal: "",
    tomador_endereco: "",
    tomador_numero: "",
    tomador_complemento: "",
    tomador_bairro: "",
    tomador_cidade: "",
    tomador_uf: "",
    tomador_cep: "",
    servico_codigo: "",
    servico_cnae: "",
    servico_discriminacao: "",
    servico_nbs: "",
    ibscbs_ind_op: "",
    ibscbs_class_trib: "",
    valor_servico: "",
    valor_deducoes: "",
    aliquota_iss: "",
    valor_pis: "",
    valor_cofins: "",
    valor_inss: "",
    valor_ir: "",
    iss_retido: "nao",
  });

  const set = (key: string) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
    setForm((f) => ({ ...f, [key]: e.target.value }));

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    if (!form.tomador_doc || !form.tomador_nome || !form.servico_discriminacao) {
      toast.error("Preencha os campos obrigatórios");
      return;
    }

    const docDigitos = form.tomador_doc.replace(/\D/g, "");
    if (docDigitos.length !== 11 && docDigitos.length !== 14) {
      toast.error("O CPF do tomador deve ter 11 dígitos, ou o CNPJ, 14.");
      return;
    }
    const servicoDigitos = form.servico_codigo.replace(/\D/g, "");
    if (servicoDigitos.length !== 6) {
      toast.error("Informe o código do serviço com 6 dígitos (ex.: 14.01.01).");
      return;
    }
    const nbsDigitos = form.servico_nbs.replace(/\D/g, "");
    const indOpDigitos = form.ibscbs_ind_op.replace(/\D/g, "");
    const classTribDigitos = form.ibscbs_class_trib.replace(/\D/g, "");
    if (nbsDigitos || indOpDigitos || classTribDigitos) {
      if (nbsDigitos.length !== 9 || indOpDigitos.length !== 6 || classTribDigitos.length !== 6) {
        toast.error("Para IBS/CBS, preencha os três códigos: NBS (9 dígitos), indicador da operação (6) e classificação tributária (6) — ou deixe os três em branco.");
        return;
      }
    }
    const enderecoCampos = [
      form.tomador_endereco, form.tomador_numero, form.tomador_bairro,
      form.tomador_cidade, form.tomador_uf, form.tomador_cep,
    ];
    const temEndereco = enderecoCampos.some((v) => v.trim());
    if (!temEndereco) {
      if (form.iss_retido === "sim") {
        toast.error("Com ISS retido, informe o endereço completo do tomador (endereço, número, bairro, cidade, UF e CEP).");
        return;
      }
    } else if (enderecoCampos.some((v) => !v.trim()) || form.tomador_cep.replace(/\D/g, "").length !== 8) {
      toast.error("Endereço do tomador incompleto: informe endereço, número, bairro, cidade, UF e CEP (8 dígitos).");
      return;
    }
    if (!senhaCertificado) {
      toast.error("Informe a senha do certificado digital");
      return;
    }

    setLoading(true);
    setResultado(null);

    const valorServico = parseFloat(form.valor_servico.replace(",", ".")) || 0;
    const aliquotaIss = parseFloat(form.aliquota_iss.replace(",", ".")) || 0;
    const valorIss = (valorServico * aliquotaIss) / 100;
    const deducoes = parseFloat(form.valor_deducoes.replace(",", ".")) || 0;
    const pis = parseFloat(form.valor_pis.replace(",", ".")) || 0;
    const cofins = parseFloat(form.valor_cofins.replace(",", ".")) || 0;
    const inss = parseFloat(form.valor_inss.replace(",", ".")) || 0;
    const ir = parseFloat(form.valor_ir.replace(",", ".")) || 0;
    const issRetido = form.iss_retido === "sim";
    const valorLiquido = valorServico - deducoes - pis - cofins - inss - ir - (issRetido ? valorIss : 0);

    // 1. Save nota to database first
    const { data: nota, error: insertError } = await supabase.from("notas_fiscais").insert({
      user_id: user.id,
      tomador_doc: form.tomador_doc,
      tomador_nome: form.tomador_nome,
      tomador_email: form.tomador_email || null,
      tomador_telefone: form.tomador_telefone || null,
      tomador_inscricao_municipal: form.tomador_inscricao_municipal || null,
      tomador_endereco: form.tomador_endereco || null,
      tomador_numero: form.tomador_numero || null,
      tomador_complemento: form.tomador_complemento || null,
      tomador_bairro: form.tomador_bairro || null,
      tomador_cidade: form.tomador_cidade || null,
      tomador_uf: form.tomador_uf || null,
      tomador_cep: form.tomador_cep || null,
      servico_codigo: form.servico_codigo || null,
      servico_cnae: form.servico_cnae || null,
      servico_discriminacao: form.servico_discriminacao,
      servico_nbs: form.servico_nbs || null,
      ibscbs_ind_op: form.ibscbs_ind_op || null,
      ibscbs_class_trib: form.ibscbs_class_trib || null,
      valor_servico: valorServico,
      valor_deducoes: deducoes,
      aliquota_iss: aliquotaIss,
      valor_iss: valorIss,
      valor_pis: pis,
      valor_cofins: cofins,
      valor_inss: inss,
      valor_ir: ir,
      iss_retido: issRetido,
      valor_liquido: valorLiquido,
      status: "processando",
    }).select().single();

    if (insertError || !nota) {
      setLoading(false);
      toast.error("Erro ao salvar nota: " + (insertError?.message || "erro desconhecido"));
      return;
    }

    // 2. Call the edge function to emit via Sefin Nacional
    try {
      const resposta = await chamarFuncao("emitir-nfse", {
        nota_id: nota.id,
        senha_certificado: senhaCertificado,
        ambiente,
      });
      const fnData = resposta.data;

      if (!resposta.ok) {
        const mensagem = fnData?.error || fnData?.mensagem || `O servidor respondeu com o erro ${resposta.status}.`;
        const erros = Array.isArray(fnData?.erros) ? fnData.erros : [];
        toast.error(mensagem);
        setResultado({ success: false, error: mensagem, erros });
      } else if (fnData?.success) {
        toast.success("NFS-e emitida com sucesso!");
        setResultado({
          success: true,
          chaveAcesso: fnData.chaveAcesso,
          alertas: fnData.alertas,
        });
      } else {
        const erros = Array.isArray(fnData?.erros) ? fnData.erros : [];
        if (fnData?.error) {
          toast.error(fnData.error);
          setResultado({ success: false, error: fnData.error, erros });
        } else if (erros.length) {
          toast.error("NFS-e rejeitada pela Sefin Nacional");
          setResultado({ success: false, erros });
        } else {
          setResultado({ success: false, error: "A Sefin Nacional respondeu sem detalhes do resultado.", erros: [] });
          toast.error("Não foi possível confirmar a emissão da NFS-e.");
        }
      }
    } catch (err: unknown) {
      const mensagem = (err as Error).message || "erro desconhecido";
      toast.error("Erro inesperado: " + mensagem);
      setResultado({ success: false, error: mensagem, erros: [] });
    }

    setLoading(false);
  };

  return (
    <div className="animate-fade-in space-y-6 max-w-4xl">
      <div>
        <h1 className="text-2xl font-display font-bold text-foreground">Emitir NFS-e</h1>
        <p className="text-muted-foreground text-sm mt-1">
          Preencha os dados para emissão da nota fiscal de serviço eletrônica via Sefin Nacional
        </p>
      </div>

      {resultado && (
        <Card className={`border ${resultado.success ? "border-primary/50 bg-primary/5" : "border-destructive/50 bg-destructive/5"}`}>
          <CardContent className="pt-4">
            {resultado.success ? (
              <div className="flex items-start gap-3">
                <CheckCircle className="h-5 w-5 text-primary mt-0.5 shrink-0" />
                <div>
                  <p className="font-semibold text-sm text-foreground">NFS-e emitida com sucesso!</p>
                  <p className="text-xs text-muted-foreground mt-1">
                    Chave de acesso: <code className="bg-muted px-1 rounded">{resultado.chaveAcesso}</code>
                  </p>
                  {resultado.alertas?.length > 0 && (
                    <div className="mt-2">
                      <p className="text-xs font-medium">Alertas:</p>
                      {resultado.alertas.map((a, i) => (
                        <p key={i} className="text-xs text-muted-foreground">{a.mensagem || a.descricao}</p>
                      ))}
                    </div>
                  )}
                  <Button
                    variant="outline"
                    size="sm"
                    className="mt-3"
                    onClick={() => navigate("/notas")}
                  >
                    Ver notas emitidas
                  </Button>
                </div>
              </div>
            ) : (
              <div className="flex items-start gap-3">
                <AlertTriangle className="h-5 w-5 text-destructive mt-0.5 shrink-0" />
                <div>
                  <p className="font-semibold text-sm text-destructive">Erro na emissão</p>
                  {resultado.error && (
                    <p className="text-sm text-foreground mt-1 whitespace-pre-wrap">{resultado.error}</p>
                  )}
                  {resultado.erros?.map((e, i) => (
                    <p key={i} className="text-sm text-foreground mt-1 whitespace-pre-wrap">
                      {e.codigo && <span className="font-mono">[{e.codigo}]</span>} {e.mensagem || e.descricao || JSON.stringify(e)}
                    </p>
                  ))}
                </div>
              </div>
            )}
          </CardContent>
        </Card>
      )}

      <form onSubmit={handleSubmit} className="space-y-6">
        {/* Ambiente & Certificado */}
        <Card className="border border-border">
          <CardHeader>
            <CardTitle className="text-base font-display flex items-center gap-2">
              <ShieldCheck className="h-5 w-5 text-primary" />
              Ambiente e Certificado
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label>Ambiente de emissão</Label>
                <Select value={ambiente} onValueChange={(v) => setAmbiente(v as "homologacao" | "producao")}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="homologacao">
                      🧪 Homologação (testes)
                    </SelectItem>
                    <SelectItem value="producao">
                      🏢 Produção (real)
                    </SelectItem>
                  </SelectContent>
                </Select>
                {ambiente === "homologacao" && (
                  <p className="text-xs text-muted-foreground">
                    Notas emitidas em homologação não têm validade fiscal
                  </p>
                )}
              </div>
              <div className="space-y-2">
                <Label>Senha do certificado digital *</Label>
                <Input
                  type="password"
                  placeholder="Senha do seu certificado A1"
                  value={senhaCertificado}
                  onChange={(e) => setSenhaCertificado(e.target.value)}
                  required
                />
              </div>
            </div>
          </CardContent>
        </Card>

        <TomadorForm form={form} set={set} setForm={setForm} ufList={UF_LIST} />
        <ServicoForm form={form} set={set} />
        <ValoresForm form={form} set={set} setForm={setForm} />

        <div className="flex justify-end gap-3">
          <Badge variant="outline" className="self-center">
            {ambiente === "homologacao" ? "🧪 Homologação" : "🏢 Produção"}
          </Badge>
          <Button type="submit" disabled={loading} className="gap-2">
            <Send className="h-4 w-4" />
            {loading ? "Emitindo via Sefin Nacional..." : "Emitir NFS-e"}
          </Button>
        </div>
      </form>
    </div>
  );
}
