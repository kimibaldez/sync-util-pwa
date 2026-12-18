"""Run against the local project-path server described in README."""
import shutil
from pathlib import Path
from playwright.sync_api import sync_playwright

url = "http://127.0.0.1:8040/sync-util-pwa/"
with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=shutil.which("chromium"))
    page = browser.new_page(viewport={"width": 320, "height": 680})
    errors = []
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.on("console", lambda msg: print(msg.text) if msg.type == "error" else None)
    page.goto(url)
    js = page.evaluate
    wait = page.wait_for_function
    wait("navigator.serviceWorker.controller !== null")
    assert js("navigator.serviceWorker.controller.scriptURL") == url + "sw.js"
    manifest = page.request.get(url + "manifest.webmanifest").json()
    assert manifest["start_url"] == manifest["scope"] == "./"
    for icon in manifest["icons"]:
        assert js("async src => {const i=new Image();i.src=src;await i.decode();return i.width+'x'+i.height}", icon["src"]) == icon["sizes"]
    assert js("document.documentElement.scrollWidth <= innerWidth && player.paused")
    page.context.set_offline(True)
    page.reload()
    assert js("""async () => {
        const r = await fetch('tide.mp4',{headers:{Range:'bytes=1-10'}});
        return r.status===206 && (await r.blob()).size===10
    }""")
    page.click("#play")
    for i in range(3):
        wait(f"state.index==={i} && !player.paused && player.currentTime>0.2")
        print(js("current().name"), flush=True)
        if i == 1:
            assert js("!player.hidden && player.videoWidth===480")
    page.click("#demo")
    wait("state.index===0 && !player.paused")
    page.click("#play")
    page.context.set_offline(False)

    def mock(route):
        request = route.request
        folder = "application/vnd.google-apps.folder"
        if "alt=media" in request.url:
            data = Path("docs/pulse.mp3").read_bytes()
            start = int(request.headers.get("range", "bytes=0-").split("=")[1].split("-")[0])
            route.fulfill(status=206, body=data[start:], content_type="audio/mpeg", headers={
                "Accept-Ranges": "bytes",
                "Content-Range": f"bytes {start}-{len(data)-1}/{len(data)}",
            })
        elif "pageToken=" in request.url:
            route.fulfill(json={"files": [{"id":"last","name":"Last.mp3"}]})
        elif "child" in request.url:
            route.fulfill(json={"files": [{"id":"first","name":"First.mp3"}]})
        elif "pageSize" in request.url:
            route.fulfill(json={"files": [{"id":"child","mimeType":folder}], "nextPageToken":"more"})
        else:
            route.fulfill(json={"mimeType":folder})

    endpoint = "https://www.googleapis.com/**"
    page.route(endpoint, mock)
    page.click("summary")
    page.fill("#key", "synthetic-test-key")
    page.fill("#folders", "https://drive.google.com/drive/folders/root")
    page.click("#refresh")
    wait("state.drive && queue().length===2")
    page.click("#queue button:last-child")
    wait("player.currentTime>1")
    page.click("#play")
    page.reload()
    assert js("state.drive && state.index===1 && state.position>=1 && player.paused && !player.src")
    assert js("!JSON.stringify(localStorage).includes('synthetic-test-key')")
    assert js("async () => (await (await caches.open((await caches.keys())[0])).keys()).every(r=>r.url.startsWith(location.href) && !r.url.includes('?'))")
    page.click("summary")
    page.fill("#key", "synthetic-test-key")
    page.locator("#key").press("Tab")
    wait("player.readyState && player.currentTime >= 1 && player.paused")
    page.click("#play")
    wait("!player.paused && player.currentTime > 1.5")
    page.click("#play")
    page.unroute(endpoint)
    page.route(endpoint, lambda route: route.abort())
    print("Simulating failed refresh", flush=True)
    page.click("#refresh")
    wait("$('message').textContent.includes('failed')")
    assert js("queue().length===2 && current().name==='Last.mp3'")
    page.click("#clear")
    page.reload()
    assert js("!library.tracks.length && !state.drive")
    assert not errors, errors
    print("PASS", browser.version)
    browser.close()
