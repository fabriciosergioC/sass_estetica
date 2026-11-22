import { NextRequest } from "next/server";
import type { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { jsonOk, handleApiError } from "@/lib/api";
import { requirePermission } from "@/lib/auth/guards";
import { auditAnamnesis, findAnamnesis, rebuildAlerts, sectionsOf } from "@/modules/anamnesis/service";

/**
 * Nova versão de uma ficha (obrigatório para atualizar ficha COMPLETE).
 * Copia as seções para um rascunho novo e mantém a versão anterior intacta no histórico.
 */
export async function POST(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { orgId, session } = await requirePermission("anamnesis:write");
    const { id } = await params;
    const existing = await findAnamnesis(orgId, id);
    const sections = sectionsOf(existing);
    const json = (value: unknown) => value as Prisma.InputJsonValue;

    const created = await db.$transaction(async (tx) => {
      const revision = await tx.anamnesis.create({
        data: {
          orgId,
          customerId: existing.customerId,
          professionalId: existing.professionalId,
          createdById: session.userId,
          updatedById: session.userId,
          parentId: existing.id,
          version: existing.version + 1,
          status: "NEEDS_REVIEW",
          consentWaived: existing.consentWaived,
          identification: json(sections.identification),
          health: json(sections.health),
          medications: json(sections.medications),
          allergies: json(sections.allergies),
          aesthetic: json(sections.aesthetic),
          habits: json(sections.habits),
          skin: json(sections.skin),
          body: json(sections.body),
          goals: json(sections.goals),
          professional: json(sections.professional),
          special: json(sections.special),
          filledAt: new Date(),
        },
      });
      await auditAnamnesis(tx, {
        orgId,
        userId: session.userId,
        action: "anamnesis.revision",
        anamnesisId: revision.id,
        meta: { parentId: existing.id, version: revision.version },
      });
      // A versão nova nasce com os mesmos dados clínicos, então os alertas precisam ser
      // recalculados agora — sem isso a ficha em revisão abriria como se não houvesse alerta.
      await rebuildAlerts(tx, {
        orgId,
        anamnesisId: revision.id,
        customerId: existing.customerId,
        sections,
        consentWaived: existing.consentWaived,
      });
      return revision;
    });

    return jsonOk({ id: created.id }, 201);
  } catch (err) {
    return handleApiError(err);
  }
}
