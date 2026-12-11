"use strict";

(async () => {
    const game = window.CoreSense;
    const run = await game.loadRun();
    if (!run?.result) {
        if (!document.getElementById("page-content").hidden) game.showMissing();
        return;
    }

    const result = run.result;
    game.renderProgress(run);
    document.getElementById("feedback-scenario").textContent = run.scenario.title;
    const choice = document.getElementById("feedback-choice");
    if (result.choice) {
        choice.textContent = `Your choice: ${result.choice}`;
        choice.hidden = false;
    }
    const outcome = game.outcomes[result.outcome];
    document.getElementById("outcome-banner").classList.add(`outcome-banner--${result.outcome}`);
    document.getElementById("outcome-label").textContent = outcome.label;
    document.getElementById("outcome-icon").textContent = outcome.icon;
    document.getElementById("consequence-title").textContent = result.outcome === "safe"
        ? "What happened next" : "What this choice could lead to";
    document.getElementById("feedback-consequence").textContent = result.consequence;
    document.getElementById("feedback-next-time").textContent = result.next_time;
    document.getElementById("feedback-score").textContent = String(result.score);
    document.getElementById("feedback-maximum").textContent = String(result.maximum ?? 10);

    const saferReason = document.getElementById("feedback-safer-reason");
    saferReason.textContent = result.safer_reason ?? "";
    saferReason.hidden = !result.safer_reason;

    const warnings = document.getElementById("feedback-warning-signs");
    result.warning_signs.forEach((text) => {
        const item = document.createElement("li");
        item.textContent = text;
        warnings.append(item);
    });

    const next = document.getElementById("next-scenario");
    next.hidden = run.complete;
    document.getElementById("finish-session").hidden = !run.complete;
    next.addEventListener("click", async () => {
        next.disabled = true;
        try {
            await game.advanceRun(run);
        } catch (error) {
            if (error.status === 409 && game.runStillOpen(run.run_id)) {
                game.navigate(game.config.overviewUrl);
                return;
            }
            document.getElementById("next-status").textContent = error.message;
            next.disabled = false;
        }
    });
    document.getElementById("feedback-screen").hidden = false;
    game.focus("feedback-title");
})();
