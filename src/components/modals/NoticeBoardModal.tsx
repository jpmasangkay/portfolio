import { certificates, personalInfo } from "@/data/portfolio-data";

const bodyText: React.CSSProperties = {
  fontFamily: "'IBM Plex Sans', sans-serif",
  color: "hsl(40, 22%, 88%)",
  fontSize: 14,
  lineHeight: 1.6,
};

const flavorQuote: React.CSSProperties = {
  fontFamily: "'MedievalSharp', serif",
  fontStyle: "italic",
  color: "hsl(40, 22%, 82%)",
  fontSize: 15,
  lineHeight: 1.55,
};

const NoticeBoardModal = () => {
  return (
    <div>
      <p style={{ ...flavorQuote, marginBottom: 18 }}>
        &ldquo;Proof of trials completed and credentials earned along the journey...&rdquo;
      </p>

      <div style={{ display: "grid", gap: 10, marginBottom: 18 }}>
        {certificates.map((cert) => (
          <a
            key={cert.name}
            href={cert.url}
            target="_blank"
            rel="noopener noreferrer"
            className="nb-cert-card"
            style={{
              background: "hsla(252, 16%, 14%, 0.85)",
              border: "1px solid hsl(250, 16%, 26%)",
              padding: "14px 16px",
              borderRadius: 2,
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              flexWrap: "wrap",
              gap: 12,
              textDecoration: "none",
            }}
          >
            <div style={{ display: "flex", alignItems: "flex-start", gap: 12, minWidth: 0, flex: "1 1 260px" }}>
              <span aria-hidden="true" style={{ fontSize: 26, lineHeight: 1 }}>🏆</span>
              <div>
                <p
                  style={{
                    fontFamily: "'IBM Plex Sans', sans-serif",
                    fontSize: 15,
                    fontWeight: 700,
                    color: "hsl(38, 88%, 64%)",
                    marginBottom: 2,
                    lineHeight: 1.4,
                  }}
                >
                  {cert.name}
                </p>
                <p
                  style={{
                    fontFamily: "'JetBrains Mono', monospace",
                    fontSize: 12,
                    color: "hsl(250, 14%, 76%)",
                    marginBottom: cert.summary ? 6 : 0,
                  }}
                >
                  {cert.issuer} · {cert.year}
                </p>
                {cert.summary && (
                  <p style={{ ...bodyText, fontSize: 13.5, color: "hsl(40, 18%, 84%)" }}>
                    {cert.summary}
                  </p>
                )}
              </div>
            </div>
            <span
              style={{
                fontFamily: "'JetBrains Mono', monospace",
                fontSize: 12,
                fontWeight: 600,
                color: "hsl(150, 62%, 68%)",
                whiteSpace: "nowrap",
                flexShrink: 0,
              }}
            >
              {cert.linkLabel}
            </span>
          </a>
        ))}
      </div>

      <a
        href={`${personalInfo.linkedin}/details/certifications/`}
        target="_blank"
        rel="noopener noreferrer"
        className="nb-linkedin-link"
        style={{
          display: "inline-block",
          fontFamily: "'JetBrains Mono', monospace",
          fontSize: 12.5,
          color: "hsl(38, 88%, 64%)",
          textDecoration: "underline",
          textUnderlineOffset: 3,
        }}
      >
        View full Licenses &amp; Certifications on LinkedIn ↗
      </a>
      <style>{`
        .nb-cert-card {
          transition: border-color 0.15s ease, transform 0.12s ease, background 0.15s ease;
        }
        .nb-cert-card:hover,
        .nb-cert-card:focus-visible {
          border-color: hsl(38, 85%, 55%) !important;
          background: hsla(252, 18%, 18%, 0.92) !important;
          transform: translateY(-1px);
        }
        .nb-cert-card:active {
          transform: scale(0.99);
        }
      `}</style>
    </div>
  );
};

export default NoticeBoardModal;
