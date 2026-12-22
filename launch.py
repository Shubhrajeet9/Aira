"""Start ARIA on demand and open it using the regular Chrome profile."""
import ctypes
import json
import os
from pathlib import Path
import subprocess
import sys
import time
from urllib.error import HTTPError
from urllib.request import ProxyHandler, build_opener
import webbrowser

ROOT = Path(__file__).resolve().parent
PORT = 5187
URL = f"http://localhost:{PORT}/"
opener = build_opener(ProxyHandler({}))


CODE = ("server.py", "transcribe.py", "online.py", "discovery.py")


def health(port):
    """The running ARIA server's health info, or None if nothing is listening."""
    base = f"http://127.0.0.1:{port}/"
    try:
        with opener.open(base, timeout=2) as page:
            if b"<title>ARIA" not in page.read(4096):
                raise RuntimeError(f"Another application is using port {port}.")
        with opener.open(base + "api/health", timeout=2) as response:
            info = json.load(response)
            return info if info.get("ok") is True else None
    except HTTPError as exc:
        raise RuntimeError(f"Check the service using port {port}: {exc}") from exc
    except OSError:
        return None


def ready(port):
    return health(port) is not None


def listening_pid(port):
    out = subprocess.run(["netstat", "-ano", "-p", "TCP"], capture_output=True, text=True,
                         creationflags=subprocess.CREATE_NO_WINDOW).stdout
    for line in out.splitlines():
        parts = line.split()
        if len(parts) == 5 and parts[1].endswith(f":{port}") and parts[3] == "LISTENING":
            return int(parts[4])
    return None


def is_aria_server(pid):
    """Only ever stop a Python process running this folder's server.py."""
    script = (f"$p = Get-CimInstance Win32_Process -Filter 'ProcessId={int(pid)}'; "
              "if ($p) { $p.Name; $p.CommandLine }")
    out = subprocess.run(["powershell", "-NoProfile", "-Command", script], capture_output=True, text=True,
                         creationflags=subprocess.CREATE_NO_WINDOW).stdout.lower()
    return out.startswith(("python.exe", "pythonw.exe")) and "server.py" in out


def stop_outdated(port, info):
    """Restart a server started before the code on disk last changed."""
    newest = max((ROOT / name).stat().st_mtime for name in CODE)
    if info.get("started", 0) >= newest:
        return False
    pid = info.get("pid") or listening_pid(port)
    if not pid or not is_aria_server(pid):
        raise RuntimeError(f"ARIA was updated, but the old server on port {port} could not be identified. "
                           "Restart your computer or end python.exe in Task Manager, then start ARIA again.")
    subprocess.run(["taskkill", "/PID", str(pid), "/F"], capture_output=True,
                   creationflags=subprocess.CREATE_NO_WINDOW)
    deadline = time.monotonic() + 10
    while time.monotonic() < deadline and ready(port):
        time.sleep(.25)
    return True


def ensure_server(port=PORT):
    info = health(port)
    if info and not stop_outdated(port, info):
        return
    if not (ROOT / "dist/index.html").is_file():
        raise RuntimeError("Missing player files. Run npm run build in " + str(ROOT))
    log = ROOT / "aria-launch.log"
    python = Path(sys.executable).with_name("python.exe")
    with log.open("ab") as output:
        server = subprocess.Popen(
            [str(python), "server.py"], cwd=ROOT,
            env={**os.environ, "ARIA_PORT": str(port)},
            creationflags=subprocess.CREATE_NO_WINDOW,
            stdin=subprocess.DEVNULL, stdout=output, stderr=output,
        )
    deadline = time.monotonic() + 30
    while time.monotonic() < deadline:
        if ready(port):
            return server
        if server.poll() is not None:
            break
        time.sleep(.25)
    raise RuntimeError(f"ARIA could not start. See {log} for details.")


def launch_chrome(chrome):
    """Keep native HICONs alive while Chrome owns the ARIA app window."""
    from ctypes import wintypes as wt
    user = ctypes.WinDLL("user32")
    def api(name, result, *args):
        fn = getattr(user, name)
        fn.restype, fn.argtypes = result, args
        return fn

    handle, string, uint = wt.HANDLE, wt.LPCWSTR, wt.UINT
    find = api("FindWindowExW", handle, handle, handle, string, string)
    load = api("LoadImageW", handle, handle, string, uint, ctypes.c_int, ctypes.c_int, uint)
    send = api("SendMessageTimeoutW", ctypes.c_ssize_t, handle, uint, ctypes.c_size_t,
               ctypes.c_ssize_t, uint, uint, ctypes.POINTER(ctypes.c_size_t))
    destroy = api("DestroyIcon", wt.BOOL, handle)
    dpi = api("GetDpiForWindow", uint, handle)
    thread = api("GetWindowThreadProcessId", uint, handle, ctypes.POINTER(wt.DWORD))
    def windows():
        hwnd = None
        while (hwnd := find(None, hwnd, "Chrome_WidgetWin_1", "ARIA · Personal Audio")):
            yield hwnd

    before = set(windows())
    subprocess.Popen([str(chrome), "--app=" + URL])
    for _ in range(100):
        matches = set(windows()) - before
        if matches:
            break
        time.sleep(.2)
    if len(matches) != 1:
        return
    hwnd = matches.pop()
    owner = thread(hwnd, None)
    icons = {}
    try:
        while owner and thread(hwnd, None) == owner:
            scale = (dpi(hwnd) or 96) / 96
            for kind, base in enumerate((16, 32)):
                size = round(base * scale)
                if size not in icons:
                    icons[size] = load(None, str(ROOT / "ARIA.ico"), 1, size, size, 0x10)
                icon = icons[size]
                if not icon:
                    continue
                current = ctypes.c_size_t()
                # Chrome can replace the window icon when its favicon finishes loading.
                if send(hwnd, 0x7F, kind, 0, 2, 250, ctypes.byref(current)) and current.value != icon:
                    send(hwnd, 0x80, kind, icon, 2, 250, ctypes.byref(current))
            time.sleep(2)
    finally:
        for icon in icons.values():
            if icon:
                destroy(icon)


def launch():
    ensure_server()
    for folder in ("PROGRAMFILES", "PROGRAMFILES(X86)", "LOCALAPPDATA"):
        if folder not in os.environ:
            continue
        chrome = Path(os.environ[folder]) / "Google/Chrome/Application/chrome.exe"
        if chrome.is_file():
            launch_chrome(chrome)
            return
    if not webbrowser.open(URL):
        raise RuntimeError("Open " + URL + " in your browser.")


if __name__ == "__main__":
    try:
        launch()
    except Exception as error:
        ctypes.windll.user32.MessageBoxW(None, str(error), "ARIA", 0x10)
