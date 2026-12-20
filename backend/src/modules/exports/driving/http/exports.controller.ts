import { BadRequestException, Controller, Get, Param, Query, Res, UseGuards } from "@nestjs/common";
import type { Response } from "express";
import type { AuthUser, ExportFormat } from "@planwise/shared";
import { AbstractExportsGatewayService } from "../../ports/driving/exports.gateway.service.port";
import { JwtAuthGuard } from "../../../../shared/driving/http/jwt-auth.guard";
import {
  RequirePermissionGuard,
  RequireAnyPermissions,
  RequirePermissions,
} from "../../../../shared/driving/http/require-permission.guard";
import { SubscriptionAccessGuard } from "../../../../shared/driving/http/subscription-access.guard";
import { CurrentUser } from "../../../../shared/driving/http/current-user.decorator";

@Controller("exports")
@UseGuards(JwtAuthGuard, SubscriptionAccessGuard, RequirePermissionGuard)
export class ExportsController {
  constructor(private readonly exportsService: AbstractExportsGatewayService) {}

  @Get("cases/:caseId/pdf")
  @RequirePermissions("exports.cases")
  async exportCaseSummary(
    @CurrentUser() user: AuthUser,
    @Param("caseId") caseId: string,
    @Res() res: Response,
  ) {
    const result = await this.exportsService.exportCaseSummaryPdf(user, caseId);
    this.sendExport(res, result);
  }

  @Get("cases")
  @RequirePermissions("exports.cases")
  async exportCasesList(
    @CurrentUser() user: AuthUser,
    @Query("format") format: string,
    @Query("status") status?: string,
    @Query("billingStatus") billingStatus?: string,
    @Query("priority") priority?: string,
    @Query("assigneeId") assigneeId?: string,
    @Query("search") search?: string,
    @Query("startDate") startDate?: string,
    @Query("endDate") endDate?: string,
    @Query("customerId") customerId?: string,
    @Query("orderGiverId") orderGiverId?: string,
    @Res() res?: Response,
  ) {
    const exportFormat = this.parseFormat(format);
    const result = await this.exportsService.exportCasesList(user, exportFormat, {
      status,
      billingStatus,
      priority,
      assigneeId,
      search,
      startDate,
      endDate,
      customerId,
      orderGiverId,
    });
    this.sendExport(res!, result);
  }

  @Get("users")
  @RequirePermissions("exports.users")
  async exportUsersList(
    @CurrentUser() user: AuthUser,
    @Query("format") format: string,
    @Res() res?: Response,
  ) {
    const exportFormat = this.parseFormat(format);
    const result = await this.exportsService.exportUsersList(user, exportFormat);
    this.sendExport(res!, result);
  }

  @Get("customers")
  @RequirePermissions("exports.customers")
  async exportCustomersList(
    @CurrentUser() user: AuthUser,
    @Query("format") format: string,
    @Query("search") search?: string,
    @Query("kind") kind?: string,
    @Res() res?: Response,
  ) {
    const exportFormat = this.parseFormat(format);
    const result = await this.exportsService.exportCustomersList(user, exportFormat, {
      search,
      kind,
    });
    this.sendExport(res!, result);
  }

  @Get("interventions")
  @RequirePermissions("exports.interventions")
  async exportInterventionsList(
    @CurrentUser() user: AuthUser,
    @Query("format") format: string,
    @Query("startDate") startDate?: string,
    @Query("endDate") endDate?: string,
    @Query("assigneeId") assigneeId?: string,
    @Query("teamId") teamId?: string,
    @Query("status") status?: string,
    @Query("typeId") typeId?: string,
    @Res() res?: Response,
  ) {
    const exportFormat = this.parseFormat(format);
    const result = await this.exportsService.exportInterventionsList(user, exportFormat, {
      startDate,
      endDate,
      assigneeId,
      teamId,
      status,
      typeId,
    });
    this.sendExport(res!, result);
  }

  @Get("technicians-activity")
  @RequirePermissions("exports.reporting")
  async exportTechniciansActivity(
    @CurrentUser() user: AuthUser,
    @Query("format") format: string,
    @Query("startDate") startDate?: string,
    @Query("endDate") endDate?: string,
    @Query("technicianId") technicianId?: string,
    @Res() res?: Response,
  ) {
    const exportFormat = this.parseFormat(format);
    const result = await this.exportsService.exportTechniciansActivity(user, exportFormat, {
      startDate,
      endDate,
      technicianId,
    });
    this.sendExport(res!, result);
  }

