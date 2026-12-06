import { useEffect, useRef, useState } from "react";
import { personalInfo, type BuildingId } from "@/data/portfolio-data";
import { copyTextToClipboard } from "@/lib/clipboard";
import { SECRET_FINDS } from "@/lib/realm-progression";
import { TOWN_BUILDINGS_LAYOUT } from "@/lib/town-buildings";
import { ZONE_METADATA, type ZoneId } from "@/lib/town-zones";

interface QuestLogModalProps {
  visitedBuildings: ReadonlySet<BuildingId>;
  visitedZones: ReadonlySet<ZoneId>;
  foundSecrets?: ReadonlySet<string>;
  level?: number;
  xp?: number;
  title?: string;
  greetedByRowan: boolean;
  cloakEquipped: boolean;
  onToggleCloak: () => void;
  onJumpToBuilding: (id: BuildingId) => void;
  onOpenQuickView: () => void;
}

const modalText: React.CSSProperties = {
  fontFamily: "'IBM Plex Sans', sans-serif",
  color: "hsl(40, 22%, 88%)",
  fontSize: 14,
  lineHeight: 1.6,
};

const QuestLogModal = ({
  visitedBuildings,
  visitedZones,
  foundSecrets = new Set<string>(),
  level = 1,
  xp = 0,
  title = "Novice Wanderer",
  greetedByRowan,
  cloakEquipped,
  onToggleCloak,
  onJumpToBuilding,
  onOpenQuickView,
}: QuestLogModalProps) => {
  const [copyState, setCopyState] = useState<"idle" | "copied" | "failed">("idle");
  const [copyMsg, setCopyMsg] = useState("");
  const copyTimerRef = useRef<number | null>(null);
  const lastMsgRef = useRef("");
  const visitedCount = visitedBuildings.size;
  const totalLandmarks = TOWN_BUILDINGS_LAYOUT.length;
  const mainQuestComplete = visitedCount >= totalLandmarks;

  const outskirtZones: ZoneId[] = ["forest", "lakeside", "ruins"];
  const outskirtCount = outskirtZones.filter((z) => visitedZones.has(z)).length;

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

  const handleCopyEmail = async () => {
    if (copyTimerRef.current !== null) window.clearTimeout(copyTimerRef.current);
    const ok = await copyTextToClipboard(personalInfo.email);
    let msg = ok ? "Copied" : "Copy failed";
    if (msg === lastMsgRef.current) msg += "\u00A0";
    lastMsgRef.current = msg;
    setCopyState(ok ? "copied" : "failed");
    setCopyMsg(msg);
    copyTimerRef.current = window.setTimeout(() => {
      setCopyState("idle");
      setCopyMsg("");
    }, 2200);
  };

  return (
    <div style={{ display: "grid", gap: 18 }}>
      {/* Main Quest: Visit all 8 places */}
      <div
        style={{
          background: "hsla(252, 16%, 14%, 0.85)",
          border: mainQuestComplete
            ? "1px solid hsl(150, 55%, 45%)"
            : "1px solid hsl(250, 16%, 28%)",
          padding: "14px 16px",
        }}
      >
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            flexWrap: "wrap",
            gap: 8,
            marginBottom: 10,
          }}
        >
          <p
            style={{
              fontFamily: "'JetBrains Mono', monospace",
              fontSize: 12.5,
              fontWeight: 700,
              color: mainQuestComplete ? "hsl(150, 62%, 66%)" : "hsl(38, 88%, 62%)",
              lineHeight: 1.5,
              textTransform: "uppercase",
              letterSpacing: "0.04em",
            }}
          >
            {mainQuestComplete ? "✓" : "📜"} Main Quest: Explore All 8 Places
          </p>
          <span
            style={{
              fontFamily: "'JetBrains Mono', monospace",
              fontSize: 12.5,
              fontWeight: 700,
              color: mainQuestComplete ? "hsl(150, 62%, 66%)" : "hsl(38, 88%, 64%)",
              fontVariantNumeric: "tabular-nums",
            }}
          >
            {visitedCount}/{totalLandmarks}
          </span>
        </div>

        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(175px, 1fr))",
            gap: 8,
          }}
        >
          {TOWN_BUILDINGS_LAYOUT.map((b) => {
            const done = visitedBuildings.has(b.id);
            return (
              <button
                key={b.id}
                type="button"
                onClick={() => onJumpToBuilding(b.id)}
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  padding: "9px 12px",
                  minHeight: 40,
                  background: done
                    ? "hsla(150, 35%, 16%, 0.45)"
                    : "hsla(252, 18%, 12%, 0.85)",
                  border: "1px solid hsl(250, 16%, 28%)",
                  color: "hsl(40, 25%, 92%)",
                  fontSize: 13.5,
                  fontFamily: "'IBM Plex Sans', sans-serif",
                  cursor: "pointer",
                  textAlign: "left",
                  borderRadius: 2,
                }}
              >
                <span>
                  {b.emoji} {b.shortName}
                </span>
                <span
                  aria-label={done ? "Visited" : "Unvisited"}
                  style={{
                    fontFamily: "'JetBrains Mono', monospace",
                    color: done ? "hsl(150, 62%, 66%)" : "hsl(250, 14%, 74%)",
                  }}
                >
                  {done ? "✓" : "○"}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Outskirts & Greeter Checklist */}
      <div
        style={{
          background: "hsla(252, 16%, 14%, 0.78)",
          border: "1px solid hsl(250, 16%, 26%)",
          padding: "14px 16px",
          display: "grid",
          gap: 8,
        }}
      >
        <p
          style={{
            fontFamily: "'JetBrains Mono', monospace",
            fontSize: 12,
            fontWeight: 700,
            color: "hsl(150, 60%, 66%)",
            textTransform: "uppercase",
            letterSpacing: "0.06em",
            marginBottom: 2,
          }}
        >
          🧭 Realm Expeditions
        </p>
        <div style={{ ...modalText, fontSize: 13.5, display: "flex", justifyContent: "space-between" }}>
          <span>🧭 Speak with Rowan the Greeter</span>
          <span style={{ color: greetedByRowan ? "hsl(150, 62%, 68%)" : "hsl(250, 14%, 76%)" }}>
            {greetedByRowan ? "✓ Done" : "Pending"}
          </span>
        </div>
        <div style={{ ...modalText, fontSize: 13.5, display: "flex", justifyContent: "space-between" }}>
          <span>🗺️ Discover the 3 Outskirt Zones</span>
          <span style={{ color: outskirtCount === 3 ? "hsl(150, 62%, 68%)" : "hsl(38, 88%, 64%)" }}>
            {outskirtCount}/3
          </span>
        </div>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginTop: 2 }}>
          {outskirtZones.map((zid) => {
            const z = ZONE_METADATA[zid];
            const found = visitedZones.has(zid);
            return (
              <span
                key={zid}
                style={{
                  fontFamily: "'JetBrains Mono', monospace",
                  fontSize: 12,
                  padding: "4px 9px",
                  border: "1px solid hsl(250, 16%, 28%)",
                  background: found ? "hsla(150, 35%, 16%, 0.45)" : "hsla(252, 18%, 12%, 0.8)",
                  color: found ? "hsl(150, 62%, 68%)" : "hsl(250, 14%, 76%)",
                }}
              >
                {z.emoji} {z.name} {found ? "✓" : ""}
              </span>
            );
          })}
        </div>

        <div
          style={{
            marginTop: 8,
            paddingTop: 10,
            borderTop: "1px solid hsla(250, 16%, 28%, 0.7)",
            display: "grid",
            gap: 6,
          }}
        >
          <div style={{ ...modalText, fontSize: 13.5, display: "flex", justifyContent: "space-between" }}>
            <span>🔮 Uncover Hidden Secrets</span>
            <span
              style={{
                color:
                  foundSecrets.size === SECRET_FINDS.length
                    ? "hsl(150, 62%, 68%)"
                    : "hsl(38, 88%, 64%)",
              }}
            >
              {foundSecrets.size}/{SECRET_FINDS.length}
            </span>
          </div>
          <div style={{ display: "grid", gap: 5 }}>
            {SECRET_FINDS.map((sec) => {
              const collected = foundSecrets.has(sec.id);
              return (
                <div
                  key={sec.id}
                  style={{
                    fontFamily: "'IBM Plex Sans', sans-serif",
                    fontSize: 13,
                    padding: "6px 10px",
                    border: "1px solid hsl(250, 16%, 25%)",
                    background: collected
                      ? "hsla(150, 35%, 14%, 0.45)"
                      : "hsla(252, 18%, 11%, 0.78)",
                    color: collected ? "hsl(150, 62%, 72%)" : "hsl(250, 14%, 78%)",
                    display: "flex",
                    justifyContent: "space-between",
                    gap: 8,
                  }}
                >
                  <span>
                    {collected ? `${sec.emoji} ${sec.name}` : `❓ ${sec.hint}`}
                  </span>
                  <span style={{ fontFamily: "'JetBrains Mono', monospace", fontSize: 12 }}>
                    {collected ? "✓" : "+75 XP"}
                  </span>
                </div>
              );
            })}
          </div>
        </div>

        <p
          style={{
            fontFamily: "'JetBrains Mono', monospace",
            fontSize: 12,
            color: "hsl(38, 88%, 64%)",
            marginTop: 4,
          }}
        >
          Current Standing: LV {level} ({title}) · {xp} XP
        </p>
      </div>

      {/* Completion Reward: Royal Cloak + "Hire Me" Scroll */}
      <div
        style={{
          background: mainQuestComplete
            ? "hsla(38, 42%, 14%, 0.48)"
            : "hsla(252, 16%, 12%, 0.75)",
          border: mainQuestComplete
            ? "1px solid hsl(38, 85%, 55%)"
            : "1px dashed hsl(250, 16%, 34%)",
          padding: "14px 16px",
        }}
      >
        <p
          style={{
            fontFamily: "'JetBrains Mono', monospace",
            fontSize: 12.5,
            fontWeight: 700,
            color: mainQuestComplete ? "hsl(38, 88%, 64%)" : "hsl(250, 14%, 78%)",
            marginBottom: 8,
            lineHeight: 1.5,
          }}
        >
          {mainQuestComplete
            ? "👑 Reward Unlocked: Royal Cloak & Hire Me Scroll"
            : `🔒 Completion Reward (${totalLandmarks - visitedCount} left)`}
        </p>

        {!mainQuestComplete ? (
          <p style={{ ...modalText, fontSize: 13.5, color: "hsl(40, 18%, 84%)" }}>
            Visit all 8 town landmarks to unlock the{" "}
            <strong style={{ color: "hsl(38, 88%, 64%)" }}>Emerald &amp; Gold Royal Cloak</strong>{" "}
            for your character and the{" "}
            <strong style={{ color: "hsl(38, 88%, 64%)" }}>Hire Me Commission Scroll</strong>.
          </p>
        ) : (
          <div style={{ display: "grid", gap: 12 }}>
            <div
              style={{
                display: "flex",
                flexWrap: "wrap",
                alignItems: "center",
                justifyContent: "space-between",
                gap: 10,
                padding: "10px 12px",
                background: "hsla(255, 20%, 10%, 0.75)",
                border: "1px solid hsla(38, 85%, 55%, 0.4)",
              }}
            >
              <span style={{ ...modalText, fontSize: 13.5 }}>
                🧥 <strong>Archmage-Rogue Royal Cloak</strong> — emerald &amp; gold trim in 3D
              </span>
              <button
                type="button"
                onClick={onToggleCloak}
                style={{
                  fontFamily: "'JetBrains Mono', monospace",
                  fontSize: 12,
                  fontWeight: 700,
                  padding: "8px 12px",
                  minHeight: 40,
                  cursor: "pointer",
                  background: cloakEquipped ? "hsl(150, 48%, 26%)" : "hsl(38, 85%, 55%)",
                  color: cloakEquipped ? "hsl(40, 25%, 96%)" : "hsl(255, 20%, 8%)",
                  border: cloakEquipped
                    ? "1px solid hsl(150, 55%, 48%)"
                    : "1px solid hsl(38, 92%, 68%)",
                  borderRadius: 2,
                }}
              >
                {cloakEquipped ? "✓ Equipped" : "Equip Cloak"}
              </button>
            </div>

            <div
              style={{
                padding: "12px",
                background: "hsla(255, 20%, 10%, 0.78)",
                border: "1px solid hsla(38, 85%, 55%, 0.4)",
              }}
            >
              <p
                style={{
                  fontFamily: "'JetBrains Mono', monospace",
                  fontSize: 12,
                  fontWeight: 700,
                  color: "hsl(38, 88%, 64%)",
                  marginBottom: 8,
                }}
              >
                📜 HIRE ME — OJT &amp; JUNIOR DEV COMMISSION
              </p>
              <p style={{ ...modalText, fontSize: 13.5, marginBottom: 12 }}>
                <strong>{personalInfo.name}</strong> is seeking an OJT / Junior Software or Web
                Developer role (TypeScript, React, PHP/Laravel, SQL, C++, Unity). Based in{" "}
                {personalInfo.location}.
              </p>
              <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
                <a
                  href={`mailto:${personalInfo.email}?subject=OJT%20%2F%20Developer%20Opportunity`}
                  style={{
                    display: "inline-flex",
                    alignItems: "center",
                    padding: "8px 14px",
                    minHeight: 40,
                    background: "hsl(38, 85%, 55%)",
                    color: "hsl(255, 20%, 8%)",
                    textDecoration: "none",
                    fontFamily: "'JetBrains Mono', monospace",
                    fontSize: 12,
                    fontWeight: 700,
                    borderRadius: 2,
                  }}
                >
                  ✉ Email Shealtiel
                </a>
                <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
                  <button
                    type="button"
                    onClick={handleCopyEmail}
                    data-copied={copyState === "copied" ? "" : undefined}
                    data-failed={copyState === "failed" ? "" : undefined}
                    style={{
                      padding: "8px 12px",
                      minHeight: 40,
                      background: "hsl(252, 16%, 16%)",
                      border:
                        copyState === "copied"
                          ? "1px solid hsl(150, 58%, 52%)"
                          : copyState === "failed"
                          ? "1px solid hsl(0, 68%, 58%)"
                          : "1px solid hsl(250, 16%, 32%)",
                      color:
                        copyState === "copied"
                          ? "hsl(150, 62%, 68%)"
                          : copyState === "failed"
                          ? "hsl(0, 78%, 74%)"
                          : "hsl(40, 25%, 92%)",
                      cursor: "pointer",
                      fontFamily: "'JetBrains Mono', monospace",
                      fontSize: 12,
                      borderRadius: 2,
                    }}
                  >
                    {copyState === "copied"
                      ? "✓ Email Copied"
                      : copyState === "failed"
                      ? "✕ Copy failed"
                      : "Copy Email"}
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
                <button
                  type="button"
                  onClick={onOpenQuickView}
                  style={{
                    padding: "8px 12px",
                    minHeight: 40,
                    background: "hsl(252, 16%, 16%)",
                    border: "1px solid hsl(250, 16%, 32%)",
                    color: "hsl(150, 62%, 68%)",
                    cursor: "pointer",
                    fontFamily: "'JetBrains Mono', monospace",
                    fontSize: 12,
                    borderRadius: 2,
                  }}
                >
                  📄 Plain Resume View
                </button>
                <a
                  href={`${import.meta.env.BASE_URL}${personalInfo.resumePdf}`}
                  download={personalInfo.resumePdf}
                  style={{
                    display: "inline-flex",
                    alignItems: "center",
                    padding: "8px 12px",
                    minHeight: 40,
                    background: "hsl(252, 16%, 16%)",
                    border: "1px solid hsla(150, 50%, 46%, 0.65)",
                    color: "hsl(150, 62%, 68%)",
                    textDecoration: "none",
                    fontFamily: "'JetBrains Mono', monospace",
                    fontSize: 12,
                    borderRadius: 2,
                  }}
                >
                  ⬇ Download PDF
                </a>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default QuestLogModal;
