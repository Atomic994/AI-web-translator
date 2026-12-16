"""Real-browser acceptance for the unpacked candidate extension.

Usage (from the repository root, with the preview fixture server and dist build ready):
  python -m pip install --user selenium==4.38.0 pyautogui==0.9.54
  python tests/browser/extension_acceptance.py --browser chrome --browser edge --browser firefox

The script launches installed Microsoft Edge and Firefox plus Chrome for Testing. Edge's
unpacked candidate is loaded through its extension page and native folder picker because
EdgeDriver does not support ChromeDriver's extension command-line option. It does not use
Playwright's patched Firefox. Reports and screenshots are written under artifacts/extension-acceptance.
"""

from __future__ import annotations

import argparse
import json
import os
import re
import time
import tkinter as tk
import traceback
import urllib.request
from pathlib import Path
from typing import Any, Callable

import pyautogui
from selenium import webdriver
from selenium.webdriver.common.action_chains import ActionChains
from selenium.webdriver.common.by import By
from selenium.webdriver.common.keys import Keys
from selenium.webdriver.edge.options import Options as EdgeOptions
from selenium.webdriver.firefox.options import Options as FirefoxOptions
from selenium.webdriver.firefox.service import Service as FirefoxService
from selenium.webdriver.chrome.options import Options as ChromeOptions
from selenium.webdriver.support.ui import Select


ROOT = Path(__file__).resolve().parents[2]
EXTENSION_VERSION = json.loads((ROOT / "extension" / "version.json").read_text(encoding="utf-8"))["version"]
ORIGIN = "http://localhost:8687"
TRACE = "http://127.0.0.1:8687/__fixtures/extension-requests"
ARTIFACTS = ROOT / "artifacts" / "extension-acceptance"
SHOTS = ARTIFACTS / "screenshots"
CHROME_BINARY = Path(os.environ.get(
    "TRANSSTACK_CHROME_FOR_TESTING",
    r"C:\Users\tai\.cache\selenium\chrome\win64\159.0.8154.59\chrome.exe",
))
FIREFOX_BINARY = Path(os.environ.get("TRANSSTACK_FIREFOX", r"C:\Program Files\Mozilla Firefox\firefox.exe"))
EDGE_BINARY = Path(os.environ.get("TRANSSTACK_EDGE", r"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe"))
GECKODRIVER = Path(os.environ.get(
    "TRANSSTACK_GECKODRIVER",
    r"C:\Users\tai\.cache\selenium\geckodriver\win64\0.37.1\geckodriver.exe",
))
HELP = ORIGIN + "/__fixtures/help.html"


def wait_until(read: Callable[[], Any], timeout: float = 15, interval: float = 0.2, label: str = "condition") -> Any:
    deadline = time.time() + timeout
    last: Any = None
    while time.time() < deadline:
        try:
            last = read()
            if last:
                return last
        except Exception as error:  # Page transitions can briefly invalidate a read.
            last = error
        time.sleep(interval)
    raise AssertionError(f"Timed out waiting for {label}: {last!r}")


def trace() -> list[dict[str, Any]]:
    with urllib.request.urlopen(f"{TRACE}?t={time.time()}", timeout=5) as response:
        return json.load(response)


def clear_trace() -> None:
    request = urllib.request.Request(TRACE, method="DELETE")
    with urllib.request.urlopen(request, timeout=5):
        pass


def click_text(driver: webdriver.Remote, names: list[str]) -> None:
    escaped = " or ".join(
        f"contains(normalize-space(.), {json.dumps(name, ensure_ascii=False)})" for name in names
    )
    clickable = f"//button[{escaped}] | //a[{escaped}]"
    element = wait_until(lambda: next((item for item in driver.find_elements(By.XPATH, clickable) if item.is_displayed()), None),
                         label=" / ".join(names))
    element.click()


def async_script(driver: webdriver.Remote, script: str, *args: Any) -> Any:
    return driver.execute_async_script(
        "const done = arguments[arguments.length - 1];"
        "const args = Array.prototype.slice.call(arguments, 0, -1);"
        "(async () => {" + script + "})().then(value => done({ok:true,value}), error => done({ok:false,error:String(error)}));",
        *args,
    )


