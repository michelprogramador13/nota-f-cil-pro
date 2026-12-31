export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "17.1"
  }
  public: {
    Tables: {
      certificados: {
        Row: {
          ativo: boolean | null
          created_at: string
          id: string
          nome_arquivo: string
          storage_path: string
          updated_at: string
          user_id: string
          validade: string | null
        }
        ComputedFields: never
        Insert: {
          ativo?: boolean | null
          created_at?: string
          id?: string
          nome_arquivo: string
          storage_path: string
          updated_at?: string
          user_id: string
          validade?: string | null
        }
        Update: {
          ativo?: boolean | null
          created_at?: string
          id?: string
          nome_arquivo?: string
          storage_path?: string
          updated_at?: string
          user_id?: string
          validade?: string | null
        }
        Relationships: []
      }
      notas_fiscais: {
        Row: {
          aliquota_iss: number | null
          ambiente: string | null
          chave_acesso: string | null
          created_at: string
          ibscbs_class_trib: string | null
          ibscbs_ind_op: string | null
          id: string
          iss_retido: boolean | null
          mensagem_erro: string | null
          nfse_xml_gzip_b64: string | null
          numero: number
          servico_cnae: string | null
          servico_codigo: string | null
          servico_discriminacao: string
          servico_nbs: string | null
          status: string
          tomador_bairro: string | null
          tomador_cep: string | null
          tomador_cidade: string | null
          tomador_complemento: string | null
          tomador_doc: string
          tomador_email: string | null
          tomador_endereco: string | null
          tomador_inscricao_municipal: string | null
          tomador_nome: string
          tomador_numero: string | null
          tomador_telefone: string | null
          tomador_uf: string | null
          updated_at: string
          user_id: string
          valor_cofins: number | null
          valor_deducoes: number | null
          valor_inss: number | null
          valor_ir: number | null
          valor_iss: number | null
          valor_liquido: number | null
          valor_pis: number | null
          valor_servico: number
        }
        ComputedFields: never
        Insert: {
          aliquota_iss?: number | null
          ambiente?: string | null
          chave_acesso?: string | null
          created_at?: string
          ibscbs_class_trib?: string | null
          ibscbs_ind_op?: string | null
          id?: string
          iss_retido?: boolean | null
          mensagem_erro?: string | null
          nfse_xml_gzip_b64?: string | null
          numero?: number
          servico_cnae?: string | null
          servico_codigo?: string | null
          servico_discriminacao: string
          servico_nbs?: string | null
          status?: string
          tomador_bairro?: string | null
          tomador_cep?: string | null
          tomador_cidade?: string | null
          tomador_complemento?: string | null
          tomador_doc: string
          tomador_email?: string | null
          tomador_endereco?: string | null
          tomador_inscricao_municipal?: string | null
          tomador_nome: string
          tomador_numero?: string | null
          tomador_telefone?: string | null
          tomador_uf?: string | null
          updated_at?: string
          user_id: string
          valor_cofins?: number | null
          valor_deducoes?: number | null
          valor_inss?: number | null
          valor_ir?: number | null
          valor_iss?: number | null
          valor_liquido?: number | null
          valor_pis?: number | null
          valor_servico?: number
        }
        Update: {
          aliquota_iss?: number | null
          ambiente?: string | null
          chave_acesso?: string | null
          created_at?: string
          ibscbs_class_trib?: string | null
          ibscbs_ind_op?: string | null
          id?: string
          iss_retido?: boolean | null
          mensagem_erro?: string | null
          nfse_xml_gzip_b64?: string | null
          numero?: number
          servico_cnae?: string | null
          servico_codigo?: string | null
          servico_discriminacao?: string
          servico_nbs?: string | null
          status?: string
          tomador_bairro?: string | null
          tomador_cep?: string | null
          tomador_cidade?: string | null
          tomador_complemento?: string | null
          tomador_doc?: string
          tomador_email?: string | null
          tomador_endereco?: string | null
          tomador_inscricao_municipal?: string | null
          tomador_nome?: string
          tomador_numero?: string | null
          tomador_telefone?: string | null
          tomador_uf?: string | null
          updated_at?: string
          user_id?: string
          valor_cofins?: number | null
          valor_deducoes?: number | null
          valor_inss?: number | null
          valor_ir?: number | null
          valor_iss?: number | null
          valor_liquido?: number | null
          valor_pis?: number | null
          valor_servico?: number
        }
        Relationships: []
      }
      profiles: {
        Row: {
          bairro: string | null
          cep: string | null
          cidade: string | null
          cnpj: string | null
          codigo_ibge_municipio: string | null
          complemento: string | null
          created_at: string
          email: string | null
          endereco: string | null
          id: string
          inscricao_municipal: string | null
          natureza_operacao: string | null
          nome_fantasia: string | null
          numero: string | null
          opcao_simples: string | null
          percentual_simples: number | null
          razao_social: string | null
          regime_tributario: string | null
          telefone: string | null
          uf: string | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          bairro?: string | null
          cep?: string | null
          cidade?: string | null
          cnpj?: string | null
          codigo_ibge_municipio?: string | null
          complemento?: string | null
          created_at?: string
          email?: string | null
          endereco?: string | null
          id?: string
          inscricao_municipal?: string | null
          natureza_operacao?: string | null
          nome_fantasia?: string | null
          numero?: string | null
          opcao_simples?: string | null
          percentual_simples?: number | null
          razao_social?: string | null
          regime_tributario?: string | null
          telefone?: string | null
          uf?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          bairro?: string | null
          cep?: string | null
          cidade?: string | null
          cnpj?: string | null
          codigo_ibge_municipio?: string | null
          complemento?: string | null
          created_at?: string
          email?: string | null
          endereco?: string | null
          id?: string
          inscricao_municipal?: string | null
          natureza_operacao?: string | null
          nome_fantasia?: string | null
          numero?: string | null
          opcao_simples?: string | null
          percentual_simples?: number | null
          razao_social?: string | null
          regime_tributario?: string | null
          telefone?: string | null
          uf?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      [_ in never]: never
    }
    Enums: {
      [_ in never]: never
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {},
  },
} as const
