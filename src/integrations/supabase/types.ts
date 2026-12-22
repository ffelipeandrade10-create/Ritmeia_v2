export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "14.5";
  };
  public: {
    Tables: {
      perfil_oficina: {
        Row: {
          id: string;
          user_id: string;
          nome: string;
          localidade: string;
          contato: string;
          endereco: string;
          cnpj: string;
          logo: string;
          revisao: number;
        };
        Insert: {
          id?: string;
          user_id?: string;
          nome: string;
          localidade: string;
          contato?: string;
          endereco?: string;
          cnpj?: string;
          logo?: string;
          revisao?: number;
        };
        Update: {
          nome?: string;
          localidade?: string;
          contato?: string;
          endereco?: string;
          cnpj?: string;
          logo?: string;
          revisao?: number;
        };
        Relationships: [];
      };
      entrada_comprovantes: {
        Row: { ordem_id: string; acessorios: string; fotos: string[] };
        Insert: { ordem_id: string; acessorios: string; fotos: string[] };
        Update: { acessorios?: string; fotos?: string[] };
        Relationships: [];
      };
      fornecedores: {
        Row: { id: string; user_id: string; nome: string; contato: string };
        Insert: { id: string; nome: string; contato: string };
        Update: never;
        Relationships: [];
      };
      pecas_estoque: {
        Row: {
          id: string;
          user_id: string;
          nome: string;
          minimo: number;
          saldo: number;
          custo_medio: number;
        };
        Insert: { id: string; nome: string; minimo: number };
        Update: never;
        Relationships: [];
      };
      movimentos_estoque: {
        Row: {
          id: string;
          user_id: string;
          peca_id: string;
          fornecedor_id: string | null;
          ordem_id: string | null;
          estorno_de: string | null;
          estornado: boolean;
          tipo: string;
          quantidade: number;
          custo_unitario: number;
          criado_em: string;
        };
        Insert: never;
        Update: never;
        Relationships: [];
      };
      despesas_oficina: {
        Row: { id: string; user_id: string; descricao: string; valor: number; dia: string };
        Insert: { id: string; descricao: string; valor: number; dia: string };
        Update: never;
        Relationships: [];
      };
      equipe_convites: {
        Row: { id: string; dono: string; nome: string; funcao: string; expira: string };
        Insert: never;
        Update: never;
        Relationships: [];
      };
      equipe_membros: {
        Row: { membro: string; dono: string; nome: string; funcao: string; criado_em: string };
        Insert: never;
        Update: never;
        Relationships: [];
      };
      entrada_complementos: {
        Row: {
          id: string;
          ordem_id: string;
          criado_em: string;
          acessorios: string;
          fotos: string[];
        };
        Insert: { id: string; ordem_id: string; acessorios: string; fotos: string[] };
        Update: never;
        Relationships: [];
      };
      clientes: {
        Row: {
          id: string;
          user_id: string;
          nome: string;
          telefone: string | null;
          documento: string | null;
          email: string | null;
          cep: string | null;
          logradouro: string | null;
          numero: string | null;
          complemento: string | null;
          bairro: string | null;
          cidade: string | null;
          uf: string | null;
          observacoes: string | null;
          criado_em: string;
          atualizado_em: string;
        };
        Insert: {
          id?: string;
          user_id?: string;
          nome: string;
          telefone?: string | null;
          documento?: string | null;
          email?: string | null;
          cep?: string | null;
          logradouro?: string | null;
          numero?: string | null;
          complemento?: string | null;
          bairro?: string | null;
          cidade?: string | null;
          uf?: string | null;
          observacoes?: string | null;
          criado_em?: string;
          atualizado_em?: string;
        };
        Update: {
          id?: string;
          user_id?: string;
          nome?: string;
          telefone?: string | null;
          documento?: string | null;
          email?: string | null;
          cep?: string | null;
          logradouro?: string | null;
          numero?: string | null;
          complemento?: string | null;
          bairro?: string | null;
          cidade?: string | null;
          uf?: string | null;
          observacoes?: string | null;
          criado_em?: string;
          atualizado_em?: string;
        };
        Relationships: [];
      };
      documentos_fiscais: {
        Row: {
          id: string;
          user_id: string;
          ordem_id: string;
          cliente_id: string;
          status: string;
          ambiente: string;
          provedor: string;
          valor_servicos: number;
          valor_pecas: number;
          valor_total_ordem: number;
          ordem_revisao: number;
          tomador: Json;
          servico: Json;
          numero_nfse: string | null;
          codigo_verificacao: string | null;
          protocolo: string | null;
          xml_url: string | null;
          pdf_url: string | null;
          erro_codigo: string | null;
          erro_mensagem: string | null;
          criado_em: string;
          atualizado_em: string;
          emitido_em: string | null;
          serie_dps: number | null;
          numero_dps: number | null;
          id_dps: string | null;
          chave_acesso: string | null;
          xml_nfse: string | null;
          tentativas: number;
          ultima_tentativa_em: string | null;
          ultimo_http_status: number | null;
        };
        Insert: {
          id: string;
          user_id?: string;
          ordem_id: string;
          cliente_id: string;
          status?: string;
          ambiente?: string;
          provedor?: string;
          valor_servicos: number;
          valor_pecas?: number;
          valor_total_ordem: number;
          ordem_revisao: number;
          tomador: Json;
          servico: Json;
          numero_nfse?: string | null;
          codigo_verificacao?: string | null;
          protocolo?: string | null;
          xml_url?: string | null;
          pdf_url?: string | null;
          erro_codigo?: string | null;
          erro_mensagem?: string | null;
          criado_em?: string;
          atualizado_em?: string;
          emitido_em?: string | null;
          serie_dps?: number | null;
          numero_dps?: number | null;
          id_dps?: string | null;
          chave_acesso?: string | null;
          xml_nfse?: string | null;
          tentativas?: number;
          ultima_tentativa_em?: string | null;
          ultimo_http_status?: number | null;
        };
        Update: {
          id?: string;
          user_id?: string;
          ordem_id?: string;
          cliente_id?: string;
          status?: string;
          ambiente?: string;
          provedor?: string;
          valor_servicos?: number;
          valor_pecas?: number;
          valor_total_ordem?: number;
          ordem_revisao?: number;
          tomador?: Json;
          servico?: Json;
          numero_nfse?: string | null;
          codigo_verificacao?: string | null;
          protocolo?: string | null;
          xml_url?: string | null;
          pdf_url?: string | null;
          erro_codigo?: string | null;
          erro_mensagem?: string | null;
          criado_em?: string;
          atualizado_em?: string;
          emitido_em?: string | null;
          serie_dps?: number | null;
          numero_dps?: number | null;
          id_dps?: string | null;
          chave_acesso?: string | null;
          xml_nfse?: string | null;
          tentativas?: number;
          ultima_tentativa_em?: string | null;
          ultimo_http_status?: number | null;
        };
        Relationships: [];
      };
      nfse_dps_contadores: {
        Row: {
          user_id: string;
          serie: number;
          proximo_numero: number;
          atualizado_em: string;
        };
        Insert: {
          user_id: string;
          serie: number;
          proximo_numero?: number;
          atualizado_em?: string;
        };
        Update: {
          user_id?: string;
          serie?: number;
          proximo_numero?: number;
          atualizado_em?: string;
        };
        Relationships: [];
      };
      equipamentos: {
        Row: {
          id: string;
          user_id: string;
          cliente_id: string;
          tipo: string;
          marca: string | null;
          modelo: string | null;
          serie: string | null;
          apelido: string | null;
          observacoes: string | null;
          criado_em: string;
          atualizado_em: string;
        };
        Insert: {
          id?: string;
          user_id?: string;
          cliente_id: string;
          tipo: string;
          marca?: string | null;
          modelo?: string | null;
          serie?: string | null;
          apelido?: string | null;
          observacoes?: string | null;
          criado_em?: string;
          atualizado_em?: string;
        };
        Update: {
          id?: string;
          user_id?: string;
          cliente_id?: string;
          tipo?: string;
          marca?: string | null;
          modelo?: string | null;
          serie?: string | null;
          apelido?: string | null;
          observacoes?: string | null;
          criado_em?: string;
          atualizado_em?: string;
        };
        Relationships: [];
      };
      cobrancas: {
        Row: {
          id: string;
          user_id: string;
          ordem_id: string;
          valor: number;
          forma: string;
          status: string;
          criada_em: string;
          informada_em: string | null;
          confirmada_em: string | null;
        };
        Insert: {
          id?: string;
          user_id?: string;
          ordem_id: string;
          valor: number;
          forma: string;
          status?: string;
          criada_em?: string;
          informada_em?: string | null;
          confirmada_em?: string | null;
        };
        Update: {
          id?: string;
          user_id?: string;
          ordem_id?: string;
          valor?: number;
          forma?: string;
          status?: string;
          criada_em?: string;
          informada_em?: string | null;
          confirmada_em?: string | null;
        };
        Relationships: [];
      };
      piloto_eventos: {
        Row: {
          id: string;
          user_id: string;
          categoria: string;
          tela: string;
          detalhe: string;
          criado_em: string;
        };
        Insert: { categoria: string; tela: string; detalhe: string };
        Update: never;
        Relationships: [];
      };
      ordens: {
        Row: {
          cliente: string;
          cliente_id: string | null;
          equipamento_id: string | null;
          concluida_em: string | null;
          criada_em: string;
          entregue_em: string | null;
          historico: Json;
          id: string;
          itens: Json;
          marca: string | null;
          modelo: string | null;
          numero: string;
          revisao: number;
          observacoes: string | null;
          pagamentos: Json;
          estornos: Json;
          prazo: string | null;
          problema: string;
          serie: string | null;
          status: string;
          telefone: string | null;
          tipo_maquina: string;
          user_id: string;
        };
        Insert: {
          cliente: string;
          cliente_id?: string | null;
          equipamento_id?: string | null;
          concluida_em?: string | null;
          criada_em?: string;
          entregue_em?: string | null;
          historico?: Json;
          id?: string;
          itens?: Json;
          marca?: string | null;
          modelo?: string | null;
          numero?: string;
          revisao?: number;
          observacoes?: string | null;
          pagamentos?: Json;
          prazo?: string | null;
          problema: string;
          serie?: string | null;
          status?: string;
          telefone?: string | null;
          tipo_maquina: string;
          user_id?: string;
        };
        Update: {
          cliente?: string;
          cliente_id?: string | null;
          equipamento_id?: string | null;
          concluida_em?: string | null;
          criada_em?: string;
          entregue_em?: string | null;
          historico?: Json;
          id?: string;
          itens?: Json;
          marca?: string | null;
          modelo?: string | null;
          numero?: string;
          revisao?: number;
          observacoes?: string | null;
          pagamentos?: Json;
          prazo?: string | null;
          problema?: string;
          serie?: string | null;
          status?: string;
          telefone?: string | null;
          tipo_maquina?: string;
          user_id?: string;
        };
        Relationships: [];
      };
    };
    Views: {
      [_ in never]: never;
    };
    Functions: {
      ritmeia_cadastro: {
        Args: Record<never, never>;
        Returns: { aberto: boolean; captcha: string | null };
      };
      ritmeia_painel: {
        Args: { p_id: string | null; p_acao: string; p_versao: number | null };
        Returns: import("@/components/Administracao").Painel;
      };
      ritmeia_recibo: {
        Args: { p_ordem: string; p_revisao: number; p_perfil: number };
        Returns: import("@/lib/pdf-recibo").Registro;
      };
      ritmeia_recibos: {
        Args: Record<never, never>;
        Returns: import("@/components/HistoricoRecibos").LinhaRecibo[];
      };
      ritmeia_verificar_recibo: {
        Args: { p_chave: string };
        Returns: import("@/components/ValidarRecibo").Consulta | null;
      };
      ritmeia_conta: { Args: Record<never, never>; Returns: import("@/lib/empresa").Conta };
      ritmeia_nova_oficina: { Args: { p_nome: string }; Returns: string };
      ritmeia_encerrar: { Args: { p_confirmacao: string }; Returns: undefined };
      ritmeia_estornar_pagamento: {
        Args: { p_ordem: string; p_id: string; p_motivo: string };
        Returns: undefined;
      };
      ritmeia_fechar: { Args: { p_dia: string; p_valores: Json }; Returns: undefined };
      ritmeia_convidar_gestor: { Args: { p_nome: string; p_email: string }; Returns: string };
      ritmeia_entrar_equipe: { Args: { p_codigo: string }; Returns: string | null };
      ritmeia_atividade: {
        Args: Record<never, never>;
        Returns: {
          quando: string;
          nome: string;
          recurso: string;
          registro: string | null;
          acao: string;
        }[];
      };
      ritmeia_convidar: { Args: { p_nome: string; p_funcao: string }; Returns: string };
      ritmeia_aceitar_convite: { Args: { p_codigo: string }; Returns: undefined };
      ritmeia_unir: { Args: { p_origem: string; p_destino: string }; Returns: undefined };
      ritmeia_atualizar_contato: { Args: { p_cliente: string }; Returns: number };
      ritmeia_usar_peca: {
        Args: { p_id: string; p_ordem: string; p_peca: string; p_revisao: number; p_valor: number };
        Returns: undefined;
      };
      ritmeia_estornar: { Args: { p_movimento: string }; Returns: undefined };
      ritmeia_fila_tecnica: {
        Args: { p_dono: string; p_inicio: number };
        Returns: {
          id: string;
          numero: string;
          problema: string | null;
          tipo_maquina: string;
          prazo: string | null;
          status: string;
          revisao: number;
        }[];
      };
      ritmeia_status_tecnico: {
        Args: { p_dono: string; p_ordem: string; p_status: string; p_revisao: number };
        Returns: undefined;
      };
      ritmeia_movimentar_estoque: {
        Args: {
          p_id: string;
          p_peca: string;
          p_tipo: string;
          p_quantidade: number;
          p_custo: number;
          p_fornecedor: string | null;
        };
        Returns: undefined;
      };
      oficinia_criar_cobranca: {
        Args: { p_ordem: string; p_id: string; p_valor: number; p_forma: string };
        Returns: Database["public"]["Tables"]["cobrancas"]["Row"];
      };
      oficinia_marcar_cobranca: {
        Args: { p_cobranca: string; p_estado: string };
        Returns: Database["public"]["Tables"]["cobrancas"]["Row"];
      };
      oficinia_confirmar_cobranca: {
        Args: { p_cobranca: string };
        Returns: Database["public"]["Tables"]["cobrancas"]["Row"];
      };
      ritmeia_receber: {
        Args: {
          p_ordem: string;
          p_pagamento_id: string;
          p_valor: number;
          p_forma: string;
          p_revisao: number;
        };
        Returns: Database["public"]["Tables"]["ordens"]["Row"];
      };
      oficinia_registrar_pagamento: {
        Args: { p_ordem: string; p_pagamento_id: string; p_valor: number; p_forma: string };
        Returns: Database["public"]["Tables"]["ordens"]["Row"];
      };
      ritmeia_preparar_nfse: {
        Args: { p_ordem: string; p_documento_id: string; p_ambiente?: string };
        Returns: Database["public"]["Tables"]["documentos_fiscais"]["Row"];
      };
      ritmeia_reservar_dps: {
        Args: { p_user_id: string; p_documento_id: string; p_serie: number };
        Returns: Database["public"]["Tables"]["documentos_fiscais"]["Row"];
      };
    };
    Enums: {
      [_ in never]: never;
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
};

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">;

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">];

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R;
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] & DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R;
      }
      ? R
      : never
    : never;

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    keyof DefaultSchema["Tables"] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I;
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I;
      }
      ? I
      : never
    : never;

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    keyof DefaultSchema["Tables"] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U;
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U;
      }
      ? U
      : never
    : never;

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    keyof DefaultSchema["Enums"] | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never;

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    keyof DefaultSchema["CompositeTypes"] | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never;

export const Constants = {
  public: {
    Enums: {},
  },
} as const;
