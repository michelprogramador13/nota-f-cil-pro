import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/integrations/supabase/client";
import { chamarFuncao } from "@/lib/functions";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { ShieldCheck, Upload, Trash2, CheckCircle, AlertTriangle, FileText } from "lucide-react";
import { toast } from "sonner";

export default function CertificadoPage() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [senha, setSenha] = useState("");
  const [file, setFile] = useState<File | null>(null);

  const { data: certificado, isLoading } = useQuery({
    queryKey: ["certificado", user?.id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("certificados")
        .select("*")
        .maybeSingle();
      if (error) throw error;
      return data;
    },
    enabled: !!user,
  });

  const uploadMutation = useMutation({
    mutationFn: async ({ file, senha }: { file: File; senha: string }) => {
      if (!user) throw new Error("Não autenticado");

      const bytes = new Uint8Array(await file.arrayBuffer());
      let bin = "";
      const bloco = 0x8000;
      for (let i = 0; i < bytes.length; i += bloco) {
        bin += String.fromCharCode(...bytes.subarray(i, i + bloco));
      }
      const pfx_base64 = btoa(bin);

      const resposta = await chamarFuncao("validar-certificado", {
        senha_certificado: senha,
        pfx_base64,
      });
      if (!resposta.ok || resposta.data?.error) {
        throw new Error(
          resposta.data?.error || `Não foi possível validar o certificado (erro ${resposta.status}).`
        );
      }

      const validade = resposta.data?.validade ?? null;
      const path = `${user.id}/${Date.now()}-${file.name}`;

      const { error: storageError } = await supabase.storage
        .from("certificados")
        .upload(path, file, { upsert: true });
      if (storageError) throw storageError;

      const caminhoAnterior = certificado?.storage_path;
      await supabase.from("certificados").delete().eq("user_id", user.id);

      const { error: dbError } = await supabase.from("certificados").insert({
        user_id: user.id,
        nome_arquivo: file.name,
        storage_path: path,
        validade,
        ativo: true,
      });
      if (dbError) {
        await supabase.storage.from("certificados").remove([path]);
        throw dbError;
      }

      if (caminhoAnterior && caminhoAnterior !== path) {
        await supabase.storage.from("certificados").remove([caminhoAnterior]);
      }

      return resposta.data;
    },
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ["certificado"] });
      setSenha("");
      setFile(null);
      if (data?.vencido) {
        toast.warning("Certificado carregado, mas já está vencido. Envie um certificado válido.");
      } else {
        toast.success("Certificado carregado com sucesso!");
      }
    },
    onError: (err: Error) => {
      toast.error("Erro ao carregar certificado: " + err.message);
    },
  });

  const removeMutation = useMutation({
    mutationFn: async () => {
      if (!user || !certificado) return;
      await supabase.storage.from("certificados").remove([certificado.storage_path]);
      await supabase.from("certificados").delete().eq("user_id", user.id);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["certificado"] });
      toast.info("Certificado removido.");
    },
  });

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const chosen = e.target.files?.[0];
    if (!chosen) return;
    if (!/\.(pfx|p12)$/i.test(chosen.name)) {
      toast.error("Formato inválido", { description: "Selecione um arquivo .pfx ou .p12" });
      e.target.value = "";
      return;
    }
    setFile(chosen);
  };

  const handleEnviar = () => {
    if (!file) {
      toast.error("Selecione o arquivo do certificado (.pfx ou .p12).");
      return;
    }
    if (!senha) {
      toast.error("Informe a senha do certificado.");
      return;
    }
    uploadMutation.mutate({ file, senha });
  };

  const validade = certificado?.validade ? new Date(certificado.validade) : null;
  const vencido = validade ? validade.getTime() < Date.now() : false;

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
          {isLoading ? (
            <p className="text-sm text-muted-foreground">Carregando...</p>
          ) : certificado ? (
            <div className="space-y-4">
              <div className="flex items-center gap-3 p-4 rounded-lg bg-secondary">
                {vencido ? (
                  <AlertTriangle className="h-8 w-8 text-destructive shrink-0" />
                ) : (
                  <CheckCircle className="h-8 w-8 text-success shrink-0" />
                )}
                <div className="flex-1">
                  <p className="font-semibold text-sm">{certificado.nome_arquivo}</p>
                  {validade ? (
                    <p className={`text-xs mt-0.5 ${vencido ? "text-destructive" : "text-muted-foreground"}`}>
                      {vencido ? "Venceu em" : "Válido até"}{" "}
                      {validade.toLocaleDateString("pt-BR")}
                    </p>
                  ) : (
                    <p className="text-muted-foreground text-xs mt-0.5">
                      Validade não confirmada. Envie o certificado novamente para ler a validade real.
                    </p>
                  )}
                </div>
                <Badge variant={vencido ? "destructive" : "default"}>
                  {vencido ? "Vencido" : "Ativo"}
                </Badge>
              </div>
              <Button
                variant="outline"
                size="sm"
                className="gap-2 text-destructive hover:text-destructive"
                onClick={() => removeMutation.mutate()}
                disabled={removeMutation.isPending}
              >
                <Trash2 className="h-4 w-4" />
                Remover certificado
              </Button>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="border-2 border-dashed border-border rounded-lg p-8 text-center">
                {file ? (
                  <FileText className="h-10 w-10 mx-auto text-primary mb-3" />
                ) : (
                  <Upload className="h-10 w-10 mx-auto text-muted-foreground/40 mb-3" />
                )}
                <p className="text-sm text-muted-foreground mb-1">
                  {file ? file.name : "Selecione seu arquivo .pfx ou .p12"}
                </p>
                <p className="text-xs text-muted-foreground mb-4">
                  A validade será lida diretamente do certificado.
                </p>
                <Label htmlFor="cert-upload" className="cursor-pointer">
                  <span className="inline-flex items-center justify-center whitespace-nowrap rounded-md text-sm font-medium border border-input bg-background hover:bg-accent hover:text-accent-foreground h-9 px-3">
                    {file ? "Trocar arquivo" : "Selecionar arquivo"}
                  </span>
                </Label>
                <Input
                  id="cert-upload"
                  type="file"
                  accept=".pfx,.p12"
                  className="hidden"
                  onChange={handleFileChange}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="cert-senha">Senha do certificado *</Label>
                <Input
                  id="cert-senha"
                  type="password"
                  placeholder="Digite a senha do certificado"
                  value={senha}
                  onChange={(e) => setSenha(e.target.value)}
                />
                <p className="text-xs text-muted-foreground">
                  Usada apenas para conferir a senha e ler a validade. Ela não é armazenada.
                </p>
              </div>
              <Button
                onClick={handleEnviar}
                disabled={uploadMutation.isPending || !file || !senha}
                className="gap-2"
              >
                <Upload className="h-4 w-4" />
                {uploadMutation.isPending ? "Validando certificado..." : "Enviar certificado"}
              </Button>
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
          <p>• Seu certificado é armazenado de forma segura e criptografada.</p>
          <p>• A senha do certificado é necessária para a assinatura das notas e não é guardada.</p>
        </CardContent>
      </Card>
    </div>
  );
}
