import { formatBRL, valorExtenso, dataExtenso, dataFormatada, anoAtual } from './formatters.js';

const ANO = anoAtual();

function getDocx() {
  if (!window.docx) throw new Error('Biblioteca DOCX não carregada. Verifique sua conexão.');
  return window.docx;
}

function fmtNum(v) {
  return (v || 0).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function fmtQtd(v) {
  const n = v || 0;
  return Number.isInteger(n)
    ? n.toLocaleString('pt-BR')
    : n.toLocaleString('pt-BR', { minimumFractionDigits: 0, maximumFractionDigits: 4 });
}

export async function gerarTodasAtas({ empresas, orgaoAtual, orgaoSigla, formData, secretariasSelecionadas, numInicial }) {
  const docx = getDocx();
  const {
    Document, Packer, Paragraph, TextRun, Table, TableRow, TableCell,
    AlignmentType, WidthType, BorderStyle, ShadingType
  } = docx;

  const SZ = 20;
  const noBorderStyle = { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' };
  const noBorders = { top: noBorderStyle, bottom: noBorderStyle, left: noBorderStyle, right: noBorderStyle };
  const tblBorderCell = { style: BorderStyle.SINGLE, size: 4, color: '000000' };
  const tblBorders = { top: tblBorderCell, bottom: tblBorderCell, left: tblBorderCell, right: tblBorderCell };
  const CONTENT_W = 9072;

  const tr = (text, bold = false, size = SZ, color = undefined) =>
    new TextRun({ text: String(text ?? ''), bold, size, font: 'Arial', ...(color ? { color } : {}) });

  const pJust = (runs, before = 0, after = 240) => new Paragraph({
    alignment: AlignmentType.JUSTIFIED,
    spacing: { before, after },
    children: Array.isArray(runs) ? runs : [new TextRun({ text: String(runs), size: SZ, font: 'Arial' })]
  });

  const pCenter = (text, bold = false, after = 240) => new Paragraph({
    alignment: AlignmentType.CENTER,
    spacing: { before: 0, after },
    children: [new TextRun({ text, bold, size: SZ, font: 'Arial' })]
  });

  const clausulaTit = (texto) => new Paragraph({
    spacing: { before: 240, after: 240 },
    children: [new TextRun({ text: texto, bold: true, size: SZ, font: 'Arial' })]
  });

  const resultados = [];
  const cnpjsGerados = Object.keys(empresas);

  for (const [idx, cnpjRaw] of cnpjsGerados.entries()) {
    const emp = empresas[cnpjRaw];
    const numAta = numInicial + idx;
    const numAtaFmt = String(numAta).padStart(3, '0');

    const getField = id => {
      const el = document.getElementById(id);
      return el ? el.value.trim() : '';
    };

    const d = {
      orgao: orgaoAtual,
      orgaoSigla,
      numProcesso: formData.numProcesso || '___/'+ANO,
      numPregao:   formData.numPregao   || '___/'+ANO,
      numAtaFmt,
      numAta,
      dataAss:     formData.dataAssinatura,
      dataHom:     formData.dataHomologacao,
      objeto:      formData.objeto || 'Registro de preço pelo prazo de 12 (doze) meses',
      secretaria:  formData.secretaria,
      emp,
      endEmp:      getField(`end_${cnpjRaw}`)   || emp.enderecoCNPJ   || 'endereço não informado',
      telEmp:      getField(`tel_${cnpjRaw}`)   || emp.telefone       || '',
      emailEmp:    getField(`email_${cnpjRaw}`) || emp.email          || '',
      repEmp:      getField(`rep_${cnpjRaw}`)   || emp.representante  || '____________________',
      cpfRepEmp:   getField(`cpf_${cnpjRaw}`)   || emp.cpfRep         || '',
      rgRepEmp:    getField(`rg_${cnpjRaw}`)    || emp.rgRep          || '',
      cargoEmp:    getField(`cargo_${cnpjRaw}`) || emp.cargo          || 'sócio-administrador',
    };

    d.totalEmp = emp.itens.reduce((s, i) => s + i.vlTotal, 0);
    d.totalExtenso = valorExtenso(d.totalEmp);

    const numSec = secretariasSelecionadas.length;

    const children = [];

    // ── Cabeçalho ─────────────────────────────────────────────────────────────
    children.push(pCenter(`PROCESSO LICITATÓRIO ${d.orgaoSigla} Nº ${d.numProcesso}`, true));
    children.push(pCenter(`PREGÃO ELETRÔNICO ${d.orgaoSigla} Nº ${d.numPregao}`, true));
    children.push(pCenter(`ATA DE REGISTRO DE PREÇOS ${d.orgaoSigla} Nº ${d.numAtaFmt}/${ANO}`, true));

    // ── Abertura ───────────────────────────────────────────────────────────────
    children.push(pJust([
      tr('Aos '), tr(dataExtenso(d.dataAss), true),
      tr(`, de um lado ${d.orgao.intro}, com sede à ${d.orgao.endereco}, inscrito no C.N.P.J./MF sob o nº ${d.orgao.cnpj}, pessoa jurídica de direito público interno, com sede e Foro da Comarca de ${d.orgao.comarca}/PE, ${d.orgao.preposicao} `),
      tr(d.orgao.representante, true),
      tr(`, ${d.orgao.qualificacaoRep}, nomeada por meio da ${d.orgao.portariaRep},${d.orgao.rgRep ? ' portadora da Carteira de Identidade nº ' + d.orgao.rgRep + ',' : ''} inscrita no CPF/MF nº ${d.orgao.cpfRep}, que no uso de suas atribuições legais, neste ato denominados simplesmente `),
      tr('ÓRGÃO GERENCIADOR DO REGISTRO DE PREÇOS', true),
      tr(`, realizado por meio do PREGÃO ELETRÔNICO ${d.orgaoSigla} Nº ${d.numPregao} e de outro lado, a(s) Empresa(s) adjudicatária(s) nos Lotes abaixo, `),
      tr(`Homologada em ${dataFormatada(d.dataHom)}`, true),
      tr(`, doravante denominada FORNECEDOR, tem entre si, justo e avençado a presente Ata que, quando publicada, terá efeito de compromisso de fornecimento, nos termos do Decreto nº 11.462/2023 de 31/03/2023, que regulamenta os Arts. 82 a 86 da Lei nº 14.133/2021, observadas as condições estabelecidas no ato convocatório e consoante as Cláusulas que se seguem:`),
    ], 240));

    // ── Cláusula 1 ─────────────────────────────────────────────────────────────
    children.push(clausulaTit('DO OBJETO'));
    children.push(pJust([tr(d.objeto, true), tr('.')]));
    children.push(pJust('Conforme especificações do Processo Originário, a entrega será realizada continuamente.'));
    children.push(pJust('A existência de preços registrados não obriga os órgãos participantes a firmar contratações com a DETENTORA DA ATA ou a contratar a totalidade dos serviços registrados, sendo-lhes facultada a realização de licitação específica para a contratação pretendida, assegurada à DETENTORA DA ATA a preferência em igualdades de condições.'));

    // ── Cláusula 2 ─────────────────────────────────────────────────────────────
    children.push(clausulaTit('DA(S) DETENTORA(S) DA ATA'));
    children.push(pJust([
      tr('Empresa ', true), tr(d.emp.razaoSocial, true),
      tr(`, CNPJ Nº ${d.emp.cnpj}, com sede à ${d.endEmp}${d.telEmp ? ', Telefone ' + d.telEmp : ''}${d.emailEmp ? ', E-mail: ' + d.emailEmp : ''}, neste ato representada pelo(a) Sr(a). `),
      tr(d.repEmp, true),
      tr(`${d.cargoEmp ? ', ' + d.cargoEmp : ''}${d.cpfRepEmp ? ', CPF: ' + d.cpfRepEmp : ''}${d.rgRepEmp ? ', RG: ' + d.rgRepEmp : ''}, conforme ato constitutivo da empresa ou procuração apresentada nos autos.`),
    ]));

    // ── Cláusula 3 ─────────────────────────────────────────────────────────────
    children.push(clausulaTit('DOS PARTICIPANTES E DAS QUANTIDADES REGISTRADAS'));
    children.push(pJust([
      tr('3.1. ', true),
      tr(`Figura como ${numSec <= 1 ? 'único ' : ''}PARTICIPANTE${numSec > 1 ? 'S' : ''} da presente Ata de Registro de Preços `),
      tr(d.secretaria, true), tr(', com os quantitativos estimados abaixo definidos.')
    ]));
    children.push(pJust([tr('3.2. ', true), tr('É vedado efetuar acréscimos nos quantitativos ou no valor máximo da despesa estabelecidos nesta Ata.')]));

    // ── Cláusula 4 — tabela por lote ────────────────────────────────────────────
    children.push(clausulaTit('DO PREÇO'));
    children.push(pJust([tr('4.1. ', true), tr('Valor Total Registrado: '), tr(`${formatBRL(d.totalEmp)} (${d.totalExtenso})`, true), tr('.')]));
    children.push(pJust([tr('4.2. ', true), tr('A '), tr('DETENTORA DA ATA', true), tr(' se compromete a executar o(s) serviço(s) registrados, de acordo com os seguintes preços:')]));

    // Tabela de itens agrupada por Lote
    const colW = [562, 3969, 709, 1134, 709, 850, 1134];
    const tableTotal = colW.reduce((a, b) => a + b, 0);

    const makeCell = (text, align, ci, bold = false, size = 17, spanCol = null, bgColor = null) => {
      const cellOpts = {
        borders: tblBorders,
        width: { size: spanCol ? spanCol : colW[ci], type: WidthType.DXA },
        margins: { top: 40, bottom: 40, left: 50, right: 50 },
        children: [new Paragraph({
          alignment: align,
          children: [new TextRun({ text: String(text ?? ''), bold, size, font: 'Arial', ...(bgColor ? { color: 'FFFFFF' } : {}) })]
        })]
      };
      if (spanCol) cellOpts.columnSpan = Math.round(spanCol / colW[ci] * colW.length);
      if (bgColor) cellOpts.shading = { fill: bgColor, type: ShadingType.SOLID };
      return new TableCell(cellOpts);
    };

    const tableRows = [
      new TableRow({ children: ['Lote','Descrição','Und.','Marca','Qtd.','Vl. Unit.','Vl. Total'].map((h, i) =>
        new TableCell({
          borders: tblBorders, width: { size: colW[i], type: WidthType.DXA },
          shading: { fill: '1A3A5C', type: ShadingType.SOLID },
          margins: { top: 40, bottom: 40, left: 50, right: 50 },
          children: [new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun({ text: h, bold: true, size: 18, font: 'Arial', color: 'FFFFFF' })] })]
        })
      )}),
    ];

    // Agrupa por lote
    const loteMap = new Map();
    emp.itens.forEach(item => {
      const k = String(item.lote || '1').trim();
      if (!loteMap.has(k)) loteMap.set(k, []);
      loteMap.get(k).push(item);
    });

    const multiLote = loteMap.size > 1;

    for (const [lote, itens] of loteMap) {
      if (multiLote) {
        // Linha de cabeçalho do lote
        tableRows.push(new TableRow({ children: [
          new TableCell({
            columnSpan: 7, borders: tblBorders,
            shading: { fill: '2C5F8A', type: ShadingType.SOLID },
            width: { size: tableTotal, type: WidthType.DXA },
            margins: { top: 30, bottom: 30, left: 50, right: 50 },
            children: [new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun({ text: `LOTE ${lote}`, bold: true, size: 17, font: 'Arial', color: 'FFFFFF' })] })]
          })
        ]}));
      }

      itens.forEach(item => {
        tableRows.push(new TableRow({ children: [
          { t: String(item.lote || ''), a: AlignmentType.CENTER, ci: 0 },
          { t: item.descricao || '',    a: AlignmentType.LEFT,   ci: 1 },
          { t: item.unidade || '',      a: AlignmentType.CENTER, ci: 2 },
          { t: item.marca || '',        a: AlignmentType.CENTER, ci: 3 },
          { t: fmtQtd(item.quantidade), a: AlignmentType.CENTER, ci: 4 },
          { t: fmtNum(item.vlUnit),     a: AlignmentType.RIGHT,  ci: 5 },
          { t: fmtNum(item.vlTotal),    a: AlignmentType.RIGHT,  ci: 6 },
        ].map(c => new TableCell({
          borders: tblBorders, width: { size: colW[c.ci], type: WidthType.DXA },
          margins: { top: 40, bottom: 40, left: 50, right: 50 },
          children: [new Paragraph({ alignment: c.a, children: [new TextRun({ text: c.t, size: 17, font: 'Arial' })] })]
        }))}));
      });

      if (multiLote) {
        const loteTotal = itens.reduce((s, i) => s + i.vlTotal, 0);
        tableRows.push(new TableRow({ children: [
          new TableCell({
            columnSpan: 6, borders: tblBorders,
            width: { size: colW.slice(0, 6).reduce((a, b) => a + b, 0), type: WidthType.DXA },
            margins: { top: 40, bottom: 40, left: 50, right: 50 },
            children: [new Paragraph({ alignment: AlignmentType.RIGHT, children: [new TextRun({ text: `SUBTOTAL LOTE ${lote}`, bold: true, size: 17, font: 'Arial' })] })]
          }),
          new TableCell({
            borders: tblBorders, width: { size: colW[6], type: WidthType.DXA },
            margins: { top: 40, bottom: 40, left: 50, right: 50 },
            children: [new Paragraph({ alignment: AlignmentType.RIGHT, children: [new TextRun({ text: fmtNum(loteTotal), bold: true, size: 17, font: 'Arial' })] })]
          }),
        ]}));
      }
    }

    // Linha VALOR TOTAL
    tableRows.push(new TableRow({ children: [
      new TableCell({
        columnSpan: 6, borders: tblBorders,
        width: { size: colW.slice(0, 6).reduce((a, b) => a + b, 0), type: WidthType.DXA },
        shading: { fill: 'E8F0F8', type: ShadingType.SOLID },
        margins: { top: 40, bottom: 40, left: 50, right: 50 },
        children: [new Paragraph({ alignment: AlignmentType.RIGHT, children: [new TextRun({ text: 'VALOR TOTAL', bold: true, size: 18, font: 'Arial' })] })]
      }),
      new TableCell({
        borders: tblBorders, width: { size: colW[6], type: WidthType.DXA },
        shading: { fill: 'E8F0F8', type: ShadingType.SOLID },
        margins: { top: 40, bottom: 40, left: 50, right: 50 },
        children: [new Paragraph({ alignment: AlignmentType.RIGHT, children: [new TextRun({ text: fmtNum(d.totalEmp), bold: true, size: 18, font: 'Arial' })] })]
      }),
    ]}));

    children.push(new Table({ width: { size: tableTotal, type: WidthType.DXA }, columnWidths: colW, rows: tableRows }));
    children.push(new Paragraph({ spacing: { after: 120 } }));
    children.push(pJust([tr('4.3. ', true), tr('Os preços registrados abrangerão os custos diretos e indiretos decorrentes da prestação dos serviços, incluindo tributos, encargos trabalhistas e comerciais, seguros, despesas de administração, lucro, custos com transporte, frete e demais despesas correlatas.')]));

    // ── Cláusulas 5 a 16 ───────────────────────────────────────────────────────
    children.push(clausulaTit('DO PRAZO DE VIGÊNCIA E DA PRORROGAÇÃO'));
    children.push(pJust([tr('5.1. ', true), tr('O prazo de vigência da Ata será de 01 (um) ano, contado da data de sua assinatura, podendo ser prorrogado, por igual período, desde que seja comprovada a vantajosidade dos preços registrados.')]));
    children.push(pJust([tr('5.2. ', true), tr('A prorrogação fica condicionada à comprovação da vantajosidade dos preços registrados, mediante pesquisa de preço a ser realizada com a utilização dos parâmetros estabelecidos no art. 23 da Lei Federal nº 14.133/21.')]));
    children.push(pJust([tr('5.3. ', true), tr('As quantidades registradas poderão ser renovadas, desde que haja previsão na fase de planejamento da contratação e no ato convocatório.')]));

    children.push(clausulaTit('DO REAJUSTE'));
    children.push(pJust([tr('6.1. ', true), tr('O preço registrado nesta Ata apenas poderá ser reajustado após decorrido 1 (um) ano da data de elaboração do orçamento estimado da licitação, mediante aplicação do Índice Nacional de Preços ao Consumidor Amplo – IPCA, fornecido pelo IBGE.')]));
    children.push(pJust([tr('6.2. ', true), tr('A '), tr('DETENTORA DA ATA ', true), tr('deverá apresentar o pedido formal de reajuste ao '), tr('GERENCIADOR ', true), tr('durante a vigência da Ata e antes da data de eventual formalização da prorrogação do seu prazo de vigência, sob pena de preclusão do direito ao reajustamento.')]));
    children.push(pJust([tr('6.3. ', true), tr('O pedido de reajuste deverá ser analisado no prazo máximo de 10 (dez) dias e será formalizado mediante termo aditivo.')]));
    children.push(pJust([tr('6.4. ', true), tr('Aplicado o reajuste na Ata, os contratos formalizados posteriormente à sua concessão já serão firmados com o preço reajustado.')]));

    children.push(clausulaTit('DA REVISÃO DOS PREÇOS REGISTRADOS'));
    children.push(pJust([tr('7.1. ', true), tr('Quando o preço registrado se tornar superior ao preço praticado no mercado por motivo superveniente decorrente de força maior, caso fortuito, fato do príncipe ou fatos imprevisíveis ou previsíveis de efeitos incalculáveis, e for inviável a manutenção da Ata nas condições originalmente pactuadas, o '), tr('GERENCIADOR ', true), tr('convocará a '), tr('DETENTORA DA ATA ', true), tr('para negociar a redução do preço registrado.')]));
    children.push(pJust([tr('7.1.1. ', true), tr('A recusa da '), tr('DETENTORA DA ATA ', true), tr('em reduzir seus preços na forma prevista no item 7.1. implicará o cancelamento parcial ou integral do registro de preços e a liberação da '), tr('DETENTORA DA ATA', true), tr(', sem aplicação de penalidades administrativas.')]));
    children.push(pJust([tr('7.2. ', true), tr('Quando o preço registrado se tornar superior em virtude da criação, alteração ou extinção de quaisquer tributos ou encargos legais, com comprovada repercussão sobre a Ata, o '), tr('GERENCIADOR ', true), tr('convocará a '), tr('DETENTORA ', true), tr('para proceder à redução dos preços de acordo com os novos encargos.')]));
    children.push(pJust([tr('7.3. ', true), tr('Quando o preço de mercado se tornar superior ao preço registrado, é facultado à '), tr('DETENTORA DA ATA ', true), tr('requerer a revisão dos valores, desde que comprovados os requisitos legais.')]));
    children.push(pJust([tr('7.4. ', true), tr('Qualquer revisão nos preços registrados deve ser formalizada mediante termo aditivo.')]));

    children.push(clausulaTit('DA ORDEM DE PREFERÊNCIA NO CONSUMO DA ATA'));
    children.push(pJust([tr('8.1. ', true), tr('O consumo da Ata deverá ocorrer primeiro no item/lote mais vantajoso, consumindo-se os demais lotes nessa sequência apenas quando exaurido o quantitativo daquele.')]));
    children.push(pJust([tr('8.2. ', true), tr('Se a mesma empresa vencer a licitação nas cotas ampla e reservada com preços distintos, o consumo deve ocorrer primeiro no mais vantajoso.')]));
    children.push(pJust([tr('8.3. ', true), tr('Se empresas distintas vencerem cotas ampla e reservada com preços iguais, a cota reservada terá prioridade de contratação.')]));

    children.push(clausulaTit('DAS CONTRATAÇÕES DECORRENTES DA ATA DE REGISTRO DE PREÇOS'));
    children.push(pJust([tr('9.1. ', true), tr('A '), tr('DETENTORA DA ATA ', true), tr('está obrigada a celebrar as contratações que dela poderão advir, observadas as condições estabelecidas no Edital, em seus anexos e nesta Ata.')]));
    children.push(pJust([tr('9.2. ', true), tr('As contratações decorrentes desta Ata de Registro de Preços serão formalizadas mediante a assinatura de termo de contrato, respeitado o prazo de vigência da Ata.')]));
    children.push(pJust([tr('9.3. ', true), tr('A '), tr('DETENTORA DA ATA ', true), tr('será convocada para assinatura do termo de contrato no prazo de 03 dias úteis a contar da convocação, sob pena de decair o direito à contratação.')]));
    children.push(pJust([tr('9.5. ', true), tr('O não comparecimento ou a recusa injustificada da '), tr('DETENTORA DA ATA ', true), tr('em assinar o contrato no prazo assinalado enseja o cancelamento do registro de preços e a aplicação das penalidades previstas no Edital.')]));

    children.push(clausulaTit('DAS OBRIGAÇÕES DO ÓRGÃO GERENCIADOR DA ATA'));
    [
      ['10.1.1.', 'Assinar, gerenciar e fiscalizar a Ata de Registro de Preços;'],
      ['10.1.2.', 'Divulgar a Ata e suas eventuais alterações, durante toda a sua vigência, no Portal Nacional de Contratações Públicas;'],
      ['10.1.3.', 'Autorizar e gerenciar pedidos de consumo dos órgãos participantes e pedidos de adesão dos não participantes;'],
      ['10.1.4.', 'Analisar pedidos de reajuste e revisão dos preços registrados, conduzindo as renegociações necessárias;'],
      ['10.1.5.', 'Formalizar a prorrogação do prazo de vigência da Ata, quando cabível;'],
    ].forEach(([n, t]) => children.push(pJust([tr(n + ' ', true), tr(t)])));

    children.push(clausulaTit('DAS OBRIGAÇÕES DA DETENTORA DA ATA'));
    [
      ['11.1.1.', 'Manter o preço registrado e demais condições previstas durante todo o prazo de vigência da Ata de Registro de Preços;'],
      ['11.1.2.', 'Manter, durante toda a vigência da Ata, as condições de habilitação exigidas para participação na licitação;'],
      ['11.1.3.', 'Assinar os contratos decorrentes desta Ata no prazo assinalado.'],
      ['11.1.4.', 'Prestar as informações solicitadas pelo GERENCIADOR no prazo máximo de 05 (cinco) dias úteis após o recebimento da solicitação.'],
    ].forEach(([n, t]) => children.push(pJust([tr(n + ' ', true), tr(t)])));

    children.push(clausulaTit('DA ADESÃO À ATA DE REGISTRO DE PREÇOS POR ÓRGÃOS NÃO PARTICIPANTES'));
    children.push(pJust([tr('12.1. ', true), tr('A presente Ata poderá ser utilizada por qualquer órgão ou entidade da Administração Pública que não tenha participado dos procedimentos iniciais da licitação, doravante denominado NÃO PARTICIPANTE, mediante anuência do GERENCIADOR.')]));
    children.push(pJust([tr('12.2. ', true), tr('Cada órgão ou entidade NÃO PARTICIPANTE poderá aderir a até 50% (cinquenta por cento) do quantitativo dos itens registrados na Ata.')]));
    children.push(pJust([tr('12.3. ', true), tr('A soma de todas as adesões por NÃO PARTICIPANTES não poderá exceder ao dobro do quantitativo de cada item registrado.')]));

    children.push(clausulaTit('DO CANCELAMENTO DO REGISTRO DE PREÇOS'));
    children.push(pJust([tr('13.1. ', true), tr('O registro de preços será cancelado quando a '), tr('DETENTORA DA ATA ', true), tr('descumprir as condições nela previstas, não mantiver as condições de habilitação, ou recusar-se injustificadamente a assinar os contratos decorrentes.')]));
    children.push(pJust([tr('13.2. ', true), tr('A Ata de Registro de Preços será cancelada também por razões de interesse público ou em decorrência de caso fortuito ou força maior, devidamente comprovados e justificados.')]));
    children.push(pJust([tr('13.3. ', true), tr('Será assegurado o contraditório e a ampla defesa antes do cancelamento do registro de preços.')]));

    children.push(clausulaTit('DAS INFRAÇÕES E SANÇÕES ADMINISTRATIVAS'));
    children.push(pJust([tr('14.1. ', true), tr('Comete infração administrativa a '), tr('DETENTORA DA ATA ', true), tr('que não assinar o contrato dentro do prazo, recusar reduzir preços ou não mantiver os preços registrados após indeferimento de revisão.')]));
    children.push(pJust([tr('14.2. ', true), tr('A penalidade de multa será de 1% a 10% sobre o valor total da Ata, observado o valor mínimo de R$ 10.000,00 e o máximo de R$ 100.000,00, além de impedimento de licitar e contratar com o Município de Chã de Alegria por 6 a 12 meses.')]));

    children.push(clausulaTit('DA PUBLICAÇÃO'));
    children.push(pJust([tr('15.1. ', true), tr('Esta Ata de Registro de Preço será publicada no Portal Nacional de Contratações Públicas (PNCP) como condição de sua eficácia, devendo a sua divulgação ser mantida durante toda a vigência.')]));

    children.push(clausulaTit('DO FORO'));
    children.push(pJust([tr('16.1. ', true), tr(`Fica eleito o Foro da Comarca de ${d.orgao.comarca}-PE para os litígios decorrentes deste instrumento, com prejuízo a qualquer outro, por mais privilegiado que seja.`)]));

    // ── Local e data ───────────────────────────────────────────────────────────
    children.push(new Paragraph({ spacing: { before: 280, after: 400 } }));
    children.push(pCenter(`Chã de Alegria-PE, ${dataExtenso(d.dataAss)}.`));

    // ── Assinaturas ────────────────────────────────────────────────────────────
    const topLine = { style: BorderStyle.SINGLE, size: 4, color: '000000' };
    children.push(new Table({
      width: { size: CONTENT_W, type: WidthType.DXA },
      columnWidths: [4540, 4532],
      rows: [new TableRow({ children: [
        new TableCell({
          borders: { ...noBorders, top: topLine }, width: { size: 4540, type: WidthType.DXA },
          margins: { top: 80, bottom: 80, left: 80, right: 80 },
          children: [
            new Paragraph({ alignment: AlignmentType.CENTER, children: [tr(d.orgao.representante, true)] }),
            new Paragraph({ alignment: AlignmentType.CENTER, children: [tr(d.orgao.nome)] }),
            new Paragraph({ alignment: AlignmentType.CENTER, children: [tr('ÓRGÃO GERENCIADOR')] }),
          ]
        }),
        new TableCell({
          borders: { ...noBorders, top: topLine }, width: { size: 4532, type: WidthType.DXA },
          margins: { top: 80, bottom: 80, left: 80, right: 80 },
          children: [
            new Paragraph({ alignment: AlignmentType.CENTER, children: [tr(d.repEmp || '____________________', true)] }),
            new Paragraph({ alignment: AlignmentType.CENTER, children: [tr(d.emp.razaoSocial)] }),
            new Paragraph({ alignment: AlignmentType.CENTER, children: [tr('EMPRESA REGISTRADA')] }),
          ]
        }),
      ]})]
    }));

    // Gerar blob e download
    const doc = new Document({
      sections: [{ properties: { page: { size: { width: 11906, height: 16838 }, margin: { top: 1702, right: 1416, bottom: 1701, left: 1418 } } }, children }]
    });
    const blob = await Packer.toBlob(doc);
    const nomeArquivo = `ATA_SRP_${d.orgaoSigla}_N_${d.numAtaFmt}-${ANO}_${d.emp.razaoSocial.replace(/[^A-Za-z0-9]/g, '_').substring(0, 30)}.docx`;
    _downloadBlob(blob, nomeArquivo);
    await new Promise(r => setTimeout(r, 800));

    resultados.push({
      orgao_sigla: orgaoSigla, num_ata: numAta, num_ata_fmt: numAtaFmt, ano: ANO,
      empresa_cnpj: emp.cnpj, empresa_nome: emp.razaoSocial,
      num_processo: formData.numProcesso, num_pregao: formData.numPregao,
      secretaria: formData.secretaria, objeto: formData.objeto,
      data_assinatura: formData.dataAssinatura, data_homologacao: formData.dataHomologacao,
      valor_total: d.totalEmp,
    });
  }

  return resultados;
}

