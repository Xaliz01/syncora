import { AbstractMongoRepository } from "../../../../shared/driven/mongo/mongo-collection.repository";
import type { StockLocationRecord } from "./stock-location.record";

export abstract class AbstractStockLocationRepository extends AbstractMongoRepository<StockLocationRecord> {}
