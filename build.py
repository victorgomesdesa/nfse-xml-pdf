"""Gera os pacotes das lojas a partir do manifest.json da raiz.

  python build.py

- dist/nfse-xml-pdf-chrome-edge.zip  -> Chrome Web Store e Edge Add-ons
  (background.service_worker; sem background.scripts nem browser_specific_settings)
- dist/nfse-xml-pdf-firefox.zip      -> addons.mozilla.org
  (background.scripts; sem service_worker)

O manifest.json da raiz traz os dois campos, para carregar a pasta direto
("Carregar sem compactação" no Chrome/Edge ou "extensão temporária" no Firefox).
"""
import copy
import json
import os
import zipfile

ROOT = os.path.dirname(os.path.abspath(__file__))
FILES = [
    'background.js', 'content.js', 'viewer.html', 'viewer.js',
    'danfse.js', 'danfse.css', 'pdf.js', 'README.md',
    'icons/icon.svg', 'icons/icon16.png', 'icons/icon32.png',
    'icons/icon48.png', 'icons/icon128.png',
]


def write_zip(name, manifest):
    out = os.path.join(ROOT, 'dist', name)
    os.makedirs(os.path.dirname(out), exist_ok=True)
    with zipfile.ZipFile(out, 'w', zipfile.ZIP_DEFLATED) as z:
        z.writestr('manifest.json', json.dumps(manifest, ensure_ascii=False, indent=2) + '\n')
        for f in FILES:
            z.write(os.path.join(ROOT, f), f)  # caminhos sempre com "/"
    print(f'{out}  ({os.path.getsize(out)} bytes)')


def main():
    with open(os.path.join(ROOT, 'manifest.json'), encoding='utf-8') as fh:
        base = json.load(fh)

    chromium = copy.deepcopy(base)
    chromium['background'] = {'service_worker': base['background']['service_worker']}
    chromium.pop('browser_specific_settings', None)
    write_zip('nfse-xml-pdf-chrome-edge.zip', chromium)

    firefox = copy.deepcopy(base)
    firefox['background'] = {'scripts': base['background']['scripts']}
    write_zip('nfse-xml-pdf-firefox.zip', firefox)


if __name__ == '__main__':
    main()
