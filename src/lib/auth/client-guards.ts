import { getClientSession, type ClientSessionPayload } from "./client-session";
import { HttpError } from "./guards";
import { isOrgAccessOpen } from "@/lib/access";

/**
 * Exige sessão de CLIENTE no portal. O cookie é outro — nunca a sessão de gestão.
 * Também garante que o cliente e a org ainda existam (auto-cadastro pode ser
 * removido a qualquer momento pelo dono da barbearia).
 */
export async function requireCliente(): Promise<{ session: ClientSessionPayload; orgId: string }> {
  const session = await getClientSession();
  if (!session) throw new HttpError(401, "Sessão expirada. Entre novamente.");
  return { session, orgId: session.orgId };
}

export async function requireClienteOrg(): Promise<{ session: ClientSessionPayload; orgId: string }> {
  const { db } = await import("@/lib/db");
  const { session, orgId } = await requireCliente();
  const org = await db.organization.findUnique({
    where: { id: orgId },
    select: { id: true, status: true, accessStatus: true, trialEndsAt: true },
  });
  // Portal do cliente também fecha quando a clínica está sem contrato: ela não pode
  // receber agendamentos novos que o painel bloqueado não teria como atender.
  if (!org || !isOrgAccessOpen(org)) throw new HttpError(403, "Clínica indisponível.");
  return { session, orgId: session.orgId };
}
