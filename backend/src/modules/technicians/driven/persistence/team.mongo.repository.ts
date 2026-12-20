import { Injectable } from "@nestjs/common";
import { InjectModel } from "@nestjs/mongoose";
import type { Model } from "mongoose";
import { MongoCollectionRepository } from "../../../../shared/driven/mongo/mongo-collection.repository";
import { AbstractTeamRepository } from "../../ports/driven/team.repository.port";
import type { TeamRecord } from "../../ports/driven/team.record";
import type { TeamDocument } from "./team.schema";

@Injectable()
export class MongoTeamRepository
  extends MongoCollectionRepository<TeamRecord>
  implements AbstractTeamRepository
{
  constructor(@InjectModel("Team", "technicians") model: Model<TeamDocument>) {
    super(model);
  }
}
