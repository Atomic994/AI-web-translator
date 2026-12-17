"""Real-browser performance acceptance for the unpacked TransStack candidate."""

from __future__ import annotations

import argparse
import hashlib
import http.cookiejar
import json
import statistics
import sys
import time
import traceback
import urllib.request
from pathlib import Path
from typing import Any

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(Path(__file__).resolve().parent))

import extension_acceptance as acceptance


def batch_entries(entries: list[dict[str, Any]]) -> list[dict[str, Any]]:
    return [item for item in entries if str(item.get("path", "")).endswith("/batch")]


def trace_summary(entries: list[dict[str, Any]]) -> dict[str, Any]:
    batches = batch_entries(entries)
    segments: list[dict[str, str]] = []
    request_ids: list[str] = []
    for item in batches:
        body = item.get("body") or {}
        request_ids.append(str(body.get("requestId", "")))
        segments.extend(
            {"id": str(segment.get("id", "")), "text": str(segment.get("text", ""))}
            for segment in body.get("segments", [])
            if isinstance(segment, dict)
        )
    ids = [segment["id"] for segment in segments]
    texts = [segment["text"] for segment in segments]
    nonempty_requests = [request_id for request_id in request_ids if request_id]
    return {
        "requests": len(batches),
        "batches": len(batches),
        "successfulBatches": sum(1 for item in batches if item.get("status") == 200),
        "segments": len(segments),
        "characters": sum(len(text) for text in texts),
        "duplicateSegmentIds": len(ids) - len(set(ids)),
        "duplicateRequestIds": len(nonempty_requests) - len(set(nonempty_requests)),
        "ids": ids,
        "texts": texts,
    }


def article_snapshot(driver: Any) -> dict[str, Any] | None:
    return driver.execute_script(
        """
        const host = document.querySelector('[data-transstack-overlay="article-toolbar"]');
        if (!host) return null;
        const parse = (value, fallback) => {
          try { return JSON.parse(value || ""); } catch { return fallback; }
        };
        const article = document.querySelector("#stress-article");
        const paragraphs = article ? [...article.querySelectorAll("p")] : [];
        const candidates = article ? [...article.querySelectorAll("h1,p")] : [];
        const translated = node => Boolean(node?.nextElementSibling?.matches(
          '[data-transstack-overlay="article-translation"]'
        ));
        return {
          phase: host.dataset.phase || "",
          runtime: parse(host.dataset.runtime, {}),
          stats: parse(host.dataset.stats, {}),
          counts: parse(host.dataset.counts, {}),
          overlays: document.querySelectorAll('[data-transstack-overlay="article-translation"]').length,
          translatedParagraphs: paragraphs.filter(translated).length,
          translatedCandidates: candidates.filter(translated).length,
          extensionNodes: document.querySelectorAll(
            '[data-transstack-overlay], [data-transstack-region]'
          ).length,
          scroll: {
            y: window.scrollY,
            max: Math.max(0, document.documentElement.scrollHeight - window.innerHeight),
          },
        };
        """
    )


def arm_first_paragraph_latency(driver: Any) -> None:
    driver.execute_script(
        """
        window.__tsPerfFirst = null;
        window.__tsPerfStart = performance.now();
        const finished = () => Boolean(document.querySelector(
          '#stress-article p + [data-transstack-overlay="article-translation"]'
        ));
        const measure = () => {
          if (window.__tsPerfFirst === null) {
            window.__tsPerfFirst = performance.now() - window.__tsPerfStart;
          }
        };
        if (finished()) {
          measure();
          return;
        }
        const observer = new MutationObserver(() => {
          if (!finished()) return;
          observer.disconnect();
          measure();
        });
        observer.observe(document.body, { childList: true, subtree: true });
        window.__tsPerfObserver = observer;
        """
    )


def visible_missing_paragraphs(driver: Any) -> list[str]:
    return list(
        driver.execute_script(
            """
            return [...document.querySelectorAll("#stress-article p")]
              .filter(paragraph => {
                const rect = paragraph.getBoundingClientRect();
                return rect.width > 0 && rect.height > 0 && rect.bottom > 0 && rect.top < innerHeight &&
                  !paragraph.nextElementSibling?.matches(
                    '[data-transstack-overlay="article-translation"]'
                  );
              })
              .map(paragraph => paragraph.id);
            """
        )
    )


