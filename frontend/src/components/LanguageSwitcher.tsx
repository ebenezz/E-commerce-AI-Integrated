"use client";

import { useEffect, useState } from "react";

declare global {
  interface Window {
    googleTranslateElementInit?: () => void;
    google?: {
      translate?: {
        TranslateElement?: new (
          options: {
            pageLanguage: string;
            includedLanguages: string;
            autoDisplay?: boolean;
          },
          elementId: string
        ) => void;
      };
    };
  }
}

type Lang = "en" | "am";

function readGoogTransCookie(): Lang {
  if (typeof document === "undefined") return "en";
  const match = document.cookie.match(/(?:^|;\s*)googtrans=([^;]+)/);
  if (match && decodeURIComponent(match[1]).endsWith("/am")) {
    return "am";
  }
  return "en";
}

function setGoogTransCookie(lang: Lang) {
  const val = `/en/${lang}`;
  document.cookie = `googtrans=${val}; path=/; max-age=31536000; SameSite=Lax`;
  if (window.location.hostname && window.location.hostname !== "localhost") {
    document.cookie = `googtrans=${val}; domain=.${window.location.hostname}; path=/; max-age=31536000; SameSite=Lax`;
  }
}

export function LanguageSwitcher() {
  const [lang, setLang] = useState<Lang>("en");

  useEffect(() => {
    setLang(readGoogTransCookie());

    window.googleTranslateElementInit = () => {
      const container = document.getElementById("google_translate_element");
      if (!container || container.childElementCount > 0) return;
      if (window.google?.translate?.TranslateElement) {
        new window.google.translate.TranslateElement(
          {
            pageLanguage: "en",
            includedLanguages: "en,am",
            autoDisplay: false,
          },
          "google_translate_element"
        );
      }
    };

    const existing = document.getElementById("google-translate-script");
    if (!existing) {
      const script = document.createElement("script");
      script.id = "google-translate-script";
      script.src = "https://translate.google.com/translate_a/element.js?cb=googleTranslateElementInit";
      script.async = true;
      document.body.appendChild(script);
    } else if (window.google?.translate?.TranslateElement) {
      window.googleTranslateElementInit();
    }
  }, []);

  const switchLanguage = (nextLang: Lang) => {
    if (nextLang === lang) return;
    setLang(nextLang);
    setGoogTransCookie(nextLang);

    const select = document.querySelector<HTMLSelectElement>("#google_translate_element select.goog-te-combo");
    if (select) {
      select.value = nextLang === "en" ? "en" : "am";
      select.dispatchEvent(new Event("change", { bubbles: true }));
      if (nextLang === "en") {
        // Ensure Google Translate cleanly restores original English text
        window.setTimeout(() => {
          const bannerDoc = document.querySelector<HTMLIFrameElement>("iframe.goog-te-banner-frame")?.contentDocument;
          const restoreBtn = bannerDoc?.querySelector<HTMLButtonElement>("button[id$='restore']");
          restoreBtn?.click();
        }, 120);
      }
    } else {
      window.location.reload();
    }
  };

  return (
    <div className="notranslate flex items-center" translate="no">
      <div id="google_translate_element" className="hidden" aria-hidden="true" />
      <div
        role="group"
        aria-label="Language selector"
        className="inline-flex items-center rounded-full border border-slate-200 bg-slate-50 p-0.5 text-xs font-semibold"
      >
        <button
          type="button"
          onClick={() => switchLanguage("en")}
          className={`rounded-full px-2.5 py-1 transition ${
            lang === "en" ? "bg-[#5B21B6] text-white shadow-sm" : "text-slate-600 hover:text-slate-900"
          }`}
        >
          EN
        </button>
        <button
          type="button"
          onClick={() => switchLanguage("am")}
          className={`rounded-full px-2.5 py-1 transition ${
            lang === "am" ? "bg-[#5B21B6] text-white shadow-sm" : "text-slate-600 hover:text-slate-900"
          }`}
        >
          አማ
        </button>
      </div>
    </div>
  );
}
