import { api } from './modules/api.js';
import { formatBRL } from './modules/formatters.js';

// ── Auth ──────────────────────────────────────────────────────────────────────
let usuario = null;
try {
  usuario = await api.me();
  document.getElementById('userNome').textContent = usuario.name.split(' ')[0];
  document.getElementById('userRole').textContent = usuario.role === 'master' ? 'Admin' : '';
  if (usuario.role === 'master') document.getElementById('navAdmin').style.display = '';
} catch {
  window.location.href = '/login.html';
}

document.getElementById('btnLogout').addEventListener('click', async () => {
  await api.logout().catch(() => {});
  window.location.href = '/login.html';
});

// ── Print info ────────────────────────────────────────────────────────────────
const agora = new Date().toLocaleString('pt-BR');
document.getElementById('printDataInfo').textContent = `Consulta gerada em: ${agora}`;
document.getElementById('printDataRodape').textContent = agora;

// ── Filtros ───────────────────────────────────────────────────────────────────
document.getElementById('btnFiltrar').addEventListener('click', buscarRelatorio);

// Busca automática ao abrir
buscarRelatorio();

let dadosAtuais = [];

async function buscarRelatorio() {
  const params = {};
  const orgao = document.getElementById('filtroOrgao').value;
  const sec = document.getElementById('filtroSecretaria').value;
  const ano = document.getElementById('filtroAno').value;
  const ini = document.getElementById('filtroDataIni').value;
  const fim = document.getElementById('filtroDataFim').value;
  if (orgao) params.orgao = orgao;
  if (sec) params.secretaria = sec;
  if (ano) params.ano = ano;
  if (ini) params.data_ini = ini;
  if (fim) params.data_fim = fim;

  document.getElementById('btnFiltrar').disabled = true;
  document.getElementById('btnFiltrar').textContent = '⏳ Buscando...';

  try {
    const { atas, summary } = await api.getRelatorio(params);
    dadosAtuais = atas;
    renderizarSummary(summary);
    renderizarTabela(atas);
    // Atualiza info de impressão com filtros
    const filtroDesc = [
      orgao ? `Órgão: ${orgao}` : '',
      sec ? `Secretaria: ${sec}` : '',
      ano ? `Ano: ${ano}` : '',
      ini ? `De: ${ini}` : '',
      fim ? `Até: ${fim}` : '',
    ].filter(Boolean).join(' | ');
    document.getElementById('printDataInfo').innerHTML = `Consulta gerada em: ${agora}${filtroDesc ? '<br>Filtros: ' + filtroDesc : ''}`;
  } catch (err) {
    document.getElementById('alertaRel').innerHTML = `<div class="alert alert-erro">${err.message}</div>`;
  } finally {
    document.getElementById('btnFiltrar').disabled = false;
    document.getElementById('btnFiltrar').textContent = '🔍 Filtrar';
  }
}

function renderizarSummary(summary) {
  const container = document.getElementById('relSummary');
  if (!summary || summary.length === 0) { container.innerHTML = ''; return; }
  container.innerHTML = summary.map(s => `
    <div class="summary-card">
      <div class="s-label">${s.orgao_sigla}</div>
      <div class="s-val">${s.total_atas} ata(s)</div>
      <div class="s-sub">${formatBRL(s.valor_total || 0)}</div>
      <div class="s-sub" style="margin-top:4px;font-size:.7rem">Nº ${s.primeiro_num} a ${s.ultimo_num}</div>
    </div>`
  ).join('');
}

function renderizarTabela(atas) {
  const tbody = document.getElementById('relTbody');
  const pag = document.getElementById('relPaginacao');

  if (!atas || atas.length === 0) {
    tbody.innerHTML = '<tr><td colspan="9" style="text-align:center;padding:30px;color:var(--texto-suave)">Nenhuma ata encontrada para os filtros selecionados.</td></tr>';
    pag.textContent = '';
    return;
  }

  tbody.innerHTML = atas.map(a => `
    <tr>
      <td><strong>${a.orgao_sigla} Nº ${a.num_ata_fmt}/${a.ano}</strong></td>
      <td><span class="tag tag-azul">${a.orgao_sigla}</span></td>
      <td>${a.empresa_nome}</td>
      <td style="font-family:'IBM Plex Mono';font-size:.75rem">${a.empresa_cnpj}</td>
      <td style="font-size:.78rem">${a.num_pregao || '—'}</td>
      <td style="font-size:.78rem">${a.secretaria || '—'}</td>
      <td style="text-align:right" class="valor-brl">${formatBRL(a.valor_total)}</td>
      <td style="font-size:.78rem">${a.gerado_por || '—'}</td>
      <td style="font-size:.75rem;white-space:nowrap">${formatarDataHora(a.generated_at)}</td>
    </tr>`
  ).join('');

  const totalValor = atas.reduce((s, a) => s + (a.valor_total || 0), 0);
  pag.textContent = `${atas.length} ata(s) · Total: ${formatBRL(totalValor)}`;
}

function formatarDataHora(iso) {
  if (!iso) return '—';
  try {
    const d = new Date(iso);
    return d.toLocaleDateString('pt-BR') + ' ' + d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
  } catch { return iso; }
}

// ── Exportar CSV ──────────────────────────────────────────────────────────────
document.getElementById('btnExportCSV').addEventListener('click', () => {
  if (dadosAtuais.length === 0) { alert('Nenhum dado para exportar.'); return; }
  const header = ['Nº Ata','Ano','Órgão','Empresa','CNPJ','Processo','Pregão','Secretaria','Objeto','Valor Total','Gerado por','Data Geração'];
  const rows = dadosAtuais.map(a => [
    `${a.orgao_sigla} Nº ${a.num_ata_fmt}`, a.ano, a.orgao_sigla,
    `"${a.empresa_nome}"`, a.empresa_cnpj,
    a.num_processo || '', a.num_pregao || '',
    `"${a.secretaria || ''}"`, `"${a.objeto || ''}"`,
    (a.valor_total || 0).toFixed(2).replace('.', ','),
    a.gerado_por || '', formatarDataHora(a.generated_at)
  ]);
  const csv = '﻿' + [header, ...rows].map(r => r.join(';')).join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = `atas_srp_${new Date().toISOString().split('T')[0]}.csv`;
  a.click(); URL.revokeObjectURL(url);
});