def wait_initial_settled(driver: Any, timeout: float = 20) -> dict[str, Any]:
    deadline = time.time() + timeout
    stable_key: tuple[int, str, int] | None = None
    stable_since = 0.0
    last_state: dict[str, Any] | None = None
    while time.time() < deadline:
        state = article_snapshot(driver)
        if state:
            last_state = state
            runtime = state["runtime"]
            busy = bool(runtime) and (
                bool(runtime.get("deferNew"))
                or bool(runtime.get("resuming"))
                or int(runtime.get("inFlight", 0)) > 0
                or int(runtime.get("pendingNear", 0)) > 0
            )
            ready = state["translatedParagraphs"] > 0 or state["phase"] in ("limit", "paused")
            key = (state["translatedParagraphs"], state["phase"], len(batch_entries(acceptance.trace())))
            if not busy and ready:
                if key != stable_key:
                    stable_key = key
                    stable_since = time.time()
                elif time.time() - stable_since >= (0.35 if runtime else 0.6):
                    return state
            else:
                stable_key = None
        time.sleep(0.06)
    raise AssertionError(f"Initial article view did not settle: {last_state!r}")


def wait_visible_complete_or_limit(
    driver: Any, timeout: float = 10, session_cap: int = 160
) -> dict[str, Any]:
    deadline = time.time() + timeout
    last: dict[str, Any] | None = None
    while time.time() < deadline:
        state = article_snapshot(driver)
        if state:
            last = state
            if state["phase"] in ("limit", "paused"):
                return state
            if (
                state["translatedCandidates"] >= session_cap
                and int(state["counts"].get("pending", 0)) == 0
            ):
                return state
            if not visible_missing_paragraphs(driver):
                return state
        time.sleep(0.05)
    raise AssertionError(f"Visible paragraphs did not translate: {last!r}")


def translate_all_scrolled(
    driver: Any,
    paragraphs: int,
    expected_candidates: int,
    timeout: float,
    session_cap: int = 160,
) -> dict[str, int]:
    deadline = time.time() + timeout
    continue_clicks = 0
    scroll_steps = 0
    recovery_scrolls = 0
    continue_log: list[dict[str, Any]] = []
    while time.time() < deadline:
        state = wait_visible_complete_or_limit(driver, session_cap=session_cap)
        if state["phase"] == "paused":
            raise AssertionError("Article paused during scroll: " + json.dumps(state["counts"]))
        if state["phase"] == "limit":
            continue_control = next(
                (
                    control
                    for control in acceptance.overlay_controls(driver, "article-toolbar")
                    if control.get("key") == "continue"
                    and not control.get("hidden")
                    and not control.get("disabled")
                ),
                None,
            )
            if not continue_control:
                if state["translatedCandidates"] >= session_cap:
                    return {
                        "continueClicks": continue_clicks,
                        "scrollSteps": scroll_steps,
                        "recoveryScrolls": recovery_scrolls,
                        "sessionCapReached": True,
                        "translatedCandidates": state["translatedCandidates"],
                    }
                raise AssertionError(
                    "Continue disappeared before the session limit: "
                    + json.dumps({
                        "translatedCandidates": state["translatedCandidates"],
                        "counts": state["counts"],
                        "controls": acceptance.overlay_controls(driver, "article-toolbar"),
                    })
                )
            before_candidates = state["translatedCandidates"]
            before_batches = len(batch_entries(acceptance.trace()))
            acceptance.click_overlay_control(driver, "article-toolbar", "continue")
            continue_clicks += 1
            resumed = False
            saw_running = False
            current = article_snapshot(driver)
            resume_deadline = time.time() + 4
            while time.time() < resume_deadline:
                current = article_snapshot(driver)
                if current:
                    if current["phase"] != "limit":
                        saw_running = True
                    if (
                        current["translatedCandidates"] > before_candidates
                        or len(batch_entries(acceptance.trace())) > before_batches
                    ):
                        resumed = True
                        break
                if saw_running and len(batch_entries(acceptance.trace())) > before_batches:
                    resumed = True
                    break
                time.sleep(0.08)
            if not resumed:
                raise AssertionError(
                    "Continue click did not make progress: "
                    + json.dumps({
                        "before": {
                            "candidates": before_candidates,
                            "batches": before_batches,
                            "counts": state["counts"],
                            "controls": acceptance.overlay_controls(driver, "article-toolbar"),
                        },
                        "after": current,
                        "sawRunning": saw_running,
                        "continueClicks": continue_clicks,
                    }, ensure_ascii=False)
                )
            continue_log.append({
                "click": continue_clicks,
                "beforeCandidates": before_candidates,
                "beforeCounts": state["counts"],
                "beforeBatches": before_batches,
                "afterCandidates": current["translatedCandidates"] if current else None,
                "afterCounts": current["counts"] if current else None,
                "afterPhase": current["phase"] if current else None,
                "afterBatches": len(batch_entries(acceptance.trace())),
            })
            continue_log = continue_log[-12:]
            continue
        if state["translatedParagraphs"] >= paragraphs and state["translatedCandidates"] >= expected_candidates:
            return {
                "continueClicks": continue_clicks,
                "scrollSteps": scroll_steps,
                "recoveryScrolls": recovery_scrolls,
                "sessionCapReached": False,
                "translatedCandidates": state["translatedCandidates"],
            }
        if state["translatedCandidates"] >= session_cap and state["phase"] != "limit":
            runtime_entries = state["runtime"].get("entries", [])
            pending_sampled = [
                entry
                for entry in runtime_entries
                if entry.get("state") in ("pending", "sending")
            ]
            if not pending_sampled and int(state["counts"].get("pending", 0)) == 0:
                return {
                    "continueClicks": continue_clicks,
                    "scrollSteps": scroll_steps,
                    "recoveryScrolls": recovery_scrolls,
                    "sessionCapReached": True,
                    "translatedCandidates": state["translatedCandidates"],
                }
        if state["scroll"]["y"] >= state["scroll"]["max"] - 2:
            first_missing = driver.execute_script(
                """
                const article = document.querySelector("#stress-article");
                for (const node of article.querySelectorAll("h1,p")) {
                  if (!node.nextElementSibling?.matches(
                    '[data-transstack-overlay="article-translation"]'
                  )) return node.id || node.tagName;
                }
                return null;
                """
            )
            if first_missing:
                driver.execute_script(
                    "document.getElementById(arguments[0])?.scrollIntoView({block:'center'})",
                    first_missing,
                )
                recovery_scrolls += 1
            else:
                time.sleep(0.15)
        else:
            driver.execute_script("window.scrollBy(0, Math.max(120, innerHeight * 0.75))")
            scroll_steps += 1
        time.sleep(0.05)
    raise AssertionError(
        f"Timed out translating {paragraphs} paragraphs; "
        f"continues={continue_clicks}, steps={scroll_steps}, "
        f"recent={json.dumps(continue_log, ensure_ascii=False)}"
    )


