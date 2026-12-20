import { Injectable } from "@nestjs/common";
import { InjectModel } from "@nestjs/mongoose";
import type { Model } from "mongoose";
import { MongoCollectionRepository } from "../../../../shared/driven/mongo/mongo-collection.repository";
import { AbstractDocumentRepository } from "../../ports/driven/document.repository.port";
import type { StoredDocumentRecord } from "../../ports/driven/document.record";
import type { DocumentRecord } from "./document.schema";

@Injectable()
export class MongoDocumentRepository
  extends MongoCollectionRepository<StoredDocumentRecord>
  implements AbstractDocumentRepository
{
  constructor(@InjectModel("DocumentRecord", "documents") documentModel: Model<DocumentRecord>) {
    super(documentModel);
  }
}
