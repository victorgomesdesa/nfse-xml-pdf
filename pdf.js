// Gera um PDF vetorial (texto selecionável) a partir do DANFSe já desenhado na tela.
// Lê a posição de cada caixa e de cada linha de texto do DOM e redesenha no PDF com
// Helvetica (mesmas larguras da Arial usada no CSS). Sem bibliotecas externas.
(function (global) {
  'use strict';

  const PX = 0.75;                 // 1px CSS = 0,75pt
  const PW = 595.28, PH = 841.89;  // A4 em pt
  const PAGE_PX = PH / PX;         // altura A4 em px
  const MARGIN_PX = 37.8;          // 10mm
  const ASCENT = 0.905;            // ascendente da Arial/Helvetica

  // Unicode -> Windows-1252 (WinAnsiEncoding) para 0x80-0x9F
  const CP1252 = { 0x20AC: 0x80, 0x201A: 0x82, 0x0192: 0x83, 0x201E: 0x84, 0x2026: 0x85, 0x2020: 0x86, 0x2021: 0x87, 0x02C6: 0x88, 0x2030: 0x89, 0x0160: 0x8A, 0x2039: 0x8B, 0x0152: 0x8C, 0x017D: 0x8E, 0x2018: 0x91, 0x2019: 0x92, 0x201C: 0x93, 0x201D: 0x94, 0x2022: 0x95, 0x2013: 0x96, 0x2014: 0x97, 0x02DC: 0x98, 0x2122: 0x99, 0x0161: 0x9A, 0x203A: 0x9B, 0x0153: 0x9C, 0x017E: 0x9E, 0x0178: 0x9F };

  function pdfString(s) {
    let o = '';
    for (const ch of s) {
      const c = ch.codePointAt(0);
      let b = c < 128 || (c > 0xA0 && c <= 0xFF) ? c : c === 0xA0 ? 32 : (CP1252[c] || 63);
      const x = String.fromCharCode(b);
      o += x === '(' || x === ')' || x === '\\' ? '\\' + x : x;
    }
    return '(' + o + ')';
  }

  function color(str) {
    const m = String(str).match(/rgba?\(([^)]+)\)/);
    if (!m) return null;
    const p = m[1].split(/[\s,\/]+/).filter(Boolean).map(Number);
    if (p.length > 3 && p[3] === 0) return null;
    return p.slice(0, 3).map((v) => (v / 255).toFixed(3)).join(' ');
  }

  const f = (v) => (Math.round(v * 100) / 100).toString();

  // ---------- coleta do que está na tela ----------
  function collect(pageEl) {
    const pr = pageEl.getBoundingClientRect();
    // No celular a página aparece reduzida (transform: scale); u volta tudo para o tamanho real.
    const u = pageEl.offsetWidth / pr.width || 1;
    const blocks = [...pageEl.children].filter((b) => getComputedStyle(b).position !== 'absolute');
    const blockOf = (node) => {
      let e = node.nodeType === 1 ? node : node.parentElement;
      while (e && e.parentElement !== pageEl) e = e.parentElement;
      return blocks.indexOf(e);
    };
    const hidden = (cs) => cs.display === 'none' || cs.visibility === 'hidden';
    const rects = [], texts = [];

    for (const e of pageEl.querySelectorAll('*')) {
      if (e.closest('.watermark')) continue;
      const cs = getComputedStyle(e);
      if (hidden(cs)) continue;
      const r = e.getBoundingClientRect();
      if (!r.width || !r.height) continue;
      const x = (r.left - pr.left) * u, y = (r.top - pr.top) * u, w = r.width * u, h = r.height * u, b = blockOf(e);

      const bg = color(cs.backgroundColor);
      if (bg) rects.push({ x, y, w, h, c: bg, b });

      const side = (name, rx, ry, rw, rh) => {
        const bw = parseFloat(cs[`border${name}Width`]);
        if (!bw || cs[`border${name}Style`] === 'none') return;
        const c = color(cs[`border${name}Color`]);
        if (c) rects.push({ x: rx(bw), y: ry(bw), w: rw(bw), h: rh(bw), c, b });
      };
      side('Top', () => x, () => y, () => w, (bw) => bw);
      side('Bottom', () => x, (bw) => y + h - bw, () => w, (bw) => bw);
      side('Left', () => x, () => y, (bw) => bw, () => h);
      side('Right', (bw) => x + w - bw, () => y, (bw) => bw, () => h);
    }

    // Texto: agrupa os caracteres de cada nó por linha (mesmo "top" na tela).
    const range = document.createRange();
    const tw = document.createTreeWalker(pageEl, NodeFilter.SHOW_TEXT);
    while (tw.nextNode()) {
      const node = tw.currentNode, par = node.parentElement;
      const s = node.data;
      if (!s.trim() || par.closest('.watermark')) continue;
      const cs = getComputedStyle(par);
      if (hidden(cs)) continue;
      const fs = parseFloat(cs.fontSize);
      const bold = parseInt(cs.fontWeight, 10) >= 600;
      const c = color(cs.color) || '0 0 0';
      const upper = cs.textTransform === 'uppercase';
      const b = blockOf(node);
      let line = null;
      const flush = () => {
        if (!line) return;
        let str = line.s.replace(/\s+$/, '');
        if (upper) str = str.toUpperCase();
        if (str) texts.push({ x: (line.x - pr.left) * u, y: (line.top - pr.top) * u + ASCENT * fs, fs, bold, c, s: str, b });
        line = null;
      };
      for (let i = 0; i < s.length; i++) {
        range.setStart(node, i);
        range.setEnd(node, i + 1);
        const r = range.getBoundingClientRect();
        if (/\s/.test(s[i])) {
          if (line && r.width > 0 && Math.abs(r.top - line.top) < 1 && !line.s.endsWith(' ')) line.s += ' ';
          continue;
        }
        if (!r.width && !r.height) continue;
        if (!line || Math.abs(r.top - line.top) > 1) { flush(); line = { s: '', x: r.left, top: r.top }; }
        line.s += s[i];
      }
      flush();
    }

    const geom = blocks.map((bl) => {
      const r = bl.getBoundingClientRect();
      return { top: (r.top - pr.top) * u, bottom: (r.bottom - pr.top) * u };
    });
    const watermark = pageEl.querySelector('.watermark')?.textContent.trim() || '';
    return { rects, texts, geom, width: pageEl.offsetWidth, watermark };
  }

  // Se passar pouco de uma A4, reduz a escala para caber numa folha; senão, pagina:
  // um bloco (seção) que não cabe vai inteiro para a página seguinte.
  function layout(geom) {
    const total = Math.max(0, ...geom.map((g) => g.bottom)) + MARGIN_PX;
    if (total <= PAGE_PX) return { scale: 1, place: geom.map(() => ({ page: 0, shift: 0 })), pages: 1 };
    if (total <= PAGE_PX * 1.3) return { scale: PAGE_PX / total, place: geom.map(() => ({ page: 0, shift: 0 })), pages: 1 };

    let page = 0, shift = 0;
    const place = geom.map(({ top, bottom }) => {
      const localBottom = bottom + shift - page * PAGE_PX;
      const localTop = top + shift - page * PAGE_PX;
      if (localBottom > PAGE_PX - MARGIN_PX && localTop > MARGIN_PX + 1 && bottom - top < PAGE_PX - 2 * MARGIN_PX) {
        page++;
        shift = page * PAGE_PX + MARGIN_PX - top;
      }
      return { page, shift };
    });
    return { scale: 1, place, pages: page + 1 };
  }

  // ---------- montagem do arquivo PDF ----------
  function build(contents, title) {
    const objs = [
      '<< /Type /Catalog /Pages 2 0 R >>',
      '',
      '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>',
      '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>',
      `<< /Title ${pdfString(title || 'DANFSe')} /Producer (NFS-e XML para PDF) >>`,
    ];
    const kids = [];
    for (const c of contents) {
      objs.push(`<< /Length ${c.length} >>\nstream\n${c}\nendstream`);
      const cId = objs.length;
      objs.push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${PW} ${PH}] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${cId} 0 R >>`);
      kids.push(`${objs.length} 0 R`);
    }
    objs[1] = `<< /Type /Pages /Kids [${kids.join(' ')}] /Count ${kids.length} >>`;

    let out = '%PDF-1.4\n%\xE2\xE3\xCF\xD3\n';
    const offsets = objs.map((o, i) => {
      const off = out.length;
      out += `${i + 1} 0 obj\n${o}\nendobj\n`;
      return off;
    });
    const xref = out.length;
    out += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n` + offsets.map((o) => String(o).padStart(10, '0') + ' 00000 n \n').join('');
    out += `trailer\n<< /Size ${objs.length + 1} /Root 1 0 R /Info 5 0 R >>\nstartxref\n${xref}\n%%EOF\n`;

    const bytes = new Uint8Array(out.length);
    for (let i = 0; i < out.length; i++) bytes[i] = out.charCodeAt(i) & 0xFF;
    return bytes;
  }

  function htmlToPdf(pageEl, title) {
    const { rects, texts, geom, width, watermark } = collect(pageEl);
    const { scale, place, pages } = layout(geom);
    const k = PX * scale;                       // px -> pt já com a escala
    const dx = (PW - width * k) / 2;            // centraliza quando reduz
    const ops = Array.from({ length: pages }, () => []);
    const loc = (it) => place[it.b] || { page: 0, shift: 0 };
    const toX = (x) => dx + x * k;
    const toY = (y, p) => PH - (y + p.shift - p.page * PAGE_PX) * k;

    if (watermark) {
      const a = Math.PI / 6, cos = Math.cos(a).toFixed(4), sin = Math.sin(a).toFixed(4);
      ops.forEach((o) => o.push(`BT /F2 40 Tf 0.95 0.75 0.75 rg ${cos} ${sin} -${sin} ${cos} 70 250 Tm ${pdfString(watermark)} Tj ET`));
    }
    for (const r of rects) {
      const p = loc(r);
      ops[p.page].push(`${r.c} rg ${f(toX(r.x))} ${f(toY(r.y + r.h, p))} ${f(r.w * k)} ${f(r.h * k)} re f`);
    }
    for (const t of texts) {
      const p = loc(t);
      ops[p.page].push(`BT /F${t.bold ? 2 : 1} ${f(t.fs * k)} Tf ${t.c} rg 1 0 0 1 ${f(toX(t.x))} ${f(toY(t.y, p))} Tm ${pdfString(t.s)} Tj ET`);
    }
    return new Blob([build(ops.map((o) => o.join('\n')), title)], { type: 'application/pdf' });
  }

  global.htmlToPdf = htmlToPdf;
})(typeof window !== 'undefined' ? window : globalThis);
