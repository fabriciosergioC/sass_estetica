import type { AnamnesisSections } from "./types";

export type AnamnesisPhotoDTO = {
  id: string;
  kind: string;
  mimeType: string | null;
  fileName: string | null;
  sizeBytes: number | null;
  takenAt: string | null;
  procedure: string | null;
  notes: string | null;
  compareLabel: string | null;
  includeInReport: boolean;
  createdAt: string;
};

export type AnamnesisConsentDTO = {
  id: string;
  serviceId: string | null;
  kind: string;
  procedureName: string;
  termVersion: string;
  termText: string;
  accepted: boolean;
  acceptedAt: string | null;
  customerName: string | null;
  customerCpf: string | null;
  professionalName: string | null;
  signatureData: string | null;
  acceptedByUserId: string | null;
  createdAt: string;
};

export type AnamnesisAlertDTO = {
  id: string;
  code: string;
  level: string;
  title: string;
  detail: string | null;
  decision: string | null;
  justification: string | null;
  responsibleUserId: string | null;
  responsibleName: string | null;
  resolvedAt: string | null;
  createdAt: string;
};

export type AnamnesisEvolutionDTO = {
  id: string;
  date: string;
  procedure: string | null;
  sessionNumber: number | null;
  notes: string;
  reaction: string | null;
  professionalName: string | null;
  recommendation: string | null;
  createdAt: string;
};

export type AnamnesisVersionDTO = {
  id: string;
  version: number;
  status: string;
  createdAt: string;
  completedAt: string | null;
};

export type AnamnesisClientDTO = {
  id: string;
  status: string;
  version: number;
  parentId: string | null;
  appointmentId: string | null;
  professionalId: string | null;
  consentWaived: boolean;
  reviewDueAt: string | null;
  filledAt: string | null;
  completedAt: string | null;
  createdAt: string;
  updatedAt: string;
  customer: {
    id: string;
    name: string;
    phone: string;
    birthday: string | null;
    cpf: string | null;
    email: string | null;
    address: string | null;
    profession: string | null;
    emergencyContact: string | null;
    emergencyPhone: string | null;
  };
  professionalBarber: { id: string; name: string } | null;
  appointment: {
    id: string;
    startAt: string;
    status: string;
    service: { id: string; name: string };
    barber: { id: string; name: string };
  } | null;
  photos: AnamnesisPhotoDTO[];
  consents: AnamnesisConsentDTO[];
  alerts: AnamnesisAlertDTO[];
  evolutions: AnamnesisEvolutionDTO[];
  versions: AnamnesisVersionDTO[];
  parent: { id: string; version: number; status: string; completedAt: string | null } | null;
  sections: AnamnesisSections;
};
