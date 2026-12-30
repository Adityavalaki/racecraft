"""
One Racecraft at a time.

A second double-click on the icon must not start a second server and a second
sync — two syncs are the one way the lake gets two writers. So the first app
holds an OS lock (`racecraft.locking`) for as long as it runs, with its process
and port written in the lock file; a later launch fails to take the lock, reads
the port, asks the running app to bring its window to the front, and exits.

The lock is the OS's, so it goes when the app does, even one that crashed. The
text in the file is only for finding the running app: it counts while the
process named in it is alive (`process_alive`), and taking the lock is what
decides who runs.

This runs before there is a window, so it imports nothing heavy (BUG-053).
"""

from __future__ import annotations

import http.client
import json
import logging
import os
import time
import urllib.request
from pathlib import Path

from racecraft import config, locking

log = logging.getLogger(__name__)


# Windows can name a proxy for every address, this computer's own included, and urllib would ask that one.
local = urllib.request.build_opener(urllib.request.ProxyHandler({}))


def lock_path() -> Path:
    return config.DATA_DIR / "logs" / "app.lock"


def process_alive(pid: int) -> bool:
    """
    Whether a process is still running. Asked without touching it: on Windows
    `os.kill(pid, 0)` does not test a process, it terminates it.
    """
    if pid <= 0:
        return False
    if os.name == "nt":
        import ctypes

        query_limited, still_active = 0x1000, 259
        kernel32 = ctypes.windll.kernel32
        handle = kernel32.OpenProcess(query_limited, False, pid)
        if not handle:
            return False
        try:
            code = ctypes.c_ulong()
            return bool(kernel32.GetExitCodeProcess(handle, ctypes.byref(code))) \
                and code.value == still_active
        finally:
            kernel32.CloseHandle(handle)
    try:
        os.kill(pid, 0)
    except ProcessLookupError:
        return False
    except PermissionError:
        return True
    return True


def _read(path: Path) -> tuple[int, int] | None:
    """(pid, port) from the lock file, or None if it is empty, partial or unreadable."""
    try:
        held = json.loads(path.read_text(encoding="utf-8"))
        return int(held["pid"]), int(held["port"])
    except (OSError, ValueError, TypeError, KeyError):
        return None


def running(path: Path | None = None) -> tuple[int, int] | None:
    """(pid, port) of a Racecraft that is running now, or None."""
    held = _read(path or lock_path())
    if not held or not held[1] or not process_alive(held[0]):
        return None
    return held


def running_port(path: Path | None = None) -> int | None:
    """The port of a Racecraft that is running now, or None."""
    held = running(path)
    return held[1] if held else None


def claim(port: int, path: Path | None = None) -> locking.FileLock | None:
    """
    Take the lock for this process, or return None if another app holds it.

    The OS decides, so two launches at the same instant cannot both win. The
    returned lock is held until `release`.
    """
    body = json.dumps({"pid": os.getpid(), "port": port})
    return locking.acquire(path or lock_path(), body)


# Windows frees a dead process's lock a moment after the process has exited:
# up to about a second, measured. A lock that is refused while nobody is
# running is that moment after a crash, not another app.
SETTLE_S = 2.0


def claim_when_free(port: int, path: Path | None = None,
                    settle_s: float = SETTLE_S) -> locking.FileLock | None:
    """
    `claim`, but give a crashed app's lock the moment Windows takes to free it.

    Retries only while the lock is refused and no running app is found, so a
    launch with Racecraft already open still hands over at once.
    """
    path = path or lock_path()
    lock = claim(port, path)
    deadline = time.monotonic() + settle_s
    while lock is None and running(path) is None and time.monotonic() < deadline:
        time.sleep(0.1)
        lock = claim(port, path)
    return lock


def release(lock: locking.FileLock | None) -> None:
    """Give the lock up. Safe to call more than once."""
    if lock is not None:
        lock.release()


def allow_focus(pid: int) -> None:
    """
    Let the running app take the foreground.

    Windows refuses focus to a background process unless the process the user
    just started hands it on; without this the window only flashes in the
    taskbar. Best effort, and a no-op off Windows.
    """
    try:
        import ctypes

        ctypes.windll.user32.AllowSetForegroundWindow(int(pid))
    except Exception:
        pass


def ask_to_focus(port: int, timeout: float = 3.0, pid: int | None = None) -> bool:
    """Ask the running app to bring its window to the front."""
    if pid is not None:
        allow_focus(pid)
    request = urllib.request.Request(f"http://127.0.0.1:{port}/api/app/focus", method="POST", data=b"")
    try:
        with local.open(request, timeout=timeout) as response:
            return response.status == 200
    except (OSError, http.client.HTTPException) as error:            # nobody there, or another program on that port
        log.info("the running app did not answer a focus request: %s", error)
        return False
