import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { InjectModel } from "@nestjs/mongoose";
import { Model } from "mongoose";
import {
  activeDocumentFilter,
  clampPagination,
  type AddInterventionArticleUsageBody,
  type ArticleResponse,
  type ArticlesListResponse,
  type CreateArticleBody,
  type CreateArticleMovementBody,
  type CreateStockTransferBody,
  type InterventionArticleUsageResponse,
  type StockMovementResponse,
  type StockMovementType,
  type UpdateArticleBody,
} from "@planwise/shared";
import type { ArticleDocument } from "../driven/persistence/article.schema";
import type { StockMovementDocument } from "../driven/persistence/stock-movement.schema";
import { AbstractArticleStockService } from "../ports/driving/article-stock.service.port";
import { AbstractStockLocationService } from "../ports/driving/stock-location.service.port";
import { toArticleResponse } from "./mappers/article.mapper";
import { toStockMovementResponse } from "./mappers/stock-movement.mapper";
import {
  normalizeArticleReference,
  ensureNonNegativeNumber,
  ensureStrictlyPositiveNumber,
  isDuplicateKeyError,
} from "./utils/validation.utils";

@Injectable()
export class ArticleStockService extends AbstractArticleStockService {
  constructor(
    @InjectModel("Article", "stock")
    private readonly articleModel: Model<ArticleDocument>,
    @InjectModel("StockMovement", "stock")
    private readonly stockMovementModel: Model<StockMovementDocument>,
    private readonly stockLocationService: AbstractStockLocationService,
  ) {
    super();
  }

  async createArticle(body: CreateArticleBody): Promise<ArticleResponse> {
    const name = body.name?.trim();
    if (!name) throw new BadRequestException("Article name is required");
    const reference = normalizeArticleReference(body.reference);
    if (!reference) throw new BadRequestException("Article reference is required");

    const initialStock = ensureNonNegativeNumber(body.initialStock ?? 0, "initialStock");
    const reorderPoint = ensureNonNegativeNumber(body.reorderPoint ?? 0, "reorderPoint");
    const targetStock = ensureNonNegativeNumber(
      body.targetStock ?? Math.max(initialStock, reorderPoint),
      "targetStock",
    );
    if (targetStock < reorderPoint) {
      throw new BadRequestException("targetStock must be greater than or equal to reorderPoint");
    }

    const defaultPrice =
      body.defaultPrice !== undefined && body.defaultPrice !== null
        ? ensureNonNegativeNumber(body.defaultPrice, "defaultPrice")
        : undefined;

    const locationId = body.locationId
      ? await this.stockLocationService.resolveLocationId(body.organizationId, body.locationId)
      : await this.stockLocationService.getDefaultLocationId(body.organizationId);

    const locationStocks: { locationId: string; quantity: number }[] = [];
    if (initialStock > 0 && locationId) {
      locationStocks.push({ locationId, quantity: initialStock });
    }

    try {
      const now = new Date();
      const doc = await this.articleModel.create({
        organizationId: body.organizationId,
        name,
        reference,
        description: body.description?.trim() || undefined,
        unit: body.unit?.trim() || "unité",
        defaultPrice,
        stockQuantity: initialStock,
        reorderPoint,
        targetStock,
        isActive: body.isActive ?? true,
        lastMovementAt: initialStock > 0 ? now : undefined,
        locationStocks,
        isTestData: body.isTestData === true,
      });

      if (initialStock > 0) {
        const locationName = locationId
          ? await this.stockLocationService.getLocationName(body.organizationId, locationId)
          : undefined;
        await this.stockMovementModel.create({
          organizationId: body.organizationId,
          articleId: doc._id.toString(),
          articleName: doc.name,
          articleReference: doc.reference,
          movementType: "in",
          quantity: initialStock,
          previousStock: 0,
          newStock: initialStock,
          reason: "initial_stock",
          locationId: locationId || undefined,
          locationName,
        });
      }

      return toArticleResponse(doc);
    } catch (err: unknown) {
      if (isDuplicateKeyError(err)) {
        throw new ConflictException("An article with this reference already exists");
      }
      throw err;
    }
  }