def measure_run(
    driver: Any,
    site_handle: str,
    popup_handle: str,
    size: int,
    iteration: int,
    latency_only: bool = False,
) -> dict[str, Any]:
    url = f"{acceptance.STRESS_PAGE}?n={size}&run={iteration}&t={int(time.time() * 1000)}"
    driver.switch_to.window(site_handle)
    driver.get(url)
    expected = acceptance.wait_until(
        lambda: (
            lambda values: values if len(values) == size + 1 else None
        )(driver.execute_script(
            """
            const article = document.querySelector("#stress-article");
            if (!article) return [];
            return [...article.querySelectorAll("h1,p")].map(node => node.textContent.trim());
            """
        )),
        label=f"{size}-paragraph stress fixture",
    )
    expected_paragraphs = int(driver.execute_script(
        "return document.querySelectorAll('#stress-article p').length"
    ))
    if expected_paragraphs != size:
        raise AssertionError(f"Expected {size} paragraphs, found {expected_paragraphs}")

    acceptance.clear_trace()
    arm_first_paragraph_latency(driver)
    driver.switch_to.window(popup_handle)
    acceptance.popup_message(driver, {"type": "startArticle"}, url)
    driver.switch_to.window(site_handle)

    initial_state = wait_initial_settled(driver)
    first_ms = acceptance.wait_until(
        lambda: driver.execute_script("return window.__tsPerfFirst"),
        timeout=3,
        label="first paragraph visible",
    )
    initial_trace = acceptance.trace()
    initial = trace_summary(initial_trace)
    if latency_only:
        driver.switch_to.window(popup_handle)
        acceptance.popup_message(driver, {"type": "restoreArticle"}, url)
        driver.switch_to.window(site_handle)
        acceptance.wait_until(
            lambda: not driver.execute_script(
                "return document.querySelectorAll('[data-transstack-overlay], [data-transstack-region]').length"
            ),
            label="article restore cleanup",
        )
        checks = {
            "firstParagraphLatencyRecorded": isinstance(first_ms, (int, float)) and first_ms > 0,
            "initialRequestsRecorded": initial["requests"] > 0 and initial["duplicateSegmentIds"] == 0,
            "initialNoUnauthorizedText": all(text in expected for text in initial["texts"]),
            "restoreRemovesExtensionNodes": True,
        }
        return {
            "scenario": size,
            "iteration": iteration,
            "latencyOnly": True,
            "firstParagraphMs": round(float(first_ms), 1),
            "initial": {
                "requests": initial["requests"],
                "batches": initial["batches"],
                "successfulBatches": initial["successfulBatches"],
                "segments": initial["segments"],
                "characters": initial["characters"],
                "statistics": initial_state["stats"],
                "translatedParagraphs": initial_state["translatedParagraphs"],
            },
            "checks": checks,
            "passed": all(checks.values()),
        }

    mutation_before = article_snapshot(driver)
    mutation_batches_before = len(batch_entries(acceptance.trace()))
    if not mutation_before:
        raise AssertionError("Article toolbar disappeared before mutation check")
    stats_before = mutation_before["stats"]
    has_mutation_stats = "mutations" in stats_before
    driver.execute_script(
        """
        const article = document.querySelector("#stress-article");
        for (let index = 0; index < 500; index++) {
          const marker = document.createElement("i");
          marker.hidden = true;
          marker.dataset.stressMutation = String(index);
          article.append(marker);
        }
        """
    )
    driver.execute_script("window.scrollBy(0, 1); window.scrollBy(0, -1);")
    if has_mutation_stats:
        acceptance.wait_until(
            lambda: acceptance.article_stats(driver).get("mutations", 0) >= stats_before.get("mutations", 0) + 500,
            timeout=8,
            label="500 synthetic DOM mutations",
        )
    else:
        time.sleep(0.7)
    time.sleep(0.45)
    mutation_after = article_snapshot(driver)
    if not mutation_after:
        raise AssertionError("Article toolbar disappeared after mutation check")
    mutation_trace = acceptance.trace()
    mutation_summary = trace_summary(mutation_trace)
    mutation = {
        "rootQueriesDelta": mutation_after["stats"].get("rootQueries", 0) - stats_before.get("rootQueries", 0),
        "subtreeQueriesDelta": mutation_after["stats"].get("subtreeQueries", 0) - stats_before.get("subtreeQueries", 0),
        "flushesDelta": mutation_after["stats"].get("flushes", 0) - stats_before.get("flushes", 0),
        "mutationsDelta": mutation_after["stats"].get("mutations", 0) - stats_before.get("mutations", 0),
        "batchDelta": len(batch_entries(mutation_trace)) - mutation_batches_before,
        "overlayDelta": mutation_after["overlays"] - mutation_before["overlays"],
        "unauthorizedSegmentCount": sum(
            1 for text in mutation_summary["texts"] if text not in expected
        ),
    }

    session_cap = 160
    target_candidates = min(size + 1, session_cap)
    completion = translate_all_scrolled(
        driver,
        size,
        target_candidates,
        timeout=max(25.0, size * 0.3),
        session_cap=session_cap,
    )
    time.sleep(0.25)
    final_state = article_snapshot(driver)
    if not final_state:
        raise AssertionError("Article toolbar missing after full scroll")
    final_trace = acceptance.trace()
    final_summary = trace_summary(final_trace)
    final_texts = final_summary.pop("texts")
    final_summary.pop("ids")
    final = {
        **final_summary,
        "statistics": final_state["stats"],
        "translatedParagraphs": final_state["translatedParagraphs"],
        "translatedCandidates": final_state["translatedCandidates"],
        "counts": final_state["counts"],
        "sessionCapReached": bool(completion["sessionCapReached"]),
        "completeTextCoverage": sorted(final_texts) == sorted(expected),
        "processedTextsWithinExpected": all(text in expected for text in final_texts),
        "missingExpectedTexts": len([text for text in expected if final_texts.count(text) == 0]),
        "expectedButBeyondSessionCap": (
            len(expected) - final_state["translatedCandidates"]
            if completion["sessionCapReached"] else 0
        ),
        "duplicateRequestedTexts": len(final_texts) - len(set(final_texts)),
        "unauthorizedSegmentCount": sum(1 for text in final_texts if text not in expected),
    }

    before_restore_count = len(final_trace)
    driver.switch_to.window(popup_handle)
    acceptance.popup_message(driver, {"type": "restoreArticle"}, url)
    driver.switch_to.window(site_handle)
    acceptance.wait_until(
        lambda: not driver.execute_script(
            "return document.querySelectorAll('[data-transstack-overlay], [data-transstack-region]').length"
        ),
        label="article restore cleanup",
    )
    time.sleep(0.75)
    cleanup_state = article_snapshot(driver)
    cleanup_entries = acceptance.trace()
    cleanup = {
        "extensionNodes": int(driver.execute_script(
            "return document.querySelectorAll('[data-transstack-overlay], [data-transstack-region]').length"
        )),
        "toolbarPresent": cleanup_state is not None,
        "lateRequestCount": len(cleanup_entries) - before_restore_count,
        "lateOverlayCount": len(driver.find_elements(
            acceptance.By.CSS_SELECTOR, '[data-transstack-overlay="article-translation"]'
        )),
    }

    checks = {
        "firstParagraphLatencyRecorded": isinstance(first_ms, (int, float)) and first_ms > 0,
        "initialRequestsRecorded": initial["requests"] > 0 and initial["duplicateSegmentIds"] == 0,
        "initialNoUnauthorizedText": all(text in expected for text in initial["texts"]),
        "mutationNoRootRescan": mutation["rootQueriesDelta"] == 0,
        "mutationNoNewBatches": mutation["batchDelta"] == 0,
        "mutationNoNewOverlays": mutation["overlayDelta"] == 0,
        "mutationNoUnauthorizedText": mutation["unauthorizedSegmentCount"] == 0,
        "fullReachedExpectedSessionCoverage": (
            final["translatedCandidates"] == session_cap
            if final["sessionCapReached"]
            else final["translatedParagraphs"] == size and final["translatedCandidates"] == size + 1
        ),
        "fullDisplayedMatchesRequested": len(final_texts) == final["translatedCandidates"],
        "fullNoDuplicateSegmentIds": final["duplicateSegmentIds"] == 0,
        "fullNoDuplicateRequestIds": final["duplicateRequestIds"] == 0,
        "fullNoDuplicateTexts": final["duplicateRequestedTexts"] == 0,
        "fullExactTextCoverage": (
            final["processedTextsWithinExpected"]
            if final["sessionCapReached"] else final["completeTextCoverage"]
        ),
        "fullNoUnauthorizedText": final["unauthorizedSegmentCount"] == 0,
        "restoreRemovesExtensionNodes": cleanup["extensionNodes"] == 0 and not cleanup["toolbarPresent"],
        "restoreNoLateRequestsOrOverlays": cleanup["lateRequestCount"] == 0 and cleanup["lateOverlayCount"] == 0,
    }
    return {
        "scenario": size,
        "iteration": iteration,
        "firstParagraphMs": round(float(first_ms), 1),
        "initial": {
            "requests": initial["requests"],
            "batches": initial["batches"],
            "successfulBatches": initial["successfulBatches"],
            "segments": initial["segments"],
            "characters": initial["characters"],
            "statistics": initial_state["stats"],
            "translatedParagraphs": initial_state["translatedParagraphs"],
        },
        "mutation500": mutation,
        "completion": completion,
        "full": final,
        "cleanup": cleanup,
        "checks": checks,
        "passed": all(checks.values()),
    }