def popup_message(driver: webdriver.Remote, message: dict[str, Any], site: str = HELP) -> Any:
    result = async_script(
        driver,
        """
        const api = globalThis.browser || globalThis.chrome;
        const tabs = await api.tabs.query({});
        const tab = tabs.find(item => item.url && item.url.startsWith(args[0]));
        if (!tab) throw new Error("site tab missing");
        await api.tabs.update(tab.id, {active:true});
        await new Promise(resolve => setTimeout(resolve, 150));
        const [active] = await api.tabs.query({active:true,currentWindow:true});
        const permissions = api.permissions?.getAll ? await api.permissions.getAll() : {};
        const reply = await api.runtime.sendMessage(args[1]);
        if (!reply || !reply.ok) {
          let inject;
          try {
            await api.scripting.executeScript({target:{tabId:active.id,frameIds:[0]},files:["content.js"]});
            inject = "ok";
          } catch (error) { inject = String(error); }
          throw new Error((reply && reply.code || "message failed") + " active=" + JSON.stringify(active) +
            " permissions=" + JSON.stringify(permissions) + " directInject=" + inject);
        }
        return reply.value;
        """,
        site, message,
    )
    if not result["ok"]:
        raise AssertionError(result["error"])
    return result["value"]


def popup_rpc(driver: webdriver.Remote, message: dict[str, Any]) -> dict[str, Any]:
    result = async_script(
        driver,
        """
        const api=globalThis.browser || globalThis.chrome;
        const reply=await api.runtime.sendMessage(args[0]);
        if (!reply || !reply.ok) throw new Error(reply && reply.code || "message failed");
        return reply.value;
        """,
        message,
    )
    if not result["ok"]:
        raise AssertionError(result["error"])
    return result["value"]


def permission_prompt(browser: str) -> None:
    time.sleep(1)
    screenshot = pyautogui.screenshot()
    # Coordinates below were measured on the 1920x975 preview of this 2348x1246 desktop.
    point = (726, 247) if browser == "chrome" else (1090, 202)
    pyautogui.click(round(point[0] * screenshot.width / 1920), round(point[1] * screenshot.height / 975))


