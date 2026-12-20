import {
  BadRequestException,
  Injectable,
  NotFoundException,
  ServiceUnavailableException,
} from "@nestjs/common";
import { HttpService } from "@nestjs/axios";
import { firstValueFrom } from "rxjs";
import axios from "axios";
import type {
  CaseInvoiceSyncStatus,
  CompletePennylaneOAuthBody,
  ConnectPennylaneBody,
  IntegrationProvider,
  PennylaneConnectionStatus,
  PennylaneOAuthStartResponse,
  SyncCaseToPennylaneBody,
  SyncCaseToPennylaneResult,
} from "@planwise/shared";
import { organizationScopeFilter, requireOrganizationId } from "@planwise/shared";
import type { IntegrationCredentialRecord } from "../../ports/driven/integration-credential.record";
import type { IntegrationSyncRecord } from "../../ports/driven/integration-sync.record";
import { decryptSecret, encryptSecret, tokenHint } from "../../domain/secret-crypto";
import { signOAuthState, verifyOAuthState } from "../../domain/oauth-state";
import type { BillingProviderAdapter } from "./billing-provider.adapter";
import { AbstractIntegrationCredentialRepository } from "../../ports/driven/integration-credential.repository.port";
import { AbstractIntegrationSyncRepository } from "../../ports/driven/integration-sync.repository.port";
import {
  invoiceMetaFromBody,
  mapPennylaneRemoteStatus,
  PENNYLANE_PROVIDER,
  persistRemoteInvoiceState,
  REFRESH_SKEW_MS,
  syncRemoteInvoiceId,
} from "./invoice-sync.helpers";

const DEFAULT_API_BASE = "https://app.pennylane.com/api/external/v2";
const DEFAULT_OAUTH_AUTHORIZE = "https://app.pennylane.com/oauth/authorize";
const DEFAULT_OAUTH_TOKEN = "https://app.pennylane.com/oauth/token";
const DEFAULT_OAUTH_REVOKE = "https://app.pennylane.com/oauth/revoke";
const DEFAULT_SCOPES = "customers:all customer_invoices:all";

@Injectable()
export class PennylaneBillingAdapter implements BillingProviderAdapter {
  readonly provider: IntegrationProvider = PENNYLANE_PROVIDER;

  private readonly apiBase = (process.env.PENNYLANE_API_BASE_URL ?? DEFAULT_API_BASE).replace(
    /\/$/,
    "",
  );
  private readonly oauthAuthorizeUrl = (
    process.env.PENNYLANE_OAUTH_AUTHORIZE_URL ?? DEFAULT_OAUTH_AUTHORIZE
  ).replace(/\/$/, "");
  private readonly oauthTokenUrl = (
    process.env.PENNYLANE_OAUTH_TOKEN_URL ?? DEFAULT_OAUTH_TOKEN
  ).replace(/\/$/, "");
  private readonly oauthRevokeUrl = (
    process.env.PENNYLANE_OAUTH_REVOKE_URL ?? DEFAULT_OAUTH_REVOKE
  ).replace(/\/$/, "");
  private readonly refreshLocks = new Map<string, Promise<string>>();

  constructor(
    private readonly httpService: HttpService,
    private readonly credentials: AbstractIntegrationCredentialRepository,
    private readonly syncs: AbstractIntegrationSyncRepository,
  ) {}

  async getStatus(organizationId: string): Promise<PennylaneConnectionStatus> {
    const orgId = requireOrganizationId(organizationId);
    const oauthAvailable = this.isOAuthConfigured();
    const doc = await this.credentials.findOne({
      ...organizationScopeFilter(orgId),
      provider: PENNYLANE_PROVIDER,
    });
    if (!doc) {
      return { provider: PENNYLANE_PROVIDER, connected: false, oauthAvailable };
    }
    return {
      provider: PENNYLANE_PROVIDER,
      connected: true,
      companyId: doc.companyId,
      companyName: doc.companyName,
      connectedAt: doc.connectedAt?.toISOString(),
      tokenHint: doc.tokenHint,
      authMethod: doc.authMethod === "oauth" ? "oauth" : "api_token",
      oauthAvailable,
    };
  }

