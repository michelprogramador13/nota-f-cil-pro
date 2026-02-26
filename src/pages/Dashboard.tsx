import { useQuery } from "@tanstack/react-query";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/integrations/supabase/client";
import { FileText, PlusCircle, TrendingUp, ShieldCheck } from "lucide-react";
import { Link } from "react-router-dom";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";

export default function Dashboard() {
  const { user } = useAuth();

  const { data: notasCount = 0 } = useQuery({
    queryKey: ["notas_count", user?.id],
    queryFn: async () => {
      const now = new Date();
      const firstDay = new Date(now.getFullYear(), now.getMonth(), 1).toISOString();
      const { count, error } = await supabase
        .from("notas_fiscais")
        .select("*", { count: "exact", head: true })
        .gte("created_at", firstDay);
      if (error) throw error;
      return count || 0;
    },
    enabled: !!user,
  });

  const { data: totalValor = 0 } = useQuery({
    queryKey: ["notas_total", user?.id],
    queryFn: async () => {
      const now = new Date();
      const firstDay = new Date(now.getFullYear(), now.getMonth(), 1).toISOString();
      const { data, error } = await supabase
        .from("notas_fiscais")
        .select("valor_servico")
        .gte("created_at", firstDay);
      if (error) throw error;
      return data?.reduce((sum, n) => sum + (n.valor_servico || 0), 0) || 0;
    },
    enabled: !!user,
  });

  const { data: certificado } = useQuery({
    queryKey: ["certificado_status", user?.id],
    queryFn: async () => {
      const { data } = await supabase.from("certificados").select("ativo").maybeSingle();
      return data;
    },
    enabled: !!user,
  });

  const formatCurrency = (val: number) =>
    new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(val);

  const stats = [
    { label: "Notas este mês", value: String(notasCount), icon: FileText, color: "text-primary" },
    { label: "Valor total", value: formatCurrency(totalValor), icon: TrendingUp, color: "text-accent" },
    { label: "Certificado", value: certificado?.ativo ? "Ativo" : "Não configurado", icon: ShieldCheck, color: certificado?.ativo ? "text-success" : "text-warning" },
  ];

  return (
    <div className="animate-fade-in space-y-8">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-display font-bold text-foreground">Dashboard</h1>
          <p className="text-muted-foreground text-sm mt-1">Visão geral do seu emissor de NFS-e</p>
        </div>
        <Link to="/emitir">
          <Button className="gap-2">
            <PlusCircle className="h-4 w-4" />
            Nova NFS-e
          </Button>
        </Link>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
        {stats.map((stat) => (
          <Card key={stat.label} className="border border-border">
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <CardTitle className="text-sm font-medium text-muted-foreground">{stat.label}</CardTitle>
              <stat.icon className={`h-4 w-4 ${stat.color}`} />
            </CardHeader>
            <CardContent>
              <p className="text-2xl font-display font-bold">{stat.value}</p>
            </CardContent>
          </Card>
        ))}
      </div>

      <Card className="border border-border">
        <CardHeader>
          <CardTitle className="text-lg font-display">Primeiros passos</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex items-start gap-4 p-4 rounded-lg bg-secondary">
            <div className="h-8 w-8 rounded-full bg-primary flex items-center justify-center text-primary-foreground text-sm font-bold shrink-0">1</div>
            <div>
              <h3 className="font-semibold text-sm">Configure seu Certificado Digital A1</h3>
              <p className="text-muted-foreground text-sm mt-1">Faça o upload do seu certificado .pfx para assinar as notas fiscais.</p>
              <Link to="/certificado"><Button variant="outline" size="sm" className="mt-3">Configurar certificado</Button></Link>
            </div>
          </div>
          <div className="flex items-start gap-4 p-4 rounded-lg bg-secondary">
            <div className="h-8 w-8 rounded-full bg-primary flex items-center justify-center text-primary-foreground text-sm font-bold shrink-0">2</div>
            <div>
              <h3 className="font-semibold text-sm">Preencha seus dados de prestador</h3>
              <p className="text-muted-foreground text-sm mt-1">Configure CNPJ, razão social e dados fiscais.</p>
              <Link to="/configuracoes"><Button variant="outline" size="sm" className="mt-3">Configurações</Button></Link>
            </div>
          </div>
          <div className="flex items-start gap-4 p-4 rounded-lg bg-secondary">
            <div className="h-8 w-8 rounded-full bg-primary flex items-center justify-center text-primary-foreground text-sm font-bold shrink-0">3</div>
            <div>
              <h3 className="font-semibold text-sm">Emita sua primeira NFS-e</h3>
              <p className="text-muted-foreground text-sm mt-1">Preencha os dados do tomador e do serviço prestado.</p>
              <Link to="/emitir"><Button variant="outline" size="sm" className="mt-3">Emitir nota</Button></Link>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
