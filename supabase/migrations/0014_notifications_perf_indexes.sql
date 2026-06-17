create index if not exists idx_notifications_user_created_at
on notifications (user_id, created_at desc);

create index if not exists idx_notifications_pending_created_at
on notifications (created_at asc)
where status = 'pending';
