import { Injectable } from "@nestjs/common";
import { InjectModel } from "@nestjs/mongoose";
import type { Model } from "mongoose";
import { MongoCollectionRepository } from "../../../../shared/driven/mongo/mongo-collection.repository";
import { AbstractInvitationRepository } from "../../ports/driven/invitation.repository.port";
import type { InvitationRecord } from "../../ports/driven/invitation.record";
import type { InvitationDocument } from "./invitation.schema";

@Injectable()
export class MongoInvitationRepository
  extends MongoCollectionRepository<InvitationRecord>
  implements AbstractInvitationRepository
{
  constructor(@InjectModel("Invitation", "permissions") model: Model<InvitationDocument>) {
    super(model);
  }
}
