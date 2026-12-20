import type { OrderGiverRecord } from "./customer.record";
import type { CustomerFindOptions, CustomerQuery } from "./customer.repository.port";

export abstract class AbstractOrderGiverRepository {
  abstract create(data: Record<string, unknown>): Promise<OrderGiverRecord>;
  abstract find(query: CustomerQuery, options?: CustomerFindOptions): Promise<OrderGiverRecord[]>;
  abstract count(query: CustomerQuery): Promise<number>;
  abstract findOne(query: CustomerQuery): Promise<OrderGiverRecord | null>;
  abstract findOneAndUpdate(
    query: CustomerQuery,
    update: Record<string, unknown>,
  ): Promise<OrderGiverRecord | null>;
  abstract save(record: OrderGiverRecord): Promise<OrderGiverRecord>;
  abstract deleteMany(query: CustomerQuery): Promise<number>;
  abstract isValidId(id: string): boolean;
}
