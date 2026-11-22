import type { Metadata } from "next";
import type { ReactNode } from "react";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { requirePermission } from "@/lib/auth/guards";
import { can } from "@/lib/auth/permissions";
import { findAnamnesis, sectionsOf } from "@/modules/anamnesis/service";
import { ageFromBirthDate, type AnswerMap } from "@/modules/anamnesis/types";
import {
  ALERT_META,
  DECISION_OPTIONS,
  FITZPATRICK,
  HABIT_FIELDS,
  HEALTH_QUESTIONS,
  MEDICATION_QUESTIONS,
  ALLERGY_QUESTIONS,
  AESTHETIC_QUESTIONS,
  SPECIAL_QUESTIONS,
  STATUS_META,
  type Question,
} from "@/modules/anamnesis/catalog";
import { PrintToolbar } from "./print-toolbar";

export const metadata: Metadata = { title: "Anamnese estética" };

function fmtDate(value: Date | string | null | undefined) {
  if (!value) return "—";
  const date = typeof value === "string" ? new Date(`${value.slice(0, 10)}T12:00:00`) : value;
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleDateString("pt-BR");
}

function fmtDateTime(value: Date | string | null | undefined) {
  if (!value) return "—";
  const date = typeof value === "string" ? new Date(value) : value;
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleString("pt-BR");
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="mt-5 break-inside-avoid-page">
      <h2 className="border-b border-zinc-300 pb-1 text-sm font-bold uppercase tracking-wide text-zinc-800">
        {title}
      </h2>
      <div className="mt-2 space-y-2 text-xs leading-relaxed text-zinc-800">{children}</div>
    </section>
  );
}

function Value({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div>
      <p className="text-[10px] font-semibold uppercase tracking-wide text-zinc-500">{label}</p>
      <p className="whitespace-pre-line text-xs text-zinc-900">{children || "—"}</p>
    </div>
  );
}

