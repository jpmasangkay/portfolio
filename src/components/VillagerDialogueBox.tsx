import { useEffect, useId, useRef } from "react";
import type { VillagerDef } from "@/data/villagers";

interface VillagerDialogueBoxProps {
  villager: VillagerDef;
  lineIndex: number;
  onNext: () => void;
  onClose: () => void;
}

const VillagerDialogueBox = ({
  villager,
  lineIndex,
  onNext,
  onClose,
}: VillagerDialogueBoxProps) => {
  const speakerId = useId();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const nextBtnRef = useRef<HTMLButtonElement>(null);
  const closeBtnRef = useRef<HTMLButtonElement>(null);
  const onNextRef = useRef(onNext);
  const onCloseRef = useRef(onClose);

  useEffect(() => {
    onNextRef.current = onNext;
    onCloseRef.current = onClose;
  }, [onNext, onClose]);

  useEffect(() => {
    const prevFocus = document.activeElement as HTMLElement | null;
    const dialog = dialogRef.current;

    if (dialog) {
      if (typeof dialog.showModal === "function" && !dialog.open) {
        dialog.showModal();
      } else {
        dialog.setAttribute("open", "");
      }
    }
    nextBtnRef.current?.focus();

    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        onCloseRef.current();
        return;
      }

      const key = e.key.toLowerCase();
      if (key === "e") {
        if (!e.repeat) {
          e.preventDefault();
          onNextRef.current();
        }
        return;
      }

      if ((e.key === " " || e.key === "Enter") && !e.repeat) {
        // Let focused buttons (especially Close) execute their own native activation
        if (document.activeElement === closeBtnRef.current || document.activeElement === nextBtnRef.current) {
          return;
        }
        e.preventDefault();
        onNextRef.current();
      }
    };

    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
      if (dialog?.open && typeof dialog.close === "function") {
        dialog.returnValue = "";
        dialog.close();
      }
      if (prevFocus && typeof prevFocus.focus === "function" && prevFocus.isConnected) {
        prevFocus.focus();
      }
    };
  }, []);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    let pressedOutside = false;
    const isOutside = (e: PointerEvent) => {
      const r = dialog.getBoundingClientRect();
      return (
        e.clientX < r.left ||
        e.clientX > r.right ||
        e.clientY < r.top ||
        e.clientY > r.bottom
      );
    };
    const onPointerDown = (e: PointerEvent) => {
      if (!("closedBy" in HTMLDialogElement.prototype) && e.target === dialog) {
        pressedOutside = isOutside(e);
      } else {
        pressedOutside = false;
      }
    };
    const onPointerUp = (e: PointerEvent) => {
      if (
        !("closedBy" in HTMLDialogElement.prototype) &&
        e.target === dialog &&
        pressedOutside &&
        isOutside(e)
      ) {
        onCloseRef.current();
      }
      pressedOutside = false;
    };
    const onNativeClose = () => {
      dialog.returnValue = "";
    };

    dialog.addEventListener("close", onNativeClose);
    dialog.addEventListener("pointerdown", onPointerDown);
    dialog.addEventListener("pointerup", onPointerUp);
    return () => {
      dialog.removeEventListener("close", onNativeClose);
      dialog.removeEventListener("pointerdown", onPointerDown);
      dialog.removeEventListener("pointerup", onPointerUp);
    };
  }, []);

  const currentLine = villager.lines[lineIndex % villager.lines.length];

  return (
    <dialog
      ref={dialogRef}
      id="villager-dialogue-box"
      aria-modal="true"
      aria-labelledby={speakerId}
      {...({ closedby: "any" } as Record<string, string>)}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      style={{
        position: "fixed",
        left: "50%",
        top: "auto",
        bottom: "clamp(132px, 20vh, 180px)",
        transform: "translateX(-50%)",
        margin: 0,
        width: "min(92vw, 540px)",
        maxWidth: "none",
        background: "hsla(255, 22%, 8%, 0.97)",
        border: "2px solid hsl(38, 85%, 55%)",
        borderRadius: 2,
        boxShadow: "0 14px 36px rgba(0, 0, 0, 0.78)",
        padding: "16px 18px",
        color: "hsl(40, 26%, 92%)",
        overflow: "visible",
      }}
    >
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 10,
          marginBottom: 10,
        }}
      >
        <p
          id={speakerId}
          style={{
            fontFamily: "'IBM Plex Sans', sans-serif",
            fontSize: 15,
            fontWeight: 700,
            color: "hsl(38, 88%, 62%)",
            lineHeight: 1.4,
            margin: 0,
          }}
        >
          {villager.emoji} {villager.name}{" "}
          <span
            style={{
              fontFamily: "'JetBrains Mono', monospace",
              color: "hsl(150, 62%, 68%)",
              fontSize: 12,
              fontWeight: 500,
            }}
          >
            — {villager.role}
          </span>
        </p>
        <span
          style={{
            fontFamily: "'JetBrains Mono', monospace",
            fontSize: 12,
            color: "hsl(250, 14%, 74%)",
            fontVariantNumeric: "tabular-nums",
          }}
        >
          {(lineIndex % villager.lines.length) + 1}/{villager.lines.length}
        </span>
      </div>

      <p
        style={{
          fontFamily: "'IBM Plex Sans', sans-serif",
          fontSize: 15,
          lineHeight: 1.6,
          color: "hsl(40, 25%, 92%)",
          marginBottom: 14,
        }}
      >
        &ldquo;{currentLine}&rdquo;
      </p>

      <div style={{ display: "flex", justifyContent: "flex-end", gap: 8 }}>
        <button
          ref={nextBtnRef}
          type="button"
          onClick={onNext}
          style={{
            fontFamily: "'JetBrains Mono', monospace",
            fontSize: 12.5,
            fontWeight: 700,
            color: "hsl(255, 20%, 8%)",
            background: "hsl(38, 85%, 55%)",
            border: "1px solid hsl(38, 92%, 68%)",
            padding: "8px 16px",
            minHeight: 44,
            borderRadius: 2,
            cursor: "pointer",
          }}
        >
          {lineIndex + 1 < villager.lines.length ? "Next →" : "Done ✓"}
        </button>
        <button
          ref={closeBtnRef}
          type="button"
          onClick={onClose}
          style={{
            fontFamily: "'JetBrains Mono', monospace",
            fontSize: 12.5,
            fontWeight: 600,
            color: "hsl(40, 25%, 90%)",
            background: "hsl(252, 16%, 16%)",
            border: "1px solid hsl(250, 16%, 34%)",
            padding: "8px 16px",
            minHeight: 44,
            borderRadius: 2,
            cursor: "pointer",
          }}
        >
          Close
        </button>
      </div>
    </dialog>
  );
};

export default VillagerDialogueBox;
