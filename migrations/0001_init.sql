PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS admins (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  username TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS categories (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  slug TEXT NOT NULL UNIQUE,
  description TEXT,
  seo_title TEXT,
  meta_description TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS posts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  title TEXT NOT NULL,
  slug TEXT NOT NULL UNIQUE,
  excerpt TEXT,
  content_html TEXT,
  featured_image TEXT,
  status TEXT NOT NULL DEFAULT 'draft' CHECK(status IN ('draft','published','scheduled')),
  published_at TEXT,
  is_featured INTEGER NOT NULL DEFAULT 0,
  seo_title TEXT,
  meta_description TEXT,
  canonical_url TEXT,
  views INTEGER NOT NULL DEFAULT 0,
  author_id INTEGER REFERENCES admins(id) ON DELETE SET NULL,
  primary_category_id INTEGER REFERENCES categories(id) ON DELETE SET NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX idx_posts_status_published ON posts(status, published_at DESC);
CREATE INDEX idx_posts_slug ON posts(slug);
CREATE INDEX idx_posts_primary_category ON posts(primary_category_id);

CREATE TABLE IF NOT EXISTS post_categories (
  post_id INTEGER NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
  category_id INTEGER NOT NULL REFERENCES categories(id) ON DELETE CASCADE,
  PRIMARY KEY (post_id, category_id)
);

CREATE INDEX idx_post_categories_category ON post_categories(category_id);

CREATE TABLE IF NOT EXISTS important_links (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  post_id INTEGER NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
  label TEXT NOT NULL,
  url TEXT NOT NULL,
  sort_order INTEGER NOT NULL DEFAULT 0
);

CREATE INDEX idx_important_links_post ON important_links(post_id);

CREATE TABLE IF NOT EXISTS latest_updates (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  title TEXT NOT NULL,
  link TEXT,
  is_active INTEGER NOT NULL DEFAULT 1,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS media (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  url TEXT NOT NULL,
  filename TEXT,
  size INTEGER,
  mime TEXT,
  alt_text TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS website_settings (
  key TEXT PRIMARY KEY,
  value TEXT
);

CREATE TABLE IF NOT EXISTS admin_sessions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  admin_id INTEGER NOT NULL REFERENCES admins(id) ON DELETE CASCADE,
  token_hash TEXT NOT NULL UNIQUE,
  csrf_token TEXT NOT NULL,
  ip TEXT,
  user_agent TEXT,
  expires_at INTEGER NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX idx_admin_sessions_expires ON admin_sessions(expires_at);

CREATE TABLE IF NOT EXISTS login_attempts (
  ip TEXT PRIMARY KEY,
  attempts INTEGER NOT NULL DEFAULT 0,
  locked_until INTEGER NOT NULL DEFAULT 0,
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- Seed default categories
INSERT OR IGNORE INTO categories (name, slug, description) VALUES
('Latest Jobs', 'latest-jobs', 'Latest government job notifications and vacancies.'),
('Sarkari Results', 'sarkari-results', 'Government exam results and merit lists.'),
('Admit Cards', 'admit-cards', 'Admit cards and hall tickets for government exams.'),
('Answer Keys', 'answer-keys', 'Official answer keys and response sheets.'),
('Sarkari Yojana', 'sarkari-yojana', 'Government schemes and yojana updates.'),
('Scholarships', 'scholarships', 'Scholarship updates and application details.'),
('Admissions', 'admissions', 'Admission notifications and counselling updates.'),
('Private Jobs', 'private-jobs', 'Private sector job vacancies.'),
('Upcoming Jobs', 'upcoming-jobs', 'Upcoming government job notifications.'),
('Documents', 'documents', 'Important documents and certificates information.');

-- Seed default settings
INSERT OR IGNORE INTO website_settings (key, value) VALUES
('site_name', 'Umesh Talks'),
('tagline', 'Sarkari Naukri, Latest Jobs & Private Job Updates'),
('logo_url', '/logo.svg'),
('favicon_url', '/logo.svg'),
('description', 'Umesh Talks provides latest Sarkari Naukri, Result, Admit Card, Scholarship, Admission and Sarkari Yojana updates.'),
('footer_about', 'Umesh Talks is an independent education and information portal for Sarkari Naukri, Results, Admit Cards, Scholarships and Yojana updates.'),
('contact_email', 'contact@example.com'),
('contact_phone', ''),
('contact_address', 'India'),
('facebook', ''),
('telegram', ''),
('instagram', ''),
('youtube', ''),
('twitter', ''),
('seo_title', 'Umesh Talks - Sarkari Naukri, Latest Jobs, Results & Admit Cards'),
('seo_description', 'Get latest Sarkari Naukri, government job notifications, results, admit cards, answer keys, scholarships and Sarkari Yojana updates.'),
('google_site_verification', ''),
('nav_items', '[{"label":"Home","url":"/"},{"label":"Sarkari Yojana","url":"/category/sarkari-yojana"},{"label":"Sarkari Jobs","url":"/category/latest-jobs"},{"label":"Pvt Jobs","url":"/category/private-jobs"},{"label":"Documents","url":"/category/documents"},{"label":"About Us","url":"/about"},{"label":"Contact Us","url":"/contact"}]');