def median_metric(runs: list[dict[str, Any]], read: Any) -> float:
    return round(float(statistics.median(read(run) for run in runs)), 1)


def summarize_runs(runs: list[dict[str, Any]]) -> dict[str, Any]:
    first = [run["firstParagraphMs"] for run in runs]
    summary = {
        "runs": len(runs),
        "firstParagraphMs": {
            "min": min(first),
            "median": round(float(statistics.median(first)), 1),
            "max": max(first),
        },
        "initialRequests": median_metric(runs, lambda run: run["initial"]["requests"]),
        "initialCharacters": median_metric(runs, lambda run: run["initial"]["characters"]),
        "initialRootQueries": median_metric(runs, lambda run: run["initial"]["statistics"].get("rootQueries", 0)),
        "initialSubtreeQueries": median_metric(
            runs, lambda run: run["initial"]["statistics"].get("subtreeQueries", 0)
        ),
        "allPassed": all(run["passed"] for run in runs),
    }
    if any("full" not in run for run in runs):
        summary.update({
            "finalRequests": None,
            "finalBatches": None,
            "finalCharacters": None,
            "finalRootQueries": None,
            "finalSubtreeQueries": None,
            "finalFlushes": None,
            "finalMutations": None,
        })
        return summary
    summary.update({
        "finalRequests": median_metric(runs, lambda run: run["full"]["requests"]),
        "finalBatches": median_metric(runs, lambda run: run["full"]["batches"]),
        "finalCharacters": median_metric(runs, lambda run: run["full"]["characters"]),
        "finalRootQueries": median_metric(runs, lambda run: run["full"]["statistics"].get("rootQueries", 0)),
        "finalSubtreeQueries": median_metric(
            runs, lambda run: run["full"]["statistics"].get("subtreeQueries", 0)
        ),
        "finalFlushes": median_metric(runs, lambda run: run["full"]["statistics"].get("flushes", 0)),
        "finalMutations": median_metric(runs, lambda run: run["full"]["statistics"].get("mutations", 0)),
    })
    return summary


