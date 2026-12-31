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
            <Label>Código do Serviço (cTribNac) *</Label>
            <Input placeholder="Ex: 14.01.01" maxLength={8} value={form.servico_codigo} onChange={set("servico_codigo")} required />
            <p className="text-xs text-muted-foreground">
              Código de tributação nacional com 6 dígitos (formato LC 116, ex.: 14.01.01).
            </p>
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
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="space-y-2">
            <Label>NBS (IBS/CBS)</Label>
            <Input placeholder="9 dígitos" maxLength={9} value={form.servico_nbs} onChange={set("servico_nbs")} />
          </div>
          <div className="space-y-2">
            <Label>Indicador da operação (IBS/CBS)</Label>
            <Input placeholder="6 dígitos" maxLength={6} value={form.ibscbs_ind_op} onChange={set("ibscbs_ind_op")} />
          </div>
          <div className="space-y-2">
            <Label>Classificação tributária (IBS/CBS)</Label>
            <Input placeholder="6 dígitos" maxLength={6} value={form.ibscbs_class_trib} onChange={set("ibscbs_class_trib")} />
          </div>
        </div>
        <p className="text-xs text-muted-foreground">
          IBS/CBS: preencha os três códigos ou deixe os três em branco. Quando informados, o NBS deve ter 9 dígitos e os outros dois, 6 dígitos cada.
        </p>
      </CardContent>
    </Card>
  );
}
