#!/usr/bin/env python3
import argparse
import functools
import http.server
import os
import socketserver
import threading
from playwright.sync_api import sync_playwright

DURATION = 20.50
FPS = 30
TOTAL_FRAMES = int(round(DURATION * FPS))  # 615

STILL_TIMES = [
    0.60, 1.60, 2.60, 3.68, 3.85, 5.80, 6.34, 7.80,
    9.98, 10.12, 11.20, 12.65, 13.60, 14.74, 14.90,
    16.80, 17.88, 18.05, 19.40,
]

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
STILLS_DIR = os.path.join(ROOT, "brag-output", "work", "stills")
FRAMES_DIR = os.path.join(ROOT, "brag-output", "work", "frames")


class QuietHandler(http.server.SimpleHTTPRequestHandler):
    def log_message(self, format, *args):
        pass


class ThreadedServer(socketserver.ThreadingMixIn, http.server.HTTPServer):
    daemon_threads = True


def start_server():
    handler = functools.partial(QuietHandler, directory=ROOT)
    server = ThreadedServer(("127.0.0.1", 0), handler)
    port = server.server_address[1]
    t = threading.Thread(target=server.serve_forever, daemon=True)
    t.start()
    return server, port


def capture(mode):
    os.makedirs(STILLS_DIR, exist_ok=True)
    os.makedirs(FRAMES_DIR, exist_ok=True)

    server, port = start_server()
    url = f"http://127.0.0.1:{port}/brag-output/render/scene.html"

    try:
        with sync_playwright() as p:
            browser = p.chromium.launch(
                executable_path="/usr/bin/google-chrome",
                args=["--no-sandbox", "--disable-gpu-sandbox", "--font-render-hinting=none"],
            )
            context = browser.new_context(viewport={"width": 1920, "height": 1080}, device_scale_factor=1)
            page = context.new_page()
            page.goto(url, wait_until="load")
            page.wait_for_function("window.__SCENE_READY__ === true", timeout=15000)
            page.evaluate("""() => Promise.all([
                document.fonts.ready,
                ...Array.from(document.images).map(img =>
                    img.complete ? Promise.resolve() : new Promise(res => {
                        img.addEventListener('load', res, { once: true });
                        img.addEventListener('error', res, { once: true });
                    })
                )
            ])""")

            if mode == "stills":
                for ts in STILL_TIMES:
                    page.evaluate("t => window.renderAt(t)", ts)
                    out_path = os.path.join(STILLS_DIR, f"still_{ts:05.2f}s.png")
                    page.screenshot(path=out_path, type="png")
                    print(f"Captured {out_path}")
            else:
                for idx in range(TOTAL_FRAMES):
                    ts = idx / FPS
                    page.evaluate("t => window.renderAt(t)", ts)
                    out_path = os.path.join(FRAMES_DIR, f"frame_{idx:04d}.png")
                    page.screenshot(path=out_path, type="png")
                    if idx % 100 == 0 or idx == TOTAL_FRAMES - 1:
                        print(f"Rendered frame {idx + 1}/{TOTAL_FRAMES} (t={ts:.2f}s)")

            browser.close()
    finally:
        server.shutdown()


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    group = parser.add_mutually_exclusive_group(required=True)
    group.add_argument("--stills", action="store_true")
    group.add_argument("--full", action="store_true")
    args = parser.parse_args()
    capture("stills" if args.stills else "full")
