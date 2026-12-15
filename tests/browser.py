from pathlib import Path
import argparse
import json
from playwright.sync_api import sync_playwright

parser = argparse.ArgumentParser()
parser.add_argument("path", type=Path, nargs="?", default=Path("dist/RiseLedger.html"))
parser.add_argument("--channel")
parser.add_argument("--screens", type=Path)
args = parser.parse_args()
with sync_playwright() as pw:
    browser = pw.chromium.launch(channel=args.channel)
    page = browser.new_page(offline=True, viewport={"width": 1400, "height": 950})
    page.set_default_timeout(7000)
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.on("request", lambda req: errors.append(req.url) if req.url.startswith("http") else None)
    page.goto(args.path.resolve().as_uri())
    loc = page.locator
    for width in (1400, 1024, 820, 320, 390):
        page.set_viewport_size({"width":width, "height":844})
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth"), width
        if args.screens and width in (1400,390):
            args.screens.mkdir(exist_ok=True, parents=True)
            img = "preview.png" if width == 1400 else "mobile.png"
            page.screenshot(path=args.screens / img, full_page=True)
    import subprocess
    import sys
    def verify():
        with page.expect_download() as dl:
            loc("#proof").click()
        path=dl.value.path()
        subprocess.run([sys.executable,"tools/verify.py",str(path)],check=True)
        return json.loads(path.read_bytes())
    d=verify()
    assert d["lower"]==522475 and d["segments"][0]["omit"]==[202,7]
    loc("#window").press("Home")
    assert "2–8" in loc("#cursor").inner_text()
    assert verify()==d
    loc("#reset").click()
    assert "203–209" in loc("#cursor").inner_text()
    loc("#pairs button").first.click()
    assert page.evaluate("!!picked")
    loc("#next").click()
    assert loc("#page").inner_text()=="2 / 2"
    loc("#curve button").first.click()
    assert verify()["error"]==0
    loc("#k").fill("0")
    loc("#k").press("Tab")
    assert verify()["lower"]==d["raw"]
    bad=b"<gpx><trk><trkseg/></trk></gpx>"
    def upload(x):
        loc("#file").set_input_files({"name":"example.gpx","mimeType":"application/gpx+xml","buffer":x})
    upload(bad)
    page.wait_for_function("document.getElementById('error').textContent.length>0")
    assert verify()["raw"]==d["raw"]
    upload(b"""<gpx xmlns="http://www.topografix.com/GPX/1/1"><trk><trkseg/>
    <trkseg><trkpt lat="49.12345" lon="10.54321"><ele>7.5</ele><time>2030-01-01</time></trkpt>
    <trkpt><ele>88</ele></trkpt><trkpt/><trkpt><ele>20.025</ele></trkpt></trkseg>
    <trkseg><trkpt><ele>1000</ele></trkpt><trkpt><ele>1030</ele></trkpt></trkseg></trk></gpx>""")
    page.wait_for_function("dataset.empty===1 && dataset.missing===1")
    result=verify()
    assert result["raw"]==110500 and result["lower"]==30525
    assert len(result["segments"])==2
    for v in ["49.12345","10.54321","2030-01-01","example.gpx"]:
        assert v not in json.dumps(result)
    loc("#segment").select_option("1")
    assert loc("#window").is_disabled()
    assert not errors, errors
    browser.close()
    print("PASS offline desktop, mobile, interactions and exports")
