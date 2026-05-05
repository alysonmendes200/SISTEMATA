require('dotenv').config();
const express = require('express');
const session = require('express-session');
const passport = require('passport');
const LocalStrategy = require('passport-local').Strategy;
const bcrypt = require('bcryptjs');
const path = require('path');
const db = require('./database/db');

const app = express();

const SQLiteStore = require('connect-sqlite3')(session);

app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true }));

app.use(session({
  store: new SQLiteStore({
    db: 'sessions.db',
    dir: path.join(__dirname, 'database')
  }),
  secret: process.env.SESSION_SECRET || 'ata-srp-inseguro-mude-no-env',
  resave: false,
  saveUninitialized: false,
  cookie: {
    maxAge: 8 * 60 * 60 * 1000,
    httpOnly: true,
    sameSite: 'lax'
  }
}));

app.use(passport.initialize());
app.use(passport.session());

// ─── Estratégia Local ────────────────────────────────────────────────────────
passport.use(new LocalStrategy({ usernameField: 'email' }, (email, password, done) => {
  const user = db.prepare('SELECT * FROM users WHERE email = ? AND active = 1').get(email);
  if (!user) return done(null, false, { message: 'E-mail não encontrado' });
  if (!user.password_hash) return done(null, false, { message: 'Use o login com Google para esta conta' });
  if (!bcrypt.compareSync(password, user.password_hash)) return done(null, false, { message: 'Senha incorreta' });
  return done(null, user);
}));

// ─── Google OAuth (opcional) ─────────────────────────────────────────────────
if (process.env.GOOGLE_CLIENT_ID) {
  const GoogleStrategy = require('passport-google-oauth20').Strategy;
  passport.use(new GoogleStrategy({
    clientID: process.env.GOOGLE_CLIENT_ID,
    clientSecret: process.env.GOOGLE_CLIENT_SECRET,
    callbackURL: process.env.GOOGLE_CALLBACK_URL || 'http://localhost:3000/auth/google/callback'
  }, (accessToken, refreshToken, profile, done) => {
    const email = profile.emails?.[0]?.value;
    if (!email) return done(null, false, { message: 'E-mail não disponível na conta Google' });
    let user = db.prepare('SELECT * FROM users WHERE google_id = ? OR email = ?').get(profile.id, email);
    if (!user) {
      const r = db.prepare('INSERT INTO users (name, email, google_id, role) VALUES (?, ?, ?, ?)').run(profile.displayName, email, profile.id, 'user');
      user = db.prepare('SELECT * FROM users WHERE id = ?').get(r.lastInsertRowid);
    } else if (!user.google_id) {
      db.prepare('UPDATE users SET google_id = ? WHERE id = ?').run(profile.id, user.id);
    }
    if (!user.active) return done(null, false, { message: 'Conta desativada. Contacte o administrador.' });
    return done(null, user);
  }));
}

passport.serializeUser((user, done) => done(null, user.id));
passport.deserializeUser((id, done) => {
  const user = db.prepare('SELECT * FROM users WHERE id = ?').get(id);
  done(null, user || false);
});

// ─── Rotas ───────────────────────────────────────────────────────────────────
app.use('/auth', require('./routes/auth'));
app.use('/api/atas', require('./routes/atas'));
app.use('/api/reports', require('./routes/reports'));

// ─── Estático ────────────────────────────────────────────────────────────────
app.use(express.static(path.join(__dirname, 'public')));

// Redireciona raiz conforme autenticação
app.get('/', (req, res) => res.redirect(req.isAuthenticated() ? '/app.html' : '/login.html'));

// 404
app.use((req, res) => res.status(404).send('Página não encontrada'));

// Tratamento de erros
app.use((err, req, res, next) => {
  console.error(err);
  res.status(500).json({ error: 'Erro interno do servidor' });
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log('');
  console.log('╔══════════════════════════════════════════════════════╗');
  console.log('║   Gerador de Ata SRP — Prefeitura de Chã de Alegria ║');
  console.log('╠══════════════════════════════════════════════════════╣');
  console.log(`║  Acesse: http://localhost:${PORT}                      ║`);
  console.log(`║  Master: ${(process.env.MASTER_EMAIL || 'admin@cha-de-alegria.pe.gov.br').padEnd(41)}║`);
  console.log('╚══════════════════════════════════════════════════════╝');
  console.log('');
});