def launch(browser: str) -> tuple[webdriver.Remote, str, str]:
    if browser == "chrome":
        if not CHROME_BINARY.exists():
            raise FileNotFoundError(f"Chrome for Testing is missing: {CHROME_BINARY}")
        archive = ROOT / "dist-extensions" / "dev" / "candidates" / "chrome-web-store" / f"transstack-{EXTENSION_VERSION}-chrome-web-store-dev.zip"
        options = ChromeOptions()
        options.binary_location = str(CHROME_BINARY)
        options.add_argument("--no-first-run")
        options.add_argument("--window-position=0,0")
        options.add_argument("--window-size=1200,850")
        options.add_argument("--lang=en-US")
        options.add_extension(str(archive))
        driver = webdriver.Chrome(options=options)
        driver.get("chrome://extensions")
        extension_id = wait_until(
            lambda: driver.execute_script(
                "const m=document.querySelector('extensions-manager');"
                "return m?.shadowRoot.querySelector('extensions-item-list')?.shadowRoot"
                "?.querySelector('extensions-item')?.id"
            ),
            label="Chrome extension registration",
        )
        return driver, f"chrome-extension://{extension_id}", "unpacked candidate via ChromeDriver"

    if browser == "edge":
        if not EDGE_BINARY.exists():
            raise FileNotFoundError(f"Microsoft Edge is missing: {EDGE_BINARY}")
        options = EdgeOptions()
        options.binary_location = str(EDGE_BINARY)
        options.add_argument("--no-first-run")
        options.add_argument("--window-position=0,0")
        options.add_argument("--window-size=1200,850")
        options.add_argument("--lang=en-US")
        driver = webdriver.Edge(options=options)
        driver.get("edge://extensions")
        text_script = """
          let text = "";
          const walk = root => {
            for (const node of root.querySelectorAll("*")) {
              if (node.shadowRoot) walk(node.shadowRoot);
              else text += node.textContent + " ";
            }
          };
          walk(document);
          return text;
        """
        identify = lambda: re.search(r"ID:\s*([a-p]{32})", driver.execute_script(text_script))
        dev = wait_until(
            lambda: driver.execute_script(
                """
                const find=(root,name)=>{
                  for(const node of root.querySelectorAll("*")){
                    if(node.tagName.toLowerCase()===name)return node;
                    if(node.shadowRoot){const found=find(node.shadowRoot,name);if(found)return found;}
                  }
                };
                const host=find(document,"developer-mode-switch");
                return host?.shadowRoot.querySelector("fluent-switch") || null;
                """
            ),
            label="Edge developer mode",
        )
        if not identify():
            if not dev.get_attribute("checked"):
                dev.click()
                time.sleep(0.8)
            load = driver.execute_script(
                """
                const find = root => {
                  for (const node of root.querySelectorAll("*")) {
                    if (node.tagName.toLowerCase() === "fluent-button" &&
                        node.textContent.includes("Load unpacked") && node.getBoundingClientRect().width > 0) return node;
                    if (node.shadowRoot) { const nested = find(node.shadowRoot); if (nested) return nested; }
                  }
                };
                return find(document);
                """
            )
            if load is None:
                raise AssertionError("Edge Load unpacked control is missing")
            load.click()
            time.sleep(2)
            width, height = pyautogui.size()
            clipboard = tk.Tk()
            clipboard.withdraw()
            try:
                pyautogui.click(round(width * 0.35), round(height * 0.91))
                time.sleep(0.3)
                extension = ROOT / "dist-extensions" / "dev" / "candidates" / "microsoft-edge" / "extension"
                clipboard.clipboard_clear()
                clipboard.clipboard_append(str(extension))
                clipboard.update()
                pyautogui.hotkey("ctrl", "a")
                pyautogui.hotkey("ctrl", "v")
                time.sleep(0.7)
                pyautogui.click(round(width * 0.91), round(height * 0.94))
                time.sleep(3)
            finally:
                clipboard.destroy()
        extension_id = wait_until(identify, label="Edge unpacked candidate registration").group(1)
        return driver, f"chrome-extension://{extension_id}", "unpacked candidate via EdgeDriver and explicit Load unpacked"

    if browser == "firefox":
        if not FIREFOX_BINARY.exists() or not GECKODRIVER.exists():
            raise FileNotFoundError("Firefox or geckodriver is missing")
        options = FirefoxOptions()
        options.binary_location = str(FIREFOX_BINARY)
        options.add_argument("--width=1200")
        options.add_argument("--height=850")
        options.set_preference("intl.locale.requested", "en-US")
        options.set_preference("intl.accept_languages", "en-US,en")
        service = FirefoxService(str(GECKODRIVER), service_args=["--allow-system-access"])
        driver = webdriver.Firefox(options=options, service=service)
        addon_id = driver.install_addon(str(ROOT / "dist-extensions" / "dev" / "firefox"), temporary=True)
        time.sleep(1.2)
        profile = Path(driver.capabilities["moz:profile"])
        preferences = (profile / "prefs.js").read_text(encoding="utf-8")
        line = next(item for item in preferences.splitlines() if item.startswith('user_pref("extensions.webextensions.uuids"'))
        raw = line.split(", ", 1)[1].rsplit(");", 1)[0]
        extension_id = json.loads(json.loads(raw))[addon_id]
        return driver, f"moz-extension://{extension_id}", "temporary add-on via geckodriver"

    raise ValueError(f"Unsupported browser {browser}")


def open_options(driver: webdriver.Remote, base: str, browser: str) -> None:
    driver.get(base + "/options.html")
    origin = wait_until(lambda: driver.find_element(By.ID, "origin") if driver.find_elements(By.ID, "origin") else None)
    origin.send_keys(ORIGIN)
    driver.find_element(By.ID, "save").click()
    permission_prompt(browser)
    try:
        wait_until(
            lambda: driver.find_element(By.ID, "note").text or driver.find_element(By.ID, "error").text,
            timeout=4, label="host permission result",
        )
    except AssertionError:
        # Chrome focuses Deny by default. Moving backward selects Allow even if
        # a different window position made the coordinate fallback miss.
        if browser in ("chrome", "edge"):
            pyautogui.hotkey("shift", "tab")
            pyautogui.press("enter")
    wait_until(
        lambda: driver.find_element(By.ID, "note").text or driver.find_element(By.ID, "error").text,
        label="host permission result",
    )
    if driver.find_element(By.ID, "error").text:
        raise AssertionError("Host permission was not granted: " + driver.find_element(By.ID, "error").text)


