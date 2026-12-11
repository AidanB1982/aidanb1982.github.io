/* Static homepage campaign: optional atmosphere only, never gates content. */
(() => {
    "use strict";
    const hero = document.querySelector("body.home-page #header-placeholder .hero[data-home-static]");
    if (!hero) return;
    const preference = window.matchMedia("(prefers-reduced-motion: reduce)");
    const controls = document.querySelector(".sanare-motion-controls");
    const button = controls?.querySelector(".sanare-motion-toggle");
    let enabled = true;
    try { enabled = localStorage.getItem("blackwood-home-motion") !== "off"; } catch {}
    let inView = !("IntersectionObserver" in window);
    function update() {
        const allowed = enabled && !preference.matches;
        hero.dataset.sanareMotion = allowed && inView && !document.hidden ? "on" : "off";
        if (button && controls) {
            button.hidden = preference.matches;
            controls.hidden = preference.matches;
            button.setAttribute("aria-pressed", String(!allowed));
            button.textContent = allowed ? "Pause animation" : "Resume animation";
        }
    }
    if ("IntersectionObserver" in window) {
        new IntersectionObserver(entries => {
            inView = entries.some(entry => entry.isIntersecting);
            update();
        }).observe(hero);
    }
    button?.addEventListener("click", () => {
        enabled = !enabled;
        try { localStorage.setItem("blackwood-home-motion", enabled ? "on" : "off"); } catch {}
        update();
    });
    document.addEventListener("visibilitychange", update);
    if (preference.addEventListener) preference.addEventListener("change", update);
    else if (preference.addListener) preference.addListener(update);
    update();
})();
