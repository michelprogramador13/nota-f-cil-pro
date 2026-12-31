import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/integrations/supabase/client";
import type { Database } from "@/integrations/supabase/types";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Eye, Download, Search, FileText, Loader2, Copy } from "lucide-react";
import { toast } from "sonner";

const statusVariant: Record<string, "default" | "destructive" | "secondary" | "outline"> = {
  emitida: "default",
  cancelada: "destructive",
  rejeitada: "destructive",
  erro: "destructive",
  incerta: "secondary",
  processando: "secondary",
  enviando: "secondary",
  pendente: "secondary",
};

const statusLabel: Record<string, string> = {
  emitida: "Emitida",
  cancelada: "Cancelada",
  rejeitada: "Rejeitada",
  erro: "Erro no envio",
  incerta: "Incerta",
  processando: "Processando",
  enviando: "Enviando",
  pendente: "Pendente",
};

type Nota = Database["public"]["Tables"]["notas_fiscais"]["Row"];

async function extrairXml(b64: string): Promise<Blob> {
  const bin = atob(b64);
  const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0));
  let xmlBytes = bytes;
  if (bytes[0] === 0x1f && bytes[1] === 0x8b) {
    const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream("gzip"));
    xmlBytes = new Uint8Array(await new Response(stream).arrayBuffer());
  }
  return new Blob([xmlBytes], { type: "application/xml" });
}

