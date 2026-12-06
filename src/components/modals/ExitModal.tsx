import { useEffect, useRef, useState } from "react";
import { personalInfo } from "@/data/portfolio-data";
import { copyTextToClipboard } from "@/lib/clipboard";

const bodyText: React.CSSProperties = {
  fontFamily: "'IBM Plex Sans', sans-serif",
  color: "hsl(40, 22%, 88%)",
  fontSize: 14.5,
  lineHeight: 1.6,
};

const ExitModal = () => {
  const [copyState, setCopyState] = useState<"idle" | "copied" | "failed">("idle");
  const [copyMsg, setCopyMsg] = useState("");
  const timerRef = useRef<number | null>(null);
  const lastMsgRef = useRef("");
  const resumeHref = `${import.meta.env.BASE_URL}${personalInfo.resumePdf}`;

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
      }
    };
  }, []);

  const handleCopyEmail = async () => {
    if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    const ok = await copyTextToClipboard(personalInfo.email);
    let msg = ok ? "Copied" : "Copy failed — select email below";
    if (msg === lastMsgRef.current) msg += "\u00A0";
    lastMsgRef.current = msg;
    setCopyState(ok ? "copied" : "failed");
    setCopyMsg(msg);
    timerRef.current = window.setTimeout(() => {
      setCopyState("idle");
      setCopyMsg("");
    }, 2400);
  };

  return (
    <div style={{ textAlign: "center" }}>
      <p aria-hidden="true" style={{ fontSize: 36, marginBottom: 10 }}>🕊️</p>
      <p
        style={{
          fontFamily: "'Press Start 2P', cursive",
          fontSize: 12,
          color: "hsl(38, 88%, 62%)",
          marginBottom: 12,
          lineHeight: 1.7,
        }}
      >
        Contact &amp; Departures
      </p>
      <p style={{ ...bodyText, marginBottom: 20 }}>
        Before you leave the realm, download my 1-page resume, inspect GitHub, or send a direct message.
      </p>

      <div style={{ display: "flex", flexDirection: "column", gap: 10, alignItems: "center" }}>
        <a
          href={resumeHref}
          download={personalInfo.resumePdf}
          className="exit-action-link exit-primary-link"
          style={{
            display: "inline-flex",
            alignItems: "center",
            justifyContent: "center",
            gap: 10,
            padding: "10px 22px",
            minHeight: 44,
            background: "hsl(38, 85%, 55%)",
            border: "1px solid hsl(38, 92%, 68%)",
            color: "hsl(255, 20%, 8%)",
            textDecoration: "none",
            fontFamily: "'IBM Plex Sans', sans-serif",
            fontSize: 14,
            fontWeight: 700,
            borderRadius: 2,
          }}
        >
          <span aria-hidden="true">📜</span>
          Download Resume (PDF)
        </a>

        <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "center", gap: 10 }}>
          <a
            href={personalInfo.github}
            target="_blank"
            rel="noopener noreferrer"
            className="exit-action-link"
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: 8,
              padding: "10px 18px",
              minHeight: 44,
              background: "hsla(252, 16%, 15%, 0.85)",
              border: "1px solid hsl(250, 16%, 30%)",
              color: "hsl(40, 25%, 92%)",
              textDecoration: "none",
              fontFamily: "'IBM Plex Sans', sans-serif",
              fontSize: 13.5,
              fontWeight: 600,
              borderRadius: 2,
            }}
          >
            <span aria-hidden="true">🐦</span>
            Scribe&apos;s Guild (GitHub ↗)
          </a>

          <a
            href={personalInfo.linkedin}
            target="_blank"
            rel="noopener noreferrer"
            className="exit-action-link"
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: 8,
              padding: "10px 18px",
              minHeight: 44,
              background: "hsla(252, 16%, 15%, 0.85)",
              border: "1px solid hsl(250, 16%, 30%)",
              color: "hsl(40, 25%, 92%)",
              textDecoration: "none",
              fontFamily: "'IBM Plex Sans', sans-serif",
              fontSize: 13.5,
              fontWeight: 600,
              borderRadius: 2,
            }}
          >
            <span aria-hidden="true">📯</span>
            Herald&apos;s Network (LinkedIn ↗)
          </a>
        </div>

        <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "center", alignItems: "center", gap: 8 }}>
          <a
            href={`mailto:${personalInfo.email}`}
            className="exit-action-link"
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: 8,
              padding: "10px 18px",
              minHeight: 44,
              background: "hsla(252, 16%, 15%, 0.85)",
              border: "1px solid hsl(250, 16%, 30%)",
              color: "hsl(40, 25%, 92%)",
              textDecoration: "none",
              fontFamily: "'IBM Plex Sans', sans-serif",
              fontSize: 13.5,
              fontWeight: 600,
              borderRadius: 2,
            }}
          >
            <span aria-hidden="true">🕊️</span>
            Send a Raven (Email)
          </a>

          <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
            <button
              type="button"
              onClick={handleCopyEmail}
              aria-label="Copy email address"
              data-copied={copyState === "copied" ? "" : undefined}
              data-failed={copyState === "failed" ? "" : undefined}
              className="exit-action-link"
              style={{
                padding: "10px 14px",
                minHeight: 44,
                background: "hsla(252, 16%, 15%, 0.85)",
                border:
                  copyState === "copied"
                    ? "1px solid hsl(150, 58%, 52%)"
                    : copyState === "failed"
                    ? "1px solid hsl(0, 68%, 58%)"
                    : "1px solid hsl(250, 16%, 30%)",
                color:
                  copyState === "copied"
                    ? "hsl(150, 62%, 68%)"
                    : copyState === "failed"
                    ? "hsl(0, 78%, 74%)"
                    : "hsl(38, 88%, 64%)",
                fontFamily: "'JetBrains Mono', monospace",
                fontSize: 12,
                fontWeight: 600,
                borderRadius: 2,
                cursor: "pointer",
              }}
            >
              {copyState === "copied"
                ? "✓ Copied"
                : copyState === "failed"
                ? "✕ Copy failed"
                : "⧉ Copy Email"}
            </button>
            <span
              role="status"
              aria-live="polite"
              style={{
                fontFamily: "'JetBrains Mono', monospace",
                fontSize: 12,
                color:
                  copyState === "failed"
                    ? "hsl(0, 78%, 74%)"
                    : "hsl(150, 62%, 68%)",
                opacity: copyMsg ? 1 : 0,
                width: copyMsg ? "auto" : 0,
                overflow: "hidden",
              }}
            >
              {copyMsg}
            </span>
          </span>
        </div>

        <p
          style={{
            fontFamily: "'JetBrains Mono', monospace",
            fontSize: 12.5,
            color: "hsl(40, 22%, 84%)",
            marginTop: 6,
            wordBreak: "break-all",
          }}
        >
          {personalInfo.email} · {personalInfo.phone}
        </p>
      </div>

      <p style={{ fontFamily: "'IBM Plex Sans', sans-serif", fontSize: 12.5, color: "hsl(250, 14%, 72%)", marginTop: 22 }}>
        © 2026 {personalInfo.name} · All rights reserved
      </p>

      <style>{`
        .exit-action-link {
          transition: border-color 0.15s ease, transform 0.12s ease, background 0.15s ease;
        }
        .exit-action-link:not(.exit-primary-link):hover,
        .exit-action-link:not(.exit-primary-link):focus-visible {
          border-color: hsl(38, 85%, 55%) !important;
          background: hsla(252, 18%, 20%, 0.92) !important;
          transform: translateY(-1px);
        }
        .exit-primary-link:hover {
          background: hsl(38, 92%, 62%) !important;
        }
        .exit-action-link:active {
          transform: scale(0.98);
        }
      `}</style>
    </div>
  );
};

export default ExitModal;
