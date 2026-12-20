import { AbstractMongoRepository } from "../../../../shared/driven/mongo/mongo-collection.repository";
import type { InvitationRecord } from "./invitation.record";

export abstract class AbstractInvitationRepository extends AbstractMongoRepository<InvitationRecord> {}
