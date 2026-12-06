-- HEXED Party Game - Seed Data for Categories, Default Settings, and Achievements

INSERT INTO question_categories (slug, name, description, icon, color, sort_order) VALUES
  ('general-knowledge', 'General Knowledge', 'Everyday facts, words, objects, and common knowledge.', 'sparkles', '#b6f24a', 1),
  ('animals', 'Animals', 'Creatures great, small, feathered, scaly, and microscopic.', 'cat', '#5fd068', 2),
  ('geography', 'Geography', 'Countries, capitals, rivers, mountains, and landmarks.', 'globe', '#4aa3ff', 3),
  ('food', 'Food', 'Dishes, fruits, desserts, ingredients, and drinks.', 'utensils', '#ffa94d', 4),
  ('movies', 'Movies', 'Films, directors, iconic characters, and cinema classics.', 'film', '#ff7bd5', 5),
  ('television', 'Television', 'TV series, sitcoms, animated shows, and streaming hits.', 'tv', '#b86bff', 6),
  ('music', 'Music', 'Genres, instruments, bands, albums, and hits.', 'music', '#ffd43b', 7),
  ('sports', 'Sports', 'Athletics, Olympic events, teams, and equipment.', 'trophy', '#4dabf7', 8),
  ('science', 'Science', 'Elements, planets, physics, biology, and discoveries.', 'atom', '#38d9a9', 9),
  ('history', 'History', 'Civilizations, inventions, leaders, and turning points.', 'scroll', '#e599f7', 10),
  ('video-games', 'Video Games', 'Consoles, indie gems, RPGs, bosses, and power-ups.', 'gamepad-2', '#a9e34b', 11),
  ('technology', 'Technology', 'Programming, gadgets, software, and the internet.', 'cpu', '#74c0fc', 12),
  ('nature', 'Nature', 'Plants, weather, biomes, minerals, and ecosystems.', 'trees', '#69db7c', 13),
  ('pop-culture', 'Pop Culture', 'Memes, trends, fashion, celebrities, and internet lore.', 'flame', '#ff6b6b', 14)
ON CONFLICT (slug) DO NOTHING;

INSERT INTO website_settings (id) VALUES ('default') ON CONFLICT (id) DO NOTHING;
INSERT INTO scoring_settings (id) VALUES ('default') ON CONFLICT (id) DO NOTHING;

INSERT INTO achievements (slug, name, description, category, icon, threshold, reward_tag) VALUES
  ('first_brew', 'First Cauldron', 'Submit your first valid answer in a multiplayer game.', 'brews', 'flask-conical', 1, 'Apprentice'),
  ('rare_find', 'Hidden Ingredient', 'Score a Rare (60+) answer in any round.', 'brews', 'sparkles', 1, 'Forager'),
  ('primordial_pull', 'Primordial Alchemist', 'Score an Extremely Niche (90+) answer.', 'brews', 'crown', 1, 'Primordial'),
  ('jinx_magnet', 'Think Alike', 'Get jinxed with another player for matching answers.', 'jinxes', 'zap', 1, 'Twin'),
  ('stray_cat', 'Stray Cat', 'Complete a full round with zero jinxes.', 'jinxes', 'cat', 1, 'Soloist'),
  ('first_win', 'Grand Brewer', 'Win your first multiplayer match.', 'wins', 'trophy', 1, 'Victor'),
  ('five_wins', 'Master Hexer', 'Win 5 multiplayer matches.', 'wins', 'award', 5, 'Witch'),
  ('daily_streak_3', 'Daily Ritual', 'Complete 3 Daily Brew challenges in a row.', 'daily', 'flame', 3, 'Devoted')
ON CONFLICT (slug) DO NOTHING;
