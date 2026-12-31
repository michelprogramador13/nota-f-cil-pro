ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS opcao_simples TEXT,
  ADD COLUMN IF NOT EXISTS percentual_simples NUMERIC(5,2);

ALTER TABLE public.notas_fiscais
  ADD COLUMN IF NOT EXISTS tomador_cep TEXT,
  ADD COLUMN IF NOT EXISTS servico_nbs TEXT,
  ADD COLUMN IF NOT EXISTS ibscbs_ind_op TEXT,
  ADD COLUMN IF NOT EXISTS ibscbs_class_trib TEXT,
  ADD COLUMN IF NOT EXISTS ambiente TEXT,
  ADD COLUMN IF NOT EXISTS chave_acesso TEXT,
  ADD COLUMN IF NOT EXISTS nfse_xml_gzip_b64 TEXT,
  ADD COLUMN IF NOT EXISTS mensagem_erro TEXT;
