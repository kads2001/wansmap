(function () {
  "use strict";

  var scriptEl =
    document.currentScript ||
    document.querySelector('script[data-site-id]');
  if (!scriptEl) return;

  var siteId = scriptEl.getAttribute("data-site-id");
  if (!siteId) return;

  var scriptSrc = scriptEl.getAttribute("src") || "";
  var defaultEndpoint = "";
  try {
    defaultEndpoint = scriptSrc
      ? new URL(scriptSrc, window.location.href).origin + "/api/collect"
      : window.location.origin + "/api/collect";
  } catch (e) {
    defaultEndpoint = "/api/collect";
  }
  var endpoint = scriptEl.getAttribute("data-endpoint") || defaultEndpoint;
  var consentRequired = scriptEl.getAttribute("data-consent-required") === "true";

  function hasConsent() {
    if (!consentRequired) return true;
    try {
      return localStorage.getItem("kads_consent_" + siteId) === "granted";
    } catch (e) {
      return false;
    }
  }

  function randomId() {
    return (
      Date.now().toString(36) + Math.random().toString(36).slice(2, 10)
    );
  }

  var isReturning = false;
  var visitorSeed = "";
  try {
    var vKey = "kads_vid_" + siteId;
    var existing = localStorage.getItem(vKey);
    if (existing) {
      isReturning = true;
      visitorSeed = existing;
    } else if (hasConsent()) {
      visitorSeed = randomId();
      localStorage.setItem(vKey, visitorSeed);
    }
  } catch (e) {
    visitorSeed = randomId();
  }

  var sessionToken = "";
  try {
    var sKey = "kads_sid_" + siteId;
    sessionToken = sessionStorage.getItem(sKey) || "";
    if (!sessionToken) {
      sessionToken = randomId();
      sessionStorage.setItem(sKey, sessionToken);
    }
  } catch (e) {
    sessionToken = randomId();
  }

  var sessionStartMs = Date.now();
  var currentPageViewId = randomId();
  var currentPath = window.location.pathname + window.location.search;
  var maxScroll = 0;
  var scrollMilestonesSent = {};
  var activeAccumMs = 0;
  var lastActiveTickMs = Date.now();
  var lastInteractionMs = Date.now();
  var isTabVisible = document.visibilityState === "visible";
  var startedForms = {};
  var submittedForms = {};

  function getUtm() {
    try {
      var p = new URLSearchParams(window.location.search);
      return {
        utmSource: p.get("utm_source") || undefined,
        utmMedium: p.get("utm_medium") || undefined,
        utmCampaign: p.get("utm_campaign") || undefined,
      };
    } catch (e) {
      return {};
    }
  }

  function sendPayload(payload, useBeacon) {
    if (!hasConsent()) return;
    payload.siteId = siteId;
    payload.sessionToken = sessionToken;
    payload.visitorSeed = visitorSeed;
    payload.isReturning = isReturning;
    var body = JSON.stringify(payload);

    if (useBeacon && navigator.sendBeacon) {
      try {
        var blob = new Blob([body], { type: "application/json" });
        if (navigator.sendBeacon(endpoint, blob)) return;
      } catch (e) {}
    }

    try {
      fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: body,
        keepalive: true,
        mode: "cors",
      }).catch(function () {});
    } catch (e) {}
  }

  function trackPageView() {
    currentPageViewId = randomId();
    currentPath = window.location.pathname + window.location.search;
    maxScroll = 0;
    scrollMilestonesSent = {};
    var utm = getUtm();

    sendPayload(
      {
        type: "pageview",
        pageViewId: currentPageViewId,
        path: currentPath,
        title: document.title || "",
        referrer: document.referrer || undefined,
        utmSource: utm.utmSource,
        utmMedium: utm.utmMedium,
        utmCampaign: utm.utmCampaign,
      },
      false
    );
  }

  function flushEngagement(isExit) {
    var now = Date.now();
    if (isTabVisible && now - lastInteractionMs < 30000) {
      activeAccumMs += Math.min(now - lastActiveTickMs, 5000);
    }
    lastActiveTickMs = now;

    var activeSeconds = Math.round(activeAccumMs / 1000);
    activeAccumMs = 0;
    var durationSeconds = Math.round((now - sessionStartMs) / 1000);

    if (activeSeconds > 0 || maxScroll > 0 || isExit) {
      sendPayload(
        {
          type: "engagement",
          pageViewId: currentPageViewId,
          path: currentPath,
          activeTimeSeconds: activeSeconds,
          durationSeconds: durationSeconds,
          maxScrollDepth: maxScroll,
          isExit: !!isExit,
        },
        !!isExit
      );
    }
  }

  // Track active visible engagement (distinguishes active tab vs background tab)
  setInterval(function () {
    var now = Date.now();
    if (isTabVisible && now - lastInteractionMs < 30000) {
      activeAccumMs += Math.min(now - lastActiveTickMs, 1500);
    }
    lastActiveTickMs = now;
  }, 1000);

  setInterval(function () {
    flushEngagement(false);
  }, 15000);

  function markInteraction() {
    lastInteractionMs = Date.now();
  }
  ["mousemove", "keydown", "scroll", "click", "touchstart"].forEach(function (ev) {
    window.addEventListener(ev, markInteraction, { passive: true });
  });

  document.addEventListener("visibilitychange", function () {
    isTabVisible = document.visibilityState === "visible";
    lastActiveTickMs = Date.now();
    if (!isTabVisible) {
      flushEngagement(false);
    }
  });

  // Scroll depth milestones: 25%, 50%, 75%, 90%, 100%
  window.addEventListener(
    "scroll",
    function () {
      var doc = document.documentElement;
      var scrollTop = window.scrollY || doc.scrollTop || 0;
      var height = Math.max(doc.scrollHeight - window.innerHeight, 1);
      var pct = Math.min(100, Math.round((scrollTop / height) * 100));
      if (pct > maxScroll) maxScroll = pct;

      [25, 50, 75, 90, 100].forEach(function (m) {
        if (pct >= m && !scrollMilestonesSent[m]) {
          scrollMilestonesSent[m] = true;
          sendPayload(
            {
              type: "event",
              path: currentPath,
              eventName: "scroll_" + m,
              eventCategory: "scroll",
              elementLabel: m + "%",
            },
            false
          );
        }
      });
    },
    { passive: true }
  );

  // Section-level visibility via data-track-section
  function observeSections() {
    if (typeof IntersectionObserver === "undefined") return;
    var seen = {};
    var observer = new IntersectionObserver(
      function (entries) {
        entries.forEach(function (entry) {
          if (entry.isIntersecting) {
            var sec = entry.target.getAttribute("data-track-section");
            if (sec && !seen[sec]) {
              seen[sec] = true;
              sendPayload(
                {
                  type: "event",
                  path: currentPath,
                  eventName: "section_view",
                  eventCategory: "section",
                  sectionName: sec,
                  elementLabel: sec,
                },
                false
              );
            }
          }
        });
      },
      { threshold: 0.35 }
    );

    document.querySelectorAll("[data-track-section]").forEach(function (el) {
      observer.observe(el);
    });
  }

  // Click tracking: phone, WhatsApp, email, appointment, CTA, custom events, sections
  document.addEventListener("click", function (e) {
    var target = e.target;
    if (!target || !target.closest) return;

    var el = target.closest("a, button, [data-track-event], [data-track-cta]");
    if (!el) return;

    var secEl = el.closest("[data-track-section]");
    var sectionName = secEl ? secEl.getAttribute("data-track-section") : undefined;
    var href = (el.getAttribute("href") || "").trim();
    var label = (
      el.getAttribute("data-track-label") ||
      el.getAttribute("aria-label") ||
      el.textContent ||
      ""
    )
      .trim()
      .slice(0, 120);

    if (href.indexOf("tel:") === 0) {
      sendPayload(
        {
          type: "conversion",
          path: currentPath,
          conversionType: "phone_click",
          sectionName: sectionName,
          elementLabel: label || href,
        },
        false
      );
      return;
    }

    if (href.indexOf("mailto:") === 0) {
      sendPayload(
        {
          type: "conversion",
          path: currentPath,
          conversionType: "email_click",
          sectionName: sectionName,
          elementLabel: label || href,
        },
        false
      );
      return;
    }

    if (
      href.indexOf("wa.me/") !== -1 ||
      href.indexOf("whatsapp.com") !== -1 ||
      el.hasAttribute("data-track-whatsapp")
    ) {
      sendPayload(
        {
          type: "conversion",
          path: currentPath,
          conversionType: "whatsapp_click",
          sectionName: sectionName,
          elementLabel: label || "WhatsApp",
        },
        false
      );
      return;
    }

    if (
      el.hasAttribute("data-track-appointment") ||
      /book|appointment|schedule|consultation/i.test(label)
    ) {
      sendPayload(
        {
          type: "conversion",
          path: currentPath,
          conversionType: "appointment_click",
          sectionName: sectionName,
          elementLabel: label || "Appointment",
        },
        false
      );
    }

    if (el.hasAttribute("data-track-cta") || el.tagName === "BUTTON") {
      sendPayload(
        {
          type: "conversion",
          path: currentPath,
          conversionType: "cta_click",
          sectionName: sectionName,
          elementLabel: label || "CTA",
        },
        false
      );
    }

    var customEvt = el.getAttribute("data-track-event");
    if (customEvt || sectionName) {
      sendPayload(
        {
          type: "event",
          path: currentPath,
          eventName: customEvt || "element_click",
          eventCategory: "click",
          sectionName: sectionName,
          elementLabel: label || el.tagName,
          elementType: el.tagName.toLowerCase(),
        },
        false
      );
    }
  });

  // Form tracking (NEVER captures passwords or field values)
  document.addEventListener("focusin", function (e) {
    var form = e.target && e.target.closest ? e.target.closest("form") : null;
    if (!form) return;
    var fId = form.getAttribute("id") || form.getAttribute("name") || "contact_form";
    if (!startedForms[fId]) {
      startedForms[fId] = true;
      sendPayload(
        {
          type: "conversion",
          path: currentPath,
          conversionType: "form_start",
          formId: fId,
          elementLabel: fId,
        },
        false
      );
    }
  });

  document.addEventListener("submit", function (e) {
    var form = e.target;
    if (!form || form.tagName !== "FORM") return;
    var fId = form.getAttribute("id") || form.getAttribute("name") || "contact_form";
    submittedForms[fId] = true;
    sendPayload(
      {
        type: "conversion",
        path: currentPath,
        conversionType: "form_submit",
        formId: fId,
        elementLabel: fId,
      },
      false
    );
    if (form.hasAttribute("data-kads-form-success")) {
      sendPayload(
        {
          type: "conversion",
          path: currentPath,
          conversionType: "form_success",
          formId: fId,
          elementLabel: fId,
        },
        false
      );
    }
  });

  document.addEventListener(
    "invalid",
    function (e) {
      var form = e.target && e.target.closest ? e.target.closest("form") : null;
      if (!form) return;
      var fId = form.getAttribute("id") || form.getAttribute("name") || "contact_form";
      sendPayload(
        {
          type: "conversion",
          path: currentPath,
          conversionType: "form_error",
          formId: fId,
          elementLabel: fId,
        },
        false
      );
    },
    true
  );

  // Video interaction tracking
  document.addEventListener(
    "play",
    function (e) {
      if (e.target && e.target.tagName === "VIDEO") {
        sendPayload(
          {
            type: "event",
            path: currentPath,
            eventName: "video_play",
            eventCategory: "media",
            elementLabel: e.target.getAttribute("title") || "video",
            elementType: "video",
          },
          false
        );
      }
    },
    true
  );

  window.addEventListener("pagehide", function () {
    Object.keys(startedForms).forEach(function (fId) {
      if (!submittedForms[fId]) {
        sendPayload(
          {
            type: "conversion",
            path: currentPath,
            conversionType: "form_abandon",
            formId: fId,
            elementLabel: fId,
          },
          true
        );
      }
    });
    flushEngagement(true);
  });

  // SPA navigation support (React / Next.js)
  var origPush = history.pushState;
  history.pushState = function () {
    flushEngagement(false);
    origPush.apply(this, arguments);
    setTimeout(function () {
      trackPageView();
      observeSections();
    }, 50);
  };
  window.addEventListener("popstate", function () {
    flushEngagement(false);
    setTimeout(function () {
      trackPageView();
      observeSections();
    }, 50);
  });

  // Public API for custom events, confirmed conversions, and consent
  window.kadsTrack = function (eventName, metadata) {
    sendPayload(
      {
        type: "event",
        path: currentPath,
        eventName: String(eventName || "custom"),
        eventCategory: "custom",
        metadata: metadata || undefined,
      },
      false
    );
  };

  window.kadsTrackConversion = function (conversionType, details) {
    sendPayload(
      {
        type: "conversion",
        path: currentPath,
        conversionType: conversionType || "form_success",
        formId: details && details.formId ? String(details.formId) : undefined,
        elementLabel: details && details.label ? String(details.label) : undefined,
        metadata: details || undefined,
      },
      false
    );
  };

  window.kadsConsentGrant = function () {
    try {
      localStorage.setItem("kads_consent_" + siteId, "granted");
      if (!visitorSeed) {
        visitorSeed = randomId();
        localStorage.setItem("kads_vid_" + siteId, visitorSeed);
      }
    } catch (e) {}
    trackPageView();
    observeSections();
  };

  if (hasConsent()) {
    trackPageView();
    if (document.readyState === "loading") {
      document.addEventListener("DOMContentLoaded", observeSections);
    } else {
      observeSections();
    }
  }
})();