  async startOAuth(organizationId: string): Promise<PennylaneOAuthStartResponse> {
    const orgId = requireOrganizationId(organizationId);
    const config = this.requireOAuthConfig();
    const state = signOAuthState(orgId);
    const params = new URLSearchParams({
      client_id: config.clientId,
      redirect_uri: config.redirectUri,
      response_type: "code",
      scope: config.scopes,
      state,
    });
    return { authorizationUrl: `${this.oauthAuthorizeUrl}?${params.toString()}` };
  }

  async completeOAuth(body: CompletePennylaneOAuthBody): Promise<void> {
    const orgId = requireOrganizationId(body.organizationId);
    const code = body.code?.trim();
    const state = body.state?.trim();
    if (!code || !state) {
      throw new BadRequestException("code et state OAuth sont requis.");
    }

    let stateOrg: string;
    try {
      stateOrg = verifyOAuthState(state).organizationId;
    } catch (err) {
      throw new BadRequestException(err instanceof Error ? err.message : "State OAuth invalide.");
    }
    if (stateOrg !== orgId) {
      throw new BadRequestException("Le state OAuth ne correspond pas à votre organisation.");
    }

    const tokens = await this.exchangeAuthorizationCode(code);
    await this.persistOAuthTokens(orgId, tokens);
  }

  async connect(body: ConnectPennylaneBody): Promise<void> {
    const orgId = requireOrganizationId(body.organizationId);
    const apiToken = body.apiToken?.trim();
    if (!apiToken) {
      throw new BadRequestException("Le token API Pennylane est requis.");
    }

    const me = await this.pennylaneGet<{ id?: string | number; name?: string; email?: string }>(
      apiToken,
      "/me",
    );

    const now = new Date();
    await this.credentials.findOneAndUpdate(
      { organizationId: orgId, provider: PENNYLANE_PROVIDER },
      {
        organizationId: orgId,
        provider: PENNYLANE_PROVIDER,
        authMethod: "api_token",
        encryptedToken: encryptSecret(apiToken),
        tokenHint: tokenHint(apiToken),
        encryptedRefreshToken: null,
        accessTokenExpiresAt: null,
        companyId: me.id != null ? String(me.id) : undefined,
        companyName: me.name || me.email,
        connectedAt: now,
      },
      { upsert: true },
    );
  }

  async disconnect(organizationId: string): Promise<PennylaneConnectionStatus> {
    const orgId = requireOrganizationId(organizationId);
    const doc = await this.credentials.findOne({
      ...organizationScopeFilter(orgId),
      provider: PENNYLANE_PROVIDER,
    });
    if (doc) {
      await this.beforeDisconnect(doc);
    }
    await this.credentials.deleteOne({
      ...organizationScopeFilter(orgId),
      provider: PENNYLANE_PROVIDER,
    });
    return {
      provider: PENNYLANE_PROVIDER,
      connected: false,
      oauthAvailable: this.isOAuthConfigured(),
    };
  }

  async beforeDisconnect(doc: IntegrationCredentialRecord): Promise<void> {
    if (doc.authMethod !== "oauth") return;
    await this.revokeOAuthTokenBestEffort(doc);
  }

