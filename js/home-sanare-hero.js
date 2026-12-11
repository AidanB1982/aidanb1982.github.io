/* Home-only enhancement. The shared header may be inserted or reloaded asynchronously. */
(() => {
    "use strict";
    const host = document.getElementById("header-placeholder");
    const template = document.getElementById("sanare-hero-template");
    if (!host || !template || !document.body.classList.contains("home-page")) return;
    const preference = window.matchMedia("(prefers-reduced-motion: reduce)");
    let enabled = true;
    let inView = true;
    let observed = null;
    const observer = "IntersectionObserver" in window ? new IntersectionObserver(entries => {
        for (const entry of entries) {
            if (entry.target !== observed) continue;
            inView = entry.isIntersecting;
            update();
        }
    }) : null;
    function update() {
        const hero = host.querySelector(".hero[data-sanare-ready]");
        if (!hero) return;
        const button = hero.querySelector(".sanare-motion-toggle");
        const allowed = enabled && !preference.matches;
        hero.dataset.sanareMotion = allowed && inView && !document.hidden ? "on" : "off";
        if (button) {
            button.hidden = preference.matches;
            button.setAttribute("aria-pressed", String(allowed));
            button.textContent = allowed ? "Atmospheric effects: on" : "Atmospheric effects: off";
        }
    }
    function attach() {
        const hero = host.querySelector(".hero");
        const inner = hero && hero.querySelector(".hero-inner");
        if (!inner || hero.hasAttribute("data-sanare-ready")) return;
        const fragment = template.content.cloneNode(true);
        const campaign = fragment.querySelector(".sanare-campaign");
        const atmosphere = fragment.querySelector(".sanare-atmosphere");
        if (!campaign || !atmosphere) return;
        const originalText = inner.querySelector(".hero-text");
        const originalAction = inner.querySelector(':scope > a[href="/pages/start-here.html"]');
        hero.prepend(atmosphere);
        if (originalText) originalText.replaceWith(campaign);
        else inner.append(campaign);
        if (originalAction) originalAction.remove();
        hero.setAttribute("data-sanare-ready", "");
        if (observer) {
            if (observed) observer.unobserve(observed);
            observed = hero;
            inView = false;
            observer.observe(hero);
        }
        update();
    }
    host.addEventListener("click", event => {
        if (!event.target.closest(".sanare-motion-toggle") || preference.matches) return;
        enabled = !enabled;
        update();
    });
    document.addEventListener("visibilitychange", update);
    if (preference.addEventListener) preference.addEventListener("change", update);
    else if (preference.addListener) preference.addListener(update);
    new MutationObserver(attach).observe(host, {childList:true, subtree:true});
    attach();
})();
