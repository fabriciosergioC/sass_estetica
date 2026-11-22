import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { Sidebar } from "@/components/sidebar";
import { Toaster } from "@/components/toast";
import { AppLayoutShell } from "./app-layout-shell";
import { isOrgAccessOpen, isOrgOnTrial } from "@/lib/access";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const session = await getSession();
  if (!session) redirect("/login");
  if (!session.activeOrgId) redirect("/login");

  // O papel dentro do JWT é o retrato do login e vale 7 dias. Se um administrador mudou o
  // nível de acesso depois, o menu precisa refletir o banco agora — por isso a consulta.
  const [member, org, contact, user] = await Promise.all([
    db.organizationMember.findUnique({
      where: { orgId_userId: { orgId: session.activeOrgId, userId: session.userId } },
      select: { role: true, status: true },
    }),
    db.organization.findUnique({
      where: { id: session.activeOrgId },
      select: { name: true, status: true, accessStatus: true, trialEndsAt: true },
    }),
    // Número comercial dos botões "Contratar agora" (o padrão fica em src/lib/access.ts).
    db.systemSetting.findUnique({
      where: { key: "platform.contactWhatsapp" },
      select: { value: true },
    }),
    // Quando o administrador define outra senha, o cookie antigo da pessoa deixa de valer.
    db.user.findUnique({
      where: { id: session.userId },
      select: { tokenVersion: true },
    }),
  ]);

  if (!user || user.tokenVersion !== session.tokenVersion) redirect("/login");

  // Vínculo removido/desativado tira a pessoa do painel. Administrador da plataforma pode
  // estar numa empresa sem vínculo nenhum e continua entrando como ADMIN.
  if ((!member || member.status !== "ACTIVE") && !session.isSuperAdmin) redirect("/login");
  if (!org) redirect("/login");

  // Teste grátis vencido (ou clínica bloqueada) fecha o painel inteiro. O
  // administrador da plataforma passa para poder liberar a clínica.
  if (!session.isSuperAdmin && !isOrgAccessOpen(org)) redirect("/bloqueado");

  const role = member?.status === "ACTIVE" ? member.role : "ADMIN";

  const orgName = session.cachedOrgName ?? org.name;
  const trialEndsAt = isOrgOnTrial(org) ? (org.trialEndsAt?.toISOString() ?? null) : null;

  return (
    <div className="min-h-dvh">
      <Sidebar
        user={{
          name: session.name,
          email: session.email,
          role: role as never,
          orgName: orgName,
          activeOrgId: session.activeOrgId,
          isSuperAdmin: session.isSuperAdmin,
        }}
      />
      <AppLayoutShell
        trialEndsAt={trialEndsAt}
        contactWhatsApp={contact?.value ?? null}
        orgName={orgName}
      >
        {children}
      </AppLayoutShell>
      <Toaster />
    </div>
  );
}
