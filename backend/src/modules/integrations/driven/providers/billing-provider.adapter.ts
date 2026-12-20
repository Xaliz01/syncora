import type { IntegrationCredentialRecord } from "../../ports/driven/integration-credential.record";
import type { IntegrationSyncRecord } from "../../ports/driven/integration-sync.record";
import type { CaseInvoiceSyncStatus, IntegrationProvider } from "@planwise/shared";

export const BILLING_PROVIDER_ADAPTERS = Symbol("BILLING_PROVIDER_ADAPTERS");

export interface BillingProviderAdapter {
  readonly provider: IntegrationProvider;

  /** Finalise un brouillon côté provider (localement pour la démo). */
  finalize(doc: IntegrationSyncRecord): Promise<CaseInvoiceSyncStatus>;

  /** Recharge l’état distant dans le document de synchronisation. */
  refresh(doc: IntegrationSyncRecord): Promise<CaseInvoiceSyncStatus>;

  /** Supprime le brouillon côté provider. Démo : sans effet. */
  deleteRemoteDraft(doc: IntegrationSyncRecord): Promise<void>;

  /** Révocation OAuth / nettoyage éventuel avant suppression du credential. */
  beforeDisconnect?(doc: IntegrationCredentialRecord): Promise<void>;
}