  async syncCase(body: SyncCaseToPennylaneBody): Promise<SyncCaseToPennylaneResult> {
    const orgId = requireOrganizationId(body.organizationId);
    if (!body.caseId?.trim()) {
      throw new BadRequestException("caseId est requis.");
    }
    if (!body.lines?.length) {
      throw new BadRequestException("Au moins une ligne de facture est requise.");
    }

    const token = await this.requireAccessToken(orgId);
    const customerId = await this.ensurePennylaneCustomer(token, body);
    const draft = body.draft !== false;

    const invoicePayload = {
      date: body.invoiceDate,
      deadline: body.deadline ?? body.invoiceDate,
      draft,
      customer_id: Number.isFinite(Number(customerId)) ? Number(customerId) : customerId,
      external_reference: body.externalReference,
      invoice_lines: body.lines.map((line) => ({
        label: line.label.slice(0, 255),
        quantity: line.quantity,
        raw_currency_unit_price: line.unitPriceHt,
        vat_rate: line.vatRate,
        ...(line.unit ? { unit: line.unit } : {}),
      })),
    };

    const created = await this.pennylanePost<{
      id?: string | number;
      invoice?: { id?: string | number; public_url?: string; url?: string };
      public_url?: string;
      url?: string;
    }>(token, "/customer_invoices", invoicePayload);

    const invoiceId = String(created.id ?? created.invoice?.id ?? "");
    if (!invoiceId) {
      throw new ServiceUnavailableException("Pennylane n’a pas renvoyé d’identifiant de facture.");
    }

    const invoiceUrl =
      created.public_url || created.url || created.invoice?.public_url || created.invoice?.url;

    const createdDoc = await this.syncs.create({
      organizationId: orgId,
      provider: PENNYLANE_PROVIDER,
      caseId: body.caseId,
      externalReference: body.externalReference,
      providerCustomerId: String(customerId),
      providerInvoiceId: invoiceId,
      draft,
      remoteStatus: draft ? "draft" : "finalized",
      invoiceUrl,
      lastSyncedAt: new Date(),
      ...invoiceMetaFromBody(body),
    });

    return {
      provider: PENNYLANE_PROVIDER,
      caseId: body.caseId,
      syncId: createdDoc.id,
      pennylaneCustomerId: String(customerId),
      pennylaneInvoiceId: invoiceId,
      draft,
      invoiceUrl,
    };
  }

  async finalize(doc: IntegrationSyncRecord): Promise<CaseInvoiceSyncStatus> {
    const token = await this.requireAccessToken(doc.organizationId);
    const finalized = await this.pennylanePut<{
      draft?: boolean;
      paid?: boolean;
      status?: string;
      invoice_number?: string;
      public_url?: string;
      url?: string;
    }>(token, `/customer_invoices/${syncRemoteInvoiceId(doc)}/finalize`, {});
    return persistRemoteInvoiceState(
      doc,
      {
        remoteStatus: mapPennylaneRemoteStatus(finalized),
        draft: finalized.draft === true,
        invoiceNumber: finalized.invoice_number,
        invoiceUrl: finalized.public_url || finalized.url || doc.invoiceUrl,
      },
      (record) => this.syncs.save(record),
    );
  }

  async refresh(doc: IntegrationSyncRecord): Promise<CaseInvoiceSyncStatus> {
    const token = await this.requireAccessToken(doc.organizationId);
    const remote = await this.pennylaneGet<{
      draft?: boolean;
      paid?: boolean;
      status?: string;
      invoice_number?: string;
      public_url?: string;
      url?: string;
    }>(token, `/customer_invoices/${syncRemoteInvoiceId(doc)}`);
    return persistRemoteInvoiceState(
      doc,
      {
        remoteStatus: mapPennylaneRemoteStatus(remote),
        draft: remote.draft === true || remote.status === "draft",
        invoiceNumber: remote.invoice_number,
        invoiceUrl: remote.public_url || remote.url || doc.invoiceUrl,
      },
      (record) => this.syncs.save(record),
    );
  }

  async deleteRemoteDraft(doc: IntegrationSyncRecord): Promise<void> {
    const token = await this.requireAccessToken(doc.organizationId);
    await this.pennylaneDelete(token, `/customer_invoices/${syncRemoteInvoiceId(doc)}`);
  }