def pair(driver: webdriver.Remote, origin_handle: str) -> str:
    driver.find_element(By.ID, "start").click()
    def pending() -> dict[str, Any] | None:
        state = popup_rpc(driver, {"type": "snapshot"})
        if state.get("pair"):
            return state["pair"]
        error = driver.find_element(By.ID, "error").text
        if error:
            raise AssertionError(f"Pairing request failed: {error}")
        return None
    pairing = wait_until(pending, label="pending pairing challenge")
    approval_url = ORIGIN + "/extensions#pair=" + pairing["id"]
    handles = wait_until(lambda: driver.window_handles if len(driver.window_handles) > 1 else None, label="approval tab")
    site = next(handle for handle in handles if handle != origin_handle)
    driver.switch_to.window(site)
    wait_until(lambda: driver.current_url.startswith(ORIGIN), label="approval origin")
    login = async_script(
        driver,
        """
        const response = await fetch("/api/auth/login", {
          method:"POST", headers:{"Content-Type":"application/json"},
          body:JSON.stringify({username:"admin",password:"password"})
        });
        return {status:response.status, body:await response.text()};
        """,
    )
    if not login["ok"] or login["value"]["status"] != 200:
        raise AssertionError(f"Browser login failed: {login}")
    driver.get(approval_url)
    wait_until(lambda: ORIGIN + "/extensions" in driver.current_url, label="authenticated approval page")
    click_text(driver, ["Approve extension", "授权配对"])
    wait_until(lambda: "Approved" in driver.page_source or "已授权" in driver.page_source, label="pairing approval")
    driver.switch_to.window(origin_handle)
    finish = wait_until(lambda: driver.find_element(By.ID, "finish") if driver.find_element(By.ID, "finish").is_displayed() else None)
    finish.click()
    wait_until(lambda: driver.find_element(By.ID, "settings").is_displayed(), label="completed pairing")
    return site


def open_popup(driver: webdriver.Remote, base: str, expect_models: bool = True) -> str:
    driver.switch_to.new_window("tab")
    handle = driver.current_window_handle
    driver.get(base + "/popup.html")
    wait_until(lambda: driver.find_element(By.ID, "quick-text") if driver.find_elements(By.ID, "quick-text") else None)
    if expect_models:
        wait_until(lambda: len(driver.find_elements(By.CSS_SELECTOR, "#quick-model option")) > 1, label="extension model list")
    return handle


def scan_overlay(driver: webdriver.Remote, kind: str) -> dict[str, int]:
    return driver.execute_script(
        """
        const host = document.querySelector('[data-transstack-overlay="' + arguments[0] + '"]');
        if (!host) return null;
        let minX=innerWidth, minY=innerHeight, maxX=-1, maxY=-1;
        const startX = arguments[0] === 'article-toolbar' ? Math.max(0, innerWidth - 430) : 0;
        const startY = arguments[0] === 'article-toolbar' ? Math.max(0, innerHeight - 330) : 0;
        for (let y=startY; y<innerHeight; y+=2) for (let x=startX; x<innerWidth; x+=2) {
          const hit=document.elementFromPoint(x,y);
          if (hit === host) { minX=Math.min(minX,x); maxX=Math.max(maxX,x); minY=Math.min(minY,y); maxY=Math.max(maxY,y); }
        }
        return maxX < 0 ? null : {x:minX,y:minY,width:maxX-minX+1,height:maxY-minY+1};
        """,
        kind,
    )


