import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { format, parseISO } from "date-fns";
import { fr } from "date-fns/locale";
import {
  ArrowLeft,
  Briefcase,
  FolderKanban,
  Building2,
  CalendarPlus,
  CalendarDays,
  CheckSquare,
  Globe,
  Mail,
  MapPin,
  Pencil,
  Phone,
  Plus,
  Trash2,
} from "lucide-react";
import { EmptyInline } from "@/components/empty-state";
import { Historique } from "@/components/equipe-ui";

import { ContactDialog } from "@/components/contact-dialog";
import { EventDialog } from "@/components/event-dialog";
import { TaskDialog } from "@/components/task-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { contactsApi, useContact, useEvents, useTasks, useProjects } from "@/lib/data";
import { projectColor, projectStatusMeta } from "@/lib/projets";
import {
  categoryMeta,
  contactName,
  eventMeta,
  initials,
  priorityMeta,
  statusLabel,
} from "@/lib/solo";
import { useDroits } from "@/lib/espace";
import { notifyError, notifySuccess } from "@/lib/notify";

export const Route = createFileRoute("/_authenticated/contacts/$id")({
  head: () => ({
    meta: [
      { title: "Fiche contact — OCRM" },
      {
        name: "description",
        content: "Détail du contact : coordonnées, rendez-vous et tâches liées.",
      },
      { property: "og:title", content: "Fiche contact — OCRM" },
      { property: "og:description", content: "Coordonnées, historique et tâches du contact." },
    ],
  }),
  component: ContactDetail,
});