// ── Extrato para Diário Oficial / PNCP ────────────────────────────────────────
export async function gerarExtrato({ empresas, orgaoAtual, orgaoSigla, formData }) {
  const docx = getDocx();
  const { Document, Packer, Paragraph, TextRun, AlignmentType, BorderStyle } = docx;
  const SZ = 20;

  const tr = (text, bold = false) => new TextRun({ text: String(text ?? ''), bold, size: SZ, font: 'Arial' });
  const pJust = (runs, after = 200) => new Paragraph({
    alignment: AlignmentType.JUSTIFIED, spacing: { before: 0, after },
    children: Array.isArray(runs) ? runs : [tr(runs)]
  });
  const pCenter = (text, bold = false, after = 200) => new Paragraph({
    alignment: AlignmentType.CENTER, spacing: { before: 0, after },
    children: [tr(text, bold)]
  });
  const sep = () => new Paragraph({ spacing: { before: 120, after: 120 }, children: [tr('_'.repeat(80))] });

  const children = [];
  children.push(pCenter('EXTRATO DE ATAS DE REGISTRO DE PREÇOS', true, 120));
  children.push(pCenter(`PROCESSO LICITATÓRIO ${orgaoSigla} Nº ${formData.numProcesso || '___/'+ANO}`, true, 120));
  children.push(pCenter(`PREGÃO ELETRÔNICO ${orgaoSigla} Nº ${formData.numPregao || '___/'+ANO}`, true, 360));

  Object.values(empresas).forEach((emp, idx) => {
    const numAta = String(idx + 1).padStart(3, '0');
    const totalEmp = emp.itens.reduce((s, i) => s + i.vlTotal, 0);
    children.push(pJust([tr(`ATA DE REGISTRO DE PREÇOS ${orgaoSigla} Nº ${numAta}/${ANO}`, true)]));
    children.push(pJust([tr('CONTRATANTE: ', true), tr(`${orgaoAtual.nome}, inscrito no CNPJ/MF Nº ${orgaoAtual.cnpj}, com sede à ${orgaoAtual.endereco}.`)]));
    children.push(pJust([tr('CONTRATADA: ', true), tr(`${emp.razaoSocial}, CNPJ/MF Nº ${emp.cnpj}.`)]));
    children.push(pJust([tr('OBJETO: ', true), tr(formData.objeto || 'Registro de preços pelo prazo de 12 (doze) meses.')]));
    children.push(pJust([tr('VALOR TOTAL: ', true), tr(`${formatBRL(totalEmp)} (${valorExtenso(totalEmp)}).`)]));
    children.push(pJust([tr('VIGÊNCIA: ', true), tr(`12 (doze) meses, a contar de ${dataFormatada(formData.dataAssinatura)}.`)]));
    children.push(pJust([tr('PROCESSO: ', true), tr(`${orgaoSigla} Nº ${formData.numProcesso || '___/'+ANO}  |  PREGÃO: ${orgaoSigla} Nº ${formData.numPregao || '___/'+ANO}`)]));
    children.push(pJust([tr('DATA DA ASSINATURA: ', true), tr(dataFormatada(formData.dataAssinatura))]));
    children.push(pJust([tr('DATA DA HOMOLOGAÇÃO: ', true), tr(dataFormatada(formData.dataHomologacao))]));
    children.push(pJust([tr('PARTICIPANTES: ', true), tr(formData.secretaria || 'Não informado')]));
    children.push(sep());
  });

  const doc = new Document({
    sections: [{ properties: { page: { size: { width: 11906, height: 16838 }, margin: { top: 1702, right: 1416, bottom: 1701, left: 1418 } } }, children }]
  });
  const blob = await Packer.toBlob(doc);
  _downloadBlob(blob, `EXTRATO_ATA_SRP_${orgaoSigla}_PREGAO_${(formData.numPregao || 'XX').replace(/\//g,'_')}-${ANO}.docx`);
}

function _downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = filename; a.style.display = 'none';
  document.body.appendChild(a); a.click();
  setTimeout(() => { document.body.removeChild(a); URL.revokeObjectURL(url); }, 2000);
}
