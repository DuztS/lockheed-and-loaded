// Frontend prototype: start screen and one temporary local scenario.
// No API requests, outcome rules or scoring. The temporary content is in index.html.
"use strict";

(() => {
    const startScreen = document.getElementById("start-screen");
    const startTitle = document.getElementById("start-title");
    const acknowledgement = document.getElementById("simulation-acknowledgement");
    const startButton = document.getElementById("start-game-button");
    const startHint = document.getElementById("start-button-hint");
    const scenarioScreen = document.getElementById("scenario-screen");
    const scenarioTitle = document.getElementById("scenario-title");
    const choiceForm = document.getElementById("scenario-choice-form");
    const choiceFieldset = document.getElementById("scenario-choices");
    const confirmChoiceButton = document.getElementById("confirm-choice-button");
    const choiceHint = document.getElementById("choice-hint");
    const choiceStatus = document.getElementById("choice-status");
    const scenarioLeaveButton = document.getElementById("scenario-leave-button");
    const headerLeaveButton = document.getElementById("header-leave-button");
    const leaveButton = document.getElementById("leave-game-button");
    const leftScreen = document.getElementById("left-session-screen");
    const leftTitle = document.getElementById("left-session-title");
    const returnButton = document.getElementById("return-to-start-button");
    const dialog = document.getElementById("information-dialog");
    const dialogTitle = document.getElementById("dialog-title");
    const dialogDescription = document.getElementById("dialog-description");
    const dialogCloseButton = document.getElementById("dialog-close-button");
    const dialogLeaveButton = document.getElementById("dialog-leave-button");
    let dialogOpener = null;
    // Kept only in memory for this attempt; never stored or sent anywhere yet.
    let recordedOptionId = null;

    function updateStartButton() {
        startButton.disabled = !acknowledgement.checked;
        startHint.textContent = acknowledgement.checked
            ? "You can now select Start the game."
            : "Check the acknowledgement box to enable Start the game.";
    }

    function resetScenario() {
        choiceForm.reset();
        choiceFieldset.disabled = false;
        recordedOptionId = null;
        confirmChoiceButton.disabled = true;
        choiceHint.textContent = "Select one option to enable Confirm choice. You can confirm only once.";
        choiceStatus.textContent = "";
        choiceStatus.classList.remove("session-message");
    }

    function resetStartScreen() {
        acknowledgement.checked = false;
        resetScenario();
        scenarioScreen.hidden = true;
        startScreen.hidden = false;
        leftScreen.hidden = true;
        headerLeaveButton.disabled = false;
        updateStartButton();
    }

    // Reuse a native dialog so Tab stays inside it and Escape safely cancels.
    function openDialog(opener, title, description, isLeaving = false) {
        dialogOpener = opener;
        dialogTitle.textContent = title;
        dialogDescription.textContent = description;
        dialogCloseButton.textContent = isLeaving ? "Stay on this page" : "Close";
        dialogLeaveButton.hidden = !isLeaving;
        // Escape must never reuse a previous confirmation result.
        dialog.returnValue = "";
        dialog.showModal();
        dialogCloseButton.focus();
    }

    acknowledgement.addEventListener("change", updateStartButton);

    startButton.addEventListener("click", () => {
        if (startScreen.hidden || startButton.disabled || !acknowledgement.checked) {
            return;
        }

        resetScenario();
        startScreen.hidden = true;
        scenarioScreen.hidden = false;
        scenarioTitle.focus();
    });

    choiceFieldset.addEventListener("change", () => {
        const selectedOption = choiceForm.querySelector('input[name="option_id"]:checked');
        confirmChoiceButton.disabled = recordedOptionId !== null || !selectedOption;
    });

    choiceForm.addEventListener("submit", (event) => {
        event.preventDefault();
        const selectedOption = choiceForm.querySelector('input[name="option_id"]:checked');

        if (scenarioScreen.hidden || recordedOptionId !== null || !selectedOption) {
            return;
        }

        recordedOptionId = selectedOption.value;
        choiceFieldset.disabled = true;
        confirmChoiceButton.disabled = true;
        choiceHint.textContent = "Your choice is locked for this attempt.";
        choiceStatus.classList.add("session-message");
        choiceStatus.textContent = "Choice recorded. Feedback will be added in the next development step.";
        choiceStatus.focus();
    });

    document.getElementById("about-game-button").addEventListener("click", (event) => {
        openDialog(
            event.currentTarget,
            "About CoreSense",
            "CoreSense helps graduates practise recognising cybersecurity risks in their first job. This prototype includes one fictional email scenario. Your confirmed choice is kept only in memory until you leave or reload. No real messages are sent, and there is no scoring or backend connection yet."
        );
    });

    document.getElementById("help-button").addEventListener("click", (event) => {
        openDialog(
            event.currentTarget,
            "Help with CoreSense",
            "Acknowledge the simulation to start. Read the fictional email, select one response, then confirm it once. Use Tab to move between controls, Space to check a box or radio button, and arrow keys to change radio choices. Press Escape to close this dialog. Never enter real passwords or personal information."
        );
    });

    [headerLeaveButton, leaveButton, scenarioLeaveButton].forEach((button) => {
        button.setAttribute("aria-haspopup", "dialog");
        button.setAttribute("aria-controls", "information-dialog");
        button.addEventListener("click", () => {
            openDialog(
                button,
                "Leave this session?",
                "Leaving will clear your acknowledgement and any choice from this attempt. You can return to the start screen afterwards and start again.",
                true
            );
        });
    });

    // Keep Tab on the dialog's buttons, including Safari with restricted tabbing.
    dialog.addEventListener("keydown", (event) => {
        if (event.key !== "Tab") {
            return;
        }

        const buttons = dialogLeaveButton.hidden
            ? [dialogCloseButton]
            : [dialogCloseButton, dialogLeaveButton];
        const currentIndex = buttons.indexOf(document.activeElement);
        const direction = event.shiftKey ? -1 : 1;
        const nextIndex = (currentIndex + direction + buttons.length) % buttons.length;
        event.preventDefault();
        buttons[nextIndex].focus();
    });

    dialog.addEventListener("close", () => {
        if (dialog.returnValue === "leave") {
            acknowledgement.checked = false;
            updateStartButton();
            resetScenario();
            startScreen.hidden = true;
            scenarioScreen.hidden = true;
            leftScreen.hidden = false;
            headerLeaveButton.disabled = true;
            leftTitle.focus();
        } else if (dialogOpener) {
            dialogOpener.focus();
        }
    });

    returnButton.addEventListener("click", () => {
        resetStartScreen();
        startTitle.focus();
    });

    // Also reset restored form values when revisiting through browser history.
    window.addEventListener("pageshow", resetStartScreen);
    resetStartScreen();
})();
