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
import { toast } from "sonner";
import { Send } from "lucide-react";
import { useNavigate } from "react-router-dom";

const UF_LIST = ["AC","AL","AP","AM","BA","CE","DF","ES","GO","MA","MT","MS","MG","PA","PB","PR","PE","PI","RJ","RN","RS","RO","RR","SC","SP","SE","TO"];

export default function EmitirNFSe() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [loading, setLoading] = useState(false);

  const [form, setForm] = useState({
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
    servico_codigo: "",
    servico_cnae: "",
    servico_discriminacao: "",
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

    setLoading(true);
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

    const { error } = await supabase.from("notas_fiscais").insert({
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
      servico_codigo: form.servico_codigo || null,
      servico_cnae: form.servico_cnae || null,
      servico_discriminacao: form.servico_discriminacao,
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
      status: "emitida",
    });

    setLoading(false);
    if (error) {
      toast.error("Erro ao emitir nota: " + error.message);
    } else {
      toast.success("NFS-e emitida com sucesso!");
      navigate("/notas");
    }
  };

  return (
    <div className="animate-fade-in space-y-6 max-w-4xl">
      <div>
        <h1 className="text-2xl font-display font-bold text-foreground">Emitir NFS-e</h1>
        <p className="text-muted-foreground text-sm mt-1">
          Preencha os dados para emissão da nota fiscal de serviço eletrônica
        </p>
      </div>

      <form onSubmit={handleSubmit} className="space-y-6">
        <Card className="border border-border">
          <CardHeader>
            <CardTitle className="text-base font-display">Dados do Tomador</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label>CPF/CNPJ *</Label>
                <Input placeholder="000.000.000-00" value={form.tomador_doc} onChange={set("tomador_doc")} required />
              </div>
              <div className="space-y-2">
                <Label>Nome / Razão Social *</Label>
                <Input placeholder="Nome completo ou razão social" value={form.tomador_nome} onChange={set("tomador_nome")} required />
              </div>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="space-y-2">
                <Label>E-mail</Label>
                <Input type="email" placeholder="email@exemplo.com" value={form.tomador_email} onChange={set("tomador_email")} />
              </div>
              <div className="space-y-2">
                <Label>Telefone</Label>
                <Input placeholder="(00) 00000-0000" value={form.tomador_telefone} onChange={set("tomador_telefone")} />
              </div>
              <div className="space-y-2">
                <Label>Inscrição Municipal</Label>
                <Input placeholder="Opcional" value={form.tomador_inscricao_municipal} onChange={set("tomador_inscricao_municipal")} />
              </div>
            </div>
            <Separator />
            <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
              <div className="space-y-2 md:col-span-2">
                <Label>Endereço</Label>
                <Input placeholder="Rua, Av..." value={form.tomador_endereco} onChange={set("tomador_endereco")} />
              </div>
              <div className="space-y-2">
                <Label>Número</Label>
                <Input placeholder="Nº" value={form.tomador_numero} onChange={set("tomador_numero")} />
              </div>
              <div className="space-y-2">
                <Label>Complemento</Label>
                <Input placeholder="Apto, Sala..." value={form.tomador_complemento} onChange={set("tomador_complemento")} />
              </div>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="space-y-2">
                <Label>Bairro</Label>
                <Input placeholder="Bairro" value={form.tomador_bairro} onChange={set("tomador_bairro")} />
              </div>
              <div className="space-y-2">
                <Label>Cidade</Label>
                <Input placeholder="Cidade" value={form.tomador_cidade} onChange={set("tomador_cidade")} />
              </div>
              <div className="space-y-2">
                <Label>UF</Label>
                <Select value={form.tomador_uf} onValueChange={(v) => setForm((f) => ({ ...f, tomador_uf: v }))}>
                  <SelectTrigger><SelectValue placeholder="UF" /></SelectTrigger>
                  <SelectContent>
                    {UF_LIST.map((uf) => <SelectItem key={uf} value={uf}>{uf}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
            </div>
          </CardContent>
        </Card>

        <Card className="border border-border">
          <CardHeader>
            <CardTitle className="text-base font-display">Dados do Serviço</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label>Código do Serviço (LC 116)</Label>
                <Input placeholder="Ex: 1.01" value={form.servico_codigo} onChange={set("servico_codigo")} />
              </div>
              <div className="space-y-2">
                <Label>CNAE</Label>
                <Input placeholder="Ex: 6201-5/00" value={form.servico_cnae} onChange={set("servico_cnae")} />
              </div>
            </div>
            <div className="space-y-2">
              <Label>Discriminação do Serviço *</Label>
              <Textarea placeholder="Descreva o serviço prestado..." rows={4} value={form.servico_discriminacao} onChange={set("servico_discriminacao")} required />
            </div>
          </CardContent>
        </Card>

        <Card className="border border-border">
          <CardHeader>
            <CardTitle className="text-base font-display">Valores e Tributos</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="space-y-2">
                <Label>Valor do Serviço (R$) *</Label>
                <Input placeholder="0,00" value={form.valor_servico} onChange={set("valor_servico")} required />
              </div>
              <div className="space-y-2">
                <Label>Deduções (R$)</Label>
                <Input placeholder="0,00" value={form.valor_deducoes} onChange={set("valor_deducoes")} />
              </div>
              <div className="space-y-2">
                <Label>Alíquota ISS (%)</Label>
                <Input placeholder="Ex: 5.00" value={form.aliquota_iss} onChange={set("aliquota_iss")} />
              </div>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
              <div className="space-y-2">
                <Label>PIS (R$)</Label>
                <Input placeholder="0,00" value={form.valor_pis} onChange={set("valor_pis")} />
              </div>
              <div className="space-y-2">
                <Label>COFINS (R$)</Label>
                <Input placeholder="0,00" value={form.valor_cofins} onChange={set("valor_cofins")} />
              </div>
              <div className="space-y-2">
                <Label>INSS (R$)</Label>
                <Input placeholder="0,00" value={form.valor_inss} onChange={set("valor_inss")} />
              </div>
              <div className="space-y-2">
                <Label>IR (R$)</Label>
                <Input placeholder="0,00" value={form.valor_ir} onChange={set("valor_ir")} />
              </div>
            </div>
            <div className="space-y-2">
              <Label>ISS Retido?</Label>
              <Select value={form.iss_retido} onValueChange={(v) => setForm((f) => ({ ...f, iss_retido: v }))}>
                <SelectTrigger className="w-48"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="nao">Não</SelectItem>
                  <SelectItem value="sim">Sim</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </CardContent>
        </Card>

        <div className="flex justify-end">
          <Button type="submit" disabled={loading} className="gap-2">
            <Send className="h-4 w-4" />
            {loading ? "Emitindo..." : "Emitir NFS-e"}
          </Button>
        </div>
      </form>
    </div>
  );
}
