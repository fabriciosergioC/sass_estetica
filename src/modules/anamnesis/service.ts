import type { Prisma } from "@prisma/client";
import { db, type PrismaClientOrTx } from "@/lib/db";
import { HttpError } from "@/lib/auth/guards";
import { buildAlerts } from "./alerts";
import { normalizeSections, type AnamnesisSections } from "./types";

export const ANAMNESIS_STATUSES = [
  "NOT_STARTED",
  "IN_PROGRESS",
  "PENDING_REVIEW",
  "PENDING_SIGNATURE",
  "COMPLETE",
  "NEEDS_REVIEW",
] as const;

export type AnamnesisStatus = (typeof ANAMNESIS_STATUSES)[number];

export const anamnesisInclude = {
  customer: {
    select: {
      id: true,
      name: true,
      phone: true,
      birthday: true,
      cpf: true,
      email: true,
      address: true,
      profession: true,
      emergencyContact: true,
      emergencyPhone: true,
    },
  },
  professionalBarber: { select: { id: true, name: true } },
  appointment: {
    select: {
      id: true,
      startAt: true,
      status: true,
      service: { select: { id: true, name: true } },
      barber: { select: { id: true, name: true } },
    },
  },
  photos: {
    select: {
      id: true,
      kind: true,
      mimeType: true,
      fileName: true,
      sizeBytes: true,
      takenAt: true,
      procedure: true,
      notes: true,
      compareLabel: true,
      includeInReport: true,
      createdAt: true,
    },
    orderBy: { createdAt: "asc" },
  },
  consents: {
    orderBy: { createdAt: "desc" },
    select: {
      id: true,
      serviceId: true,
      kind: true,
      procedureName: true,
      termVersion: true,
      termText: true,
      accepted: true,
      acceptedAt: true,
      customerName: true,
      customerCpf: true,
      professionalName: true,
      signatureData: true,
      acceptedByUserId: true,
      createdAt: true,
    },
  },
  alerts: {
    orderBy: [{ createdAt: "asc" }],
  },
  evolutions: {
    orderBy: { date: "desc" },
  },
  versions: {
    select: { id: true, version: true, status: true, createdAt: true, completedAt: true },
    orderBy: { version: "desc" },
  },
  parent: {
    select: { id: true, version: true, status: true, completedAt: true },
  },
} satisfies Prisma.AnamnesisInclude;

export type AnamnesisRecord = Prisma.AnamnesisGetPayload<{ include: typeof anamnesisInclude }>;

export function sectionsOf(record: AnamnesisRecord | Prisma.AnamnesisGetPayload<object>): AnamnesisSections {
  return normalizeSections(record);
}

/**
 * Busca a ficha garantindo o tenant. Nunca aceita id sem orgId — é a barreira que impede
 * abrir ficha de outra clínica por URL.
 */
export async function findAnamnesis(orgId: string, id: string): Promise<AnamnesisRecord> {
  const record = await db.anamnesis.findFirst({
    where: { id, orgId },
    include: anamnesisInclude,
  });
  if (!record) throw new HttpError(404, "Anamnese não encontrada.");
  return record;
}

export async function hasAcceptedProcedureConsent(orgId: string, anamnesisId: string, client: PrismaClientOrTx = db) {
  const count = await client.anamnesisConsent.count({
    where: { orgId, anamnesisId, kind: "PROCEDURE", accepted: true },
  });
  return count > 0;
}

/**
 * Recalcula os alertas a partir dos dados salvos.
 *
 * Alertas já decididos pelo profissional nunca são apagados (viram histórico da decisão).
 * Os que deixaram de existir e nunca foram tratados são removidos para a ficha não acumular
 * aviso de pergunta que foi corrigida.
 */
