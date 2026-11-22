import Link from "next/link";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { requirePermission } from "@/lib/auth/guards";
import { can } from "@/lib/auth/permissions";
import { Card, Badge, Button } from "@/components/ui";
import { formatBRL, formatPhone, SEGMENT_META, STATUS_META, formatTimeHHMM } from "@/lib/format";
import { STATUS_META as ANAMNESIS_STATUS_META } from "@/modules/anamnesis/catalog";
import { NoteForm } from "./note-form";

export default async function ClienteDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { orgId, session } = await requirePermission("customers:read");
  const { id } = await params;

  const customer = await db.customer.findFirst({
    where: { id, orgId },
    include: {
      metrics: true,
      crmNotes: { orderBy: { createdAt: "desc" }, take: 50 },
      appointments: {
        orderBy: { startAt: "desc" },
        take: 50,
        include: { service: { select: { name: true } }, barber: { select: { name: true } } },
      },
    },
  });
  if (!customer) notFound();

  // A recepção só vê status/versão; o conteúdo clínico depende de anamnesis:clinical.
  const canSeeClinical = can(session.role, "anamnesis:clinical");
  const canCreateAnamnesis = can(session.role, "anamnesis:write");
  const anamneses = await db.anamnesis.findMany({
    where: { orgId, customerId: id },
    orderBy: { createdAt: "desc" },
    take: 20,
    select: {
      id: true,
      status: true,
      version: true,
      completedAt: true,
      updatedAt: true,
      professionalBarber: { select: { name: true } },
      alerts: { where: { decision: null }, select: { id: true } },
    },
  });
  const latestAnamnesis = anamneses[0] ?? null;

  const authorNames = new Map<string, string>();
  const authorIds = customer.crmNotes.map((n) => n.authorId).filter((v): v is string => Boolean(v));
  if (authorIds.length > 0) {
    const users = await db.user.findMany({ where: { id: { in: authorIds } }, select: { id: true, name: true } });
    users.forEach((u) => authorNames.set(u.id, u.name));
  }

  const m = customer.metrics;
  const freq = m?.visits && m.avgIntervalDays ? `a cada ~${Math.round(m.avgIntervalDays)} dias` : "—";
  const avgTicket = m && m.visits > 0 ? Math.round(m.totalSpentCents / m.visits) : 0;

  type Entry =
    | { kind: "appointment"; at: Date; appt: (typeof customer.appointments)[number] }
    | { kind: "note"; at: Date; note: (typeof customer.crmNotes)[number] };

  const timeline: Entry[] = [
    ...customer.appointments.map((appt): Entry => ({ kind: "appointment", at: appt.startAt, appt })),
    ...customer.crmNotes.map((note): Entry => ({ kind: "note", at: note.createdAt, note })),
  ].sort((a, b) => b.at.getTime() - a.at.getTime());

  const stat = (label: string, value: string) => (
    <div key={label} className="rounded-lg border border-zinc-800 bg-zinc-900/70 p-3">
      <p className="text-xs text-zinc-500">{label}</p>
      <p className="mt-1 font-semibold tabular-nums">{value}</p>
    </div>
  );

  return (
    <div className="mx-auto max-w-4xl space-y-5">
      <div>
        <Link href="/app/clientes" className="text-sm text-zinc-500 hover:text-zinc-300">
          ← Clientes
        </Link>
      </div>

      <Card className="animate-fade-up p-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex items-center gap-4">
            <div className="flex h-14 w-14 items-center justify-center rounded-full bg-gold-500/15 text-xl font-semibold text-gold-400">
              {customer.name.slice(0, 1).toUpperCase()}
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-xl font-semibold">{customer.name}</h1>
                {m?.segment && (
                  <Badge tone={SEGMENT_META[m.segment]?.tone ?? "neutral"}>
                    {SEGMENT_META[m.segment]?.label ?? m.segment}
                  </Badge>
                )}
              </div>
              <p className="mt-0.5 text-sm text-zinc-400">{formatPhone(customer.phone)}</p>
              {customer.birthday && (
                <p className="text-xs text-zinc-600">
                  Nascimento: {customer.birthday.toLocaleDateString("pt-BR")}
                </p>
              )}
              {(customer.cpf || customer.email || customer.profession) && (
                <p className="text-xs text-zinc-600">
                  {[
                    customer.cpf ? `CPF ${customer.cpf}` : "",
                    customer.email,
                    customer.profession,
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </p>
              )}
              {(customer.address || customer.emergencyContact) && (
                <p className="text-xs text-zinc-600">
                  {[
                    customer.address,
                    customer.emergencyContact
                      ? `Emergência: ${customer.emergencyContact}${
                          customer.emergencyPhone ? ` (${formatPhone(customer.emergencyPhone)})` : ""
                        }`
                      : "",
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </p>
              )}
            </div>
          </div>
          <Link href={`/app/agenda?customerId=${customer.id}`}>
            <Button variant="outline">+ Agendar</Button>
          </Link>
        </div>

        <div className="mt-5 grid grid-cols-2 gap-2 sm:grid-cols-4">
          {stat("Visitas", String(m?.visits ?? 0))}
          {stat("Total gasto", formatBRL(m?.totalSpentCents ?? 0))}
          {stat("Ticket médio", formatBRL(avgTicket))}
          {stat("Frequência", freq)}
          {stat("Faltas", String(m?.noShows ?? 0))}
          {stat("Cancelamentos", String(m?.cancellations ?? 0))}
          {stat("Última visita", m?.lastVisitAt ? m.lastVisitAt.toLocaleDateString("pt-BR") : "—")}
          {stat(
            "Retorno esperado",
            m?.nextExpectedAt ? m.nextExpectedAt.toLocaleDateString("pt-BR") : "—"
          )}
        </div>

        {customer.notes && (
          <p className="mt-4 rounded-lg border border-zinc-800 bg-zinc-900/70 p-3 text-sm text-zinc-400">
            {customer.notes}
          </p>
        )}
      </Card>

      <Card className="animate-fade-up p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="font-medium">Anamnese estética</h2>
            <p className="mt-0.5 text-xs text-zinc-500">
              {latestAnamnesis
                ? `Versão ${latestAnamnesis.version} · atualizada em ${latestAnamnesis.updatedAt.toLocaleDateString("pt-BR")}`
                : "Histórico de saúde, avaliação profissional, fotos e termos de consentimento."}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            {latestAnamnesis && canSeeClinical && (
              <Link href={`/app/anamneses/${latestAnamnesis.id}`}>
                <Button variant="outline">Abrir anamnese</Button>
              </Link>
            )}
            {canCreateAnamnesis && (
              <Link href={`/app/anamneses/novo?customerId=${customer.id}`}>
                <Button>＋ Nova anamnese</Button>
              </Link>
            )}
          </div>
        </div>

        {anamneses.length === 0 ? (
          <p className="mt-3 rounded-lg border border-dashed border-zinc-800 p-3 text-sm text-zinc-500">
            Nenhuma ficha de anamnese registrada para esta cliente.
          </p>
        ) : (
          <ul className="mt-3 divide-y divide-zinc-800/60">
            {anamneses.map((anamnesis) => {
              const meta = ANAMNESIS_STATUS_META[anamnesis.status] ?? ANAMNESIS_STATUS_META.NOT_STARTED;
              const row = (
                <div className="flex flex-wrap items-center justify-between gap-2 py-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-medium">Versão {anamnesis.version}</span>
                    <Badge tone={meta.tone}>{meta.label}</Badge>
                    {anamnesis.alerts.length > 0 && (
                      <Badge tone="amber">{anamnesis.alerts.length} alerta(s)</Badge>
                    )}
                  </div>
                  <span className="text-xs text-zinc-500">
                    {anamnesis.professionalBarber?.name ? `${anamnesis.professionalBarber.name} · ` : ""}
                    {anamnesis.completedAt
                      ? `concluída em ${anamnesis.completedAt.toLocaleDateString("pt-BR")}`
                      : `atualizada em ${anamnesis.updatedAt.toLocaleDateString("pt-BR")}`}
                  </span>
                </div>
              );
              return (
                <li key={anamnesis.id}>
                  {canSeeClinical ? (
                    <Link href={`/app/anamneses/${anamnesis.id}`} className="block hover:opacity-90">
                      {row}
                    </Link>
                  ) : (
                    row
                  )}
                </li>
              );
            })}
          </ul>
        )}
        {!canSeeClinical && anamneses.length > 0 && (
          <p className="mt-2 text-xs text-zinc-600">
            Seu perfil visualiza apenas o status. O conteúdo clínico é restrito à equipe profissional.
          </p>
        )}
      </Card>

      <Card className="animate-fade-up p-5">
        <h2 className="font-medium">Timeline do cliente</h2>
        <div className="mt-3">
          <NoteForm customerId={customer.id} />
        </div>

        {timeline.length === 0 ? (
          <p className="mt-4 text-sm text-zinc-500">
            Nenhum atendimento ou anotação ainda. Agende o primeiro atendimento para começar o histórico.
          </p>
        ) : (
          <ol className="mt-6 space-y-0">
            {timeline.map((e, i) => (
              <li key={e.kind === "appointment" ? `a-${e.appt.id}` : `n-${e.note.id}`} className="relative flex gap-4 pb-6">
                {i < timeline.length - 1 && (
                  <span className="absolute left-[13px] top-7 h-[calc(100%-14px)] w-px bg-zinc-800" />
                )}
                <span
                  className={`z-10 mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full border text-xs ${
                    e.kind === "appointment"
                      ? "border-gold-500/40 bg-gold-500/10 text-gold-400"
                      : "border-zinc-700 bg-zinc-900 text-zinc-400"
                  }`}
                >
                  {e.kind === "appointment" ? "📅" : "✎"}
                </span>
                <div className="min-w-0 flex-1">
                  {e.kind === "appointment" ? (
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium">{e.appt.service.name}</p>
                        <p className="text-xs text-zinc-500">
                          {e.appt.startAt.toLocaleDateString("pt-BR")} às {formatTimeHHMM(e.appt.startAt)} ·{" "}
                          {e.appt.barber.name}
                        </p>
                      </div>
                      <div className="flex shrink-0 items-center gap-2">
                        <span className="text-xs text-zinc-400">{formatBRL(e.appt.priceCents)}</span>
                        <Badge tone={STATUS_META[e.appt.status]?.tone ?? "neutral"}>
                          {STATUS_META[e.appt.status]?.label ?? e.appt.status}
                        </Badge>
                      </div>
                    </div>
                  ) : (
                    <div>
                      <p className="text-sm text-zinc-300">{e.note.content}</p>
                      <p className="mt-1 text-xs text-zinc-600">
                        {e.note.createdAt.toLocaleString("pt-BR")}
                        {e.note.authorId && authorNames.has(e.note.authorId)
                          ? ` · ${authorNames.get(e.note.authorId)}`
                          : ""}
                      </p>
                    </div>
                  )}
                </div>
              </li>
            ))}
          </ol>
        )}
      </Card>
    </div>
  );
}
