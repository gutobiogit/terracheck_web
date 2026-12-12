/* TerraCheck consent core v2. */
(function (window) {
  "use strict";

  const VERSION = 2;
  const COOKIE = "tc_consent_v2";
  const STORAGE = "tc_consent_v2";
  const MAX_AGE = 180 * 86400;

  const PRODUCTION_HOSTS = new Set([
    "terracheck.com.br",
    "www.terracheck.com.br",
    "demo.terracheck.com.br",
    "app.terracheck.com.br",
  ]);

  function isProduction() {
    return (
      window.location.protocol === "https:" &&
      PRODUCTION_HOSTS.has(window.location.hostname)
    );
  }

  function validate(value) {
    if (
      !value ||
      value.version !== VERSION ||
      typeof value.analytics !== "boolean" ||
      typeof value.marketing !== "boolean" ||
      typeof value.given_at !== "string"
    ) {
      return null;
    }

    const timestamp = Date.parse(value.given_at);
    const age = Date.now() - timestamp;

    if (
      !Number.isFinite(timestamp) ||
      age < 0 ||
      age > MAX_AGE * 1000
    ) {
      return null;
    }

    return {
      version: VERSION,
      analytics: value.analytics,
      marketing: value.marketing,
      given_at: value.given_at,
    };
  }

  function read() {
    try {
      if (isProduction()) {
        const matches = document.cookie
          .split(";")
          .map((part) => part.trim())
          .filter((part) =>
            part.startsWith(COOKIE + "=")
          );

        // Duplicidade de cookies: nao autorizar tracking.
        if (matches.length !== 1) return null;

        return validate(JSON.parse(
          decodeURIComponent(
            matches[0].slice(COOKIE.length + 1)
          )
        ));
      }

      return validate(JSON.parse(
        window.localStorage.getItem(STORAGE)
      ));

    } catch {
      return null;
    }
  }

  const DENIED = Object.freeze({
    analytics: false,
    marketing: false,
  });

  let confirmedKey = null;
  let pendingKey = null;
  let pendingPromise = null;
  let blockedKey = null;
  let queue = Promise.resolve();

  function decisionKey(value) {
    return value ? JSON.stringify(value) : null;
  }

  function effective() {
    const value = read();

    if (
      !value ||
      decisionKey(value) !== confirmedKey
    ) {
      return DENIED;
    }

    return value;
  }

  function publish() {
    window.dispatchEvent(
      new CustomEvent("tc:consent-changed", {
        detail: effective(),
      })
    );
  }

  function endpoint() {
    if (isProduction()) {
      return "https://app.terracheck.com.br/api/v1/analytics/consent";
    }

    return "/api/v1/analytics/consent";
  }

  function synchronize() {
    const value = read();
    const key = decisionKey(value);

    if (!value) {
      confirmedKey = null;
      return Promise.resolve(false);
    }

    if (key === confirmedKey) {
      return Promise.resolve(true);
    }

    if (key === blockedKey) {
      return Promise.resolve(false);
    }

    if (pendingPromise && pendingKey === key) {
      return pendingPromise;
    }

    const run = async () => {

      if (decisionKey(read()) !== key) {
        return false;
      }

      const controller = new AbortController();

      const timeout = window.setTimeout(
        () => controller.abort(),
        8000
      );

      try {
        const response = await fetch(endpoint(), {
          method: "POST",
          credentials: "include",
          cache: "no-store",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify(value),
          signal: controller.signal,
        });

        if (response.status === 409) {
          blockedKey = key;
          return false;
        }

        if (response.status !== 204) {
          return false;
        }

        if (decisionKey(read()) !== key) {
          return false;
        }

        confirmedKey = key;
        blockedKey = null;

        publish();

        return true;

      } catch {
        return false;

      } finally {
        window.clearTimeout(timeout);
      }
    };

    pendingKey = key;

    const job = queue.then(run, run);

    pendingPromise = job;

    queue = job.then(
      () => undefined,
      () => undefined
    );

    void job.finally(() => {
      if (pendingPromise === job) {
        pendingPromise = null;
        pendingKey = null;
      }
    });

    return job;
  }

  function write(analytics, marketing) {
    const value = {
      version: VERSION,
      analytics: analytics === true,
      marketing: marketing === true,
      given_at: new Date().toISOString(),
    };

    try {
      if (isProduction()) {
        document.cookie =
          COOKIE + "=" +
          encodeURIComponent(JSON.stringify(value)) +
          "; Domain=terracheck.com.br" +
          "; Path=/" +
          "; Max-Age=" + MAX_AGE +
          "; Secure; SameSite=Lax";
      } else {
        window.localStorage.setItem(
          STORAGE,
          JSON.stringify(value)
        );
      }
    } catch {
      return null;
    }

    const persisted = read();

    if (
      !persisted ||
      persisted.given_at !== value.given_at ||
      persisted.analytics !== value.analytics ||
      persisted.marketing !== value.marketing
    ) {
      return null;
    }

    confirmedKey = null;

    void synchronize();

    publish();

    return persisted;
  }

  function subscribe(callback) {
    let previous = read();

    const check = () => {
      const current = read();

      if (
        JSON.stringify(current) ===
        JSON.stringify(previous)
      ) {
        return;
      }

      const before = previous;
      previous = current;

      callback(current, before);
    };

    window.addEventListener("focus", check);
    window.addEventListener("storage", check);
    window.addEventListener("tc:consent-changed", check);
    document.addEventListener("visibilitychange", check);

    const timer = window.setInterval(check, 2000);

    return () => {
      window.clearInterval(timer);
      window.removeEventListener("focus", check);
      window.removeEventListener("storage", check);
      window.removeEventListener("tc:consent-changed", check);
      document.removeEventListener("visibilitychange", check);
    };
  }

  function wasRevoked(current, previous) {
    return (
      (previous?.analytics === true &&
       current?.analytics !== true) ||
      (previous?.marketing === true &&
       current?.marketing !== true)
    );
  }

  window.tcConsentCore = Object.freeze({
    version: VERSION,
    isProduction,
    read,
    write,
    subscribe,
    wasRevoked,
    synchronize,
    effective,
  });

  window.tcGetConsent = effective;

  subscribe(() => {
    if (decisionKey(read()) !== confirmedKey) {
      confirmedKey = null;
      void synchronize();
      publish();
    }
  });

  window.addEventListener("online", () => {
    void synchronize();
  });

  window.addEventListener("focus", () => {
    void synchronize();
  });

  void synchronize();

})(window);