export async function rebuildAlerts(
  client: PrismaClientOrTx,
  input: {
    orgId: string;
    anamnesisId: string;
    customerId: string;
    sections: AnamnesisSections;
    consentWaived: boolean;
  }
) {
  const hasConsent = await hasAcceptedProcedureConsent(input.orgId, input.anamnesisId, client);
  const drafts = buildAlerts(input.sections, {
    hasAcceptedConsent: hasConsent,
    consentWaived: input.consentWaived,
  });

  for (const draft of drafts) {
    await client.anamnesisAlert.upsert({
      where: { anamnesisId_code: { anamnesisId: input.anamnesisId, code: draft.code } },
      create: {
        orgId: input.orgId,
        anamnesisId: input.anamnesisId,
        customerId: input.customerId,
        code: draft.code,
        level: draft.level,
        title: draft.title,
        detail: draft.detail,
      },
      update: { level: draft.level, title: draft.title, detail: draft.detail },
    });
  }

  const codes = drafts.map((d) => d.code);
  await client.anamnesisAlert.deleteMany({
    where: {
      orgId: input.orgId,
      anamnesisId: input.anamnesisId,
      decision: null,
      ...(codes.length > 0 ? { code: { notIn: codes } } : {}),
    },
  });

  return client.anamnesisAlert.findMany({
    where: { orgId: input.orgId, anamnesisId: input.anamnesisId },
    orderBy: { createdAt: "asc" },
  });
}

/** Dados completos para a tela/edição/impressão (sem os binários das fotos). */
export function toDetailsDTO(record: AnamnesisRecord) {
  const sections = sectionsOf(record);
  return {
    id: record.id,
    status: record.status,
    version: record.version,
    parentId: record.parentId,
    appointmentId: record.appointmentId,
    professionalId: record.professionalId,
    consentWaived: record.consentWaived,
    reviewDueAt: record.reviewDueAt,
    filledAt: record.filledAt,
    completedAt: record.completedAt,
    createdAt: record.createdAt,
    updatedAt: record.updatedAt,
    customer: record.customer,
    professionalBarber: record.professionalBarber,
    appointment: record.appointment,
    photos: record.photos,
    consents: record.consents,
    alerts: record.alerts,
    evolutions: record.evolutions,
    versions: record.versions,
    parent: record.parent,
    sections,
  };
}

/** Versão enxuta para a listagem (a recepção só vê isto). */
export function toSummaryDTO(record: {
  id: string;
  status: string;
  version: number;
  customerId: string;
  completedAt: Date | null;
  filledAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
  customer: { name: string; phone: string };
  professionalBarber: { name: string } | null;
  alerts: Array<{ level: string; decision: string | null }>;
  _count?: { alerts: number };
}) {
  return {
    id: record.id,
    status: record.status,
    version: record.version,
    customerId: record.customerId,
    customerName: record.customer.name,
    customerPhone: record.customer.phone,
    professionalName: record.professionalBarber?.name ?? null,
    completedAt: record.completedAt,
    filledAt: record.filledAt,
    createdAt: record.createdAt,
    updatedAt: record.updatedAt,
    pendingAlerts: record.alerts?.filter((a) => !a.decision).length ?? 0,
    hasEvaluationAlert: record.alerts?.some((a) => !a.decision && a.level === "EVALUATION") ?? false,
  };
}

/**
 * Sincroniza os dados cadastrais complementares da etapa de identificação com o Customer.
 * Nunca sobrescreve um campo já preenchido por valor vazio, e telefone/nome continuam sendo
 * geridos pelo cadastro do cliente (evita conflito de número único).
 */
export async function syncCustomerIdentification(
  client: PrismaClientOrTx,
  orgId: string,
  customerId: string,
  identification: AnamnesisSections["identification"]
) {
  const data: Prisma.CustomerUpdateManyMutationInput = {};
  if (identification.cpf.trim()) data.cpf = identification.cpf.trim();
  if (identification.email.trim()) data.email = identification.email.trim();
  if (identification.address.trim()) data.address = identification.address.trim();
  if (identification.profession.trim()) data.profession = identification.profession.trim();
  if (identification.emergencyContact.trim()) data.emergencyContact = identification.emergencyContact.trim();
  if (identification.emergencyPhone.trim()) data.emergencyPhone = identification.emergencyPhone.trim();
  if (identification.birthDate) data.birthday = new Date(`${identification.birthDate}T12:00:00`);

  if (Object.keys(data).length === 0) return;
  await client.customer.updateMany({ where: { id: customerId, orgId }, data });
}

