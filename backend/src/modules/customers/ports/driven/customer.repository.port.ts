import type { CustomerRecord } from "./customer.record";

export type CustomerQuery = Record<string, unknown>;

export type CustomerFindOptions = {
  sort?: Record<string, 1 | -1>;
  skip?: number;
  limit?: number;
};

export abstract class AbstractCustomerRepository {
  abstract create(data: Record<string, unknown>): Promise<CustomerRecord>;
  abstract find(query: CustomerQuery, options?: CustomerFindOptions): Promise<CustomerRecord[]>;
  abstract count(query: CustomerQuery): Promise<number>;
  abstract findOne(query: CustomerQuery): Promise<CustomerRecord | null>;
  abstract findOneAndUpdate(
    query: CustomerQuery,
    update: Record<string, unknown>,
  ): Promise<CustomerRecord | null>;
  abstract save(record: CustomerRecord): Promise<CustomerRecord>;
  abstract deleteMany(query: CustomerQuery): Promise<number>;
  abstract updateMany(query: CustomerQuery, update: Record<string, unknown>): Promise<void>;
  abstract isValidId(id: string): boolean;
  abstract newId(): string;
}
