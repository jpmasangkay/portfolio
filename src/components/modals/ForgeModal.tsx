import { useState } from "react";
import { forgeWorks } from "@/data/media-works";
import ImageLightbox from "@/components/ImageLightbox";
import MediaThumbnail from "@/components/MediaThumbnail";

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
  lineHeight: 1.55,
};

const ForgeModal = () => {
  const [lightboxIdx, setLightboxIdx] = useState<number | null>(null);
  const work = forgeWorks[0];

  return (
    <div>
      <p style={{ ...flavorQuote, marginBottom: 18 }}>
        &ldquo;In the heart of the village, raw vertices and candlelight are forged into 3D environments...&rdquo;
      </p>

      <div
        style={{
          background: "hsla(252, 16%, 13%, 0.85)",
          border: "1px solid hsl(250, 16%, 26%)",
          overflow: "hidden",
          borderRadius: 2,
        }}
      >
        <button
          type="button"
          onClick={() => setLightboxIdx(0)}
          aria-label={`Inspect ${work.title} full size`}
          className="forge-preview-btn"
          style={{
            display: "block",
            width: "100%",
            padding: 6,
            background: "hsla(255, 18%, 9%, 0.7)",
            border: "none",
            cursor: "zoom-in",
          }}
        >
          <MediaThumbnail src={work.image} alt={work.alt} aspectHint="16 / 9" fit="cover" />
        </button>
        <div style={{ padding: "14px 16px" }}>
          <p
            style={{
              fontFamily: "'IBM Plex Sans', sans-serif",
              fontSize: 16,
              fontWeight: 700,
              color: "hsl(38, 88%, 64%)",
              marginBottom: 8,
              lineHeight: 1.4,
            }}
          >
            🍺 {work.title} 🔍
          </p>
          <p style={{ ...bodyText, marginBottom: 12 }}>{work.description}</p>
          <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
            {work.tags.map((tag) => (
              <span
                key={tag}
                style={{
                  fontFamily: "'JetBrains Mono', monospace",
                  fontSize: 11.5,
                  padding: "3px 9px",
                  background: "hsla(250, 16%, 20%, 0.9)",
                  color: "hsl(28, 85%, 70%)",
                  border: "1px solid hsl(250, 16%, 32%)",
                }}
              >
                {tag}
              </span>
            ))}
          </div>
        </div>
      </div>

      <ImageLightbox
        items={[
          {
            src: work.image,
            alt: work.alt,
            title: work.title,
            description: work.description,
          },
        ]}
        activeIndex={lightboxIdx}
        onChangeIndex={setLightboxIdx}
      />
    </div>
  );
};

export default ForgeModal;
