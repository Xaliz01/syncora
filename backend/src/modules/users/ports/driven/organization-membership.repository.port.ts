import { AbstractMongoRepository } from "../../../../shared/driven/mongo/mongo-collection.repository";
import type { OrganizationMembershipRecord } from "./organization-membership.record";

export abstract class AbstractOrganizationMembershipRepository extends AbstractMongoRepository<OrganizationMembershipRecord> {}
