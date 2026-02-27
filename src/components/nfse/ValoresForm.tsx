import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import type { NFSeFormData } from "@/pages/EmitirNFSe";

interface Props {
  form: NFSeFormData;
  set: (key: string) => (e: React.ChangeEvent<HTMLInputElement>) => void;
  setForm: React.Dispatch<React.SetStateAction<NFSeFormData>>;
}

export default function ValoresForm({ form, set, setForm }: Props) {
  return (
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
  );
}
