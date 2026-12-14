-- Allow retirement only of a detached profile avatar. Listing images and private
-- evidence retain the original immutable CLAIMED state and ownership history.
DROP TRIGGER media_state_transition;
CREATE TRIGGER media_state_transition
BEFORE UPDATE OF state,claimed_entity_id,claimed_at,abandoned_at ON media_objects
WHEN (OLD.state='ABANDONED' AND (NEW.state<>'ABANDONED' OR NEW.abandoned_at IS NOT OLD.abandoned_at))
 OR (OLD.state='CLAIMED' AND (NEW.state<>'CLAIMED'
  OR NEW.claimed_entity_id IS NOT OLD.claimed_entity_id OR NEW.claimed_at IS NOT OLD.claimed_at)
  AND NOT (OLD.context='PROFILE' AND NEW.state='ABANDONED'
    AND NOT EXISTS(SELECT 1 FROM users_profiles p WHERE p.photo_id=OLD.id)))
BEGIN SELECT RAISE(ABORT,'MEDIA_STATE_IMMUTABLE'); END;
