import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "./api";
import { useDroits } from "./espace";
import type { TablesInsert, TablesUpdate } from "./db-types";
import { noterCapaciteChoisie } from "./demarrage";
import { demoDb, isDemo } from "./demo";
import type { Project } from "./projets";
import type { Contact, EventRow, Profile, Task, Transaction } from "./solo";

export function useProfile() {
  return useQuery({
    queryKey: ["profile"],
    queryFn: async (): Promise<Profile | null> => {
      if (isDemo()) return demoDb.profile();
      return api<Profile | null>("/profile");
    },
  });
}

export function useUpdateProfile() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (values: TablesUpdate<"profiles">) => {
      if (isDemo()) return demoDb.updateProfile(values);
      await api("/profile", { method: "PATCH", body: values });
    },
    onSuccess: (_r, values) => {
      if (values.weekly_capacity_hours !== undefined) noterCapaciteChoisie();
      return qc.invalidateQueries({ queryKey: ["profile"] });
    },
  });
}

export function useContacts() {
  return useQuery({
    queryKey: ["contacts"],
    queryFn: async (): Promise<Contact[]> => {
      if (isDemo()) return demoDb.list("contacts");
      return api<Contact[]>("/data/contacts");
    },
  });
}

export function useContact(id: string) {
  return useQuery({
    queryKey: ["contacts", id],
    queryFn: async (): Promise<Contact | null> => {
      if (isDemo()) return demoDb.find("contacts", id) as Contact | null;
      try {
        return await api<Contact>(`/data/contacts/${encodeURIComponent(id)}`);
      } catch (e) {
        if (e instanceof Error && "status" in e && e.status === 404) return null;
        throw e;
      }
    },
  });
}

export function useEvents() {
  return useQuery({
    queryKey: ["events"],
    queryFn: async (): Promise<EventRow[]> => {
      if (isDemo()) return demoDb.list("events");
      return api<EventRow[]>("/data/events");
    },
  });
}

export function useTasks() {
  return useQuery({
    queryKey: ["tasks"],
    queryFn: async (): Promise<Task[]> => {
      if (isDemo()) return demoDb.list("tasks");
      return api<Task[]>("/data/tasks");
    },
  });
}

/**
 * Opérations financières de l'espace actif. Dans un espace d'équipe, seuls
 * les propriétaires y ont accès : pour les autres, la liste est vide et rien
 * n'est demandé au serveur (qui refuserait de toute façon).
 */
export function useTransactions() {
  const { voitFinances } = useDroits();
  const requete = useQuery({
    queryKey: ["transactions"],
    queryFn: async (): Promise<Transaction[]> => {
      if (isDemo()) return demoDb.list("transactions");
      return api<Transaction[]>("/data/transactions");
    },
    enabled: voitFinances,
  });
  return voitFinances ? requete : { ...requete, data: [] as Transaction[], isLoading: false };
}

type CrudTable = "contacts" | "events" | "tasks" | "transactions";

const chemin = (table: string, id?: string) =>
  id ? `/data/${table}/${encodeURIComponent(id)}` : `/data/${table}`;

/**
 * Ce qu'une écriture sur `table` rend périmé.
 *
 * Auparavant chaque mutation invalidait *toutes* les requêtes : cocher une
 * tâche rechargeait les contacts, les opérations et les projets. On ne
 * réinterroge plus que ce qui dépend réellement de la table touchée.
 */
const DEPENDANCES: Record<CrudTable | "projects", string[][]> = {
  // Supprimer un contact ou un projet délie les fiches qui y renvoyaient :
  // ces listes doivent être relues, sinon elles gardent un lien mort.
  contacts: [["contacts"], ["projects"], ["events"], ["tasks"], ["transactions"]],
  events: [["events"]],
  tasks: [["tasks"]],
  transactions: [["transactions"]],
  projects: [["projects"], ["events"], ["tasks"], ["transactions"]],
};

/** Fiche renvoyée par le serveur après une création. */
type Cree = Record<string, unknown> & { id: string };

