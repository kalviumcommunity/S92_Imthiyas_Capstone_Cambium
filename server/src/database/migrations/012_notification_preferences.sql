-- Wave 6: Notification Preferences
-- Additive, idempotent migration: creates notification_preferences table with RLS.

CREATE TABLE IF NOT EXISTS notification_preferences (
  user_id UUID PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  in_app BOOLEAN NOT NULL DEFAULT true,
  email_digest BOOLEAN NOT NULL DEFAULT true,
  mentions BOOLEAN NOT NULL DEFAULT true,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE notification_preferences ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE tablename = 'notification_preferences' AND policyname = 'notification_preferences_owner'
  ) THEN
    CREATE POLICY notification_preferences_owner ON notification_preferences
      USING (user_id::text = current_setting('app.current_user_id', true));
  END IF;
END $$;