/*
 * cookie-consent.js
 *
 * Equivalente vanilla do CookieConsent.jsx (frontend React), pra
 * landing publica (terracheck.com.br). Inclui via
 * <script src="/cookie-consent.js" defer></script>.
 *
 * Mesma logica: localStorage "tc_consent" com {analytics, marketing,
 * given_at, version}, evento "tc:consent-changed" no window pra quem
 * for carregar GA4/Meta Pixel/LinkedIn Insight Tag escutar, e
 * window.tcGetConsent() pra leitura direta.
 *
 * A captura de touch propria (terracheck-attribution.js) NAO passa
 * por este gate -- ver comentario no topo do CookieConsent.jsx.
 */
(function () {
  "use strict";

  var activeBanner = null;

  function readConsent() {
    return window.tcConsentCore.read();
  }

  function writeConsent(analytics, marketing) {
    return window.tcConsentCore.write(
      analytics,
      marketing
    );
  }

  function buildBanner() {
    var wrap = document.createElement("div");
    wrap.setAttribute("role", "dialog");
    wrap.setAttribute("aria-label", "Preferências de cookies");
    wrap.style.cssText =
      "position:fixed;left:0;right:0;bottom:0;z-index:9999;" +
      "background:#0d1f16;border-top:1px solid #1c3327;font-family:inherit;";

    var bar = document.createElement("div");
    bar.style.cssText =
      "display:flex;align-items:center;gap:20px;flex-wrap:wrap;" +
      "padding:18px 22px;max-width:1100px;margin:0 auto;";

    var text = document.createElement("p");
    text.style.cssText = "flex:1;min-width:220px;font-size:14px;line-height:1.6;color:#e4ede8;margin:0;";
    text.textContent =
      "Usamos cookies para entender de onde vêm nossas visitas e melhorar o TerraCheck. " +
      "Você pode aceitar, recusar ou escolher o que permitir.";

    var actions = document.createElement("div");
    actions.style.cssText = "display:flex;gap:8px;flex-shrink:0;";

    var btnCustomize = ghostButton("Personalizar");
    var btnReject = ghostButton("Rejeitar");
    var btnAccept = primaryButton("Aceitar");

    actions.appendChild(btnCustomize);
    actions.appendChild(btnReject);
    actions.appendChild(btnAccept);
    bar.appendChild(text);
    bar.appendChild(actions);
    wrap.appendChild(bar);

    var prefsPanel = document.createElement("div");
    prefsPanel.style.cssText =
      "display:none;border-top:1px solid #1c3327;padding:16px 22px;" +
      "max-width:1100px;margin:0 auto;flex-direction:column;gap:12px;";

    var existing = readConsent();

    var analyticsLabel = checkboxLabel("Analytics (TerraCheck e Google Analytics) — entender como o site é usado", existing?.analytics === true);
    var marketingLabel = checkboxLabel("Marketing (Meta, LinkedIn) — medir resultado de anúncios", existing?.marketing === true);
    var btnSave = primaryButton("Salvar preferências");
    var saveWrap = document.createElement("div");
    saveWrap.appendChild(btnSave);

    prefsPanel.appendChild(analyticsLabel.wrapper);
    prefsPanel.appendChild(marketingLabel.wrapper);
    prefsPanel.appendChild(saveWrap);
    wrap.appendChild(prefsPanel);

    btnCustomize.addEventListener("click", function () {
      var isOpen = prefsPanel.style.display === "flex";
      prefsPanel.style.display = isOpen ? "none" : "flex";
    });

    var error = document.createElement("p");
    error.setAttribute("role", "alert");
    error.style.cssText =
      "color:#fca5a5;font-size:13px;padding:0 22px;";
    error.hidden = true;
    wrap.appendChild(error);

    function save(analytics, marketing) {
      var result = writeConsent(analytics, marketing);

      if (!result) {
        error.textContent =
          "Não foi possível salvar suas preferências. Tente novamente.";
        error.hidden = false;
        return;
      }

      wrap.remove();
      activeBanner = null;
    }

    btnReject.addEventListener("click", function () {
      save(false, false);
    });

    btnAccept.addEventListener("click", function () {
      save(true, true);
    });

    btnSave.addEventListener("click", function () {
      save(
        analyticsLabel.checkbox.checked,
        marketingLabel.checkbox.checked
      );
    });

    return wrap;
  }

  function ghostButton(labelText) {
    var b = document.createElement("button");
    b.type = "button";
    b.textContent = labelText;
    b.style.cssText =
      "background:transparent;border:1px solid #3a4f42;color:#c3d3c9;" +
      "font-size:13px;padding:8px 14px;border-radius:8px;cursor:pointer;";
    return b;
  }

  function primaryButton(labelText) {
    var b = document.createElement("button");
    b.type = "button";
    b.textContent = labelText;
    b.style.cssText =
      "background:#2f9e5c;border:none;color:#06180f;font-weight:500;" +
      "font-size:13px;padding:8px 16px;border-radius:8px;cursor:pointer;";
    return b;
  }

  function checkboxLabel(labelText, checkedDefault) {
    var wrapper = document.createElement("label");
    wrapper.style.cssText = "display:flex;align-items:center;gap:8px;font-size:13px;color:#c3d3c9;";
    var checkbox = document.createElement("input");
    checkbox.type = "checkbox";
    checkbox.checked = checkedDefault;
    wrapper.appendChild(checkbox);
    wrapper.appendChild(document.createTextNode(labelText));
    return { wrapper: wrapper, checkbox: checkbox };
  }

  function openPreferences() {
    if (activeBanner) return;
    activeBanner = buildBanner();
    document.body.appendChild(activeBanner);
  }

  function main() {
    var preferences = ghostButton("Cookies");

    preferences.setAttribute(
      "aria-label",
      "Preferências de cookies"
    );

    preferences.style.cssText +=
      "position:fixed;bottom:12px;left:12px;" +
      "z-index:9998;background:#0d1f16;font-size:11px;";

    preferences.addEventListener(
      "click",
      openPreferences
    );

    document.body.appendChild(preferences);

    var existing = readConsent();

    if (!existing) {
      openPreferences();
    } else {
      window.dispatchEvent(
        new CustomEvent("tc:consent-changed", {
          detail: window.tcConsentCore.effective()
        })
      );
    }

    window.tcConsentCore.subscribe(
      function (current, previous) {
        if (window.tcConsentCore.wasRevoked(current, previous)) {
          void window.tcConsentCore.synchronize()
            .finally(() => window.location.reload());
          return;
        }

        if (!current) {
          openPreferences();
        }

        window.dispatchEvent(
          new CustomEvent("tc:consent-changed", {
            detail: window.tcConsentCore.effective()
          })
        );
      }
    );
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", main);
  } else {
    main();
  }
})();
