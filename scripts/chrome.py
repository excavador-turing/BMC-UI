"""Start a headless Chrome for the browser tests, and say why when it fails.

Each test used to start its own Chrome, wait ten seconds for its debugging port
and throw its output away, so a slow start on a loaded runner failed the
test with nothing to go on. This waits up to a minute, tries once more with a
fresh profile, and prints what Chrome wrote when it still does not answer.
"""
from __future__ import annotations

import json
import os
import pathlib
import shutil
import socket
import subprocess
import sys
import tempfile
import time
import urllib.request

BINARIES = ("google-chrome", "google-chrome-stable", "chromium", "chromium-browser")
START_TIMEOUT_S = 60
ATTEMPTS = 2


def free_port() -> int:
    with socket.socket() as s:
        s.bind(("127.0.0.1", 0))
        return s.getsockname()[1]


def _debugger_url(port: int) -> str | None:
    try:
        url = f"http://127.0.0.1:{port}/json/version"
        with urllib.request.urlopen(url, timeout=5) as r:
            return json.load(r)["webSocketDebuggerUrl"]
    except (OSError, ValueError, KeyError):
        return None


def stop_chrome(chrome: subprocess.Popen, profile: pathlib.Path) -> None:
    chrome.terminate()
    try:
        chrome.wait(timeout=10)
    except subprocess.TimeoutExpired:
        chrome.kill()
        chrome.wait()
    shutil.rmtree(profile, ignore_errors=True)


def start_chrome(name: str) -> tuple[subprocess.Popen, pathlib.Path, str]:
    """Return the process, its profile directory and its debugger's URL."""
    binary = next(filter(None, map(shutil.which, BINARIES)), None)
    if not binary:
        sys.exit(f"no Chrome found; looked for {', '.join(BINARIES)}")
    for attempt in range(1, ATTEMPTS + 1):
        port = free_port()
        # A profile of this run's own: a second Chrome pointed at a directory
        # that another one holds hands its window over and exits at once.
        profile = pathlib.Path(
            tempfile.mkdtemp(prefix=f"{name}-chrome-", dir=os.environ.get("RUNNER_TEMP"))
        )
        log = profile / "chrome.log"
        with log.open("wb") as out:
            chrome = subprocess.Popen(
                [
                    binary,
                    "--headless=new",
                    "--disable-gpu",
                    "--disable-dev-shm-usage",
                    "--no-sandbox",
                    "--no-first-run",
                    "--hide-scrollbars",
                    f"--remote-debugging-port={port}",
                    f"--user-data-dir={profile}",
                    "about:blank",
                ],
                stdout=out,
                stderr=subprocess.STDOUT,
            )
        started = time.monotonic()
        while time.monotonic() - started < START_TIMEOUT_S and chrome.poll() is None:
            url = _debugger_url(port)
            if url:
                return chrome, profile, url
            time.sleep(0.2)
        state = "is still running" if chrome.poll() is None else f"exited with {chrome.returncode}"
        waited = time.monotonic() - started
        print(
            f"chrome gave no debugging port in {waited:.0f} s and {state} "
            f"(attempt {attempt} of {ATTEMPTS}); it wrote:\n"
            + log.read_text(errors="replace")[-4000:],
            file=sys.stderr,
        )
        stop_chrome(chrome, profile)
    sys.exit("chrome never opened its debugging port")
