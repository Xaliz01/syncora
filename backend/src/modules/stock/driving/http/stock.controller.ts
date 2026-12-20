import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Put,
  Query,
  UseGuards,
} from "@nestjs/common";
import { JwtAuthGuard } from "../../../../shared/driving/http/jwt-auth.guard";
import {
  RequirePermissionGuard,
  RequirePermissions,
  RequireAnyPermissions,
} from "../../../../shared/driving/http/require-permission.guard";
import { SubscriptionAccessGuard } from "../../../../shared/driving/http/subscription-access.guard";
import { CurrentUser } from "../../../../shared/driving/http/current-user.decorator";
import { NotifyEntity } from "../../../../shared/driving/http/notify-entity.decorator";
import { parsePaginationQueryParams } from "@planwise/shared";
import type { AuthUser } from "@planwise/shared";
import { AbstractStockGatewayService } from "../../ports/driving/stock.gateway.service.port";
import type {
  AddInterventionArticleUsageForOrgBody,
  CreateArticleForOrgBody,
  CreateArticleMovementForOrgBody,
  CreatePrestationForOrgBody,
  CreateStockLocationForOrgBody,
  CreateStockTransferForOrgBody,
  SetInterventionPrestationUsagesForOrgBody,
  UpdateArticleForOrgBody,
  UpdatePrestationForOrgBody,
  UpdateStockLocationForOrgBody,
} from "../../ports/driving/stock.gateway.service.port";

@Controller("stock")
@UseGuards(JwtAuthGuard, SubscriptionAccessGuard, RequirePermissionGuard)
export class StockController {
  constructor(private readonly stockService: AbstractStockGatewayService) {}

  // ── Articles ──

  @Post("articles")
  @RequirePermissions("stock.articles.create")
  @NotifyEntity({ type: "article", labelField: "name" })
  async createArticle(@CurrentUser() user: AuthUser, @Body() body: CreateArticleForOrgBody) {
    return this.stockService.createArticle(user, body);
  }

  @Get("articles")
  @RequirePermissions("stock.articles.read")
  async listArticles(
    @CurrentUser() user: AuthUser,
    @Query("search") search?: string,
    @Query("lowStockOnly") lowStockOnly?: string,
    @Query("activeOnly") activeOnly?: string,
    @Query("locationId") locationId?: string,
    @Query("limit") limit?: string,
    @Query("offset") offset?: string,
  ) {
    const pagination = parsePaginationQueryParams(limit, offset);
    return this.stockService.listArticles(user, {
      search,
      lowStockOnly: lowStockOnly === "true",
      activeOnly: activeOnly === undefined ? true : activeOnly === "true",
      locationId,
      ...pagination,
    });
  }

  @Get("articles/:articleId")
  @RequirePermissions("stock.articles.read")
  async getArticle(@CurrentUser() user: AuthUser, @Param("articleId") articleId: string) {
    return this.stockService.getArticle(user, articleId);
  }

  @Patch("articles/:articleId")
  @RequirePermissions("stock.articles.update")
  @NotifyEntity({ type: "article", labelField: "name" })
  async updateArticle(
    @CurrentUser() user: AuthUser,
    @Param("articleId") articleId: string,
    @Body() body: UpdateArticleForOrgBody,
  ) {
    return this.stockService.updateArticle(user, articleId, body);
  }

  @Delete("articles/:articleId")
  @RequirePermissions("stock.articles.delete")
  @NotifyEntity({ type: "article", idParam: "articleId" })
  async deleteArticle(@CurrentUser() user: AuthUser, @Param("articleId") articleId: string) {
    return this.stockService.deleteArticle(user, articleId);
  }

  // ── Prestations ──

  @Post("prestations")
  @RequirePermissions("prestations.create")
  async createPrestation(@CurrentUser() user: AuthUser, @Body() body: CreatePrestationForOrgBody) {
    return this.stockService.createPrestation(user, body);
  }

  @Get("prestations")
  @RequirePermissions("prestations.read")
  async listPrestations(
    @CurrentUser() user: AuthUser,
    @Query("search") search?: string,
    @Query("activeOnly") activeOnly?: string,
    @Query("limit") limit?: string,
    @Query("offset") offset?: string,
  ) {
    const pagination = parsePaginationQueryParams(limit, offset);
    return this.stockService.listPrestations(user, {
      search,
      activeOnly: activeOnly === undefined ? true : activeOnly === "true",
      ...pagination,
    });
  }

  @Get("prestations/:prestationId")
  @RequirePermissions("prestations.read")
  async getPrestation(@CurrentUser() user: AuthUser, @Param("prestationId") prestationId: string) {
    return this.stockService.getPrestation(user, prestationId);
  }

  @Patch("prestations/:prestationId")
  @RequirePermissions("prestations.update")
  async updatePrestation(
    @CurrentUser() user: AuthUser,
    @Param("prestationId") prestationId: string,
    @Body() body: UpdatePrestationForOrgBody,
  ) {
    return this.stockService.updatePrestation(user, prestationId, body);
  }

