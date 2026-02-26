import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Eye, Download, Search, FileText } from "lucide-react";

const statusVariant: Record<string, "default" | "destructive" | "secondary"> = {
  emitida: "default",
  cancelada: "destructive",
  pendente: "secondary",
};

const statusLabel: Record<string, string> = {
  emitida: "Emitida",
  cancelada: "Cancelada",
  pendente: "Pendente",
};

export default function NotasEmitidas() {
  const { user } = useAuth();
  const [search, setSearch] = useState("");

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
      n.tomador_nome.toLowerCase().includes(search.toLowerCase()) ||
      String(n.numero).includes(search)
  );

  const formatCurrency = (val: number) =>
    new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(val);

  const formatDate = (d: string) =>
    new Date(d).toLocaleDateString("pt-BR");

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
              placeholder="Buscar por tomador ou nº..."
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
                    <TableCell className="text-right">
                      <div className="flex justify-end gap-1">
                        <Button variant="ghost" size="sm"><Eye className="h-4 w-4" /></Button>
                        <Button variant="ghost" size="sm"><Download className="h-4 w-4" /></Button>
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
