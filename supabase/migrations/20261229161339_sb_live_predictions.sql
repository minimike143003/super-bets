-- Historical and scheduled publications remain pre-match by default.
-- Store an immutable-at-publication match snapshot, not an inferred live score.
ALTER TABLE public.predictions
  ADD COLUMN prediction_mode text NOT NULL DEFAULT 'PRE',
  ADD COLUMN live_moment text,
  ADD COLUMN live_home_score integer,
  ADD COLUMN live_away_score integer,
  ADD CONSTRAINT predictions_publication_mode_check CHECK (
    (prediction_mode = 'PRE' AND live_moment IS NULL AND live_home_score IS NULL AND live_away_score IS NULL)
    OR (prediction_mode = 'LIVE' AND live_moment IS NOT NULL AND char_length(btrim(live_moment)) BETWEEN 1 AND 24
        AND live_home_score IS NOT NULL AND live_away_score IS NOT NULL
        AND live_home_score BETWEEN 0 AND 999 AND live_away_score BETWEEN 0 AND 999)
  );
ALTER TABLE public.vip_predictions
  ADD COLUMN prediction_mode text NOT NULL DEFAULT 'PRE',
  ADD COLUMN live_moment text,
  ADD COLUMN live_home_score integer,
  ADD COLUMN live_away_score integer,
  ADD CONSTRAINT vip_predictions_publication_mode_check CHECK (
    (prediction_mode = 'PRE' AND live_moment IS NULL AND live_home_score IS NULL AND live_away_score IS NULL)
    OR (prediction_mode = 'LIVE' AND live_moment IS NOT NULL AND char_length(btrim(live_moment)) BETWEEN 1 AND 24
        AND live_home_score IS NOT NULL AND live_away_score IS NOT NULL
        AND live_home_score BETWEEN 0 AND 999 AND live_away_score BETWEEN 0 AND 999)
  );
