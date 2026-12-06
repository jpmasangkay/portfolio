import { useRef, useState, type MouseEvent } from "react";
import type { BuildingId } from "@/data/portfolio-data";
import type { VillagerDef } from "@/data/villagers";
import { triggerMobileInteract } from "@/lib/mobile-input";
import type { InteriorId, SecretFindDef } from "@/lib/realm-progression";
import {
  TOWN_BUILDINGS_LAYOUT,
  findNearestUnvisitedBuilding,
} from "@/lib/town-buildings";
import { ZONE_METADATA, type ZoneId } from "@/lib/town-zones";
import MobileThumbstick from "@/components/MobileThumbstick";
import type { InteriorActionPrompt } from "@/components/TownWorld";

interface TownOverlayProps {
  nearBuilding: { id: BuildingId; name: string; emoji: string } | null;
  nearVillager?: VillagerDef | null;
  nearSecret?: SecretFindDef | null;
  nearInteriorAction?: InteriorActionPrompt | null;
  currentInterior?: InteriorId | null;
  greetedByRowan?: boolean;
  currentZone?: ZoneId;
  zoneTransitioning?: boolean;
  level?: number;
  xp?: number;
  progressPct?: number;
  secretsFoundCount?: number;
  totalSecretsCount?: number;
  timeInfo?: { label: string; emoji: string; raining: boolean };
  nightPinned?: boolean;
  lowGraphics?: boolean;
  discoveryToast?: string | null;
  modalOpen: boolean;
  visitedBuildings: ReadonlySet<BuildingId>;
  playerPos: { x: number; z: number };
  onSelectBuilding: (buildingId: BuildingId) => void;
  onToggleQuickView: () => void;
  onOpenQuestLog?: () => void;
  onToggleNightPin?: () => void;
  onToggleLowGraphics?: () => void;
  onExitInterior?: () => void;
}

function toMinimapCoords(x: number, z: number): { mx: number; my: number } {
  // Isometric projection so minimap UP matches pressing W / screen UP
  const isoX = (x - z) * Math.SQRT1_2;
  const isoY = (x + z) * Math.SQRT1_2;
  const scale = 1.25;
  return {
    mx: 54 + isoX * scale,
    my: 54 + isoY * scale,
  };
}

function blurOnPointerClick(e: MouseEvent<HTMLButtonElement>): void {
  if (e.detail > 0) {
    e.currentTarget.blur();
  }
}

