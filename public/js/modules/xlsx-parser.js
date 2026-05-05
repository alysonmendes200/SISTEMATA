import { parseNum } from './formatters.js';

export function processarArquivoXLSX(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = e => {
      try {
        const XLSX = window.XLSX;
        const wb = XLSX.read(e.target.result, { type: 'binary', cellDates: false });
        const ws = wb.Sheets[wb.SheetNames[0]];

        // raw:false traz valores formatados (resolve o bug de "99,99" virar "9999")
        const raw = XLSX.utils.sheet_to_json(ws, { header: 1, defval: '', raw: false });

        let headerRow = -1;
        for (let i = 0; i < raw.length; i++) {
          const row = raw[i].map(c => String(c).toLowerCase());
          if (row.some(c => c.includes('razão') || c.includes('razao') || c.includes('cnpj'))) {
            headerRow = i; break;
          }
        }
        if (headerRow === -1) throw new Error('Cabeçalho não encontrado. Verifique se o arquivo é o relatório de vencedores do BNC.');

        const headers = raw[headerRow].map(h => String(h).trim().toLowerCase());
        const rows = raw.slice(headerRow + 1).filter(r => r.some(c => c !== ''));

        const col = name => headers.findIndex(h => h.includes(name));
        const idxRazao   = col('razão') !== -1 ? col('razão') : col('razao');
        const idxCnpj    = col('cnpj');
        const idxLote    = col('lote');
        const idxDesc    = col('desc');
        const idxUnid    = col('unidade');
        const idxMarca   = col('marca');
        const idxQuant   = col('quant');
        const idxUnit    = col('unit') !== -1 ? col('unit') : headers.findIndex(h => h.includes('vl') && h.includes('unit'));
        const idxTotal   = col('total') !== -1 ? col('total') : headers.findIndex(h => h.includes('vl') && h.includes('tot'));
        const idxStatus  = col('status');
        const idxItem    = headers.findIndex(h => h === 'item' || h.startsWith('item'));

        const planilhaData = [];
        const empresas = {};

        rows.forEach(row => {
          const status = idxStatus !== -1 ? String(row[idxStatus]).toUpperCase() : 'HOMOLOGADO';
          if (!status.includes('HOMOLOG')) return;

          const cnpjRaw = String(row[idxCnpj] || '').replace(/\D/g, '');
          const cnpj = cnpjRaw.replace(/(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})/, '$1.$2.$3/$4-$5');
          const razaoSocial = String(row[idxRazao] || '').trim();
          if (!cnpjRaw || !razaoSocial) return;

          const item = {
            lote:       String(row[idxLote] || '').trim(),
            item:       idxItem !== -1 ? String(row[idxItem] || '').trim() : '',
            descricao:  idxDesc !== -1 ? String(row[idxDesc] || '').trim() : '',
            unidade:    idxUnid !== -1 ? String(row[idxUnid] || '').trim() : '',
            marca:      idxMarca !== -1 ? String(row[idxMarca] || '').trim() : '',
            quantidade: idxQuant !== -1 ? parseNum(row[idxQuant]) : 0,
            vlUnit:     idxUnit  !== -1 ? parseNum(row[idxUnit])  : 0,
            vlTotal:    idxTotal !== -1 ? parseNum(row[idxTotal]) : 0,
          };

          if (!empresas[cnpjRaw]) {
            empresas[cnpjRaw] = {
              razaoSocial, cnpj, cnpjRaw, itens: [], dadosCNPJ: null,
              representante: '', cpfRep: '', rgRep: '', cargo: '',
              email: '', telefone: '', enderecoCNPJ: ''
            };
          }
          empresas[cnpjRaw].itens.push(item);
          planilhaData.push({ ...item, cnpj, cnpjRaw, razaoSocial });
        });

        if (Object.keys(empresas).length === 0) throw new Error('Nenhuma empresa homologada encontrada na planilha.');
        resolve({ planilhaData, empresas });
      } catch (err) {
        reject(err);
      }
    };
    reader.onerror = () => reject(new Error('Erro ao ler o arquivo.'));
    reader.readAsBinaryString(file);
  });
}

export async function consultarCNPJ(cnpjRaw) {
  try {
    const resp = await fetch(`https://brasilapi.com.br/api/cnpj/v1/${cnpjRaw}`);
    if (!resp.ok) throw new Error('não encontrado');
    const data = await resp.json();
    const e = data;
    const endFormatado = [
      e.logradouro || '', e.numero || 'S/N',
      e.complemento ? ', ' + e.complemento : '',
      e.bairro ? ', ' + e.bairro : '',
      ` - ${e.municipio || ''}/${e.uf || ''}`,
      e.cep ? `, CEP: ${String(e.cep).replace(/(\d{5})(\d{3})/, '$1-$2')}` : ''
    ].join('');
    const tel = e.ddd_telefone_1 ? `(${e.ddd_telefone_1}) ${e.telefone_1 || ''}` : '';
    return { dados: data, email: data.email || '', telefone: tel, endFormatado: endFormatado.replace(/^,\s*/, '') };
  } catch {
    return null;
  }
}
