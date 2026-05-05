const Database = require('better-sqlite3');
const path = require('path');
const fs = require('fs');
const bcrypt = require('bcryptjs');

const DB_DIR = __dirname;
fs.mkdirSync(DB_DIR, { recursive: true });

const db = new Database(path.join(DB_DIR, 'atas.db'));

db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id            INTEGER PRIMARY KEY AUTOINCREMENT,
    name          TEXT    NOT NULL,
    email         TEXT    UNIQUE NOT NULL,
    password_hash TEXT,
    google_id     TEXT,
    role          TEXT    NOT NULL DEFAULT 'user',
    active        INTEGER NOT NULL DEFAULT 1,
    created_at    DATETIME DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS atas (
    id              INTEGER PRIMARY KEY AUTOINCREMENT,
    orgao_sigla     TEXT    NOT NULL,
    num_ata         INTEGER NOT NULL,
    num_ata_fmt     TEXT    NOT NULL,
    ano             INTEGER NOT NULL,
    empresa_cnpj    TEXT    NOT NULL,
    empresa_nome    TEXT    NOT NULL,
    num_processo    TEXT,
    num_pregao      TEXT,
    secretaria      TEXT,
    objeto          TEXT,
    data_assinatura TEXT,
    data_homologacao TEXT,
    valor_total     REAL    NOT NULL DEFAULT 0,
    generated_by    INTEGER,
    generated_at    DATETIME DEFAULT CURRENT_TIMESTAMP,
    ata_data_json   TEXT,
    FOREIGN KEY(generated_by) REFERENCES users(id)
  );

  CREATE UNIQUE INDEX IF NOT EXISTS idx_atas_unique
    ON atas(orgao_sigla, num_ata, ano);

  CREATE TABLE IF NOT EXISTS audit_log (
    id         INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id    INTEGER,
    action     TEXT    NOT NULL,
    details    TEXT,
    ip_address TEXT,
    timestamp  DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY(user_id) REFERENCES users(id)
  );
`);

function seedMasterUser() {
  const email = process.env.MASTER_EMAIL || 'admin@cha-de-alegria.pe.gov.br';
  if (db.prepare('SELECT id FROM users WHERE email = ?').get(email)) return;
  const password = process.env.MASTER_PASSWORD || 'Admin@2026!';
  const hash = bcrypt.hashSync(password, 12);
  const name = process.env.MASTER_NAME || 'Administrador';
  db.prepare('INSERT INTO users (name, email, password_hash, role) VALUES (?, ?, ?, ?)').run(name, email, hash, 'master');
  console.log(`✅ Usuário master criado: ${email}`);
}

seedMasterUser();

module.exports = db;
