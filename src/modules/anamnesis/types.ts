/**
 * Formato das seções da anamnese.
 *
 * Tudo que vem do banco entra por `normalize*`: JSON antigo/parcial nunca pode derrubar a
 * tela nem a impressão. O formulário sempre recebe um objeto completo, com campos vazios.
 */

import {
  AESTHETIC_QUESTIONS,
  ALLERGY_QUESTIONS,
  HEALTH_QUESTIONS,
  MEDICATION_QUESTIONS,
  SPECIAL_QUESTIONS,
} from "./catalog";

export type YesNo = "yes" | "no" | "";

export type Answer = { answer: YesNo; detail: string };
export type AnswerMap = Record<string, Answer>;

export type MedicationItem = { name: string; dosage: string; frequency: string; reason: string };
export type AllergyItem = { name: string; type: string; reaction: string; notes: string };
export type AestheticProcedure = { name: string; when: string; reaction: string; notes: string };

export type Identification = {
  fullName: string;
  cpf: string;
  birthDate: string;
  phone: string;
  whatsapp: string;
  email: string;
  address: string;
  profession: string;
  emergencyContact: string;
  emergencyPhone: string;
  filledAt: string;
};

export type Health = { conditions: AnswerMap; notes: string };
export type Medications = { answers: AnswerMap; items: MedicationItem[]; notes: string };
export type Allergies = { answers: AnswerMap; items: AllergyItem[]; notes: string };
export type Aesthetic = { answers: AnswerMap; procedures: AestheticProcedure[]; notes: string };
export type Habits = { values: Record<string, string>; notes: string };
export type Skin = { type: string; fitzpatrick: string; conditions: string[]; notes: string };
export type Body = {
  applicable: boolean;
  region: string;
  weight: string;
  height: string;
  measures: string;
  flaccidity: string;
  cellulite: string;
  fluidRetention: string;
  varicose: string;
  sensitivity: string;
  surgery: string;
  circulatory: string;
  notes: string;
};
export type Goals = {
  selected: string[];
  primary: string;
  regions: string;
  complaint: string;
  expected: string;
  previous: string;
  expectations: string;
  notes: string;
};
export type Professional = {
  assessment: string;
  clinicalNotes: string;
  recommendedProcedure: string;
  plan: string;
  sessions: string;
  interval: string;
  products: string;
  equipment: string;
  parameters: string;
  recommendations: string;
  preCare: string;
  postCare: string;
  date: string;
  professionalId: string;
  professionalName: string;
};
export type Special = { answers: AnswerMap; notes: string };

export type AnamnesisSections = {
  identification: Identification;
  health: Health;
  medications: Medications;
  allergies: Allergies;
  aesthetic: Aesthetic;
  habits: Habits;
  skin: Skin;
  body: Body;
  goals: Goals;
  professional: Professional;
  special: Special;
};

function str(v: unknown, max = 20000): string {
  return typeof v === "string" ? v.slice(0, max) : "";
}

function bool(v: unknown): boolean {
  return v === true;
}

function obj(v: unknown): Record<string, unknown> {
  return v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {};
}

function list(v: unknown): unknown[] {
  return Array.isArray(v) ? v : [];
}

export function emptyAnswers(keys: string[]): AnswerMap {
  const out: AnswerMap = {};
  keys.forEach((key) => {
    out[key] = { answer: "", detail: "" };
  });
  return out;
}

function normalizeAnswers(raw: unknown, keys: string[]): AnswerMap {
  const source = obj(raw);
  const out: AnswerMap = {};
  keys.forEach((key) => {
    const item = obj(source[key]);
    const answer = item.answer === "yes" || item.answer === "no" ? item.answer : "";
    out[key] = { answer, detail: str(item.detail, 4000) };
  });
  return out;
}

export function normalizeIdentification(raw: unknown): Identification {
  const v = obj(raw);
  return {
    fullName: str(v.fullName, 120),
    cpf: str(v.cpf, 20),
    birthDate: str(v.birthDate, 10),
    phone: str(v.phone, 30),
    whatsapp: str(v.whatsapp, 30),
    email: str(v.email, 120),
    address: str(v.address, 240),
    profession: str(v.profession, 120),
    emergencyContact: str(v.emergencyContact, 120),
    emergencyPhone: str(v.emergencyPhone, 30),
    filledAt: str(v.filledAt, 10),
  };
}

export function normalizeHealth(raw: unknown): Health {
  const v = obj(raw);
  return {
    conditions: normalizeAnswers(v.conditions, HEALTH_QUESTIONS.map((q) => q.key)),
    notes: str(v.notes, 4000),
  };
}

function normalizeMedicationItems(raw: unknown): MedicationItem[] {
  return list(raw)
    .slice(0, 40)
    .map((entry) => {
      const v = obj(entry);
      return {
        name: str(v.name, 120),
        dosage: str(v.dosage, 120),
        frequency: str(v.frequency, 120),
        reason: str(v.reason, 240),
      };
    });
}

export function normalizeMedications(raw: unknown): Medications {
  const v = obj(raw);
  return {
    answers: normalizeAnswers(v.answers, MEDICATION_QUESTIONS.map((q) => q.key)),
    items: normalizeMedicationItems(v.items),
    notes: str(v.notes, 4000),
  };
}

function normalizeAllergyItems(raw: unknown): AllergyItem[] {
  return list(raw)
    .slice(0, 40)
    .map((entry) => {
      const v = obj(entry);
      return {
        name: str(v.name, 120),
        type: str(v.type, 120),
        reaction: str(v.reaction, 240),
        notes: str(v.notes, 500),
      };
    });
}

