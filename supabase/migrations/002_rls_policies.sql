-- HEXED Party Game - Supabase Row Level Security (RLS) Policies

ALTER TABLE profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE user_roles ENABLE ROW LEVEL SECURITY;
ALTER TABLE question_categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE questions ENABLE ROW LEVEL SECURITY;
ALTER TABLE rooms ENABLE ROW LEVEL SECURITY;
ALTER TABLE room_players ENABLE ROW LEVEL SECURITY;
ALTER TABLE game_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE game_rounds ENABLE ROW LEVEL SECURITY;
ALTER TABLE answers ENABLE ROW LEVEL SECURITY;
ALTER TABLE answer_evaluations ENABLE ROW LEVEL SECURITY;
ALTER TABLE scores ENABLE ROW LEVEL SECURITY;
ALTER TABLE achievements ENABLE ROW LEVEL SECURITY;
ALTER TABLE player_achievements ENABLE ROW LEVEL SECURITY;
ALTER TABLE player_statistics ENABLE ROW LEVEL SECURITY;
ALTER TABLE website_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE scoring_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE daily_challenges ENABLE ROW LEVEL SECURITY;
ALTER TABLE daily_challenge_results ENABLE ROW LEVEL SECURITY;
ALTER TABLE admin_activity_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE ai_evaluation_cache ENABLE ROW LEVEL SECURITY;

-- Helper function to check developer/admin role
CREATE OR REPLACE FUNCTION is_developer(uid UUID)
RETURNS BOOLEAN AS $$
  SELECT EXISTS (
    SELECT 1 FROM user_roles
    WHERE user_id = uid AND role IN ('developer', 'admin')
  );
$$ LANGUAGE sql SECURITY DEFINER STABLE;

-- Public readable settings & reference data
CREATE POLICY "Public read website_settings" ON website_settings FOR SELECT USING (TRUE);
CREATE POLICY "Developers update website_settings" ON website_settings FOR ALL USING (is_developer(auth.uid()));

CREATE POLICY "Public read scoring_settings" ON scoring_settings FOR SELECT USING (TRUE);
CREATE POLICY "Developers update scoring_settings" ON scoring_settings FOR ALL USING (is_developer(auth.uid()));

CREATE POLICY "Public read enabled categories" ON question_categories FOR SELECT USING (is_enabled = TRUE OR is_developer(auth.uid()));
CREATE POLICY "Developers manage categories" ON question_categories FOR ALL USING (is_developer(auth.uid()));

CREATE POLICY "Public read enabled questions" ON questions FOR SELECT USING (is_enabled = TRUE OR is_developer(auth.uid()));
CREATE POLICY "Developers manage questions" ON questions FOR ALL USING (is_developer(auth.uid()));

-- Profiles & Stats
CREATE POLICY "Public read basic profiles" ON profiles FOR SELECT USING (TRUE);
CREATE POLICY "Users update own profile" ON profiles FOR UPDATE USING (auth.uid() = id);
CREATE POLICY "Developers manage profiles" ON profiles FOR ALL USING (is_developer(auth.uid()));

CREATE POLICY "Public read player_statistics" ON player_statistics FOR SELECT USING (TRUE);
CREATE POLICY "Public read achievements" ON achievements FOR SELECT USING (TRUE);
CREATE POLICY "Public read player_achievements" ON player_achievements FOR SELECT USING (TRUE);

-- Roles & Admin Logs (Developer-only)
CREATE POLICY "Users read own role" ON user_roles FOR SELECT USING (auth.uid() = user_id OR is_developer(auth.uid()));
CREATE POLICY "Developers manage roles" ON user_roles FOR ALL USING (is_developer(auth.uid()));
CREATE POLICY "Developers read admin logs" ON admin_activity_logs FOR SELECT USING (is_developer(auth.uid()));
CREATE POLICY "Developers insert admin logs" ON admin_activity_logs FOR INSERT WITH CHECK (is_developer(auth.uid()));

-- Multiplayer Rooms & Game State (writes enforced via Edge Functions / server service role)
CREATE POLICY "Public read open rooms" ON rooms FOR SELECT USING (visibility != 'locked' OR is_developer(auth.uid()));
CREATE POLICY "Public read room players" ON room_players FOR SELECT USING (TRUE);
CREATE POLICY "Public read game sessions" ON game_sessions FOR SELECT USING (TRUE);
CREATE POLICY "Public read game rounds" ON game_rounds FOR SELECT USING (TRUE);
CREATE POLICY "Public read answers after round ends" ON answers FOR SELECT USING (
  EXISTS (SELECT 1 FROM game_rounds r WHERE r.id = round_id AND r.status = 'results') OR is_developer(auth.uid())
);
CREATE POLICY "Public read evaluations" ON answer_evaluations FOR SELECT USING (TRUE);
CREATE POLICY "Public read scores" ON scores FOR SELECT USING (TRUE);

-- Daily Challenges
CREATE POLICY "Public read daily challenges" ON daily_challenges FOR SELECT USING (is_active = TRUE OR is_developer(auth.uid()));
CREATE POLICY "Developers manage daily challenges" ON daily_challenges FOR ALL USING (is_developer(auth.uid()));
CREATE POLICY "Public read daily results" ON daily_challenge_results FOR SELECT USING (TRUE);

-- AI Cache (server/developer only)
CREATE POLICY "Developers read ai cache" ON ai_evaluation_cache FOR SELECT USING (is_developer(auth.uid()));
