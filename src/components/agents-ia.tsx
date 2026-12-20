import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Bot, Check, Copy, Trash2 } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { api } from "@/lib/api";
import { useDroits } from "@/lib/espace";
import { notifyError, notifySuccess } from "@/lib/notify";

type Portee = "read" | "write";

type Jeton = {
  id: string;
  name: string;
  hint: string;
  scope: Portee;
  workspace_name?: string;
  created_at: string;
  last_used_at: string | null;
};

const PORTEES: { value: Portee; label: string }[] = [
  { value: "write", label: "Lecture et écriture" },
  { value: "read", label: "Lecture seule" },
];

const jour = (iso: string) =>
  new Date(iso).toLocaleDateString("fr-FR", { day: "numeric", month: "short", year: "numeric" });

function BoutonCopier({ texte, libelle }: { texte: string; libelle: string }) {
  const [copie, setCopie] = useState(false);
  return (
    <Button
      type="button"
      variant="outline"
      size="sm"
      aria-label={libelle}
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(texte);
          setCopie(true);
          setTimeout(() => setCopie(false), 1500);
        } catch {
          notifyError("Copie impossible", { description: "Sélectionnez le texte à la main." });
        }
      }}
    >
      {copie ? <Check className="size-4" /> : <Copy className="size-4" />}
      {copie ? "Copié" : "Copier"}
    </Button>
  );
}

function Bloc({ children }: { children: string }) {
  return (
    <pre className="overflow-x-auto whitespace-pre-wrap break-all rounded-lg bg-secondary/60 px-3 py-2 text-xs text-foreground">
      {children}
    </pre>
  );
}

/**
 * Connexion d'agents IA au CRM par le protocole MCP.
 *
 * Un jeton vaut un accès complet aux données du compte (ou en lecture seule) :
 * sa valeur n'est affichée qu'une fois, à la création, et il se révoque ici.
 */