export function normalizeAllergies(raw: unknown): Allergies {
  const v = obj(raw);
  return {
    answers: normalizeAnswers(v.answers, ALLERGY_QUESTIONS.map((q) => q.key)),
    items: normalizeAllergyItems(v.items),
    notes: str(v.notes, 4000),
  };
}

function normalizeAestheticProcedures(raw: unknown): AestheticProcedure[] {
  return list(raw)
    .slice(0, 40)
    .map((entry) => {
      const v = obj(entry);
      return {
        name: str(v.name, 160),
        when: str(v.when, 10),
        reaction: str(v.reaction, 500),
        notes: str(v.notes, 500),
      };
    });
}

export function normalizeAesthetic(raw: unknown): Aesthetic {
  const v = obj(raw);
  return {
    answers: normalizeAnswers(v.answers, AESTHETIC_QUESTIONS.map((q) => q.key)),
    procedures: normalizeAestheticProcedures(v.procedures),
    notes: str(v.notes, 4000),
  };
}

export function normalizeHabits(raw: unknown): Habits {
  const v = obj(raw);
  const values: Record<string, string> = {};
  Object.entries(obj(v.values)).forEach(([key, value]) => {
    if (typeof value === "string") values[key] = value.slice(0, 120);
  });
  return { values, notes: str(v.notes, 4000) };
}

export function normalizeSkin(raw: unknown): Skin {
  const v = obj(raw);
  return {
    type: str(v.type, 40),
    fitzpatrick: str(v.fitzpatrick, 10),
    conditions: list(v.conditions).filter((c): c is string => typeof c === "string").slice(0, 30),
    notes: str(v.notes, 4000),
  };
}

export function normalizeBody(raw: unknown): Body {
  const v = obj(raw);
  return {
    applicable: bool(v.applicable),
    region: str(v.region, 160),
    weight: str(v.weight, 20),
    height: str(v.height, 20),
    measures: str(v.measures, 500),
    flaccidity: str(v.flaccidity, 40),
    cellulite: str(v.cellulite, 40),
    fluidRetention: str(v.fluidRetention, 40),
    varicose: str(v.varicose, 40),
    sensitivity: str(v.sensitivity, 40),
    surgery: str(v.surgery, 40),
    circulatory: str(v.circulatory, 40),
    notes: str(v.notes, 4000),
  };
}

export function normalizeGoals(raw: unknown): Goals {
  const v = obj(raw);
  return {
    selected: list(v.selected).filter((c): c is string => typeof c === "string").slice(0, 20),
    primary: str(v.primary, 240),
    regions: str(v.regions, 240),
    complaint: str(v.complaint, 1000),
    expected: str(v.expected, 1000),
    previous: str(v.previous, 1000),
    expectations: str(v.expectations, 1000),
    notes: str(v.notes, 2000),
  };
}

export function normalizeProfessional(raw: unknown): Professional {
  const v = obj(raw);
  return {
    assessment: str(v.assessment, 6000),
    clinicalNotes: str(v.clinicalNotes, 6000),
    recommendedProcedure: str(v.recommendedProcedure, 500),
    plan: str(v.plan, 4000),
    sessions: str(v.sessions, 40),
    interval: str(v.interval, 80),
    products: str(v.products, 1000),
    equipment: str(v.equipment, 1000),
    parameters: str(v.parameters, 1000),
    recommendations: str(v.recommendations, 2000),
    preCare: str(v.preCare, 2000),
    postCare: str(v.postCare, 2000),
    date: str(v.date, 10),
    professionalId: str(v.professionalId, 40),
    professionalName: str(v.professionalName, 120),
  };
}

export function normalizeSpecial(raw: unknown): Special {
  const v = obj(raw);
  return {
    answers: normalizeAnswers(v.answers, SPECIAL_QUESTIONS.map((q) => q.key)),
    notes: str(v.notes, 4000),
  };
}

export function normalizeSections(record: {
  identification: unknown;
  health: unknown;
  medications: unknown;
  allergies: unknown;
  aesthetic: unknown;
  habits: unknown;
  skin: unknown;
  body: unknown;
  goals: unknown;
  professional: unknown;
  special: unknown;
}): AnamnesisSections {
  return {
    identification: normalizeIdentification(record.identification),
    health: normalizeHealth(record.health),
    medications: normalizeMedications(record.medications),
    allergies: normalizeAllergies(record.allergies),
    aesthetic: normalizeAesthetic(record.aesthetic),
    habits: normalizeHabits(record.habits),
    skin: normalizeSkin(record.skin),
    body: normalizeBody(record.body),
    goals: normalizeGoals(record.goals),
    professional: normalizeProfessional(record.professional),
    special: normalizeSpecial(record.special),
  };
}

/** Converte uma data ISO (yyyy-mm-dd) para Date, sem deslocar por fuso. */
export function dateOnly(value: string): Date | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const date = new Date(`${value}T12:00:00`);
  return Number.isNaN(date.getTime()) ? null : date;
}

/** Idade calculada a partir de uma data ISO yyyy-mm-dd. */
export function ageFromBirthDate(birthDate: string): number | null {
  const date = dateOnly(birthDate);
  if (!date) return null;
  const today = new Date();
  let age = today.getFullYear() - date.getFullYear();
  const beforeBirthday =
    today.getMonth() < date.getMonth() ||
    (today.getMonth() === date.getMonth() && today.getDate() < date.getDate());
  if (beforeBirthday) age -= 1;
  return age >= 0 && age <= 130 ? age : null;
}
