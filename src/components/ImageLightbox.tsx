import { useCallback, useEffect, useId, useRef } from "react";

export interface LightboxImage {
  src: string;
  alt: string;
  title: string;
  description?: string;
}

interface ImageLightboxProps {
  items: LightboxImage[];
  activeIndex: number | null;
  onChangeIndex: (index: number | null) => void;
}

const ImageLightbox = ({ items, activeIndex, onChangeIndex }: ImageLightboxProps) => {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const prevFocusRef = useRef<HTMLElement | null>(null);
  const titleId = useId();
  const isOpen = activeIndex !== null && activeIndex >= 0 && activeIndex < items.length;
  const current = isOpen ? items[activeIndex] : null;

  const closeLightbox = useCallback(() => {
    const dialog = dialogRef.current;
    if (dialog?.open && typeof dialog.close === "function") {
      dialog.close();
      return;
    }
    if (dialog) {
      dialog.removeAttribute("open");
    }
    onChangeIndex(null);
  }, [onChangeIndex]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (isOpen && !dialog.open) {
      prevFocusRef.current = document.activeElement as HTMLElement | null;
      if (typeof dialog.showModal === "function") {
        dialog.showModal();
      } else {
        dialog.setAttribute("open", "");
      }
    } else if (!isOpen) {
      if (dialog.open && typeof dialog.close === "function") {
        dialog.close();
      } else {
        dialog.removeAttribute("open");
      }
      const prev = prevFocusRef.current;
      prevFocusRef.current = null;
      if (prev && typeof prev.focus === "function" && prev.isConnected) {
        prev.focus();
      }
    }
  }, [isOpen]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    const handleClose = () => {
      dialog.returnValue = "";
      onChangeIndex(null);
    };

    // Fallback light-dismiss for browsers without native dialog closedby support (e.g. Safari, Firefox <141)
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
      e.stopPropagation();
      if (!("closedBy" in HTMLDialogElement.prototype) && e.target === dialog) {
        pressedOutside = isOutside(e);
      } else {
        pressedOutside = false;
      }
    };
    const onPointerUp = (e: PointerEvent) => {
      e.stopPropagation();
      if (
        !("closedBy" in HTMLDialogElement.prototype) &&
        e.target === dialog &&
        pressedOutside &&
        isOutside(e)
      ) {
        closeLightbox();
      }
      pressedOutside = false;
    };

    dialog.addEventListener("close", handleClose);
    dialog.addEventListener("pointerdown", onPointerDown);
    dialog.addEventListener("pointerup", onPointerUp);
    return () => {
      dialog.removeEventListener("close", handleClose);
      dialog.removeEventListener("pointerdown", onPointerDown);
      dialog.removeEventListener("pointerup", onPointerUp);
    };
  }, [onChangeIndex, closeLightbox]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopImmediatePropagation();
        closeLightbox();
      } else if (items.length > 1 && e.key === "ArrowLeft") {
        e.preventDefault();
        onChangeIndex((activeIndex! - 1 + items.length) % items.length);
      } else if (items.length > 1 && e.key === "ArrowRight") {
        e.preventDefault();
        onChangeIndex((activeIndex! + 1) % items.length);
      }
    };
    window.addEventListener("keydown", handleKeyDown, true);
    return () => window.removeEventListener("keydown", handleKeyDown, true);
  }, [isOpen, activeIndex, items.length, onChangeIndex, closeLightbox]);

  return (
    <dialog
      ref={dialogRef}
      data-lightbox="true"
      aria-modal="true"
      {...({ closedby: "any" } as Record<string, string>)}
      aria-labelledby={titleId}
      className="lightbox-dialog"
      onClick={(e) => {
        e.stopPropagation();
      }}
      style={{
        margin: "auto",
        maxWidth: "min(92vw, 960px)",
        maxHeight: "90dvh",
        padding: 0,
        background: "hsl(252, 18%, 10%)",
        color: "hsl(40, 25%, 90%)",
        border: "2px solid hsl(38, 85%, 55%)",
        borderRadius: 2,
        boxShadow: "0 18px 48px rgba(0, 0, 0, 0.78)",
      }}
    >
      {current && (
        <div style={{ display: "flex", flexDirection: "column" }}>
          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              gap: 12,
              padding: "10px 14px",
              borderBottom: "1px solid hsl(250, 15%, 24%)",
            }}
          >
            <h3
              id={titleId}
              style={{
                fontFamily: "'IBM Plex Sans', sans-serif",
                fontSize: "clamp(14px, 2vw, 16px)",
                fontWeight: 700,
                color: "hsl(38, 88%, 62%)",
                lineHeight: 1.4,
                margin: 0,
              }}
            >
              {current.title}
              {items.length > 1 ? ` (${activeIndex! + 1}/${items.length})` : ""}
            </h3>
            <button
              type="button"
              onClick={closeLightbox}
              aria-label="Close image preview"
              style={{
                fontFamily: "'JetBrains Mono', monospace",
                fontSize: 15,
                fontWeight: 700,
                color: "hsl(40, 25%, 90%)",
                background: "hsl(250, 15%, 18%)",
                border: "1px solid hsl(250, 16%, 34%)",
                minWidth: 44,
                minHeight: 44,
                borderRadius: 2,
                cursor: "pointer",
              }}
            >
              ✕
            </button>
          </div>

          <div
            style={{
              padding: 12,
              background: "hsl(255, 22%, 6%)",
              display: "flex",
              justifyContent: "center",
              alignItems: "center",
            }}
          >
            <img
              src={current.src}
              alt={current.alt}
              decoding="async"
              style={{
                maxWidth: "100%",
                maxHeight: "68dvh",
                width: "auto",
                height: "auto",
                display: "block",
                objectFit: "contain",
              }}
            />
          </div>

          {(current.description || items.length > 1) && (
            <div
              style={{
                padding: "12px 14px",
                display: "flex",
                flexWrap: "wrap",
                alignItems: "center",
                justifyContent: "space-between",
                gap: 10,
                borderTop: "1px solid hsl(250, 15%, 22%)",
              }}
            >
              <p style={{ fontSize: 14, color: "hsl(40, 20%, 84%)", margin: 0 }}>
                {current.description}
              </p>
              {items.length > 1 && (
                <div style={{ display: "flex", gap: 8, marginLeft: "auto" }}>
                  <button
                    type="button"
                    onClick={() =>
                      onChangeIndex((activeIndex! - 1 + items.length) % items.length)
                    }
                    style={{
                      padding: "8px 14px",
                      minHeight: 44,
                      background: "hsl(250, 15%, 16%)",
                      border: "1px solid hsl(250, 16%, 32%)",
                      color: "hsl(40, 25%, 90%)",
                      fontFamily: "'JetBrains Mono', monospace",
                      fontSize: 12.5,
                      borderRadius: 2,
                      cursor: "pointer",
                    }}
                  >
                    ← Prev
                  </button>
                  <button
                    type="button"
                    onClick={() => onChangeIndex((activeIndex! + 1) % items.length)}
                    style={{
                      padding: "8px 14px",
                      minHeight: 44,
                      background: "hsl(250, 15%, 16%)",
                      border: "1px solid hsl(250, 16%, 32%)",
                      color: "hsl(40, 25%, 90%)",
                      fontFamily: "'JetBrains Mono', monospace",
                      fontSize: 12.5,
                      borderRadius: 2,
                      cursor: "pointer",
                    }}
                  >
                    Next →
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </dialog>
  );
};

export default ImageLightbox;
