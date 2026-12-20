import { Injectable } from "@nestjs/common";
import { InjectModel } from "@nestjs/mongoose";
import type { Model } from "mongoose";
import { MongoCollectionRepository } from "../../../../shared/driven/mongo/mongo-collection.repository";
import { AbstractStockLocationRepository } from "../../ports/driven/stock-location.repository.port";
import type { StockLocationRecord } from "../../ports/driven/stock-location.record";
import type { StockLocationDocument } from "./stock-location.schema";

@Injectable()
export class MongoStockLocationRepository
  extends MongoCollectionRepository<StockLocationRecord>
  implements AbstractStockLocationRepository
{
  constructor(@InjectModel("StockLocation", "stock") model: Model<StockLocationDocument>) {
    super(model);
  }
}
