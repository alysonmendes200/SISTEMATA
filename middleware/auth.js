function requireAuth(req, res, next) {
  if (req.isAuthenticated()) return next();
  const isJson = req.xhr || (req.headers.accept || '').includes('application/json');
  if (isJson) return res.status(401).json({ error: 'Não autenticado' });
  res.redirect('/login.html');
}

function requireMaster(req, res, next) {
  if (req.isAuthenticated() && req.user.role === 'master') return next();
  const isJson = req.xhr || (req.headers.accept || '').includes('application/json');
  if (isJson) return res.status(403).json({ error: 'Acesso restrito ao administrador' });
  res.redirect('/app.html');
}

module.exports = { requireAuth, requireMaster };
