import { personalInfo, skills } from "@/data/portfolio-data";

export interface WizardTowerModalProps {
  level?: number;
  xp?: number;
  title?: string;
  nextLevelXp?: number | null;
  visitedCount?: number;
  secretsFoundCount?: number;
}

const sectionHeading: React.CSSProperties = {
  fontFamily: "'JetBrains Mono', monospace",
  fontSize: 12,
  fontWeight: 700,
  color: "hsl(38, 88%, 62%)",
  letterSpacing: "0.08em",
  marginBottom: 10,
  textTransform: "uppercase",
};

const CORE_ATTRIBUTES = [
  { code: "WEB", name: "Frontend & UI", score: 17, mod: "+3", focus: "React, TypeScript, Tailwind" },
  { code: "SRV", name: "Backend & SQL", score: 16, mod: "+3", focus: "PHP, MySQL, Laravel" },
  { code: "3D", name: "Game & 3D Art", score: 15, mod: "+2", focus: "Three.js, Unity C#, Blender" },
  { code: "SYS", name: "CS Foundations", score: 15, mod: "+2", focus: "C++, Java, Kotlin, Git" },
];

const WizardTowerModal = ({
  level = 1,
  xp = 0,
  title = "Novice Wanderer",
  nextLevelXp = 150,
  visitedCount = 0,
  secretsFoundCount = 0,
}: WizardTowerModalProps) => {
  return (
    <div style={{ display: "grid", gap: 16 }}>
      {/* Character Sheet Header Banner */}
      <div
        style={{
          background: "hsla(252, 20%, 12%, 0.92)",
          border: "1px solid hsla(38, 85%, 55%, 0.48)",
          padding: "14px 16px",
          display: "flex",
          flexWrap: "wrap",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 12,
        }}
      >
        <div>
          <p
            style={{
              fontFamily: "'JetBrains Mono', monospace",
              fontSize: 12,
              fontWeight: 700,
              color: "hsl(38, 88%, 64%)",
              letterSpacing: "0.05em",
              marginBottom: 4,
            }}
          >
            CHARACTER SHEET · {personalInfo.name.toUpperCase()}
          </p>
          <p
            style={{
              fontFamily: "'IBM Plex Sans', sans-serif",
              fontSize: 14,
              color: "hsl(40, 24%, 88%)",
            }}
          >
            Class: <strong style={{ color: "hsl(150, 60%, 66%)" }}>Full-Stack Technomancer</strong> · Rank: {title}
          </p>
        </div>

        <div
          style={{
            display: "flex",
            gap: 8,
            fontFamily: "'JetBrains Mono', monospace",
            fontSize: 12.5,
          }}
        >
          <span
            style={{
              padding: "4px 10px",
              border: "1px solid hsl(250, 16%, 30%)",
              background: "hsl(252, 18%, 15%)",
              color: "hsl(38, 88%, 64%)",
              fontVariantNumeric: "tabular-nums",
            }}
          >
            LV {level}
          </span>
          <span
            style={{
              padding: "4px 10px",
              border: "1px solid hsl(250, 16%, 30%)",
              background: "hsl(252, 18%, 15%)",
              color: "hsl(150, 60%, 66%)",
              fontVariantNumeric: "tabular-nums",
            }}
          >
            {nextLevelXp ? `${xp}/${nextLevelXp} XP` : `${xp} XP (MAX)`}
          </span>
        </div>
      </div>

      {/* Core Attributes Grid */}
      <div>
        <p style={sectionHeading}>Core Attributes</p>
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))",
            gap: 8,
          }}
        >
          {CORE_ATTRIBUTES.map((attr) => (
            <div
              key={attr.code}
              style={{
                background: "hsla(252, 18%, 13%, 0.9)",
                border: "1px solid hsl(250, 16%, 27%)",
                padding: "10px 12px",
              }}
            >
              <div
                style={{
                  display: "flex",
                  alignItems: "baseline",
                  justifyContent: "space-between",
                  marginBottom: 4,
                }}
              >
                <span
                  style={{
                    fontFamily: "'JetBrains Mono', monospace",
                    fontSize: 12,
                    fontWeight: 700,
                    color: "hsl(38, 88%, 64%)",
                  }}
                >
                  {attr.code}
                </span>
                <span
                  style={{
                    fontFamily: "'JetBrains Mono', monospace",
                    fontSize: 13,
                    fontWeight: 700,
                    color: "hsl(150, 60%, 66%)",
                    fontVariantNumeric: "tabular-nums",
                  }}
                >
                  {attr.score} ({attr.mod})
                </span>
              </div>
              <p style={{ fontSize: 13.5, fontWeight: 600, color: "hsl(40, 25%, 92%)" }}>
                {attr.name}
              </p>
              <p style={{ fontSize: 12.5, color: "hsl(250, 14%, 76%)", marginTop: 2 }}>
                {attr.focus}
              </p>
            </div>
          ))}
        </div>
      </div>

      {/* Primary Proficiencies */}
      <div
        style={{
          background: "hsla(252, 18%, 11%, 0.8)",
          border: "1px solid hsl(250, 16%, 26%)",
          padding: "12px 14px",
        }}
      >
        <p style={sectionHeading}>✨ Proficient Spellbook (Intermediate)</p>
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(175px, 1fr))",
            gap: 8,
          }}
        >
          {skills.intermediate.map((skill) => (
            <div
              key={skill}
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                padding: "7px 10px",
                background: "hsl(252, 18%, 15%)",
                border: "1px solid hsl(250, 16%, 26%)",
              }}
            >
              <span style={{ fontSize: 13.5, fontWeight: 600, color: "hsl(40, 25%, 92%)" }}>
                {skill}
              </span>
              <span
                aria-label="4 of 5 proficiency pips"
                style={{
                  fontFamily: "'JetBrains Mono', monospace",
                  fontSize: 12,
                  color: "hsl(38, 88%, 62%)",
                }}
              >
                ■■■■□
              </span>
            </div>
          ))}
        </div>
      </div>

      {/* Familiar / Studied Languages */}
      <div
        style={{
          background: "hsla(252, 18%, 11%, 0.8)",
          border: "1px solid hsl(250, 16%, 26%)",
          padding: "12px 14px",
        }}
      >
        <p style={sectionHeading}>📖 Apprentice Cantrips (Familiar / Studied)</p>
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(175px, 1fr))",
            gap: 8,
          }}
        >
          {skills.beginner.map((skill) => (
            <div
              key={skill}
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                padding: "7px 10px",
                background: "hsl(252, 18%, 15%)",
                border: "1px solid hsl(250, 16%, 26%)",
              }}
            >
              <span style={{ fontSize: 13.5, color: "hsl(40, 22%, 88%)" }}>{skill}</span>
              <span
                aria-label="2 of 5 proficiency pips"
                style={{
                  fontFamily: "'JetBrains Mono', monospace",
                  fontSize: 12,
                  color: "hsl(150, 58%, 64%)",
                }}
              >
                ■■□□□
              </span>
            </div>
          ))}
        </div>
      </div>

      {/* Equipment & Arcane Tools */}
      <div
        style={{
          background: "hsla(252, 18%, 11%, 0.8)",
          border: "1px solid hsl(250, 16%, 26%)",
          padding: "12px 14px",
        }}
      >
        <p style={sectionHeading}>🛠️ Equipped Arcane Tools &amp; Party Progress</p>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginBottom: 10 }}>
          {skills.tools.map((tool) => (
            <span
              key={tool}
              style={{
                fontFamily: "'JetBrains Mono', monospace",
                fontSize: 12,
                color: "hsl(40, 25%, 90%)",
                background: "hsl(252, 18%, 16%)",
                border: "1px solid hsl(250, 16%, 30%)",
                padding: "4px 10px",
              }}
            >
              {tool}
            </span>
          ))}
        </div>
        <p
          style={{
            fontFamily: "'JetBrains Mono', monospace",
            fontSize: 12,
            color: "hsl(250, 14%, 76%)",
          }}
        >
          Realm Log: {visitedCount}/8 landmarks discovered · {secretsFoundCount}/5 hidden curiosities found
        </p>
      </div>
    </div>
  );
};

export default WizardTowerModal;
