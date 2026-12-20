import { AbstractMongoRepository } from "../../../../shared/driven/mongo/mongo-collection.repository";
import type { TechnicianRecord } from "./technician.record";

export abstract class AbstractTechnicianRepository extends AbstractMongoRepository<TechnicianRecord> {}