/** Texto do termo com o procedimento e a clínica já preenchidos (versão preservada). */
export function buildTermText(input: {
  orgName: string;
  procedureName: string;
  professionalName?: string | null;
  customerName?: string | null;
}) {
  const procedure = input.procedureName.trim() || "procedimento estético";
  const professional = input.professionalName?.trim() || "profissional responsável";
  const customer = input.customerName?.trim() || "cliente";
  return [
    `TERMO DE CONSENTIMENTO — ${procedure.toUpperCase()}`,
    `Clínica: ${input.orgName}`,
    "",
    "1. DESCRIÇÃO DO PROCEDIMENTO",
    `O procedimento de ${procedure} será realizado por ${professional} em ${customer}, conforme avaliação profissional registrada nesta ficha.`,
    "",
    "2. OBJETIVO E BENEFÍCIOS ESPERADOS",
    "O objetivo é atender à queixa estética relatada, com melhora gradual e variável conforme as características individuais da pele e do organismo. Não há garantia de resultado específico.",
    "",
    "3. LIMITAÇÕES",
    "Os resultados podem variar conforme fototipo, idade, condições de saúde, adesão aos cuidados e resposta individual. Pode ser necessária mais de uma sessão.",
    "",
    "4. POSSÍVEIS RISCOS E EFEITOS ADVERSOS",
    "Vermelhidão, inchaço, sensibilidade, hematomas, manchas temporárias, descamação, queimação ou reações alérgicas. Complicações mais graves são raras, mas podem ocorrer e exigir avaliação médica.",
    "",
    "5. CUIDADOS ANTERIORES E POSTERIORES",
    "Seguir as orientações pré e pós-procedimento fornecidas pela clínica, incluindo fotoproteção, hidratação, evitar exposição solar e outros cuidados específicos do procedimento.",
    "",
    "6. ORIENTAÇÕES E DÚVIDAS",
    "Declaro que recebi as orientações sobre o procedimento, tive a oportunidade de esclarecer dúvidas e compreendi as limitações e os riscos descritos.",
    "",
    "7. VERACIDADE DAS INFORMAÇÕES",
    "Declaro que as informações de saúde, medicamentos, alergias e condições especiais registradas nesta anamnese são verdadeiras e completas.",
    "",
    "8. CONSENTIMENTO",
    "Autorizo a realização do procedimento descrito, ciente de que este documento registra aceite eletrônico e assinatura em tela. Não se trata de certificação digital ICP-Brasil.",
    "",
    "Versão do termo: 1.0",
  ].join("\n");
}

/**
 * Trilha de auditoria: registra QUEM fez o quê, nunca o conteúdo clínico.
 * Antes/depois ficam só com status/versão para não espalhar dado de saúde pelos logs.
 */
export async function auditAnamnesis(
  client: PrismaClientOrTx,
  input: {
    orgId: string;
    userId?: string | null;
    action: string;
    anamnesisId: string;
    meta?: Record<string, unknown>;
  }
) {
  await client.auditLog.create({
    data: {
      orgId: input.orgId,
      userId: input.userId ?? null,
      action: input.action,
      entity: "anamnesis",
      entityId: input.anamnesisId,
      after: input.meta ? JSON.stringify(input.meta) : null,
    },
  });
}

export function clientIp(req: Request): string | null {
  const forwarded = req.headers.get("x-forwarded-for");
  if (forwarded) return forwarded.split(",")[0]?.trim().slice(0, 60) ?? null;
  return req.headers.get("x-real-ip")?.slice(0, 60) ?? null;
}