  private isOAuthConfigured(): boolean {
    return Boolean(
      process.env.PENNYLANE_CLIENT_ID?.trim() &&
      process.env.PENNYLANE_CLIENT_SECRET?.trim() &&
      this.resolveRedirectUri(),
    );
  }

  private requireOAuthConfig(): {
    clientId: string;
    clientSecret: string;
    redirectUri: string;
    scopes: string;
  } {
    const clientId = process.env.PENNYLANE_CLIENT_ID?.trim();
    const clientSecret = process.env.PENNYLANE_CLIENT_SECRET?.trim();
    const redirectUri = this.resolveRedirectUri();
    if (!clientId || !clientSecret || !redirectUri) {
      throw new ServiceUnavailableException(
        "OAuth Pennylane non configuré (PENNYLANE_CLIENT_ID / SECRET / redirect).",
      );
    }
    return {
      clientId,
      clientSecret,
      redirectUri,
      scopes: (process.env.PENNYLANE_OAUTH_SCOPES ?? DEFAULT_SCOPES).trim(),
    };
  }

  private resolveRedirectUri(): string | undefined {
    const explicit = process.env.PENNYLANE_OAUTH_REDIRECT_URI?.trim();
    if (explicit) return explicit;
    const appUrl = (process.env.APP_URL ?? "").replace(/\/$/, "");
    if (!appUrl) return undefined;
    return `${appUrl}/settings/integrations/pennylane/callback`;
  }

  private async exchangeAuthorizationCode(code: string): Promise<{
    accessToken: string;
    refreshToken: string;
    expiresIn: number;
  }> {
    const config = this.requireOAuthConfig();
    const body = new URLSearchParams({
      client_id: config.clientId,
      client_secret: config.clientSecret,
      code,
      redirect_uri: config.redirectUri,
      grant_type: "authorization_code",
    });
    return this.requestOAuthTokens(body);
  }

  private async requestOAuthTokens(body: URLSearchParams): Promise<{
    accessToken: string;
    refreshToken: string;
    expiresIn: number;
  }> {
    try {
      const res = await firstValueFrom(
        this.httpService.post<{
          access_token?: string;
          refresh_token?: string;
          expires_in?: number;
        }>(this.oauthTokenUrl, body.toString(), {
          headers: {
            "Content-Type": "application/x-www-form-urlencoded",
            Accept: "application/json",
          },
          timeout: 30000,
        }),
      );
      const accessToken = res.data.access_token?.trim();
      const refreshToken = res.data.refresh_token?.trim();
      const expiresIn = Number(res.data.expires_in ?? 86400);
      if (!accessToken || !refreshToken) {
        throw new ServiceUnavailableException(
          "Pennylane n’a pas renvoyé access_token / refresh_token.",
        );
      }
      return { accessToken, refreshToken, expiresIn };
    } catch (err) {
      if (err instanceof ServiceUnavailableException || err instanceof BadRequestException) {
        throw err;
      }
      this.rethrowPennylane(err);
    }
  }

  private async persistOAuthTokens(
    orgId: string,
    tokens: { accessToken: string; refreshToken: string; expiresIn: number },
  ): Promise<void> {
    const me = await this.pennylaneGet<{ id?: string | number; name?: string; email?: string }>(
      tokens.accessToken,
      "/me",
    );
    const now = new Date();
    const expiresAt = new Date(now.getTime() + Math.max(60, tokens.expiresIn) * 1000);

    await this.credentials.findOneAndUpdate(
      { organizationId: orgId, provider: PENNYLANE_PROVIDER },
      {
        organizationId: orgId,
        provider: PENNYLANE_PROVIDER,
        authMethod: "oauth",
        encryptedToken: encryptSecret(tokens.accessToken),
        encryptedRefreshToken: encryptSecret(tokens.refreshToken),
        accessTokenExpiresAt: expiresAt,
        tokenHint: tokenHint(tokens.accessToken),
        companyId: me.id != null ? String(me.id) : undefined,
        companyName: me.name || me.email,
        connectedAt: now,
      },
      { upsert: true },
    );
  }

