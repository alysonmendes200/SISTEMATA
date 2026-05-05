export function formatBRL(v) {
  return new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(v || 0);
}

export function numeroPorExtenso(n) {
  if (n === 0) return 'zero';
  const un = ['','um','dois','três','quatro','cinco','seis','sete','oito','nove',
    'dez','onze','doze','treze','quatorze','quinze','dezesseis','dezessete','dezoito','dezenove'];
  const dz = ['','','vinte','trinta','quarenta','cinquenta','sessenta','setenta','oitenta','noventa'];
  const ct = ['','cem','duzentos','trezentos','quatrocentos','quinhentos','seiscentos','setecentos','oitocentos','novecentos'];
  let r = '';
  if (n >= 1000000) { const m = Math.floor(n / 1000000); r += numeroPorExtenso(m) + (m === 1 ? ' milhão' : ' milhões'); n %= 1000000; if (n > 0) r += ' e '; }
  if (n >= 1000) { const m = Math.floor(n / 1000); r += (m === 1 ? 'mil' : numeroPorExtenso(m) + ' mil'); n %= 1000; if (n > 0) r += ' e '; }
  if (n >= 100) { const c = Math.floor(n / 100); r += (n % 100 === 0 ? (c === 1 ? 'cem' : ct[c]) : ct[c].replace('cem', 'cento')); n %= 100; if (n > 0) r += ' e '; }
  if (n >= 20) { r += dz[Math.floor(n / 10)]; n %= 10; if (n > 0) r += ' e ' + un[n]; }
  else if (n > 0) r += un[n];
  return r;
}

export function valorExtenso(v) {
  const int = Math.floor(v);
  const cent = Math.round((v - int) * 100);
  let t = numeroPorExtenso(int) + (int === 1 ? ' real' : ' reais');
  if (cent > 0) t += ' e ' + numeroPorExtenso(cent) + (cent === 1 ? ' centavo' : ' centavos');
  return t;
}

export function dataExtenso(dataStr) {
  if (!dataStr) return '[DATA]';
  const d = new Date(dataStr + 'T12:00:00');
  const meses = ['janeiro','fevereiro','março','abril','maio','junho',
    'julho','agosto','setembro','outubro','novembro','dezembro'];
  const dia = d.getDate();
  return `${dia} (${numeroPorExtenso(dia)}) dias do mês de ${meses[d.getMonth()]} de ${d.getFullYear()}`;
}

export function dataFormatada(dataStr) {
  if (!dataStr) return '[DD/MM/AAAA]';
  const [y, m, da] = dataStr.split('-');
  return `${da}/${m}/${y}`;
}

// ── Correção do bug de sanitização: "99.99" não vira "9999" ──────────────────
export function parseNum(v) {
  if (v === '' || v === null || v === undefined) return 0;
  // XLSX já parseou para número — usar diretamente
  if (typeof v === 'number') return isFinite(v) ? v : 0;
  const str = String(v).trim().replace(/[R$\s%]/g, '');
  if (!str) return 0;
  const lastDot = str.lastIndexOf('.');
  const lastComma = str.lastIndexOf(',');
  if (lastComma > lastDot) {
    // Formato BR: 1.234,56 ou 99,99
    return parseFloat(str.replace(/\./g, '').replace(',', '.')) || 0;
  } else if (lastDot > lastComma) {
    // Formato EN: 1,234.56 ou 99.99
    return parseFloat(str.replace(/,/g, '')) || 0;
  }
  return parseFloat(str) || 0;
}

export function anoAtual() {
  return new Date().getFullYear();
}
