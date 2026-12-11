"use strict";

(async () => {
    const game = window.CoreSense;
    const run = await game.loadRun();
    if (!run) {
        if (!document.getElementById("page-content").hidden) game.showMissing();
        return;
    }

    const list = document.getElementById("scenario-list");
    const playInOrder = document.getElementById("play-in-order");
    const status = document.getElementById("select-status");
    const controls = [playInOrder];
    const challengeButtons = [];
    let opening = false;

    async function openChallenge(scenarioId) {
        if (opening) return;
        opening = true;
        status.textContent = "";
        controls.forEach((control) => { control.disabled = true; });
        try {
            await game.selectScenario(run, scenarioId);
        } catch (error) {
            if (game.runStillOpen(run.run_id)) {
                status.textContent = error.message;
                status.focus();
                controls.forEach((control) => { control.disabled = false; });
            }
            opening = false;
        }
    }

    run.overview.forEach((scenario, index) => {
        const item = document.createElement("li");
        item.className = "scenario-tile";
        const button = document.createElement("button");
        button.type = "button";
        button.className = "scenario-tile__button";

        const channel = document.createElement("span");
        channel.className = "scenario-progress";
        channel.textContent = `Challenge ${index + 1} · ${game.channelLabels[scenario.channel] ?? "Workplace situation"}`;
        const title = document.createElement("strong");
        title.className = "scenario-tile__title";
        title.textContent = scenario.title;
        const action = document.createElement("span");
        action.className = "scenario-tile__action";
        button.append(channel, title);
        if (scenario.result) {
            const { outcome, score, maximum = 10 } = scenario.result;
            const { icon, label } = game.outcomes[outcome];
            const badge = document.createElement("span");
            badge.className = `result-badge outcome-banner--${outcome}`;
            badge.textContent = `${icon} ${label} · ${score} / ${maximum}`;
            button.classList.add(`scenario-tile__button--${outcome}`);
            button.append(badge);
            action.textContent = "Completed · Review feedback";
        } else {
            action.textContent = "Not played · Play challenge";
        }
        button.append(action);
        button.addEventListener("click", () => openChallenge(scenario.id));
        controls.push(button);
        challengeButtons.push(button);
        button.addEventListener("keydown", (event) => {
            if (!["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].includes(event.key)) return;
            const columns = window.getComputedStyle(list).gridTemplateColumns.trim().split(/\s+/).length || 1;
            const offset = {
                ArrowLeft: -1, ArrowRight: 1, ArrowUp: -columns, ArrowDown: columns
            }[event.key];
            const next = challengeButtons[index + offset];
            if (next && !next.disabled) {
                event.preventDefault();
                next.focus();
            }
        });
        item.append(button);
        list.append(item);
    });

    const firstUnfinished = run.overview.find((scenario) => !scenario.result);
    playInOrder.hidden = !firstUnfinished;
    if (firstUnfinished) playInOrder.addEventListener("click", () => openChallenge(firstUnfinished.id));
    document.getElementById("view-final-results").hidden = !run.complete;

    const progress = document.getElementById("overview-progress");
    progress.max = run.total;
    progress.value = run.progress.completed;
    game.renderRunTotals(run);
    document.getElementById("overview-screen").hidden = false;
    game.focus("overview-title");
})();
