export const notificationsSlice3Projections: Record<string, string> = {
  notification: 'SELECT * FROM notifications_notifications WHERE id=?',
  emailTask: 'SELECT * FROM notifications_email_tasks WHERE id=?',
  unreadCount:
    'SELECT count(*) AS count FROM notifications_notifications WHERE user_id=? AND read_at IS NULL',
};