function AnswersTable({ questions, answers }: { questions: Question[]; answers: AnswerMap }) {
  return (
    <table className="w-full border-collapse text-left text-[11px]">
      <thead>
        <tr className="border-b border-zinc-300 text-[10px] uppercase tracking-wide text-zinc-500">
          <th className="py-1 pr-2 font-semibold">Pergunta</th>
          <th className="w-16 py-1 pr-2 font-semibold">Resposta</th>
          <th className="py-1 font-semibold">Descrição</th>
        </tr>
      </thead>
      <tbody>
        {questions.map((question) => {
          const answer = answers[question.key];
          const state = !answer?.answer ? "Não respondido" : answer.answer === "yes" ? "Sim" : "Não";
          return (
            <tr key={question.key} className="border-b border-zinc-200 align-top">
              <td className="py-1 pr-2">{question.label}</td>
              <td
                className={`py-1 pr-2 font-medium ${
                  answer?.answer === "yes" ? "text-amber-700" : "text-zinc-700"
                }`}
              >
                {state}
              </td>
              <td className="py-1">{answer?.answer === "yes" ? answer.detail || "—" : ""}</td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

const BODY_LABELS: Array<{ key: keyof ReturnType<typeof sectionsOf>["body"]; label: string }> = [
  { key: "flaccidity", label: "Flacidez" },
  { key: "cellulite", label: "Celulite" },
  { key: "fluidRetention", label: "Retenção de líquidos" },
  { key: "varicose", label: "Varizes" },
  { key: "sensitivity", label: "Sensibilidade na região" },
  { key: "surgery", label: "Cirurgia na região" },
  { key: "circulatory", label: "Alterações circulatórias" },
];

const CONSENT_KIND_LABEL: Record<string, string> = {
  PROCEDURE: "Termo do procedimento",
  PHOTO_DOCUMENTATION: "Autorização — documentação fotográfica",
  PHOTO_PUBLICITY: "Autorização — uso de imagem (divulgação)",
};

export default async function PrintAnamnesisPage({ params }: { params: Promise<{ id: string }> }) {
  const { orgId, role } = await requirePermission("anamnesis:read");
  if (!can(role, "anamnesis:clinical")) redirect("/app/anamneses");
  const { id } = await params;

  const record = await findAnamnesis(orgId, id);
  const [org, photos] = await Promise.all([
    db.organization.findUnique({
      where: { id: orgId },
      select: { name: true, logoUrl: true, address: true, city: true, state: true, phone: true, timezone: true },
    }),
    db.anamnesisPhoto.findMany({
      where: { orgId, anamnesisId: id, includeInReport: true },
      orderBy: { createdAt: "asc" },
      select: { id: true, dataUrl: true, kind: true, takenAt: true, procedure: true, notes: true, compareLabel: true },
    }),
  ]);

  const s = sectionsOf(record);
  const age = ageFromBirthDate(s.identification.birthDate);
  const status = STATUS_META[record.status] ?? STATUS_META.NOT_STARTED;
  const pendingAlerts = record.alerts.filter((alert) => !alert.decision);
  const acceptedConsents = record.consents.filter((consent) => consent.accepted || consent.kind !== "PROCEDURE");
  const emittedAt = new Date().toLocaleString("pt-BR", { timeZone: org?.timezone || "America/Sao_Paulo" });
  const professionalName = s.professional.professionalName || record.professionalBarber?.name || "—";
  const fitzpatrickLabel = FITZPATRICK.find((item) => item.value === s.skin.fitzpatrick)?.label ?? s.skin.fitzpatrick;

  return (
    <div className="min-h-screen bg-zinc-900 px-3 pb-10 text-zinc-100 print:min-h-0 print:bg-white print:p-0">
      <PrintToolbar
        anamnesisId={record.id}
        title={`${record.customer.name} — Anamnese v${record.version}`}
      />

      <article className="mx-auto max-w-[820px] rounded-xl bg-white p-6 text-zinc-900 shadow-xl print:max-w-none print:rounded-none print:p-0 print:shadow-none">
        <header className="flex flex-wrap items-start justify-between gap-4 border-b-2 border-zinc-800 pb-3">
          <div className="flex items-start gap-3">
            {org?.logoUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={org.logoUrl} alt="" className="h-14 w-14 rounded object-contain" />
            ) : (
              <div className="flex h-12 w-12 items-center justify-center rounded bg-zinc-100 text-lg">✨</div>
            )}
            <div>
              <p className="text-lg font-bold leading-tight">{org?.name ?? "Clínica"}</p>
              <p className="text-[11px] text-zinc-600">
                {[org?.address, org?.city && org?.state ? `${org.city} - ${org.state}` : org?.city, org?.phone]
                  .filter(Boolean)
                  .join(" · ") || "—"}
              </p>
            </div>
          </div>
          <div className="text-right">
            <p className="text-sm font-bold uppercase tracking-wide">Anamnese estética</p>
            <p className="text-[11px] text-zinc-600">
              Versão {record.version} · {status.label}
            </p>
            <p className="text-[11px] text-zinc-600">
              Emitido em {emittedAt}
            </p>
          </div>
        </header>

        {record.status === "COMPLETE" && (
          <p className="mt-2 text-[10px] text-zinc-500">
            Ficha concluída em {fmtDateTime(record.completedAt)} — documentação preservada no histórico.
          </p>
        )}
        {record.appointment && (
          <p className="mt-1 text-[10px] text-zinc-500">
            Vinculada ao agendamento de {fmtDate(record.appointment.startAt)} · {record.appointment.service.name} ·{" "}
            {record.appointment.barber.name}
          </p>
        )}

        <Section title="1. Identificação">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            <Value label="Nome completo">{s.identification.fullName || record.customer.name}</Value>
            <Value label="CPF">{s.identification.cpf || record.customer.cpf}</Value>
            <Value label="Nascimento">
              {fmtDate(s.identification.birthDate)}
              {age != null ? ` (${age} anos)` : ""}
            </Value>
            <Value label="Telefone">{s.identification.phone || record.customer.phone}</Value>
            <Value label="WhatsApp">{s.identification.whatsapp}</Value>
            <Value label="E-mail">{s.identification.email || record.customer.email}</Value>
            <Value label="Profissão">{s.identification.profession || record.customer.profession}</Value>
            <Value label="Data de preenchimento">{fmtDate(s.identification.filledAt)}</Value>
            <Value label="Contato de emergência">
              {[s.identification.emergencyContact, s.identification.emergencyPhone].filter(Boolean).join(" · ")}
            </Value>
          </div>
          <Value label="Endereço">{s.identification.address || record.customer.address}</Value>
        </Section>

        <Section title="2. Histórico de saúde">
          <AnswersTable questions={HEALTH_QUESTIONS} answers={s.health.conditions} />
          {s.health.notes && <p className="whitespace-pre-line">Observações: {s.health.notes}</p>}
        </Section>

        <Section title="3. Medicamentos e alergias">
          <h3 className="text-[11px] font-bold text-zinc-700">Medicamentos</h3>
          <AnswersTable questions={MEDICATION_QUESTIONS} answers={s.medications.answers} />
          {s.medications.items.length > 0 && (
            <table className="w-full border-collapse text-left text-[11px]">
              <thead>
                <tr className="border-b border-zinc-300 text-[10px] uppercase tracking-wide text-zinc-500">
                  <th className="py-1 pr-2">Medicamento</th>
                  <th className="py-1 pr-2">Dose</th>
                  <th className="py-1 pr-2">Frequência</th>
                  <th className="py-1">Motivo</th>
                </tr>
              </thead>
              <tbody>
                {s.medications.items.map((item, index) => (
                  <tr key={index} className="border-b border-zinc-200">
                    <td className="py-1 pr-2">{item.name || "—"}</td>
                    <td className="py-1 pr-2">{item.dosage || "—"}</td>
                    <td className="py-1 pr-2">{item.frequency || "—"}</td>
                    <td className="py-1">{item.reason || "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          {s.medications.notes && <p className="whitespace-pre-line">Observações: {s.medications.notes}</p>}

          <h3 className="pt-2 text-[11px] font-bold text-zinc-700">Alergias</h3>
          <AnswersTable questions={ALLERGY_QUESTIONS} answers={s.allergies.answers} />
          {s.allergies.items.length > 0 && (
            <table className="w-full border-collapse text-left text-[11px]">
              <thead>
                <tr className="border-b border-zinc-300 text-[10px] uppercase tracking-wide text-zinc-500">
                  <th className="py-1 pr-2">Alergia</th>
                  <th className="py-1 pr-2">Tipo</th>
                  <th className="py-1 pr-2">Reação</th>
                  <th className="py-1">Observações</th>
                </tr>
              </thead>
              <tbody>
                {s.allergies.items.map((item, index) => (
                  <tr key={index} className="border-b border-zinc-200">
                    <td className="py-1 pr-2">{item.name || "—"}</td>
                    <td className="py-1 pr-2">{item.type || "—"}</td>
                    <td className="py-1 pr-2">{item.reaction || "—"}</td>
                    <td className="py-1">{item.notes || "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          {s.allergies.notes && <p className="whitespace-pre-line">Observações: {s.allergies.notes}</p>}
        </Section>

        <Section title="4. Histórico estético">
          <AnswersTable questions={AESTHETIC_QUESTIONS} answers={s.aesthetic.answers} />
          {s.aesthetic.procedures.length > 0 && (
            <table className="w-full border-collapse text-left text-[11px]">
              <thead>
                <tr className="border-b border-zinc-300 text-[10px] uppercase tracking-wide text-zinc-500">
                  <th className="py-1 pr-2">Procedimento</th>
                  <th className="py-1 pr-2">Data</th>
                  <th className="py-1 pr-2">Reação</th>
                  <th className="py-1">Observações</th>
                </tr>
              </thead>
              <tbody>
                {s.aesthetic.procedures.map((item, index) => (
                  <tr key={index} className="border-b border-zinc-200">
                    <td className="py-1 pr-2">{item.name || "—"}</td>
                    <td className="py-1 pr-2">{fmtDate(item.when)}</td>
                    <td className="py-1 pr-2">{item.reaction || "—"}</td>
                    <td className="py-1">{item.notes || "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          {s.aesthetic.notes && <p className="whitespace-pre-line">Observações: {s.aesthetic.notes}</p>}
        </Section>

        <Section title="5. Hábitos e estilo de vida">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            {HABIT_FIELDS.map((field) => (
              <Value key={field.key} label={field.label}>
                {s.habits.values[field.key]}
              </Value>
            ))}
          </div>
          {s.habits.notes && <p className="whitespace-pre-line">Observações: {s.habits.notes}</p>}
        </Section>

        <Section title="6. Avaliação da pele">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            <Value label="Tipo de pele">{s.skin.type}</Value>
            <Value label="Fototipo">{fitzpatrickLabel}</Value>
            <Value label="Condições observadas">{s.skin.conditions.join(", ")}</Value>
          </div>
          {s.skin.notes && <p className="whitespace-pre-line">Observações: {s.skin.notes}</p>}
        </Section>

        {s.body.applicable && (
          <Section title="7. Avaliação corporal">
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <Value label="Região">{s.body.region}</Value>
              <Value label="Peso">{s.body.weight}</Value>
              <Value label="Altura">{s.body.height}</Value>
              <Value label="Medidas">{s.body.measures}</Value>
            </div>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              {BODY_LABELS.map((item) => (
                <Value key={item.key} label={item.label}>
                  {s.body[item.key]}
                </Value>
              ))}
            </div>
            {s.body.notes && <p className="whitespace-pre-line">Observações: {s.body.notes}</p>}
          </Section>
        )}

        <Section title={`${s.body.applicable ? "8" : "7"}. Condições especiais e contraindicações`}>
          <AnswersTable questions={SPECIAL_QUESTIONS} answers={s.special.answers} />
          {s.special.notes && <p className="whitespace-pre-line">Observações: {s.special.notes}</p>}
        </Section>

        <Section title={`${s.body.applicable ? "9" : "8"}. Objetivos da cliente`}>
          <div className="grid grid-cols-2 gap-3">
            <Value label="Objetivo principal">{s.goals.primary}</Value>
            <Value label="Regiões de interesse">{s.goals.regions}</Value>
          </div>
          {s.goals.selected.length > 0 && (
            <Value label="Objetivos relatados">{s.goals.selected.join(", ")}</Value>
          )}
          <Value label="Queixa principal">{s.goals.complaint}</Value>
          <Value label="Resultado esperado">{s.goals.expected}</Value>
          <Value label="Experiências anteriores">{s.goals.previous}</Value>
          <Value label="Expectativas">{s.goals.expectations}</Value>
          {s.goals.notes && <Value label="Observações">{s.goals.notes}</Value>}
        </Section>

        <Section title={`${s.body.applicable ? "10" : "9"}. Avaliação e plano profissional`}>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            <Value label="Profissional responsável">{professionalName}</Value>
            <Value label="Data da avaliação">{fmtDate(s.professional.date)}</Value>
            <Value label="Próxima revisão">{fmtDate(record.reviewDueAt)}</Value>
          </div>
          <Value label="Avaliação profissional">{s.professional.assessment}</Value>
          {s.professional.clinicalNotes && <Value label="Observações clínicas">{s.professional.clinicalNotes}</Value>}
          <div className="grid grid-cols-2 gap-3">
            <Value label="Procedimento recomendado">{s.professional.recommendedProcedure}</Value>
            <Value label="Sessões / intervalo">
              {[s.professional.sessions, s.professional.interval].filter(Boolean).join(" · ")}
            </Value>
          </div>
          {s.professional.plan && <Value label="Plano de tratamento">{s.professional.plan}</Value>}
          <div className="grid grid-cols-2 gap-3">
            <Value label="Produtos">{s.professional.products}</Value>
            <Value label="Equipamentos">{s.professional.equipment}</Value>
          </div>
          {s.professional.parameters && <Value label="Parâmetros">{s.professional.parameters}</Value>}
          <div className="grid grid-cols-2 gap-3">
            <Value label="Cuidados pré-procedimento">{s.professional.preCare}</Value>
            <Value label="Cuidados pós-procedimento">{s.professional.postCare}</Value>
          </div>
          {s.professional.recommendations && (
            <Value label="Recomendações gerais">{s.professional.recommendations}</Value>
          )}
        </Section>

        {record.alerts.length > 0 && (
          <Section title="Alertas e decisões profissionais">
            <table className="w-full border-collapse text-left text-[11px]">
              <thead>
                <tr className="border-b border-zinc-300 text-[10px] uppercase tracking-wide text-zinc-500">
                  <th className="py-1 pr-2">Alerta</th>
                  <th className="py-1 pr-2">Nível</th>
                  <th className="py-1 pr-2">Decisão</th>
                  <th className="py-1">Justificativa</th>
                </tr>
              </thead>
              <tbody>
                {record.alerts.map((alert) => (
                  <tr key={alert.id} className="border-b border-zinc-200 align-top">
                    <td className="py-1 pr-2">
                      <span className="font-medium">{alert.title}</span>
                      {alert.detail ? <span className="block text-zinc-600">{alert.detail}</span> : null}
                    </td>
                    <td className="py-1 pr-2">
                      {ALERT_META[alert.level as keyof typeof ALERT_META]?.label ?? alert.level}
                    </td>
                    <td className="py-1 pr-2">
                      {alert.decision
                        ? DECISION_OPTIONS.find((option) => option.value === alert.decision)?.label ?? alert.decision
                        : "Pendente"}
                      {alert.responsibleName ? (
                        <span className="block text-zinc-600">{alert.responsibleName}</span>
                      ) : null}
                    </td>
                    <td className="py-1">{alert.justification || "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {pendingAlerts.length > 0 && (
              <p className="text-[10px] text-zinc-600">
                {pendingAlerts.length} alerta(s) ainda sem decisão registrada na emissão deste documento.
              </p>
            )}
            <p className="text-[9px] text-zinc-500">
              Os alertas são apoio à avaliação: o sistema não diagnostica, prescreve nem libera procedimentos.
            </p>
          </Section>
        )}

        {photos.length > 0 && (
          <Section title="Registro fotográfico">
            <div className="grid grid-cols-2 gap-3">
              {photos.map((photo) => (
                <figure key={photo.id} className="break-inside-avoid">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={photo.dataUrl} alt={photo.notes ?? photo.kind} className="h-56 w-full rounded border border-zinc-300 object-cover" />
                  <figcaption className="mt-1 text-[10px] text-zinc-600">
                    {photo.compareLabel || photo.kind}
                    {photo.procedure ? ` · ${photo.procedure}` : ""}
                    {photo.takenAt ? ` · ${fmtDate(photo.takenAt)}` : ""}
                    {photo.notes ? ` · ${photo.notes}` : ""}
                  </figcaption>
                </figure>
              ))}
            </div>
          </Section>
        )}

        {acceptedConsents.length > 0 && (
          <Section title="Termos e autorizações">
            {acceptedConsents.map((consent) => (
              <div key={consent.id} className="break-inside-avoid rounded border border-zinc-300 p-3">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <p className="text-xs font-bold">
                    {consent.procedureName} — {consent.accepted ? "aceito" : "recusado"}
                  </p>
                  <p className="text-[10px] text-zinc-600">
                    {CONSENT_KIND_LABEL[consent.kind] ?? consent.kind} · versão {consent.termVersion}
                  </p>
                </div>
                <p className="mt-1 text-[10px] text-zinc-600">
                  Assinante: {consent.customerName ?? "—"}
                  {consent.customerCpf ? ` · CPF ${consent.customerCpf}` : ""}
                  {consent.professionalName ? ` · Profissional: ${consent.professionalName}` : ""}
                  {` · Aceite: ${fmtDateTime(consent.acceptedAt)}`}
                </p>
                <pre className="mt-2 max-h-none whitespace-pre-wrap font-sans text-[10px] leading-relaxed text-zinc-700">
                  {consent.termText}
                </pre>
                {consent.signatureData && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={consent.signatureData}
                    alt="Assinatura"
                    className="mt-2 h-24 rounded border border-zinc-300 bg-white object-contain px-2"
                  />
                )}
              </div>
            ))}
            <p className="text-[9px] text-zinc-500">
              Aceite eletrônico e assinatura em tela. Este documento não possui certificação digital ICP-Brasil.
            </p>
          </Section>
        )}

        {record.evolutions.length > 0 && (
          <Section title="Evolução e sessões">
            <ul className="space-y-2">
              {record.evolutions.map((evolution) => (
                <li key={evolution.id} className="break-inside-avoid border-b border-zinc-200 pb-2">
                  <p className="text-[10px] font-semibold text-zinc-600">
                    {fmtDate(evolution.date)}
                    {evolution.sessionNumber != null ? ` · sessão ${evolution.sessionNumber}` : ""}
                    {evolution.procedure ? ` · ${evolution.procedure}` : ""}
                    {evolution.professionalName ? ` · ${evolution.professionalName}` : ""}
                  </p>
                  <p className="whitespace-pre-line">{evolution.notes}</p>
                  {evolution.reaction && <p className="text-zinc-600">Reação: {evolution.reaction}</p>}
                  {evolution.recommendation && (
                    <p className="text-zinc-600">Recomendação: {evolution.recommendation}</p>
                  )}
                </li>
              ))}
            </ul>
          </Section>
        )}

        <footer className="mt-8 border-t border-zinc-300 pt-3 text-[9px] leading-relaxed text-zinc-500">
          <p>
            Documento gerado eletronicamente pelo sistema em {emittedAt}. Contém dados pessoais e de saúde
            (LGPD) — uso restrito à equipe clínica e à cliente.
          </p>
          <p className="mt-1">
            Responsável pelo preenchimento: {professionalName} · Versão {record.version} · {status.label}
          </p>
        </footer>
      </article>
    </div>
  );
}
