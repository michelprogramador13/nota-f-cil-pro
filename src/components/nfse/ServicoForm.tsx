import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import type { NFSeFormData } from "@/pages/EmitirNFSe";

interface Props {
  form: NFSeFormData;
  set: (key: string) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => void;
}

export default function ServicoForm({ form, set }: Props) {
  return (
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
  );
}