def click_viewport(driver: webdriver.Remote, x: float, y: float) -> None:
    marker_id = "__transstack_click_target"
    driver.execute_script(
        """
        document.getElementById(arguments[0])?.remove();
        const marker=document.createElement('i'); marker.id=arguments[0];
        marker.style.cssText='position:fixed;z-index:2147483646;pointer-events:none;width:1px;height:1px;left:'+
          (arguments[1]-.5)+'px;top:'+(arguments[2]-.5)+'px';
        document.documentElement.append(marker);
        """,
        marker_id, x, y,
    )
    marker = driver.find_element(By.ID, marker_id)
    ActionChains(driver).move_to_element(marker).click().perform()
    driver.execute_script("document.getElementById(arguments[0])?.remove()", marker_id)


def select_word(driver: webdriver.Remote, word: str = "Bestellung") -> None:
    driver.execute_script(
        """
        const paragraph=document.querySelector('article');
        let found;
        const walker=document.createTreeWalker(paragraph, NodeFilter.SHOW_TEXT);
        for (let node=walker.nextNode(); node; node=walker.nextNode()) {
          const at=node.data.indexOf(arguments[0]);
          if (at>=0) { const range=document.createRange(); range.setStart(node,at); range.setEnd(node,at+arguments[0].length);
            const selection=getSelection(); selection.removeAllRanges(); selection.addRange(range); found=true; break; }
        }
        if (!found) throw new Error('word missing; url=' + location.href + '; sample=' + paragraph?.textContent);
        """,
        word,
    )
    wait_until(lambda: len(driver.find_elements(By.CSS_SELECTOR, '[data-transstack-overlay="selection-tools"]')) == 1,
               label="local selection button")


def click_selection_tool(driver: webdriver.Remote, lookup: bool, before: int) -> None:
    bounds = wait_until(lambda: scan_overlay(driver, "selection-tools"), label="selection toolbar bounds")
    offsets = [bounds["width"] - 18, bounds["width"] - 28, bounds["width"] - 38] if lookup else [12, 22, 32, 42]
    for offset in offsets:
        click_viewport(driver, bounds["x"] + offset, bounds["y"] + bounds["height"] / 2)
        time.sleep(0.45)
        if len(trace()) > before:
            return
    raise AssertionError("Selection toolbar click did not send the expected request")


def click_article_mode(driver: webdriver.Remote, name: str) -> None:
    bounds = wait_until(lambda: scan_overlay(driver, "article-toolbar"), label="article toolbar bounds")
    guesses = {
        "original": [(55, 84), (65, 76), (45, 92), (75, 84), (35, 68), (95, 100)],
        "bilingual": [(145, 84), (135, 76), (155, 92), (165, 68), (125, 100)],
        "translation": [(250, 84), (240, 76), (260, 92), (225, 68), (275, 100)],
    }[name]

    def changed() -> bool:
        return bool(driver.execute_script(
            """
            const source=document.getElementById('sample');
            const visible=Array.from(document.querySelectorAll('[data-transstack-overlay="article-translation"]'))
              .filter(host => host.getBoundingClientRect().height > 0).length;
            if (arguments[0] === 'original') return visible === 0;
            if (arguments[0] === 'translation') return getComputedStyle(source).display === 'none' && visible > 0;
            return getComputedStyle(source).display !== 'none' && visible > 0 &&
              getComputedStyle(source).color !== 'rgba(0, 0, 0, 0)';
            """,
            name,
        ))

    for x, y in guesses:
        click_viewport(driver, bounds["x"] + x, bounds["y"] + y)
        time.sleep(0.25)
        if changed():
            return
    state = driver.execute_script(
        "return Array.from(document.querySelectorAll('[data-transstack-overlay=\"article-translation\"]')).slice(0,3)"
        ".map(host => ({mode:host.dataset.mode,height:host.getBoundingClientRect().height}))"
    )
    raise AssertionError(f"Could not activate article mode {name}; bounds={bounds}; state={state}")


