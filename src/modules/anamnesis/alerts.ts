/**
 * Alertas de apoio à avaliação profissional.
 *
 * Regra deliberada: o sistema NUNCA diagnostica, prescreve ou libera procedimento. Ele só
 * destaca o que foi informado na ficha (alergia, gestação, ferida, medicação etc.) para o
 * profissional decidir — e a decisão fica registrada em AnamnesisAlert.
 */

import {
  AESTHETIC_QUESTIONS,
  ALLERGY_QUESTIONS,
  HEALTH_QUESTIONS,
  MEDICATION_QUESTIONS,
  SPECIAL_QUESTIONS,
  type AlertLevel,
  type Question,
} from "./catalog";
import {
  type AnamnesisSections,
  type AnswerMap,
  type Body,
  dateOnly,
} from "./types";

export type AlertDraft = {
  code: string;
  level: AlertLevel;
  title: string;
  detail: string;
};

function positives(map: AnswerMap, questions: Question[]): Question[] {
  return questions.filter((q) => map[q.key]?.answer === "yes");
}

function detailOf(map: AnswerMap, key: string): string {
  const detail = map[key]?.detail?.trim();
  return detail || "Cliente informou “Sim” sem detalhamento.";
}

function pushAnswers(
  draft: AlertDraft[],
  prefix: string,
  map: AnswerMap,
  questions: Question[],
  fallbackLevel: AlertLevel
) {
  positives(map, questions).forEach((q) => {
    draft.push({
      code: `${prefix}_${q.key.toUpperCase()}`,
      level: q.level ?? fallbackLevel,
      title: q.label.replace(/\?$/, ""),
      detail: detailOf(map, q.key),
    });
  });
}

/** Campos mínimos para a ficha poder ser concluída. */
export function missingForCompletion(s: AnamnesisSections): string[] {
  const missing: string[] = [];
  if (s.identification.fullName.trim().length < 2) missing.push("Nome completo");
  if (!s.identification.birthDate) missing.push("Data de nascimento");
  if (s.identification.phone.trim().length < 8 && s.identification.whatsapp.trim().length < 8) {
    missing.push("Telefone/WhatsApp");
  }

  const unanswered = (map: AnswerMap, questions: Question[]) =>
    questions.filter((q) => !map[q.key]?.answer).length;

  if (unanswered(s.health.conditions, HEALTH_QUESTIONS) > 0) {
    missing.push("Responder todo o histórico de saúde");
  }
  if (unanswered(s.special.answers, SPECIAL_QUESTIONS) > 0) {
    missing.push("Responder todas as condições especiais");
  }
  if (!s.skin.type) missing.push("Tipo de pele");
  if (!s.skin.fitzpatrick) missing.push("Fototipo");
  if (s.goals.primary.trim().length < 2) missing.push("Objetivo principal do cliente");
  if (s.professional.assessment.trim().length < 2) missing.push("Avaliação profissional");
  return missing;
}

/** Só o básico (usado no alerta de informações incompletas). */
function missingBasics(s: AnamnesisSections): string[] {
  const missing: string[] = [];
  if (s.identification.fullName.trim().length < 2) missing.push("nome");
  if (!s.identification.birthDate) missing.push("nascimento");
  if (!s.identification.phone && !s.identification.whatsapp) missing.push("telefone");
  if (!s.skin.type) missing.push("tipo de pele");
  if (!s.skin.fitzpatrick) missing.push("fototipo");
  if (s.health.conditions && HEALTH_QUESTIONS.some((q) => !s.health.conditions[q.key]?.answer)) {
    missing.push("histórico de saúde");
  }
  if (SPECIAL_QUESTIONS.some((q) => !s.special.answers[q.key]?.answer)) {
    missing.push("condições especiais");
  }
  return missing;
}

function bodyAlerts(body: Body, draft: AlertDraft[]) {
  if (!body.applicable) return;
  if (body.varicose === "Sim") {
    draft.push({
      code: "BODY_VARIZES",
      level: "ATTENTION",
      title: "Varizes informadas na região",
      detail: "Confirmar região, extensão e técnica antes do procedimento.",
    });
  }
  if (body.circulatory === "Sim") {
    draft.push({
      code: "BODY_CIRCULATORY",
      level: "ATTENTION",
      title: "Alterações circulatórias na região",
      detail: "Avaliar indicação e parâmetros do equipamento.",
    });
  }
  if (body.surgery === "Sim") {
    draft.push({
      code: "BODY_SURGERY",
      level: "ATTENTION",
      title: "Cirurgia prévia na região",
      detail: body.measures?.trim() || "Confirmar data e liberação médica, se houver.",
    });
  }
  if (body.sensitivity === "Sim") {
    draft.push({
      code: "BODY_SENSITIVITY",
      level: "INFO",
      title: "Sensibilidade relatada na região",
      detail: "Ajustar intensidade e acompanhar resposta.",
    });
  }
}

