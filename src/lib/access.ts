/**
 * Acesso comercial da clínica.
 *
 * Toda clínica criada em `/register` nasce em TESTE: `accessStatus = "TRIAL"` com
 * `trialEndsAt` calculado na criação. Passado o prazo, painel, APIs e páginas públicas
 * ficam fechados até o administrador da plataforma liberar a clínica (`/app/admin`).
 * Clínicas antigas e liberadas ficam `ACTIVE` e não têm prazo.
 *
 * A contagem é feita no servidor a cada requisição (não em cookie nem no JWT): assim
 * trocar o relógio do computador ou editar o token não devolve acesso.
 */

export const DEFAULT_TRIAL_DAYS = 90;

/** Dias de teste. Configurável por `TRIAL_DAYS` no .env (1 a 3650). */
export function trialDays(): number {
  const raw = Number(process.env.TRIAL_DAYS);
  if (!Number.isFinite(raw) || raw <= 0) return DEFAULT_TRIAL_DAYS;
  return Math.min(3650, Math.max(1, Math.round(raw)));
}

/** Texto do período: 90 dias vira "3 meses". */
export function trialPeriodLabel(days = trialDays()): string {
  if (days >= 30) {
    const months = Math.round(days / 30);
    if (months === 1) return "1 mês";
    return `${months} meses`;
  }
  return days === 1 ? "1 dia" : `${days} dias`;
}

export type OrgAccessRecord = {
  accessStatus?: string | null;
  trialEndsAt?: Date | string | null;
  status?: string | null;
};

function timeOf(value: Date | string | null | undefined): number | null {
  if (!value) return null;
  const time = value instanceof Date ? value.getTime() : new Date(value).getTime();
  return Number.isFinite(time) ? time : null;
}

export function trialEndsAt(start: Date = new Date(), days = trialDays()): Date {
  return new Date(start.getTime() + days * 24 * 60 * 60 * 1000);
}

export function isOrgAccessOpen(org: OrgAccessRecord | null | undefined): boolean {
  if (!org) return false;
  if (org.status && org.status !== "ACTIVE") return false;
  if (org.accessStatus === "BLOCKED" || org.accessStatus === "SUSPENDED") return false;
  if (org.accessStatus === "TRIAL") {
    const ends = timeOf(org.trialEndsAt);
    // Sem data de fim num TRIAL é configuração quebrada: deixar aberto evita trancar
    // uma clínica por engano; o administrador ainda pode bloquear na mão.
    return ends === null || ends > Date.now();
  }
  return true; // ACTIVE (ou registro antigo, anterior ao controle de acesso)
}

export function isOrgOnTrial(org: OrgAccessRecord | null | undefined): boolean {
  return org?.accessStatus === "TRIAL" && isOrgAccessOpen(org);
}

export function trialRemainingSeconds(org: OrgAccessRecord | null | undefined): number {
  if (!org || !isOrgOnTrial(org)) return 0;
  const ends = timeOf(org.trialEndsAt);
  if (ends === null) return 0;
  return Math.max(0, Math.ceil((ends - Date.now()) / 1000));
}

export const ACCESS_BLOCKED_MESSAGE =
  "O período de teste desta clínica terminou. Contrate o sistema para liberar o acesso.";

/**
 * WhatsApp comercial da plataforma.
 *
 * O administrador pode trocar o número em /app/admin → "WhatsApp de contato"; quando não
 * há nada configurado, os botões "Contratar agora" caem neste número.
 */
export const PLATFORM_CONTACT_WHATSAPP = "5531992154970";

/** Só os dígitos do contato configurado; vazio cai no número padrão. */
export function contactWhatsAppNumber(value?: string | null): string {
  const digits = (value ?? "").replace(/\D/g, "");
  return digits || PLATFORM_CONTACT_WHATSAPP;
}

/** Link do WhatsApp já com a mensagem de contratação escrita. */
export function contractWhatsAppLink(
  contact?: string | null,
  orgName?: string | null
): string {
  const text = orgName
    ? `Olá! Quero contratar o sistema para a clínica ${orgName}.`
    : "Olá! Quero contratar o sistema.";
  return `https://wa.me/${contactWhatsAppNumber(contact)}?text=${encodeURIComponent(text)}`;
}