  async listArticles(
    organizationId: string,
    filters?: {
      search?: string;
      lowStockOnly?: boolean;
      activeOnly?: boolean;
      locationId?: string;
      limit?: number;
      offset?: number;
    },
  ): Promise<ArticlesListResponse> {
    const query: Record<string, unknown> = { organizationId, ...activeDocumentFilter };
    const activeOnly = filters?.activeOnly ?? true;
    if (activeOnly) query.isActive = true;
    if (filters?.search) {
      query.$or = [
        { name: { $regex: filters.search, $options: "i" } },
        { reference: { $regex: filters.search, $options: "i" } },
      ];
    }
    if (filters?.lowStockOnly) {
      query.$expr = { $lte: ["$stockQuantity", "$reorderPoint"] };
    }
    if (filters?.locationId) {
      query["locationStocks.locationId"] = filters.locationId;
    }

    const { limit, offset } = clampPagination({
      limit: filters?.limit,
      offset: filters?.offset,
    });

    const [total, docs] = await Promise.all([
      this.articleModel.countDocuments(query).exec(),
      this.articleModel.find(query).sort({ name: 1 }).skip(offset).limit(limit).exec(),
    ]);

    return { articles: docs.map((doc) => toArticleResponse(doc)), total };
  }

  async getArticle(id: string, organizationId: string): Promise<ArticleResponse> {
    const doc = await this.articleModel
      .findOne({ _id: id, organizationId, ...activeDocumentFilter })
      .exec();
    if (!doc) throw new NotFoundException("Article not found");
    return toArticleResponse(doc);
  }

  async updateArticle(id: string, body: UpdateArticleBody): Promise<ArticleResponse> {
    const doc = await this.articleModel
      .findOne({ _id: id, organizationId: body.organizationId, ...activeDocumentFilter })
      .exec();
    if (!doc) throw new NotFoundException("Article not found");

    if (body.name !== undefined) {
      const name = body.name.trim();
      if (!name) throw new BadRequestException("Article name cannot be empty");
      doc.name = name;
    }
    if (body.reference !== undefined) {
      const reference = normalizeArticleReference(body.reference);
      if (!reference) throw new BadRequestException("Article reference cannot be empty");
      doc.reference = reference;
    }
    if (body.description !== undefined) {
      doc.description = body.description?.trim() || undefined;
    }
    if (body.unit !== undefined) {
      const unit = body.unit.trim();
      if (!unit) throw new BadRequestException("Unit cannot be empty");
      doc.unit = unit;
    }
    if (body.defaultPrice !== undefined) {
      doc.defaultPrice =
        body.defaultPrice === null
          ? undefined
          : ensureNonNegativeNumber(body.defaultPrice, "defaultPrice");
    }
    if (body.reorderPoint !== undefined) {
      doc.reorderPoint = ensureNonNegativeNumber(body.reorderPoint, "reorderPoint");
    }
    if (body.targetStock !== undefined) {
      doc.targetStock = ensureNonNegativeNumber(body.targetStock, "targetStock");
    }
    if (body.isActive !== undefined) {
      doc.isActive = body.isActive;
    }
    if (doc.targetStock < doc.reorderPoint) {
      throw new BadRequestException("targetStock must be greater than or equal to reorderPoint");
    }

    try {
      await doc.save();
      return toArticleResponse(doc);
    } catch (err: unknown) {
      if (isDuplicateKeyError(err)) {
        throw new ConflictException("An article with this reference already exists");
      }
      throw err;
    }
  }

  async deleteArticle(id: string, organizationId: string): Promise<{ deleted: true }> {
    const doc = await this.articleModel
      .findOneAndUpdate(
        { _id: id, organizationId, ...activeDocumentFilter },
        { $set: { isActive: false, deletedAt: new Date() } },
        { new: true },
      )
      .exec();
    if (!doc) throw new NotFoundException("Article not found");
    return { deleted: true };
  }