def demo_pdf(path: Path) -> None:
    stream = "BT /F1 22 Tf 50 760 Td (TransStack synthetic PDF) Tj ET\nBT /F1 18 Tf 50 720 Td (Text layer ready - no OCR needed) Tj ET"
    objects = [
        "<< /Type /Catalog /Pages 2 0 R >>",
        "<< /Type /Pages /Kids [4 0 R] /Count 1 >>",
        "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
        "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 3 0 R >> >> /Contents 5 0 R >>",
        f"<< /Length {len(stream)} >>\nstream\n{stream}\nendstream",
    ]
    output = bytearray(b"%PDF-1.4\n%\xe2\xe3\xcf\xd3\n")
    offsets = [0]
    for number, value in enumerate(objects, 1):
        offsets.append(len(output))
        output.extend(f"{number} 0 obj\n{value}\nendobj\n".encode())
    xref = len(output)
    output.extend(f"xref\n0 {len(objects) + 1}\n0000000000 65535 f \n".encode())
    for offset in offsets[1:]:
        output.extend(f"{offset:010d} 00000 n \n".encode())
    output.extend(f"trailer\n<< /Size {len(objects) + 1} /Root 1 0 R >>\nstartxref\n{xref}\n%%EOF\n".encode())
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_bytes(output)


