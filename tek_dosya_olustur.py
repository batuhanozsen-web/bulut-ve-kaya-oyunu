"""index.html + style.css + js/*.js dosyalarını tek bir HTML dosyasında birleştirir.

Kullanım:  python3 tek_dosya_olustur.py
Çıktı:     bulut-ve-kaya-macerasi.html

Not: Tek dosya, internetsiz çalışma (service worker) ve uygulama simgesi gibi
yalnızca bir web adresinden yayınlanınca çalışan özellikleri içermez.
"""
import re
from pathlib import Path

ROOT = Path(__file__).parent
OUT = ROOT / "bulut-ve-kaya-macerasi.html"

html = (ROOT / "index.html").read_text(encoding="utf-8")
html = html.replace(
    '<link rel="stylesheet" href="style.css">',
    "<style>\n" + (ROOT / "style.css").read_text(encoding="utf-8") + "</style>",
)


def inline(match):
    src = (ROOT / match.group(1)).read_text(encoding="utf-8")
    return "<script>\n" + src.replace("</script", "<\\/script") + "</script>"


html = re.sub(r'<script src="(js/[\w.-]+\.js)"></script>', inline, html)
# yalnızca yayınlanmış sürümde anlamlı olan bağlantılar
html = re.sub(r'\s*<link rel="(manifest|icon|apple-touch-icon)"[^>]*>', "", html)
assert 'src="js/' not in html and 'href="style.css"' not in html, "birleştirilemeyen dosya kaldı"
OUT.write_text(html, encoding="utf-8")
print(f"{OUT.name} oluşturuldu ({OUT.stat().st_size // 1024} KB)")
