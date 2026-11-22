import { NextRequest } from "next/server";
import { z } from "zod";
import type { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { jsonOk, handleApiError } from "@/lib/api";
import { requirePermission } from "@/lib/auth/guards";
import {
  auditAnamnesis,
  findAnamnesis,
  rebuildAlerts,
  sectionsOf,
  syncCustomerIdentification,
  toDetailsDTO,
} from "@/modules/anamnesis/service";
import { normalizeSections } from "@/modules/anamnesis/types";

const patchSchema = z.object({
  identification: z.unknown().optional(),
  health: z.unknown().optional(),
  medications: z.unknown().optional(),
  allergies: z.unknown().optional(),
  aesthetic: z.unknown().optional(),
  habits: z.unknown().optional(),
  skin: z.unknown().optional(),
  body: z.unknown().optional(),
  goals: z.unknown().optional(),
  professional: z.unknown().optional(),
  special: z.unknown().optional(),
  consentWaived: z.boolean().optional(),
  professionalId: z.string().max(40).nullable().optional(),
  appointmentId: z.string().max(40).nullable().optional(),
  reviewDueAt: z.string().nullable().optional(),
});

export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { orgId } = await requirePermission("anamnesis:clinical");
    const { id } = await params;
    const record = await findAnamnesis(orgId, id);
    return jsonOk({ anamnesis: toDetailsDTO(record) });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { orgId, session } = await requirePermission("anamnesis:write");
    const { id } = await params;
    const body = patchSchema.parse(await req.json().catch(() => ({})));

    const existing = await findAnamnesis(orgId, id);
    if (existing.status === "COMPLETE") {
      return jsonOk(
        { error: "Esta ficha está concluída e preservada no histórico. Crie uma nova versão para atualizar." },
        409
      );
    }

    const current = sectionsOf(existing);
    const merged = normalizeSections({
      identification: body.identification ?? current.identification,
      health: body.health ?? current.health,
      medications: body.medications ?? current.medications,
      allergies: body.allergies ?? current.allergies,
      aesthetic: body.aesthetic ?? current.aesthetic,
      habits: body.habits ?? current.habits,
      skin: body.skin ?? current.skin,
      body: body.body ?? current.body,
      goals: body.goals ?? current.goals,
      professional: body.professional ?? current.professional,
      special: body.special ?? current.special,
    });

    // Trava de tamanho: o formulário é texto, não depósito de arquivo (foto tem rota própria).
    if (JSON.stringify(merged).length > 250_000) {
      return jsonOk({ error: "A ficha ficou grande demais. Reduza os textos e tente novamente." }, 413);
    }

    let professionalId = existing.professionalId;
    if (body.professionalId !== undefined) {
      if (!body.professionalId) {
        professionalId = null;
      } else {
        const barber = await db.barber.findFirst({
          where: { id: body.professionalId, orgId },
          select: { id: true },
        });
        if (!barber) return jsonOk({ error: "Profissional não encontrado nesta clínica." }, 404);
        professionalId = barber.id;
      }
    }

    let appointmentId = existing.appointmentId;
    if (body.appointmentId !== undefined) {
      if (!body.appointmentId) {
        appointmentId = null;
      } else {
        const appointment = await db.appointment.findFirst({
          where: { id: body.appointmentId, orgId, customerId: existing.customerId },
          select: { id: true },
        });
        if (!appointment) return jsonOk({ error: "Agendamento não encontrado para este cliente." }, 404);
        appointmentId = appointment.id;
      }
    }

    const reviewDueAt =
      body.reviewDueAt === undefined
        ? existing.reviewDueAt
        : body.reviewDueAt
          ? new Date(`${body.reviewDueAt}T12:00:00`)
          : null;
    const consentWaived = body.consentWaived ?? existing.consentWaived;

    const status = existing.status === "NOT_STARTED" ? "IN_PROGRESS" : existing.status;
    const json = (value: unknown) => value as Prisma.InputJsonValue;

    await db.$transaction(async (tx) => {
      await tx.anamnesis.update({
        where: { id: existing.id },
        data: {
          identification: json(merged.identification),
          health: json(merged.health),
          medications: json(merged.medications),
          allergies: json(merged.allergies),
          aesthetic: json(merged.aesthetic),
          habits: json(merged.habits),
          skin: json(merged.skin),
          body: json(merged.body),
          goals: json(merged.goals),
          professional: json(merged.professional),
          special: json(merged.special),
          status,
          professionalId,
          appointmentId,
          consentWaived,
          reviewDueAt,
          filledAt: existing.filledAt ?? new Date(),
          updatedById: session.userId,
        },
      });

      await syncCustomerIdentification(tx, orgId, existing.customerId, merged.identification);
      await rebuildAlerts(tx, {
        orgId,
        anamnesisId: existing.id,
        customerId: existing.customerId,
        sections: merged,
        consentWaived,
      });
      await auditAnamnesis(tx, {
        orgId,
        userId: session.userId,
        action: "anamnesis.update",
        anamnesisId: existing.id,
        meta: { status, version: existing.version },
      });
    });

    const updated = await findAnamnesis(orgId, id);
    return jsonOk({ anamnesis: toDetailsDTO(updated) });
  } catch (err) {
    return handleApiError(err);
  }
}
