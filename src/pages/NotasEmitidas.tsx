import { useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Eye, Download, Search, FileText } from "lucide-react";

interface Nota {
  id: string;
  numero: string;
  tomador: string;
  valor: string;
  data: string;
  status: "emitida" | "cancelada" | "pendente";
}

const mockNotas: Nota[] = [
  { id: "1", numero: "000001", tomador: "Empresa ABC Ltda", valor: "R$ 5.000,00", data: "26/02/2026", status: "emitida" },
  { id: "2", numero: "000002", tomador: "João da Silva", valor: "R$ 1.200,00", data: "25/02/2026", status: "emitida" },
  { id: "3", numero: "000003", tomador: "Tech Solutions ME", valor: "R$ 8.500,00", data: "24/02/2026", status: "pendente" },
];

const statusVariant: Record<Nota["status"], "default" | "destructive" | "secondary"> = {
  emitida: "default",
  cancelada: "destructive",
  pendente: "secondary",
};

const statusLabel: Record<Nota["status"], string> = {
  emitida: "Emitida",
  cancelada: "Cancelada",
  pendente: "Pendente",
};

export default function NotasEmitidas() {
  const [search, setSearch] = useState("");

  const filtered = mockNotas.filter(
    (n) =>
      n.tomador.toLowerCase().includes(search.toLowerCase()) ||
      n.numero.includes(search)
  );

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
          {filtered.length === 0 ? (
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
                    <TableCell className="font-mono text-sm">{nota.numero}</TableCell>
                    <TableCell>{nota.tomador}</TableCell>
                    <TableCell className="font-medium">{nota.valor}</TableCell>
                    <TableCell className="text-muted-foreground">{nota.data}</TableCell>
                    <TableCell>
                      <Badge variant={statusVariant[nota.status]}>
                        {statusLabel[nota.status]}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-right">
                      <div className="flex justify-end gap-1">
                        <Button variant="ghost" size="sm">
                          <Eye className="h-4 w-4" />
                        </Button>
                        <Button variant="ghost" size="sm">
                          <Download className="h-4 w-4" />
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
    </div>
  );
}
