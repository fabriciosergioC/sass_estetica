"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Badge, Button, Card, Field, Input, Select, Textarea } from "@/components/ui";
import { toast } from "@/components/toast";
import {
  AESTHETIC_QUESTIONS,
  ALLERGY_QUESTIONS,
  BODY_FIELDS,
  FITZPATRICK,
  GOAL_OPTIONS,
  HABIT_FIELDS,
  HEALTH_QUESTIONS,
  MEDICATION_QUESTIONS,
  SKIN_CONDITIONS,
  SKIN_TYPES,
  SPECIAL_QUESTIONS,
  STATUS_META,
} from "@/modules/anamnesis/catalog";
import type { Question } from "@/modules/anamnesis/catalog";
import { ageFromBirthDate } from "@/modules/anamnesis/types";
import type { AnamnesisSections, Answer, AnswerMap, YesNo } from "@/modules/anamnesis/types";
import type {
  AnamnesisAlertDTO,
  AnamnesisClientDTO,
  AnamnesisConsentDTO,
  AnamnesisEvolutionDTO,
  AnamnesisPhotoDTO,
} from "@/modules/anamnesis/client-types";
import { AlertsPanel } from "./alerts-panel";
import { ConsentStep } from "./consent-step";
import { PhotoStep } from "./photo-step";

const STEPS = [
  "Identificação",
  "Saúde",
  "Medicamentos",
  "Estético",
  "Hábitos",
  "Pele",
  "Corporal",
  "Especiais",
  "Objetivos",
  "Avaliação",
  "Fotos e termos",
];

type BodySelectField =
  | "flaccidity"
  | "cellulite"
  | "fluidRetention"
  | "varicose"
  | "sensitivity"
  | "surgery"
  | "circulatory";

const BODY_KEY_MAP: Record<string, BodySelectField> = {
  flacidez: "flaccidity",
  celulite: "cellulite",
  retencao_liquidos: "fluidRetention",
  varizes: "varicose",
  sensibilidade: "sensitivity",
  cirurgia: "surgery",
  circulatorias: "circulatory",
};

function todayInput() {
  return new Date().toISOString().slice(0, 10);
}

/** Sim/Não com o campo "Descreva a condição" só quando a resposta é Sim. */
function QuestionList({
  questions,
  answers,
  disabled,
  onChange,
}: {
  questions: Question[];
  answers: AnswerMap;
  disabled: boolean;
  onChange: (key: string, next: Answer) => void;
}) {
  return (
    <div className="space-y-2">
      {questions.map((question) => {
        const current = answers[question.key] ?? { answer: "" as YesNo, detail: "" };
        return (
          <div key={question.key} className="rounded-lg border border-zinc-800 bg-zinc-950/40 p-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-sm text-zinc-200">{question.label}</span>
              <div className="flex gap-1">
                {(["yes", "no"] as const).map((option) => (
                  <button
                    key={option}
                    type="button"
                    disabled={disabled}
                    onClick={() => onChange(question.key, { ...current, answer: option })}
                    className={`rounded-md border px-3 py-1 text-xs font-medium transition-colors disabled:cursor-not-allowed ${
                      current.answer === option
                        ? option === "yes"
                          ? "border-amber-500/50 bg-amber-500/15 text-amber-300"
                          : "border-emerald-500/40 bg-emerald-500/10 text-emerald-300"
                        : "border-zinc-700 text-zinc-400 hover:border-zinc-500 hover:text-zinc-200"
                    }`}
                  >
                    {option === "yes" ? "Sim" : "Não"}
                  </button>
                ))}
              </div>
            </div>
            {current.answer === "yes" && (
              <Textarea
                value={current.detail}
                disabled={disabled}
                onChange={(e) => onChange(question.key, { ...current, detail: e.target.value })}
                placeholder="Descreva a condição"
                className="mt-2 min-h-12"
              />
            )}
          </div>
        );
      })}
    </div>
  );
}

function SectionHint({ children }: { children: React.ReactNode }) {
  return <p className="text-xs text-zinc-500">{children}</p>;
}

