// Shared navigation and API transport. Connected sessions retain only their run ID.
// Demo mode keeps its labelled sample data in sessionStorage.
"use strict";

window.CoreSense = (() => {
    const config = document.body.dataset;
    const storageKey = "coresense.frontend.v1";
    let operationVersion = 0;
    const isText = (value) => typeof value === "string" && value.trim().length > 0;

    function normaliseScenario(raw) {
        if (!raw || !isText(raw.id ?? raw.scenario_id) || !isText(raw.title)
            || !isText(raw.message) || !Array.isArray(raw.choices) || ![3, 4].includes(raw.choices.length)) {
            throw new Error("The scenario response is incomplete. Return to start and try again.");
        }
        if (raw.choices.some((choice) => !choice || typeof choice !== "object")) {
            throw new Error("The scenario choices are invalid. Return to start and try again.");
        }
        const choices = raw.choices.map((choice) => ({
            id: choice.id ?? choice.option_id,
            text: choice.text ?? choice.label
        }));
        if (choices.some((choice) => !isText(choice.id) || !isText(choice.text))
            || new Set(choices.map((choice) => choice.id)).size !== choices.length) {
            throw new Error("The scenario choices are invalid. Return to start and try again.");
        }
        // Copy public fields only; answer outcomes and scores never belong in a scenario.
        return {
            id: raw.id ?? raw.scenario_id,
            title: raw.title,
            message: raw.message,
            choices,
            channel: raw.channel ?? "email",
            report_available: raw.report_available === true,
            introduction: raw.introduction ?? "",
            sender_name: raw.sender_name ?? "",
            sender_email: raw.sender_email ?? "",
            verification_link: raw.verification_link ?? "",
            email_message: raw.email_message ?? raw.message,
            caller_id: raw.caller_id ?? "",
            file_name: raw.file_name ?? "",
            prompt_title: raw.prompt_title ?? "",
            link_label: raw.link_label ?? ""
        };
    }

    function validFeedback(feedback) {
        return feedback && ["safe", "risky", "harmful"].includes(feedback.outcome)
            && isText(feedback.consequence) && isText(feedback.next_time)
            && Array.isArray(feedback.warning_signs) && feedback.warning_signs.length === 3
            && feedback.warning_signs.every(isText)
            && Number.isFinite(feedback.score) && feedback.score >= 0 && feedback.score <= 10;
    }

    function readState() {
        try {
            const state = JSON.parse(sessionStorage.getItem(storageKey));
            if (!state || state.mode !== config.mode || !isText(state.run?.run_id)) {
                return null;
            }
            if (config.mode === "demo") state.run.scenario = normaliseScenario(state.run.scenario);
            return state;
        } catch {
            return null;
        }
    }

    function saveState(state) {
        try {
            sessionStorage.setItem(storageKey, JSON.stringify(state));
        } catch {
            throw new Error("This browser could not retain the session. Allow session storage and return to start.");
        }
    }

    function clearState() {
        operationVersion += 1;
        try {
            sessionStorage.removeItem(storageKey);
        } catch {
            throw new Error("The previous session could not be cleared. Allow session storage before starting again.");
        }
    }

    function getResult(state = readState()) {
        const result = state?.result;
        if (!result || !validFeedback(result.feedback)
            || result.run_id !== state.run.run_id || result.scenario_id !== state.run.scenario.id
            || !state.run.scenario?.choices.some((choice) => choice.id === result.option_id)) {
            return null;
        }
        return result.feedback;
    }

    async function requestJSON(url, options = {}) {
        const controller = new AbortController();
        const timeout = window.setTimeout(() => controller.abort(), 12000);
        try {
            const response = await fetch(url, { ...options, signal: controller.signal, cache: "no-store" });
            if (!response.ok) {
                let detail = "";
                try {
                    const body = await response.json();
                    detail = isText(body.error) ? body.error : isText(body.message) ? body.message : "";
                } catch { /* Error pages may be HTML; never insert them into the page. */ }
                const fallback = response.status === 404 && config.mode !== "demo"
                    ? "The game API is not available. Return to start to use the labelled demo preview."
                    : "The request was not accepted. Try again or return to start.";
                const error = new Error(`${detail || fallback} (HTTP ${response.status})`);
                error.status = response.status;
                throw error;
            }
            try {
                return await response.json();
            } catch {
                const error = new Error("The server returned unreadable data. Return to start before trying again.");
                error.accepted = true;
                throw error;
            }
        } catch (error) {
            if (error.name === "AbortError") {
                throw new Error("The request timed out. It may have reached the server. Retry or return to start.");
            }
            if (error instanceof TypeError) {
                throw new Error("The game server could not be reached. Check the connection and try again.");
            }
            throw error;
        } finally {
            window.clearTimeout(timeout);
        }
    }

    function runAction(url, body) {
        return requestJSON(url, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(body)
        });
    }

    function abandonRun() {
        const runId = readState()?.run.run_id;
        clearState();
        if (runId && config.mode !== "demo") {
            fetch(config.leaveApi, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ run_id: runId }),
                keepalive: true
            }).catch(() => { /* Unreachable sessions expire on the server. */ });
        }
    }

    async function startRun() {
        abandonRun();
        const version = operationVersion;
        const response = config.mode === "demo" ? {
            run_id: `demo-${crypto.randomUUID()}`,
            scenario: await requestJSON(config.demoScenario)
        } : await requestJSON(config.startApi, { method: "POST" });
        if (version !== operationVersion) throw new Error("This attempt was cancelled.");
        if (!isText(response?.run_id)) throw new Error("The server did not provide a valid run.");

        const run = { run_id: response.run_id };
        if (config.mode === "demo") {
            run.scenario = normaliseScenario(response.scenario);
            // Demo choices use stable IDs too, with a new display permutation per run.
            const choices = run.scenario.choices;
            for (let i = choices.length - 1; i > 0; i--) {
                const j = Math.floor(Math.random() * (i + 1));
                [choices[i], choices[j]] = [choices[j], choices[i]];
            }
        }
        saveState({ mode: config.mode, run, result: null });
    }

    function runStillOpen(runId) {
        return readState()?.run.run_id === runId;
    }

    async function loadRun() {
        const state = readState();
        if (!state) return null;
        if (config.mode === "demo") {
            const result = getResult(state);
            const scenario = state.run.scenario;
            return {
                ...state.run, result, position: 1, total: 1, complete: Boolean(result),
                progress: { earned: result?.score ?? 0, possible: 10, completed: result ? 1 : 0 },
                overview: [{ id: scenario.id, title: scenario.title, channel: scenario.channel, result }],
                summary: result ? {
                    score: result.score, maximum: 10,
                    results: [{ ...result, title: scenario.title }]
                } : null
            };
        }
        try {
            const view = await runAction(config.runApi, { run_id: state.run.run_id });
            if (!runStillOpen(state.run.run_id)) return null;
            return { ...view, scenario: normaliseScenario(view.scenario) };
        } catch (error) {
            if (document.getElementById("missing-result-message")) {
                document.getElementById("missing-result-message").textContent = error.message;
            }
            return null;
        }
    }

    async function submitChoice(run, optionId) {
        if (!runStillOpen(run.run_id) || run.result || !run.scenario.choices.some((choice) => choice.id === optionId)) {
            throw new Error("This run is unavailable or already answered. Return to start.");
        }
        const demo = config.mode === "demo";
        const feedback = demo
            ? (await requestJSON(config.demoFeedback))[optionId]
            : await runAction(config.answerApi, {
                run_id: run.run_id, scenario_id: run.scenario.id, option_id: optionId
            });
        if (!runStillOpen(run.run_id)) throw new Error("This attempt was cancelled.");
        if (!validFeedback(feedback)) {
            const error = new Error("The answer response is incomplete. Reload this page to check your run.");
            error.accepted = true;
            throw error;
        }
        if (demo) {
            const state = readState();
            state.result = { run_id: run.run_id, scenario_id: run.scenario.id, option_id: optionId, feedback };
            saveState(state);
        }
    }

    async function advanceRun(run) {
        const view = await runAction(config.nextApi, {
            run_id: run.run_id, scenario_id: run.scenario.id
        });
        if (runStillOpen(run.run_id)) navigate(view.complete ? config.completionUrl : config.scenarioUrl);
    }

    async function selectScenario(run, scenarioId) {
        const view = config.mode === "demo" ? run : await runAction(config.selectApi, {
            run_id: run.run_id, scenario_id: scenarioId
        });
        if (runStillOpen(run.run_id)) navigate(view.result ? config.feedbackUrl : config.scenarioUrl);
    }

    async function reportConcern(run) {
        const response = await runAction(config.reportApi, {
            run_id: run.run_id, scenario_id: run.scenario.id
        });
        return runStillOpen(run.run_id) ? response.message : "";
    }

    const channelLabels = {
        email: "Email", call: "Phone call", document: "Shared document",
        authenticator: "Sign-in prompt", chat: "Workplace chat", request: "Workplace request"
    };

    const outcomes = {
        safe: { label: "Safe", icon: "✓" },
        risky: { label: "Risky", icon: "!" },
        harmful: { label: "Harmful", icon: "×" }
    };

    function renderRunTotals(run) {
        const { earned, possible, completed } = run.progress;
        document.getElementById("run-score").textContent = `${earned} / ${possible}`;
        document.getElementById("overview-progress-label").textContent = `${completed} of ${run.total} completed`;
    }

    function renderProgress(run) {
        document.getElementById("round-position").textContent = `Scenario ${run.position} of ${run.total}`;
        const bar = document.getElementById("round-progress");
        bar.max = run.total;
        bar.value = run.progress.completed;
        renderRunTotals(run);
    }

    function focus(id) {
        document.getElementById(id)?.focus();
    }

    function showMissing() {
        document.getElementById("missing-result").hidden = false;
        focus("missing-result-title");
    }

    function navigate(url) {
        window.location.assign(url);
    }

    // Reuse the existing native dialog on every page.
    const dialog = document.getElementById("information-dialog");
    const closeButton = document.getElementById("dialog-close-button");
    const confirmLeaveButton = document.getElementById("dialog-leave-button");
    let opener = null;
    function openDialog(trigger, title, description, leaving = false) {
        opener = trigger;
        document.getElementById("dialog-title").textContent = title;
        document.getElementById("dialog-description").textContent = description;
        closeButton.textContent = leaving ? "Stay on this page" : "Close";
        confirmLeaveButton.hidden = !leaving;
        dialog.returnValue = "";
        dialog.showModal();
        closeButton.focus();
    }

    document.getElementById("about-game-button").addEventListener("click", (event) => {
        openDialog(event.currentTarget, "About CoreSense",
            "CoreSense helps graduates practise recognising cybersecurity risks in their first job. All messages are fictional. Demo mode uses labelled sample results; API mode displays responses accepted by the game server.");
    });
    document.getElementById("help-button").addEventListener("click", (event) => {
        openDialog(event.currentTarget, "Help with CoreSense",
            "Acknowledge the simulation, then play the challenges in order or choose one from the overview. Confirm one response per challenge. You can reopen completed challenges to review your feedback. Use Tab to move between controls, Space or Enter to activate buttons, and arrow keys to move between challenges or radio choices. Never enter real credentials.");
    });
    const leaveButton = document.getElementById("header-leave-button");
    leaveButton?.addEventListener("click", () => openDialog(leaveButton, "Leave this session?",
        "Leaving clears this browser's current attempt and feedback display. You will return directly to the start screen.", true));
    dialog.addEventListener("keydown", (event) => {
        if (event.key !== "Tab") return;
        const buttons = confirmLeaveButton.hidden ? [closeButton] : [closeButton, confirmLeaveButton];
        const index = buttons.indexOf(document.activeElement);
        event.preventDefault();
        buttons[(index + (event.shiftKey ? -1 : 1) + buttons.length) % buttons.length].focus();
    });
    dialog.addEventListener("close", () => {
        if (dialog.returnValue === "leave") {
            try { abandonRun(); } catch { /* Starting again will report blocked storage. */ }
            navigate(config.startUrl);
        } else {
            opener?.focus();
        }
    });
    document.querySelectorAll("[data-return-to-start]").forEach((link) => {
        link.addEventListener("click", () => {
            try { abandonRun(); } catch { /* Starting again will report blocked storage. */ }
        });
    });
    // Revalidate pages restored from browser history instead of showing stale results.
    window.addEventListener("pageshow", (event) => {
        if (event.persisted) window.location.reload();
    });

    return { config, startRun, loadRun, runStillOpen, submitChoice, advanceRun, selectScenario, reportConcern,
        showMissing, focus, navigate, channelLabels, outcomes, renderRunTotals, renderProgress };
})();
