// Start and scenario controllers. Shared transport/state/dialogs live in shared.js.
"use strict";

(() => {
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
                game.navigate(game.config.scenarioUrl);
            } catch (error) {
                status.textContent = error.message;
                game.focus("start-status");
                starting = false;
                updateStart();
            }
        });
        return;
    }

    const state = game.readState();
    if (!state) {
        game.showMissing();
        return;
    }
    if (state.result) {
        if (game.getResult(state)) {
            document.getElementById("already-answered").hidden = false;
            game.focus("already-answered-title");
        } else {
            game.showMissing();
        }
        return;
    }

    const scenario = state.run.scenario;
    document.getElementById("scenario-title").textContent = scenario.title;
    document.getElementById("scenario-introduction").textContent = scenario.introduction;
    document.getElementById("email-sender").textContent = scenario.sender_name;
    document.getElementById("email-address").textContent = `<${scenario.sender_email}>`;
    document.getElementById("email-subject").textContent = scenario.title;
    document.getElementById("email-message").textContent = scenario.message;
    document.getElementById("email-verification-link").textContent = scenario.verification_link;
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
        text.textContent = `${choice.id}. ${choice.text}`;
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
            await game.submitChoice(selected().value);
            accepted = true;
            game.navigate(game.config.feedbackUrl);
        } catch (error) {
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
