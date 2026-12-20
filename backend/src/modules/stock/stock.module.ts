import { Module } from "@nestjs/common";
import { MongooseModule } from "@nestjs/mongoose";
import { ArticleSchema } from "./driven/persistence/article.schema";
import { PrestationSchema } from "./driven/persistence/prestation.schema";
import { StockMovementSchema } from "./driven/persistence/stock-movement.schema";
import { StockLocationSchema } from "./driven/persistence/stock-location.schema";
import { InterventionPrestationUsageSchema } from "./driven/persistence/intervention-prestation-usage.schema";
import { AbstractArticleStockService } from "./ports/driving/article-stock.service.port";
import { AbstractPrestationService } from "./ports/driving/prestation.service.port";
import { AbstractStockLocationService } from "./ports/driving/stock-location.service.port";
import { AbstractStockDataImportService } from "./ports/driving/stock-data-import.service.port";
import { AbstractInterventionPrestationUsageService } from "./ports/driving/intervention-prestation-usage.service.port";
import { ArticleStockService } from "./domain/article-stock.service";
import { PrestationService } from "./domain/prestation.service";
import { StockLocationService } from "./domain/stock-location.service";
import { StockDataImportService } from "./domain/stock-data-import.service";
import { InterventionPrestationUsageService } from "./domain/intervention-prestation-usage.service";
import { AbstractArticleRepository } from "./ports/driven/article.repository.port";
import { MongoArticleRepository } from "./driven/persistence/article.mongo.repository";
import { AbstractInterventionPrestationUsageRepository } from "./ports/driven/intervention-prestation-usage.repository.port";
import { MongoInterventionPrestationUsageRepository } from "./driven/persistence/intervention-prestation-usage.mongo.repository";
import { AbstractPrestationRepository } from "./ports/driven/prestation.repository.port";
import { MongoPrestationRepository } from "./driven/persistence/prestation.mongo.repository";
import { AbstractStockLocationRepository } from "./ports/driven/stock-location.repository.port";
import { MongoStockLocationRepository } from "./driven/persistence/stock-location.mongo.repository";
import { AbstractStockMovementRepository } from "./ports/driven/stock-movement.repository.port";
import { MongoStockMovementRepository } from "./driven/persistence/stock-movement.mongo.repository";
import { AbstractStockGatewayService } from "./ports/driving/stock.gateway.service.port";
import { StockGatewayService } from "./domain/stock.gateway.service";

@Module({
  imports: [
    MongooseModule.forFeature(
      [
        { name: "Article", schema: ArticleSchema },
        { name: "Prestation", schema: PrestationSchema },
        { name: "StockMovement", schema: StockMovementSchema },
        { name: "StockLocation", schema: StockLocationSchema },
        { name: "InterventionPrestationUsage", schema: InterventionPrestationUsageSchema },
      ],
      "stock",
    ),
  ],
  providers: [
    { provide: AbstractArticleRepository, useClass: MongoArticleRepository },
    {
      provide: AbstractInterventionPrestationUsageRepository,
      useClass: MongoInterventionPrestationUsageRepository,
    },
    { provide: AbstractPrestationRepository, useClass: MongoPrestationRepository },
    { provide: AbstractStockLocationRepository, useClass: MongoStockLocationRepository },
    { provide: AbstractStockMovementRepository, useClass: MongoStockMovementRepository },
    { provide: AbstractArticleStockService, useClass: ArticleStockService },
    { provide: AbstractPrestationService, useClass: PrestationService },
    { provide: AbstractStockLocationService, useClass: StockLocationService },
    { provide: AbstractStockDataImportService, useClass: StockDataImportService },
    {
      provide: AbstractInterventionPrestationUsageService,
      useClass: InterventionPrestationUsageService,
    },
    { provide: AbstractStockGatewayService, useClass: StockGatewayService },
  ],
  exports: [
    AbstractArticleStockService,
    AbstractPrestationService,
    AbstractStockLocationService,
    AbstractStockDataImportService,
    AbstractInterventionPrestationUsageService,
    AbstractStockGatewayService,
  ],
})
export class StockModule {}
