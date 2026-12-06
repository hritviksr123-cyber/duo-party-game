-- DUO Upgrade Migration 004
-- Adds generated_answers, ai_generation_jobs, question_history, player_submissions,
-- rarity_statistics, reported_answers, and soft-delete / confidence columns.

ALTER TABLE questions ADD COLUMN IF NOT EXISTS deleted_at TIMESTAMPTZ;
ALTER TABLE answer_evaluations ADD COLUMN IF NOT EXISTS confidence NUMERIC(4,3) DEFAULT 0.85;
ALTER TABLE answer_evaluations ADD COLUMN IF NOT EXISTS was_generated BOOLEAN DEFAULT FALSE;
ALTER TABLE answer_evaluations ADD COLUMN IF NOT EXISTS similar_answers JSONB DEFAULT '[]'::jsonb;

-- Generated Answers (AI pre-generated & admin-curated diverse answer pool per question)
CREATE TABLE IF NOT EXISTS generated_answers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  question_id UUID NOT NULL REFERENCES questions(id) ON DELETE CASCADE,
  original_answer TEXT NOT NULL,
  normalized_answer TEXT NOT NULL,
  equivalence_group TEXT NOT NULL,
  explanation TEXT NOT NULL DEFAULT '',
  rarity_score INTEGER NOT NULL CHECK (rarity_score BETWEEN 0 AND 100),
  rarity_category TEXT NOT NULL,
  confidence NUMERIC(4,3) NOT NULL DEFAULT 0.85,
  alternative_spellings JSONB NOT NULL DEFAULT '[]'::jsonb,
  status TEXT NOT NULL DEFAULT 'approved' CHECK (status IN ('approved', 'pending', 'rejected')),
  is_manual BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(question_id, equivalence_group)
);

CREATE INDEX IF NOT EXISTS idx_gen_answers_question ON generated_answers(question_id);
CREATE INDEX IF NOT EXISTS idx_gen_answers_status ON generated_answers(status);

-- Asynchronous AI Generation Jobs
CREATE TABLE IF NOT EXISTS ai_generation_jobs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  question_id UUID NOT NULL REFERENCES questions(id) ON DELETE CASCADE,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'processing', 'completed', 'failed')),
  generated_count INTEGER NOT NULL DEFAULT 0,
  error_message TEXT,
  attempts INTEGER NOT NULL DEFAULT 0,
  provider TEXT DEFAULT 'auto',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  started_at TIMESTAMPTZ,
  completed_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_ai_jobs_question ON ai_generation_jobs(question_id);
CREATE INDEX IF NOT EXISTS idx_ai_jobs_status ON ai_generation_jobs(status);

-- Question History Audit Trail
CREATE TABLE IF NOT EXISTS question_history (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  question_id UUID REFERENCES questions(id) ON DELETE SET NULL,
  action TEXT NOT NULL CHECK (action IN ('created', 'updated', 'activated', 'deactivated', 'deleted')),
  changed_by UUID REFERENCES profiles(id) ON DELETE SET NULL,
  snapshot JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Player Submissions Log (tracks generated vs dynamic submissions for calibration)
CREATE TABLE IF NOT EXISTS player_submissions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  question_id UUID REFERENCES questions(id) ON DELETE SET NULL,
  round_id UUID REFERENCES game_rounds(id) ON DELETE SET NULL,
  player_token TEXT NOT NULL,
  profile_id UUID REFERENCES profiles(id) ON DELETE SET NULL,
  raw_answer TEXT NOT NULL,
  normalized_answer TEXT NOT NULL,
  equivalence_group TEXT NOT NULL,
  is_valid BOOLEAN NOT NULL DEFAULT TRUE,
  was_generated BOOLEAN NOT NULL DEFAULT FALSE,
  rarity_score INTEGER NOT NULL DEFAULT 0,
  rarity_category TEXT NOT NULL DEFAULT '',
  submitted_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_player_sub_q ON player_submissions(question_id);

-- Historical Rarity Calibration Statistics (anti-manipulation via unique player tracking)
CREATE TABLE IF NOT EXISTS rarity_statistics (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  question_id UUID NOT NULL REFERENCES questions(id) ON DELETE CASCADE,
  equivalence_group TEXT NOT NULL,
  normalized_answer TEXT NOT NULL,
  total_submissions INTEGER NOT NULL DEFAULT 0,
  unique_players INTEGER NOT NULL DEFAULT 0,
  unique_player_tokens JSONB NOT NULL DEFAULT '[]'::jsonb,
  ai_base_rarity INTEGER NOT NULL DEFAULT 50,
  calibrated_rarity INTEGER NOT NULL DEFAULT 50,
  last_updated TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(question_id, equivalence_group)
);

CREATE INDEX IF NOT EXISTS idx_rarity_stats_q ON rarity_statistics(question_id);

-- Reported Answers Moderation Queue
CREATE TABLE IF NOT EXISTS reported_answers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  evaluation_id UUID REFERENCES answer_evaluations(id) ON DELETE SET NULL,
  question_id UUID REFERENCES questions(id) ON DELETE SET NULL,
  raw_answer TEXT NOT NULL,
  reported_by TEXT NOT NULL,
  reason TEXT NOT NULL DEFAULT 'Disputed validity or rarity',
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'resolved', 'dismissed')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- RLS Policies for new tables
ALTER TABLE generated_answers ENABLE ROW LEVEL SECURITY;
ALTER TABLE ai_generation_jobs ENABLE ROW LEVEL SECURITY;
ALTER TABLE question_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE player_submissions ENABLE ROW LEVEL SECURITY;
ALTER TABLE rarity_statistics ENABLE ROW LEVEL SECURITY;
ALTER TABLE reported_answers ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Developers manage generated_answers" ON generated_answers FOR ALL USING (is_developer(auth.uid()));
CREATE POLICY "Developers manage ai_generation_jobs" ON ai_generation_jobs FOR ALL USING (is_developer(auth.uid()));
CREATE POLICY "Developers read question_history" ON question_history FOR SELECT USING (is_developer(auth.uid()));
CREATE POLICY "Developers read player_submissions" ON player_submissions FOR SELECT USING (is_developer(auth.uid()));
CREATE POLICY "Public read rarity_statistics" ON rarity_statistics FOR SELECT USING (TRUE);
CREATE POLICY "Developers manage reported_answers" ON reported_answers FOR ALL USING (is_developer(auth.uid()));
