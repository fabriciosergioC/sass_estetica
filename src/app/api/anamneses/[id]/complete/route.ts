import { NextRequest } from "next/server";
import { db } from "@/lib/db";
import { jsonOk, handleApiError } from "@/lib/api";
import { requirePermission } from "@/lib/auth/guards";
import { missingForCompletion } from "@/modules/anamnesis/alerts";
import {
  auditAnamnesis,
  findAnamnesis,
  hasAcceptedProcedureConsent,
  rebuildAlerts,
  sectionsOf,
} from "@/modules/anamnesis/service";

/**
 * Conclui a ficha.
 *
 * - Falta dado obrigatório (menos a avaliação) → 400 com a lista.
 * - Avaliação profissional vazia → fica PENDING_REVIEW (o cliente pode ter preenchido antes).
 * - Avaliação ok, sem termo assinado e sem dispensa → PENDING_SIGNATURE.
 * - Caso contrário → COMPLETE (a partir daqui a ficha não é mais editada; vira histórico).
 */
export async function POST(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { orgId, session } = await requirePermission("anamnesis:write");
    const { id } = await params;
    const existing = await findAnamnesis(orgId, id);

    if (existing.status === "COMPLETE") {
      return jsonOk({ error: "Esta ficha já está concluída.", status: existing.status }, 409);
    }

    const sections = sectionsOf(existing);
    const missing = missingForCompletion(sections);
    const otherMissing = missing.filter((item) => item !== "Avaliação profissional");
    if (otherMissing.length > 0) {
      return jsonOk(
        {
          error: `Complete antes de finalizar: ${otherMissing.join(", ")}.`,
          missing: otherMissing,
        },
        400
      );
    }

    const hasAssessment = sections.professional.assessment.trim().length > 0;
    const hasConsent = await hasAcceptedProcedureConsent(orgId, existing.id);
    const status = !hasAssessment
      ? "PENDING_REVIEW"
      : !hasConsent && !existing.consentWaived
        ? "PENDING_SIGNATURE"
        : "COMPLETE";

    await db.$transaction(async (tx) => {
      await tx.anamnesis.update({
        where: { id: existing.id },
        data: {
          status,
          filledAt: existing.filledAt ?? new Date(),
          completedAt: status === "COMPLETE" ? new Date() : null,
          updatedById: session.userId,
        },
      });
      await rebuildAlerts(tx, {
        orgId,
        anamnesisId: existing.id,
        customerId: existing.customerId,
        sections,
        consentWaived: existing.consentWaived,
      });
      await auditAnamnesis(tx, {
        orgId,
        userId: session.userId,
        action: "anamnesis.complete",
        anamnesisId: existing.id,
        meta: { status, version: existing.version },
      });
    });

    return jsonOk({ status });
  } catch (err) {
    return handleApiError(err);
  }
}
