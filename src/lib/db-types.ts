/**
 * Types des tables, alignés sur le schéma SQLite (`src/server/db.ts`).
 * `Insert` rend facultatives les colonnes qui ont une valeur par défaut ;
 * `Update` rend tout facultatif.
 */

export type ContactCategory = "client" | "prospect" | "fournisseur" | "partenaire" | "autre";
export type EventType = "rdv_client" | "reunion" | "appel" | "tache_bloquee" | "perso";
export type EventStatus = "confirme" | "a_confirmer" | "annule";
export type TaskPriority = "basse" | "moyenne" | "haute";
export type TaskStatus = "a_faire" | "en_cours" | "en_attente" | "terminee";
export type TransactionDirection = "recu" | "paye";
export type TransactionCategory =
  | "vente"
  | "prestation"
  | "abonnement"
  | "fourniture"
  | "deplacement"
  | "impot"
  | "salaire"
  | "autre";

type Rows = {
  profiles: {
    id: string;
    first_name: string;
    last_name: string;
    business_name: string;
    email: string;
    weekly_capacity_hours: number;
    created_at: string;
    updated_at: string;
  };
  contacts: {
    id: string;
    workspace_id: string;
    created_by: string | null;
    updated_by: string | null;
    first_name: string;
    last_name: string;
    company: string | null;
    job_title: string | null;
    email: string | null;
    phone: string | null;
    address: string | null;
    website: string | null;
    category: ContactCategory;
    tags: string[];
    notes: string | null;
    created_at: string;
    updated_at: string;
  };
  events: {
    id: string;
    workspace_id: string;
    created_by: string | null;
    updated_by: string | null;
    title: string;
    description: string | null;
    starts_at: string;
    ends_at: string;
    all_day: boolean;
    location: string | null;
    type: EventType;
    status: EventStatus;
    contact_id: string | null;
    project_id: string | null;
    assigned_to: string | null;
    created_at: string;
    updated_at: string;
  };
  tasks: {
    id: string;
    workspace_id: string;
    created_by: string | null;
    updated_by: string | null;
    title: string;
    description: string | null;
    due_date: string | null;
    priority: TaskPriority;
    status: TaskStatus;
    position: number;
    estimated_minutes: number | null;
    contact_id: string | null;
    project_id: string | null;
    assigned_to: string | null;
    completed_at: string | null;
    created_at: string;
    updated_at: string;
  };
  transactions: {
    id: string;
    workspace_id: string;
    created_by: string | null;
    updated_by: string | null;
    direction: TransactionDirection;
    amount: number;
    currency: string;
    label: string;
    description: string | null;
    category: TransactionCategory;
    payment_method: string | null;
    occurred_on: string;
    contact_id: string | null;
    project_id: string | null;
    created_at: string;
    updated_at: string;
  };
};

/** Colonnes obligatoires à la création, par table. */
type Required = {
  profiles: "id";
  contacts: never;
  events: "title" | "starts_at" | "ends_at";
  tasks: "title";
  transactions: "label";
};

export type TableName = keyof Rows;

export type Tables<K extends TableName> = Rows[K];

export type TablesInsert<K extends TableName> = {
  [C in keyof Rows[K] as C extends Required[K] ? C : never]: Rows[K][C];
} & {
  [C in keyof Rows[K] as C extends Required[K] ? never : C]?: Rows[K][C];
};

export type TablesUpdate<K extends TableName> = { [C in keyof Rows[K]]?: Rows[K][C] };
