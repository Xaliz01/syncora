import { Injectable } from "@nestjs/common";
import { InjectModel } from "@nestjs/mongoose";
import type { Model } from "mongoose";
import { MongoCollectionRepository } from "../../../../shared/driven/mongo/mongo-collection.repository";
import { AbstractStockMovementRepository } from "../../ports/driven/stock-movement.repository.port";
import type { StockMovementRecord } from "../../ports/driven/stock-movement.record";
import type { StockMovementDocument } from "./stock-movement.schema";

@Injectable()
export class MongoStockMovementRepository
  extends MongoCollectionRepository<StockMovementRecord>
  implements AbstractStockMovementRepository
{
  constructor(@InjectModel("StockMovement", "stock") model: Model<StockMovementDocument>) {
    super(model);
  }
}
