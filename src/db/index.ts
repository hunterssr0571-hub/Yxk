import Database from 'better-sqlite3';
import { config } from '../config';

const db = new Database(config.dbPath);

function initDb() {
  db.exec(`
    CREATE TABLE IF NOT EXISTS articles (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      source TEXT NOT NULL, -- 'reddit' | 'twitter' | 'exa'
      external_id TEXT UNIQUE NOT NULL,
      title TEXT,
      content TEXT,
      url TEXT NOT NULL,
      author TEXT,
      published_at DATETIME,
      content_hash TEXT,
      
      ai_score INTEGER DEFAULT 0,
      ai_category TEXT, -- 'S', 'A', 'B', 'C'
      ai_summary TEXT,
      
      is_notified INTEGER DEFAULT 0, -- 0 or 1
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );
    
    CREATE INDEX IF NOT EXISTS idx_published_at ON articles(published_at);
    CREATE INDEX IF NOT EXISTS idx_ai_score ON articles(ai_score);

    CREATE TABLE IF NOT EXISTS settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );
    
    -- Removed default llm_model insertion to force user configuration
  `);
  const columns = db.prepare("PRAGMA table_info(articles)").all() as { name: string }[];
  const columnNames = new Set(columns.map(col => col.name));
  if (!columnNames.has('content_hash')) {
    db.exec('ALTER TABLE articles ADD COLUMN content_hash TEXT');
  }
  db.exec('CREATE INDEX IF NOT EXISTS idx_content_hash ON articles(content_hash)');
  console.log('Database initialized');
}

const getDb = () => db;

function clearArticles() {
  const stmt = db.prepare('DELETE FROM articles');
  stmt.run();
}

function getSetting(key: string): string | null {
  const stmt = db.prepare('SELECT value FROM settings WHERE key = ?');
  const row = stmt.get(key) as { value: string } | undefined;
  return row ? row.value : null;
}

function setSetting(key: string, value: string) {
  const stmt = db.prepare('INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)');
  stmt.run(key, value);
}


export { initDb, getDb, clearArticles, getSetting, setSetting };
