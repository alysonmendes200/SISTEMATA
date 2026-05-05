import { ORGAOS } from './modules/orgaos.js';
import { formatBRL, dataExtenso, dataFormatada, valorExtenso, anoAtual } from './modules/formatters.js';
import { processarArquivoXLSX, consultarCNPJ } from './modules/xlsx-parser.js';
import { gerarTodasAtas, gerarExtrato } from './modules/docx-generator.js';
import { api } from './modules/api.js';

const ANO = anoAtual();

// ── Estado ───────────────────────────────────────────────────────────────────
let planilhaData = [];
let empresas = {};
let orgaoAtual = ORGAOS['PMCA'];
let secretariasSelecionadas = [];
let usuarioAtual = null;

// ── Auth ────────────────────────────────────────────────────────────────────
async function inicializar() {
  try {
    usuarioAtual = await api.me();
    document.getElementById('userNome').textContent = usuarioAtual.name.split(' ')[0];
    document.getElementById('userRole').textContent = usuarioAtual.role === 'master' ? 'Admin' : '';
    if (usuarioAtual.role === 'master') document.getElementById('navAdmin').style.display = '';
    await carregarNumeracao();
    await carregarMapaHistorico();
  } catch {
    window.location.href = '/login.html';
  }
}

document.getElementById('btnLogout').addEventListener('click', async () => {
  await api.logout().catch(() => {});
  window.location.href = '/login.html';
});

// ── Numeração do servidor ────────────────────────────────────────────────────
async function carregarNumeracao() {
  const orgaoSigla = document.getElementById('orgaoGerenciador').value;
  try {
    const { last, next } = await api.getNumeracao(orgaoSigla);
    const input = document.getElementById('numAtaInicial');
    if (!input.value) input.value = next;
    const dica = document.getElementById('dicaNumeracao');
    if (last > 0) {
      dica.innerHTML = `Última ata <strong>${orgaoSigla} Nº ${String(last).padStart(3,'0')}/${ANO}</strong>. Próxima sugerida: <strong>${String(next).padStart(3,'0')}</strong>`;
    } else {
      dica.textContent = 'Nenhuma ata registrada para este órgão neste ano.';
    }
    atualizarPreviewNumeracao();
  } catch {}
}

async function carregarMapaHistorico() {
  const orgaoSigla = document.getElementById('orgaoGerenciador').value;
  try {
    const { atas } = await api.getAtas({ orgao: orgaoSigla, per_page: 8 });
    const container = document.getElementById('mapaAtasContent');
    if (!atas || atas.length === 0) {
      container.innerHTML = '<div class="mapa-vazio">Nenhuma ata gerada para este órgão neste ano</div>';
      return;
    }
    let html = `<div class="mapa-orgao">
      <div class="mapa-orgao-header"><span>${orgaoSigla}</span><span class="prox-badge">Ver mais em Relatórios</span></div>
      <div class="mapa-orgao-body">`;
    atas.forEach(a => {
      html += `<div class="mapa-row">
        <span class="mapa-num">${a.orgao_sigla} Nº ${a.num_ata_fmt}/${a.ano}</span>
        <span class="mapa-emp" title="${a.empresa_nome}">${a.empresa_nome.split(' ').slice(0,2).join(' ')}</span>
        <span style="font-size:.68rem;color:var(--texto-suave)">${a.generated_at?.split('T')[0] || ''}</span>
      </div>`;
    });
    html += '</div></div>';
    container.innerHTML = html;
  } catch {}
}

// ── Drag & Drop ──────────────────────────────────────────────────────────────
const dropZone = document.getElementById('dropZone');
const xlsxInput = document.getElementById('xlsxInput');

dropZone.addEventListener('dragover', e => { e.preventDefault(); dropZone.classList.add('dragover'); });
dropZone.addEventListener('dragleave', () => dropZone.classList.remove('dragover'));
dropZone.addEventListener('drop', e => {
  e.preventDefault(); dropZone.classList.remove('dragover');
  const f = e.dataTransfer.files[0]; if (f) carregarArquivo(f);
});
xlsxInput.addEventListener('change', e => { if (e.target.files[0]) carregarArquivo(e.target.files[0]); });

