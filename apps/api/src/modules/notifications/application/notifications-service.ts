import { readCutoff } from '../domain/notification';
import { Slice3Service } from '../../../platform/application/slice3-service';
import {
  string as s,
  epoch as t,
  type Call,
} from '../../../platform/application/slice3-operation-ports';
export class NotificationsService extends Slice3Service {
  async run(c: Call): Promise<unknown> {
    const actor = this.actor(c),
      o = c.operation;
    if (o === 'listOwnNotifications' || o === 'getUnreadCount')
      return this.repo.list(o, actor, c.params, c.query);
    if (o === 'readOwnNotification') {
      const r = await this.row('notification', c.params.notificationId!);
      this.allow(r.user_id === actor.id);
      return this.mutation(c, 'NOTIFICATION', c.params.notificationId!, []);
    }
    const cutoff = readCutoff(t(c.body, 'readBefore'), this.clock.now());
    this.state(Number.isFinite(cutoff) && cutoff <= this.clock.now(), 'INVALID_CUTOFF');
    const result = await this.mutation(c, 'NOTIFICATION', actor.id, [], { cutoff });
    const count = await this.repo.get('unreadCount', actor.id);
    return {
      changedCount: result.replayed ? 0 : result.currentVersion,
      unreadCount: Number(count?.count ?? 0),
      readBefore: s(c.body, 'readBefore'),
      replayed: result.replayed,
    };
  }
}
