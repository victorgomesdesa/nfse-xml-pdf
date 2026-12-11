// Monta o DANFSe (Documento Auxiliar da NFS-e) em HTML a partir do XML.
// Sem dependências: usado pelo viewer.html da extensão e pelo test/preview.html.
(function (global) {
  'use strict';

  // ---------- utilidades ----------
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  // Busca por caminho "a/b/c" ignorando namespace; devolve o 1º elemento encontrado.
  function el(ctx, path) {
    if (!ctx) return null;
    let cur = ctx;
    for (const name of path.split('/')) {
      const found = cur.getElementsByTagNameNS('*', name);
      if (!found.length) return null;
      cur = found[0];
    }
    return cur;
  }
  const txt = (ctx, path) => (el(ctx, path)?.textContent || '').trim();

  const onlyDigits = (s) => String(s || '').replace(/\D/g, '');
  function fmtDoc(s) {
    const d = onlyDigits(s);
    if (d.length === 14) return d.replace(/^(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})$/, '$1.$2.$3/$4-$5');
    if (d.length === 11) return d.replace(/^(\d{3})(\d{3})(\d{3})(\d{2})$/, '$1.$2.$3-$4');
    return s || '';
  }
  const fmtCep = (s) => { const d = onlyDigits(s); return d.length === 8 ? d.replace(/^(\d{5})(\d{3})$/, '$1-$2') : (s || ''); };
  function fmtFone(s) {
    const d = onlyDigits(s);
    if (d.length === 11) return d.replace(/^(\d{2})(\d{5})(\d{4})$/, '($1) $2-$3');
    if (d.length === 10) return d.replace(/^(\d{2})(\d{4})(\d{4})$/, '($1) $2-$3');
    return s || '';
  }
  function money(v) {
    if (v === '' || v == null) return '';
    const n = Number(v);
    return isNaN(n) ? v : n.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
  }
  function pct(v) {
    if (v === '' || v == null) return '';
    const n = Number(v);
    return isNaN(n) ? v : n.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 4 }) + '%';
  }
  function fmtDate(s, withTime) {
    if (!s) return '';
    const m = s.match(/^(\d{4})-(\d{2})-(\d{2})(?:T(\d{2}):(\d{2}):(\d{2}))?/);
    if (!m) return s;
    const d = `${m[3]}/${m[2]}/${m[1]}`;
    return withTime && m[4] ? `${d} ${m[4]}:${m[5]}:${m[6]}` : d;
  }
  const fmtCTribNac = (c) => { const d = onlyDigits(c); return d.length === 6 ? d.replace(/^(\d{2})(\d{2})(\d{2})$/, '$1.$2.$3') : (c || ''); };

  // ---------- tabelas do leiaute nacional ----------
  const MAP = {
    tribISSQN: { 1: 'Operação tributável', 2: 'Imunidade', 3: 'Exportação de serviço', 4: 'Não incidência' },
    tpRetISSQN: { 1: 'Não retido', 2: 'Retido pelo tomador', 3: 'Retido pelo intermediário' },
    opSimpNac: { 1: 'Não optante', 2: 'Optante - MEI', 3: 'Optante - ME/EPP' },
    regEspTrib: { 0: 'Nenhum', 1: 'Ato cooperado', 2: 'Estimativa', 3: 'Microempresa municipal', 4: 'Notário ou registrador', 5: 'Profissional autônomo', 6: 'Sociedade de profissionais', 9: 'Outros' },
    tpAmb: { 1: 'Produção', 2: 'Homologação' },
    ambGer: { 1: 'Prefeitura', 2: 'Sistema Nacional NFS-e' },
    cStat: { 100: 'NFS-e gerada', 101: 'NFS-e de substituição gerada', 102: 'NFS-e de decisão judicial', 103: 'NFS-e avulsa' },
    tpRetPisCofins: { 0: 'Não retido', 1: 'Retido', 2: 'Não retido' },
    finNFSe: { 0: 'Regular' },
  };
  const lbl = (map, v) => (v === '' ? '' : (MAP[map][v] ? `${MAP[map][v]}` : v));

  // ---------- blocos de layout ----------
  // fields: [[rótulo, valor, colunas(1..4)], ...] — campos vazios são omitidos.
  function grid(fields) {
    const cells = fields
      .filter((f) => f && f[1] !== '' && f[1] != null)
      .map(([label, value, span = 1]) => `<div class="f s${span}"><span class="l">${esc(label)}</span><span class="v">${esc(value)}</span></div>`)
      .join('');
    return cells ? `<div class="grid">${cells}</div>` : '';
  }
  const section = (title, body) => (body ? `<section><h2>${esc(title)}</h2>${body}</section>` : '');

  function address(endEl, fallbackNames) {
    if (!endEl) return '';
    const lgr = txt(endEl, 'xLgr'), nro = txt(endEl, 'nro'), cpl = txt(endEl, 'xCpl'), bairro = txt(endEl, 'xBairro');
    return [lgr && (lgr + (nro ? ', ' + nro.replace(/^0+(?=\d)/, '') : '')), cpl, bairro].filter(Boolean).join(' - ');
  }
  function municipio(endEl, names) {
    if (!endEl) return '';
    const cMun = txt(endEl, 'cMun');
    const uf = txt(endEl, 'UF');
    const nome = names[cMun] || '';
    if (nome) return nome + (uf ? ' / ' + uf : '');
    const ext = txt(endEl, 'xCidade');
    if (ext) return ext + (txt(endEl, 'cPais') ? ' (' + txt(endEl, 'cPais') + ')' : '');
    return cMun ? `Cód. IBGE ${cMun}` + (uf ? ' / ' + uf : '') : '';
  }

  function pessoa(p, names, extra) {
    if (!p) return '';
    const doc = txt(p, 'CNPJ') || txt(p, 'CPF') || txt(p, 'NIF');
    const endEl = el(p, 'enderNac') || el(p, 'end');
    return grid([
      ['Nome / Razão social', txt(p, 'xNome'), 3],
      ['CNPJ / CPF / NIF', fmtDoc(doc)],
      ['Inscrição municipal', txt(p, 'IM')],
      ['Telefone', fmtFone(txt(p, 'fone'))],
      ['E-mail', txt(p, 'email'), 2],
      ['Endereço', address(endEl), 2],
      ['Município', municipio(endEl, names)],
      ['CEP', fmtCep(txt(endEl, 'CEP'))],
      ...(extra || []),
    ]);
  }

  // ---------- NFS-e padrão Nacional ----------
  function renderNacional(doc) {
    const inf = el(doc, 'infNFSe');
    const dps = el(inf, 'infDPS');
    const emit = el(inf, 'emit');
    const prest = el(dps, 'prest');
    const toma = el(dps, 'toma');
    const interm = el(dps, 'interm');
    const serv = el(dps, 'serv');
    const valDps = el(dps, 'valores');
    const valNfse = (() => { // <valores> filho direto de infNFSe
      for (const c of inf.children) if (c.localName === 'valores') return c;
      return null;
    })();
    const trib = el(valDps, 'trib');

    const chave = (inf.getAttribute('Id') || '').replace(/^NFS/, '');
    const nNFSe = txt(inf, 'nNFSe');

    // Mapa cód. IBGE -> nome, com o que a própria nota traz.
    const names = {};
    names[txt(dps, 'cLocEmi')] = txt(inf, 'xLocEmi');
    names[txt(inf, 'cLocIncid')] = txt(inf, 'xLocIncid');
    names[txt(serv, 'locPrest/cLocPrestacao')] = txt(inf, 'xLocPrestacao');

    // Emitente: dados do <emit> + regime do <prest>
    const emitHtml = pessoa(emit, names, [
      ['Simples Nacional', lbl('opSimpNac', txt(prest, 'regTrib/opSimpNac')), 2],
      ['Regime especial', lbl('regEspTrib', txt(prest, 'regTrib/regEspTrib')), 2],
    ]);

    const locPrest = txt(inf, 'xLocPrestacao') || txt(serv, 'locPrest/cLocPrestacao') || (txt(serv, 'locPrest/cPaisPrestacao') ? 'Exterior - ' + txt(serv, 'locPrest/cPaisPrestacao') : '');
    const servHtml =
      grid([
        ['Código de tributação nacional', fmtCTribNac(txt(serv, 'cServ/cTribNac'))],
        ['Código de tributação municipal', txt(serv, 'cServ/cTribMun')],
        ['Código NBS', txt(serv, 'cServ/cNBS')],
        ['Local da prestação', locPrest],
        ['Descrição do código nacional', txt(inf, 'xTribNac'), 4],
        ['Descrição NBS', txt(inf, 'xNBS'), 4],
      ]) +
      (txt(serv, 'cServ/xDescServ') ? `<div class="desc"><span class="l">Descrição do serviço</span><div class="v pre">${esc(txt(serv, 'cServ/xDescServ'))}</div></div>` : '');

    // Tributação municipal
    const tribMun = el(trib, 'tribMun');
    const munHtml = grid([
      ['Tributação do ISSQN', lbl('tribISSQN', txt(tribMun, 'tribISSQN'))],
      ['Município de incidência', txt(inf, 'xLocIncid')],
      ['Retenção do ISSQN', lbl('tpRetISSQN', txt(tribMun, 'tpRetISSQN'))],
      ['Regime especial', lbl('regEspTrib', txt(prest, 'regTrib/regEspTrib'))],
      ['Base de cálculo', money(txt(valNfse, 'vBC'))],
      ['Alíquota aplicada', pct(txt(valNfse, 'pAliqAplic') || txt(tribMun, 'pAliq'))],
      ['Valor do ISSQN', money(txt(valNfse, 'vISSQN'))],
      ['Suspensão / benefício', txt(tribMun, 'exigSusp/tpSusp') || txt(tribMun, 'BM/nBM')],
    ]);

    // Tributação federal
    const tribFed = el(trib, 'tribFed');
    const pc = el(tribFed, 'piscofins');
    const fedHtml = grid([
      ['CST PIS/COFINS', txt(pc, 'CST')],
      ['Base PIS/COFINS', money(txt(pc, 'vBCPisCofins'))],
      ['PIS', money(txt(pc, 'vPis')) + (txt(pc, 'pAliqPis') ? ` (${pct(txt(pc, 'pAliqPis'))})` : '')],
      ['COFINS', money(txt(pc, 'vCofins')) + (txt(pc, 'pAliqCofins') ? ` (${pct(txt(pc, 'pAliqCofins'))})` : '')],
      ['Retenção PIS/COFINS', lbl('tpRetPisCofins', txt(pc, 'tpRetPisCofins'))],
      ['IRRF retido', money(txt(tribFed, 'vRetIRRF'))],
      ['CSLL retida', money(txt(tribFed, 'vRetCSLL'))],
      ['Contribuição previdenciária retida', money(txt(tribFed, 'vRetCP'))],
    ]);

    // Valores totais
    const vServ = txt(valDps, 'vServPrest/vServ');
    const vRecebido = txt(valDps, 'vServPrest/vReceb');
    const totHtml = grid([
      ['Valor do serviço', money(vServ)],
      ['Valor recebido (intermediário)', money(vRecebido)],
      ['Desconto incondicionado', money(txt(valDps, 'vDescCondIncond/vDescIncond'))],
      ['Desconto condicionado', money(txt(valDps, 'vDescCondIncond/vDescCond'))],
      ['Total de retenções federais', money(txt(valNfse, 'vTotalRet'))],
      ['Dedução / redução', money(txt(valDps, 'vDedRed/vDR'))],
    ]) + `<div class="liq"><span>Valor líquido da NFS-e</span><strong>${esc(money(txt(valNfse, 'vLiq') || vServ))}</strong></div>`;

    // Tributos aproximados (Lei 12.741)
    const tt = el(trib, 'totTrib');
    const ttHtml = tt ? grid([
      ['Federais', money(txt(tt, 'vTotTribFed')) || pct(txt(tt, 'pTotTribFed'))],
      ['Estaduais', money(txt(tt, 'vTotTribEst')) || pct(txt(tt, 'pTotTribEst'))],
      ['Municipais', money(txt(tt, 'vTotTribMun')) || pct(txt(tt, 'pTotTribMun'))],
      ['Simples Nacional', pct(txt(tt, 'pTotTribSN'))],
    ]) : '';

    // IBS / CBS (Reforma Tributária) — <IBSCBS> filho direto de infNFSe
    let ibsHtml = '';
    const ibs = [...inf.children].find((c) => c.localName === 'IBSCBS');
    if (ibs) {
      const ibsDps = el(dps, 'IBSCBS');
      ibsHtml = grid([
        ['Localidade de incidência', txt(ibs, 'xLocalidadeIncid')],
        ['CST', txt(ibsDps, 'gIBSCBS/CST')],
        ['Classificação tributária', txt(ibsDps, 'gIBSCBS/cClassTrib')],
        ['Indicador de operação', txt(ibsDps, 'cIndOp')],
        ['Base de cálculo', money(txt(ibs, 'valores/vBC'))],
        ['Alíquota IBS UF', pct(txt(ibs, 'uf/pAliqEfetUF') || txt(ibs, 'uf/pIBSUF'))],
        ['Alíquota IBS Mun.', pct(txt(ibs, 'mun/pAliqEfetMun') || txt(ibs, 'mun/pIBSMun'))],
        ['Alíquota CBS', pct(txt(ibs, 'fed/pAliqEfetCBS') || txt(ibs, 'fed/pCBS'))],
        ['Valor IBS UF', money(txt(ibs, 'gIBSUFTot/vIBSUF'))],
        ['Valor IBS Mun.', money(txt(ibs, 'gIBSMunTot/vIBSMun'))],
        ['Valor total IBS', money(txt(ibs, 'gIBS/vIBSTot'))],
        ['Valor CBS', money(txt(ibs, 'gCBS/vCBS'))],
        ['Valor total da NF', money(txt(ibs, 'totCIBS/vTotNF')), 2],
      ]);
    }

    const infCompl = [txt(serv, 'infoCompl/xInfComp'), txt(serv, 'infoCompl/xPed') && 'Pedido: ' + txt(serv, 'infoCompl/xPed')].filter(Boolean).join('\n');
    const consulta = chave ? `https://www.nfse.gov.br/ConsultaPublica/?tpc=1&chave=${chave}` : '';
    const ambiente = txt(dps, 'tpAmb');

    const html = `
      <div class="page">
        ${ambiente === '2' ? '<div class="watermark">HOMOLOGAÇÃO - SEM VALOR FISCAL</div>' : ''}
        <header class="top">
          <div class="brand">
            <div class="t1">DANFSe</div>
            <div class="t2">Documento Auxiliar da NFS-e</div>
          </div>
          <div class="nfnum">
            <span class="l">Número da NFS-e</span>
            <span class="big">${esc(nNFSe)}</span>
          </div>
          <div class="mun">
            <div>${esc(txt(inf, 'xLocEmi'))}</div>
            <div class="small">${esc(lbl('ambGer', txt(inf, 'ambGer')))}</div>
          </div>
        </header>

        <section class="ident">
          ${grid([
            ['Chave de acesso da NFS-e', chave, 4],
            ['Competência', fmtDate(txt(dps, 'dCompet'))],
            ['Data/hora de emissão da NFS-e', fmtDate(txt(inf, 'dhProc'), true)],
            ['Número da DPS / Série', [txt(dps, 'nDPS'), txt(dps, 'serie')].filter(Boolean).join(' / ')],
            ['Data/hora de emissão da DPS', fmtDate(txt(dps, 'dhEmi'), true)],
            ['Situação', lbl('cStat', txt(inf, 'cStat'))],
            ['Ambiente', lbl('tpAmb', ambiente)],
            ['Nº DFS-e', txt(inf, 'nDFSe')],
            ['Versão aplicativo', txt(inf, 'verAplic')],
          ])}
        </section>

        ${section('Emitente / Prestador do serviço', emitHtml)}
        ${section('Tomador do serviço', toma ? pessoa(toma, names) : '<p class="muted">Tomador não identificado</p>')}
        ${interm ? section('Intermediário do serviço', pessoa(interm, names)) : ''}
        ${section('Serviço prestado', servHtml)}
        ${section('Tributação municipal (ISSQN)', munHtml)}
        ${section('Tributação federal', fedHtml)}
        ${section('IBS / CBS (Reforma Tributária)', ibsHtml)}
        ${section('Valor total da NFS-e', totHtml)}
        ${section('Totais aproximados dos tributos', ttHtml)}
        ${section('Informações complementares', infCompl ? `<div class="v pre">${esc(infCompl)}</div>` : '')}

        ${consulta ? `<footer class="foot">Consulte a autenticidade em <span class="url">${esc(consulta)}</span></footer>` : ''}
      </div>`;

    const tomaNome = txt(toma, 'xNome');
    return {
      html,
      title: `NFSe_${nNFSe || 'sem-numero'}${tomaNome ? '_' + tomaNome : ''}`.replace(/[\\/:*?"<>|]+/g, ' ').slice(0, 120),
    };
  }

  // ---------- fallback genérico (layouts municipais) ----------
  function renderGeneric(doc) {
    const rows = [];
    const skip = new Set(['Signature']);
    (function walk(node, depth) {
      for (const c of node.children) {
        if (skip.has(c.localName)) continue;
        if (c.children.length) {
          rows.push(`<tr class="grp"><td colspan="2" style="padding-left:${depth * 14 + 6}px">${esc(c.localName)}</td></tr>`);
          walk(c, depth + 1);
        } else {
          rows.push(`<tr><td class="k" style="padding-left:${depth * 14 + 6}px">${esc(c.localName)}</td><td>${esc(c.textContent.trim())}</td></tr>`);
        }
      }
    })(doc.documentElement, 0);
    const num = txt(doc, 'Numero') || txt(doc, 'nNFSe');
    return {
      html: `<div class="page"><header class="top"><div class="brand"><div class="t1">NFS-e</div><div class="t2">Leiaute municipal - visualização dos dados do XML</div></div><div class="nfnum"><span class="l">Número</span><span class="big">${esc(num)}</span></div></header><table class="generic">${rows.join('')}</table></div>`,
      title: `NFSe_${num || 'xml'}`,
    };
  }

  function renderNFSe(xmlText) {
    const doc = new DOMParser().parseFromString(xmlText, 'application/xml');
    if (doc.getElementsByTagName('parsererror').length) throw new Error('XML inválido ou incompleto.');
    if (el(doc, 'infNFSe') && el(doc, 'infDPS')) return renderNacional(doc);
    return renderGeneric(doc);
  }

  // Coloca o HTML do DANFSe na página sem innerHTML: o texto já vem escapado em esc(),
  // e o DOMParser monta os nós num documento inerte (scripts não rodam).
  function mountDanfse(container, html) {
    const parsed = new DOMParser().parseFromString(`<!DOCTYPE html><body>${html}</body>`, 'text/html');
    container.replaceChildren(...parsed.body.childNodes);
    fitDanfse(container);
  }

  // Mensagem simples (erro/aviso) no lugar do DANFSe.
  function showMessage(container, text) {
    const page = document.createElement('div');
    page.className = 'page';
    const p = document.createElement('p');
    p.textContent = text;
    page.append(p);
    container.replaceChildren(page);
  }

  // Em tela estreita (celular), reduz a folha A4 para caber na largura, sem mudar o layout
  // interno (o gerador de PDF desfaz essa escala).
  function fitDanfse(container) {
    const page = container.querySelector('.page');
    if (!page) return;
    page.style.transform = '';
    container.style.height = '';
    const avail = document.documentElement.clientWidth - 16;
    const s = Math.min(1, avail / page.offsetWidth);
    if (s < 1) {
      page.style.transform = `scale(${s})`;
      page.style.transformOrigin = 'top left';
      page.style.margin = '8px';
      container.style.height = page.offsetHeight * s + 16 + 'px';
      container.style.overflow = 'hidden';
    } else {
      page.style.margin = '';
      container.style.overflow = '';
    }
  }

  global.renderNFSe = renderNFSe;
  global.mountDanfse = mountDanfse;
  global.fitDanfse = fitDanfse;
  global.showMessage = showMessage;
})(typeof window !== 'undefined' ? window : globalThis);
