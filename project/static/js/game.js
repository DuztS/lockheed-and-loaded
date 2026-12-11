// Start and scenario controllers. Shared transport/state/dialogs live in shared.js.
"use strict";

(async () => {
    const game = window.CoreSense;
    if (game.config.page === "start") {
        const checkbox = document.getElementById("simulation-acknowledgement");
        const button = document.getElementById("start-game-button");
        const hint = document.getElementById("start-button-hint");
        const status = document.getElementById("start-status");
        let starting = false;
        function updateStart() {
            button.disabled = starting || !checkbox.checked;
            hint.textContent = checkbox.checked ? "You can now select Start the game."
                : "Check the acknowledgement box to enable Start the game.";
        }
        checkbox.checked = false;
        updateStart();
        checkbox.addEventListener("change", updateStart);
        button.addEventListener("click", async () => {
            if (starting || !checkbox.checked) return;
            starting = true;
            updateStart();
            status.textContent = "Starting your session…";
            try {
                await game.startRun();
                game.navigate(game.config.overviewUrl);
            } catch (error) {
                status.textContent = error.message;
                game.focus("start-status");
                starting = false;
                updateStart();
            }
        });
        return;
    }

    const run = await game.loadRun();
    if (!run) {
        if (!document.getElementById("page-content").hidden) game.showMissing();
        return;
    }

    function showAlreadyAnswered() {
        document.getElementById("scenario-screen").hidden = true;
        document.getElementById("already-answered").hidden = false;
        game.focus("already-answered-title");
        const review = document.getElementById("review-recorded-choice");
        const reviewStatus = document.getElementById("review-status");
        review.addEventListener("click", async () => {
            if (review.disabled) return;
            review.disabled = true;
            reviewStatus.textContent = "Opening your feedback…";
            try {
                await game.selectScenario(run, run.scenario.id);
            } catch (error) {
                reviewStatus.textContent = error.message;
                review.disabled = false;
            }
        });
    }

    if (run.result) {
        showAlreadyAnswered();
        return;
    }

    const scenario = run.scenario;
    game.renderProgress(run);
    const setText = (id, value) => { document.getElementById(id).textContent = value; };
    setText("round-channel", game.channelLabels[scenario.channel] ?? "Workplace situation");
    setText("scenario-title", scenario.title);
    setText("scenario-introduction", scenario.introduction);
    if (scenario.channel === "email") {
        setText("email-sender", scenario.sender_name);
        setText("email-address", scenario.sender_email ? `<${scenario.sender_email}>` : "");
        setText("email-subject", scenario.title);
        setText("email-message", scenario.email_message);
        setText("email-verification-link", scenario.verification_link);
        document.getElementById("email-link").hidden = !scenario.verification_link;
        document.getElementById("email-card").hidden = false;
    } else {
        const labels = {
            call: "Incoming call", document: "Shared file preview",
            authenticator: "Phone notification", chat: "Workplace message",
            request: "Workplace request"
        };
        setText("mock-channel", labels[scenario.channel] ?? "Simulated situation");
        setText("mock-title", scenario.file_name || scenario.prompt_title || scenario.sender_name || scenario.title);
        setText("mock-details", [scenario.caller_id, scenario.sender_email || (
            scenario.file_name ? scenario.sender_name : ""
        )].filter(Boolean).join(" · "));
        setText("mock-message", scenario.message);
        setText("mock-link-label", scenario.link_label || "Link shown for training");
        setText("mock-link-text", scenario.verification_link);
        document.getElementById("mock-link").hidden = !scenario.verification_link;
        const mock = document.getElementById("mock-card");
        mock.dataset.channel = scenario.channel;
        mock.hidden = false;
    }

    const report = document.getElementById("report-concern-button");
    const reportPanel = document.getElementById("report-panel");
    const issueForm = document.getElementById("issue-report-form");
    const description = document.getElementById("issue-description");
    const submitIssue = document.getElementById("submit-issue-button");
    const issueConfirmation = document.getElementById("issue-confirmation");
    const count = document.getElementById("issue-count");
    const page = `Scenario ${run.position} of ${run.total}: ${scenario.title} (${game.config.scenarioUrl})`;
    const limit = description.maxLength;
    setText("issue-page", `Page: ${page}`);

    report.hidden = !scenario.report_available || game.config.mode === "demo";
    report.addEventListener("click", () => {
        reportPanel.hidden = !reportPanel.hidden;
        report.setAttribute("aria-expanded", String(!reportPanel.hidden));
        if (!reportPanel.hidden) description.focus();
    });

    function updateIssueForm() {
        count.textContent = `${description.value.length} / ${limit} characters`;
        submitIssue.disabled = !description.value.trim() || description.value.length > limit;
    }

    description.addEventListener("input", () => {
        issueConfirmation.textContent = "";
        updateIssueForm();
    });
    issueForm.addEventListener("submit", (event) => {
        event.preventDefault();
        updateIssueForm();
        if (submitIssue.disabled) return;

        issueForm.reset();
        updateIssueForm();
        issueConfirmation.textContent = "Thanks for your report.";
    });

    const options = document.getElementById("choice-options");
    scenario.choices.forEach((choice, index) => {
        const label = document.createElement("label");
        label.className = "scenario-choice";
        const input = document.createElement("input");
        input.type = "radio";
        input.name = "option_id";
        input.id = `choice-${index}`;
        input.value = choice.id;
        input.required = true;
        label.htmlFor = input.id;
        const text = document.createElement("span");
        text.textContent = `${String.fromCharCode(65 + index)}. ${choice.text}`;
        label.append(input, text);
        options.append(label);
    });
    const form = document.getElementById("scenario-choice-form");
    const fieldset = document.getElementById("scenario-choices");
    const button = document.getElementById("confirm-choice-button");
    const status = document.getElementById("choice-status");
    const hint = document.getElementById("choice-hint");
    let submitting = false;
    let accepted = false;
    const selected = () => form.querySelector('input[name="option_id"]:checked');
    form.reset();
    fieldset.addEventListener("change", () => {
        button.disabled = submitting || accepted || !selected();
    });
    form.addEventListener("submit", async (event) => {
        event.preventDefault();
        if (submitting || accepted || !selected()) return;
        submitting = true;
        fieldset.disabled = true;
        button.disabled = true;
        button.textContent = "Submitting…";
        status.textContent = "Submitting your choice. Please wait…";
        try {
            await game.submitChoice(run, selected().value);
            accepted = true;
            game.navigate(game.config.feedbackUrl);
        } catch (error) {
            if (error.status === 409) {
                accepted = true;
                if (game.runStillOpen(run.run_id)) showAlreadyAnswered();
                return;
            }
            accepted = Boolean(error.accepted);
            status.textContent = error.message;
            submitting = false;
            fieldset.disabled = accepted;
            button.disabled = accepted || !selected();
            button.textContent = accepted ? "Choice locked" : "Retry confirmation";
            hint.textContent = accepted ? "Return to start before attempting another answer."
                : "Your choice has not been displayed as accepted. You can retry or leave this session.";
            game.focus("choice-status");
        }
    });
    document.getElementById("scenario-screen").hidden = false;
    game.focus("scenario-title");
})();
