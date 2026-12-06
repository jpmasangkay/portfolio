import { personalInfo, education, experience } from "@/data/portfolio-data";

const bodyText: React.CSSProperties = {
  fontFamily: "'IBM Plex Sans', sans-serif",
  color: "hsl(40, 22%, 88%)",
  fontSize: 14,
  lineHeight: 1.65,
};

const flavorQuote: React.CSSProperties = {
  fontFamily: "'MedievalSharp', serif",
  fontStyle: "italic",
  color: "hsl(40, 22%, 82%)",
  fontSize: 15,
  lineHeight: 1.6,
};

const labelStyle: React.CSSProperties = {
  fontFamily: "'JetBrains Mono', monospace",
  fontSize: 11.5,
  fontWeight: 700,
  color: "hsl(150, 60%, 66%)",
  letterSpacing: "0.08em",
  marginBottom: 4,
  textTransform: "uppercase",
};

const valueStyle: React.CSSProperties = {
  ...bodyText,
  color: "hsl(40, 25%, 92%)",
  marginBottom: 14,
};

const TavernModal = () => {
  const resumeHref = `${import.meta.env.BASE_URL}${personalInfo.resumePdf}`;

  return (
    <div>
      {/* Intro */}
      <p style={{ ...flavorQuote, marginBottom: 18 }}>
        The hooded figure leans in from the candlelight and slides a worn dossier across the oak table...
      </p>

      {/* Stats grid */}
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))",
          gap: 14,
          marginBottom: 14,
        }}
      >
        <div>
          <p style={labelStyle}>🗡️ Name</p>
          <p style={valueStyle}>{personalInfo.name}</p>
        </div>
        <div>
          <p style={labelStyle}>🏰 Homeland</p>
          <p style={valueStyle}>{personalInfo.location}</p>
        </div>
        <div>
          <p style={labelStyle}>⚔️ Current Quest</p>
          <p style={valueStyle}>{personalInfo.objective}</p>
        </div>
        <div style={{ minWidth: 0 }}>
          <p style={labelStyle}>📧 Raven Address</p>
          <p style={{ ...valueStyle, overflowWrap: "anywhere", wordBreak: "break-word" }}>
            <a
              href={`mailto:${personalInfo.email}`}
              style={{ color: "hsl(38, 88%, 64%)", textDecoration: "underline", textUnderlineOffset: 3 }}
            >
              {personalInfo.email}
            </a>
          </p>
        </div>
      </div>

      <div style={{ marginBottom: 20 }}>
        <a
          href={resumeHref}
          download={personalInfo.resumePdf}
          style={{
            display: "inline-flex",
            alignItems: "center",
            gap: 8,
            padding: "10px 16px",
            minHeight: 42,
            background: "hsl(38, 85%, 55%)",
            border: "1px solid hsl(38, 92%, 68%)",
            color: "hsl(255, 20%, 8%)",
            fontFamily: "'IBM Plex Sans', sans-serif",
            fontWeight: 700,
            fontSize: 13.5,
            textDecoration: "none",
            borderRadius: 2,
          }}
        >
          ⬇ Download 1-Page Resume (PDF)
        </a>
      </div>

      {/* Divider */}
      <div style={{ height: 1, background: "hsl(250, 16%, 24%)", margin: "20px 0" }} />

      {/* Experience */}
      <p style={{ ...labelStyle, marginBottom: 12 }}>⚔️ Quest History (Experience)</p>
      {experience.map((exp, i) => (
        <div key={i} style={{ marginBottom: 16 }}>
          <p style={{ ...bodyText, fontSize: 15, color: "hsl(38, 88%, 64%)", fontWeight: 700, marginBottom: 2 }}>
            {exp.title} — {exp.company}
          </p>
          <p
            style={{
              fontFamily: "'JetBrains Mono', monospace",
              fontSize: 12,
              color: "hsl(250, 14%, 74%)",
              marginBottom: 8,
            }}
          >
            {exp.period}
          </p>
          <ul style={{ paddingLeft: 18, margin: 0, display: "grid", gap: 6 }}>
            {exp.duties.map((duty, j) => (
              <li key={j} style={{ ...bodyText, fontSize: 14 }}>
                {duty}
              </li>
            ))}
          </ul>
        </div>
      ))}

      {/* Divider */}
      <div style={{ height: 1, background: "hsl(250, 16%, 24%)", margin: "20px 0" }} />

      {/* Education */}
      <p style={{ ...labelStyle, marginBottom: 12 }}>📚 Training History (Education)</p>
      {education.map((edu, i) => (
        <div
          key={i}
          style={{
            marginBottom: 14,
            paddingBottom: 12,
            borderBottom: "1px solid hsla(250, 16%, 24%, 0.7)",
          }}
        >
          <div
            style={{
              display: "flex",
              flexWrap: "wrap",
              justifyContent: "space-between",
              alignItems: "baseline",
              gap: 6,
            }}
          >
            <div>
              <p style={{ ...bodyText, color: "hsl(40, 25%, 92%)", fontWeight: 700 }}>{edu.degree}</p>
              <p style={{ ...bodyText, fontSize: 13.5, color: "hsl(250, 14%, 76%)" }}>{edu.school}</p>
            </div>
            <p
              style={{
                fontFamily: "'JetBrains Mono', monospace",
                fontSize: 12,
                color: "hsl(150, 60%, 66%)",
                whiteSpace: "nowrap",
              }}
            >
              {edu.years}
            </p>
          </div>
          {edu.details && (
            <p style={{ ...bodyText, fontSize: 13.5, color: "hsl(40, 18%, 82%)", marginTop: 6 }}>
              {edu.details}
            </p>
          )}
        </div>
      ))}
    </div>
  );
};

export default TavernModal;
