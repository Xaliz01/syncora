import { AbstractMongoRepository } from "../../../../shared/driven/mongo/mongo-collection.repository";
import type { VehicleRecord } from "./vehicle.record";

export abstract class AbstractVehicleRepository extends AbstractMongoRepository<VehicleRecord> {}
