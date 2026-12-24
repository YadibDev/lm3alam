"""Makes assets/qr.svg, the QR code of the website.  Needs: pip install segno
    python3 tools/qr.py https://maalem-app.onrender.com/
"""
import sys
from pathlib import Path

import segno

url = sys.argv[1]
code = segno.make(url, error="q", micro=False)
out = Path(__file__).parent.parent / "assets" / "qr.svg"
code.save(str(out), border=4, dark="#0F1B3D", light="#fff", title=url, xmldecl=False, omitsize=True)
print(out, code.designator)
