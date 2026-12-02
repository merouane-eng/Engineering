const application = document.documentElement.dataset.suiteApp;

if (application === "engineering" || application === "stock") {
  const container = document.createElement("div");
  const shadow = container.attachShadow({mode: "open"});
  const destination = application === "engineering"
    ? {url: "/stock-pro/", label: "Gestion Stock Pro"}
    : {url: "/", label: "Engineering"};
  shadow.innerHTML = `
    <style>
      :host {
        position: fixed;
        left: max(14px, env(safe-area-inset-left));
        bottom: max(14px, env(safe-area-inset-bottom));
        z-index: 90;
        font: 600 13px/1.3 "Segoe UI", system-ui, sans-serif;
        color: #19384d;
      }
      @media (max-width: 760px) { :host { bottom: calc(72px + env(safe-area-inset-bottom)); } }
      @media print { :host { display: none; } }
      details { position: relative; }
      summary, nav {
        background: #f6fbff;
        box-shadow: 0 5px 25px #172b4f29;
        border: 1px solid #aec6d4;
      }
      summary { list-style: none; cursor: pointer; padding: 9px 13px; border-radius: 99px; }
      summary::-webkit-details-marker { display: none; }
      summary::before { content: "↔"; margin-right: 7px; color: #315a7d; }
      nav {
        position: absolute; bottom: calc(100% + 8px); left: 0; width: max-content;
        min-width: 170px; padding: 5px; border-radius: 12px;
      }
      a { display: block; padding: 8px 10px; color: #173e60; text-decoration: none; border-radius: 7px; }
      a:hover { background: #e1eff9; }
      :is(a, summary):focus-visible { outline: 2px solid #265f93; outline-offset: 2px; }
    </style>
    <details>
      <summary>Applications</summary>
      <nav aria-label="Changer d’application">
        <a href="/suite/">Accueil de la suite</a>
        <a href="${destination.url}">${destination.label}</a>
      </nav>
    </details>`;

  const details = shadow.querySelector("details");
  shadow.addEventListener("keydown", event => {
    if (event.key === "Escape" && details.open) {
      details.open = false;
      shadow.querySelector("summary").focus();
    }
  });
  document.addEventListener("click", event => {
    if (details.open && !event.composedPath().includes(container)) details.open = false;
  });
  document.body.append(container);
}