export default function NotasEmitidas() {
  const { user } = useAuth();
  const [search, setSearch] = useState("");
  const [selected, setSelected] = useState<Nota | null>(null);
  const [baixandoId, setBaixandoId] = useState<string | null>(null);

  const { data: notas = [], isLoading } = useQuery({
    queryKey: ["notas_fiscais", user?.id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("notas_fiscais")
        .select("*")
        .order("created_at", { ascending: false });
      if (error) throw error;
      return data;
    },
    enabled: !!user,
  });

  const filtered = notas.filter(
    (n) =>
      (n.tomador_nome || "").toLowerCase().includes(search.toLowerCase()) ||
      String(n.numero).includes(search) ||
      (n.chave_acesso || "").includes(search)
  );

  const formatCurrency = (val: number) =>
    new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(val ?? 0);

  const formatDate = (d: string) =>
    new Date(d).toLocaleDateString("pt-BR");

  const formatDateTime = (d: string) =>
    new Date(d).toLocaleString("pt-BR");

  const baixarXml = async (nota: Nota) => {
    if (!nota.nfse_xml_gzip_b64) {
      toast.error("O XML da NFS-e não está disponível para esta nota.");
      return;
    }
    setBaixandoId(nota.id);
    try {
      const blob = await extrairXml(nota.nfse_xml_gzip_b64);
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `${nota.chave_acesso || `nfse-${String(nota.numero).padStart(6, "0")}`}.xml`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch (err: unknown) {
      toast.error("Não foi possível gerar o XML: " + ((err as Error)?.message || "erro desconhecido"));
    } finally {
      setBaixandoId(null);
    }
  };

  const copiarChave = async (chave: string) => {
    try {
      await navigator.clipboard.writeText(chave);
      toast.success("Chave de acesso copiada.");
    } catch {
      toast.error("Não foi possível copiar a chave.");
    }
  };

  return (
    <div className="animate-fade-in space-y-6">
      <div>
        <h1 className="text-2xl font-display font-bold text-foreground">Notas Emitidas</h1>
        <p className="text-muted-foreground text-sm mt-1">
          Histórico de notas fiscais de serviço eletrônicas
        </p>
      </div>

      <Card className="border border-border">
        <CardHeader className="flex flex-row items-center justify-between">
          <CardTitle className="text-base font-display">Todas as notas</CardTitle>
          <div className="relative w-64">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <Input
              placeholder="Buscar por tomador, nº ou chave..."
              className="pl-9"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
        </CardHeader>
        <CardContent>
          {isLoading ? (
            <p className="text-center py-8 text-muted-foreground text-sm">Carregando...</p>
          ) : filtered.length === 0 ? (
            <div className="text-center py-12 text-muted-foreground">
              <FileText className="h-10 w-10 mx-auto mb-3 opacity-40" />
              <p className="text-sm">Nenhuma nota encontrada</p>
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Número</TableHead>
                  <TableHead>Tomador</TableHead>
                  <TableHead>Valor</TableHead>
                  <TableHead>Data</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Chave de acesso</TableHead>
                  <TableHead>Motivo da recusa</TableHead>
                  <TableHead className="text-right">Ações</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filtered.map((nota) => (
                  <TableRow key={nota.id}>
                    <TableCell className="font-mono text-sm">{String(nota.numero).padStart(6, "0")}</TableCell>
                    <TableCell>{nota.tomador_nome}</TableCell>
                    <TableCell className="font-medium">{formatCurrency(nota.valor_servico)}</TableCell>
                    <TableCell className="text-muted-foreground">{formatDate(nota.created_at)}</TableCell>
                    <TableCell>
                      <Badge variant={statusVariant[nota.status] || "secondary"}>
                        {statusLabel[nota.status] || nota.status}
                      </Badge>
                    </TableCell>
                    <TableCell>
                      {nota.chave_acesso ? (
                        <code className="text-xs" title={nota.chave_acesso}>
                          {nota.chave_acesso.slice(0, 10)}…{nota.chave_acesso.slice(-8)}
                        </code>
                      ) : (
                        <span className="text-xs text-muted-foreground">—</span>
                      )}
                    </TableCell>
                    <TableCell className="max-w-[240px]">
                      {nota.mensagem_erro ? (
                        <span className="text-xs text-destructive line-clamp-2" title={nota.mensagem_erro}>
                          {nota.mensagem_erro}
                        </span>
                      ) : (
                        <span className="text-xs text-muted-foreground">—</span>
                      )}
                    </TableCell>
                    <TableCell className="text-right">
                      <div className="flex justify-end gap-1">
                        <Button
                          variant="ghost"
                          size="sm"
                          title="Ver detalhes"
                          onClick={() => setSelected(nota)}
                        >
                          <Eye className="h-4 w-4" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          title={nota.nfse_xml_gzip_b64 ? "Baixar XML" : "XML não disponível"}
                          disabled={baixandoId === nota.id}
                          onClick={() => baixarXml(nota)}
                        >
                          {baixandoId === nota.id ? (
                            <Loader2 className="h-4 w-4 animate-spin" />
                          ) : (
                            <Download className="h-4 w-4" />
                          )}
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      <Dialog open={!!selected} onOpenChange={(open) => { if (!open) setSelected(null); }}>
        <DialogContent className="max-w-2xl">
          {selected && (
            <>
              <DialogHeader>
                <DialogTitle className="flex items-center gap-3">
                  NFS-e nº {String(selected.numero).padStart(6, "0")}
                  <Badge variant={statusVariant[selected.status] || "secondary"}>
                    {statusLabel[selected.status] || selected.status}
                  </Badge>
                </DialogTitle>
                <DialogDescription>
                  Emitida em {formatDateTime(selected.created_at)}
                  {selected.ambiente ? ` · ${selected.ambiente === "producao" ? "Produção" : "Homologação"}` : ""}
                </DialogDescription>
              </DialogHeader>

              <div className="space-y-4 text-sm">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <p className="text-xs text-muted-foreground">Tomador</p>
                    <p className="font-medium">{selected.tomador_nome}</p>
                  </div>
                  <div>
                    <p className="text-xs text-muted-foreground">CPF/CNPJ</p>
                    <p className="font-mono">{selected.tomador_doc}</p>
                  </div>
                  <div>
                    <p className="text-xs text-muted-foreground">Valor do serviço</p>
                    <p className="font-medium">{formatCurrency(selected.valor_servico)}</p>
                  </div>
                  <div>
                    <p className="text-xs text-muted-foreground">Valor líquido</p>
                    <p className="font-medium">{formatCurrency(selected.valor_liquido)}</p>
                  </div>
                </div>

                <div>
                  <p className="text-xs text-muted-foreground">Chave de acesso</p>
                  {selected.chave_acesso ? (
                    <div className="flex items-start gap-2 mt-1">
                      <code className="text-xs break-all bg-muted px-2 py-1 rounded flex-1">
                        {selected.chave_acesso}
                      </code>
                      <Button
                        variant="outline"
                        size="sm"
                        className="gap-1 shrink-0"
                        onClick={() => copiarChave(selected.chave_acesso)}
                      >
                        <Copy className="h-3.5 w-3.5" />
                        Copiar
                      </Button>
                    </div>
                  ) : (
                    <p className="text-sm text-muted-foreground">Nota sem chave de acesso.</p>
                  )}
                </div>

                {selected.mensagem_erro && (
                  <div className="rounded-md border border-destructive/40 bg-destructive/5 p-3">
                    <p className="text-xs font-medium text-destructive mb-1">Motivo da recusa / erro</p>
                    <p className="text-sm whitespace-pre-wrap text-foreground">{selected.mensagem_erro}</p>
                  </div>
                )}
              </div>

              <DialogFooter>
                <Button
                  variant="outline"
                  onClick={() => baixarXml(selected)}
                  disabled={baixandoId === selected.id}
                  className="gap-2"
                >
                  {baixandoId === selected.id ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Download className="h-4 w-4" />
                  )}
                  Baixar XML
                </Button>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
