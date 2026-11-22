import { NextRequest } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { jsonOk, handleApiError } from "@/lib/api";
import { requirePermission } from "@/lib/auth/guards";
import {
  auditAnamnesis,
  buildTermText,
  clientIp,
  findAnamnesis,
  rebuildAlerts,
  sectionsOf,
} from "@/modules/anamnesis/service";

const SIGNATURE = /^data:image\/(?:png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/;

const consentSchema = z.object({
  kind: z.enum(["PROCEDURE", "PHOTO_DOCUMENTATION", "PHOTO_PUBLICITY"]).default("PROCEDURE"),
  serviceId: z.string().max(40).optional().nullable(),
  procedureName: z.string().trim().min(2, "Informe o procedimento").max(160),
  accepted: z.boolean(),
  customerName: z.string().trim().min(2, "Informe o nome de quem assina").max(120),
  customerCpf: z.string().max(20).optional(),
  professionalName: z.string().max(120).optional(),
  signatureData: z.string().max(900_000).optional().nullable(),
});

function photoTermText(kind: "PHOTO_DOCUMENTATION" | "PHOTO_PUBLICITY", orgName: string, customer: string) {
  if (kind === "PHOTO_DOCUMENTATION") {
    return [
      "AUTORIZAÇÃO PARA REGISTRO FOTOGRÁFICO — DOCUMENTAÇÃO CLÍNICA",
      `Clínica: ${orgName}`,
      "",
      `Eu, ${customer}, autorizo o registro fotográfico do meu rosto/corpo para fins exclusivos de documentação, acompanhamento da evolução e comparação antes/depois dentro desta clínica.`,
      "As imagens terão acesso restrito à equipe autorizada, armazenamento seguro e não serão divulgadas publicamente sem uma autorização específica e separada.",
      "Esta autorização pode ser revogada a qualquer momento, sem prejuízo ao atendimento.",
      "",
      "Versão do termo: 1.0",
    ].join("\n");
  }
  return [
    "AUTORIZAÇÃO DE USO DE IMAGEM — DIVULGAÇÃO",
    `Clínica: ${orgName}`,
    "",
    `Eu, ${customer}, autorizo o uso das minhas imagens (antes/depois e registros de acompanhamento) para divulgação desta clínica em redes sociais, site, materiais impressos e publicidade.`,
    "Esta autorização é opcional e não é condição para a realização do tratamento. Posso recusar ou revogar a qualquer momento, sem prejuízo ao atendimento.",
    "",
    "Versão do termo: 1.0",
  ].join("\n");
}

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { orgId, session } = await requirePermission("anamnesis:write");
    const { id } = await params;
    const existing = await findAnamnesis(orgId, id);
    if (existing.status === "COMPLETE") {
      return jsonOk({ error: "Ficha concluída: registre uma nova versão para novos termos." }, 409);
    }

    const body = consentSchema.parse(await req.json().catch(() => ({})));

    if (body.kind === "PROCEDURE" && !body.accepted) {
      return jsonOk({ error: "O termo do procedimento precisa do aceite do cliente." }, 400);
    }
    if (body.signatureData && !SIGNATURE.test(body.signatureData)) {
      return jsonOk({ error: "Assinatura inválida. Desenhe novamente ou use o aceite eletrônico." }, 400);
    }

    if (body.serviceId) {
      const service = await db.service.findFirst({
        where: { id: body.serviceId, orgId },
        select: { id: true },
      });
      if (!service) return jsonOk({ error: "Procedimento não encontrado nesta clínica." }, 404);
    }

    const org = await db.organization.findUnique({ where: { id: orgId }, select: { name: true } });
    const orgName = org?.name ?? "Clínica";

    const sections = sectionsOf(existing);
    const termText =
      body.kind === "PROCEDURE"
        ? buildTermText({
            orgName,
            procedureName: body.procedureName,
            professionalName: body.professionalName,
            customerName: body.customerName,
          })
        : photoTermText(body.kind, orgName, body.customerName);

    const consent = await db.$transaction(async (tx) => {
      const created = await tx.anamnesisConsent.create({
        data: {
          orgId,
          anamnesisId: existing.id,
          customerId: existing.customerId,
          serviceId: body.serviceId ?? null,
          kind: body.kind,
          procedureName: body.procedureName,
          termVersion: "1.0",
          termText,
          accepted: body.accepted,
          acceptedAt: body.accepted ? new Date() : null,
          customerName: body.customerName,
          customerCpf: body.customerCpf,
          professionalName: body.professionalName ?? sections.professional.professionalName ?? null,
          signatureData: body.signatureData ?? null,
          acceptedByUserId: session.userId,
          ip: clientIp(req),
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
        action: "anamnesis.consent",
        anamnesisId: existing.id,
        meta: { consentId: created.id, kind: created.kind, accepted: created.accepted },
      });
      return created;
    });

    return jsonOk({ consent }, 201);
  } catch (err) {
    return handleApiError(err);
  }
}
