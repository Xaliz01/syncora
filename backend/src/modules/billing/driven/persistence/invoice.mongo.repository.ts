import { Injectable } from "@nestjs/common";
import { InjectModel } from "@nestjs/mongoose";
import type { Model } from "mongoose";
import { MongoCollectionRepository } from "../../../../shared/driven/mongo/mongo-collection.repository";
import { AbstractInvoiceRepository } from "../../ports/driven/invoice.repository.port";
import type { InvoiceRecord } from "../../ports/driven/invoice.record";
import type { InvoiceDocument } from "./invoice.schema";

@Injectable()
export class MongoInvoiceRepository
  extends MongoCollectionRepository<InvoiceRecord>
  implements AbstractInvoiceRepository
{
  constructor(@InjectModel("Invoice", "billing") model: Model<InvoiceDocument>) {
    super(model);
  }
}
