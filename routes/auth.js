const express = require('express');
const passport = require('passport');
const db = require('../database/db');
const router = express.Router();

router.post('/login', (req, res, next) => {
  passport.authenticate('local', (err, user, info) => {
    if (err) return next(err);
    if (!user) return res.status(401).json({ error: info?.message || 'Credenciais inválidas' });
    req.logIn(user, err => {
      if (err) return next(err);
      db.prepare('INSERT INTO audit_log (user_id, action, ip_address) VALUES (?, ?, ?)').run(user.id, 'LOGIN', req.ip);
      res.json({ ok: true, user: { id: user.id, name: user.name, email: user.email, role: user.role } });
    });
  })(req, res, next);
});

router.post('/logout', (req, res, next) => {
  const userId = req.user?.id;
  req.logout(err => {
    if (err) return next(err);
    if (userId) db.prepare('INSERT INTO audit_log (user_id, action, ip_address) VALUES (?, ?, ?)').run(userId, 'LOGOUT', req.ip);
    res.json({ ok: true });
  });
});

router.get('/me', (req, res) => {
  if (!req.isAuthenticated()) return res.status(401).json({ error: 'Não autenticado' });
  const { id, name, email, role } = req.user;
  res.json({ id, name, email, role });
});

if (process.env.GOOGLE_CLIENT_ID) {
  router.get('/google', passport.authenticate('google', { scope: ['profile', 'email'] }));
  router.get('/google/callback',
    passport.authenticate('google', { failureRedirect: '/login.html?erro=google' }),
    (req, res) => {
      db.prepare('INSERT INTO audit_log (user_id, action, ip_address) VALUES (?, ?, ?)').run(req.user.id, 'LOGIN_GOOGLE', req.ip);
      res.redirect('/app.html');
    }
  );
}

module.exports = router;
