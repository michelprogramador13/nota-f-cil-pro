
-- Create function to update timestamps
CREATE OR REPLACE FUNCTION public.update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SET search_path = public;

-- Profiles table (prestador data)
CREATE TABLE public.profiles (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID NOT NULL UNIQUE REFERENCES auth.users(id) ON DELETE CASCADE,
  cnpj TEXT,
  inscricao_municipal TEXT,
  razao_social TEXT,
  nome_fantasia TEXT,
  endereco TEXT,
  numero TEXT,
  complemento TEXT,
  bairro TEXT,
  cidade TEXT,
  uf TEXT,
  cep TEXT,
  email TEXT,
  telefone TEXT,
  regime_tributario TEXT,
  natureza_operacao TEXT,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view own profile" ON public.profiles FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "Users can insert own profile" ON public.profiles FOR INSERT WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users can update own profile" ON public.profiles FOR UPDATE USING (auth.uid() = user_id);

CREATE TRIGGER update_profiles_updated_at BEFORE UPDATE ON public.profiles
FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- Auto-create profile on signup
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER AS $$
BEGIN
  INSERT INTO public.profiles (user_id, email)
  VALUES (NEW.id, NEW.email);
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

CREATE TRIGGER on_auth_user_created
AFTER INSERT ON auth.users
FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- Notas Fiscais table
CREATE TABLE public.notas_fiscais (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  numero SERIAL,
  status TEXT NOT NULL DEFAULT 'pendente',
  tomador_doc TEXT NOT NULL,
  tomador_nome TEXT NOT NULL,
  tomador_email TEXT,
  tomador_telefone TEXT,
  tomador_inscricao_municipal TEXT,
  tomador_endereco TEXT,
  tomador_numero TEXT,
  tomador_complemento TEXT,
  tomador_bairro TEXT,
  tomador_cidade TEXT,
  tomador_uf TEXT,
  servico_codigo TEXT,
  servico_cnae TEXT,
  servico_discriminacao TEXT NOT NULL,
  valor_servico NUMERIC(12,2) NOT NULL DEFAULT 0,
  valor_deducoes NUMERIC(12,2) DEFAULT 0,
  aliquota_iss NUMERIC(5,2) DEFAULT 0,
  valor_iss NUMERIC(12,2) DEFAULT 0,
  valor_pis NUMERIC(12,2) DEFAULT 0,
  valor_cofins NUMERIC(12,2) DEFAULT 0,
  valor_inss NUMERIC(12,2) DEFAULT 0,
  valor_ir NUMERIC(12,2) DEFAULT 0,
  iss_retido BOOLEAN DEFAULT false,
  valor_liquido NUMERIC(12,2) DEFAULT 0,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

ALTER TABLE public.notas_fiscais ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view own notas" ON public.notas_fiscais FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "Users can insert own notas" ON public.notas_fiscais FOR INSERT WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users can update own notas" ON public.notas_fiscais FOR UPDATE USING (auth.uid() = user_id);
CREATE POLICY "Users can delete own notas" ON public.notas_fiscais FOR DELETE USING (auth.uid() = user_id);

CREATE TRIGGER update_notas_fiscais_updated_at BEFORE UPDATE ON public.notas_fiscais
FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- Certificados table
CREATE TABLE public.certificados (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID NOT NULL UNIQUE REFERENCES auth.users(id) ON DELETE CASCADE,
  nome_arquivo TEXT NOT NULL,
  storage_path TEXT NOT NULL,
  validade TIMESTAMP WITH TIME ZONE,
  ativo BOOLEAN DEFAULT true,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

ALTER TABLE public.certificados ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view own certificado" ON public.certificados FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "Users can insert own certificado" ON public.certificados FOR INSERT WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users can update own certificado" ON public.certificados FOR UPDATE USING (auth.uid() = user_id);
CREATE POLICY "Users can delete own certificado" ON public.certificados FOR DELETE USING (auth.uid() = user_id);

CREATE TRIGGER update_certificados_updated_at BEFORE UPDATE ON public.certificados
FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- Storage bucket for certificates (private)
INSERT INTO storage.buckets (id, name, public) VALUES ('certificados', 'certificados', false);

CREATE POLICY "Users can upload own certificate" ON storage.objects
FOR INSERT WITH CHECK (bucket_id = 'certificados' AND auth.uid()::text = (storage.foldername(name))[1]);

CREATE POLICY "Users can view own certificate" ON storage.objects
FOR SELECT USING (bucket_id = 'certificados' AND auth.uid()::text = (storage.foldername(name))[1]);

CREATE POLICY "Users can delete own certificate" ON storage.objects
FOR DELETE USING (bucket_id = 'certificados' AND auth.uid()::text = (storage.foldername(name))[1]);
