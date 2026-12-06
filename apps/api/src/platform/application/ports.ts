export interface Clock {
  now(): number;
}
export interface IdGenerator {
  id(): string;
}
// The mutation type is supplied by the adapter; no SDK type enters the core.
export interface UnitOfWork<Mutation, Result = void> {
  execute(mutations: readonly Mutation[]): Promise<Result>;
}
