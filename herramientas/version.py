"""Pone la fecha y hora de versión en index.html: a la vista y en el ?v= de cada archivo de js/ y css/.

Uso: python herramientas/version.py
"""
import re
import sys
from datetime import datetime
from pathlib import Path

try:
    from zoneinfo import ZoneInfo
    ahora = datetime.now(ZoneInfo('Europe/Madrid'))   # en la nube el reloj va en UTC
except Exception:                                     # sin datos de zonas horarias
    if sys.platform != 'win32':
        raise SystemExit('Faltan los datos de zonas horarias y la hora saldría mal. Instálelos: pip install tzdata')
    ahora = datetime.now()                            # en Windows vale la hora local

sys.stdout.reconfigure(encoding='utf-8')
archivo = Path(__file__).resolve().parent.parent / 'index.html'
texto = archivo.read_bytes().decode('utf-8')
v, vista = ahora.strftime('%Y%m%d%H%M'), ahora.strftime('%d/%m/%Y %H:%M')
texto, n = re.subn(r'((?:src|href)="(?:js|css)/[\w-]+\.(?:js|css))(?:\?v=\d+)?"', lambda m: f'{m[1]}?v={v}"', texto)
texto, k = re.subn(r'(<span id="version"[^>]*>)Versión [^<]*(</span>)', lambda m: f'{m[1]}Versión {vista}{m[2]}', texto)
if not n or k != 1:
    raise SystemExit('index.html no tiene la forma esperada: no se ha cambiado nada.')
archivo.write_bytes(texto.encode('utf-8'))
print(f'Versión {vista} ({n} archivos)')