export function AnamnesisEditor({
  initial,
  orgName,
  userName,
  barbers,
  services,
}: {
  initial: AnamnesisClientDTO;
  orgName: string;
  userName: string;
  barbers: Array<{ id: string; name: string }>;
  services: Array<{ id: string; name: string }>;
}) {
  const router = useRouter();

  const [record, setRecord] = useState(initial);
  const [sections, setSections] = useState<AnamnesisSections>(initial.sections);
  const [alerts, setAlerts] = useState<AnamnesisAlertDTO[]>(initial.alerts);
  const [photos, setPhotos] = useState<AnamnesisPhotoDTO[]>(initial.photos);
  const [consents, setConsents] = useState<AnamnesisConsentDTO[]>(initial.consents);
  const [evolutions, setEvolutions] = useState<AnamnesisEvolutionDTO[]>(initial.evolutions);

  const [professionalId, setProfessionalId] = useState(initial.professionalId ?? "");
  const [reviewDue, setReviewDue] = useState(initial.reviewDueAt ? initial.reviewDueAt.slice(0, 10) : "");
  const [consentWaived, setConsentWaived] = useState(initial.consentWaived);

  const [step, setStep] = useState(0);
  const [saving, setSaving] = useState(false);
  const [completing, setCompleting] = useState(false);
  const [creatingRevision, setCreatingRevision] = useState(false);
  const [error, setError] = useState("");

  const [evolutionForm, setEvolutionForm] = useState({
    date: todayInput(),
    procedure: "",
    sessionNumber: "",
    notes: "",
    reaction: "",
    recommendation: "",
  });
  const [savingEvolution, setSavingEvolution] = useState(false);

  const readOnly = record.status === "COMPLETE";
  const statusMeta = STATUS_META[record.status] ?? STATUS_META.NOT_STARTED;

  function snapshot(
    nextSections: AnamnesisSections,
    nextConsentWaived: boolean,
    nextProfessionalId: string,
    nextReviewDue: string
  ) {
    return JSON.stringify({
      sections: nextSections,
      consentWaived: nextConsentWaived,
      professionalId: nextProfessionalId,
      reviewDueAt: nextReviewDue,
    });
  }

  const [savedSnapshot, setSavedSnapshot] = useState(() =>
    snapshot(initial.sections, initial.consentWaived, initial.professionalId ?? "", initial.reviewDueAt?.slice(0, 10) ?? "")
  );

  const dirty =
    !readOnly && snapshot(sections, consentWaived, professionalId, reviewDue) !== savedSnapshot;

  useEffect(() => {
    if (!dirty) return;
    const handler = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", handler);
    return () => window.removeEventListener("beforeunload", handler);
  }, [dirty]);

  const {
    identification,
    health,
    medications,
    allergies,
    aesthetic,
    habits,
    skin,
    body,
    goals,
    professional,
    special,
  } = sections;

  const age = ageFromBirthDate(identification.birthDate);

  function applyRecord(next: AnamnesisClientDTO) {
    setRecord(next);
    setSections(next.sections);
    setAlerts(next.alerts);
    setPhotos(next.photos);
    setConsents(next.consents);
    setEvolutions(next.evolutions);
    setProfessionalId(next.professionalId ?? "");
    setReviewDue(next.reviewDueAt ? next.reviewDueAt.slice(0, 10) : "");
    setConsentWaived(next.consentWaived);
    setSavedSnapshot(
      snapshot(next.sections, next.consentWaived, next.professionalId ?? "", next.reviewDueAt?.slice(0, 10) ?? "")
    );
  }

  function patchSection<K extends keyof AnamnesisSections>(
    key: K,
    patch: Partial<AnamnesisSections[K]>
  ) {
    setSections((prev) => ({ ...prev, [key]: { ...prev[key], ...patch } }));
  }

  function setHealthAnswer(key: string, next: Answer) {
    setSections((prev) => ({
      ...prev,
      health: { ...prev.health, conditions: { ...prev.health.conditions, [key]: next } },
    }));
  }

  function setMedicationAnswer(key: string, next: Answer) {
    setSections((prev) => ({
      ...prev,
      medications: { ...prev.medications, answers: { ...prev.medications.answers, [key]: next } },
    }));
  }

  function setAllergyAnswer(key: string, next: Answer) {
    setSections((prev) => ({
      ...prev,
      allergies: { ...prev.allergies, answers: { ...prev.allergies.answers, [key]: next } },
    }));
  }

  function setAestheticAnswer(key: string, next: Answer) {
    setSections((prev) => ({
      ...prev,
      aesthetic: { ...prev.aesthetic, answers: { ...prev.aesthetic.answers, [key]: next } },
    }));
  }

  function setSpecialAnswer(key: string, next: Answer) {
    setSections((prev) => ({
      ...prev,
      special: { ...prev.special, answers: { ...prev.special.answers, [key]: next } },
    }));
  }

  async function save(showToast = true): Promise<boolean> {
    if (readOnly) return true;
    setSaving(true);
    setError("");
    try {
      const res = await fetch(`/api/anamneses/${record.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...sections,
          consentWaived,
          professionalId: professionalId || null,
          reviewDueAt: reviewDue || null,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error ?? "Não foi possível salvar a ficha.");
        return false;
      }
      applyRecord(data.anamnesis);
      if (showToast) toast("Rascunho salvo.");
      return true;
    } catch {
      setError("Erro ao conectar com o servidor.");
      return false;
    } finally {
      setSaving(false);
    }
  }

  async function refresh() {
    try {
      const res = await fetch(`/api/anamneses/${record.id}`, { cache: "no-store" });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.anamnesis) applyRecord(data.anamnesis);
    } catch {
      // silencioso: a tela segue com o último estado salvo
    }
  }

  async function finalize() {
    setError("");
    if (dirty && !(await save(false))) return;
    setCompleting(true);
    try {
      const res = await fetch(`/api/anamneses/${record.id}/complete`, { method: "POST" });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error ?? "Não foi possível concluir a ficha.");
        return;
      }
      await refresh();
      if (data.status === "COMPLETE") toast("Ficha concluída e preservada no histórico.");
      else if (data.status === "PENDING_REVIEW") toast("Ficha enviada para avaliação profissional.", "info");
      else if (data.status === "PENDING_SIGNATURE") toast("Ficha aguardando a assinatura do termo.", "info");
    } catch {
      setError("Erro ao conectar com o servidor.");
    } finally {
      setCompleting(false);
    }
  }

  async function createRevision() {
    setCreatingRevision(true);
    setError("");
    try {
      const res = await fetch(`/api/anamneses/${record.id}/revision`, { method: "POST" });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error ?? "Não foi possível criar uma nova versão.");
        return;
      }
      toast("Nova versão criada para revisão.");
      router.push(`/app/anamneses/${data.id}`);
    } catch {
      setError("Erro ao conectar com o servidor.");
    } finally {
      setCreatingRevision(false);
    }
  }

  async function addEvolution() {
    if (evolutionForm.notes.trim().length < 2) {
      return toast("Descreva a evolução da sessão.", "error");
    }
    setSavingEvolution(true);
    try {
      const res = await fetch(`/api/anamneses/${record.id}/evolutions`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          date: evolutionForm.date || undefined,
          procedure: evolutionForm.procedure.trim() || undefined,
          sessionNumber: evolutionForm.sessionNumber ? Number(evolutionForm.sessionNumber) : undefined,
          notes: evolutionForm.notes.trim(),
          reaction: evolutionForm.reaction.trim() || undefined,
          recommendation: evolutionForm.recommendation.trim() || undefined,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) return toast(data.error ?? "Não foi possível registrar a evolução.", "error");
      setEvolutions((prev) => [data.evolution, ...prev]);
      setEvolutionForm((prev) => ({ ...prev, notes: "", reaction: "", recommendation: "" }));
      toast("Evolução registrada.");
    } catch {
      toast("Erro ao conectar com o servidor.", "error");
    } finally {
      setSavingEvolution(false);
    }
  }

  const requiredAnswered =
    [
      identification.fullName,
      identification.birthDate,
      identification.phone || identification.whatsapp,
      skin.type,
      skin.fitzpatrick,
      goals.primary,
      professional.assessment,
    ].filter(Boolean).length +
    Object.values(health.conditions).filter((a) => a.answer).length +
    Object.values(special.answers).filter((a) => a.answer).length;
  const requiredTotal = 7 + HEALTH_QUESTIONS.length + SPECIAL_QUESTIONS.length;
  const progress = Math.round((requiredAnswered / requiredTotal) * 100);

  const patientLabel = identification.fullName || record.customer.name;

  return (
    <div className="mx-auto max-w-5xl space-y-4 pb-24">
      <header className="space-y-3">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <Link href="/app/anamneses" className="text-xs text-zinc-500 hover:text-zinc-300">
              ← Anamnese
            </Link>
            <h1 className="mt-1 truncate text-2xl font-semibold tracking-tight">{patientLabel}</h1>
            <div className="mt-1.5 flex flex-wrap items-center gap-2 text-sm text-zinc-500">
              <Badge tone={statusMeta.tone}>{statusMeta.label}</Badge>
              <Badge tone="neutral">v{record.version}</Badge>
              {alerts.filter((alert) => !alert.decision).length > 0 && (
                <Badge tone="amber">{alerts.filter((alert) => !alert.decision).length} alerta(s)</Badge>
              )}
              <Link href={`/app/clientes/${record.customer.id}`} className="text-xs text-gold-400 hover:underline">
                Abrir ficha do cliente
              </Link>
            </div>
          </div>
          <div className="flex shrink-0 flex-wrap gap-2">
            <Link href={`/app/anamneses/${record.id}/imprimir`} target="_blank">
              <Button variant="outline">Imprimir / PDF</Button>
            </Link>
            {readOnly && (
              <Button onClick={createRevision} disabled={creatingRevision}>
                {creatingRevision ? "Criando..." : "Criar nova versão"}
              </Button>
            )}
          </div>
        </div>

        {record.status === "COMPLETE" && (
          <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/[0.05] p-3 text-sm text-emerald-200">
            Ficha concluída{record.completedAt ? ` em ${new Date(record.completedAt).toLocaleString("pt-BR")}` : ""}.
            O conteúdo está preservado no histórico e não pode ser alterado — para atualizar, crie uma nova versão.
          </div>
        )}
        {record.status === "NEEDS_REVIEW" && (
          <div className="rounded-lg border border-red-500/30 bg-red-500/[0.05] p-3 text-sm text-red-200">
            Esta versão está em revisão. A versão anterior continua intacta no histórico.
          </div>
        )}
        {record.parent && (
          <p className="text-xs text-zinc-500">
            Versão anterior:{" "}
            <Link href={`/app/anamneses/${record.parent.id}`} className="text-gold-400 hover:underline">
              v{record.parent.version} ({STATUS_META[record.parent.status]?.label ?? record.parent.status})
            </Link>
          </p>
        )}

        <div>
          <div className="h-1.5 overflow-hidden rounded-full bg-zinc-800">
            <div
              className="h-full rounded-full bg-gold-500 transition-all"
              style={{ width: `${Math.min(100, progress)}%` }}
            />
          </div>
          <p className="mt-1 text-xs text-zinc-500">
            {progress}% dos dados obrigatórios preenchidos · preenchida em{" "}
            {record.filledAt ? new Date(record.filledAt).toLocaleDateString("pt-BR") : "—"}
          </p>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {STEPS.map((label, index) => (
            <button
              key={label}
              onClick={() => setStep(index)}
              className={`rounded-full border px-3 py-1 text-xs font-medium transition-colors ${
                step === index
                  ? "border-gold-500/60 bg-gold-500/10 text-gold-300"
                  : "border-zinc-800 text-zinc-400 hover:border-zinc-600 hover:text-zinc-200"
              }`}
            >
              {index + 1}. {label}
            </button>
          ))}
        </div>
      </header>

      <Card className="p-4 sm:p-5">
        {step === 0 && (
          <div className="space-y-3">
            <div>
              <h2 className="font-medium">Identificação</h2>
              <SectionHint>
                Os dados complementares são sincronizados com o cadastro do cliente ao salvar. Nome e telefone
                continuam sendo geridos pela ficha do cliente.
              </SectionHint>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Nome completo">
                <Input
                  value={identification.fullName}
                  disabled={readOnly}
                  onChange={(e) => patchSection("identification", { fullName: e.target.value })}
                  placeholder="Nome da cliente"
                />
              </Field>
              <Field label="CPF">
                <Input
                  value={identification.cpf}
                  disabled={readOnly}
                  inputMode="numeric"
                  onChange={(e) => patchSection("identification", { cpf: e.target.value })}
                />
              </Field>
              <Field label="Data de nascimento">
                <Input
                  type="date"
                  value={identification.birthDate}
                  disabled={readOnly}
                  onChange={(e) => patchSection("identification", { birthDate: e.target.value })}
                />
              </Field>
              <Field label="Idade">
                <Input value={age != null ? `${age} anos` : "—"} readOnly disabled />
              </Field>
              <Field label="Telefone">
                <Input
                  value={identification.phone}
                  disabled={readOnly}
                  inputMode="tel"
                  onChange={(e) => patchSection("identification", { phone: e.target.value })}
                />
              </Field>
              <Field label="WhatsApp">
                <Input
                  value={identification.whatsapp}
                  disabled={readOnly}
                  inputMode="tel"
                  onChange={(e) => patchSection("identification", { whatsapp: e.target.value })}
                />
              </Field>
              <Field label="E-mail">
                <Input
                  type="email"
                  value={identification.email}
                  disabled={readOnly}
                  onChange={(e) => patchSection("identification", { email: e.target.value })}
                />
              </Field>
              <Field label="Profissão">
                <Input
                  value={identification.profession}
                  disabled={readOnly}
                  onChange={(e) => patchSection("identification", { profession: e.target.value })}
                />
              </Field>
              <div className="sm:col-span-2">
                <Field label="Endereço">
                  <Input
                    value={identification.address}
                    disabled={readOnly}
                    onChange={(e) => patchSection("identification", { address: e.target.value })}
                  />
                </Field>
              </div>
              <Field label="Contato de emergência">
                <Input
                  value={identification.emergencyContact}
                  disabled={readOnly}
                  onChange={(e) => patchSection("identification", { emergencyContact: e.target.value })}
                />
              </Field>
              <Field label="Telefone de emergência">
                <Input
                  value={identification.emergencyPhone}
                  disabled={readOnly}
                  inputMode="tel"
                  onChange={(e) => patchSection("identification", { emergencyPhone: e.target.value })}
                />
              </Field>
              <Field label="Data de preenchimento">
                <Input
                  type="date"
                  value={identification.filledAt}
                  disabled={readOnly}
                  onChange={(e) => patchSection("identification", { filledAt: e.target.value })}
                />
              </Field>
            </div>
          </div>
        )}

        {step === 1 && (
          <div className="space-y-3">
            <div>
              <h2 className="font-medium">Histórico de saúde</h2>
              <SectionHint>Responda todas as perguntas. “Sim” exige a descrição da condição.</SectionHint>
            </div>
            <QuestionList
              questions={HEALTH_QUESTIONS}
              answers={health.conditions}
              disabled={readOnly}
              onChange={setHealthAnswer}
            />
            <Field label="Observações de saúde">
              <Textarea
                value={health.notes}
                disabled={readOnly}
                onChange={(e) => patchSection("health", { notes: e.target.value })}
              />
            </Field>
          </div>
        )}

        {step === 2 && (
          <div className="space-y-5">
            <div className="space-y-3">
              <div>
                <h2 className="font-medium">Medicamentos</h2>
                <SectionHint>Liste o que usa atualmente, com dose e frequência quando souber.</SectionHint>
              </div>
              <QuestionList
                questions={MEDICATION_QUESTIONS}
                answers={medications.answers}
                disabled={readOnly}
                onChange={setMedicationAnswer}
              />
              <div className="space-y-2">
                {medications.items.map((item, index) => (
                  <div key={index} className="grid gap-2 rounded-lg border border-zinc-800 bg-zinc-950/40 p-3 sm:grid-cols-4">
                    <Input
                      value={item.name}
                      disabled={readOnly}
                      placeholder="Medicamento"
                      onChange={(e) =>
                        patchSection("medications", {
                          items: medications.items.map((entry, i) =>
                            i === index ? { ...entry, name: e.target.value } : entry
                          ),
                        })
                      }
                    />
                    <Input
                      value={item.dosage}
                      disabled={readOnly}
                      placeholder="Dose"
                      onChange={(e) =>
                        patchSection("medications", {
                          items: medications.items.map((entry, i) =>
                            i === index ? { ...entry, dosage: e.target.value } : entry
                          ),
                        })
                      }
                    />
                    <Input
                      value={item.frequency}
                      disabled={readOnly}
                      placeholder="Frequência"
                      onChange={(e) =>
                        patchSection("medications", {
                          items: medications.items.map((entry, i) =>
                            i === index ? { ...entry, frequency: e.target.value } : entry
                          ),
                        })
                      }
                    />
                    <div className="flex gap-2">
                      <Input
                        value={item.reason}
                        disabled={readOnly}
                        placeholder="Motivo"
                        onChange={(e) =>
                          patchSection("medications", {
                            items: medications.items.map((entry, i) =>
                              i === index ? { ...entry, reason: e.target.value } : entry
                            ),
                          })
                        }
                      />
                      {!readOnly && (
                        <button
                          type="button"
                          onClick={() =>
                            patchSection("medications", {
                              items: medications.items.filter((_, i) => i !== index),
                            })
                          }
                          className="shrink-0 text-xs text-red-400 hover:text-red-300"
                        >
                          remover
                        </button>
                      )}
                    </div>
                  </div>
                ))}
                {!readOnly && (
                  <Button
                    variant="outline"
                    onClick={() =>
                      patchSection("medications", {
                        items: [...medications.items, { name: "", dosage: "", frequency: "", reason: "" }],
                      })
                    }
                  >
                    ＋ Adicionar medicamento
                  </Button>
                )}
              </div>
              <Field label="Observações sobre medicamentos">
                <Textarea
                  value={medications.notes}
                  disabled={readOnly}
                  onChange={(e) => patchSection("medications", { notes: e.target.value })}
                />
              </Field>
            </div>

            <div className="space-y-3 border-t border-zinc-800 pt-4">
              <div>
                <h2 className="font-medium">Alergias</h2>
                <SectionHint>Descreva o tipo e a reação observada.</SectionHint>
              </div>
              <QuestionList
                questions={ALLERGY_QUESTIONS}
                answers={allergies.answers}
                disabled={readOnly}
                onChange={setAllergyAnswer}
              />
              <div className="space-y-2">
                {allergies.items.map((item, index) => (
                  <div key={index} className="grid gap-2 rounded-lg border border-zinc-800 bg-zinc-950/40 p-3 sm:grid-cols-4">
                    <Input
                      value={item.name}
                      disabled={readOnly}
                      placeholder="Alergia"
                      onChange={(e) =>
                        patchSection("allergies", {
                          items: allergies.items.map((entry, i) =>
                            i === index ? { ...entry, name: e.target.value } : entry
                          ),
                        })
                      }
                    />
                    <Input
                      value={item.type}
                      disabled={readOnly}
                      placeholder="Tipo"
                      onChange={(e) =>
                        patchSection("allergies", {
                          items: allergies.items.map((entry, i) =>
                            i === index ? { ...entry, type: e.target.value } : entry
                          ),
                        })
                      }
                    />
                    <Input
                      value={item.reaction}
                      disabled={readOnly}
                      placeholder="Reação"
                      onChange={(e) =>
                        patchSection("allergies", {
                          items: allergies.items.map((entry, i) =>
                            i === index ? { ...entry, reaction: e.target.value } : entry
                          ),
                        })
                      }
                    />
                    <div className="flex gap-2">
                      <Input
                        value={item.notes}
                        disabled={readOnly}
                        placeholder="Observações"
                        onChange={(e) =>
                          patchSection("allergies", {
                            items: allergies.items.map((entry, i) =>
                              i === index ? { ...entry, notes: e.target.value } : entry
                            ),
                          })
                        }
                      />
                      {!readOnly && (
                        <button
                          type="button"
                          onClick={() =>
                            patchSection("allergies", {
                              items: allergies.items.filter((_, i) => i !== index),
                            })
                          }
                          className="shrink-0 text-xs text-red-400 hover:text-red-300"
                        >
                          remover
                        </button>
                      )}
                    </div>
                  </div>
                ))}
                {!readOnly && (
                  <Button
                    variant="outline"
                    onClick={() =>
                      patchSection("allergies", {
                        items: [...allergies.items, { name: "", type: "", reaction: "", notes: "" }],
                      })
                    }
                  >
                    ＋ Adicionar alergia
                  </Button>
                )}
              </div>
              <Field label="Observações sobre alergias">
                <Textarea
                  value={allergies.notes}
                  disabled={readOnly}
                  onChange={(e) => patchSection("allergies", { notes: e.target.value })}
                />
              </Field>
            </div>
          </div>
        )}

        {step === 3 && (
          <div className="space-y-3">
            <div>
              <h2 className="font-medium">Histórico estético</h2>
              <SectionHint>Registre procedimentos anteriores e reações. Procedimento recente gera alerta de intervalo.</SectionHint>
            </div>
            <QuestionList
              questions={AESTHETIC_QUESTIONS}
              answers={aesthetic.answers}
              disabled={readOnly}
              onChange={setAestheticAnswer}
            />
            <div className="space-y-2">
              {aesthetic.procedures.map((item, index) => (
                <div key={index} className="grid gap-2 rounded-lg border border-zinc-800 bg-zinc-950/40 p-3 sm:grid-cols-4">
                  <Input
                    value={item.name}
                    disabled={readOnly}
                    placeholder="Procedimento"
                    onChange={(e) =>
                      patchSection("aesthetic", {
                        procedures: aesthetic.procedures.map((entry, i) =>
                          i === index ? { ...entry, name: e.target.value } : entry
                        ),
                      })
                    }
                  />
                  <Input
                    type="date"
                    value={item.when}
                    disabled={readOnly}
                    onChange={(e) =>
                      patchSection("aesthetic", {
                        procedures: aesthetic.procedures.map((entry, i) =>
                          i === index ? { ...entry, when: e.target.value } : entry
                        ),
                      })
                    }
                  />
                  <Input
                    value={item.reaction}
                    disabled={readOnly}
                    placeholder="Reação"
                    onChange={(e) =>
                      patchSection("aesthetic", {
                        procedures: aesthetic.procedures.map((entry, i) =>
                          i === index ? { ...entry, reaction: e.target.value } : entry
                        ),
                      })
                    }
                  />
                  <div className="flex gap-2">
                    <Input
                      value={item.notes}
                      disabled={readOnly}
                      placeholder="Observações"
                      onChange={(e) =>
                        patchSection("aesthetic", {
                          procedures: aesthetic.procedures.map((entry, i) =>
                            i === index ? { ...entry, notes: e.target.value } : entry
                          ),
                        })
                      }
                    />
                    {!readOnly && (
                      <button
                        type="button"
                        onClick={() =>
                          patchSection("aesthetic", {
                            procedures: aesthetic.procedures.filter((_, i) => i !== index),
                          })
                        }
                        className="shrink-0 text-xs text-red-400 hover:text-red-300"
                      >
                        remover
                      </button>
                    )}
                  </div>
                </div>
              ))}
              {!readOnly && (
                <Button
                  variant="outline"
                  onClick={() =>
                    patchSection("aesthetic", {
                      procedures: [...aesthetic.procedures, { name: "", when: "", reaction: "", notes: "" }],
                    })
                  }
                >
                  ＋ Adicionar procedimento
                </Button>
              )}
            </div>
            <Field label="Observações do histórico estético">
              <Textarea
                value={aesthetic.notes}
                disabled={readOnly}
                onChange={(e) => patchSection("aesthetic", { notes: e.target.value })}
              />
            </Field>
          </div>
        )}

        {step === 4 && (
          <div className="space-y-3">
            <div>
              <h2 className="font-medium">Hábitos e estilo de vida</h2>
              <SectionHint>Contexto que influencia a resposta da pele e dos procedimentos.</SectionHint>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              {HABIT_FIELDS.map((field) => (
                <Field key={field.key} label={field.label} hint={field.hint}>
                  <Select
                    value={habits.values[field.key] ?? ""}
                    disabled={readOnly}
                    onChange={(e) =>
                      patchSection("habits", {
                        values: { ...habits.values, [field.key]: e.target.value },
                      })
                    }
                  >
                    <option value="">Selecione...</option>
                    {field.options.map((option) => (
                      <option key={option} value={option}>
                        {option}
                      </option>
                    ))}
                  </Select>
                </Field>
              ))}
            </div>
            <Field label="Observações">
              <Textarea
                value={habits.notes}
                disabled={readOnly}
                onChange={(e) => patchSection("habits", { notes: e.target.value })}
              />
            </Field>
          </div>
        )}

        {step === 5 && (
          <div className="space-y-3">
            <div>
              <h2 className="font-medium">Avaliação da pele</h2>
              <SectionHint>Tipo de pele, fototipo e condições observadas.</SectionHint>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Tipo de pele">
                <Select
                  value={skin.type}
                  disabled={readOnly}
                  onChange={(e) => patchSection("skin", { type: e.target.value })}
                >
                  <option value="">Selecione...</option>
                  {SKIN_TYPES.map((type) => (
                    <option key={type} value={type}>
                      {type}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label="Fototipo (Fitzpatrick)">
                <Select
                  value={skin.fitzpatrick}
                  disabled={readOnly}
                  onChange={(e) => patchSection("skin", { fitzpatrick: e.target.value })}
                >
                  <option value="">Selecione...</option>
                  {FITZPATRICK.map((type) => (
                    <option key={type.value} value={type.value}>
                      {type.label}
                    </option>
                  ))}
                </Select>
              </Field>
            </div>
            <div>
              <p className="mb-2 text-xs font-medium uppercase tracking-wide text-zinc-400">Condições observadas</p>
              <div className="flex flex-wrap gap-1.5">
                {SKIN_CONDITIONS.map((condition) => {
                  const active = skin.conditions.includes(condition);
                  return (
                    <button
                      key={condition}
                      type="button"
                      disabled={readOnly}
                      onClick={() =>
                        patchSection("skin", {
                          conditions: active
                            ? skin.conditions.filter((item) => item !== condition)
                            : [...skin.conditions, condition],
                        })
                      }
                      className={`rounded-full border px-3 py-1 text-xs transition-colors disabled:cursor-not-allowed ${
                        active
                          ? "border-gold-500/60 bg-gold-500/10 text-gold-300"
                          : "border-zinc-800 text-zinc-400 hover:border-zinc-600 hover:text-zinc-200"
                      }`}
                    >
                      {condition}
                    </button>
                  );
                })}
              </div>
            </div>
            <Field label="Observações da pele">
              <Textarea
                value={skin.notes}
                disabled={readOnly}
                onChange={(e) => patchSection("skin", { notes: e.target.value })}
              />
            </Field>
          </div>
        )}

        {step === 6 && (
          <div className="space-y-3">
            <div>
              <h2 className="font-medium">Avaliação corporal</h2>
              <SectionHint>Opcional — preencha quando o plano envolver procedimentos corporais.</SectionHint>
            </div>
            <label className="flex items-center gap-2 rounded-lg border border-zinc-800 bg-zinc-950/40 p-3 text-sm text-zinc-300">
              <input
                type="checkbox"
                checked={body.applicable}
                disabled={readOnly}
                onChange={(e) => patchSection("body", { applicable: e.target.checked })}
                className="h-4 w-4 accent-gold-500"
              />
              Aplicável a esta cliente
            </label>

            {body.applicable && (
              <>
                <div className="grid gap-3 sm:grid-cols-3">
                  <Field label="Região avaliada">
                    <Input
                      value={body.region}
                      disabled={readOnly}
                      onChange={(e) => patchSection("body", { region: e.target.value })}
                    />
                  </Field>
                  <Field label="Peso (kg)">
                    <Input
                      value={body.weight}
                      disabled={readOnly}
                      inputMode="decimal"
                      onChange={(e) => patchSection("body", { weight: e.target.value })}
                    />
                  </Field>
                  <Field label="Altura (cm)">
                    <Input
                      value={body.height}
                      disabled={readOnly}
                      inputMode="decimal"
                      onChange={(e) => patchSection("body", { height: e.target.value })}
                    />
                  </Field>
                </div>
                <Field label="Medidas">
                  <Textarea
                    value={body.measures}
                    disabled={readOnly}
                    className="min-h-12"
                    onChange={(e) => patchSection("body", { measures: e.target.value })}
                  />
                </Field>
                <div className="grid gap-3 sm:grid-cols-2">
                  {BODY_FIELDS.map((field) => {
                    const key = BODY_KEY_MAP[field.key];
                    if (!key) return null;
                    return (
                      <Field key={field.key} label={field.label}>
                        <Select
                          value={body[key]}
                          disabled={readOnly}
                          onChange={(e) =>
                            patchSection("body", { [key]: e.target.value } as Partial<AnamnesisSections["body"]>)
                          }
                        >
                          <option value="">Selecione...</option>
                          {field.options.map((option) => (
                            <option key={option} value={option}>
                              {option}
                            </option>
                          ))}
                        </Select>
                      </Field>
                    );
                  })}
                </div>
                <Field label="Observações corporais">
                  <Textarea
                    value={body.notes}
                    disabled={readOnly}
                    onChange={(e) => patchSection("body", { notes: e.target.value })}
                  />
                </Field>
              </>
            )}
          </div>
        )}

        {step === 7 && (
          <div className="space-y-3">
            <div>
              <h2 className="font-medium">Condições especiais e contraindicações</h2>
              <SectionHint>
                Respostas “Sim” geram alerta para avaliação profissional. O sistema não libera nem suspende
                procedimento por conta própria.
              </SectionHint>
            </div>
            <QuestionList
              questions={SPECIAL_QUESTIONS}
              answers={special.answers}
              disabled={readOnly}
              onChange={setSpecialAnswer}
            />
            <Field label="Observações">
              <Textarea
                value={special.notes}
                disabled={readOnly}
                onChange={(e) => patchSection("special", { notes: e.target.value })}
              />
            </Field>
          </div>
        )}

        {step === 8 && (
          <div className="space-y-3">
            <div>
              <h2 className="font-medium">Objetivos da cliente</h2>
              <SectionHint>O que a cliente busca e o que espera do tratamento.</SectionHint>
            </div>
            <div>
              <p className="mb-2 text-xs font-medium uppercase tracking-wide text-zinc-400">Objetivos relatados</p>
              <div className="flex flex-wrap gap-1.5">
                {GOAL_OPTIONS.map((goal) => {
                  const active = goals.selected.includes(goal);
                  return (
                    <button
                      key={goal}
                      type="button"
                      disabled={readOnly}
                      onClick={() =>
                        patchSection("goals", {
                          selected: active
                            ? goals.selected.filter((item) => item !== goal)
                            : [...goals.selected, goal],
                        })
                      }
                      className={`rounded-full border px-3 py-1 text-xs transition-colors disabled:cursor-not-allowed ${
                        active
                          ? "border-gold-500/60 bg-gold-500/10 text-gold-300"
                          : "border-zinc-800 text-zinc-400 hover:border-zinc-600 hover:text-zinc-200"
                      }`}
                    >
                      {goal}
                    </button>
                  );
                })}
              </div>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Objetivo principal">
                <Input
                  value={goals.primary}
                  disabled={readOnly}
                  onChange={(e) => patchSection("goals", { primary: e.target.value })}
                  placeholder="Ex: clarear manchas no rosto"
                />
              </Field>
              <Field label="Regiões de interesse">
                <Input
                  value={goals.regions}
                  disabled={readOnly}
                  onChange={(e) => patchSection("goals", { regions: e.target.value })}
                />
              </Field>
            </div>
            <Field label="Queixa principal">
              <Textarea
                value={goals.complaint}
                disabled={readOnly}
                onChange={(e) => patchSection("goals", { complaint: e.target.value })}
              />
            </Field>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Resultado esperado">
                <Textarea
                  value={goals.expected}
                  disabled={readOnly}
                  onChange={(e) => patchSection("goals", { expected: e.target.value })}
                />
              </Field>
              <Field label="Experiências anteriores">
                <Textarea
                  value={goals.previous}
                  disabled={readOnly}
                  onChange={(e) => patchSection("goals", { previous: e.target.value })}
                />
              </Field>
            </div>
            <Field label="Expectativas">
              <Textarea
                value={goals.expectations}
                disabled={readOnly}
                onChange={(e) => patchSection("goals", { expectations: e.target.value })}
              />
            </Field>
            <Field label="Observações">
              <Textarea
                value={goals.notes}
                disabled={readOnly}
                onChange={(e) => patchSection("goals", { notes: e.target.value })}
              />
            </Field>
          </div>
        )}

        {step === 9 && (
          <div className="space-y-4">
            <div>
              <h2 className="font-medium">Avaliação e plano profissional</h2>
              <SectionHint>
                Preenchido pelo profissional responsável. A avaliação é obrigatória para concluir a ficha.
              </SectionHint>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Profissional responsável">
                <Select
                  value={professionalId}
                  disabled={readOnly}
                  onChange={(e) => {
                    const id = e.target.value;
                    setProfessionalId(id);
                    const barber = barbers.find((b) => b.id === id);
                    patchSection("professional", { professionalId: id, professionalName: barber?.name ?? "" });
                  }}
                >
                  <option value="">Selecione...</option>
                  {barbers.map((barber) => (
                    <option key={barber.id} value={barber.id}>
                      {barber.name}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label="Data da avaliação">
                <Input
                  type="date"
                  value={professional.date}
                  disabled={readOnly}
                  onChange={(e) => patchSection("professional", { date: e.target.value })}
                />
              </Field>
            </div>
            <Field label="Avaliação profissional" hint="Obrigatória para concluir a ficha.">
              <Textarea
                value={professional.assessment}
                disabled={readOnly}
                className="min-h-28"
                onChange={(e) => patchSection("professional", { assessment: e.target.value })}
              />
            </Field>
            <Field label="Observações clínicas">
              <Textarea
                value={professional.clinicalNotes}
                disabled={readOnly}
                onChange={(e) => patchSection("professional", { clinicalNotes: e.target.value })}
              />
            </Field>
            <Field label="Procedimento recomendado">
              <Input
                value={professional.recommendedProcedure}
                disabled={readOnly}
                onChange={(e) => patchSection("professional", { recommendedProcedure: e.target.value })}
              />
            </Field>
            <Field label="Plano de tratamento">
              <Textarea
                value={professional.plan}
                disabled={readOnly}
                onChange={(e) => patchSection("professional", { plan: e.target.value })}
              />
            </Field>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Número de sessões">
                <Input
                  value={professional.sessions}
                  disabled={readOnly}
                  inputMode="numeric"
                  onChange={(e) => patchSection("professional", { sessions: e.target.value })}
                />
              </Field>
              <Field label="Intervalo entre sessões">
                <Input
                  value={professional.interval}
                  disabled={readOnly}
                  onChange={(e) => patchSection("professional", { interval: e.target.value })}
                  placeholder="Ex: 15 dias"
                />
              </Field>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Produtos">
                <Textarea
                  value={professional.products}
                  disabled={readOnly}
                  onChange={(e) => patchSection("professional", { products: e.target.value })}
                />
              </Field>
              <Field label="Equipamentos">
                <Textarea
                  value={professional.equipment}
                  disabled={readOnly}
                  onChange={(e) => patchSection("professional", { equipment: e.target.value })}
                />
              </Field>
            </div>
            <Field label="Parâmetros">
              <Textarea
                value={professional.parameters}
                disabled={readOnly}
                className="min-h-12"
                onChange={(e) => patchSection("professional", { parameters: e.target.value })}
              />
            </Field>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Cuidados pré-procedimento">
                <Textarea
                  value={professional.preCare}
                  disabled={readOnly}
                  onChange={(e) => patchSection("professional", { preCare: e.target.value })}
                />
              </Field>
              <Field label="Cuidados pós-procedimento">
                <Textarea
                  value={professional.postCare}
                  disabled={readOnly}
                  onChange={(e) => patchSection("professional", { postCare: e.target.value })}
                />
              </Field>
            </div>
            <Field label="Recomendações gerais">
              <Textarea
                value={professional.recommendations}
                disabled={readOnly}
                onChange={(e) => patchSection("professional", { recommendations: e.target.value })}
              />
            </Field>

            <div className="grid gap-3 border-t border-zinc-800 pt-4 sm:grid-cols-2">
              <Field label="Próxima revisão" hint="Usado como lembrete de reavaliação.">
                <Input
                  type="date"
                  value={reviewDue}
                  disabled={readOnly}
                  onChange={(e) => setReviewDue(e.target.value)}
                />
              </Field>
              <div className="flex items-end">
                <label className="flex items-start gap-2 rounded-lg border border-zinc-800 bg-zinc-950/40 p-3 text-xs text-zinc-400">
                  <input
                    type="checkbox"
                    checked={consentWaived}
                    disabled={readOnly}
                    onChange={(e) => setConsentWaived(e.target.checked)}
                    className="mt-0.5 h-4 w-4 accent-gold-500"
                  />
                  <span>
                    Dispensar termo de consentimento nesta ficha (registrar o motivo nas observações clínicas).
                    Sem termo e sem dispensa, a ficha fica “Aguardando assinatura”.
                  </span>
                </label>
              </div>
            </div>
          </div>
        )}

        {step === 10 && (
          <div className="space-y-6">
            <div className="space-y-3">
              <div>
                <h2 className="font-medium">Fotos de acompanhamento</h2>
                <SectionHint>
                  Acesso restrito à equipe clínica. A autorização para registro é separada da autorização de
                  divulgação — esta última é opcional.
                </SectionHint>
              </div>
              <PhotoStep anamnesisId={record.id} photos={photos} readOnly={readOnly} onChange={setPhotos} />
            </div>

            <div className="space-y-3 border-t border-zinc-800 pt-4">
              <h2 className="font-medium">Termos e autorizações</h2>
              <ConsentStep
                anamnesisId={record.id}
                consents={consents}
                services={services}
                defaultCustomerName={identification.fullName || record.customer.name}
                defaultCpf={identification.cpf || record.customer.cpf || ""}
                defaultProfessionalName={professional.professionalName || record.professionalBarber?.name || userName}
                readOnly={readOnly}
                onCreated={(consent) => setConsents((prev) => [consent, ...prev])}
              />
            </div>

            <div className="space-y-3 border-t border-zinc-800 pt-4">
              <div>
                <h2 className="font-medium">Evolução e sessões</h2>
                <SectionHint>Registro clínico que nunca é sobrescrito.</SectionHint>
              </div>

              {!readOnly && (
                <div className="space-y-2 rounded-lg border border-zinc-800 bg-zinc-950/40 p-3">
                  <div className="grid gap-2 sm:grid-cols-3">
                    <Field label="Data">
                      <Input
                        type="date"
                        value={evolutionForm.date}
                        onChange={(e) => setEvolutionForm({ ...evolutionForm, date: e.target.value })}
                      />
                    </Field>
                    <Field label="Procedimento">
                      <Input
                        value={evolutionForm.procedure}
                        onChange={(e) => setEvolutionForm({ ...evolutionForm, procedure: e.target.value })}
                      />
                    </Field>
                    <Field label="Sessão">
                      <Input
                        value={evolutionForm.sessionNumber}
                        inputMode="numeric"
                        onChange={(e) => setEvolutionForm({ ...evolutionForm, sessionNumber: e.target.value })}
                      />
                    </Field>
                  </div>
                  <Field label="Evolução da sessão">
                    <Textarea
                      value={evolutionForm.notes}
                      onChange={(e) => setEvolutionForm({ ...evolutionForm, notes: e.target.value })}
                    />
                  </Field>
                  <div className="grid gap-2 sm:grid-cols-2">
                    <Field label="Reação observada">
                      <Input
                        value={evolutionForm.reaction}
                        onChange={(e) => setEvolutionForm({ ...evolutionForm, reaction: e.target.value })}
                      />
                    </Field>
                    <Field label="Recomendação">
                      <Input
                        value={evolutionForm.recommendation}
                        onChange={(e) => setEvolutionForm({ ...evolutionForm, recommendation: e.target.value })}
                      />
                    </Field>
                  </div>
                  <div className="flex justify-end">
                    <Button onClick={addEvolution} disabled={savingEvolution}>
                      {savingEvolution ? "Registrando..." : "Registrar evolução"}
                    </Button>
                  </div>
                </div>
              )}

              {evolutions.length === 0 ? (
                <p className="rounded-lg border border-dashed border-zinc-800 p-4 text-sm text-zinc-500">
                  Nenhuma evolução registrada.
                </p>
              ) : (
                <ul className="space-y-2">
                  {evolutions.map((evolution) => (
                    <li key={evolution.id} className="rounded-lg border border-zinc-800 bg-zinc-950/40 p-3">
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-zinc-500">
                        <span>
                          {new Date(evolution.date).toLocaleDateString("pt-BR")}
                          {evolution.sessionNumber != null ? ` · sessão ${evolution.sessionNumber}` : ""}
                          {evolution.procedure ? ` · ${evolution.procedure}` : ""}
                        </span>
                        {evolution.professionalName && <span>{evolution.professionalName}</span>}
                      </div>
                      <p className="mt-1 whitespace-pre-line text-sm text-zinc-300">{evolution.notes}</p>
                      {evolution.reaction && (
                        <p className="mt-1 text-xs text-amber-300">Reação: {evolution.reaction}</p>
                      )}
                      {evolution.recommendation && (
                        <p className="mt-1 text-xs text-zinc-400">Recomendação: {evolution.recommendation}</p>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </div>

            {(record.versions.length > 0 || record.parent) && (
              <div className="space-y-2 border-t border-zinc-800 pt-4">
                <h2 className="font-medium">Histórico de versões</h2>
                <ul className="space-y-1.5 text-sm">
                  {record.parent && (
                    <li>
                      <Link href={`/app/anamneses/${record.parent.id}`} className="text-gold-400 hover:underline">
                        v{record.parent.version} — {STATUS_META[record.parent.status]?.label ?? record.parent.status}
                      </Link>
                    </li>
                  )}
                  <li className="text-zinc-400">
                    v{record.version} — {statusMeta.label} (atual)
                  </li>
                  {record.versions.map((version) => (
                    <li key={version.id}>
                      <Link href={`/app/anamneses/${version.id}`} className="text-gold-400 hover:underline">
                        v{version.version} — {STATUS_META[version.status]?.label ?? version.status}
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        )}
      </Card>

      {step >= 8 && (
        <AlertsPanel
          anamnesisId={record.id}
          alerts={alerts}
          readOnly={readOnly}
          onUpdated={(alert) =>
            setAlerts((prev) => prev.map((item) => (item.id === alert.id ? alert : item)))
          }
        />
      )}

      <div className="sticky bottom-0 z-20 -mx-4 border-t border-zinc-800 bg-zinc-950/95 px-4 py-3 backdrop-blur sm:mx-0 sm:rounded-xl sm:border">
        {error && <p className="mb-2 text-sm font-medium text-red-400">{error}</p>}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex gap-2">
            <Button variant="ghost" onClick={() => setStep((s) => Math.max(0, s - 1))} disabled={step === 0}>
              Anterior
            </Button>
            <Button
              variant="ghost"
              onClick={() => setStep((s) => Math.min(STEPS.length - 1, s + 1))}
              disabled={step === STEPS.length - 1}
            >
              Próximo
            </Button>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="hidden text-xs text-zinc-500 sm:inline">
              {orgName}
              {dirty ? " · alterações não salvas" : ""}
            </span>
            {!readOnly && (
              <>
                <Button variant="outline" onClick={() => void save()} disabled={saving || completing}>
                  {saving ? "Salvando..." : "Salvar rascunho"}
                </Button>
                <Button onClick={finalize} disabled={saving || completing}>
                  {completing ? "Concluindo..." : "Concluir ficha"}
                </Button>
              </>
            )}
            {readOnly && (
              <Link href={`/app/anamneses/${record.id}/imprimir`} target="_blank">
                <Button>Gerar PDF</Button>
              </Link>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