  async createArticleMovement(body: CreateArticleMovementBody): Promise<StockMovementResponse> {
    const movementType = body.movementType;
    if (!["in", "out", "adjustment"].includes(movementType)) {
      throw new BadRequestException("Unsupported movement type");
    }
    const quantity =
      movementType === "adjustment"
        ? ensureNonNegativeNumber(body.quantity, "quantity")
        : ensureStrictlyPositiveNumber(body.quantity, "quantity");

    const locationId = body.locationId
      ? await this.stockLocationService.resolveLocationId(body.organizationId, body.locationId)
      : await this.stockLocationService.getDefaultLocationId(body.organizationId);

    const { movement } = await this.applyStockMovement({
      organizationId: body.organizationId,
      articleId: body.articleId,
      movementType,
      quantity,
      note: body.note,
      reason: body.reason || "manual",
      locationId: locationId || undefined,
      interventionId: body.interventionId,
      caseId: body.caseId,
      actorUserId: body.actorUserId,
      actorUserName: body.actorUserName,
      at: new Date(),
    });
    return movement;
  }

  async addInterventionArticleUsage(
    interventionId: string,
    body: AddInterventionArticleUsageBody,
  ): Promise<StockMovementResponse> {
    const movementType = body.movementType ?? "out";
    const quantity = ensureStrictlyPositiveNumber(body.quantity, "quantity");
    const usageByArticle = await this.getInterventionUsageMap(body.organizationId, interventionId);
    const currentUsage = usageByArticle.get(body.articleId);

    if (movementType === "in") {
      if (!currentUsage || currentUsage.consumedQuantity <= 0) {
        throw new BadRequestException(
          "Cannot return an article that has not been consumed on this intervention",
        );
      }
      if (currentUsage.returnedQuantity + quantity > currentUsage.consumedQuantity) {
        throw new BadRequestException(
          "Returned quantity cannot exceed already consumed quantity for this intervention",
        );
      }
    }

    const locationId = body.locationId
      ? await this.stockLocationService.resolveLocationId(body.organizationId, body.locationId)
      : await this.stockLocationService.getDefaultLocationId(body.organizationId);

    const { movement } = await this.applyStockMovement({
      organizationId: body.organizationId,
      articleId: body.articleId,
      movementType,
      quantity,
      note: body.note,
      reason: "intervention_usage",
      locationId: locationId || undefined,
      interventionId,
      caseId: body.caseId,
      actorUserId: body.actorUserId,
      actorUserName: body.actorUserName,
      at: new Date(),
    });
    return movement;
  }

  async listArticleMovements(
    organizationId: string,
    filters?: {
      articleId?: string;
      interventionId?: string;
      caseId?: string;
      locationId?: string;
      limit?: number;
    },
  ): Promise<StockMovementResponse[]> {
    const query: Record<string, unknown> = { organizationId };
    if (filters?.articleId) query.articleId = filters.articleId;
    if (filters?.interventionId) query.interventionId = filters.interventionId;
    if (filters?.caseId) query.caseId = filters.caseId;
    if (filters?.locationId) {
      query.$or = [
        { locationId: filters.locationId },
        { destinationLocationId: filters.locationId },
      ];
    }
    const limit = Math.min(Math.max(filters?.limit ?? 50, 1), 200);

    const docs = await this.stockMovementModel
      .find(query)
      .sort({ createdAt: -1 })
      .limit(limit)
      .exec();
    return docs.map((doc) => toStockMovementResponse(doc));
  }

  async getInterventionUsage(
    organizationId: string,
    interventionId: string,
  ): Promise<InterventionArticleUsageResponse[]> {
    return [...(await this.getInterventionUsageMap(organizationId, interventionId)).values()];
  }

