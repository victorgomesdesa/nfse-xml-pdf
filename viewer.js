(async () => {
  const out = document.getElementById('out');
  const id = new URLSearchParams(location.search).get('id');
  const data = id ? (await chrome.storage.session.get(id))[id] : null;

  if (!data) {
    showMessage(out, 'Não encontrei o XML desta nota (a sessão do navegador foi reiniciada). Abra o XML de novo pelo Omie.');
    return;
  }

  let result;
  try {
    result = renderNFSe(data.xml);
  } catch (e) {
    showMessage(out, 'Não consegui ler o XML: ' + e.message);
    return;
  }

  mountDanfse(out, result.html);
  window.addEventListener('resize', () => fitDanfse(out));
  // O título vira o nome sugerido do arquivo também ao imprimir.
  document.title = result.title;

  const download = (blob, name) => {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = name;
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 30000);
  };

  document.getElementById('btnPdf').onclick = async () => {
    await document.fonts.ready;
    download(htmlToPdf(out.querySelector('.page'), result.title), result.title + '.pdf');
  };
  document.getElementById('btnPrint').onclick = () => window.print();
  document.getElementById('btnXml').onclick = () =>
    download(new Blob([data.xml], { type: 'application/xml' }), result.title + '.xml');

  if (data.url && /^https?:/.test(data.url)) {
    const lnk = document.getElementById('lnkOrig');
    lnk.hidden = false;
    lnk.href = data.url;
    lnk.title = 'O link do Omie é temporário e pode expirar';
  }
})();
