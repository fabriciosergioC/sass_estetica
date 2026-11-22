-- Controle de acesso comercial da clínica: teste gratuito de 10 minutos e liberação
-- pelo administrador da plataforma. O DEFAULT 'ACTIVE' mantém as clínicas existentes
-- funcionando: só quem for criado depois nasce em TRIAL (ver provisionOrganization).
ALTER TABLE "Organization"
    ADD COLUMN "accessStatus" TEXT NOT NULL DEFAULT 'ACTIVE',
    ADD COLUMN "trialStartedAt" TIMESTAMP(3),
    ADD COLUMN "trialEndsAt" TIMESTAMP(3),
    ADD COLUMN "accessReleasedAt" TIMESTAMP(3),
    ADD COLUMN "accessReleasedById" TEXT;

-- CreateIndex
CREATE INDEX "Organization_accessStatus_idx" ON "Organization"("accessStatus");