def accept(browser: str, screenshots: bool) -> dict[str, Any]:
    driver, base, launch_mode = launch(browser)
    checks: dict[str, bool] = {}
    screenshots_saved: list[str] = []
    try:
        options_handle = driver.current_window_handle
        open_options(driver, base, browser)
        checks["host_permission_explicit"] = True
        site_handle = pair(driver, options_handle)
        device_id = popup_rpc(driver, {"type": "snapshot"})["deviceId"]
        checks["pairing_approved_and_redeemed"] = True

        driver.switch_to.window(site_handle)
        driver.get(HELP)
        popup = open_popup(driver, base)

        clear_trace()
        Select(driver.find_element(By.ID, "quick-target")).select_by_value("zh-CN")
        text = driver.find_element(By.ID, "quick-text")
        text.send_keys("Manual input fixture — explicit click only.")
        time.sleep(0.8)
        checks["manual_input_no_send_before_submit"] = trace() == []
        wait_until(lambda: not driver.find_element(By.ID, "quick-run").get_attribute("disabled"), label="enabled manual submit")
        driver.find_element(By.ID, "quick-run").click()
        quick_state = wait_until(
            lambda: (lambda value: value if value.get("status") != "running" and value.get("status") != "idle" else None)(
                popup_rpc(driver, {"type": "quickSnapshot"})),
            timeout=25, label="manual translation state",
        )
        if quick_state.get("status") != "done" or quick_state.get("result") != "你好，世界":
            raise AssertionError(f"Manual translation failed: {quick_state!r}; requests={trace()!r}")
        wait_until(lambda: driver.find_element(By.ID, "quick-output").text == "你好，世界", label="manual translation UI")
        requests = trace()
        checks["manual_input_sends_only_after_click"] = len(requests) == 1 and requests[0]["path"].endswith("/translate") \
            and requests[0]["body"]["text"].startswith("Manual input fixture")
        if screenshots:
            target = SHOTS / f"{browser}-manual-input.png"
            target.parent.mkdir(parents=True, exist_ok=True)
            driver.save_screenshot(str(target))
            screenshots_saved.append(str(target.relative_to(ROOT)).replace("\\", "/"))

        driver.find_element(By.ID, "quick-clear").click()
        driver.find_element(By.ID, "quick-text").send_keys("Extension hold fixture — survives popup close.")
        driver.find_element(By.ID, "quick-run").click()
        wait_until(lambda: driver.find_element(By.ID, "quick-stop").is_displayed(), label="running manual job")
        held = len(trace())
        driver.close()
        driver.switch_to.window(site_handle)
        popup = open_popup(driver, base)
        wait_until(lambda: driver.find_element(By.ID, "quick-stop").is_displayed(), label="recovered running job")
        driver.find_element(By.ID, "quick-stop").click()
        wait_until(lambda: not driver.find_element(By.ID, "quick-stop").is_displayed(), label="stopped manual job")
        checks["manual_job_recovers_and_stops"] = len(trace()) == held

        enabled = popup_message(driver, {"type": "toggleSelectionTool"}, HELP)
        if not enabled.get("enabled"):
            raise AssertionError("Selection tool was not enabled")
        checks["selection_tool_explicitly_enabled"] = True
        driver.switch_to.window(site_handle)
        clear_trace()
        select_word(driver)
        time.sleep(0.8)
        checks["selection_button_alone_sends_nothing"] = trace() == []
        click_selection_tool(driver, False, 0)
        wait_until(lambda: driver.find_elements(By.CSS_SELECTOR, '[data-transstack-overlay="selection"]'), label="selection panel")
        first = trace()[0]["body"]
        checks["selection_click_sends_only_selected_text"] = first.get("text") == "Bestellung" and "contextText" not in first
        if screenshots:
            target = SHOTS / f"{browser}-selection-translation.png"
            driver.save_screenshot(str(target))
            screenshots_saved.append(str(target.relative_to(ROOT)).replace("\\", "/"))
        driver.find_element(By.TAG_NAME, "body").send_keys(Keys.ESCAPE)
        wait_until(lambda: not driver.find_elements(By.CSS_SELECTOR, '[data-transstack-overlay="selection"]'), label="Esc close")

        select_word(driver)
        click_selection_tool(driver, True, 1)
        wait_until(lambda: len(trace()) >= 2, label="dictionary request")
        dictionary = trace()[1]["body"]
        checks["lookup_omits_sentence_without_opt_in"] = dictionary.get("actionId") == "builtin-dictionary" \
            and dictionary.get("text") == "Bestellung" and "contextText" not in dictionary
        driver.find_element(By.TAG_NAME, "body").send_keys(Keys.ESCAPE)

        driver.switch_to.window(popup)
        driver.get(base + "/popup.html")
        clear_trace()
        popup_message(driver, {"type": "startArticle"}, HELP)
        driver.switch_to.window(site_handle)
        wait_until(lambda: len(driver.find_elements(By.CSS_SELECTOR, '[data-transstack-overlay="article-translation"]')) >= 1,
                   timeout=25, label="bilingual article")
        time.sleep(1)
        initial_hosts = len(driver.find_elements(By.CSS_SELECTOR, '[data-transstack-overlay="article-translation"]'))
        initial_batches = len(trace())
        batch_text = json.dumps(trace(), ensure_ascii=False)
        checks["article_filters_excluded_content"] = "NOT FOR TRANSLATION" not in batch_text and "Fixture" not in batch_text
        if screenshots:
            target = SHOTS / f"{browser}-article-bilingual.png"
            driver.save_screenshot(str(target))
            screenshots_saved.append(str(target.relative_to(ROOT)).replace("\\", "/"))

        click_article_mode(driver, "original")
        checks["article_original_mode_hides_translation"] = True
        click_article_mode(driver, "bilingual")
        click_article_mode(driver, "translation")
        time.sleep(0.8)
        checks["article_translation_mode_keeps_records"] = \
            len(driver.find_elements(By.CSS_SELECTOR, '[data-transstack-overlay="article-translation"]')) == initial_hosts
        click_article_mode(driver, "bilingual")
        checks["display_modes_make_no_new_requests"] = len(trace()) == initial_batches

        driver.execute_script("scrollTo(0, document.documentElement.scrollHeight)")
        time.sleep(1.8)
        after_scroll = len(driver.find_elements(By.CSS_SELECTOR, '[data-transstack-overlay="article-translation"]'))
        batches_after_scroll = len(trace())
        driver.execute_script("scrollTo(0, 0)")
        time.sleep(1.2)
        checks["scroll_loads_more_and_cache_avoids_repeat"] = after_scroll > initial_hosts \
            and batches_after_scroll > initial_batches and len(trace()) == batches_after_scroll

        driver.switch_to.window(popup)
        driver.get(base + "/popup.html")
        popup_message(driver, {"type": "restoreArticle"}, HELP)
        driver.switch_to.window(site_handle)
        wait_until(lambda: not driver.find_elements(By.CSS_SELECTOR, '[data-transstack-overlay="article-translation"]'),
                   label="article restore")
        checks["restore_removes_overlays_and_restores_source"] = "none" not in str(
            driver.find_element(By.ID, "sample").value_of_css_property("display"))

        driver.switch_to.window(popup)
        handles_before = set(driver.window_handles)
        opened = async_script(
            driver,
            """
            const api=globalThis.browser || globalThis.chrome;
            const tabs=await api.tabs.query({});
            const site=tabs.find(item=>item.url && item.url.startsWith(args[0]));
            await api.tabs.update(site.id,{active:true});
            document.getElementById('open-pdf').click();
            return true;
            """,
            HELP,
        )
        if not opened["ok"]:
            raise AssertionError(opened["error"])
        new_handle = wait_until(
            lambda: next((handle for handle in driver.window_handles if handle not in handles_before), None),
            label="PDF workbench tab",
        )
        driver.switch_to.window(new_handle)
        wait_until(lambda: driver.current_url == ORIGIN + "/document", label="fixed document URL")
        wait_until(lambda: driver.find_elements(By.CSS_SELECTOR, 'input[type="file"]'), label="PDF file picker")
        checks["pdf_entry_opens_fixed_document_only"] = driver.current_url == ORIGIN + "/document" \
            and "help.html" not in driver.current_url
        if screenshots:
            sample = ARTIFACTS / "fixtures" / "synthetic.pdf"
            demo_pdf(sample)
            driver.find_element(By.CSS_SELECTOR, 'input[type="file"]').send_keys(str(sample))
            wait_until(lambda: "1 pages classified locally" in driver.find_element(By.TAG_NAME, "body").text,
                       label="PDF workbench preview")
            target = SHOTS / f"{browser}-pdf-workbench.png"
            driver.save_screenshot(str(target))
            screenshots_saved.append(str(target.relative_to(ROOT)).replace("\\", "/"))

        driver.get(ORIGIN + "/extensions")
        revoke = f"//div[contains(@class,'control-row')][.//strong[contains(normalize-space(.), '{device_id[:8].upper()}')]]" \
                 "//button[contains(., 'Revoke') or contains(., '撤销')]"
        wait_until(lambda: driver.find_elements(By.XPATH, revoke),
                   label="paired device row")
        driver.find_element(By.XPATH, revoke).click()
        wait_until(lambda: not driver.find_elements(By.XPATH, revoke),
                   label="device revocation")
        revoked_popup = open_popup(driver, base, expect_models=False)
        wait_until(lambda: not driver.find_element(By.ID, "quick-run").is_enabled(), label="revoked extension state")
        clear_trace()
        driver.find_element(By.ID, "quick-text").send_keys("Must not send after device revocation.")
        if driver.find_element(By.ID, "quick-run").is_enabled():
            driver.find_element(By.ID, "quick-run").click()
            wait_until(lambda: driver.find_element(By.ID, "quick-notice").text or driver.find_element(By.ID, "global-notice").text,
                       label="revocation error")
        time.sleep(0.5)
        checks["revoked_device_cannot_send"] = trace() == []
        if revoked_popup == site_handle:
            driver.switch_to.window(site_handle)
        return {
            "browser": browser,
            "browserVersion": driver.capabilities.get("browserVersion"),
            "executable": CHROME_BINARY.as_posix() if browser == "chrome" else
                EDGE_BINARY.as_posix() if browser == "edge" else FIREFOX_BINARY.as_posix(),
            "launchMode": launch_mode,
            "extensionVersion": EXTENSION_VERSION,
            "developmentChannel": True,
            "origin": ORIGIN,
            "checks": checks,
            "screenshots": screenshots_saved,
            "passed": all(checks.values()),
        }
    finally:
        driver.quit()


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--browser", action="append", choices=["chrome", "edge", "firefox"], required=True)
    parser.add_argument("--report", type=Path, default=ARTIFACTS / "extension-browser-acceptance.json")
    args = parser.parse_args()
    results = []
    for browser in args.browser:
        started = time.time()
        try:
            result = accept(browser, screenshots=True)
        except Exception as error:
            result = {"browser": browser, "passed": False, "error": f"{type(error).__name__}: {error}",
                      "traceback": traceback.format_exc()}
        result["seconds"] = round(time.time() - started, 1)
        results.append(result)
        print(json.dumps(result, ensure_ascii=False, indent=2), flush=True)
    args.report.parent.mkdir(parents=True, exist_ok=True)
    args.report.write_text(json.dumps(results, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    if not all(item["passed"] for item in results):
        raise SystemExit(1)


if __name__ == "__main__":
    main()
