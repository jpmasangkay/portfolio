import { Component, type ErrorInfo, type ReactNode } from "react";
import { personalInfo } from "@/data/portfolio-data";

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
}

class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = { hasError: false };

  static getDerivedStateFromError(): ErrorBoundaryState {
    return { hasError: true };
  }

  componentDidCatch(_error: Error, _info: ErrorInfo) {
    const splash = document.getElementById("boot-splash");
    if (splash) {
      splash.remove();
    }
  }

  render() {
    if (!this.state.hasError) {
      return this.props.children;
    }

    const resumeHref = `${import.meta.env.BASE_URL}${personalInfo.resumePdf}`;

    return (
      <main
        role="alert"
        style={{
          minHeight: "100dvh",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          padding: "24px 16px",
          background: "hsl(255, 20%, 7%)",
          color: "hsl(40, 25%, 90%)",
          fontFamily: "'IBM Plex Sans', system-ui, sans-serif",
          userSelect: "text",
        }}
      >
        <div
          style={{
            width: "min(520px, 100%)",
            padding: "28px 24px",
            background: "hsl(252, 20%, 11%)",
            border: "1px solid hsla(38, 85%, 55%, 0.55)",
            boxShadow: "0 16px 40px rgba(0, 0, 0, 0.65)",
          }}
        >
          <h1
            style={{
              fontFamily: "'IBM Plex Sans', system-ui, sans-serif",
              fontSize: 22,
              fontWeight: 700,
              color: "hsl(38, 85%, 60%)",
              marginBottom: 10,
            }}
          >
            Shealtiel&apos;s Realm encountered a display issue
          </h1>
          <p style={{ fontSize: 14.5, lineHeight: 1.6, color: "hsl(40, 20%, 84%)", marginBottom: 18 }}>
            The interactive portfolio failed to load cleanly on this browser session. You can reload
            the page, open Resume View directly, or download my 1-page PDF resume below.
          </p>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 10 }}>
            <a
              href={resumeHref}
              download={personalInfo.resumePdf}
              style={{
                display: "inline-flex",
                alignItems: "center",
                minHeight: 44,
                padding: "10px 16px",
                background: "hsl(38, 85%, 55%)",
                color: "hsl(255, 20%, 8%)",
                fontWeight: 700,
                fontSize: 13.5,
                textDecoration: "none",
              }}
            >
              Download Resume (PDF)
            </a>
            <button
              type="button"
              onClick={() => {
                window.location.href = `${window.location.pathname}?view=quick`;
              }}
              style={{
                minHeight: 44,
                padding: "10px 16px",
                background: "hsl(252, 18%, 16%)",
                border: "1px solid hsl(250, 15%, 32%)",
                color: "hsl(40, 25%, 90%)",
                fontSize: 13.5,
                fontWeight: 600,
                cursor: "pointer",
              }}
            >
              Open Resume View
            </button>
            <button
              type="button"
              onClick={() => window.location.reload()}
              style={{
                minHeight: 44,
                padding: "10px 16px",
                background: "hsl(252, 18%, 16%)",
                border: "1px solid hsl(250, 15%, 32%)",
                color: "hsl(40, 25%, 90%)",
                fontSize: 13.5,
                cursor: "pointer",
              }}
            >
              Reload
            </button>
          </div>
          <p style={{ marginTop: 18, fontSize: 13, color: "hsl(250, 12%, 72%)" }}>
            Direct contact:{" "}
            <a href={`mailto:${personalInfo.email}`} style={{ color: "hsl(38, 85%, 64%)" }}>
              {personalInfo.email}
            </a>
          </p>
        </div>
      </main>
    );
  }
}

export default ErrorBoundary;
