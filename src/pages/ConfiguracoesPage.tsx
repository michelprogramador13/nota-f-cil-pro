import { useState, useEffect } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Separator } from "@/components/ui/separator";
import { toast } from "sonner";

export default function ConfiguracoesPage() {
  const { user } = useAuth();
  const queryClient = useQueryClient();

  const { data: profile, isLoading } = useQuery({
    queryKey: ["profile", user?.id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("profiles")
        .select("*")
        .maybeSingle();
      if (error) throw error;
      return data;
    },
    enabled: !!user,
  });

  const [form, setForm] = useState({
    cnpj: "", inscricao_municipal: "", razao_social: "", nome_fantasia: "",
    endereco: "", numero: "", bairro: "", cidade: "", cep: "", uf: "",
    email: "", telefone: "", regime_tributario: "", natureza_operacao: "",
    codigo_ibge_municipio: "",
  });

  useEffect(() => {
    if (profile) {
      setForm({
        cnpj: profile.cnpj || "",
        inscricao_municipal: profile.inscricao_municipal || "",
        razao_social: profile.razao_social || "",
        nome_fantasia: profile.nome_fantasia || "",
        endereco: profile.endereco || "",
        numero: profile.numero || "",
        bairro: profile.bairro || "",
        cidade: profile.cidade || "",
        cep: profile.cep || "",
        uf: profile.uf || "",
        email: profile.email || "",
        telefone: profile.telefone || "",
        regime_tributario: profile.regime_tributario || "",
        natureza_operacao: profile.natureza_operacao || "",
        codigo_ibge_municipio: (profile as any).codigo_ibge_municipio || "",
      });
    }
  }, [profile]);

  const set = (key: string) => (e: React.ChangeEvent<HTMLInputElement>) =>
    setForm((f) => ({ ...f, [key]: e.target.value }));

  const saveMutation = useMutation({
    mutationFn: async () => {
      if (!user) throw new Error("Não autenticado");
      const { error } = await supabase
        .from("profiles")
        .update(form)
        .eq("user_id", user.id);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["profile"] });
      toast.success("Configurações salvas com sucesso!");
    },
    onError: (err: any) => {
      toast.error("Erro ao salvar: " + err.message);
    },
  });

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    saveMutation.mutate();
  };

  if (isLoading) {
    return <p className="text-muted-foreground">Carregando...</p>;
  }

  return (
    <div className="animate-fade-in space-y-6 max-w-3xl">
      <div>
        <h1 className="text-2xl font-display font-bold text-foreground">Configurações</h1>
        <p className="text-muted-foreground text-sm mt-1">
          Configure os dados do prestador de serviço
        </p>
      </div>

      <form onSubmit={handleSave} className="space-y-6">
        <Card className="border border-border">
          <CardHeader>
            <CardTitle className="text-base font-display">Dados do Prestador</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label>CNPJ</Label>
                <Input placeholder="00.000.000/0000-00" value={form.cnpj} onChange={set("cnpj")} />
              </div>
              <div className="space-y-2">
                <Label>Inscrição Municipal</Label>
                <Input placeholder="Inscrição municipal" value={form.inscricao_municipal} onChange={set("inscricao_municipal")} />
              </div>
            </div>
            <div className="space-y-2">
              <Label>Razão Social</Label>
              <Input placeholder="Razão social da empresa" value={form.razao_social} onChange={set("razao_social")} />
            </div>
            <div className="space-y-2">
              <Label>Nome Fantasia</Label>
              <Input placeholder="Nome fantasia" value={form.nome_fantasia} onChange={set("nome_fantasia")} />
            </div>
            <Separator />
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="space-y-2 md:col-span-2">
                <Label>Endereço</Label>
                <Input placeholder="Rua, Av..." value={form.endereco} onChange={set("endereco")} />
              </div>
              <div className="space-y-2">
                <Label>Número</Label>
                <Input placeholder="Nº" value={form.numero} onChange={set("numero")} />
              </div>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="space-y-2">
                <Label>Bairro</Label>
                <Input placeholder="Bairro" value={form.bairro} onChange={set("bairro")} />
              </div>
              <div className="space-y-2">
                <Label>Cidade</Label>
                <Input placeholder="Cidade" value={form.cidade} onChange={set("cidade")} />
              </div>
              <div className="space-y-2">
                <Label>UF</Label>
                <Input placeholder="SP" maxLength={2} value={form.uf} onChange={set("uf")} />
              </div>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label>CEP</Label>
                <Input placeholder="00000-000" value={form.cep} onChange={set("cep")} />
              </div>
              <div className="space-y-2">
                <Label>Código IBGE do Município *</Label>
                <Input placeholder="Ex: 3550308 (São Paulo)" value={form.codigo_ibge_municipio} onChange={set("codigo_ibge_municipio")} />
                <p className="text-xs text-muted-foreground">
                  7 dígitos. Consulte em <a href="https://www.ibge.gov.br/explica/codigos-dos-municipios.php" target="_blank" rel="noopener noreferrer" className="underline text-primary">ibge.gov.br</a>
                </p>
              </div>
            </div>
            <Separator />
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label>E-mail</Label>
                <Input type="email" placeholder="email@empresa.com" value={form.email} onChange={set("email")} />
              </div>
              <div className="space-y-2">
                <Label>Telefone</Label>
                <Input placeholder="(00) 00000-0000" value={form.telefone} onChange={set("telefone")} />
              </div>
            </div>
          </CardContent>
        </Card>

        <Card className="border border-border">
          <CardHeader>
            <CardTitle className="text-base font-display">Regime Tributário</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label>Regime Especial de Tributação</Label>
                <Input placeholder="Ex: Simples Nacional" value={form.regime_tributario} onChange={set("regime_tributario")} />
              </div>
              <div className="space-y-2">
                <Label>Natureza da Operação</Label>
                <Input placeholder="Ex: Tributação no município" value={form.natureza_operacao} onChange={set("natureza_operacao")} />
              </div>
            </div>
          </CardContent>
        </Card>

        <div className="flex justify-end">
          <Button type="submit" disabled={saveMutation.isPending}>
            {saveMutation.isPending ? "Salvando..." : "Salvar configurações"}
          </Button>
        </div>
      </form>
    </div>
  );
}
