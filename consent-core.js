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