async function carregarArquivo(file) {
  document.getElementById('planilhaStatus').innerHTML = '<div class="loading-cnpj"><div class="spinner"></div> Processando planilha...</div>';
  try {
    const resultado = await processarArquivoXLSX(file);
    planilhaData = resultado.planilhaData;
    empresas = resultado.empresas;

    document.getElementById('planilhaStatus').innerHTML = `
      <div class="alert alert-sucesso mt8">
        ✅ <strong>${Object.keys(empresas).length} empresa(s)</strong> · <strong>${planilhaData.length} item(ns)</strong>
      </div>`;

    atualizarPreviewNumeracao();
    renderizarEmpresas();
    renderizarResumo();
    document.getElementById('cardEmpresas').style.display = '';
    document.getElementById('cardResumo').style.display = '';
    document.getElementById('cardAcoes').style.display = '';

    Object.keys(empresas).forEach(c => consultarCNPJEAtualizar(c));
  } catch (err) {
    document.getElementById('planilhaStatus').innerHTML = `<div class="alert alert-erro mt8">❌ ${err.message}</div>`;
  }
}

async function consultarCNPJEAtualizar(cnpjRaw) {
  const resultado = await consultarCNPJ(cnpjRaw);
  if (resultado) {
    empresas[cnpjRaw].dadosCNPJ = resultado.dados;
    if (!empresas[cnpjRaw].email) empresas[cnpjRaw].email = resultado.email;
    if (!empresas[cnpjRaw].telefone) empresas[cnpjRaw].telefone = resultado.telefone;
    if (!empresas[cnpjRaw].enderecoCNPJ) empresas[cnpjRaw].enderecoCNPJ = resultado.endFormatado;
  }
  atualizarCardEmpresa(cnpjRaw);
}

// ── Órgão ────────────────────────────────────────────────────────────────────
document.getElementById('orgaoGerenciador').addEventListener('change', () => {
  orgaoAtual = ORGAOS[document.getElementById('orgaoGerenciador').value];
  document.getElementById('numAtaInicial').value = '';
  carregarNumeracao();
  carregarMapaHistorico();
});

// ── Numeração ────────────────────────────────────────────────────────────────
document.getElementById('numAtaInicial').addEventListener('input', atualizarPreviewNumeracao);

function atualizarPreviewNumeracao() {
  const n = parseInt(document.getElementById('numAtaInicial').value) || 0;
  const orgaoSigla = document.getElementById('orgaoGerenciador').value;
  if (!n || !Object.keys(empresas).length) { document.getElementById('previewNumeracao').innerHTML = ''; return; }
  let html = '<div style="margin-top:10px">';
  Object.keys(empresas).forEach((c, i) => {
    const emp = empresas[c];
    const num = String(n + i).padStart(3, '0');
    html += `<div class="flex-between" style="padding:4px 0;border-bottom:1px solid var(--cinza-borda);font-size:.78rem">
      <span style="font-family:'IBM Plex Mono';font-weight:600;color:var(--azul)">${orgaoSigla} Nº ${num}/${ANO}</span>
      <span style="color:var(--texto-suave);max-width:180px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${emp.razaoSocial.split(' ')[0]}</span>
    </div>`;
  });
  html += '</div>';
  document.getElementById('previewNumeracao').innerHTML = html;
}