  async createStockTransfer(body: CreateStockTransferBody): Promise<StockMovementResponse> {
    const quantity = ensureStrictlyPositiveNumber(body.quantity, "quantity");
    if (body.sourceLocationId === body.destinationLocationId) {
      throw new BadRequestException("Source and destination locations must be different");
    }

    await this.stockLocationService.resolveLocationId(body.organizationId, body.sourceLocationId);
    await this.stockLocationService.resolveLocationId(
      body.organizationId,
      body.destinationLocationId,
    );

    const baseFilter = {
      _id: body.articleId,
      organizationId: body.organizationId,
      isActive: true,
      ...activeDocumentFilter,
    };

    const article = await this.articleModel.findOne(baseFilter).exec();
    if (!article) throw new NotFoundException("Article not found");

    const sourceEntry = (article.locationStocks ?? []).find(
      (ls) => ls.locationId === body.sourceLocationId,
    );
    const sourceQty = sourceEntry?.quantity ?? 0;
    if (sourceQty < quantity) {
      throw new ConflictException("Insufficient stock at source location");
    }

    await this.articleModel.findOneAndUpdate(
      { ...baseFilter, "locationStocks.locationId": body.sourceLocationId },
      {
        $inc: { "locationStocks.$.quantity": -quantity },
        $set: { lastMovementAt: new Date() },
      },
    );

    const destEntry = (article.locationStocks ?? []).find(
      (ls) => ls.locationId === body.destinationLocationId,
    );
    if (destEntry) {
      await this.articleModel.findOneAndUpdate(
        { ...baseFilter, "locationStocks.locationId": body.destinationLocationId },
        { $inc: { "locationStocks.$.quantity": quantity } },
      );
    } else {
      await this.articleModel.findOneAndUpdate(baseFilter, {
        $push: { locationStocks: { locationId: body.destinationLocationId, quantity } },
      });
    }

    const sourceName = await this.stockLocationService.getLocationName(
      body.organizationId,
      body.sourceLocationId,
    );
    const destName = await this.stockLocationService.getLocationName(
      body.organizationId,
      body.destinationLocationId,
    );

    const movementDoc = await this.stockMovementModel.create({
      organizationId: body.organizationId,
      articleId: article._id.toString(),
      articleName: article.name,
      articleReference: article.reference,
      movementType: "transfer",
      quantity,
      previousStock: article.stockQuantity,
      newStock: article.stockQuantity,
      note: body.note,
      reason: "transfer",
      locationId: body.sourceLocationId,
      locationName: sourceName,
      destinationLocationId: body.destinationLocationId,
      destinationLocationName: destName,
      actorUserId: body.actorUserId,
      actorUserName: body.actorUserName,
    });

    return toStockMovementResponse(movementDoc);
  }

  async purgeTestData(organizationId: string): Promise<void> {
    const testArticles = await this.articleModel
      .find({ organizationId, isTestData: true })
      .select("_id")
      .exec();
    const articleIds = testArticles.map((a) => a._id.toString());
    if (articleIds.length > 0) {
      await this.stockMovementModel.deleteMany({ organizationId, articleId: { $in: articleIds } });
    }
    await this.articleModel.deleteMany({ organizationId, isTestData: true }).exec();
  }

  private async getInterventionUsageMap(
    organizationId: string,
    interventionId: string,
  ): Promise<Map<string, InterventionArticleUsageResponse>> {
    const docs = await this.stockMovementModel
      .find({ organizationId, interventionId })
      .sort({ createdAt: 1 })
      .exec();
    const usageMap = new Map<string, InterventionArticleUsageResponse>();
    for (const doc of docs) {
      const entry = usageMap.get(doc.articleId) ?? {
        articleId: doc.articleId,
        articleName: doc.articleName,
        articleReference: doc.articleReference,
        unit: "unité",
        consumedQuantity: 0,
        returnedQuantity: 0,
        netQuantity: 0,
        lastMovementAt: undefined,
      };

      if (doc.movementType === "out") {
        entry.consumedQuantity += doc.quantity;
      } else if (doc.movementType === "in") {
        entry.returnedQuantity += doc.quantity;
      }
      entry.netQuantity = Math.max(entry.consumedQuantity - entry.returnedQuantity, 0);
      entry.lastMovementAt = doc.get("createdAt")?.toISOString();
      usageMap.set(doc.articleId, entry);
    }
    return usageMap;
  }

