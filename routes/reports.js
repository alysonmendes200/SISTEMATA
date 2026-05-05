const express = require('express');
const bcrypt = require('bcryptjs');
const db = require('../database/db');
const { requireAuth, requireMaster } = require('../middleware/auth');
const router = express.Router();

router.get('/por-secretaria', requireAuth, (req, res) => {
  const { secretaria, orgao, ano, data_ini, data_fim } = req.query;
  const cond = [], p = [];
  if (secretaria) { cond.push('a.secretaria LIKE ?'); p.push(`%${secretaria}%`); }
  if (orgao) { cond.push('a.orgao_sigla = ?'); p.push(orgao); }
  if (ano) { cond.push('a.ano = ?'); p.push(parseInt(ano)); }
  if (data_ini) { cond.push("date(a.generated_at) >= ?"); p.push(data_ini); }
  if (data_fim) { cond.push("date(a.generated_at) <= ?"); p.push(data_fim); }
  const where = cond.length ? 'WHERE ' + cond.join(' AND ') : '';

  const atas = db.prepare(`
    SELECT a.*, u.name as gerado_por
    FROM atas a LEFT JOIN users u ON a.generated_by = u.id
    ${where} ORDER BY a.orgao_sigla, a.num_ata ASC
  `).all(...p);

  const summary = db.prepare(`
    SELECT orgao_sigla, COUNT(*) as total_atas, SUM(valor_total) as valor_total,
           MIN(num_ata) as primeiro_num, MAX(num_ata) as ultimo_num
    FROM atas a ${where} GROUP BY orgao_sigla
  `).all(...p);

  res.json({ atas, summary });
});

router.get('/auditoria', requireMaster, (req, res) => {
  const { page = 1, per_page = 100 } = req.query;
  const offset = (parseInt(page) - 1) * parseInt(per_page);
  const logs = db.prepare(`
    SELECT al.*, u.name as user_name, u.email as user_email
    FROM audit_log al LEFT JOIN users u ON al.user_id = u.id
    ORDER BY al.timestamp DESC LIMIT ? OFFSET ?
  `).all(parseInt(per_page), offset);
  const total = db.prepare('SELECT COUNT(*) as n FROM audit_log').get().n;
  res.json({ logs, total });
});

router.get('/usuarios', requireMaster, (req, res) => {
  const users = db.prepare(
    'SELECT id, name, email, role, active, created_at FROM users ORDER BY role DESC, name'
  ).all();
  res.json(users);
});

router.post('/usuarios', requireMaster, (req, res) => {
  const { name, email, password, role } = req.body;
  if (!name || !email || !password) return res.status(400).json({ error: 'Campos obrigatórios: name, email, password' });
  const hash = bcrypt.hashSync(password, 12);
  try {
    const r = db.prepare('INSERT INTO users (name, email, password_hash, role) VALUES (?, ?, ?, ?)').run(name, email, hash, role || 'user');
    res.json({ ok: true, id: r.lastInsertRowid });
  } catch (err) {
    if (err.message.includes('UNIQUE')) return res.status(409).json({ error: 'E-mail já cadastrado' });
    res.status(500).json({ error: err.message });
  }
});

router.patch('/usuarios/:id', requireMaster, (req, res) => {
  const { id } = req.params;
  const { role, active, password } = req.body;
  // Impede desativar o próprio master
  if (req.user.id === parseInt(id) && active === false) {
    return res.status(400).json({ error: 'Não é possível desativar a própria conta.' });
  }
  if (role !== undefined) db.prepare('UPDATE users SET role = ? WHERE id = ?').run(role, id);
  if (active !== undefined) db.prepare('UPDATE users SET active = ? WHERE id = ?').run(active ? 1 : 0, id);
  if (password) {
    const hash = bcrypt.hashSync(password, 12);
    db.prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(hash, id);
  }
  res.json({ ok: true });
});

module.exports = router;