// ── Empresas UI ──────────────────────────────────────────────────────────────
function renderizarEmpresas() {
  const container = document.getElementById('empresasContainer');
  container.innerHTML = '';
  const seletor = document.getElementById('seletorEmpresaPreview');
  seletor.innerHTML = '';
  Object.keys(empresas).forEach(cnpjRaw => {
    const emp = empresas[cnpjRaw];
    const total = emp.itens.reduce((s, i) => s + i.vlTotal, 0);
    const div = document.createElement('div');
    div.className = 'empresa-card';
    div.id = `card_${cnpjRaw}`;
    div.innerHTML = `
      <div class="empresa-card-header" data-cnpj="${cnpjRaw}">
        <div><div class="nome">${emp.razaoSocial}</div><div class="cnpj">${emp.cnpj}</div></div>
        <div style="display:flex;align-items:center;gap:8px">
          <span class="empresa-lotes-count">${emp.itens.length} itens</span>
          <span style="font-size:.82rem;font-family:'IBM Plex Mono'">${formatBRL(total)}</span>
          <span id="toggle_${cnpjRaw}">▼</span>
        </div>
      </div>
      <div class="empresa-card-body" id="body_${cnpjRaw}">
        <div id="cnpjinfo_${cnpjRaw}">
          <div class="loading-cnpj"><div class="spinner"></div> Consultando CNPJ na Receita Federal...</div>
        </div>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-top:12px">
          <div class="field mb0"><label>Representante Legal</label>
            <input type="text" id="rep_${cnpjRaw}" placeholder="Nome completo" value="${emp.representante}"></div>
          <div class="field mb0"><label>CPF do Representante</label>
            <input type="text" id="cpf_${cnpjRaw}" placeholder="000.000.000-00" value="${emp.cpfRep}"></div>
          <div class="field mb0"><label>RG do Representante</label>
            <input type="text" id="rg_${cnpjRaw}" placeholder="0.000.000 SSP/PE" value="${emp.rgRep}"></div>
          <div class="field mb0"><label>Cargo / Função</label>
            <input type="text" id="cargo_${cnpjRaw}" placeholder="sócio-administrador, diretor..." value="${emp.cargo||''}"></div>
          <div class="field mb0" style="grid-column:1/-1"><label>Endereço (para a Ata)</label>
            <input type="text" id="end_${cnpjRaw}" placeholder="Rua X, Nº Y, Bairro - Cidade/UF, CEP: 00.000-000" value="${emp.enderecoCNPJ||''}"></div>
          <div class="field mb0"><label>Telefone</label>
            <input type="text" id="tel_${cnpjRaw}" placeholder="(81) 90000-0000" value="${emp.telefone||''}"></div>
          <div class="field mb0"><label>E-mail</label>
            <input type="text" id="email_${cnpjRaw}" placeholder="empresa@email.com" value="${emp.email||''}"></div>
        </div>
      </div>`;
    // Toggle collapse
    div.querySelector('.empresa-card-header').addEventListener('click', () => {
      const body = document.getElementById(`body_${cnpjRaw}`);
      const tog = document.getElementById(`toggle_${cnpjRaw}`);
      const hidden = body.style.display === 'none';
      body.style.display = hidden ? '' : 'none';
      tog.textContent = hidden ? '▼' : '▶';
    });
    container.appendChild(div);

    const opt = document.createElement('option');
    opt.value = cnpjRaw;
    opt.textContent = emp.razaoSocial.substring(0, 50);
    seletor.appendChild(opt);
  });
  atualizarPreviewNumeracao();
}

function atualizarCardEmpresa(cnpjRaw) {
  const emp = empresas[cnpjRaw];
  const el = document.getElementById(`cnpjinfo_${cnpjRaw}`);
  if (!el) return;
  if (emp.dadosCNPJ) {
    const d = emp.dadosCNPJ;
    el.innerHTML = `<div class="cnpj-box">
      <div class="empresa-nome">${d.razao_social || emp.razaoSocial}</div>
      <div class="info-grid">
        <div class="info-item"><strong>Porte:</strong> ${d.porte || '—'}</div>
        <div class="info-item"><strong>Natureza:</strong> ${d.natureza_juridica || '—'}</div>
        <div class="info-item"><strong>Situação:</strong> ${d.situacao_cadastral || '—'}</div>
        <div class="info-item"><strong>Abertura:</strong> ${d.data_inicio_atividade || '—'}</div>
      </div></div>`;
    const setVal = (id, v) => { const el = document.getElementById(id); if (el && !el.value) el.value = v; };
    setVal(`end_${cnpjRaw}`, emp.enderecoCNPJ || '');
    setVal(`email_${cnpjRaw}`, emp.email || '');
    setVal(`tel_${cnpjRaw}`, emp.telefone || '');
  } else {
    el.innerHTML = `<div class="alert alert-aviso">⚠️ Dados do CNPJ não disponíveis via API. Preencha manualmente.</div>`;
  }
}

