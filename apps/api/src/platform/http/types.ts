import type { Bindings } from '../bindings';
import type { Actor } from '../domain/actor';
export type HttpEnv = { Bindings: Bindings; Variables: { actor: Actor; requestId: string } };