  @Get("mileage-report")
  @RequirePermissions("exports.reporting")
  async exportMileageReport(
    @CurrentUser() user: AuthUser,
    @Query("format") format: string,
    @Query("startDate") startDate?: string,
    @Query("endDate") endDate?: string,
    @Query("teamId") teamId?: string,
    @Query("technicianId") technicianId?: string,
    @Query("groupBy") groupBy?: string,
    @Res() res?: Response,
  ) {
    const exportFormat = this.parseFormat(format);
    const result = await this.exportsService.exportMileageReport(user, exportFormat, {
      startDate,
      endDate,
      teamId,
      technicianId,
      groupBy: groupBy === "technician" ? "technician" : groupBy === "team" ? "team" : undefined,
    });
    this.sendExport(res!, result);
  }

  @Get("dashboard-todo-cases")
  @RequirePermissions("exports.cases")
  async exportDashboardTodoCases(
    @CurrentUser() user: AuthUser,
    @Query("format") format: string,
    @Query("templateId") templateId?: string,
    @Query("todoLabel") todoLabel?: string,
    @Res() res?: Response,
  ) {
    if (!templateId || !todoLabel) {
      throw new BadRequestException("templateId et todoLabel sont requis");
    }
    const exportFormat = this.parseFormat(format);
    const result = await this.exportsService.exportDashboardTodoCases(user, exportFormat, {
      templateId,
      todoLabel,
    });
    this.sendExport(res!, result);
  }

  @Get("invoices")
  @RequirePermissions("exports.billing")
  async exportInvoicesList(
    @CurrentUser() user: AuthUser,
    @Query("format") format: string,
    @Query("remoteStatus") remoteStatus?: string,
    @Query("provider") provider?: string,
    @Query("invoiceKind") invoiceKind?: string,
    @Query("startDate") startDate?: string,
    @Query("endDate") endDate?: string,
    @Query("customerId") customerId?: string,
    @Query("orderGiverId") orderGiverId?: string,
    @Res() res?: Response,
  ) {
    const exportFormat = this.parseFormat(format);
    const result = await this.exportsService.exportInvoicesList(user, exportFormat, {
      remoteStatus,
      provider,
      invoiceKind,
      startDate,
      endDate,
      customerId,
      orderGiverId,
    });
    this.sendExport(res!, result);
  }

  @Get("reporting/preview")
  @RequireAnyPermissions(
    "exports.reporting",
    "exports.cases",
    "exports.interventions",
    "exports.customers",
    "exports.users",
    "exports.billing",
  )
  async previewReport(
    @CurrentUser() user: AuthUser,
    @Query("type") type: string,
    @Query("startDate") startDate?: string,
    @Query("endDate") endDate?: string,
    @Query("status") status?: string,
    @Query("billingStatus") billingStatus?: string,
    @Query("priority") priority?: string,
    @Query("assigneeId") assigneeId?: string,
    @Query("search") search?: string,
    @Query("kind") kind?: string,
    @Query("teamId") teamId?: string,
    @Query("technicianId") technicianId?: string,
    @Query("remoteStatus") remoteStatus?: string,
    @Query("provider") provider?: string,
    @Query("invoiceKind") invoiceKind?: string,
    @Query("customerId") customerId?: string,
    @Query("orderGiverId") orderGiverId?: string,
    @Query("groupBy") groupBy?: string,
    @Query("typeId") typeId?: string,
  ) {
    if (!type?.trim()) {
      throw new BadRequestException("type est requis");
    }
    return this.exportsService.previewReport(user, type, {
      startDate,
      endDate,
      status,
      billingStatus,
      priority,
      assigneeId,
      search,
      kind,
      teamId,
      technicianId,
      remoteStatus,
      provider,
      invoiceKind,
      customerId,
      orderGiverId,
      groupBy: groupBy === "technician" ? "technician" : groupBy === "team" ? "team" : undefined,
      typeId,
    });
  }

  @Get("reporting/stats")
  @RequireAnyPermissions("exports.reporting", "exports.cases")
  async getReportingStats(
    @CurrentUser() user: AuthUser,
    @Query("startDate") startDate?: string,
    @Query("endDate") endDate?: string,
  ) {
    return this.exportsService.getReportingStats(user, { startDate, endDate });
  }

  private parseFormat(format: string): ExportFormat {
    if (format === "pdf" || format === "xlsx" || format === "csv") return format;
    throw new BadRequestException(`Format invalide : ${format}. Utilisez "pdf", "xlsx" ou "csv".`);
  }

  private sendExport(
    res: Response,
    result: { buffer: Buffer; contentType: string; filename: string },
  ): void {
    res.set({
      "Content-Type": result.contentType,
      "Content-Disposition": `attachment; filename="${result.filename}"`,
      "Content-Length": result.buffer.length.toString(),
    });
    res.send(result.buffer);
  }
}