// ── Secretarias ──────────────────────────────────────────────────────────────
document.querySelectorAll('.orgao-pill').forEach(pill => {
  pill.addEventListener('click', () => {
    const val = pill.dataset.val;
    if (pill.classList.contains('selected')) {
      pill.classList.remove('selected');
      secretariasSelecionadas = secretariasSelecionadas.filter(s => s !== val);
    } else {
      pill.classList.add('selected');
      if (!secretariasSelecionadas.includes(val)) secretariasSelecionadas.push(val);
    }
    renderizarSecretariasSelecionadas();
  });
});

document.getElementById('btnAddSec').addEventListener('click', adicionarSecretariaCustom);
document.getElementById('secretariaCustom').addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); adicionarSecretariaCustom(); } });

function adicionarSecretariaCustom() {
  const input = document.getElementById('secretariaCustom');
  const val = input.value.trim();
  if (!val || secretariasSelecionadas.includes(val)) { input.value = ''; return; }
  secretariasSelecionadas.push(val);
  input.value = '';
  renderizarSecretariasSelecionadas();
}

function renderizarSecretariasSelecionadas() {
  const div = document.getElementById('secretariasSelecionadas');
  div.innerHTML = secretariasSelecionadas.map(s =>
    `<span class="sec-tag">${s}<span class="rem" data-sec="${s.replace(/"/g,'&quot;')}">✕</span></span>`
  ).join('');
  div.querySelectorAll('.rem').forEach(rem => {
    rem.addEventListener('click', () => removerSecretaria(rem.dataset.sec));
  });
}

function removerSecretaria(val) {
  secretariasSelecionadas = secretariasSelecionadas.filter(s => s !== val);
  document.querySelectorAll('.orgao-pill').forEach(p => { if (p.dataset.val === val) p.classList.remove('selected'); });
  renderizarSecretariasSelecionadas();
}

function getSecretariasTexto() {
  if (secretariasSelecionadas.length === 0) return 'Secretaria Municipal';
  if (secretariasSelecionadas.length === 1) return secretariasSelecionadas[0];
  const last = secretariasSelecionadas[secretariasSelecionadas.length - 1];
  return secretariasSelecionadas.slice(0, -1).join(', ') + ' e ' + last;
}

// ── Resumo ───────────────────────────────────────────────────────────────────
function renderizarResumo() {
  if (!Object.keys(empresas).length) return;
  const totalGeral = Object.values(empresas).reduce((s, e) => s + e.itens.reduce((si, i) => si + i.vlTotal, 0), 0);
  let html = `<div class="total-destaque" style="margin-bottom:16px">
    <div><div class="label">Valor Total da Licitação</div><div class="valor">${formatBRL(totalGeral)}</div></div>
    <div style="text-align:right"><div class="label">${Object.keys(empresas).length} Empresa(s)</div>
    <div style="font-size:.9rem;opacity:.8">${planilhaData.length} Itens</div></div>
  </div>
  <div class="itens-table-wrap"><table class="itens-table">
    <thead><tr><th>Empresa</th><th>CNPJ</th><th style="text-align:center">Itens</th><th style="text-align:right">Valor Total</th></tr></thead>
    <tbody>`;
  Object.values(empresas).forEach(emp => {
    const t = emp.itens.reduce((s, i) => s + i.vlTotal, 0);
    html += `<tr>
      <td><strong>${emp.razaoSocial}</strong></td>
      <td style="font-family:'IBM Plex Mono';font-size:.75rem">${emp.cnpj}</td>
      <td style="text-align:center"><span class="tag tag-azul">${emp.itens.length}</span></td>
      <td style="text-align:right" class="valor-brl">${formatBRL(t)}</td>
    </tr>`;
  });
  html += '</tbody></table></div>';
  document.getElementById('resumoContent').innerHTML = html;
}

