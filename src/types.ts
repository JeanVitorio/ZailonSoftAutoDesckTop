// src/types.ts

// Usado em múltiplos componentes para definir um Cliente
export interface Client {
  id: string;
  chat_id: string;
  name?: string;
  phone?: string;
  cpf?: string;
  job?: string;
  state: string; // Renomeado de etapa_kanban para consistência
  created_at: string;
  documents?: string[];
  bot_data?: {
    state?: string;
    deal_type?: string;
    interested_vehicles?: Car[];
    financing_details?: {
      entry?: number | string;
      parcels?: number | string;
    };
    trade_in_car?: {
      model?: string;
      year?: string;
      value?: number | string;
      photos?: string[];
      difference_payment_method?: {
        type?: string;
        parcels?: string;
      };
    };
    history?: { timestamp: string; updated_data: any }[];
    notes?: string;
    [key: string]: any;
  };
  deal_type?: string;
}

// Usado no Dashboard e CRMKanban
export interface Car {
  id: string;
  nome: string;
  preco: number;
  [key: string]: any; // Permite outras propriedades
}

// Usado no CRMKanban
export interface KanbanColumn {
  id: string;
  name: string;
  clients: Client[];
}