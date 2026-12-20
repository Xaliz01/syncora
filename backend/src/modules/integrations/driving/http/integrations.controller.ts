import { Body, Controller, Delete, Get, Param, Post, Query, UseGuards } from "@nestjs/common";
import type { AuthUser, SyncCaseInvoiceOptions } from "@planwise/shared";
import { CurrentUser } from "../../../../shared/driving/http/current-user.decorator";
import {
  RequireAnyPermissions,
  RequirePermissionGuard,
  RequirePermissions,
} from "../../../../shared/driving/http/require-permission.guard";
import { JwtAuthGuard } from "../../../../shared/driving/http/jwt-auth.guard";
import { SubscriptionAccessGuard } from "../../../../shared/driving/http/subscription-access.guard";
import { AbstractIntegrationsGatewayService } from "../../ports/driving/integrations.gateway.service.port";

@Controller("integrations")
@UseGuards(JwtAuthGuard, SubscriptionAccessGuard, RequirePermissionGuard)
export class IntegrationsController {
  constructor(private readonly integrationsService: AbstractIntegrationsGatewayService) {}

  @Get("pennylane")
  @RequirePermissions("integrations.pennylane.read")
  getPennylaneStatus(@CurrentUser() user: AuthUser) {
    return this.integrationsService.getPennylaneStatus(user);
  }

  @Get("billing-availability")
  @RequireAnyPermissions(
    "exports.billing",
    "exports.reporting",
    "integrations.pennylane.read",
    "integrations.qonto.read",
    "integrations.demo.read",
  )
  getBillingIntegrationAvailability(@CurrentUser() user: AuthUser) {
    return this.integrationsService.getBillingIntegrationAvailability(user);
  }

  @Post("pennylane/oauth/start")
  @RequirePermissions("integrations.pennylane.configure")
  startOAuth(@CurrentUser() user: AuthUser) {
    return this.integrationsService.startPennylaneOAuth(user);
  }

  @Post("pennylane/oauth/complete")
  @RequirePermissions("integrations.pennylane.configure")
  completeOAuth(@CurrentUser() user: AuthUser, @Body() body: { code?: string; state?: string }) {
    return this.integrationsService.completePennylaneOAuth(user, {
      code: body.code ?? "",
      state: body.state ?? "",
    });
  }

  @Post("pennylane/connect")
  @RequirePermissions("integrations.pennylane.configure")
  connectPennylane(@CurrentUser() user: AuthUser, @Body() body: { apiToken?: string }) {
    return this.integrationsService.connectPennylane(user, {
      apiToken: body.apiToken ?? "",
    });
  }

  @Delete("pennylane")
  @RequirePermissions("integrations.pennylane.configure")
  disconnectPennylane(@CurrentUser() user: AuthUser) {
    return this.integrationsService.disconnectPennylane(user);
  }

  @Post("pennylane/cases/:caseId/sync")
  @RequirePermissions("integrations.pennylane.sync")
  syncCase(
    @CurrentUser() user: AuthUser,
    @Param("caseId") caseId: string,
    @Body() body?: SyncCaseInvoiceOptions,
    @Query("quoteId") quoteIdQuery?: string,
  ) {
    const quoteId = (body?.quoteId || quoteIdQuery || "").trim() || undefined;
    return this.integrationsService.syncCaseToPennylane(user, caseId, {
      ...body,
      quoteId,
    });
  }

  // ── Qonto ──

  @Get("qonto")
  @RequirePermissions("integrations.qonto.read")
  getQontoStatus(@CurrentUser() user: AuthUser) {
    return this.integrationsService.getQontoStatus(user);
  }

  @Post("qonto/oauth/start")
  @RequirePermissions("integrations.qonto.configure")
  startQontoOAuth(@CurrentUser() user: AuthUser) {
    return this.integrationsService.startQontoOAuth(user);
  }

  @Post("qonto/oauth/complete")
  @RequirePermissions("integrations.qonto.configure")
  completeQontoOAuth(
    @CurrentUser() user: AuthUser,
    @Body() body: { code?: string; state?: string },
  ) {
    return this.integrationsService.completeQontoOAuth(user, {
      code: body.code ?? "",
      state: body.state ?? "",
    });
  }

  @Post("qonto/connect")
  @RequirePermissions("integrations.qonto.configure")
  connectQonto(
    @CurrentUser() user: AuthUser,
    @Body() body: { login?: string; secretKey?: string },
  ) {
    return this.integrationsService.connectQonto(user, {
      login: body.login ?? "",
      secretKey: body.secretKey ?? "",
    });
  }

  @Delete("qonto")
  @RequirePermissions("integrations.qonto.configure")
  disconnectQonto(@CurrentUser() user: AuthUser) {
    return this.integrationsService.disconnectQonto(user);
  }

  @Post("qonto/cases/:caseId/sync")
  @RequirePermissions("integrations.qonto.sync")
  syncCaseToQonto(
    @CurrentUser() user: AuthUser,
    @Param("caseId") caseId: string,
    @Body() body?: SyncCaseInvoiceOptions,
    @Query("quoteId") quoteIdQuery?: string,
  ) {
    return this.integrationsService.syncCaseToQonto(user, caseId, {
      ...body,
      quoteId: (body?.quoteId || quoteIdQuery || "").trim() || undefined,
    });
  }

