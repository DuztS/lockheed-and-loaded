// Shared navigation, API transport and an UNTRUSTED sessionStorage display copy.
// The backend must validate runs, prevent duplicate answers and award every real score.
"use strict";

window.CoreSense = (() => {
    const config = document.body.dataset;
    const storageKey = "coresense.frontend.v1";
    let operationVersion = 0;
    const isText = (value) => typeof value === "string" && value.trim().length > 0;

    function normaliseScenario(raw) {
        if (!raw || !isText(raw.id ?? raw.scenario_id) || !isText(raw.title)
            || !isText(raw.message) || !Array.isArray(raw.choices) || raw.choices.length !== 3) {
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
            introduction: isText(raw.introduction) ? raw.introduction
                : "It is your first week at work. You receive this email from someone displaying the name IT Support.",
            sender_name: isText(raw.sender_name) ? raw.sender_name : "IT Support",
            sender_email: isText(raw.sender_email) ? raw.sender_email : "helpdesk@workplace-alert.example",
            verification_link: isText(raw.verification_link) ? raw.verification_link
                : "https://verify.workplace-alert.example/account"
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
            state.run.scenario = normaliseScenario(state.run.scenario);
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
            || !state.run.scenario.choices.some((choice) => choice.id === result.option_id)) {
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
                throw new Error(`${detail || fallback} (HTTP ${response.status})`);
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

    async function startRun() {
        // Clear the old display copy BEFORE requesting a new run, including on failure.
        clearState();
        const version = operationVersion;
        let response;
        if (config.mode === "demo") {
            response = {
                run_id: `demo-${crypto.randomUUID()}`,
                scenario: await requestJSON(config.demoScenario)
            };
        } else {
            response = await requestJSON(config.startApi, { method: "POST" });
        }
        if (version !== operationVersion) {
            throw new Error("This attempt was cancelled.");
        }
        if (!response || !isText(response.run_id)) {
            throw new Error("The server did not provide a valid run. Return to start and try again.");
        }
        saveState({
            mode: config.mode,
            run: { run_id: response.run_id, scenario: normaliseScenario(response.scenario) },
            result: null
        });
    }

    async function submitChoice(optionId) {
        const state = readState();
        if (!state || state.result || !state.run.scenario.choices.some((choice) => choice.id === optionId)) {
            throw new Error("This run is unavailable or already answered. Return to start.");
        }
        let feedback;
        if (config.mode === "demo") {
            // The separate DEMO result file is fetched only after confirmation.
            const examples = await requestJSON(config.demoFeedback);
            feedback = examples[optionId];
        } else {
            feedback = await requestJSON(config.answerApi, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                // Never submit a score, outcome or client-side assessment.
                body: JSON.stringify({
                    run_id: state.run.run_id,
                    scenario_id: state.run.scenario.id,
                    option_id: optionId
                })
            });
        }
        if (readState()?.run.run_id !== state.run.run_id) {
            throw new Error("This attempt was cancelled. Return to start.");
        }
        if (!validFeedback(feedback)) {
            const error = new Error("The answer response is incomplete. Start a fresh run; no result can be displayed.");
            error.accepted = true;
            throw error;
        }
        state.result = {
            run_id: state.run.run_id,
            scenario_id: state.run.scenario.id,
            option_id: optionId,
            feedback
        };
        try {
            saveState(state);
        } catch (error) {
            error.accepted = true;
            throw error;
        }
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

    // Reuse the existing native dialog and Leave state on every page.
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
            "Acknowledge the simulation, read the email, select one response and confirm. Review the feedback, then finish the session. Use Tab to move between controls, Space to select and arrow keys to change radio choices. Escape closes this dialog. Never enter real credentials.");
    });
    document.querySelectorAll("[data-leave], #header-leave-button, #leave-game-button").forEach((button) => {
        button.setAttribute("aria-haspopup", "dialog");
        button.setAttribute("aria-controls", "information-dialog");
        button.addEventListener("click", () => openDialog(button, "Leave this session?",
            "Leaving clears this browser's current attempt and feedback display. You can return to the start screen afterwards.", true));
    });
    dialog.addEventListener("keydown", (event) => {
        if (event.key !== "Tab") return;
        const buttons = confirmLeaveButton.hidden ? [closeButton] : [closeButton, confirmLeaveButton];
        const index = buttons.indexOf(document.activeElement);
        event.preventDefault();
        buttons[(index + (event.shiftKey ? -1 : 1) + buttons.length) % buttons.length].focus();
    });
    dialog.addEventListener("close", () => {
        if (dialog.returnValue === "leave") {
            try { clearState(); } catch { /* The visible Leave state still prevents continuing this page. */ }
            document.getElementById("page-content").hidden = true;
            document.getElementById("left-session-screen").hidden = false;
            document.getElementById("header-leave-button").disabled = true;
            focus("left-session-title");
        } else {
            opener?.focus();
        }
    });
    document.getElementById("return-to-start-button").addEventListener("click", () => navigate(config.startUrl));
    document.querySelectorAll("[data-return-to-start]").forEach((link) => {
        link.addEventListener("click", () => {
            try { clearState(); } catch { /* Starting again will report blocked storage. */ }
        });
    });
    // Revalidate pages restored from browser history instead of showing stale results.
    window.addEventListener("pageshow", (event) => {
        if (event.persisted) window.location.reload();
    });

    return { config, readState, getResult, startRun, submitChoice, showMissing, focus, navigate };
})();
