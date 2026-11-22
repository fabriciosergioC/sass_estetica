import { NextRequest } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { requireSuperAdmin } from "@/lib/auth/guards";
import { handleApiError, jsonOk } from "@/lib/api";
import {
  isOrgAccessOpen,
  trialDays,
  trialEndsAt as trialEnd,
  trialPeriodLabel,
  trialRemainingSeconds,
} from "@/lib/access";

/**
 * Acesso comercial das clínicas — só para o administrador da plataforma.
 *
 * É daqui que sai a liberação depois do teste grátis: `release` transforma a
 * clínica em ACTIVE sem prazo, `block` tranca na mão e `trial` devolve um teste novo
 * (útil para demonstrar de novo). O contato de WhatsApp exibido na tela /bloqueado
 * também é editado por aqui.
 */

const CONTACT_KEY = "platform.contactWhatsapp";

const patchSchema = z
  .object({
    orgId: z.string().min(1).optional(),
    action: z.enum(["release", "block", "trial"]).optional(),
    days: z.coerce.number().int().min(1).max(3650).optional(),
    contactWhatsApp: z.string().trim().max(30).optional(),
  })
  .refine((body) => body.contactWhatsApp !== undefined || (body.orgId && body.action), {
    message: "Informe a clínica e a ação, ou o WhatsApp de contato.",
  });

type OrgAccessRow = {
  id: string;
  name: string;
  slug: string;
  status: string;
  accessStatus: string;
  trialEndsAt: Date | null;
  accessReleasedAt: Date | null;
  createdAt: Date;
  members: number;
};

function toItem(org: OrgAccessRow) {
  return {
    id: org.id,
    name: org.name,
    slug: org.slug,
    status: org.status,
    accessStatus: org.accessStatus,
    trialEndsAt: org.trialEndsAt,
    accessReleasedAt: org.accessReleasedAt,
    createdAt: org.createdAt,
    memberCount: org.members,
    open: isOrgAccessOpen(org),
    trialRemainingSec: trialRemainingSeconds(org),
  };
}

export async function GET() {
  try {
    await requireSuperAdmin();
    const [orgs, contact] = await Promise.all([
      db.organization.findMany({
        orderBy: { createdAt: "desc" },
        take: 100,
        select: {
          id: true,
          name: true,
          slug: true,
          status: true,
          accessStatus: true,
          trialEndsAt: true,
          accessReleasedAt: true,
          createdAt: true,
          _count: { select: { members: true } },
        },
      }),
      db.systemSetting.findUnique({ where: { key: CONTACT_KEY } }),
    ]);

    return jsonOk({
      trialDays: trialDays(),
      trialLabel: trialPeriodLabel(),
      contactWhatsApp: contact?.value ?? "",
      items: orgs.map((o) => toItem({ ...o, members: o._count.members })),
    });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const session = await requireSuperAdmin();
    const body = patchSchema.parse(await req.json().catch(() => ({})));

    // WhatsApp de contato: guarda só dígitos e sinal de + (o link wa.me usa dígitos).
    if (body.contactWhatsApp !== undefined) {
      const value = body.contactWhatsApp.replace(/[^\d+]/g, "");
      await db.systemSetting.upsert({
        where: { key: CONTACT_KEY },
        create: { key: CONTACT_KEY, value },
        update: { value },
      });
      if (!body.orgId || !body.action) {
        return jsonOk({ ok: true, contactWhatsApp: value });
      }
    }

    if (!body.orgId || !body.action) {
      return jsonOk({ error: "Informe a clínica e a ação." }, 400);
    }

    const org = await db.organization.findUnique({
      where: { id: body.orgId },
      select: { id: true, name: true, accessStatus: true },
    });
    if (!org) return jsonOk({ error: "Clínica não encontrada." }, 404);

    const now = new Date();
    const data =
      body.action === "release"
        ? {
            accessStatus: "ACTIVE",
            trialEndsAt: null,
            accessReleasedAt: now,
            accessReleasedById: session.userId,
          }
        : body.action === "block"
          ? {
              accessStatus: "BLOCKED",
              accessReleasedAt: null,
              accessReleasedById: null,
            }
          : {
              accessStatus: "TRIAL",
              trialStartedAt: now,
              trialEndsAt: trialEnd(now, body.days ?? trialDays()),
              accessReleasedAt: null,
              accessReleasedById: null,
            };

    const updated = await db.organization.update({
      where: { id: org.id },
      data,
      select: {
        id: true,
        name: true,
        slug: true,
        status: true,
        accessStatus: true,
        trialEndsAt: true,
        accessReleasedAt: true,
        createdAt: true,
        _count: { select: { members: true } },
      },
    });

    // Mudar quem tem acesso ao sistema é ação administrativa: fica registrada.
    await db.auditLog.create({
      data: {
        orgId: org.id,
        userId: session.userId,
        action: `org.access.${body.action}`,
        entity: "Organization",
        entityId: org.id,
        before: JSON.stringify({ accessStatus: org.accessStatus }),
        after: JSON.stringify(data),
      },
    });

    return jsonOk({
      item: toItem({ ...updated, members: updated._count.members }),
    });
  } catch (err) {
    return handleApiError(err);
  }
}
