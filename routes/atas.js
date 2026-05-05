const express = require('express');
const db = require('../database/db');
const { requireAuth } = require('../middleware/auth');
const router = express.Router();

router.get('/numeracao/:orgao', requireAuth, (req, res) => {
  const ano = new Date().getFullYear();
  const row = db.prepare('SELECT MAX(num_ata) as last FROM atas WHERE orgao_sigla = ? AND ano = ?').get(req.params.orgao, ano);
  const last = row?.last || 0;
  res.json({ orgao: req.params.orgao, ano, last, next: last + 1 });
});

router.post('/', requireAuth, (req, res) => {
  const { atas } = req.body;
  if (!Array.isArray(atas) || atas.length === 0) return res.status(400).json({ error: 'Dados inválidos' });

  const insert = db.prepare(`
    INSERT OR IGNORE INTO atas
    (orgao_sigla, num_ata, num_ata_fmt, ano, empresa_cnpj, empresa_nome,
     num_processo, num_pregao, secretaria, objeto, data_assinatura,
     data_homologacao, valor_total, generated_by, ata_data_json)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  const logAudit = db.prepare('INSERT INTO audit_log (user_id, action, details, ip_address) VALUES (?, ?, ?, ?)');

  try {
    db.transaction(list => {
      for (const a of list) {
        const ano = a.ano || new Date().getFullYear();
        insert.run(
          a.orgao_sigla, a.num_ata, a.num_ata_fmt, ano,
          a.empresa_cnpj, a.empresa_nome,
          a.num_processo || null, a.num_pregao || null,
          a.secretaria || null, a.objeto || null,
          a.data_assinatura || null, a.data_homologacao || null,
          a.valor_total || 0, req.user.id,
          a.ata_data_json ? JSON.stringify(a.ata_data_json) : null
        );
        logAudit.run(
          req.user.id, 'GERAR_ATA',
          `${a.orgao_sigla} Nº ${a.num_ata_fmt}/${ano} — ${a.empresa_nome}`,
          req.ip
        );
      }
    })(atas);
    res.json({ ok: true, count: atas.length });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Erro ao salvar: ' + err.message });
  }
});

router.get('/', requireAuth, (req, res) => {
  const { orgao, secretaria, ano, page = 1, per_page = 50 } = req.query;
  const cond = [], p = [];
  if (orgao) { cond.push('a.orgao_sigla = ?'); p.push(orgao); }
  if (secretaria) { cond.push('a.secretaria LIKE ?'); p.push(`%${secretaria}%`); }
  if (ano) { cond.push('a.ano = ?'); p.push(parseInt(ano)); }
  const where = cond.length ? 'WHERE ' + cond.join(' AND ') : '';
  const offset = (parseInt(page) - 1) * parseInt(per_page);
  const rows = db.prepare(`
    SELECT a.*, u.name as gerado_por
    FROM atas a LEFT JOIN users u ON a.generated_by = u.id
    ${where} ORDER BY a.generated_at DESC LIMIT ? OFFSET ?
  `).all(...p, parseInt(per_page), offset);
  const total = db.prepare(`SELECT COUNT(*) as n FROM atas a ${where}`).get(...p).n;
  res.json({ atas: rows, total, page: parseInt(page), per_page: parseInt(per_page) });
});

module.exports = router;