/** Relectures programmées : une seule par table, quel que soit le nombre d'écritures. */
const programmees = new Map<string, ReturnType<typeof setTimeout>>();

export type TableSuivie = CrudTable | "projects";

/** Relit tout ce qu'un changement sur `table` rend périmé. */
export const rafraichir = (
  qc: ReturnType<typeof useQueryClient>,
  table: CrudTable | "projects",
) => {
  // Plusieurs écritures en même temps (actions groupées, kanban) : on relit les
  // listes une fois la rafale finie. Relire entre deux ferait aussi réapparaître
  // un instant les anciennes valeurs. Le court délai laisse l'écriture en cours
  // se clore : la dernière de la rafale voit donc toujours « plus aucune ».
  const programmer = (delai: number) => {
    clearTimeout(programmees.get(table));
    programmees.set(
      table,
      setTimeout(() => {
        // Écriture encore en cours : on repasse, pour ne jamais perdre une
        // relecture demandée entre-temps par le changement d'un collègue.
        if (qc.isMutating({ mutationKey: [table] }) > 0) return programmer(150);
        for (const queryKey of DEPENDANCES[table]) void qc.invalidateQueries({ queryKey });
      }, delai),
    );
  };
  programmer(20);
};

/** Un enregistrement quelconque muni de son identifiant. */
type Ligne = { id: string };

function crud<K extends CrudTable>(table: K) {
  return {
    useCreate() {
      const qc = useQueryClient();
      return useMutation({
        mutationKey: [table],
        mutationFn: async (
          values: Omit<TablesInsert<K>, "workspace_id" | "created_by" | "updated_by">,
        ): Promise<Cree> => {
          if (isDemo()) return demoDb.insert(table, values as Record<string, unknown>);
          return api<Cree>(chemin(table), { method: "POST", body: values });
        },
        onSuccess: () => rafraichir(qc, table),
      });
    },
    useUpdate() {
      const qc = useQueryClient();
      return useMutation({
        mutationKey: [table],
        mutationFn: async ({ id, values }: { id: string; values: TablesUpdate<K> }) => {
          if (isDemo()) return demoDb.update(table, id, values as Record<string, unknown>);
          await api(chemin(table, id), { method: "PATCH", body: values });
        },

        /**
         * La liste est corrigée avant même l'aller-retour réseau.
         *
         * Cocher une tâche doit se voir immédiatement : attendre la réponse du
         * serveur pour un geste dont l'issue ne fait aucun doute donne
         * l'impression d'une application qui rame. En cas d'échec, `onError`
         * remet l'ancienne valeur — l'utilisateur voit alors la correction et
         * le message d'erreur.
         */
        onMutate: async ({ id, values }) => {
          const cle = [table];
          await qc.cancelQueries({ queryKey: cle });
          const precedent = qc.getQueryData<Ligne[]>(cle);
          if (precedent) {
            qc.setQueryData<Ligne[]>(
              cle,
              precedent.map((l) => (l.id === id ? { ...l, ...(values as object) } : l)),
            );
          }
          return { precedent, cle };
        },
        onError: (_e, _v, contexte) => {
          if (contexte?.precedent) qc.setQueryData(contexte.cle, contexte.precedent);
        },
        onSettled: () => rafraichir(qc, table),
      });
    },
    useRemove() {
      const qc = useQueryClient();
      return useMutation({
        mutationKey: [table],
        mutationFn: async (id: string) => {
          if (isDemo()) return demoDb.remove(table, id);
          await api(chemin(table, id), { method: "DELETE" });
        },
        onMutate: async (id: string) => {
          const cle = [table];
          await qc.cancelQueries({ queryKey: cle });
          const precedent = qc.getQueryData<Ligne[]>(cle);
          if (precedent) {
            qc.setQueryData<Ligne[]>(
              cle,
              precedent.filter((l) => l.id !== id),
            );
          }
          return { precedent, cle };
        },
        onError: (_e, _v, contexte) => {
          if (contexte?.precedent) qc.setQueryData(contexte.cle, contexte.precedent);
        },
        onSettled: () => rafraichir(qc, table),
      });
    },
  };
}

