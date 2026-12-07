export const canRequest = (actor: string, owner: string, available: boolean) =>
  available && actor !== owner;
export const canDecideRequest = (status: string, actor: string, owner: string) =>
  status === 'PENDING' && actor === owner;