def package_info(browser: str) -> dict[str, str]:
    store = {
        "chrome": "chrome-web-store",
        "edge": "microsoft-edge",
        "firefox": "firefox-amo",
    }[browser]
    suffix = "-dev" if acceptance.CHANNEL == "dev" else ""
    package = (
        acceptance.BUILD_ROOT
        / "candidates"
        / store
        / f"transstack-{acceptance.EXTENSION_VERSION}-{store}{suffix}.zip"
    )
    return {
        "package": str(package.relative_to(acceptance.ROOT)).replace("\\", "/")
        if package.is_relative_to(acceptance.ROOT) else str(package),
        "packageSha256": hashlib.sha256(package.read_bytes()).hexdigest(),
    }


def prepare_preview_quota(
    origin: str, request_limit: int = 100_000, character_limit: int = 100_000_000
) -> dict[str, Any]:
    jar = http.cookiejar.CookieJar()
    handlers: list[Any] = [urllib.request.HTTPCookieProcessor(jar)]
    if origin.startswith("https://"):
        handlers.append(urllib.request.HTTPSHandler(context=acceptance.SSL_CONTEXT))
    opener = urllib.request.build_opener(*handlers)

    def call(path: str, method: str = "GET", body: Any = None) -> tuple[int, Any]:
        data = None if body is None else json.dumps(body).encode("utf-8")
        request = urllib.request.Request(
            origin + path,
            data=data,
            method=method,
            headers={"Content-Type": "application/json", "Origin": origin},
        )
        with opener.open(request, timeout=10) as response:
            raw = response.read()
            return response.status, json.loads(raw) if raw else None

    login_status, identity = call(
        "/api/auth/login",
        "POST",
        {"username": "admin", "password": "password"},
    )
    if login_status != 200 or identity.get("role") != "admin":
        raise AssertionError(f"Preview admin login failed: {login_status} {identity!r}")
    settings_status, settings = call("/api/admin/settings")
    if settings_status != 200:
        raise AssertionError(f"Preview settings read failed: {settings_status} {settings!r}")
    before = {
        "requestLimit": settings.get("requestLimit"),
        "charLimit": settings.get("charLimit"),
    }
    updated = {
        **settings,
        "requestLimit": max(int(settings.get("requestLimit", 0)), request_limit),
        "charLimit": max(int(settings.get("charLimit", 0)), character_limit),
    }
    patch_status, saved = call("/api/admin/settings", "PATCH", updated)
    if patch_status != 200:
        raise AssertionError(f"Preview quota setup failed: {patch_status} {saved!r}")
    return {
        "before": before,
        "duringTest": {
            "requestLimit": saved.get("requestLimit"),
            "charLimit": saved.get("charLimit"),
        },
    }


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--browser", choices=["chrome", "edge", "firefox"], default="chrome")
    parser.add_argument("--channel", choices=["dev", "production"], default="dev")
    parser.add_argument("--origin")
    parser.add_argument("--artifacts", type=Path)
    parser.add_argument("--report", type=Path)
    parser.add_argument("--runs", type=int, default=5)
    parser.add_argument("--sizes", default="10,50,200")
    parser.add_argument("--build-root", type=Path)
    parser.add_argument("--label", default="candidate")
    parser.add_argument("--baseline-report", type=Path)
    parser.add_argument("--latency-only", action="store_true")
    args = parser.parse_args()
    acceptance.configure(args)
    if args.build_root:
        acceptance.BUILD_ROOT = args.build_root.resolve()
    sizes = [int(value) for value in args.sizes.split(",") if value.strip()]
    report_path = args.report or (
        acceptance.ARTIFACTS / f"performance-{args.browser}-{acceptance.CHANNEL}-{args.label}.json"
    )
    started = time.time()
    driver = None
    result: dict[str, Any]
    preview_quota: dict[str, Any] | None = None
    try:
        acceptance.assign_chromium_shortcut = lambda *args, **kwargs: None
        acceptance.assign_edge_shortcut = lambda *args, **kwargs: None
        preview_quota = prepare_preview_quota(acceptance.ORIGIN)
        driver, base, launch_mode = acceptance.launch(args.browser)
        options_handle = driver.current_window_handle
        acceptance.open_options(driver, base, args.browser)
        site_handle = acceptance.pair(driver, options_handle)
        popup_handle = acceptance.open_popup(driver, base)
        acceptance.clear_trace()
        by_size: dict[str, list[dict[str, Any]]] = {str(size): [] for size in sizes}
        for iteration in range(1, args.runs + 1):
            for size in sizes:
                run = measure_run(
                    driver, site_handle, popup_handle, size, iteration, args.latency_only
                )
                by_size[str(size)].append(run)
                print(
                    f"{args.label} {args.browser} {size} run {iteration}/{args.runs}: "
                    f"first={run['firstParagraphMs']}ms, "
                    f"finalBatches={run['full']['batches'] if 'full' in run else 'n/a'}, "
                    f"passed={run['passed']}",
                    flush=True,
                )
        scenarios = {
            size: {
                "summary": summarize_runs(runs),
                "runs": runs,
            }
            for size, runs in by_size.items()
        }
        passed = all(scenario["summary"]["allPassed"] for scenario in scenarios.values())
        baseline_comparison: dict[str, Any] | None = None
        if args.baseline_report:
            baseline = json.loads(args.baseline_report.read_text(encoding="utf-8"))
            comparisons = {}
            for size, scenario in scenarios.items():
                current_median = scenario["summary"]["firstParagraphMs"]["median"]
                baseline_median = baseline["scenarios"][size]["summary"]["firstParagraphMs"]["median"]
                degradation = round((current_median - baseline_median) / baseline_median * 100, 1)
                within = degradation <= 10.0
                comparisons[size] = {
                    "baselineMedianMs": baseline_median,
                    "candidateMedianMs": current_median,
                    "changePercent": degradation,
                    "withinTenPercent": within,
                }
                passed = passed and within
            baseline_comparison = {
                "baselineLabel": baseline.get("label"),
                "baselinePackageSha256": baseline.get("packageSha256"),
                "scenarios": comparisons,
                "withinTenPercent": all(item["withinTenPercent"] for item in comparisons.values()),
            }
        result = {
            "schemaVersion": 1,
            "label": args.label,
            "browser": args.browser,
            "browserVersion": driver.capabilities.get("browserVersion"),
            "channel": acceptance.CHANNEL,
            "origin": acceptance.ORIGIN,
            "launchMode": launch_mode,
            "extensionVersion": acceptance.EXTENSION_VERSION,
            "backend": "TransStack preview fixture, isolated in-memory SQLite and mock model, fixed 100ms upstream delay",
            "previewQuota": preview_quota,
            "realProviderVerified": False,
            "signed": False,
            "syntheticOnly": True,
            "runsPerScenario": args.runs,
            **package_info(args.browser),
            "scenarios": scenarios,
            "baselineComparison": baseline_comparison,
            "passed": passed,
            "seconds": round(time.time() - started, 1),
        }
    except Exception as error:
        result = {
            "schemaVersion": 1,
            "label": args.label,
            "browser": args.browser,
            "channel": acceptance.CHANNEL,
            "origin": acceptance.ORIGIN,
            "previewQuota": preview_quota,
            "passed": False,
            "error": f"{type(error).__name__}: {error}",
            "traceback": traceback.format_exc(),
            "seconds": round(time.time() - started, 1),
        }
    finally:
        if driver:
            driver.quit()
    report_path.parent.mkdir(parents=True, exist_ok=True)
    report_path.write_text(json.dumps(result, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(json.dumps(result, ensure_ascii=False, indent=2), flush=True)
    if not result["passed"]:
        raise SystemExit(1)


if __name__ == "__main__":
    main()
