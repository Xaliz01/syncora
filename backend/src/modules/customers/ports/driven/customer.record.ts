import type { CustomerKind, PostalAddress } from "@planwise/shared";

export type CustomerSiteRecord = {
  id: string;
  label: string;
  address: PostalAddress;
  isDefault: boolean;
  notes?: string;
  importExternalId?: string;
};

export type CustomerContactRecord = {
  id: string;
  name: string;
  role?: string;
  phone?: string;
  mobile?: string;
  email?: string;
  notes?: string;
};

export type CustomerRecord = {
  id: string;
  organizationId: string;
  kind: CustomerKind;
  firstName?: string;
  lastName?: string;
  companyName?: string;
  legalIdentifier?: string;
  email?: string;
  phone?: string;
  mobile?: string;
  address?: PostalAddress;
  sites: CustomerSiteRecord[];
  contacts: CustomerContactRecord[];
  notes?: string;
  deletedAt?: Date | null;
  isTestData: boolean;
  importExternalId?: string;
  createdAt?: Date;
  updatedAt?: Date;
};

export type OrderGiverRecord = {
  id: string;
  organizationId: string;
  kind: CustomerKind;
  firstName?: string;
  lastName?: string;
  companyName?: string;
  legalIdentifier?: string;
  email?: string;
  phone?: string;
  mobile?: string;
  address?: PostalAddress;
  notes?: string;
  deletedAt?: Date | null;
  isTestData: boolean;
  importExternalId?: string;
  createdAt?: Date;
  updatedAt?: Date;
};
