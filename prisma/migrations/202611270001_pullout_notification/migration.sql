-- Add PULLOUT_LOGGED to NotificationKind so suppliers are notified when a branch logs a bad order, expiry, or recall pullout.
ALTER TYPE "NotificationKind" ADD VALUE IF NOT EXISTS 'PULLOUT_LOGGED';
