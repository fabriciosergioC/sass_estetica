import { redirect } from "next/navigation";
import Link from "next/link";
import { getSession } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { isOrgAccessOpen, trialPeriodLabel } from "@/lib/access";
import { Badge, Card } from "@/components/ui";
import { BlockedLogout } from "./actions";

export const dynamic = "force-dynamic";

/**
 * Tela exibida quando o teste gratuito da clínica termina.
 *
 * Fica FORA de `/app` de propósito: o layout do painel manda para cá, e se esta página
 * morasse dentro dele entraria em loop de redirecionamento.
 */
export default async function BlockedPage() {
  const session = await getSession();
  if (!session) redirect("/login");
  if (!session.activeOrgId) redirect("/login");

  const org = await db.organization.findUnique({
    where: { id: session.activeOrgId },
    select: {
      name: true,
      status: true,
      accessStatus: true,
      trialEndsAt: true,
      accessReleasedAt: true,
    },
  });
  if (!org) redirect("/login");

  // Administrador da plataforma tem passe livre (é ele quem libera a clínica).
  if (session.isSuperAdmin) redirect("/app");

  // Liberada (ou com teste ainda correndo) não tem o que fazer aqui: volta para o painel.
  if (isOrgAccessOpen(org)) redirect("/app");

  const contact = await db.systemSetting.findUnique({
    where: { key: "platform.contactWhatsapp" },
  });
  const contactDigits = (contact?.value ?? "").replace(/\D/g, "");
  const whatsappLink = contactDigits
    ? `https://wa.me/${contactDigits}?text=${encodeURIComponent(
        `Olá! Quero contratar o sistema para a clínica ${org.name}.`
      )}`
    : null;

  // Clínica suspensa pelo administrador (status) não é teste vencido: o texto muda.
  const suspended = org.status !== "ACTIVE";

  const endedAt = org.trialEndsAt
    ? new Intl.DateTimeFormat("pt-BR", {
        dateStyle: "short",
        timeStyle: "short",
        timeZone: "America/Sao_Paulo",
      }).format(org.trialEndsAt)
    : null;

  return (
    <main className="flex min-h-dvh items-center justify-center bg-zinc-950 px-4 py-10 text-zinc-100">
      <Card className="w-full max-w-lg animate-fade-up p-8">
        <div className="text-center">
          <div className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-2xl bg-amber-500/10 text-3xl">
            ⏳
          </div>
          <Badge tone="amber">{suspended ? "Clínica indisponível" : "Teste gratuito encerrado"}</Badge>
          <h1 className="mt-4 text-2xl font-semibold tracking-tight">
            {suspended ? `${org.name} está indisponível` : `${org.name} precisa ser liberada`}
          </h1>
          <p className="mt-2 text-sm text-zinc-400">
            {suspended
              ? "O acesso desta clínica está suspenso pelo administrador da plataforma. Fale com ele para reativar."
              : `O período de ${trialPeriodLabel()} de teste grátis chegou ao fim${
                  endedAt ? ` em ${endedAt}` : ""
                }. Para voltar a usar a agenda, os clientes, o WhatsApp e os relatórios, contrate o sistema — o acesso é liberado pelo administrador.`}
          </p>
        </div>

        <div className="mt-6 rounded-xl border border-zinc-800 bg-zinc-950/60 p-4">
          <p className="text-xs font-medium uppercase tracking-wide text-zinc-500">
            O que está aguardando a liberação
          </p>
          <ul className="mt-2 grid grid-cols-2 gap-x-4 gap-y-1 text-sm text-zinc-300">
            <li>📅 Agenda</li>
            <li>👥 Clientes</li>
            <li>💬 WhatsApp</li>
            <li>📈 Relatórios</li>
          </ul>
        </div>

        <div className="mt-6 space-y-3">
          {whatsappLink ? (
            <a
              href={whatsappLink}
              target="_blank"
              rel="noreferrer"
              className="flex w-full items-center justify-center gap-2 rounded-lg bg-gold-500 px-4 py-2.5 text-sm font-semibold text-on-accent transition-colors hover:bg-gold-400"
            >
              Falar com o administrador no WhatsApp
            </a>
          ) : (
            <p className="rounded-lg border border-zinc-800 bg-zinc-900 px-4 py-3 text-center text-sm text-zinc-300">
              Fale com o administrador da plataforma para contratar e liberar o acesso.
            </p>
          )}
          <p className="text-center text-xs text-zinc-500">
            O painel é liberado na hora em que o administrador confirmar a contratação. Seus
            dados continuam salvos — nada foi apagado.
          </p>
        </div>

        <div className="mt-6 flex items-center justify-between border-t border-zinc-800 pt-4">
          <Link href="/login" className="text-xs text-zinc-500 hover:text-zinc-300">
            Voltar ao login
          </Link>
          <BlockedLogout />
        </div>
      </Card>
    </main>
  );
}