  private async applyStockMovement(params: {
    organizationId: string;
    articleId: string;
    movementType: StockMovementType;
    quantity: number;
    note?: string;
    reason?: string;
    locationId?: string;
    interventionId?: string;
    caseId?: string;
    actorUserId?: string;
    actorUserName?: string;
    at: Date;
  }): Promise<{
    movement: StockMovementResponse;
  }> {
    const baseFilter = {
      _id: params.articleId,
      organizationId: params.organizationId,
      isActive: true,
      ...activeDocumentFilter,
    };

    let previousDoc: ArticleDocument | null = null;
    let newStock = 0;
    let movementQuantity = params.quantity;

    if (params.movementType === "out") {
      previousDoc = await this.articleModel
        .findOneAndUpdate(
          {
            ...baseFilter,
            stockQuantity: { $gte: params.quantity },
          },
          {
            $inc: { stockQuantity: -params.quantity },
            $set: { lastMovementAt: params.at },
          },
          { new: false },
        )
        .exec();
      if (!previousDoc) {
        throw new ConflictException("Insufficient stock or unknown/inactive article");
      }
      newStock = previousDoc.stockQuantity - params.quantity;
    } else if (params.movementType === "in") {
      previousDoc = await this.articleModel
        .findOneAndUpdate(
          baseFilter,
          {
            $inc: { stockQuantity: params.quantity },
            $set: { lastMovementAt: params.at },
          },
          { new: false },
        )
        .exec();
      if (!previousDoc) {
        throw new NotFoundException("Article not found");
      }
      newStock = previousDoc.stockQuantity + params.quantity;
    } else {
      previousDoc = await this.articleModel
        .findOneAndUpdate(
          baseFilter,
          {
            $set: { stockQuantity: params.quantity, lastMovementAt: params.at },
          },
          { new: false },
        )
        .exec();
      if (!previousDoc) {
        throw new NotFoundException("Article not found");
      }
      newStock = params.quantity;
      movementQuantity = Math.abs(params.quantity - previousDoc.stockQuantity);
    }

    if (params.locationId) {
      await this.updateLocationStock(
        params.organizationId,
        params.articleId,
        params.locationId,
        params.movementType,
        params.quantity,
      );
    }

    const locationName = params.locationId
      ? await this.stockLocationService.getLocationName(params.organizationId, params.locationId)
      : undefined;

    const movementDoc = await this.stockMovementModel.create({
      organizationId: params.organizationId,
      articleId: previousDoc._id.toString(),
      articleName: previousDoc.name,
      articleReference: previousDoc.reference,
      movementType: params.movementType,
      quantity: movementQuantity,
      previousStock: previousDoc.stockQuantity,
      newStock,
      note: params.note,
      reason: params.reason,
      locationId: params.locationId,
      locationName,
      interventionId: params.interventionId,
      caseId: params.caseId,
      actorUserId: params.actorUserId,
      actorUserName: params.actorUserName,
    });

    return {
      movement: toStockMovementResponse(movementDoc),
    };
  }

  private async updateLocationStock(
    organizationId: string,
    articleId: string,
    locationId: string,
    movementType: StockMovementType,
    quantity: number,
  ): Promise<void> {
    const baseFilter = {
      _id: articleId,
      organizationId,
      ...activeDocumentFilter,
    };

    const article = await this.articleModel.findOne(baseFilter).exec();
    if (!article) return;

    const locationStocks = article.locationStocks ?? [];
    const existingEntry = locationStocks.find((ls) => ls.locationId === locationId);
    const tracksLocations = locationStocks.length > 0;

    if (movementType === "out") {
      if (!tracksLocations) return;
      const available = existingEntry?.quantity ?? 0;
      if (available < quantity) {
        throw new ConflictException("Stock insuffisant à cet emplacement");
      }
      await this.articleModel.findOneAndUpdate(
        {
          ...baseFilter,
          "locationStocks.locationId": locationId,
          "locationStocks.quantity": { $gte: quantity },
        },
        { $inc: { "locationStocks.$.quantity": -quantity } },
      );
    } else if (movementType === "in") {
      if (existingEntry) {
        await this.articleModel.findOneAndUpdate(
          { ...baseFilter, "locationStocks.locationId": locationId },
          { $inc: { "locationStocks.$.quantity": quantity } },
        );
      } else {
        await this.articleModel.findOneAndUpdate(baseFilter, {
          $push: { locationStocks: { locationId, quantity } },
        });
      }
    } else if (movementType === "adjustment") {
      if (existingEntry) {
        await this.articleModel.findOneAndUpdate(
          { ...baseFilter, "locationStocks.locationId": locationId },
          { $set: { "locationStocks.$.quantity": quantity } },
        );
      } else {
        await this.articleModel.findOneAndUpdate(baseFilter, {
          $push: { locationStocks: { locationId, quantity } },
        });
      }
    }
  }
}
