import { personalInfo } from "@/data/portfolio-data";
import { TOWN_BUILDINGS_LAYOUT } from "@/lib/town-buildings";

const bodyText: React.CSSProperties = {
  fontFamily: "'IBM Plex Sans', sans-serif",
  color: "hsl(40, 22%, 88%)",
  fontSize: 14.5,
  lineHeight: 1.65,
};

const flavorQuote: React.CSSProperties = {
  fontFamily: "'MedievalSharp', serif",
  fontStyle: "italic",
  color: "hsl(40, 22%, 82%)",
  fontSize: 15,
  lineHeight: 1.6,
};

const GateModal = () => {
  return (
    <div style={{ textAlign: "center" }}>
      <p aria-hidden="true" style={{ fontSize: 38, marginBottom: 10 }}>🏰</p>
      <p
        style={{
          fontFamily: "'Press Start 2P', cursive",
          fontSize: 13,
          color: "hsl(38, 88%, 62%)",
          marginBottom: 12,
          lineHeight: 1.8,
        }}
      >
        Welcome, Traveler!
      </p>
      <p style={{ ...bodyText, marginBottom: 14 }}>
        You have entered the moonlit domain of{" "}
        <strong style={{ color: "hsl(38, 88%, 64%)" }}>{personalInfo.name}</strong> — a Computer
        Science student, Full-Stack Web Developer, and Game Creator based in {personalInfo.location}.
      </p>
      <p style={{ ...flavorQuote, marginBottom: 20 }}>
        Explore the village to uncover skills, shipped systems, artworks, and credentials.{" "}
        <span className="hide-mobile">
          Move with WASD or Arrow keys, press E or Space near landmarks, or hit Resume / Quick View anytime.
        </span>
        <span className="show-mobile-inline">
          Drag the thumbstick to move and tap ⚔️ near landmarks, or open MAP / Resume anytime.
        </span>
      </p>

      <div
        style={{
          textAlign: "left",
          background: "hsla(252, 18%, 13%, 0.85)",
          border: "1px solid hsl(250, 16%, 26%)",
          padding: "12px 14px",
        }}
      >
        <p
          style={{
            fontFamily: "'JetBrains Mono', monospace",
            fontSize: 12,
            fontWeight: 700,
            color: "hsl(150, 60%, 66%)",
            textTransform: "uppercase",
            letterSpacing: "0.08em",
            marginBottom: 10,
          }}
        >
          Village Directory (All 8 Landmarks)
        </p>
        <ul
          style={{
            listStyle: "none",
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(210px, 1fr))",
            gap: 8,
            margin: 0,
            padding: 0,
          }}
        >
          {TOWN_BUILDINGS_LAYOUT.map((item) => (
            <li
              key={item.id}
              style={{
                fontFamily: "'IBM Plex Sans', sans-serif",
                fontSize: 13,
                color: "hsl(40, 22%, 88%)",
                padding: "6px 8px",
                background: "hsla(255, 20%, 10%, 0.7)",
                border: "1px solid hsl(250, 15%, 24%)",
              }}
            >
              <span aria-hidden="true">{item.emoji}</span>{" "}
              <strong style={{ color: "hsl(38, 85%, 64%)" }}>{item.shortName}</strong>{" "}
              <span style={{ color: "hsl(250, 14%, 76%)" }}>
                — {item.id === "questboard" ? "Projects & Repos" : item.guideDesc}
              </span>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
};

export default GateModal;
