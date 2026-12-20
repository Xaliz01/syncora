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
    { provide: AbstractArticleStockService, useClass: ArticleStockService },
    { provide: AbstractPrestationService, useClass: PrestationService },
    { provide: AbstractStockLocationService, useClass: StockLocationService },
    { provide: AbstractStockDataImportService, useClass: StockDataImportService },
    {
      provide: AbstractInterventionPrestationUsageService,
      useClass: InterventionPrestationUsageService,
    },
  ],
  exports: [
    AbstractArticleStockService,
    AbstractPrestationService,
    AbstractStockLocationService,
    AbstractStockDataImportService,
    AbstractInterventionPrestationUsageService,
  ],
})
export class StockDomainModule {}
