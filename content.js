// Roda na página do XML (ex.: https://app.omie.com.br/resources/temp/.../nfse910.xml?...).
// Lê o XML, confere se é uma NFS-e e pede ao background para abrir o DANFSe na mesma aba.
(async () => {
  const path = location.pathname.toLowerCase();
  if (!path.endsWith('.xml')) return;

  // Evita loop: ao voltar (botão "voltar") ou pedir "Ver XML original", mostra o XML cru.
  const guardKey = 'nfse2pdf:' + location.href;
  if (sessionStorage.getItem(guardKey)) {
    sessionStorage.removeItem(guardKey);
    return;
  }

  let xml = '';
  try {
    const resp = await fetch(location.href, { credentials: 'include' });
    if (resp.ok) xml = await resp.text();
  } catch (_) { /* file:// ou falha de rede: usa o DOM abaixo */ }

  if (!xml && document.documentElement) {
    xml = new XMLSerializer().serializeToString(document);
  }
  if (!xml) return;

  // Só converte NFS-e (padrão Nacional ou layouts municipais ABRASF).
  const head = xml.slice(0, 4000);
  if (!/<(\w+:)?(NFSe|Nfse|CompNfse|ConsultarNfse|InfNfse|infNFSe)\b/.test(head)) return;

  sessionStorage.setItem(guardKey, '1');
  chrome.runtime.sendMessage({ type: 'nfse-xml', xml, url: location.href });
})();
