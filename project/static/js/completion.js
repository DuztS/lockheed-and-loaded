"use strict";

(async () => {
    const game = window.CoreSense;
    const run = await game.loadRun();
    const summary = run?.summary;
    if (!summary) {
        if (!document.getElementById("page-content").hidden) game.showMissing();
        return;
    }
    document.getElementById("final-score").textContent = String(summary.score);
    document.getElementById("final-maximum").textContent = String(summary.maximum);
    const list = document.getElementById("result-list");
    summary.results.forEach((result) => {
        const outcome = game.outcomes[result.outcome];
        const item = document.createElement("li");
        const header = document.createElement("div");
        header.className = "result-list__header";
        const title = document.createElement("strong");
        title.textContent = result.title;
        const badge = document.createElement("span");
        badge.className = `result-badge outcome-banner--${result.outcome}`;
        badge.textContent = `${outcome.icon} ${outcome.label}`;
        const points = document.createElement("span");
        points.className = "result-list__points";
        points.textContent = `${result.score} / ${result.maximum ?? summary.maximum} points`;
        header.append(title, badge, points);
        const takeaway = document.createElement("p");
        takeaway.textContent = result.takeaway ?? result.consequence;
        const next = document.createElement("p");
        next.className = "feedback-detail";
        next.textContent = result.next_time;
        item.append(header, takeaway, next);
        list.append(item);
    });
    document.getElementById("completion-screen").hidden = false;
    game.focus("completion-title");
})();
