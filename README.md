# NFS-e XML → PDF (Omie)

Extensão do Chrome/Edge que, ao abrir o XML de uma NFS-e pelo botão **Exibir XML** do Omie
(`https://app.omie.com.br/resources/temp/.../nfseNNN.xml?...`), troca a página pelo DANFSe
com um botão **Baixar PDF**. O arquivo sai como `NFSe_<número>_<tomador>.pdf`.

## Instalar
1. Abra `chrome://extensions` (ou `edge://extensions`) e ligue o **Modo do desenvolvedor**.
2. **Carregar sem compactação** → escolha a pasta da extensão.
3. Opcional: em "Detalhes", ligue **Permitir acesso a URLs de arquivo** para converter XMLs salvos no computador.

### Firefox (121 ou mais novo)
1. Abra `about:debugging#/runtime/this-firefox`.
2. **Carregar extensão temporária...** → escolha o arquivo `manifest.json` desta pasta.
3. Libere o acesso ao Omie: em `about:addons` → a extensão → aba **Permissões**, ligue
   "Acessar seus dados em app.omie.com.br" (no Firefox essa permissão vem desligada).
4. A extensão temporária some ao fechar o Firefox; repita o passo 2 quando abrir de novo.
   Para instalar de vez, é preciso assiná-la na addons.mozilla.org (envio "não listado").

## Uso
- No Painel de NFS-e, selecione a nota e clique em **Exibir XML**. A aba vira o DANFSe.
- Na barra do topo: **Baixar PDF** (baixa direto, sem janela de impressão), **Imprimir**, **Baixar XML** e **Ver XML original**.
- O PDF tem texto selecionável. Se a nota passa um pouco de uma folha, ela é reduzida para caber numa A4; notas longas quebram em mais páginas.
- Botão "voltar" mostra o XML cru (não converte de novo).

## Arquivos
- `content.js`: roda na página do XML, lê o conteúdo e confere se é NFS-e.
- `background.js`: guarda o XML na sessão e abre o visualizador.
- `viewer.html/js`: página do DANFSe.
- `pdf.js`: gera o PDF a partir do DANFSe da tela, sem bibliotecas externas.
- `danfse.js` / `danfse.css`: montagem e layout (leiaute Nacional; outros leiautes viram uma tabela com os campos).
- `test/preview.html`: prévia com um XML de exemplo (servir a pasta por HTTP, ex.: `python -m http.server`).
