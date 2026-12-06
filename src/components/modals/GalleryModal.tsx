import { useMemo, useState } from "react";
import { galleryMagazines, galleryPosters } from "@/data/media-works";
import ImageLightbox, { type LightboxImage } from "@/components/ImageLightbox";
import MediaThumbnail from "@/components/MediaThumbnail";

const flavorQuote: React.CSSProperties = {
  fontFamily: "'MedievalSharp', serif",
  fontStyle: "italic",
  color: "hsl(40, 22%, 82%)",
  fontSize: 15,
  lineHeight: 1.55,
};

const GalleryModal = () => {
  const [lightboxIdx, setLightboxIdx] = useState<number | null>(null);

  const allImages: LightboxImage[] = useMemo(
    () =>
      [...galleryPosters, ...galleryMagazines].map((item) => ({
        src: item.image,
        alt: item.title,
        title: item.title,
        description: item.description,
      })),
    []
  );

  return (
    <div>
      <p style={{ ...flavorQuote, marginBottom: 18 }}>
        &ldquo;Visual works and editorial layouts preserved in enchanted frames. Select any piece to inspect full resolution...&rdquo;
      </p>

      {/* Posters */}
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))",
          gap: 12,
          marginBottom: 24,
        }}
      >
        {galleryPosters.map((work, i) => (
          <button
            key={work.title}
            type="button"
            onClick={() => setLightboxIdx(i)}
            aria-label={`Inspect ${work.title}`}
            className="gallery-frame-btn"
            style={{
              background: "hsla(252, 16%, 13%, 0.85)",
              border: "1px solid hsl(250, 16%, 26%)",
              overflow: "hidden",
              padding: 0,
              textAlign: "left",
              cursor: "zoom-in",
              borderRadius: 2,
            }}
          >
            <div style={{ padding: 6, background: "hsla(255, 18%, 9%, 0.7)" }}>
              <MediaThumbnail src={work.image} alt={work.title} aspectHint="3 / 4" />
            </div>
            <div style={{ padding: "10px 12px" }}>
              <p
                style={{
                  fontFamily: "'IBM Plex Sans', sans-serif",
                  fontSize: 14,
                  fontWeight: 700,
                  color: "hsl(40, 26%, 92%)",
                  marginBottom: 4,
                  lineHeight: 1.4,
                }}
              >
                {work.title} 🔍
              </p>
              <p
                style={{
                  fontFamily: "'IBM Plex Sans', sans-serif",
                  fontSize: 13,
                  color: "hsl(250, 14%, 76%)",
                  lineHeight: 1.45,
                }}
              >
                {work.description}
              </p>
            </div>
          </button>
        ))}
      </div>

      {/* Magazines */}
      <p
        style={{
          fontFamily: "'JetBrains Mono', monospace",
          fontSize: 12,
          fontWeight: 700,
          color: "hsl(150, 60%, 66%)",
          letterSpacing: "0.08em",
          marginBottom: 12,
          textTransform: "uppercase",
        }}
      >
        📖 Editorial Spreads (Enchanted Manuscripts)
      </p>
      <div style={{ display: "grid", gridTemplateColumns: "1fr", gap: 10 }}>
        {galleryMagazines.map((mag, i) => (
          <button
            key={mag.title}
            type="button"
            onClick={() => setLightboxIdx(galleryPosters.length + i)}
            aria-label={`Inspect ${mag.title}`}
            className="gallery-frame-btn"
            style={{
              background: "hsla(252, 16%, 13%, 0.85)",
              border: "1px solid hsl(250, 16%, 26%)",
              overflow: "hidden",
              padding: 0,
              textAlign: "left",
              cursor: "zoom-in",
              borderRadius: 2,
            }}
          >
            <div style={{ padding: 6, background: "hsla(255, 18%, 9%, 0.7)" }}>
              <MediaThumbnail src={mag.image} alt={mag.title} aspectHint="16 / 10" />
            </div>
            <div style={{ padding: "8px 12px" }}>
              <p
                style={{
                  fontFamily: "'IBM Plex Sans', sans-serif",
                  fontSize: 13.5,
                  fontWeight: 600,
                  color: "hsl(40, 22%, 88%)",
                }}
              >
                {mag.title} 🔍
              </p>
            </div>
          </button>
        ))}
      </div>

      <ImageLightbox
        items={allImages}
        activeIndex={lightboxIdx}
        onChangeIndex={setLightboxIdx}
      />
      <style>{`
        .gallery-frame-btn {
          transition: border-color 0.15s ease, transform 0.12s ease;
        }
        .gallery-frame-btn:hover,
        .gallery-frame-btn:focus-visible {
          border-color: hsl(38, 85%, 55%) !important;
        }
        .gallery-frame-btn:active {
          transform: scale(0.99);
        }
      `}</style>
    </div>
  );
};

export default GalleryModal;