// ── Alertas ──────────────────────────────────────────────────────────────────
function mostrarAlerta(tipo, msg) {
  const cls = { info: 'alert-info', sucesso: 'alert-sucesso', erro: 'alert-erro', aviso: 'alert-aviso' };
  const div = document.getElementById('alertaArea');
  div.innerHTML = `<div class="alert ${cls[tipo] || 'alert-info'}">${msg}</div>`;
  if (tipo !== 'erro') setTimeout(() => { div.innerHTML = ''; }, 8000);
}

// ── Helpers para formData ────────────────────────────────────────────────────
function getFormData() {
  return {
    numProcesso: document.getElementById('numProcesso').value.trim(),
    numPregao: document.getElementById('numPregao').value.trim(),
    dataAssinatura: document.getElementById('dataAssinatura').value,
    dataHomologacao: document.getElementById('dataHomologacao').value,
    objeto: document.getElementById('objetoLicitacao').value.trim(),
    secretaria: getSecretariasTexto(),
  };
}

function validarParaGerar() {
  const numInicial = parseInt(document.getElementById('numAtaInicial').value);
  if (!numInicial) { mostrarAlerta('erro', '❌ Informe o número inicial da ata.'); return false; }
  if (Object.keys(empresas).length === 0) { mostrarAlerta('erro', '❌ Carregue a planilha primeiro.'); return false; }
  return numInicial;
}

// ── Gerar Atas ───────────────────────────────────────────────────────────────
document.getElementById('btnGerarAtas').addEventListener('click', gerarAtasHandler);
document.getElementById('btnGerarDoModal').addEventListener('click', () => {
  fecharPreviewModal();
  setTimeout(gerarAtasHandler, 100);
});

async function gerarAtasHandler() {
  const numInicial = validarParaGerar();
  if (!numInicial) return;

  const statusEl = document.getElementById('statusGeracao');
  statusEl.innerHTML = '<div class="loading-cnpj"><div class="spinner"></div> Gerando documentos Word...</div>';
  await new Promise(r => setTimeout(r, 50));

  try {
    const orgaoSigla = document.getElementById('orgaoGerenciador').value;
    const resultados = await gerarTodasAtas({
      empresas, orgaoAtual, orgaoSigla,
      formData: getFormData(),
      secretariasSelecionadas,
      numInicial,
    });

    // Salva no backend com log de auditoria
    await api.salvarAtas(resultados);

    statusEl.innerHTML = '';
    mostrarAlerta('sucesso', `✅ ${resultados.length} ata(s) gerada(s) com sucesso! Verifique os downloads.`);
    document.getElementById('numAtaInicial').value = '';
    await carregarNumeracao();
    await carregarMapaHistorico();
  } catch (err) {
    console.error(err);
    statusEl.innerHTML = '';
    mostrarAlerta('erro', `❌ Erro ao gerar: ${err.message}`);
  }
}

// ── Gerar Extrato ─────────────────────────────────────────────────────────────
document.getElementById('btnGerarExtrato').addEventListener('click', async () => {
  if (Object.keys(empresas).length === 0) { mostrarAlerta('aviso', '⚠️ Carregue a planilha primeiro.'); return; }
  const orgaoSigla = document.getElementById('orgaoGerenciador').value;
  try {
    await gerarExtrato({ empresas, orgaoAtual, orgaoSigla, formData: getFormData() });
    mostrarAlerta('sucesso', '✅ Extrato gerado! Pronto para publicação no D.O. / PNCP.');
  } catch (err) {
    mostrarAlerta('erro', `❌ Erro ao gerar extrato: ${err.message}`);
  }
});

// ── Preview Modal ─────────────────────────────────────────────────────────────
document.getElementById('btnPreview').addEventListener('click', abrirPreviewModal);
document.getElementById('btnFecharModal').addEventListener('click', fecharPreviewModal);
document.getElementById('btnFecharModal2').addEventListener('click', fecharPreviewModal);
document.addEventListener('keydown', e => { if (e.key === 'Escape') fecharPreviewModal(); });
document.getElementById('previewModal').addEventListener('click', e => {
  if (e.target === document.getElementById('previewModal')) fecharPreviewModal();
});
document.getElementById('seletorEmpresaPreview').addEventListener('change', renderizarPreview);

