import { api } from './modules/api.js';

// ── Auth (master only) ────────────────────────────────────────────────────────
let usuario = null;
try {
  usuario = await api.me();
  if (usuario.role !== 'master') { window.location.href = '/app.html'; }
  document.getElementById('userNome').textContent = usuario.name.split(' ')[0];
} catch {
  window.location.href = '/login.html';
}

document.getElementById('btnLogout').addEventListener('click', async () => {
  await api.logout().catch(() => {});
  window.location.href = '/login.html';
});

// ── Tabs ──────────────────────────────────────────────────────────────────────
let auditoriaCarregada = false;
document.querySelectorAll('.tab-btn').forEach(btn => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('ativo'));
    document.querySelectorAll('.tab-pane').forEach(p => p.classList.remove('ativo'));
    btn.classList.add('ativo');
    document.getElementById('tab-' + btn.dataset.tab).classList.add('ativo');
    if (btn.dataset.tab === 'auditoria' && !auditoriaCarregada) {
      auditoriaCarregada = true;
      carregarAuditoria();
    }
  });
});

// ── Alertas ───────────────────────────────────────────────────────────────────
function alerta(tipo, msg) {
  const cls = { sucesso: 'alert-sucesso', erro: 'alert-erro', info: 'alert-info' };
  const div = document.getElementById('alertaAdmin');
  div.innerHTML = `<div class="alert ${cls[tipo]}">${msg}</div>`;
  if (tipo !== 'erro') setTimeout(() => { div.innerHTML = ''; }, 5000);
}

// ── Usuários ──────────────────────────────────────────────────────────────────
async function carregarUsuarios() {
  try {
    const users = await api.getUsuarios();
    const tbody = document.getElementById('tbodyUsuarios');
    if (!users.length) { tbody.innerHTML = '<tr><td colspan="6" style="text-align:center;padding:20px">Nenhum usuário cadastrado.</td></tr>'; return; }
    tbody.innerHTML = users.map(u => `
      <tr>
        <td><strong>${u.name}</strong></td>
        <td>${u.email}</td>
        <td><span class="tag ${u.role === 'master' ? 'tag-ouro' : 'tag-azul'}">${u.role === 'master' ? 'Master' : 'Usuário'}</span></td>
        <td><span class="tag ${u.active ? 'tag-verde' : 'tag-azul'}">${u.active ? 'Ativo' : 'Inativo'}</span></td>
        <td style="font-size:.78rem">${u.created_at?.split('T')[0] || '—'}</td>
        <td>
          <div style="display:flex;gap:6px">
            ${u.role !== 'master' ? `<button class="btn btn-secundario btn-sm" onclick="tornarMaster(${u.id})" title="Tornar master">⭐ Master</button>` : ''}
            ${u.active
              ? `<button class="btn btn-perigo btn-sm" onclick="toggleAtivo(${u.id}, false)" title="Desativar">🚫</button>`
              : `<button class="btn btn-secundario btn-sm" onclick="toggleAtivo(${u.id}, true)" title="Ativar">✅</button>`
            }
            <button class="btn btn-secundario btn-sm" onclick="redefinirSenha(${u.id})" title="Redefinir senha">🔑</button>
          </div>
        </td>
      </tr>`
    ).join('');
  } catch (err) {
    alerta('erro', '❌ Erro ao carregar usuários: ' + err.message);
  }
}

window.tornarMaster = async (id) => {
  if (!confirm('Tornar este usuário Master? Ele terá acesso total ao sistema.')) return;
  try { await api.atualizarUsuario(id, { role: 'master' }); alerta('sucesso', '✅ Perfil atualizado.'); carregarUsuarios(); }
  catch (err) { alerta('erro', '❌ ' + err.message); }
};

window.toggleAtivo = async (id, ativo) => {
  const acao = ativo ? 'ativar' : 'desativar';
  if (!confirm(`Deseja ${acao} este usuário?`)) return;
  try { await api.atualizarUsuario(id, { active: ativo }); alerta('sucesso', `✅ Usuário ${ativo ? 'ativado' : 'desativado'}.`); carregarUsuarios(); }
  catch (err) { alerta('erro', '❌ ' + err.message); }
};

window.redefinirSenha = async (id) => {
  const novaSenha = prompt('Nova senha (mínimo 8 caracteres):');
  if (!novaSenha) return;
  if (novaSenha.length < 8) { alerta('erro', '❌ Senha muito curta (mínimo 8 caracteres).'); return; }
  try { await api.atualizarUsuario(id, { password: novaSenha }); alerta('sucesso', '✅ Senha redefinida com sucesso.'); }
  catch (err) { alerta('erro', '❌ ' + err.message); }
};

document.getElementById('btnCriarUsuario').addEventListener('click', async () => {
  const name = document.getElementById('novoNome').value.trim();
  const email = document.getElementById('novoEmail').value.trim();
  const password = document.getElementById('novaSenha').value;
  const role = document.getElementById('novoRole').value;
  if (!name || !email || !password) { alerta('erro', '❌ Preencha todos os campos.'); return; }
  if (password.length < 8) { alerta('erro', '❌ Senha muito curta (mínimo 8 caracteres).'); return; }
  try {
    await api.criarUsuario({ name, email, password, role });
    alerta('sucesso', `✅ Usuário "${name}" criado com sucesso.`);
    document.getElementById('novoNome').value = '';
    document.getElementById('novoEmail').value = '';
    document.getElementById('novaSenha').value = '';
    carregarUsuarios();
  } catch (err) { alerta('erro', '❌ ' + err.message); }
});

// ── Auditoria ─────────────────────────────────────────────────────────────────
let logPage = 1;

async function carregarAuditoria(pagina = 1) {
  try {
    const { logs } = await api.getAuditoria({ page: pagina, per_page: 50 });
    const tbody = document.getElementById('tbodyAuditoria');
    const acaoLabel = {
      LOGIN: '🔐 Login', LOGOUT: '🚪 Logout', LOGIN_GOOGLE: '🔐 Login Google',
      GERAR_ATA: '📄 Ata Gerada',
    };
    const novas = logs.map(l => `
      <tr>
        <td style="white-space:nowrap;font-size:.78rem">${formatarDataHora(l.timestamp)}</td>
        <td>${l.user_name || '—'}</td>
        <td style="font-size:.75rem">${l.user_email || '—'}</td>
        <td>${acaoLabel[l.action] || l.action}</td>
        <td style="font-size:.78rem;max-width:300px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap" title="${l.details || ''}">${l.details || '—'}</td>
        <td style="font-size:.73rem;font-family:'IBM Plex Mono'">${l.ip_address || '—'}</td>
      </tr>`
    ).join('');
    if (pagina === 1) {
      tbody.innerHTML = novas || '<tr><td colspan="6" style="text-align:center;padding:20px">Nenhum log encontrado.</td></tr>';
    } else {
      tbody.innerHTML += novas;
    }
    logPage = pagina;
  } catch (err) { alerta('erro', '❌ Erro ao carregar auditoria: ' + err.message); }
}

document.getElementById('btnMaisLogs').addEventListener('click', () => carregarAuditoria(logPage + 1));

function formatarDataHora(iso) {
  if (!iso) return '—';
  try { return new Date(iso).toLocaleString('pt-BR'); } catch { return iso; }
}

// ── Init ──────────────────────────────────────────────────────────────────────
carregarUsuarios();