function recentProcedure(s: AnamnesisSections, draft: AlertDraft[]) {
  const now = Date.now();
  s.aesthetic.procedures.forEach((procedure) => {
    const date = dateOnly(procedure.when);
    if (!date) return;
    const days = Math.floor((now - date.getTime()) / 86_400_000);
    if (days >= 0 && days <= 30) {
      draft.push({
        code: `RECENT_PROCEDURE_${procedure.name.slice(0, 24).toUpperCase().replace(/[^A-Z0-9]+/g, "_") || "OUTRO"}`,
        level: "ATTENTION",
        title: `Procedimento recente: ${procedure.name || "não especificado"}`,
        detail: `Realizado há ${days} dia(s) (${procedure.when}). Avaliar intervalo seguro.`,
      });
    }
  });
}

export function buildAlerts(
  s: AnamnesisSections,
  opts: { hasAcceptedConsent?: boolean; consentWaived?: boolean } = {}
): AlertDraft[] {
  const draft: AlertDraft[] = [];

  pushAnswers(draft, "HEALTH", s.health.conditions, HEALTH_QUESTIONS, "ATTENTION");
  pushAnswers(draft, "MED", s.medications.answers, MEDICATION_QUESTIONS, "ATTENTION");
  pushAnswers(draft, "ALLERGY", s.allergies.answers, ALLERGY_QUESTIONS, "ATTENTION");
  pushAnswers(draft, "AESTHETIC", s.aesthetic.answers, AESTHETIC_QUESTIONS, "ATTENTION");
  pushAnswers(draft, "SPECIAL", s.special.answers, SPECIAL_QUESTIONS, "EVALUATION");

  if (s.medications.items.length > 0) {
    draft.push({
      code: "MEDICATION_LIST",
      level: "INFO",
      title: "Medicamentos em uso",
      detail: s.medications.items
        .map((item) => [item.name, item.dosage, item.frequency].filter(Boolean).join(" · "))
        .filter(Boolean)
        .join("; "),
    });
  }

  if (s.allergies.items.length > 0) {
    draft.push({
      code: "ALLERGY_LIST",
      level: "EVALUATION",
      title: "Alergias detalhadas na ficha",
      detail: s.allergies.items
        .map((item) => [item.name, item.type, item.reaction].filter(Boolean).join(" · "))
        .filter(Boolean)
        .join("; "),
    });
  }

  recentProcedure(s, draft);
  bodyAlerts(s.body, draft);

  if (
    opts.hasAcceptedConsent === false &&
    !opts.consentWaived &&
    s.professional.assessment.trim().length > 0
  ) {
    draft.push({
      code: "NO_CONSENT",
      level: "ATTENTION",
      title: "Termo de consentimento pendente",
      detail: "Registre o termo do procedimento ou marque a dispensa antes de concluir.",
    });
  }

  const basics = missingBasics(s);
  if (basics.length > 0) {
    draft.push({
      code: "INCOMPLETE_DATA",
      level: "INFO",
      title: "Ficha com informações incompletas",
      detail: `Faltando: ${basics.join(", ")}.`,
    });
  }

  // Um código por alerta (a tabela tem unique anamnesisId+code).
  const unique = new Map<string, AlertDraft>();
  draft.forEach((alert) => {
    if (!unique.has(alert.code)) unique.set(alert.code, alert);
  });
  return [...unique.values()];
}

export function highestLevel(alerts: Array<{ level: string }>): AlertLevel | null {
  if (alerts.some((a) => a.level === "EVALUATION")) return "EVALUATION";
  if (alerts.some((a) => a.level === "ATTENTION")) return "ATTENTION";
  if (alerts.some((a) => a.level === "INFO")) return "INFO";
  return null;
}

export function alertSummary(alerts: Array<{ level: string; decision?: string | null }>): string {
  const pending = alerts.filter((a) => !a.decision);
  if (pending.length === 0) return "Sem alertas pendentes";
  const evaluation = pending.filter((a) => a.level === "EVALUATION").length;
  if (evaluation > 0) return `${evaluation} alerta(s) para avaliação profissional`;
  return `${pending.length} alerta(s) de atenção`;
}