  private async requireAccessToken(organizationId: string): Promise<string> {
    const doc = await this.credentials.findOne({
      ...organizationScopeFilter(organizationId),
      provider: PENNYLANE_PROVIDER,
    });
    if (!doc) {
      throw new NotFoundException(
        "Pennylane n’est pas connecté. Connectez-le dans Paramètres → Intégrations.",
      );
    }

    if (doc.authMethod !== "oauth") {
      return decryptSecret(doc.encryptedToken);
    }

    const expiresAt = doc.accessTokenExpiresAt?.getTime() ?? 0;
    if (expiresAt > Date.now() + REFRESH_SKEW_MS) {
      return decryptSecret(doc.encryptedToken);
    }

    return this.refreshAccessTokenLocked(organizationId, doc);
  }

  private async refreshAccessTokenLocked(
    organizationId: string,
    doc: IntegrationCredentialRecord,
  ): Promise<string> {
    const existing = this.refreshLocks.get(organizationId);
    if (existing) return existing;

    const promise = this.refreshAccessToken(doc).finally(() => {
      this.refreshLocks.delete(organizationId);
    });
    this.refreshLocks.set(organizationId, promise);
    return promise;
  }

  private async refreshAccessToken(doc: IntegrationCredentialRecord): Promise<string> {
    if (!doc.encryptedRefreshToken) {
      throw new BadRequestException(
        "Session Pennylane expirée. Reconnectez Pennylane dans Paramètres → Intégrations.",
      );
    }
    const config = this.requireOAuthConfig();
    const refreshToken = decryptSecret(doc.encryptedRefreshToken);
    const body = new URLSearchParams({
      client_id: config.clientId,
      client_secret: config.clientSecret,
      refresh_token: refreshToken,
      grant_type: "refresh_token",
    });

    let tokens: { accessToken: string; refreshToken: string; expiresIn: number };
    try {
      tokens = await this.requestOAuthTokens(body);
    } catch {
      throw new BadRequestException(
        "Session Pennylane expirée. Reconnectez Pennylane dans Paramètres → Intégrations.",
      );
    }

    const now = new Date();
    const expiresAt = new Date(now.getTime() + Math.max(60, tokens.expiresIn) * 1000);
    await this.credentials.findOneAndUpdate(
      { _id: doc.id },
      {
        encryptedToken: encryptSecret(tokens.accessToken),
        encryptedRefreshToken: encryptSecret(tokens.refreshToken),
        accessTokenExpiresAt: expiresAt,
        tokenHint: tokenHint(tokens.accessToken),
      },
    );

    return tokens.accessToken;
  }

  private async revokeOAuthTokenBestEffort(doc: IntegrationCredentialRecord): Promise<void> {
    try {
      const config = this.requireOAuthConfig();
      const token = doc.encryptedRefreshToken
        ? decryptSecret(doc.encryptedRefreshToken)
        : decryptSecret(doc.encryptedToken);
      const body = new URLSearchParams({
        client_id: config.clientId,
        client_secret: config.clientSecret,
        token,
      });
      await firstValueFrom(
        this.httpService.post(this.oauthRevokeUrl, body.toString(), {
          headers: { "Content-Type": "application/x-www-form-urlencoded" },
          timeout: 15000,
          validateStatus: () => true,
        }),
      );
    } catch {
      /* best effort */
    }
  }

