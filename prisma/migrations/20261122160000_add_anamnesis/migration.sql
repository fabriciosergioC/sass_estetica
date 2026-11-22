-- Módulo de Anamnese Estética.
-- Só adiciona: nenhuma coluna/tabela existente é alterada ou removida.

-- Dados cadastrais complementares usados pela identificação da anamnese.
ALTER TABLE "Customer" ADD COLUMN "cpf" TEXT;
ALTER TABLE "Customer" ADD COLUMN "email" TEXT;
ALTER TABLE "Customer" ADD COLUMN "address" TEXT;
ALTER TABLE "Customer" ADD COLUMN "profession" TEXT;
ALTER TABLE "Customer" ADD COLUMN "emergencyContact" TEXT;
ALTER TABLE "Customer" ADD COLUMN "emergencyPhone" TEXT;

CREATE TABLE "Anamnesis" (
    "id" TEXT NOT NULL,
    "orgId" TEXT NOT NULL,
    "customerId" TEXT NOT NULL,
    "appointmentId" TEXT,
    "professionalId" TEXT,
    "createdById" TEXT,
    "updatedById" TEXT,
    "status" TEXT NOT NULL DEFAULT 'NOT_STARTED',
    "version" INTEGER NOT NULL DEFAULT 1,
    "parentId" TEXT,
    "identification" JSONB NOT NULL DEFAULT '{}',
    "health" JSONB NOT NULL DEFAULT '{}',
    "medications" JSONB NOT NULL DEFAULT '[]',
    "allergies" JSONB NOT NULL DEFAULT '[]',
    "aesthetic" JSONB NOT NULL DEFAULT '{}',
    "habits" JSONB NOT NULL DEFAULT '{}',
    "skin" JSONB NOT NULL DEFAULT '{}',
    "body" JSONB NOT NULL DEFAULT '{}',
    "goals" JSONB NOT NULL DEFAULT '{}',
    "professional" JSONB NOT NULL DEFAULT '{}',
    "special" JSONB NOT NULL DEFAULT '{}',
    "consentWaived" BOOLEAN NOT NULL DEFAULT false,
    "reviewDueAt" TIMESTAMP(3),
    "filledAt" TIMESTAMP(3),
    "completedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "Anamnesis_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "AnamnesisPhoto" (
    "id" TEXT NOT NULL,
    "orgId" TEXT NOT NULL,
    "anamnesisId" TEXT NOT NULL,
    "customerId" TEXT NOT NULL,
    "kind" TEXT NOT NULL DEFAULT 'OTHER',
    "dataUrl" TEXT NOT NULL,
    "mimeType" TEXT,
    "fileName" TEXT,
    "sizeBytes" INTEGER,
    "takenAt" TIMESTAMP(3),
    "procedure" TEXT,
    "notes" TEXT,
    "compareLabel" TEXT,
    "includeInReport" BOOLEAN NOT NULL DEFAULT true,
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "AnamnesisPhoto_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "AnamnesisConsent" (
    "id" TEXT NOT NULL,
    "orgId" TEXT NOT NULL,
    "anamnesisId" TEXT NOT NULL,
    "customerId" TEXT NOT NULL,
    "serviceId" TEXT,
    "kind" TEXT NOT NULL DEFAULT 'PROCEDURE',
    "procedureName" TEXT NOT NULL,
    "termVersion" TEXT NOT NULL DEFAULT '1.0',
    "termText" TEXT NOT NULL,
    "accepted" BOOLEAN NOT NULL DEFAULT false,
    "acceptedAt" TIMESTAMP(3),
    "customerName" TEXT,
    "customerCpf" TEXT,
    "professionalName" TEXT,
    "signatureData" TEXT,
    "acceptedByUserId" TEXT,
    "ip" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "AnamnesisConsent_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "AnamnesisAlert" (
    "id" TEXT NOT NULL,
    "orgId" TEXT NOT NULL,
    "anamnesisId" TEXT NOT NULL,
    "customerId" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "level" TEXT NOT NULL DEFAULT 'INFO',
    "title" TEXT NOT NULL,
    "detail" TEXT,
    "decision" TEXT,
    "justification" TEXT,
    "responsibleUserId" TEXT,
    "responsibleName" TEXT,
    "resolvedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "AnamnesisAlert_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "AnamnesisEvolution" (
    "id" TEXT NOT NULL,
    "orgId" TEXT NOT NULL,
    "anamnesisId" TEXT NOT NULL,
    "customerId" TEXT NOT NULL,
    "date" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "procedure" TEXT,
    "sessionNumber" INTEGER,
    "notes" TEXT NOT NULL,
    "reaction" TEXT,
    "professionalName" TEXT,
    "recommendation" TEXT,
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "AnamnesisEvolution_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "Anamnesis_orgId_customerId_createdAt_idx" ON "Anamnesis"("orgId", "customerId", "createdAt");
CREATE INDEX "Anamnesis_orgId_status_idx" ON "Anamnesis"("orgId", "status");
CREATE INDEX "Anamnesis_orgId_appointmentId_idx" ON "Anamnesis"("orgId", "appointmentId");
CREATE INDEX "Anamnesis_parentId_idx" ON "Anamnesis"("parentId");

CREATE INDEX "AnamnesisPhoto_orgId_anamnesisId_idx" ON "AnamnesisPhoto"("orgId", "anamnesisId");
CREATE INDEX "AnamnesisPhoto_orgId_customerId_idx" ON "AnamnesisPhoto"("orgId", "customerId");

CREATE INDEX "AnamnesisConsent_orgId_anamnesisId_kind_idx" ON "AnamnesisConsent"("orgId", "anamnesisId", "kind");

CREATE UNIQUE INDEX "AnamnesisAlert_anamnesisId_code_key" ON "AnamnesisAlert"("anamnesisId", "code");
CREATE INDEX "AnamnesisAlert_orgId_anamnesisId_idx" ON "AnamnesisAlert"("orgId", "anamnesisId");

CREATE INDEX "AnamnesisEvolution_orgId_anamnesisId_date_idx" ON "AnamnesisEvolution"("orgId", "anamnesisId", "date");

ALTER TABLE "Anamnesis" ADD CONSTRAINT "Anamnesis_orgId_fkey" FOREIGN KEY ("orgId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "Anamnesis" ADD CONSTRAINT "Anamnesis_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "Customer"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "Anamnesis" ADD CONSTRAINT "Anamnesis_appointmentId_fkey" FOREIGN KEY ("appointmentId") REFERENCES "Appointment"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "Anamnesis" ADD CONSTRAINT "Anamnesis_professionalId_fkey" FOREIGN KEY ("professionalId") REFERENCES "Barber"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "Anamnesis" ADD CONSTRAINT "Anamnesis_parentId_fkey" FOREIGN KEY ("parentId") REFERENCES "Anamnesis"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "AnamnesisPhoto" ADD CONSTRAINT "AnamnesisPhoto_orgId_fkey" FOREIGN KEY ("orgId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "AnamnesisPhoto" ADD CONSTRAINT "AnamnesisPhoto_anamnesisId_fkey" FOREIGN KEY ("anamnesisId") REFERENCES "Anamnesis"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "AnamnesisPhoto" ADD CONSTRAINT "AnamnesisPhoto_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "Customer"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "AnamnesisConsent" ADD CONSTRAINT "AnamnesisConsent_orgId_fkey" FOREIGN KEY ("orgId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "AnamnesisConsent" ADD CONSTRAINT "AnamnesisConsent_anamnesisId_fkey" FOREIGN KEY ("anamnesisId") REFERENCES "Anamnesis"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "AnamnesisConsent" ADD CONSTRAINT "AnamnesisConsent_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "Customer"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "AnamnesisAlert" ADD CONSTRAINT "AnamnesisAlert_orgId_fkey" FOREIGN KEY ("orgId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "AnamnesisAlert" ADD CONSTRAINT "AnamnesisAlert_anamnesisId_fkey" FOREIGN KEY ("anamnesisId") REFERENCES "Anamnesis"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "AnamnesisAlert" ADD CONSTRAINT "AnamnesisAlert_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "Customer"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "AnamnesisEvolution" ADD CONSTRAINT "AnamnesisEvolution_orgId_fkey" FOREIGN KEY ("orgId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "AnamnesisEvolution" ADD CONSTRAINT "AnamnesisEvolution_anamnesisId_fkey" FOREIGN KEY ("anamnesisId") REFERENCES "Anamnesis"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "AnamnesisEvolution" ADD CONSTRAINT "AnamnesisEvolution_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "Customer"("id") ON DELETE CASCADE ON UPDATE CASCADE;
