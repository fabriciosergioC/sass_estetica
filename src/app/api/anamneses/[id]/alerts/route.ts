import { NextRequest } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { jsonOk, handleApiError } from "@/lib/api";
import { requirePermission } from "@/lib/auth/guards";
import { auditAnamnesis, findAnamnesis } from "@/modules/anamnesis/service";

const decisionSchema = z.object({
  code: z.string().min(1),
  decision: z.enum(["RELEASED", "ADAPTED", "REQUESTED_INFO", "SUSPENDED"]),
  justification: z.string().trim().max(2000).optional(),
  responsibleName: z.string().trim().max(120).optional(),
});

/** Registra a decisão do profissional sobre um alerta (não altera o alerta original). */
export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { orgId, session } = await requirePermission("anamnesis:write");
    const { id } = await params;
    const existing = await findAnamnesis(orgId, id);
    if (existing.status === "COMPLETE") {
      return jsonOk({ error: "Ficha concluída: registre uma nova versão para alterar decisões." }, 409);
    }

    const body = decisionSchema.parse(await req.json().catch(() => ({})));
    if (["SUSPENDED", "ADAPTED", "REQUESTED_INFO"].includes(body.decision) && !body.justification) {
      return jsonOk({ error: "Explique a decisão no campo de justificativa." }, 400);
    }

    const alert = await db.anamnesisAlert.findFirst({
      where: { orgId, anamnesisId: id, code: body.code },
      select: { id: true },
    });
    if (!alert) return jsonOk({ error: "Alerta não encontrado." }, 404);

    const updated = await db.$transaction(async (tx) => {
      const row = await tx.anamnesisAlert.update({
        where: { id: alert.id },
        data: {
          decision: body.decision,
          justification: body.justification ?? null,
          responsibleUserId: session.userId,
          responsibleName: body.responsibleName ?? session.name,
          resolvedAt: new Date(),
        },
      });
      await auditAnamnesis(tx, {
        orgId,
        userId: session.userId,
        action: "anamnesis.alert.decision",
        anamnesisId: id,
        meta: { code: body.code, decision: body.decision },
      });
      return row;
    });

    return jsonOk({ alert: updated });
  } catch (err) {
    return handleApiError(err);
  }
}
