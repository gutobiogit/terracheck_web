/*
 * terracheck-attribution.js
 *
 * Inclui via <script src="/terracheck-attribution.js" defer></script>
 * em toda pagina da landing (terracheck.com.br).
 *
 * So' dispara quando ha' marcador de campanha na URL (utm_*, gclid,
 * fbclid, li_fat_id) -- navegacao interna sem isso NAO sobrescreve
 * atribuicao ja conhecida. visitor_id nunca e' gerado nem lido aqui --
 * o backend cuida disso via cookie HttpOnly na resposta do /track.
 *
 * AJUSTAR antes de subir: API_BASE precisa apontar pro host real que
 * serve /api/v1/analytics/track a partir do dominio da landing. Se
 * for um host diferente de terracheck.com.br, o backend precisa ter
 * CORS liberado pra essa origem com credentials (ver analytics.py).
 */
(function () {
  "use strict";

  var isLocal = (
    window.location.hostname === "localhost" ||
    window.location.hostname === "127.0.0.1"
  );

  var isProduction = (
    window.location.hostname === "terracheck.com.br" ||
    window.location.hostname === "www.terracheck.com.br"
  );

  if (!isLocal && !isProduction) return;

  var API_BASE = isLocal
    ? "/api/v1/analytics"
    : "https://app.terracheck.com.br/api/v1/analytics"; // AJUSTAR se o host real for outro
  var SESSION_FLAG_KEY = "tc_last_tracked_qs";

  function getParam(params, key) {
    return params.get(key) || null;
  }

  function trackCampaign() {
    var params = new URLSearchParams(window.location.search);
    var utm = {
      utm_source: getParam(params, "utm_source"),
      utm_medium: getParam(params, "utm_medium"),
      utm_campaign: getParam(params, "utm_campaign"),
      utm_content: getParam(params, "utm_content"),
      utm_term: getParam(params, "utm_term"),
      gclid: getParam(params, "gclid"),
      fbclid: getParam(params, "fbclid"),
      li_fat_id: getParam(params, "li_fat_id"),
    };

    var hasCampaignMarker =
      utm.utm_source || utm.utm_medium || utm.utm_campaign ||
      utm.gclid || utm.fbclid || utm.li_fat_id;
    // Sem campanha explicita, o backend classifica
    // a origem pelo referrer ou como acesso direto.

    // Dedupe local: mesma querystring de campanha dentro da mesma aba
    // nao reenvia (evita reenviar a cada reload/back-forward). Isto e'
    // so' otimizacao -- o servidor deduplica de verdade por touch_id.
    var qs = JSON.stringify([
      window.location.pathname,
      window.location.search,
      document.referrer || ""
    ]);
    try {
      if (window.sessionStorage.getItem(SESSION_FLAG_KEY) === qs) {
        return;
      }
    } catch (e) {
      // sessionStorage indisponivel (modo privado/bloqueado) -- segue
      // sem dedupe local, o touch_id abaixo ainda protege no servidor
      // se por algum motivo esta funcao rodar 2x.
    }

    var touchId = (window.crypto && window.crypto.randomUUID)
      ? window.crypto.randomUUID()
      : null;
    if (!touchId) {
      return; // navegador sem crypto.randomUUID -- nao envia touch sem id valido
    }

    var payload = {
      touch_id: touchId,
      utm_source: utm.utm_source,
      utm_medium: utm.utm_medium,
      utm_campaign: utm.utm_campaign,
      utm_content: utm.utm_content,
      utm_term: utm.utm_term,
      gclid: utm.gclid,
      fbclid: utm.fbclid,
      li_fat_id: utm.li_fat_id,
      landing_page: window.location.href,
      referrer: document.referrer || null,
    };

    return fetch(API_BASE + "/track", {
      method: "POST",
      credentials: "include", // essencial -- e' o que permite o Set-Cookie cross-subdomain funcionar
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
      keepalive: true, // sobrevive a navegacao imediata pra outra pagina apos o clique no anuncio
    }).then(function (response) {
      if (!response.ok) {
        throw new Error(
          "Analytics track HTTP " + response.status
        );
      }
      try {
        window.sessionStorage.setItem(SESSION_FLAG_KEY, qs);
      } catch (e) {
        // ignora -- dedupe local e' so' otimizacao
      }
    }).catch(function (err) {
      // Nunca deixa erro de analytics aparecer pro usuario nem quebrar a pagina.
      if (window.console && console.warn) {
        console.warn("terracheck-attribution: falha ao enviar touch", err);
      }
    });
  }


  function main() {
    var requestQueue = Promise.resolve();
    var campaignStarted = false;

    var params = new URLSearchParams(window.location.search);

    var campaignMarker = Boolean(
      params.get("utm_source") ||
      params.get("utm_medium") ||
      params.get("utm_campaign") ||
      params.get("gclid") ||
      params.get("fbclid") ||
      params.get("li_fat_id")
    );

    var eventId = (
      window.crypto &&
      window.crypto.randomUUID
    ) ? window.crypto.randomUUID() : null;

    if (!eventId) return;

    var pagePath = window.location.pathname.replace(
      /\/index\.html$/,
      "/"
    );

    var referrerHost = null;

    try {
      if (document.referrer) {
        referrerHost = new URL(
          document.referrer
        ).hostname;
      }
    } catch (e) {
      // Referrer indisponivel ou invalido.
    }

    var payload = {
      event_name: "landing_view",
      event_id: eventId,
      metadata: {
        page_path: pagePath,
        referrer_host: referrerHost,
        campaign_marker: campaignMarker,
        utm_medium: params.get("utm_medium")
      }
    };

    var sent = false;
    var pending = false;
    var consent = null;

    function sendPageView() {
      if (sent || pending) return;

      if (!consent || consent.analytics !== true) {
        return;
      }

      pending = true;

      requestQueue = requestQueue.then(function () {
        // Verificar novamente o consentimento antes do envio.
        if (!consent || consent.analytics !== true) {
          return false;
        }

        return fetch(API_BASE + "/event", {
          method: "POST",
          credentials: "include",
          headers: {
            "Content-Type": "application/json"
          },
          body: JSON.stringify(payload),
          keepalive: true
        }).then(function (response) {
          if (!response.ok) {
            throw new Error(
              "Analytics event HTTP " + response.status
            );
          }

          return true;
        });

      }).then(function (success) {
        sent = success === true;
        pending = false;

      }).catch(function (err) {
        pending = false;

        if (window.console && console.warn) {
          console.warn(
            "terracheck-analytics: falha no landing_view",
            err
          );
        }
      });
    }

    function applyConsent(value) {
      consent = value;

      if (
        consent &&
        (
          campaignMarker
            ? consent.marketing === true
            : consent.analytics === true
        ) &&
        !campaignStarted
      ) {
        campaignStarted = true;

        requestQueue = requestQueue.then(function () {
          if (
            !consent ||
            (
              campaignMarker
                ? consent.marketing !== true
                : consent.analytics !== true
            )
          ) {
            campaignStarted = false;
            return;
          }

          return trackCampaign();
        }).catch(function (err) {
          campaignStarted = false;
          console.warn("Analytics campaign:", err);
        });
      }

      sendPageView();
    }

    window.addEventListener(
      "tc:consent-changed",
      function (event) {
        applyConsent(event.detail);
      }
    );

    if (typeof window.tcGetConsent === "function") {
      applyConsent(window.tcGetConsent());
    }
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", main);
  } else {
    main();
  }
})();
