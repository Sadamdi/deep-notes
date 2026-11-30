ALTER TABLE notebooks ADD COLUMN public_edit boolean NOT NULL DEFAULT false;
ALTER TABLE join_requests ADD COLUMN requested_role text NOT NULL DEFAULT 'viewer';
ALTER TABLE join_requests ADD COLUMN decided_at timestamptz;

ALTER TABLE notifications DROP CONSTRAINT notifications_kind_check;
ALTER TABLE notifications ADD CONSTRAINT notifications_kind_check
  CHECK (kind IN ('friend_request', 'friend_accepted', 'workspace_member_added', 'join_request_decision', 'workspace_edit_request'));

CREATE TABLE world_presence (
  notebook_id uuid NOT NULL,
  user_id uuid NOT NULL,
  tab_id uuid NOT NULL,
  pose jsonb NOT NULL,
  last_seen_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (notebook_id, user_id),
  FOREIGN KEY (notebook_id, user_id) REFERENCES notebook_members(notebook_id, user_id) ON DELETE CASCADE
);
