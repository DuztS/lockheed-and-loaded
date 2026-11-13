// Start-screen interactions only. No scenarios, API requests or scoring yet.
"use strict";

(() => {
    const startScreen = document.getElementById("start-screen");
    const startTitle = document.getElementById("start-title");
    const acknowledgement = document.getElementById("simulation-acknowledgement");
    const startButton = document.getElementById("start-game-button");
    const startHint = document.getElementById("start-button-hint");
    const nextStepMessage = document.getElementById("next-step-message");
    const nextStepTitle = document.getElementById("next-step-title");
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

    function updateStartButton() {
        startButton.disabled = !acknowledgement.checked;
        startHint.textContent = acknowledgement.checked
            ? "You can now select Start the game."
            : "Check the acknowledgement box to enable Start the game.";

        if (!acknowledgement.checked) {
            nextStepMessage.hidden = true;
        }
    }

    function resetStartScreen() {
        acknowledgement.checked = false;
        nextStepMessage.hidden = true;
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
        if (startButton.disabled || !acknowledgement.checked) {
            return;
        }

        nextStepMessage.hidden = false;
        nextStepTitle.focus();
    });

    document.getElementById("about-game-button").addEventListener("click", (event) => {
        openDialog(
            event.currentTarget,
            "About CoreSense",
            "CoreSense helps graduates practise recognising cybersecurity risks in their first job. This prototype currently includes the start screen only. No real messages are sent, and no answers or scores are recorded."
        );
    });

    document.getElementById("help-button").addEventListener("click", (event) => {
        openDialog(
            event.currentTarget,
            "Help with the start screen",
            "Read the instructions and simulation notice, then check the acknowledgement box to enable Start the game. Start currently shows a temporary development message. Use Tab to move between controls, Space to toggle the checkbox, and Enter or Space to press buttons. Press Escape to close this dialog. Never enter real passwords or personal information."
        );
    });

    [headerLeaveButton, leaveButton].forEach((button) => {
        button.setAttribute("aria-haspopup", "dialog");
        button.setAttribute("aria-controls", "information-dialog");
        button.addEventListener("click", () => {
            openDialog(
                button,
                "Leave this session?",
                "You can return to the start screen afterwards. Returning will clear your acknowledgement, so you will need to check it again before starting.",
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
            startScreen.hidden = true;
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
