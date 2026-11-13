"use strict";

(() => {
    const game = window.CoreSense;
    const result = game.getResult();
    if (!result) {
        game.showMissing();
        return;
    }
    // Display the accepted response value. Never calculate an authoritative score here.
    document.getElementById("final-score").textContent = String(result.score);
    document.getElementById("completion-screen").hidden = false;
    game.focus("completion-title");

    const button = document.getElementById("practise-again-button");
    const status = document.getElementById("restart-status");
    let starting = false;
    button.addEventListener("click", async () => {
        if (starting) return;
        starting = true;
        button.disabled = true;
        document.querySelector(".final-score").hidden = true;
        document.getElementById("completion-title").textContent = "Starting a fresh session";
        status.textContent = "Starting a new run…";
        try {
            // API mode POSTs /api/start again, never reuses the previous run identifier.
            await game.startRun();
            game.navigate(game.config.scenarioUrl);
        } catch (error) {
            document.getElementById("completion-title").textContent = "Unable to start a new session";
            status.textContent = error.message;
            game.focus("restart-status");
            starting = false;
            button.disabled = false;
            button.textContent = "Try again";
        }
    });
})();