export function AgentsIA() {
  const qc = useQueryClient();
  const { espace } = useDroits();
  const [nom, setNom] = useState("");
  const [portee, setPortee] = useState<Portee>("write");
  const [nouveau, setNouveau] = useState<string | null>(null);

  const adresse = `${window.location.origin}/api/mcp`;

  const jetons = useQuery({
    queryKey: ["api-tokens"],
    queryFn: () => api<Jeton[]>("/tokens"),
  });

  const creer = useMutation({
    mutationFn: () =>
      api<{ token: string }>("/tokens", {
        body: { name: nom.trim() || "Agent IA", scope: portee },
      }),
    onSuccess: ({ token }) => {
      setNouveau(token);
      setNom("");
      notifySuccess("Jeton créé", {
        description: "Copiez-le maintenant : il ne sera plus affiché.",
      });
      void qc.invalidateQueries({ queryKey: ["api-tokens"] });
    },
    onError: (e) => notifyError("Création impossible", { description: (e as Error).message }),
  });

  const revoquer = useMutation({
    mutationFn: (id: string) => api(`/tokens/${encodeURIComponent(id)}`, { method: "DELETE" }),
    onSuccess: () => {
      notifySuccess("Jeton révoqué");
      void qc.invalidateQueries({ queryKey: ["api-tokens"] });
    },
    onError: (e) => notifyError("Révocation impossible", { description: (e as Error).message }),
  });

  const commande = (jeton: string) =>
    `claude mcp add --transport http ocrm ${adresse} --header "Authorization: Bearer ${jeton}"`;
  const configuration = (jeton: string) =>
    JSON.stringify(
      {
        mcpServers: {
          ocrm: { type: "http", url: adresse, headers: { Authorization: `Bearer ${jeton}` } },
        },
      },
      null,
      2,
    );

  return (
    <section className="card-soft mt-4 p-5">
      <h2 className="flex items-center gap-2 font-semibold">
        <Bot className="size-4" /> Agents IA (MCP)
      </h2>
      <p className="mt-1 text-sm text-muted-foreground">
        Connectez un agent IA (Claude Code, Claude Desktop ou tout client compatible MCP) pour qu'il
        consulte et gère vos contacts, projets, rendez-vous, tâches et opérations à votre place.
      </p>

      <div className="mt-4 space-y-1.5">
        <p className="text-sm font-medium">Adresse du serveur MCP</p>
        <div className="flex flex-wrap items-center gap-2">
          <code className="min-w-0 flex-1 break-all rounded-lg bg-secondary/60 px-3 py-2 text-xs">
            {adresse}
          </code>
          <BoutonCopier texte={adresse} libelle="Copier l'adresse du serveur MCP" />
        </div>
      </div>

      <form
        className="mt-5 grid gap-3 border-t border-border pt-5 sm:grid-cols-[1fr_auto_auto] sm:items-end"
        onSubmit={(e) => {
          e.preventDefault();
          creer.mutate();
        }}
      >
        <div className="space-y-2">
          <Label htmlFor="jeton-nom">Nom du jeton</Label>
          <Input
            id="jeton-nom"
            value={nom}
            maxLength={80}
            onChange={(e) => setNom(e.target.value)}
            placeholder="Claude Code sur mon portable"
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor="jeton-portee">Accès</Label>
          <Select value={portee} onValueChange={(v) => setPortee(v as Portee)}>
            <SelectTrigger id="jeton-portee" className="sm:w-48">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {PORTEES.map((p) => (
                <SelectItem key={p.value} value={p.value}>
                  {p.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <Button type="submit" variant="outline" disabled={creer.isPending}>
          {creer.isPending ? "Création…" : "Créer un jeton"}
        </Button>
        <p className="text-xs text-muted-foreground sm:col-span-3">
          Le jeton agira dans l'espace « {espace?.name} », avec les droits de votre rôle : changez
          d'espace avec le sélecteur pour en créer un pour un autre espace.
        </p>
      </form>

      {nouveau && (
        <div className="mt-4 space-y-3 rounded-xl border border-primary/30 bg-primary/5 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-sm font-medium">
              Votre nouveau jeton — copiez-le maintenant, il ne sera plus affiché.
            </p>
            <BoutonCopier texte={nouveau} libelle="Copier le jeton" />
          </div>
          <Bloc>{nouveau}</Bloc>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-sm font-medium">Claude Code — une commande</p>
            <BoutonCopier texte={commande(nouveau)} libelle="Copier la commande Claude Code" />
          </div>
          <Bloc>{commande(nouveau)}</Bloc>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-sm font-medium">Autres clients — configuration JSON</p>
            <BoutonCopier texte={configuration(nouveau)} libelle="Copier la configuration JSON" />
          </div>
          <Bloc>{configuration(nouveau)}</Bloc>

          <p className="text-xs text-muted-foreground">
            Ce jeton donne accès à vos données : ne le partagez pas et ne le publiez pas dans un
            dépôt. En cas de doute, révoquez-le ci-dessous.
          </p>
          <Button type="button" variant="ghost" size="sm" onClick={() => setNouveau(null)}>
            J'ai copié le jeton
          </Button>
        </div>
      )}

      <div className="mt-5 border-t border-border pt-4">
        <p className="text-sm font-medium">Jetons actifs</p>
        {jetons.isLoading ? (
          <p className="mt-2 text-sm text-muted-foreground">Chargement…</p>
        ) : !jetons.data?.length ? (
          <p className="mt-2 text-sm text-muted-foreground">
            Aucun jeton : aucun agent n'a accès à votre compte.
          </p>
        ) : (
          <ul className="mt-2 divide-y divide-border">
            {jetons.data.map((j) => (
              <li key={j.id} className="flex flex-wrap items-center justify-between gap-3 py-2.5">
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium">
                    {j.name}{" "}
                    <span className="font-mono text-xs text-muted-foreground">…{j.hint}</span>
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {j.workspace_name ? `${j.workspace_name} · ` : ""}
                    {j.scope === "read" ? "Lecture seule" : "Lecture et écriture"} · créé le{" "}
                    {jour(j.created_at)} ·{" "}
                    {j.last_used_at ? `utilisé le ${jour(j.last_used_at)}` : "jamais utilisé"}
                  </p>
                </div>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="border-destructive/40 text-destructive hover:bg-destructive/10"
                  disabled={revoquer.isPending}
                  onClick={() => {
                    if (
                      window.confirm(`Révoquer le jeton « ${j.name} » ? L'agent perdra l'accès.`)
                    ) {
                      revoquer.mutate(j.id);
                    }
                  }}
                >
                  <Trash2 className="size-4" />
                  Révoquer
                </Button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}
