"""Pasa las pruebas automáticas (pruebas.html) sin abrir ventanas y muestra el resultado.

Uso: python herramientas/pruebas.py                    todas las pruebas
     python herramientas/pruebas.py viguetas uniones   solo esos grupos y las generales

Cada grupo va en un navegador aparte y se pasan varios a la vez para tardar menos.

Necesita Chrome, Chromium o Edge. Si no lo encuentra, indique su ruta en la variable NAVEGADOR.
Termina con código 0 si todo es correcto y 1 si algo falla.
"""
import glob
import html
import os
import re
import shutil
import subprocess
import sys
import tempfile
import threading
from concurrent.futures import ThreadPoolExecutor
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import quote

RAIZ = Path(__file__).resolve().parent.parent
sys.stdout.reconfigure(encoding='utf-8')
sys.stderr.reconfigure(encoding='utf-8')


def navegador():
    if os.environ.get('NAVEGADOR'):
        return os.environ['NAVEGADOR']
    for nombre in ('google-chrome', 'google-chrome-stable', 'chromium', 'chromium-browser', 'chrome', 'msedge', 'microsoft-edge'):
        if shutil.which(nombre):
            return shutil.which(nombre)
    for patron in (r'C:\Program Files\Google\Chrome\Application\chrome.exe',
                   r'C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe',
                   '/opt/pw-browsers/chromium-*/chrome-linux*/chrome',
                   os.path.expanduser('~/.cache/ms-playwright/chromium-*/chrome-linux*/chrome')):
        for ruta in sorted(glob.glob(patron), reverse=True):
            return ruta
    raise SystemExit('No se encuentra Chrome, Chromium ni Edge. En la nube: npx playwright install --with-deps chromium')


class Archivos(SimpleHTTPRequestHandler):
    def log_message(self, *a):
        pass


class Servidor(ThreadingHTTPServer):
    request_queue_size = 256                          # varios navegadores piden 50 archivos cada uno a la vez

    def handle_error(self, *a):
        pass                                          # el navegador se cierra sin esperar al icono


def pasar(grupo):
    """Pasa las pruebas generales y las del grupo. Devuelve (correctas, total, fallos), o el error si no llegan al final."""
    with tempfile.TemporaryDirectory(ignore_cleanup_errors=True) as perfil:
        orden = [NAVEGADOR, '--headless=new', '--disable-gpu', '--no-first-run', '--no-default-browser-check', '--enable-logging=stderr',
                 f'--user-data-dir={perfil}', '--dump-dom', f'{URL}?solo={quote(grupo)}']
        if hasattr(os, 'geteuid') and os.geteuid() == 0:
            orden.insert(1, '--no-sandbox')           # Chrome no arranca como administrador sin esto
        try:
            r = subprocess.run(orden, capture_output=True, timeout=300)
        except subprocess.TimeoutExpired:
            return 'no ha terminado en 5 minutos'
    pagina = r.stdout.decode('utf-8', 'replace')
    m = re.search(r'(\d+) de (\d+) comprobaciones correctas', pagina)
    if not m:
        consola = [l for l in r.stderr.decode('utf-8', 'replace').splitlines() if 'CONSOLE' in l and re.search('error|failed', l, re.I)]
        return 'no ha llegado al final. ' + (re.sub(r'^.*?CONSOLE[^\]]*\] *', '', consola[0]) if consola else 'Abra pruebas.html y mire la consola.')
    lista = re.search(r'id="fallos"[^>]*>(.*?)</ul>', pagina, re.S)
    return int(m[1]), int(m[2]), [html.unescape(f) for f in re.findall(r'<li>(.*?)</li>', lista[1] if lista else '', re.S)]


GENERALES = '-'                                       # ningún grupo se llama así: solo pasan las generales
grupos = sorted(set(re.findall(r"toca\('(\w+)'\)", (RAIZ / 'pruebas.html').read_text(encoding='utf-8'))))
pedidos = sys.argv[1:] or grupos
if set(pedidos) - set(grupos):
    raise SystemExit(f'No existe el grupo {", ".join(sorted(set(pedidos) - set(grupos)))}. Hay: {", ".join(grupos)}')
NAVEGADOR = navegador()
servidor = Servidor(('127.0.0.1', 0), partial(Archivos, directory=str(RAIZ)))
threading.Thread(target=servidor.serve_forever, daemon=True).start()
URL = f'http://127.0.0.1:{servidor.server_port}/pruebas.html'
with ThreadPoolExecutor(max(2, min(5, (os.cpu_count() or 2) // 2))) as varios:
    base, *resto = varios.map(pasar, [GENERALES, *pedidos])

if isinstance(base, str):
    raise SystemExit(f'Las pruebas generales: {base}')
bien, total, fallos, cortados = base[0], base[1], list(base[2]), []
for grupo, r in zip(pedidos, resto):
    if isinstance(r, str):
        cortados.append(f'{grupo}: {r}')
    else:                                             # las generales van en todos: se cuentan una vez
        bien, total = bien + r[0] - base[0], total + r[1] - base[1]
        fallos += [f'{grupo}: {f}' for f in r[2] if f not in base[2]]
print(f'{bien} de {total} comprobaciones correctas.')
for f in fallos:
    print(' - ' + f)
for c in cortados:
    print(' - ' + c)
sys.exit(0 if bien == total and not cortados else 1)