  private async ensurePennylaneCustomer(
    token: string,
    body: SyncCaseToPennylaneBody,
  ): Promise<string> {
    const externalRef = `planwise-customer-${body.customer.planwiseCustomerId}`;

    try {
      const listed = await this.pennylaneGet<{
        items?: Array<{ id?: string | number; external_reference?: string }>;
        customers?: Array<{ id?: string | number; external_reference?: string }>;
      }>(token, `/company_customers?filter[external_reference]=${encodeURIComponent(externalRef)}`);

      const items = listed.items ?? listed.customers ?? [];
      const match = items.find((c) => c.external_reference === externalRef || c.id != null);
      if (match?.id != null) return String(match.id);
    } catch {
      /* fallback create */
    }

    const created = await this.pennylanePost<{
      id?: string | number;
      customer?: { id?: string | number };
    }>(token, "/company_customers", {
      name: body.customer.name,
      external_reference: externalRef,
      ...(body.customer.email ? { emails: [{ value: body.customer.email, primary: true }] } : {}),
      ...(body.customer.vatNumber ? { vat_number: body.customer.vatNumber } : {}),
      billing_address: {
        address: [body.customer.addressLine1, body.customer.addressLine2]
          .filter(Boolean)
          .join(", "),
        postal_code: body.customer.postalCode ?? "",
        city: body.customer.city ?? "",
        country_alpha2: (body.customer.country || "FR").slice(0, 2).toUpperCase(),
      },
    });

    const id = created.id ?? created.customer?.id;
    if (id == null) {
      throw new ServiceUnavailableException("Pennylane n’a pas renvoyé d’identifiant client.");
    }
    return String(id);
  }

  private async pennylaneGet<T>(token: string, path: string): Promise<T> {
    try {
      const res = await firstValueFrom(
        this.httpService.get<T>(`${this.apiBase}${path}`, {
          headers: {
            Authorization: `Bearer ${token}`,
            Accept: "application/json",
          },
          timeout: 30000,
        }),
      );
      return res.data;
    } catch (err) {
      this.rethrowPennylane(err);
    }
  }

  private async pennylanePost<T>(token: string, path: string, body: unknown): Promise<T> {
    try {
      const res = await firstValueFrom(
        this.httpService.post<T>(`${this.apiBase}${path}`, body, {
          headers: {
            Authorization: `Bearer ${token}`,
            Accept: "application/json",
            "Content-Type": "application/json",
          },
          timeout: 30000,
        }),
      );
      return res.data;
    } catch (err) {
      this.rethrowPennylane(err);
    }
  }

  private async pennylanePut<T>(token: string, path: string, body: unknown): Promise<T> {
    try {
      const res = await firstValueFrom(
        this.httpService.put<T>(`${this.apiBase}${path}`, body, {
          headers: {
            Authorization: `Bearer ${token}`,
            Accept: "application/json",
            "Content-Type": "application/json",
          },
          timeout: 30000,
        }),
      );
      return res.data;
    } catch (err) {
      this.rethrowPennylane(err);
    }
  }

  private async pennylaneDelete(token: string, path: string): Promise<void> {
    try {
      await firstValueFrom(
        this.httpService.delete(`${this.apiBase}${path}`, {
          headers: {
            Authorization: `Bearer ${token}`,
            Accept: "application/json",
          },
          timeout: 30000,
        }),
      );
    } catch (err) {
      this.rethrowPennylane(err);
    }
  }

  private rethrowPennylane(err: unknown): never {
    if (axios.isAxiosError(err)) {
      const status = err.response?.status;
      const data = err.response?.data as
        | { message?: string | string[]; error?: string; error_description?: string }
        | undefined;
      const raw = data?.message ?? data?.error_description ?? data?.error;
      const message = Array.isArray(raw)
        ? raw.join(", ")
        : typeof raw === "string"
          ? raw
          : err.message || "Erreur Pennylane";
      if (status === 401 || status === 403) {
        throw new BadRequestException(
          `Pennylane a refusé l’accès (${status}). Reconnectez Pennylane dans Paramètres → Intégrations.`,
        );
      }
      if (status === 404) {
        throw new NotFoundException(message);
      }
      if (status && status >= 400 && status < 500) {
        throw new BadRequestException(message);
      }
      throw new ServiceUnavailableException(`Pennylane indisponible : ${message}`);
    }
    throw err;
  }
}
