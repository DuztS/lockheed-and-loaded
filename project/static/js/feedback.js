"use strict";

(() => {
    const game = window.CoreSense;
    const result = game.getResult();
    if (!result) {
        game.showMissing();
        return;
    }
    const outcomes = {
        safe: { label: "Safe", icon: "✓" },
        risky: { label: "Risky", icon: "!" },
        harmful: { label: "Harmful", icon: "×" }
    };
    const outcome = outcomes[result.outcome];
    document.getElementById("outcome-banner").classList.add(`outcome-banner--${result.outcome}`);
    document.getElementById("outcome-label").textContent = outcome.label;
    document.getElementById("outcome-icon").textContent = outcome.icon;
    document.getElementById("feedback-consequence").textContent = result.consequence;
    document.getElementById("feedback-next-time").textContent = result.next_time;
    document.getElementById("feedback-score").textContent = String(result.score);
    const warnings = document.getElementById("feedback-warning-signs");
    result.warning_signs.forEach((text) => {
        const item = document.createElement("li");
        item.textContent = text;
        warnings.append(item);
    });
    document.getElementById("feedback-screen").hidden = false;
    game.focus("feedback-title");
})();
