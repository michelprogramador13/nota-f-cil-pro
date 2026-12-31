import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Separator } from "@/components/ui/separator";
import type { NFSeFormData } from "@/pages/EmitirNFSe";

interface Props {
  form: NFSeFormData;
  set: (key: string) => (e: React.ChangeEvent<HTMLInputElement>) => void;
  setForm: React.Dispatch<React.SetStateAction<NFSeFormData>>;
  ufList: string[];
}

export default function TomadorForm({ form, set, setForm, ufList }: Props) {
  return (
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
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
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
                {ufList.map((uf) => <SelectItem key={uf} value={uf}>{uf}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-2">
            <Label>CEP</Label>
            <Input placeholder="00000-000" maxLength={9} value={form.tomador_cep} onChange={set("tomador_cep")} />
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