const TownOverlay = ({
  nearBuilding,
  nearVillager = null,
  nearSecret = null,
  nearInteriorAction = null,
  currentInterior = null,
  greetedByRowan = true,
  currentZone = "town",
  zoneTransitioning = false,
  level = 1,
  xp = 0,
  progressPct = 0,
  secretsFoundCount = 0,
  totalSecretsCount = 5,
  timeInfo = { label: "Midnight", emoji: "🌙", raining: false },
  nightPinned = true,
  lowGraphics = false,
  discoveryToast = null,
  modalOpen,
  visitedBuildings,
  playerPos,
  onSelectBuilding,
  onToggleQuickView,
  onOpenQuestLog,
  onToggleNightPin,
  onToggleLowGraphics,
  onExitInterior,
}: TownOverlayProps) => {
  const [guideOpen, setGuideOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const lastTouchInteractRef = useRef<number>(0);

  if (modalOpen) return null;

  const visitedCount = visitedBuildings.size;
  const totalCount = TOWN_BUILDINGS_LAYOUT.length;
  const zoneMeta = ZONE_METADATA[currentZone];
  const hasInteractTarget = Boolean(
    nearInteriorAction || nearSecret || nearVillager || nearBuilding
  );
  const nearestUnvisited = findNearestUnvisitedBuilding(
    playerPos.x,
    playerPos.z,
    visitedBuildings
  );
  const playerMapPos = toMinimapCoords(playerPos.x, playerPos.z);

  const mobileActionVerb = nearInteriorAction
    ? nearInteriorAction.actionType === "exit"
      ? "LEAVE"
      : "INSPECT"
    : nearSecret
    ? "COLLECT"
    : nearVillager
    ? "TALK"
    : nearBuilding
    ? "ENTER"
    : "INTERACT";

  const fireInteractOnce = (fromPointer: boolean) => {
    const now = performance.now();
    if (!fromPointer && now - lastTouchInteractRef.current < 350) {
      return;
    }
    if (fromPointer) {
      lastTouchInteractRef.current = now;
    }
    triggerMobileInteract();
  };

  const renderGuideList = (isMobileDrawer: boolean) => (
    <div style={{ display: "flex", flexDirection: "column", gap: isMobileDrawer ? 6 : 4 }}>
      {TOWN_BUILDINGS_LAYOUT.map((item) => {
        const visited = visitedBuildings.has(item.id);
        return (
          <button
            key={item.id}
            type="button"
            className="guide-item-btn"
            onClick={(e) => {
              blurOnPointerClick(e);
              onSelectBuilding(item.id);
              setGuideOpen(false);
            }}
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              gap: 10,
              background: visited
                ? "hsla(150, 35%, 16%, 0.42)"
                : "hsla(252, 18%, 14%, 0.85)",
              border: "1px solid hsla(250, 16%, 30%, 0.8)",
              padding: isMobileDrawer ? "10px 12px" : "7px 10px",
              minHeight: isMobileDrawer ? 44 : 34,
              cursor: "pointer",
              textAlign: "left",
              borderRadius: 2,
              width: "100%",
              transition: "border-color 0.15s ease, transform 0.1s ease, background 0.15s ease",
            }}
          >
            <span style={{ display: "flex", alignItems: "center", gap: 8, minWidth: 0 }}>
              <span
                aria-hidden="true"
                style={{
                  width: 8,
                  height: 8,
                  borderRadius: "50%",
                  background: item.beaconColorCss,
                  opacity: visited ? 0.7 : 1,
                  flexShrink: 0,
                }}
              />
              <span
                style={{
                  fontFamily: "'IBM Plex Sans', sans-serif",
                  fontSize: 12.5,
                  fontWeight: 600,
                  color: visited ? "hsl(250, 14%, 78%)" : "hsl(40, 25%, 92%)",
                  whiteSpace: "nowrap",
                }}
              >
                {item.emoji} {item.shortName}{" "}
                <span style={{ color: "hsl(250, 14%, 74%)", fontWeight: 400 }}>
                  — {item.guideDesc}
                </span>
              </span>
            </span>
            <span
              aria-label={visited ? "Visited" : "Unvisited"}
              style={{
                fontFamily: "'JetBrains Mono', monospace",
                fontSize: 12,
                fontWeight: 700,
                color: visited ? "hsl(150, 62%, 64%)" : "hsl(38, 88%, 62%)",
                marginLeft: 6,
                flexShrink: 0,
              }}
            >
              {visited ? "✓" : "→"}
            </span>
          </button>
        );
      })}
    </div>
  );

  const renderWorldSettingsToggles = (compact: boolean) => (
    <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
      {onToggleNightPin && (
        <button
          type="button"
          id={compact ? "mobile-night-pin-toggle" : "night-pin-toggle"}
          aria-pressed={nightPinned}
          onClick={(e) => {
            blurOnPointerClick(e);
            onToggleNightPin();
          }}
          title={
            nightPinned
              ? "Time pinned to midnight (click to allow day/night cycle)"
              : "Day/night cycling active (click to pin midnight)"
          }
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 10,
            minHeight: compact ? 44 : 36,
            background: nightPinned
              ? "hsla(250, 22%, 16%, 0.9)"
              : "hsla(38, 60%, 20%, 0.55)",
            border: "1px solid hsla(250, 16%, 34%, 0.85)",
            padding: "6px 10px",
            cursor: "pointer",
            fontFamily: "'JetBrains Mono', monospace",
            fontSize: 12,
            color: "hsl(40, 25%, 90%)",
            borderRadius: 2,
          }}
        >
          <span>
            {timeInfo.raining ? "🌧️" : timeInfo.emoji} {timeInfo.label}
          </span>
          <span
            style={{
              color: nightPinned ? "hsl(150, 60%, 66%)" : "hsl(38, 88%, 64%)",
              fontWeight: 600,
            }}
          >
            {nightPinned ? "📌 Night" : "↻ Cycle"}
          </span>
        </button>
      )}
      {onToggleLowGraphics && (
        <button
          type="button"
          id={compact ? "mobile-low-graphics-toggle" : "low-graphics-toggle"}
          aria-pressed={lowGraphics}
          onClick={(e) => {
            blurOnPointerClick(e);
            onToggleLowGraphics();
          }}
          title={
            lowGraphics
              ? "Low graphics enabled (click for auto quality)"
              : "Auto graphics quality (click to force Low graphics)"
          }
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 10,
            minHeight: compact ? 44 : 36,
            background: lowGraphics
              ? "hsla(38, 60%, 20%, 0.6)"
              : "hsla(250, 22%, 16%, 0.9)",
            border: "1px solid hsla(250, 16%, 34%, 0.85)",
            padding: "6px 10px",
            cursor: "pointer",
            fontFamily: "'JetBrains Mono', monospace",
            fontSize: 12,
            color: "hsl(40, 25%, 90%)",
            borderRadius: 2,
          }}
        >
          <span>⚡ Low graphics</span>
          <span
            style={{
              color: lowGraphics ? "hsl(38, 88%, 64%)" : "hsl(150, 60%, 66%)",
              fontWeight: 600,
            }}
          >
            {lowGraphics ? "ON" : "AUTO"}
          </span>
        </button>
      )}
    </div>
  );

  const renderCompassPill = (idSuffix?: string) =>
    nearestUnvisited ? (
      <button
        type="button"
        id={idSuffix ? `unvisited-compass-${idSuffix}` : "unvisited-compass"}
        onClick={(e) => {
          blurOnPointerClick(e);
          onSelectBuilding(nearestUnvisited.building.id);
        }}
        title={`Jump to ${nearestUnvisited.building.name}`}
        style={{
          display: "inline-flex",
          alignItems: "center",
          gap: 7,
          background: "hsla(255, 22%, 8%, 0.9)",
          border: "1px solid hsla(250, 16%, 32%, 0.85)",
          padding: "6px 10px",
          minHeight: 34,
          cursor: "pointer",
          borderRadius: 2,
          color: "hsl(40, 25%, 90%)",
          pointerEvents: "auto",
        }}
      >
        <span
          aria-hidden="true"
          style={{
            display: "inline-flex",
            alignItems: "center",
            justifyContent: "center",
            width: 18,
            height: 18,
            borderRadius: "50%",
            border: `1px solid ${nearestUnvisited.building.beaconColorCss}`,
            color: nearestUnvisited.building.beaconColorCss,
            fontSize: 11,
            fontWeight: 700,
            transform: `rotate(${Math.round(nearestUnvisited.angleDeg)}deg)`,
            transition: "transform 0.12s linear",
          }}
        >
          ↑
        </span>
        <span style={{ fontFamily: "'JetBrains Mono', monospace", fontSize: 12 }}>
          Next: {nearestUnvisited.building.emoji} {nearestUnvisited.building.shortName} (
          {Math.round(nearestUnvisited.distance)}m)
        </span>
      </button>
    ) : (
      <div
        style={{
          display: "inline-block",
          background: "hsla(150, 35%, 14%, 0.9)",
          border: "1px solid hsla(150, 50%, 45%, 0.65)",
          padding: "6px 10px",
          borderRadius: 2,
          fontFamily: "'JetBrains Mono', monospace",
          fontSize: 12,
          color: "hsl(150, 62%, 70%)",
        }}
      >
        ✓ All {totalCount} landmarks explored
      </div>
    );

  return (
    <div
      id="town-overlay"
      data-zone={currentZone}
      data-player-x={playerPos.x.toFixed(2)}
      data-player-z={playerPos.z.toFixed(2)}
      style={{
        position: "fixed",
        top: 0,
        left: 0,
        width: "100vw",
        height: "100dvh",
        zIndex: 10,
        pointerEvents: "none",
      }}
    >
      {/* Zone transition fog-fade vignette */}
      <div
        aria-hidden="true"
        style={{
          position: "fixed",
          inset: 0,
          pointerEvents: "none",
          zIndex: 8,
          background:
            "radial-gradient(circle at 50% 50%, hsla(255, 30%, 8%, 0.25) 0%, hsla(255, 35%, 6%, 0.88) 85%)",
          opacity: zoneTransitioning ? 1 : 0,
          transition: "opacity 0.35s ease",
        }}
      />

      {/* Top-Center Realm Header (flows vertically on mobile so compass never collides) */}
      <header className="realm-header">
        <h1
          style={{
            fontFamily: "'Press Start 2P', cursive",
            fontSize: "clamp(11px, 1.9vw, 14px)",
            color: "hsl(38, 88%, 60%)",
            textShadow: "2px 2px 0 rgba(0, 0, 0, 0.9)",
            letterSpacing: "0.1em",
            marginBottom: 4,
            lineHeight: 1.4,
          }}
        >
          🗡️ SHEALTIEL&apos;S REALM
        </h1>
        <p
          style={{
            fontFamily: "'IBM Plex Sans', sans-serif",
            fontSize: "clamp(12px, 1.4vw, 13px)",
            color: "hsl(40, 24%, 88%)",
            background: "hsla(255, 22%, 8%, 0.8)",
            border: "1px solid hsla(250, 16%, 30%, 0.7)",
            padding: "3px 10px",
            display: "inline-block",
            borderRadius: 2,
          }}
        >
          Shealtiel Masangkay · CS &amp; Full-Stack Web Developer
        </p>
        <div
          style={{
            marginTop: 5,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            gap: 6,
            flexWrap: "wrap",
          }}
        >
          <span
            id="zone-indicator"
            style={{
              fontFamily: "'JetBrains Mono', monospace",
              fontSize: 12,
              color: currentInterior ? "hsl(38, 88%, 68%)" : "hsl(150, 58%, 70%)",
              background: "hsla(255, 22%, 8%, 0.84)",
              border: currentInterior
                ? "1px solid hsla(38, 85%, 55%, 0.6)"
                : "1px solid hsla(150, 38%, 40%, 0.6)",
              padding: "3px 9px",
              display: "inline-block",
              borderRadius: 2,
              letterSpacing: "0.02em",
            }}
          >
            {currentInterior === "tavern"
              ? "🍺 Inside The Tavern — Walk up to the Dossier Desk"
              : currentInterior === "wizard"
              ? "🧙 Inside Wizard's Tower — Inspect the Arcane Tome"
              : `${zoneMeta.emoji} ${zoneMeta.name} — ${zoneMeta.subtitle}`}
          </span>

          {currentInterior && onExitInterior && (
            <button
              type="button"
              id="exit-interior-btn"
              onClick={(e) => {
                blurOnPointerClick(e);
                onExitInterior();
              }}
              style={{
                fontFamily: "'JetBrains Mono', monospace",
                fontSize: 12,
                fontWeight: 700,
                color: "hsl(255, 20%, 8%)",
                background: "hsl(38, 85%, 55%)",
                border: "1px solid hsl(38, 90%, 66%)",
                padding: "6px 12px",
                minHeight: 36,
                borderRadius: 2,
                cursor: "pointer",
                pointerEvents: "auto",
              }}
            >
              🚪 Leave Room
            </button>
          )}
        </div>

        {/* Mobile compass stays in normal header flow — zero overlap with zone banner */}
        <div className="show-mobile mobile-compass-row" style={{ marginTop: 6, justifyContent: "center" }}>
          {renderCompassPill("mobile")}
        </div>
      </header>

      {/* Discovery Toast Banner (Secrets / Level Up) */}
      {discoveryToast && (
        <div
          id="discovery-toast"
          role="status"
          aria-live="polite"
          style={{
            position: "fixed",
            top: "clamp(112px, 16vh, 148px)",
            left: "50%",
            transform: "translateX(-50%)",
            zIndex: 28,
            maxWidth: "calc(100vw - 24px)",
            background: "hsla(255, 22%, 8%, 0.95)",
            border: "1px solid hsl(38, 85%, 55%)",
            padding: "8px 14px",
            fontFamily: "'JetBrains Mono', monospace",
            fontSize: 12.5,
            color: "hsl(38, 88%, 70%)",
            textAlign: "center",
            pointerEvents: "none",
            whiteSpace: "normal",
            borderRadius: 2,
            boxShadow: "0 6px 20px rgba(0, 0, 0, 0.65)",
          }}
        >
          {discoveryToast}
        </div>
      )}

      {/* Desktop Top-Left Compact Status Chip + Collapsible World Settings Popover */}
      <div className="status-hud hide-mobile" style={{ pointerEvents: "auto" }}>
        <div
          style={{
            background: "hsla(255, 22%, 8%, 0.9)",
            border: "1px solid hsla(250, 16%, 32%, 0.85)",
            padding: "7px 10px",
            borderRadius: 2,
            display: "flex",
            flexDirection: "column",
            gap: 6,
            boxShadow: "0 4px 16px rgba(0, 0, 0, 0.45)",
          }}
        >
          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              gap: 10,
              fontFamily: "'JetBrains Mono', monospace",
              fontSize: 12,
              fontVariantNumeric: "tabular-nums",
            }}
          >
            <span id="hud-level" style={{ color: "hsl(38, 88%, 64%)", fontWeight: 700 }}>
              ⭐ LV {level}
            </span>
            <span style={{ color: "hsl(250, 14%, 76%)" }}>{xp} XP</span>
            <span id="hud-secrets" style={{ color: "hsl(180, 68%, 70%)" }}>
              🔮 {secretsFoundCount}/{totalSecretsCount}
            </span>
            {(onToggleNightPin || onToggleLowGraphics) && (
              <button
                type="button"
                id="world-settings-toggle"
                aria-expanded={settingsOpen}
                aria-controls="world-settings-panel"
                aria-label="Toggle world display settings"
                onClick={(e) => {
                  blurOnPointerClick(e);
                  setSettingsOpen((s) => !s);
                }}
                style={{
                  background: settingsOpen
                    ? "hsla(38, 85%, 55%, 0.2)"
                    : "hsla(252, 18%, 16%, 0.9)",
                  border: settingsOpen
                    ? "1px solid hsl(38, 85%, 55%)"
                    : "1px solid hsla(250, 16%, 34%, 0.85)",
                  color: settingsOpen ? "hsl(38, 88%, 66%)" : "hsl(40, 22%, 88%)",
                  fontFamily: "'JetBrains Mono', monospace",
                  fontSize: 12,
                  padding: "3px 8px",
                  minHeight: 28,
                  borderRadius: 2,
                  cursor: "pointer",
                }}
              >
                ⚙ {settingsOpen ? "✕" : "World"}
              </button>
            )}
          </div>
          <div
            aria-hidden="true"
            style={{
              width: "100%",
              height: 3,
              background: "hsl(252, 16%, 18%)",
              overflow: "hidden",
            }}
          >
            <div
              style={{
                width: `${progressPct}%`,
                height: "100%",
                background: "hsl(38, 85%, 55%)",
                transition: "width 0.3s ease",
              }}
            />
          </div>
          {settingsOpen && (onToggleNightPin || onToggleLowGraphics) && (
            <div id="world-settings-panel" style={{ paddingTop: 2 }}>
              {renderWorldSettingsToggles(false)}
            </div>
          )}
        </div>
      </div>

      {/* Top-Right: Primary Recruiter CTA + Quests + Mobile Map/Settings Drawer */}
      <div
        className="top-right-hud"
        style={{
          position: "absolute",
          pointerEvents: "auto",
          zIndex: 22,
          display: "flex",
          flexDirection: "column",
          alignItems: "flex-end",
          gap: 8,
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
          {onOpenQuestLog && (
            <button
              type="button"
              id="quest-log-toggle"
              onClick={(e) => {
                blurOnPointerClick(e);
                onOpenQuestLog();
              }}
              aria-label={`Open Quest Log (${visitedCount} of ${totalCount} visited)`}
              className="top-hud-btn"
              style={{
                fontFamily: "'JetBrains Mono', monospace",
                fontSize: 12,
                fontWeight: 600,
                color:
                  visitedCount >= totalCount
                    ? "hsl(150, 62%, 70%)"
                    : "hsl(40, 25%, 90%)",
                background: "hsla(255, 22%, 8%, 0.92)",
                border:
                  visitedCount >= totalCount
                    ? "1px solid hsla(150, 55%, 45%, 0.8)"
                    : "1px solid hsla(250, 16%, 34%, 0.85)",
                padding: "8px 12px",
                minHeight: 40,
                cursor: "pointer",
                borderRadius: 2,
                whiteSpace: "nowrap",
                boxShadow: "0 4px 14px rgba(0, 0, 0, 0.45)",
                transition: "border-color 0.15s ease, background 0.15s ease",
              }}
            >
              <span className="hide-mobile">
                📒 Quests ({visitedCount}/{totalCount})
              </span>
              <span className="show-mobile-inline">
                📒 {visitedCount}/{totalCount}
              </span>
            </button>
          )}

          <button
            type="button"
            id="quick-view-toggle"
            aria-label="Open Resume Quick View"
            onClick={(e) => {
              blurOnPointerClick(e);
              onToggleQuickView();
            }}
            className="top-hud-btn top-hud-primary"
            style={{
              fontFamily: "'IBM Plex Sans', sans-serif",
              fontSize: 13,
              fontWeight: 700,
              color: "hsl(255, 20%, 8%)",
              background: "hsl(38, 85%, 55%)",
              border: "1px solid hsl(38, 92%, 68%)",
              padding: "8px 14px",
              minHeight: 40,
              cursor: "pointer",
              borderRadius: 2,
              whiteSpace: "nowrap",
              boxShadow: "0 4px 16px rgba(0, 0, 0, 0.5)",
              transition: "background 0.15s ease, transform 0.1s ease",
            }}
          >
            <span className="hide-mobile">📄 Resume / Quick View</span>
            <span className="show-mobile-inline">📄 Resume</span>
          </button>

          <button
            type="button"
            id="mobile-map-toggle"
            className="show-mobile top-hud-btn"
            aria-expanded={guideOpen}
            aria-controls="mobile-guide-panel"
            onClick={(e) => {
              blurOnPointerClick(e);
              setGuideOpen(!guideOpen);
            }}
            style={{
              alignItems: "center",
              justifyContent: "center",
              gap: 4,
              background: guideOpen
                ? "hsla(38, 85%, 55%, 0.22)"
                : "hsla(255, 22%, 8%, 0.92)",
              border: guideOpen
                ? "1px solid hsl(38, 85%, 55%)"
                : "1px solid hsla(250, 16%, 34%, 0.85)",
              padding: "8px 10px",
              minHeight: 44,
              minWidth: 44,
              fontFamily: "'JetBrains Mono', monospace",
              fontSize: 12,
              fontWeight: 600,
              color: guideOpen ? "hsl(38, 88%, 64%)" : "hsl(40, 24%, 90%)",
              cursor: "pointer",
              borderRadius: 2,
              touchAction: "manipulation",
              whiteSpace: "nowrap",
            }}
          >
            🗺️ {guideOpen ? "✕" : "MAP"}
          </button>
        </div>

        {/* Desktop nearest unvisited compass */}
        <div className="hide-mobile">{renderCompassPill()}</div>

        {/* Mobile collapsible Landmarks + Status + World Settings drawer */}
        {guideOpen && (
          <nav
            id="mobile-guide-panel"
            aria-label="Town landmarks and settings"
            className="show-mobile"
            style={{
              position: "relative",
              zIndex: 30,
              flexDirection: "column",
              gap: 10,
              background: "hsla(255, 22%, 8%, 0.97)",
              border: "1px solid hsla(38, 85%, 55%, 0.45)",
              padding: "12px",
              borderRadius: 2,
              boxShadow: "0 12px 32px rgba(0, 0, 0, 0.78)",
              width: "min(310px, calc(100vw - 16px))",
              maxHeight: "calc(100dvh - 80px)",
              overflowY: "auto",
            }}
          >
            <div
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                fontFamily: "'JetBrains Mono', monospace",
                fontSize: 12,
                color: "hsl(38, 88%, 64%)",
                borderBottom: "1px solid hsla(250, 16%, 28%, 0.75)",
                paddingBottom: 8,
              }}
            >
              <span>⭐ LV {level} · {xp} XP</span>
              <span style={{ color: "hsl(180, 68%, 70%)" }}>
                🔮 {secretsFoundCount}/{totalSecretsCount}
              </span>
            </div>

            <p
              style={{
                fontFamily: "'JetBrains Mono', monospace",
                fontSize: 11.5,
                fontWeight: 700,
                color: "hsl(38, 88%, 62%)",
                letterSpacing: "0.06em",
                textTransform: "uppercase",
              }}
            >
              Tap a landmark ({visitedCount}/{totalCount})
            </p>
            {renderGuideList(true)}

            {(onToggleNightPin || onToggleLowGraphics) && (
              <div
                style={{
                  borderTop: "1px solid hsla(250, 16%, 28%, 0.75)",
                  paddingTop: 10,
                }}
              >
                <p
                  style={{
                    fontFamily: "'JetBrains Mono', monospace",
                    fontSize: 11.5,
                    fontWeight: 700,
                    color: "hsl(250, 14%, 76%)",
                    letterSpacing: "0.06em",
                    textTransform: "uppercase",
                    marginBottom: 6,
                  }}
                >
                  World Settings
                </p>
                {renderWorldSettingsToggles(true)}
              </div>
            )}
          </nav>
        )}
      </div>

      {/* Interaction Prompt (tappable on both desktop & touch!) */}
      {hasInteractTarget && (
        <div
          id="interaction-prompt"
          style={{
            position: "absolute",
            bottom: "clamp(160px, 24vh, 225px)",
            left: "50%",
            transform: "translateX(-50%)",
            textAlign: "center",
            animation: "fadeInUp 0.25s ease-out",
            zIndex: 15,
            maxWidth: "calc(100vw - 24px)",
            pointerEvents: "auto",
          }}
        >
          <button
            type="button"
            onClick={(e) => {
              blurOnPointerClick(e);
              fireInteractOnce(false);
            }}
            style={{
              background: "hsla(255, 22%, 8%, 0.94)",
              border: nearInteriorAction
                ? "2px solid hsl(275, 70%, 66%)"
                : nearSecret
                ? "2px solid hsl(185, 75%, 60%)"
                : nearVillager
                ? "2px solid hsl(150, 58%, 54%)"
                : "2px solid hsl(38, 85%, 55%)",
              padding: "12px 20px",
              borderRadius: 2,
              boxShadow: "0 10px 28px rgba(0, 0, 0, 0.72)",
              cursor: "pointer",
              textAlign: "center",
              color: "inherit",
            }}
          >
            <p
              style={{
                fontFamily: "'IBM Plex Sans', sans-serif",
                fontSize: "clamp(13px, 2.2vw, 15px)",
                fontWeight: 700,
                color: "hsl(40, 26%, 92%)",
                marginBottom: 4,
              }}
            >
              {nearInteriorAction
                ? `${nearInteriorAction.emoji} ${nearInteriorAction.label}`
                : nearSecret
                ? `${nearSecret.emoji} Secret Find: ${nearSecret.name}`
                : nearVillager
                ? `${nearVillager.emoji} ${nearVillager.name} — ${nearVillager.role}`
                : `${nearBuilding?.emoji} ${nearBuilding?.name}`}
            </p>
            {!nearInteriorAction && !nearSecret && nearVillager?.isGreeter && !greetedByRowan && (
              <p
                style={{
                  fontFamily: "'IBM Plex Sans', sans-serif",
                  fontSize: 13,
                  color: "hsl(40, 22%, 86%)",
                  marginBottom: 5,
                }}
              >
                Welcome! Walk with WASD / Thumbstick — talk with me for controls &amp; tips.
              </p>
            )}
            <p
              style={{
                fontFamily: "'JetBrains Mono', monospace",
                fontSize: 12,
                fontWeight: 700,
                color: nearInteriorAction
                  ? "hsl(275, 78%, 76%)"
                  : nearSecret
                  ? "hsl(185, 78%, 68%)"
                  : nearVillager
                  ? "hsl(150, 62%, 66%)"
                  : "hsl(38, 88%, 62%)",
                letterSpacing: "0.06em",
              }}
            >
              <span className="hide-mobile">
                {nearInteriorAction
                  ? nearInteriorAction.actionType === "exit"
                    ? "PRESS [E] / [SPACE] OR CLICK TO LEAVE ROOM"
                    : "PRESS [E] / [SPACE] OR CLICK TO INSPECT"
                  : nearSecret
                  ? "PRESS [E] / [SPACE] OR CLICK TO COLLECT (+75 XP)"
                  : nearVillager
                  ? "PRESS [E] / [SPACE] OR CLICK TO TALK"
                  : nearBuilding && (nearBuilding.id === "tavern" || nearBuilding.id === "wizard")
                  ? "PRESS [E] / [SPACE] OR CLICK TO STEP INSIDE"
                  : "PRESS [E] / [SPACE] OR CLICK TO ENTER"}
              </span>
              <span className="show-mobile-inline">
                {nearInteriorAction
                  ? nearInteriorAction.actionType === "exit"
                    ? "TAP HERE OR ⚔️ TO LEAVE"
                    : "TAP HERE OR ⚔️ TO INSPECT"
                  : nearSecret
                  ? "TAP HERE OR ⚔️ TO COLLECT"
                  : nearVillager
                  ? "TAP HERE OR ⚔️ TO TALK"
                  : nearBuilding && (nearBuilding.id === "tavern" || nearBuilding.id === "wizard")
                  ? "TAP HERE OR ⚔️ TO STEP INSIDE"
                  : "TAP HERE OR ⚔️ TO ENTER"}
              </span>
            </p>
          </button>
        </div>
      )}

      {/* Sleek Single-Row Controls Hint (Desktop Only) */}
      <div
        className="hide-mobile"
        style={{
          position: "absolute",
          bottom: 16,
          left: 16,
        }}
      >
        <div
          style={{
            background: "hsla(255, 22%, 8%, 0.84)",
            border: "1px solid hsla(250, 16%, 30%, 0.75)",
            padding: "7px 12px",
            borderRadius: 2,
          }}
        >
          <p
            style={{
              fontFamily: "'JetBrains Mono', monospace",
              fontSize: 12,
              color: "hsl(40, 20%, 84%)",
              lineHeight: 1.45,
            }}
          >
            Click Buildings / Ground · WASD Move · E / Space Interact · Shift+R Resume · Esc Close
          </p>
        </div>
      </div>

      {/* Desktop Compact Minimap + Collapsible Landmarks Guide (keeps 3D world open!) */}
      <div
        className="hide-mobile"
        style={{
          position: "absolute",
          bottom: 16,
          right: 16,
          pointerEvents: "auto",
          display: "flex",
          flexDirection: "column",
          alignItems: "flex-end",
          gap: 8,
        }}
      >
        {guideOpen && (
          <nav
            id="desktop-guide-panel"
            aria-label="Town landmarks"
            style={{
              background: "hsla(255, 22%, 8%, 0.95)",
              border: "1px solid hsla(38, 85%, 55%, 0.45)",
              padding: "10px 12px",
              borderRadius: 2,
              boxShadow: "0 10px 28px rgba(0, 0, 0, 0.65)",
              minWidth: 268,
            }}
          >
            <p
              style={{
                fontFamily: "'JetBrains Mono', monospace",
                fontSize: 11.5,
                fontWeight: 700,
                color: "hsl(38, 88%, 62%)",
                marginBottom: 8,
                letterSpacing: "0.06em",
                textTransform: "uppercase",
              }}
            >
              🗺️ Jump to Landmark ({visitedCount}/{totalCount})
            </p>
            {renderGuideList(false)}
          </nav>
        )}

        {/* Isometric Minimap */}
        <div
          style={{
            background: "hsla(255, 22%, 8%, 0.9)",
            border: "1px solid hsla(250, 16%, 32%, 0.85)",
            padding: 8,
            borderRadius: 2,
            boxShadow: "0 6px 18px rgba(0, 0, 0, 0.55)",
          }}
        >
          <svg
            width={108}
            height={108}
            viewBox="0 0 108 108"
            role="img"
            aria-label={`Town minimap: ${visitedCount} of ${totalCount} landmarks visited`}
          >
            <rect x={0} y={0} width={108} height={108} fill="#121428" stroke="#2d3048" strokeWidth={1} />
            {(() => {
              const nw = toMinimapCoords(-18, -16);
              const ne = toMinimapCoords(18, -16);
              const se = toMinimapCoords(18, 18);
              const sw = toMinimapCoords(-18, 18);
              const nEnd = toMinimapCoords(0, -29);
              const sEnd = toMinimapCoords(0, 19);
              const wEnd = toMinimapCoords(-28, 0);
              const eEnd = toMinimapCoords(29, 0);
              const forestGlade = toMinimapCoords(-28, 9);
              const lakeside = toMinimapCoords(32, 0);
              const ruins = toMinimapCoords(0, -29);
              return (
                <>
                  <polygon
                    points={`${nw.mx},${nw.my} ${ne.mx},${ne.my} ${se.mx},${se.my} ${sw.mx},${sw.my}`}
                    fill="#1b2b22"
                    stroke="#53506a"
                    strokeWidth={1.25}
                  />
                  <circle cx={forestGlade.mx} cy={forestGlade.my} r={5.5} fill="#1f4933" stroke="#356e4e" strokeWidth={0.8} opacity={0.9}>
                    <title>Whispering Forest Glade (West)</title>
                  </circle>
                  <circle cx={lakeside.mx} cy={lakeside.my} r={6} fill="#1d4d7a" stroke="#397cb8" strokeWidth={0.8} opacity={0.9}>
                    <title>Moonlit Lakeside (East)</title>
                  </circle>
                  <circle cx={ruins.mx} cy={ruins.my} r={5} fill="#463a4f" stroke="#7d698c" strokeWidth={0.8} opacity={0.9}>
                    <title>Ruined Hilltop (North)</title>
                  </circle>
                  <line x1={nEnd.mx} y1={nEnd.my} x2={sEnd.mx} y2={sEnd.my} stroke="#61564a" strokeWidth={2} strokeDasharray="2 1.5" opacity={0.75} />
                  <line x1={wEnd.mx} y1={wEnd.my} x2={eEnd.mx} y2={eEnd.my} stroke="#61564a" strokeWidth={2} strokeDasharray="2 1.5" opacity={0.75} />
                </>
              );
            })()}
            {/* Building pins (decorative in AT; full keyboard access lives in Landmarks nav) */}
            {TOWN_BUILDINGS_LAYOUT.map((b) => {
              const { mx, my } = toMinimapCoords(b.x, b.z);
              const visited = visitedBuildings.has(b.id);
              return (
                <g
                  key={b.id}
                  aria-hidden="true"
                  onClick={() => onSelectBuilding(b.id)}
                  style={{ cursor: "pointer" }}
                >
                  <title>{`${b.name} (${visited ? "Visited" : "Unvisited"})`}</title>
                  {!visited && (
                    <circle
                      cx={mx}
                      cy={my}
                      r={5.2}
                      fill="none"
                      stroke={b.beaconColorCss}
                      strokeWidth={0.9}
                      opacity={0.75}
                    />
                  )}
                  <circle
                    cx={mx}
                    cy={my}
                    r={3.2}
                    fill={visited ? "#3b8a64" : b.beaconColorCss}
                    stroke="#0d0e1a"
                    strokeWidth={1}
                  />
                </g>
              );
            })}
            <circle cx={playerMapPos.mx} cy={playerMapPos.my} r={3.3} fill="#f0c248" stroke="#ffffff" strokeWidth={1.2} />
          </svg>
        </div>

        {/* Toggle Landmarks List Button */}
        <button
          type="button"
          id="desktop-guide-toggle"
          aria-expanded={guideOpen}
          aria-controls="desktop-guide-panel"
          onClick={(e) => {
            blurOnPointerClick(e);
            setGuideOpen((open) => !open);
          }}
          className="top-hud-btn"
          style={{
            background: guideOpen
              ? "hsla(38, 85%, 55%, 0.18)"
              : "hsla(255, 22%, 8%, 0.92)",
            border: guideOpen
              ? "1px solid hsl(38, 85%, 55%)"
              : "1px solid hsla(250, 16%, 34%, 0.85)",
            padding: "8px 12px",
            minHeight: 38,
            borderRadius: 2,
            color: guideOpen ? "hsl(38, 88%, 64%)" : "hsl(40, 25%, 90%)",
            fontFamily: "'JetBrains Mono', monospace",
            fontSize: 12,
            fontWeight: 600,
            cursor: "pointer",
            boxShadow: "0 4px 14px rgba(0, 0, 0, 0.45)",
          }}
        >
          🗺️ Landmarks ({visitedCount}/{totalCount}) {guideOpen ? "▾" : "▴"}
        </button>
      </div>

      {/* ========== MOBILE: Virtual Drag Thumbstick (clean bottom-left, zero collisions) ========== */}
      <div
        className="show-mobile"
        style={{
          position: "absolute",
          bottom: "max(18px, env(safe-area-inset-bottom, 0px))",
          left: 16,
          pointerEvents: "auto",
          touchAction: "none",
          zIndex: 20,
          flexDirection: "column",
          alignItems: "center",
          gap: 4,
        }}
      >
        <MobileThumbstick />
        <span
          aria-hidden="true"
          style={{
            fontFamily: "'JetBrains Mono', monospace",
            fontSize: 11,
            fontWeight: 600,
            color: "hsl(40, 22%, 86%)",
            background: "hsla(255, 22%, 8%, 0.78)",
            padding: "1px 6px",
            borderRadius: 2,
          }}
        >
          MOVE
        </span>
      </div>

      {/* Mobile Interact Button (clean bottom-right with accessible label + keyboard support) */}
      <div
        className="show-mobile"
        style={{
          position: "absolute",
          bottom: "max(22px, env(safe-area-inset-bottom, 0px))",
          right: 16,
          pointerEvents: "auto",
          touchAction: "none",
          zIndex: 20,
          flexDirection: "column",
          alignItems: "center",
          gap: 5,
        }}
      >
        <button
          type="button"
          id="mobile-interact-btn"
          aria-label={
            nearInteriorAction
              ? nearInteriorAction.label
              : nearSecret
              ? `Collect ${nearSecret.name}`
              : nearVillager
              ? "Talk to nearby villager"
              : "Interact with nearby building"
          }
          onPointerDown={(e) => {
            e.preventDefault();
            fireInteractOnce(true);
          }}
          onClick={() => fireInteractOnce(false)}
          onContextMenu={(e) => e.preventDefault()}
          style={{
            width: 68,
            height: 68,
            borderRadius: "50%",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            background: hasInteractTarget
              ? "hsla(38, 85%, 55%, 0.28)"
              : "hsla(255, 22%, 10%, 0.84)",
            border: hasInteractTarget
              ? nearSecret
                ? "3px solid hsl(185, 75%, 60%)"
                : nearVillager
                ? "3px solid hsl(150, 58%, 54%)"
                : "3px solid hsl(38, 85%, 55%)"
              : "2px solid hsla(250, 18%, 42%, 0.85)",
            color: hasInteractTarget
              ? nearSecret
                ? "hsl(185, 78%, 68%)"
                : nearVillager
                ? "hsl(150, 64%, 66%)"
                : "hsl(38, 88%, 64%)"
              : "hsl(40, 22%, 84%)",
            fontSize: 22,
            cursor: "pointer",
            touchAction: "none",
            userSelect: "none",
            WebkitUserSelect: "none",
            WebkitTapHighlightColor: "transparent",
            boxShadow: "0 6px 18px rgba(0, 0, 0, 0.55)",
            transition: "border-color 0.15s ease, background 0.15s ease, color 0.15s ease",
            padding: 0,
          }}
        >
          ⚔️
        </button>
        <span
          aria-hidden="true"
          style={{
            fontFamily: "'JetBrains Mono', monospace",
            fontSize: 11,
            fontWeight: 700,
            color: hasInteractTarget ? "hsl(38, 88%, 64%)" : "hsl(40, 22%, 86%)",
            background: "hsla(255, 22%, 8%, 0.82)",
            padding: "1px 6px",
            borderRadius: 2,
          }}
        >
          {mobileActionVerb}
        </span>
      </div>

      {/* Responsive styles */}
      <style>{`
        @keyframes fadeInUp {
          from { opacity: 0; transform: translateX(-50%) translateY(8px); }
          to { opacity: 1; transform: translateX(-50%) translateY(0); }
        }
        .realm-header {
          position: absolute;
          top: 14px;
          left: 50%;
          transform: translateX(-50%);
          text-align: center;
          width: max-content;
          max-width: calc(100vw - 24px);
          z-index: 16;
        }
        .top-right-hud {
          top: 16px;
          right: 16px;
        }
        .status-hud {
          position: fixed;
          top: 64px;
          left: 16px;
          z-index: 20;
        }
        .guide-item-btn:hover,
        .top-hud-btn:not(.top-hud-primary):hover,
        #unvisited-compass:hover,
        #unvisited-compass-mobile:hover,
        #night-pin-toggle:hover,
        #low-graphics-toggle:hover,
        #world-settings-toggle:hover {
          border-color: hsl(38, 85%, 55%) !important;
        }
        .top-hud-primary:hover {
          background: hsl(38, 92%, 62%) !important;
        }
        .guide-item-btn:hover {
          transform: translateX(-2px);
        }
        .guide-item-btn:active,
        .top-hud-btn:active,
        #unvisited-compass:active,
        #night-pin-toggle:active,
        #low-graphics-toggle:active,
        #exit-interior-btn:active {
          transform: scale(0.98);
        }
        .show-mobile { display: none !important; }
        .hide-mobile { display: flex; }
        @media (max-width: 768px), (pointer: coarse) {
          .show-mobile { display: flex !important; }
          .hide-mobile { display: none !important; }
          .realm-header {
            top: 64px;
            width: calc(100vw - 16px);
          }
          .top-right-hud {
            top: 8px;
            right: 8px;
          }
          .top-hud-btn {
            min-height: 44px !important;
            padding: 8px 10px !important;
            font-size: 12px !important;
          }
        }
      `}</style>
    </div>
  );
};

export default TownOverlay;
