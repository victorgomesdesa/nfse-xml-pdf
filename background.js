// Guarda o XML recebido e troca a aba pelo visualizador do DANFSe.
chrome.runtime.onMessage.addListener((msg, sender) => {
  if (msg?.type !== 'nfse-xml' || !sender.tab) return;

  const id = 'nfse_' + Date.now() + '_' + Math.random().toString(36).slice(2, 8);
  chrome.storage.session.set({ [id]: { xml: msg.xml, url: msg.url } }).then(() => {
    const url = chrome.runtime.getURL('viewer.html') + '?id=' + encodeURIComponent(id);
    chrome.tabs.update(sender.tab.id, { url });
  });
});
