import { Injectable } from "@nestjs/common";
import { InjectModel } from "@nestjs/mongoose";
import type { Model } from "mongoose";
import { MongoCollectionRepository } from "../../../../shared/driven/mongo/mongo-collection.repository";
import { AbstractInvoiceSequenceRepository } from "../../ports/driven/invoice-sequence.repository.port";
import type { InvoiceSequenceRecord } from "../../ports/driven/invoice-sequence.record";
import type { InvoiceSequenceDocument } from "./invoice-sequence.schema";

@Injectable()
export class MongoInvoiceSequenceRepository
  extends MongoCollectionRepository<InvoiceSequenceRecord>
  implements AbstractInvoiceSequenceRepository
{
  constructor(@InjectModel("InvoiceSequence", "billing") model: Model<InvoiceSequenceDocument>) {
    super(model);
  }
}
