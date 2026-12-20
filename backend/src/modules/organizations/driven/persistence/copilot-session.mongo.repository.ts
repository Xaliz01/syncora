import { Injectable } from "@nestjs/common";
import { InjectModel } from "@nestjs/mongoose";
import type { Model } from "mongoose";
import { MongoCollectionRepository } from "../../../../shared/driven/mongo/mongo-collection.repository";
import { AbstractCopilotSessionRepository } from "../../ports/driven/copilot-session.repository.port";
import type { CopilotSessionRecord } from "../../ports/driven/copilot-session.record";
import type { CopilotSessionDocument } from "./copilot-session.schema";

@Injectable()
export class MongoCopilotSessionRepository
  extends MongoCollectionRepository<CopilotSessionRecord>
  implements AbstractCopilotSessionRepository
{
  constructor(
    @InjectModel("CopilotSession", "organizations") model: Model<CopilotSessionDocument>,
  ) {
    super(model);
  }
}