export const contactsApi = crud("contacts");
export const eventsApi = crud("events");
export const tasksApi = crud("tasks");
export const transactionsApi = crud("transactions");

/**
 * Les projets passent par le client non typé tant que `types.ts` ne les
 * connaît pas ; le contrat vu par les pages reste `Project`.
 */
export const projectsApi = {
  useCreate() {
    const qc = useQueryClient();
    return useMutation({
      mutationKey: ["projects"],
      mutationFn: async (values: Record<string, unknown>): Promise<Cree> => {
        if (isDemo()) return demoDb.insert("projects", values);
        return api<Cree>(chemin("projects"), { method: "POST", body: values });
      },
      onSuccess: () => rafraichir(qc, "projects"),
    });
  },
  useUpdate() {
    const qc = useQueryClient();
    return useMutation({
      mutationKey: ["projects"],
      mutationFn: async ({ id, values }: { id: string; values: Record<string, unknown> }) => {
        if (isDemo()) return demoDb.update("projects", id, values);
        await api(chemin("projects", id), { method: "PATCH", body: values });
      },
      onSuccess: () => rafraichir(qc, "projects"),
    });
  },
  useRemove() {
    const qc = useQueryClient();
    return useMutation({
      mutationKey: ["projects"],
      mutationFn: async (id: string) => {
        if (isDemo()) return demoDb.remove("projects", id);
        await api(chemin("projects", id), { method: "DELETE" });
      },
      onSuccess: () => rafraichir(qc, "projects"),
    });
  },
};

export function useProjects() {
  return useQuery({
    queryKey: ["projects"],
    queryFn: async (): Promise<Project[]> => {
      if (isDemo()) return demoDb.list("projects");
      return api<Project[]>(chemin("projects"));
    },
  });
}

/* ── Portabilité et effacement ───────────────────────────────────────────── */

/**
 * L'intégralité des données du compte, dans un format lisible par machine.
 *
 * Le RGPD exige un format « structuré, couramment utilisé et lisible par
 * machine » : JSON le satisfait, et il conserve les relations entre les tables,
 * ce qu'un CSV par table perdrait.
 */
export async function exporterDonnees(): Promise<Record<string, unknown>> {
  const horodatage = new Date().toISOString();

  if (isDemo()) {
    return {
      exporte_le: horodatage,
      avertissement: "Données de démonstration, fictives.",
      profil: demoDb.profile(),
      contacts: demoDb.list("contacts"),
      evenements: demoDb.list("events"),
      taches: demoDb.list("tasks"),
      operations: demoDb.list("transactions"),
      projets: demoDb.list("projects"),
    };
  }

  return api<Record<string, unknown>>("/account/export");
}

/**
 * Supprime définitivement le compte et tout ce qui s'y rattache.
 *
 * L'effacement est immédiat et irréversible : le serveur retire le compte
 * identifié par le cookie de session, et les clés étrangères en cascade
 * emportent le reste. Le cookie est effacé dans la même réponse.
 */
export function useSupprimerCompte() {
  return useMutation({
    mutationFn: async (password: string) => {
      if (isDemo()) {
        // En démonstration il n'y a rien à effacer : les données vivent dans
        // l'onglet. On se contente d'en sortir.
        return;
      }
      await api("/account", { method: "DELETE", body: { password } });
    },
  });
}

/**
 * Importe un export JSON (de cette application ou de l'ancienne version
 * hébergée) dans le compte courant. Les fiches sont ajoutées, rien
 * n'est écrasé.
 */
export function useImporterDonnees() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (donnees: Record<string, unknown>) => {
      if (isDemo()) throw new Error("L'import n'est pas disponible en démonstration.");
      return api<{ imported: Record<string, number> }>("/account/import", {
        method: "POST",
        body: donnees,
      });
    },
    onSuccess: () => qc.invalidateQueries(),
  });
}