function abrirPreviewModal() {
  if (Object.keys(empresas).length === 0) { mostrarAlerta('aviso', '⚠️ Carregue a planilha primeiro.'); return; }
  document.getElementById('previewModal').classList.add('aberto');
  document.body.style.overflow = 'hidden';
  renderizarPreview();
}

function fecharPreviewModal() {
  document.getElementById('previewModal').classList.remove('aberto');
  document.body.style.overflow = '';
}

function renderizarPreview() {
  const seletor = document.getElementById('seletorEmpresaPreview');
  const cnpjRaw = seletor.value;
  if (!cnpjRaw || !empresas[cnpjRaw]) return;
  const numInicial = parseInt(document.getElementById('numAtaInicial').value) || 1;
  const idx = Object.keys(empresas).indexOf(cnpjRaw);
  const emp = empresas[cnpjRaw];
  const numAta = numInicial + idx;
  const numAtaFmt = String(numAta).padStart(3, '0');
  const orgaoSigla = document.getElementById('orgaoGerenciador').value;
  const fd = getFormData();
  const totalEmp = emp.itens.reduce((s, i) => s + i.vlTotal, 0);

  document.getElementById('previewEmpresaNome').textContent = emp.razaoSocial.substring(0, 50);

  // Agrupar por lote
  const loteMap = new Map();
  emp.itens.forEach(item => {
    const k = String(item.lote || '1').trim();
    if (!loteMap.has(k)) loteMap.set(k, []);
    loteMap.get(k).push(item);
  });

  let tabelaItens = `<table><thead><tr>
    <th>Lote</th><th>Descrição</th><th>Und.</th><th>Marca</th><th>Qtd.</th><th>Vl. Unit.</th><th>Vl. Total</th>
  </tr></thead><tbody>`;

  for (const [lote, itens] of loteMap) {
    if (loteMap.size > 1) {
      tabelaItens += `<tr class="lote-header"><td colspan="7">LOTE ${lote}</td></tr>`;
    }
    itens.forEach(item => {
      tabelaItens += `<tr>
        <td style="text-align:center">${item.lote}</td>
        <td>${item.descricao.substring(0,100)}${item.descricao.length > 100 ? '…' : ''}</td>
        <td style="text-align:center">${item.unidade}</td>
        <td>${item.marca}</td>
        <td style="text-align:right">${item.quantidade.toLocaleString('pt-BR')}</td>
        <td style="text-align:right">${formatBRL(item.vlUnit)}</td>
        <td style="text-align:right">${formatBRL(item.vlTotal)}</td>
      </tr>`;
    });
    if (loteMap.size > 1) {
      const loteTotal = itens.reduce((s, i) => s + i.vlTotal, 0);
      tabelaItens += `<tr class="total-row"><td colspan="6" style="text-align:right">SUBTOTAL LOTE ${lote}</td><td style="text-align:right">${formatBRL(loteTotal)}</td></tr>`;
    }
  }

  tabelaItens += `<tr class="total-row"><td colspan="6" style="text-align:right;font-weight:bold">VALOR TOTAL</td><td style="text-align:right;font-weight:bold">${formatBRL(totalEmp)}</td></tr>`;
  tabelaItens += '</tbody></table>';

  const getField = id => { const el = document.getElementById(id); return el ? el.value.trim() : ''; };
  const repEmp = getField(`rep_${cnpjRaw}`) || '____________________';
  const cpfRepEmp = getField(`cpf_${cnpjRaw}`);
  const rgRepEmp = getField(`rg_${cnpjRaw}`);
  const cargoEmp = getField(`cargo_${cnpjRaw}`) || 'sócio-administrador';
  const endEmp = getField(`end_${cnpjRaw}`) || emp.enderecoCNPJ || '—';
  const telEmp = getField(`tel_${cnpjRaw}`) || emp.telefone || '';
  const emailEmp = getField(`email_${cnpjRaw}`) || emp.email || '';

  document.getElementById('ataPreviewContent').innerHTML = `
    <div class="cabecalho">
      <h2>PROCESSO LICITATÓRIO ${orgaoSigla} N° ${fd.numProcesso || '___/'+ANO}</h2>
      <h2>PREGÃO ELETRÔNICO ${orgaoSigla} Nº ${fd.numPregao || '___/'+ANO}</h2>
      <h2>ATA DE REGISTRO DE PREÇOS ${orgaoSigla} Nº ${numAtaFmt}/${ANO}</h2>
    </div>
    <div class="corpo">
      Aos <strong>${dataExtenso(fd.dataAssinatura)}</strong>, de um lado ${orgaoAtual.intro},
      com sede à ${orgaoAtual.endereco}, inscrito no C.N.P.J./MF sob o nº ${orgaoAtual.cnpj},
      ${orgaoAtual.preposicao} <strong>${orgaoAtual.representante}</strong>,
      ${orgaoAtual.qualificacaoRep}, nomeada por meio da ${orgaoAtual.portariaRep},
      inscrita no CPF/MF nº ${orgaoAtual.cpfRep}, neste ato denominados simplesmente
      <strong>ÓRGÃO GERENCIADOR DO REGISTRO DE PREÇOS</strong>,
      realizado por meio do PREGÃO ELETRÔNICO ${orgaoSigla} Nº ${fd.numPregao || '___/'+ANO}
      e de outro lado, a(s) Empresa(s) adjudicatária(s) nos Lotes abaixo,
      <strong>Homologada em ${dataFormatada(fd.dataHomologacao)}</strong>,
      doravante denominada FORNECEDOR, tem entre si, justo e avençado a presente Ata
      que, quando publicada, terá efeito de compromisso de fornecimento, nos termos do
      Decreto nº 11.462/2023 de 31/03/2023.
    </div>
    <div class="clausula-titulo">CLÁUSULA PRIMEIRA — DO OBJETO</div>
    <div class="clausula-item"><strong>${fd.objeto || '—'}</strong>.</div>
    <div class="clausula-titulo">CLÁUSULA SEGUNDA — DA(S) DETENTORA(S) DA ATA</div>
    <div class="clausula-item">
      Empresa <strong>${emp.razaoSocial}</strong>, CNPJ Nº ${emp.cnpj},
      com sede à ${endEmp}${telEmp ? ', Tel: ' + telEmp : ''}${emailEmp ? ', E-mail: ' + emailEmp : ''},
      neste ato representada pelo(a) Sr(a). <strong>${repEmp}</strong>
      ${cargoEmp ? ', ' + cargoEmp : ''}${cpfRepEmp ? ', CPF: ' + cpfRepEmp : ''}${rgRepEmp ? ', RG: ' + rgRepEmp : ''}.
    </div>
    <div class="clausula-titulo">CLÁUSULA TERCEIRA — DOS PARTICIPANTES E QUANTIDADES</div>
    <div class="clausula-item"><strong>3.1.</strong> Figura como PARTICIPANTE da presente Ata de Registro de Preços a <strong>${fd.secretaria}</strong>, com os quantitativos estimados abaixo:</div>
    ${tabelaItens}
    <div class="clausula-titulo">CLÁUSULA QUARTA — DO PREÇO</div>
    <div class="clausula-item"><strong>4.1.</strong> Valor Total Registrado: <strong>${formatBRL(totalEmp)} (${valorExtenso(totalEmp)})</strong>.</div>
    <p style="text-align:center;margin-top:24px;font-style:italic;color:#666">[...cláusulas 5 a 16 incluídas no documento Word gerado...]</p>`;
}

// ── Init ──────────────────────────────────────────────────────────────────────
document.getElementById('dataAssinatura').value = new Date().toISOString().split('T')[0];
document.getElementById('dataHomologacao').value = new Date().toISOString().split('T')[0];
inicializar();