  // ── Demo ──

  @Get("demo")
  @RequirePermissions("integrations.demo.read")
  getDemoStatus(@CurrentUser() user: AuthUser) {
    return this.integrationsService.getDemoStatus(user);
  }

  @Post("demo/connect")
  @RequirePermissions("integrations.demo.configure")
  connectDemo(@CurrentUser() user: AuthUser) {
    return this.integrationsService.connectDemo(user);
  }

  @Delete("demo")
  @RequirePermissions("integrations.demo.configure")
  disconnectDemo(@CurrentUser() user: AuthUser) {
    return this.integrationsService.disconnectDemo(user);
  }

  @Post("demo/cases/:caseId/sync")
  @RequirePermissions("integrations.demo.sync")
  syncCaseToDemo(
    @CurrentUser() user: AuthUser,
    @Param("caseId") caseId: string,
    @Body() body?: SyncCaseInvoiceOptions,
    @Query("quoteId") quoteIdQuery?: string,
  ) {
    return this.integrationsService.syncCaseToDemo(user, caseId, {
      ...body,
      quoteId: (body?.quoteId || quoteIdQuery || "").trim() || undefined,
    });
  }

  @Get("invoice-syncs/stats")
  @RequireAnyPermissions("exports.billing", "exports.reporting")
  getOrganizationInvoiceSyncStats(
    @CurrentUser() user: AuthUser,
    @Query("startDate") startDate?: string,
    @Query("endDate") endDate?: string,
    @Query("provider") provider?: string,
  ) {
    return this.integrationsService.getOrganizationInvoiceSyncStats(user, {
      startDate,
      endDate,
      provider,
    });
  }

  @Get("invoice-syncs")
  @RequireAnyPermissions("exports.billing", "exports.reporting")
  listOrganizationInvoiceSyncs(
    @CurrentUser() user: AuthUser,
    @Query("remoteStatus") remoteStatus?: string,
    @Query("provider") provider?: string,
    @Query("invoiceKind") invoiceKind?: string,
    @Query("startDate") startDate?: string,
    @Query("endDate") endDate?: string,
    @Query("customerId") customerId?: string,
    @Query("orderGiverId") orderGiverId?: string,
    @Query("limit") limit?: string,
    @Query("offset") offset?: string,
  ) {
    return this.integrationsService.listOrganizationInvoiceSyncs(user, {
      remoteStatus,
      provider,
      invoiceKind,
      startDate,
      endDate,
      customerId,
      orderGiverId,
      limit: limit != null ? Number(limit) : undefined,
      offset: offset != null ? Number(offset) : undefined,
    });
  }

  @Get("cases/:caseId/invoice-sync")
  @RequireAnyPermissions(
    "integrations.pennylane.read",
    "integrations.qonto.read",
    "integrations.demo.read",
  )
  getCaseInvoiceSync(@CurrentUser() user: AuthUser, @Param("caseId") caseId: string) {
    return this.integrationsService.getCaseInvoiceSync(user, caseId);
  }

  /** Avant `:syncId` pour ne pas traiter `refresh` comme un identifiant. */
  @Post("cases/:caseId/invoice-sync/refresh")
  @RequireAnyPermissions(
    "integrations.pennylane.sync",
    "integrations.qonto.sync",
    "integrations.demo.sync",
  )
  refreshAllCaseInvoiceSyncs(@CurrentUser() user: AuthUser, @Param("caseId") caseId: string) {
    return this.integrationsService.refreshAllCaseInvoiceSyncs(user, caseId);
  }

  @Post("cases/:caseId/invoice-sync/:syncId/finalize")
  @RequireAnyPermissions(
    "integrations.pennylane.sync",
    "integrations.qonto.sync",
    "integrations.demo.sync",
  )
  finalizeCaseInvoice(
    @CurrentUser() user: AuthUser,
    @Param("caseId") caseId: string,
    @Param("syncId") syncId: string,
  ) {
    return this.integrationsService.finalizeCaseInvoice(user, caseId, syncId);
  }

  @Post("cases/:caseId/invoice-sync/:syncId/refresh")
  @RequireAnyPermissions(
    "integrations.pennylane.sync",
    "integrations.qonto.sync",
    "integrations.demo.sync",
  )
  refreshCaseInvoiceSync(
    @CurrentUser() user: AuthUser,
    @Param("caseId") caseId: string,
    @Param("syncId") syncId: string,
  ) {
    return this.integrationsService.refreshCaseInvoiceSync(user, caseId, syncId);
  }

  @Delete("cases/:caseId/invoice-sync/:syncId")
  @RequireAnyPermissions(
    "integrations.pennylane.sync",
    "integrations.qonto.sync",
    "integrations.demo.sync",
  )
  deleteCaseInvoiceSync(
    @CurrentUser() user: AuthUser,
    @Param("caseId") caseId: string,
    @Param("syncId") syncId: string,
  ) {
    return this.integrationsService.deleteCaseInvoiceSync(user, caseId, syncId);
  }
}
