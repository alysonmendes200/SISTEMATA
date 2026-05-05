async function call(method, path, body = null) {
  const opts = { method, headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' }, credentials: 'same-origin' };
  if (body) opts.body = JSON.stringify(body);
  const resp = await fetch(path, opts);
  if (resp.status === 401) { window.location.href = '/login.html'; throw new Error('Sessão expirada'); }
  const data = await resp.json().catch(() => ({}));
  if (!resp.ok) throw new Error(data.error || `HTTP ${resp.status}`);
  return data;
}

export const api = {
  me:              ()       => call('GET', '/auth/me'),
  login:           (e, p)  => call('POST', '/auth/login', { email: e, password: p }),
  logout:          ()       => call('POST', '/auth/logout'),

  getNumeracao:    (orgao) => call('GET', `/api/atas/numeracao/${orgao}`),
  salvarAtas:      (atas)  => call('POST', '/api/atas', { atas }),
  getAtas:         (p={})  => call('GET', '/api/atas?' + new URLSearchParams(p)),

  getRelatorio:    (p={})  => call('GET', '/api/reports/por-secretaria?' + new URLSearchParams(p)),
  getAuditoria:    (p={})  => call('GET', '/api/reports/auditoria?' + new URLSearchParams(p)),
  getUsuarios:     ()       => call('GET', '/api/reports/usuarios'),
  criarUsuario:    (d)     => call('POST', '/api/reports/usuarios', d),
  atualizarUsuario:(id,d)  => call('PATCH', `/api/reports/usuarios/${id}`, d),
};
