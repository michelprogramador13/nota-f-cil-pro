import { useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Separator } from "@/components/ui/separator";
import { toast } from "sonner";
import { Send } from "lucide-react";

export default function EmitirNFSe() {
  const [loading, setLoading] = useState(false);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setTimeout(() => {
      setLoading(false);
      toast.success("NFS-e emitida com sucesso!", {
        description: "Nota fiscal nº 000001 gerada.",
      });
    }, 1500);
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
        {/* Tomador */}
        <Card className="border border-border">
          <CardHeader>
            <CardTitle className="text-base font-display">Dados do Tomador</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="tomador-doc">CPF/CNPJ</Label>
                <Input id="tomador-doc" placeholder="000.000.000-00" />
              </div>
              <div className="space-y-2">
                <Label htmlFor="tomador-nome">Nome / Razão Social</Label>
                <Input id="tomador-nome" placeholder="Nome completo ou razão social" />
              </div>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="space-y-2">
                <Label htmlFor="tomador-email">E-mail</Label>
                <Input id="tomador-email" type="email" placeholder="email@exemplo.com" />
              </div>
              <div className="space-y-2">
                <Label htmlFor="tomador-telefone">Telefone</Label>
                <Input id="tomador-telefone" placeholder="(00) 00000-0000" />
              </div>
              <div className="space-y-2">
                <Label htmlFor="tomador-inscricao">Inscrição Municipal</Label>
                <Input id="tomador-inscricao" placeholder="Opcional" />
              </div>
            </div>
            <Separator />
            <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
              <div className="space-y-2 md:col-span-2">
                <Label htmlFor="tomador-endereco">Endereço</Label>
                <Input id="tomador-endereco" placeholder="Rua, Av..." />
              </div>
              <div className="space-y-2">
                <Label htmlFor="tomador-numero">Número</Label>
                <Input id="tomador-numero" placeholder="Nº" />
              </div>
              <div className="space-y-2">
                <Label htmlFor="tomador-complemento">Complemento</Label>
                <Input id="tomador-complemento" placeholder="Apto, Sala..." />
              </div>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="space-y-2">
                <Label htmlFor="tomador-bairro">Bairro</Label>
                <Input id="tomador-bairro" placeholder="Bairro" />
              </div>
              <div className="space-y-2">
                <Label htmlFor="tomador-cidade">Cidade</Label>
                <Input id="tomador-cidade" placeholder="Cidade" />
              </div>
              <div className="space-y-2">
                <Label htmlFor="tomador-uf">UF</Label>
                <Select>
                  <SelectTrigger>
                    <SelectValue placeholder="UF" />
                  </SelectTrigger>
                  <SelectContent>
                    {["AC","AL","AP","AM","BA","CE","DF","ES","GO","MA","MT","MS","MG","PA","PB","PR","PE","PI","RJ","RN","RS","RO","RR","SC","SP","SE","TO"].map((uf) => (
                      <SelectItem key={uf} value={uf}>{uf}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Serviço */}
        <Card className="border border-border">
          <CardHeader>
            <CardTitle className="text-base font-display">Dados do Serviço</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="servico-codigo">Código do Serviço (LC 116)</Label>
                <Input id="servico-codigo" placeholder="Ex: 1.01" />
              </div>
              <div className="space-y-2">
                <Label htmlFor="servico-cnae">CNAE</Label>
                <Input id="servico-cnae" placeholder="Ex: 6201-5/00" />
              </div>
            </div>
            <div className="space-y-2">
              <Label htmlFor="servico-discriminacao">Discriminação do Serviço</Label>
              <Textarea
                id="servico-discriminacao"
                placeholder="Descreva o serviço prestado com detalhes..."
                rows={4}
              />
            </div>
          </CardContent>
        </Card>

        {/* Valores */}
        <Card className="border border-border">
          <CardHeader>
            <CardTitle className="text-base font-display">Valores e Tributos</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="space-y-2">
                <Label htmlFor="valor-servico">Valor do Serviço (R$)</Label>
                <Input id="valor-servico" placeholder="0,00" type="text" />
              </div>
              <div className="space-y-2">
                <Label htmlFor="valor-deducoes">Deduções (R$)</Label>
                <Input id="valor-deducoes" placeholder="0,00" type="text" />
              </div>
              <div className="space-y-2">
                <Label htmlFor="aliquota-iss">Alíquota ISS (%)</Label>
                <Input id="aliquota-iss" placeholder="Ex: 5.00" type="text" />
              </div>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
              <div className="space-y-2">
                <Label htmlFor="valor-pis">PIS (R$)</Label>
                <Input id="valor-pis" placeholder="0,00" />
              </div>
              <div className="space-y-2">
                <Label htmlFor="valor-cofins">COFINS (R$)</Label>
                <Input id="valor-cofins" placeholder="0,00" />
              </div>
              <div className="space-y-2">
                <Label htmlFor="valor-inss">INSS (R$)</Label>
                <Input id="valor-inss" placeholder="0,00" />
              </div>
              <div className="space-y-2">
                <Label htmlFor="valor-ir">IR (R$)</Label>
                <Input id="valor-ir" placeholder="0,00" />
              </div>
            </div>
            <div className="space-y-2">
              <Label>ISS Retido?</Label>
              <Select>
                <SelectTrigger className="w-48">
                  <SelectValue placeholder="Selecione" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="nao">Não</SelectItem>
                  <SelectItem value="sim">Sim</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </CardContent>
        </Card>

        <div className="flex justify-end gap-3">
          <Button variant="outline" type="button">
            Salvar rascunho
          </Button>
          <Button type="submit" disabled={loading} className="gap-2">
            <Send className="h-4 w-4" />
            {loading ? "Emitindo..." : "Emitir NFS-e"}
          </Button>
        </div>
      </form>
    </div>
  );
}