function ContactDetail() {
  const { id } = Route.useParams();
  const navigate = useNavigate();
  const { data: contact, isLoading } = useContact(id);
  const { data: events } = useEvents();
  const { data: tasks } = useTasks();
  const { data: projets } = useProjects();
  const remove = contactsApi.useRemove();
  const { peutModifier } = useDroits();

  const [editOpen, setEditOpen] = useState(false);
  const [eventOpen, setEventOpen] = useState(false);
  const [taskOpen, setTaskOpen] = useState(false);

  if (isLoading) {
    return (
      <div className="mx-auto max-w-4xl space-y-4">
        <Skeleton className="h-8 w-32" />
        <Skeleton className="h-40 rounded-xl" />
        <Skeleton className="h-56 rounded-xl" />
      </div>
    );
  }

  if (!contact) {
    return (
      <div className="mx-auto max-w-md py-16 text-center">
        <h1 className="text-lg font-semibold">Contact introuvable</h1>
        <p className="mt-2 text-sm text-muted-foreground">Ce contact a peut-être été supprimé.</p>
        <Button asChild className="mt-4">
          <Link to="/contacts">Retour aux contacts</Link>
        </Button>
      </div>
    );
  }

  const meta = categoryMeta(contact.category);
  const linkedEvents = (events ?? [])
    .filter((e) => e.contact_id === contact.id)
    .sort((a, b) => b.starts_at.localeCompare(a.starts_at));
  const linkedTasks = (tasks ?? []).filter((t) => t.contact_id === contact.id);
  const linkedProjects = (projets ?? []).filter((p) => p.contact_id === contact.id);

  async function handleDelete() {
    try {
      await remove.mutateAsync(id);
    } catch (err) {
      notifyError("Suppression impossible", { description: (err as Error).message });
      return;
    }
    notifySuccess("Contact supprimé");
    navigate({ to: "/contacts" });
  }

  return (
    <div className="mx-auto max-w-4xl">
      <Link
        to="/contacts"
        className="mb-4 inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft className="size-4" /> Contacts
      </Link>

      <div className="card-soft p-6">
        <div className="flex flex-wrap items-start gap-4">
          <span className={`avatar-dot size-16 text-base ${meta.avatar}`}>{initials(contact)}</span>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-2xl font-bold tracking-tight">{contactName(contact)}</h1>
              <Badge className={meta.class}>{meta.label}</Badge>
            </div>
            {contact.job_title ? (
              <p className="mt-1 inline-flex items-center gap-2 text-sm font-medium">
                <Briefcase className="size-4 text-muted-foreground" />
                {contact.job_title}
                {contact.company ? (
                  <span className="text-muted-foreground">chez {contact.company}</span>
                ) : null}
              </p>
            ) : null}
            <Historique fiche={contact} className="mt-1" />
            <div className="mt-2 flex flex-col gap-1 text-sm text-muted-foreground">
              {contact.company && !contact.job_title ? (
                <span className="inline-flex items-center gap-2">
                  <Building2 className="size-4" />
                  {contact.company}
                </span>
              ) : null}
              {contact.email ? (
                <a
                  href={`mailto:${contact.email}`}
                  className="inline-flex items-center gap-2 hover:text-primary"
                >
                  <Mail className="size-4" />
                  {contact.email}
                </a>
              ) : null}
              {contact.phone ? (
                <a
                  href={`tel:${contact.phone}`}
                  className="inline-flex items-center gap-2 hover:text-primary"
                >
                  <Phone className="size-4" />
                  {contact.phone}
                </a>
              ) : null}
              {contact.website ? (
                <a
                  href={
                    contact.website.startsWith("http")
                      ? contact.website
                      : `https://${contact.website}`
                  }
                  target="_blank"
                  rel="noreferrer noopener"
                  className="inline-flex items-center gap-2 hover:text-primary"
                >
                  <Globe className="size-4" />
                  {contact.website}
                </a>
              ) : null}
              {contact.address ? (
                <span className="inline-flex items-center gap-2">
                  <MapPin className="size-4" />
                  {contact.address}
                </span>
              ) : null}
            </div>

            {(contact.tags ?? []).length ? (
              <div className="mt-3 flex flex-wrap gap-1.5">
                {(contact.tags ?? []).map((t) => (
                  <span
                    key={t}
                    className="rounded-full bg-primary/15 px-2.5 py-1 text-xs font-semibold text-primary"
                  >
                    #{t}
                  </span>
                ))}
              </div>
            ) : null}
          </div>
          <div className={peutModifier ? "flex gap-2" : "hidden"}>
            <Button variant="outline" size="sm" onClick={() => setEditOpen(true)}>
              <Pencil className="size-4" /> Modifier
            </Button>
            <AlertDialog>
              <AlertDialogTrigger asChild>
                <Button variant="ghost" size="icon" aria-label="Supprimer le contact">
                  <Trash2 className="size-4" />
                </Button>
              </AlertDialogTrigger>
              <AlertDialogContent>
                <AlertDialogHeader>
                  <AlertDialogTitle>Supprimer ce contact ?</AlertDialogTitle>
                  <AlertDialogDescription>
                    Cette action est définitive. Les événements et tâches liés seront conservés sans
                    contact.
                  </AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                  <AlertDialogCancel>Annuler</AlertDialogCancel>
                  <AlertDialogAction onClick={handleDelete}>Supprimer</AlertDialogAction>
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>
          </div>
        </div>

        {contact.notes ? (
          <div className="mt-5 rounded-2xl bg-muted/60 p-4">
            <p className="text-xs font-medium text-muted-foreground">Notes</p>
            <p className="mt-1 whitespace-pre-wrap text-sm">{contact.notes}</p>
          </div>
        ) : null}
      </div>

      {/* Les projets du client, en tête : c'est le fil qui relie tout le reste
          de la fiche, rendez-vous et tâches compris. */}
      {linkedProjects.length > 0 ? (
        <section className="card-soft mt-4 p-6">
          <h2 className="stat-label mb-3 flex items-center gap-2">
            <FolderKanban className="size-4" />
            Projets
          </h2>
          <ul className="space-y-2">
            {linkedProjects.map((p) => {
              const teinte = projectColor(p.color);
              const meta = projectStatusMeta(p.status);
              return (
                <li key={p.id}>
                  <Link
                    to="/projets/$id"
                    params={{ id: p.id }}
                    className="row-item flex items-center gap-3 transition-colors hover:bg-muted/60"
                  >
                    <span className={`size-2.5 shrink-0 rounded-full ${teinte.dot}`} />
                    <span className="min-w-0 flex-1 truncate font-medium">{p.name}</span>
                    <Badge className={meta.class}>{meta.label}</Badge>
                  </Link>
                </li>
              );
            })}
          </ul>
        </section>
      ) : null}

      <div className="mt-4 grid gap-4 md:grid-cols-2">
        <section className="card-soft p-6">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="stat-label">Rendez-vous</h2>
            {peutModifier && (
              <Button variant="ghost" size="sm" onClick={() => setEventOpen(true)}>
                <CalendarPlus className="size-4" /> Ajouter
              </Button>
            )}
          </div>
          {linkedEvents.length === 0 ? (
            <EmptyInline
              icon={CalendarDays}
              title="Aucun rendez-vous lié"
              description="Les rendez-vous rattachés à ce contact apparaîtront ici."
            />
          ) : (
            <ul className="space-y-2">
              {linkedEvents.map((e) => (
                <li key={e.id} className={`rounded-2xl p-4 ${eventMeta(e.type).soft}`}>
                  <p className="font-medium">{e.title}</p>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    {format(
                      parseISO(e.starts_at),
                      e.all_day ? "d MMM yyyy" : "d MMM yyyy 'à' HH:mm",
                      {
                        locale: fr,
                      },
                    )}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="card-soft p-6">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="stat-label">Tâches</h2>
            {peutModifier && (
              <Button variant="ghost" size="sm" onClick={() => setTaskOpen(true)}>
                <Plus className="size-4" /> Ajouter
              </Button>
            )}
          </div>
          {linkedTasks.length === 0 ? (
            <EmptyInline
              icon={CheckSquare}
              title="Aucune tâche liée"
              description="Les tâches rattachées à ce contact apparaîtront ici."
            />
          ) : (
            <ul className="space-y-2">
              {linkedTasks.map((t) => (
                <li key={t.id} className="rounded-2xl bg-secondary/40 p-4">
                  <p
                    className={`font-medium ${t.status === "terminee" ? "line-through opacity-60" : ""}`}
                  >
                    {t.title}
                  </p>
                  <div className="mt-1.5 flex flex-wrap gap-1.5">
                    <Badge className={priorityMeta(t.priority).class}>
                      {priorityMeta(t.priority).label}
                    </Badge>
                    <Badge variant="secondary">{statusLabel(t.status)}</Badge>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      <ContactDialog open={editOpen} onOpenChange={setEditOpen} contact={contact} />
      <EventDialog open={eventOpen} onOpenChange={setEventOpen} defaultContactId={contact.id} />
      <TaskDialog open={taskOpen} onOpenChange={setTaskOpen} defaultContactId={contact.id} />
    </div>
  );
}
