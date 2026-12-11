(async () => {
  const out = document.getElementById('out');
  const id = new URLSearchParams(location.search).get('id');
  const data = id ? (await chrome.storage.session.get(id))[id] : null;

  if (!data) {
    out.innerHTML = '<div class="page"><p>Não encontrei o XML desta nota (a sessão do navegador foi reiniciada). Abra o XML de novo pelo Omie.</p></div>';
    return;
  }

  let result;
  try {
    result = renderNFSe(data.xml);
  } catch (e) {
    out.innerHTML = '<div class="page"><p>Não consegui ler o XML: ' + String(e.message).replace(/</g, '&lt;') + '</p></div>';
    return;
  }

  out.innerHTML = result.html;
  // O título vira o nome sugerido do arquivo também ao imprimir.
  document.title = result.title;

  const download = (blob, name) => {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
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
