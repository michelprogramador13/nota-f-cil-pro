import { useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { ShieldCheck, Upload, Trash2, CheckCircle } from "lucide-react";
import { toast } from "sonner";

export default function CertificadoPage() {
  const [certificate, setCertificate] = useState<{ name: string; expiry: string } | null>(null);
  const [uploading, setUploading] = useState(false);

  const handleUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.name.endsWith(".pfx") && !file.name.endsWith(".p12")) {
      toast.error("Formato inválido", { description: "Selecione um arquivo .pfx ou .p12" });
      return;
    }
    setUploading(true);
    setTimeout(() => {
      setCertificate({ name: file.name, expiry: "26/02/2027" });
      setUploading(false);
      toast.success("Certificado carregado com sucesso!");
    }, 1200);
  };

  const handleRemove = () => {
    setCertificate(null);
    toast.info("Certificado removido.");
  };

  return (
    <div className="animate-fade-in space-y-6 max-w-2xl">
      <div>
        <h1 className="text-2xl font-display font-bold text-foreground">Certificado Digital A1</h1>
        <p className="text-muted-foreground text-sm mt-1">
          Gerencie seu certificado digital para assinatura das NFS-e
        </p>
      </div>

      <Card className="border border-border">
        <CardHeader>
          <CardTitle className="text-base font-display flex items-center gap-2">
            <ShieldCheck className="h-5 w-5 text-primary" />
            Status do Certificado
          </CardTitle>
        </CardHeader>
        <CardContent>
          {certificate ? (
            <div className="space-y-4">
              <div className="flex items-center gap-3 p-4 rounded-lg bg-secondary">
                <CheckCircle className="h-8 w-8 text-success shrink-0" />
                <div className="flex-1">
                  <p className="font-semibold text-sm">{certificate.name}</p>
                  <p className="text-muted-foreground text-xs mt-0.5">
                    Válido até {certificate.expiry}
                  </p>
                </div>
                <Badge variant="default">Ativo</Badge>
              </div>
              <Button
                variant="outline"
                size="sm"
                className="gap-2 text-destructive hover:text-destructive"
                onClick={handleRemove}
              >
                <Trash2 className="h-4 w-4" />
                Remover certificado
              </Button>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="border-2 border-dashed border-border rounded-lg p-8 text-center">
                <Upload className="h-10 w-10 mx-auto text-muted-foreground/40 mb-3" />
                <p className="text-sm text-muted-foreground mb-1">
                  Arraste seu arquivo .pfx ou .p12 aqui
                </p>
                <p className="text-xs text-muted-foreground mb-4">ou clique para selecionar</p>
                <Label htmlFor="cert-upload" className="cursor-pointer">
                  <Button variant="outline" size="sm" asChild disabled={uploading}>
                    <span>{uploading ? "Carregando..." : "Selecionar arquivo"}</span>
                  </Button>
                </Label>
                <Input
                  id="cert-upload"
                  type="file"
                  accept=".pfx,.p12"
                  className="hidden"
                  onChange={handleUpload}
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="cert-senha">Senha do certificado</Label>
                <Input id="cert-senha" type="password" placeholder="Digite a senha do certificado" />
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      <Card className="border border-border">
        <CardHeader>
          <CardTitle className="text-base font-display">Informações</CardTitle>
        </CardHeader>
        <CardContent className="text-sm text-muted-foreground space-y-2">
          <p>• O certificado digital A1 é armazenado em arquivo (.pfx ou .p12).</p>
          <p>• Ele é necessário para assinar digitalmente as NFS-e emitidas.</p>
          <p>• Certifique-se de que o certificado está válido e dentro do prazo de validade.</p>
          <p>• A senha do certificado é necessária para a assinatura das notas.</p>
        </CardContent>
      </Card>
    </div>
  );
}