  @Delete("prestations/:prestationId")
  @RequirePermissions("prestations.delete")
  async deletePrestation(
    @CurrentUser() user: AuthUser,
    @Param("prestationId") prestationId: string,
  ) {
    return this.stockService.deletePrestation(user, prestationId);
  }

  // ── Movements ──

  @Post("movements")
  @RequirePermissions("stock.movements.create")
  @NotifyEntity({ type: "stock_movement", labelField: "articleName" })
  async createArticleMovement(
    @CurrentUser() user: AuthUser,
    @Body() body: CreateArticleMovementForOrgBody,
  ) {
    return this.stockService.createArticleMovement(user, body);
  }

  @Get("movements")
  @RequirePermissions("stock.movements.read")
  async listArticleMovements(
    @CurrentUser() user: AuthUser,
    @Query("articleId") articleId?: string,
    @Query("interventionId") interventionId?: string,
    @Query("caseId") caseId?: string,
    @Query("locationId") locationId?: string,
    @Query("limit") limit?: string,
  ) {
    return this.stockService.listArticleMovements(user, {
      articleId,
      interventionId,
      caseId,
      locationId,
      limit: limit ? Number(limit) : undefined,
    });
  }

  // ── Intervention usage ──

  @Post("interventions/:interventionId/articles")
  @RequirePermissions("stock.interventions.create")
  @NotifyEntity({ type: "stock_movement", labelField: "articleName" })
  async addInterventionArticleUsage(
    @CurrentUser() user: AuthUser,
    @Param("interventionId") interventionId: string,
    @Body() body: AddInterventionArticleUsageForOrgBody,
  ) {
    return this.stockService.addInterventionArticleUsage(user, interventionId, body);
  }

  @Get("interventions/:interventionId/usage")
  @RequirePermissions("stock.interventions.read")
  async getInterventionUsage(
    @CurrentUser() user: AuthUser,
    @Param("interventionId") interventionId: string,
  ) {
    return this.stockService.getInterventionUsage(user, interventionId);
  }

  @Get("interventions/:interventionId/prestations")
  @RequirePermissions("stock.interventions.read")
  async listInterventionPrestationUsages(
    @CurrentUser() user: AuthUser,
    @Param("interventionId") interventionId: string,
  ) {
    return this.stockService.listInterventionPrestationUsages(user, interventionId);
  }

  @Put("interventions/:interventionId/prestations")
  @RequirePermissions("stock.interventions.create")
  async setInterventionPrestationUsages(
    @CurrentUser() user: AuthUser,
    @Param("interventionId") interventionId: string,
    @Body() body: SetInterventionPrestationUsagesForOrgBody,
  ) {
    return this.stockService.setInterventionPrestationUsages(user, interventionId, body);
  }

  @Get("intervention-prestation-usages")
  @RequirePermissions("stock.interventions.read")
  async listCaseInterventionPrestationUsages(
    @CurrentUser() user: AuthUser,
    @Query("caseId") caseId: string,
  ) {
    return this.stockService.listCaseInterventionPrestationUsages(user, caseId);
  }

  // ── Stock locations ──

  @Post("locations")
  @RequirePermissions("stock.locations.create")
  @NotifyEntity({ type: "stock_location", labelField: "name" })
  async createStockLocation(
    @CurrentUser() user: AuthUser,
    @Body() body: CreateStockLocationForOrgBody,
  ) {
    return this.stockService.createStockLocation(user, body);
  }

  @Get("locations")
  @RequireAnyPermissions(
    "stock.locations.read",
    "stock.interventions.read",
    "stock.interventions.create",
  )
  async listStockLocations(@CurrentUser() user: AuthUser) {
    return this.stockService.listStockLocations(user);
  }

  @Get("locations/:locationId")
  @RequirePermissions("stock.locations.read")
  async getStockLocation(@CurrentUser() user: AuthUser, @Param("locationId") locationId: string) {
    return this.stockService.getStockLocation(user, locationId);
  }

  @Patch("locations/:locationId")
  @RequirePermissions("stock.locations.update")
  @NotifyEntity({ type: "stock_location", labelField: "name" })
  async updateStockLocation(
    @CurrentUser() user: AuthUser,
    @Param("locationId") locationId: string,
    @Body() body: UpdateStockLocationForOrgBody,
  ) {
    return this.stockService.updateStockLocation(user, locationId, body);
  }

  @Delete("locations/:locationId")
  @RequirePermissions("stock.locations.delete")
  @NotifyEntity({ type: "stock_location", idParam: "locationId" })
  async deleteStockLocation(
    @CurrentUser() user: AuthUser,
    @Param("locationId") locationId: string,
  ) {
    return this.stockService.deleteStockLocation(user, locationId);
  }

  // ── Transfers ──

  @Post("transfers")
  @RequirePermissions("stock.transfers.create")
  @NotifyEntity({ type: "stock_transfer", labelField: "articleName" })
  async createStockTransfer(
    @CurrentUser() user: AuthUser,
    @Body() body: CreateStockTransferForOrgBody,
  ) {
    return this.stockService.createStockTransfer(user, body);
  }
}
