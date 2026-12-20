import { AbstractMongoRepository } from "../../../../shared/driven/mongo/mongo-collection.repository";
import type { StockMovementRecord } from "./stock-movement.record";

export abstract class AbstractStockMovementRepository extends AbstractMongoRepository<StockMovementRecord> {}
