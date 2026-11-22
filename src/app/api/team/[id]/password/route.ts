import { NextRequest } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { requirePermission } from "@/lib/auth/guards";
import { hashPassword } from "@/lib/auth/password";
import { handleApiError, jsonOk } from "@/lib/api";

/**
 * Administrador da clínica define uma nova senha para alguém da equipe.
 *
 * É o único caminho para trocar a senha de outra pessoa; a pessoa é desconectada das
 * sessões abertas (`tokenVersion` muda) e entra de novo com a senha nova. A senha em si
 * nunca vai para o log de auditoria.
 */

const schema = z.object({
  password: z.string().min(8, "A senha precisa ter ao menos 8 caracteres").max(72),
});

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { orgId, role, session } = await requirePermission("org:manage");
    if (role !== "ADMIN") {
      return jsonOk({ error: "Apenas o administrador pode alterar senhas." }, 403);
    }

    const { id } = await params;
    const body = schema.parse(await req.json().catch(() => ({})));

    const member = await db.organizationMember.findFirst({
      where: { id, orgId },
      include: { user: { select: { id: true, email: true, isSuperAdmin: true } } },
    });
    if (!member) return jsonOk({ error: "Usuário não encontrado nesta clínica." }, 404);

    if (member.user.isSuperAdmin) {
      return jsonOk(
        { error: "A senha do administrador da plataforma não é alterada por aqui." },
        409
      );
    }
    if (member.userId === session.userId) {
      return jsonOk({ error: "Você não pode alterar a sua própria senha por esta tela." }, 409);
    }

    const passwordHash = await hashPassword(body.password);
    await db.user.update({
      where: { id: member.userId },
      data: { passwordHash, tokenVersion: { increment: 1 } },
    });

    try {
      await db.auditLog.create({
        data: {
          orgId,
          userId: session.userId,
          action: "team.password",
          entity: "organization_member",
          entityId: member.id,
          after: JSON.stringify({ email: member.user.email }),
        },
      });
    } catch (err) {
      console.error("[team] não foi possível auditar a troca de senha", err);
    }

    return jsonOk({ ok: true });
  } catch (err) {
    return handleApiError(err);
  }
}
