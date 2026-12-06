import { useEffect, useMemo, useRef, useState } from "react";
import {
  certificates,
  education,
  experience,
  personalInfo,
  projects,
  repos,
  skills,
} from "@/data/portfolio-data";
import { forgeWorks, galleryMagazines, galleryPosters } from "@/data/media-works";
import { copyTextToClipboard } from "@/lib/clipboard";
import ImageLightbox, { type LightboxImage } from "@/components/ImageLightbox";
import MediaThumbnail from "@/components/MediaThumbnail";

interface QuickViewPortfolioProps {
  onBackToWorld: () => void;
  fallbackNotice?: string | null;
  hideBackToWorld?: boolean;
}

const sectionBlockStyle: React.CSSProperties = {
  paddingTop: 28,
  borderTop: "1px solid hsl(250, 16%, 20%)",
  scrollMarginTop: 72,
};

const firstSectionStyle: React.CSSProperties = {
  paddingTop: 4,
  scrollMarginTop: 72,
};

const QuickViewPortfolio = ({
  onBackToWorld,
  fallbackNotice = null,
  hideBackToWorld = false,
}: QuickViewPortfolioProps) => {
  const [lightboxIdx, setLightboxIdx] = useState<number | null>(null);
  const [selectedTag, setSelectedTag] = useState<string>("All");
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [copyState, setCopyState] = useState<"idle" | "copied" | "failed">("idle");
  const [copyAnnouncement, setCopyAnnouncement] = useState<string>("");
  const copyTimerRef = useRef<number | null>(null);
  const lastAnnouncedRef = useRef<string>("");
  const resumeHref = `${import.meta.env.BASE_URL}${personalInfo.resumePdf}`;

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

  const projectPreviewItems = useMemo(
    () =>
      projects
        .filter((p) => Boolean(p.previewImage))
        .map((p) => ({
          title: p.title,
          src: `${import.meta.env.BASE_URL}${p.previewImage}`,
          alt: `${p.title} preview`,
          description: p.description,
        })),
    []
  );

  const allMediaImages: LightboxImage[] = useMemo(
    () => [
      ...[...galleryPosters, ...galleryMagazines].map((item) => ({
        src: item.image,
        alt: item.title,
        title: item.title,
        description: item.description,
      })),
      ...forgeWorks.map((w) => ({
        src: w.image,
        alt: w.alt,
        title: w.title,
        description: w.description,
      })),
      ...projectPreviewItems,
    ],
    [projectPreviewItems]
  );
  const galleryOffset = galleryPosters.length + galleryMagazines.length;
  const projectPreviewOffset = galleryOffset + forgeWorks.length;

  const repoTags = useMemo(() => {
    const counts = new Map<string, number>();
    for (const r of repos) {
      for (const t of r.tags) {
        counts.set(t, (counts.get(t) ?? 0) + 1);
      }
    }
    return ["All", ...Array.from(counts.keys())];
  }, []);

  const filteredRepos = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return repos.filter((repo) => {
      const matchesTag = selectedTag === "All" || repo.tags.includes(selectedTag);
      const matchesQuery =
        !q ||
        repo.title.toLowerCase().includes(q) ||
        repo.desc.toLowerCase().includes(q) ||
        repo.tags.some((t) => t.toLowerCase().includes(q));
      return matchesTag && matchesQuery;
    });
  }, [selectedTag, searchQuery]);

  const handleCopyEmail = async () => {
    if (copyTimerRef.current !== null) {
      window.clearTimeout(copyTimerRef.current);
    }

    const ok = await copyTextToClipboard(personalInfo.email);
    let message = ok ? "Copied" : "Copy failed";
    if (message === lastAnnouncedRef.current) {
      message += "\u00A0";
    }
    lastAnnouncedRef.current = message;

    setCopyState(ok ? "copied" : "failed");
    setCopyAnnouncement(message);

    copyTimerRef.current = window.setTimeout(() => {
      setCopyState("idle");
      setCopyAnnouncement("");
    }, 2200);
  };

  const handlePrintResume = () => {
    if (typeof window !== "undefined" && typeof window.print === "function") {
      window.print();
    }
  };

  return (
    <div
      id="quick-view-page"
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 40,
        overflowY: "auto",
        background: "hsl(255, 20%, 7%)",
        color: "hsl(40, 25%, 90%)",
        fontFamily: "'IBM Plex Sans', system-ui, sans-serif",
        userSelect: "text",
        WebkitUserSelect: "text",
      }}
    >
      <a href="#qv-main-heading" className="qv-skip-link">
        Skip to main content
      </a>

      {/* Identity & Primary Actions Header (normal scroll flow — never eats mobile screen height) */}
      <header
        className="qv-top-header"
        style={{
          background: "hsl(255, 22%, 8%)",
          borderBottom: "1px solid hsl(250, 16%, 20%)",
        }}
      >
        <div
          className="qv-header-inner"
          style={{
            maxWidth: 1020,
            margin: "0 auto",
            padding: "18px 16px 14px",
            display: "flex",
            flexWrap: "wrap",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 14,
          }}
        >
          <div>
            <p
              style={{
                fontFamily: "'Press Start 2P', cursive",
                fontSize: "clamp(12px, 2vw, 14px)",
                color: "hsl(38, 88%, 62%)",
                marginBottom: 6,
                lineHeight: 1.5,
              }}
            >
              {personalInfo.name}
            </p>
            <p style={{ fontSize: 14, color: "hsl(250, 14%, 76%)", margin: 0 }}>
              Computer Science Student &amp; Full-Stack Web Developer · {personalInfo.location}
            </p>
          </div>
          <div className="qv-no-print" style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
            <a
              href={resumeHref}
              download={personalInfo.resumePdf}
              className="qv-primary-btn"
              style={{
                display: "inline-flex",
                alignItems: "center",
                fontFamily: "'IBM Plex Sans', sans-serif",
                fontSize: 13.5,
                fontWeight: 700,
                color: "hsl(255, 20%, 8%)",
                background: "hsl(38, 85%, 55%)",
                border: "1px solid hsl(38, 92%, 68%)",
                padding: "10px 16px",
                textDecoration: "none",
                minHeight: 44,
                borderRadius: 2,
              }}
            >
              ⬇ Download Resume (PDF)
            </a>
            <button
              type="button"
              onClick={handlePrintResume}
              className="qv-action-btn"
              style={{
                fontFamily: "'JetBrains Mono', monospace",
                fontSize: 12.5,
                fontWeight: 600,
                color: "hsl(40, 25%, 90%)",
                background: "hsl(252, 18%, 14%)",
                border: "1px solid hsl(250, 16%, 30%)",
                padding: "10px 14px",
                cursor: "pointer",
                minHeight: 44,
                borderRadius: 2,
              }}
            >
              🖨️ Print / Save PDF
            </button>
            {!hideBackToWorld && (
              <button
                type="button"
                onClick={onBackToWorld}
                className="qv-action-btn"
                style={{
                  fontFamily: "'JetBrains Mono', monospace",
                  fontSize: 12.5,
                  fontWeight: 600,
                  color: "hsl(150, 62%, 70%)",
                  background: "hsla(150, 35%, 14%, 0.45)",
                  border: "1px solid hsla(150, 48%, 45%, 0.65)",
                  padding: "10px 14px",
                  cursor: "pointer",
                  minHeight: 44,
                  borderRadius: 2,
                }}
              >
                🎮 Back to 3D Realm
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Slim Single-Row Sticky Section Navigation (~52px tall on both desktop & mobile!) */}
      <nav
        aria-label="Portfolio sections"
        className="qv-sticky-nav qv-no-print"
        style={{
          position: "sticky",
          top: 0,
          zIndex: 12,
          background: "hsla(255, 22%, 8%, 0.94)",
          WebkitBackdropFilter: "blur(6px)",
          backdropFilter: "blur(6px)",
          borderBottom: "1px solid hsl(250, 16%, 22%)",
        }}
      >
        <div
          className="qv-nav-strip"
          style={{
            maxWidth: 1020,
            margin: "0 auto",
            padding: "8px 16px",
            display: "flex",
            alignItems: "center",
            gap: 8,
            overflowX: "auto",
            WebkitOverflowScrolling: "touch",
            fontSize: 13.5,
          }}
        >
          {[
            ["#qv-about", "About"],
            ["#qv-projects", "Projects & Repos"],
            ["#qv-skills", "Skills"],
            ["#qv-gallery", "Gallery"],
            ["#qv-forge", "3D Work"],
            ["#qv-certs", "Certificates"],
            ["#qv-contact", "Contact"],
          ].map(([href, label]) => (
            <a
              key={href}
              href={href}
              className="qv-nav-link"
              style={{
                color: "hsl(40, 22%, 86%)",
                textDecoration: "none",
                padding: "7px 12px",
                minHeight: 36,
                display: "inline-flex",
                alignItems: "center",
                whiteSpace: "nowrap",
                flexShrink: 0,
                border: "1px solid hsl(250, 16%, 26%)",
                background: "hsl(252, 18%, 13%)",
                borderRadius: 2,
              }}
            >
              {label}
            </a>
          ))}
        </div>
      </nav>

      <main
        style={{
          maxWidth: 1020,
          margin: "0 auto",
          padding: "24px 16px 76px",
          display: "grid",
          gap: 32,
        }}
      >
        {fallbackNotice && (
          <div
            role="status"
            className="qv-no-print"
            style={{
              padding: "12px 16px",
              background: "hsla(38, 45%, 16%, 0.55)",
              border: "1px solid hsl(38, 85%, 55%)",
              color: "hsl(40, 28%, 94%)",
              fontSize: 13.5,
              lineHeight: 1.55,
              borderRadius: 2,
            }}
          >
            {fallbackNotice}
          </div>
        )}

        {/* About + Experience + Education */}
        <section id="qv-about" aria-labelledby="qv-main-heading" style={firstSectionStyle}>
          <div
            style={{
              display: "flex",
              flexWrap: "wrap",
              alignItems: "center",
              justifyContent: "space-between",
              gap: 10,
              marginBottom: 14,
            }}
          >
            <h1
              id="qv-main-heading"
              tabIndex={-1}
              style={{
                fontFamily: "'IBM Plex Sans', sans-serif",
                fontSize: "clamp(22px, 3vw, 26px)",
                fontWeight: 700,
                letterSpacing: "-0.02em",
                color: "hsl(38, 88%, 62%)",
                lineHeight: 1.25,
                margin: 0,
              }}
            >
              About &amp; Background
            </h1>
            <span
              style={{
                fontFamily: "'JetBrains Mono', monospace",
                fontSize: 12,
                fontWeight: 600,
                color: "hsl(150, 62%, 70%)",
                background: "hsla(150, 35%, 14%, 0.5)",
                border: "1px solid hsla(150, 48%, 45%, 0.65)",
                padding: "5px 11px",
                borderRadius: 2,
              }}
            >
              ● Open for OJT / Internship
            </span>
          </div>

          <p style={{ fontSize: 15.5, lineHeight: 1.65, marginBottom: 16, maxWidth: "70ch" }}>
            {personalInfo.objective}
          </p>

          {/* Clean Contact Metadata Box (no orphan track wrap!) */}
          <div
            style={{
              display: "grid",
              gap: 10,
              marginBottom: 22,
              fontSize: 14.5,
              padding: "14px 16px",
              background: "hsl(252, 16%, 13%)",
              border: "1px solid hsl(250, 16%, 22%)",
              borderRadius: 2,
            }}
          >
            <div style={{ display: "flex", flexWrap: "wrap", gap: "8px 28px", alignItems: "center" }}>
              <div>
                <strong style={{ color: "hsl(150, 60%, 66%)" }}>Location:</strong>{" "}
                <span>{personalInfo.location}</span>
              </div>
              <div>
                <strong style={{ color: "hsl(150, 60%, 66%)" }}>Phone:</strong>{" "}
                <a
                  href={`tel:${personalInfo.phone.replace(/\s+/g, "")}`}
                  style={{ color: "hsl(40, 25%, 92%)", textDecoration: "none" }}
                >
                  {personalInfo.phone}
                </a>
              </div>
            </div>
            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: 10,
                flexWrap: "wrap",
                paddingTop: 10,
                borderTop: "1px solid hsl(250, 15%, 20%)",
              }}
            >
              <strong style={{ color: "hsl(150, 60%, 66%)" }}>Email:</strong>
              <a
                href={`mailto:${personalInfo.email}`}
                style={{
                  color: "hsl(38, 88%, 64%)",
                  wordBreak: "break-all",
                  textDecoration: "underline",
                  textUnderlineOffset: 3,
                }}
              >
                {personalInfo.email}
              </a>
              <span className="qv-copy-wrap qv-no-print" style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
                <button
                  type="button"
                  onClick={handleCopyEmail}
                  aria-label="Copy email address"
                  data-copied={copyState === "copied" ? "" : undefined}
                  data-failed={copyState === "failed" ? "" : undefined}
                  className="qv-action-btn"
                  style={{
                    fontFamily: "'JetBrains Mono', monospace",
                    fontSize: 12,
                    fontWeight: 600,
                    padding: "5px 10px",
                    minHeight: 34,
                    background: "hsl(252, 18%, 16%)",
                    border:
                      copyState === "copied"
                        ? "1px solid hsl(150, 58%, 52%)"
                        : copyState === "failed"
                        ? "1px solid hsl(0, 68%, 58%)"
                        : "1px solid hsl(250, 16%, 32%)",
                    color:
                      copyState === "copied"
                        ? "hsl(150, 62%, 70%)"
                        : copyState === "failed"
                        ? "hsl(0, 78%, 74%)"
                        : "hsl(40, 25%, 90%)",
                    borderRadius: 2,
                    cursor: "pointer",
                  }}
                >
                  <span aria-hidden="true">
                    {copyState === "copied" ? "✓" : copyState === "failed" ? "✕" : "⧉"}
                  </span>{" "}
                  {copyState === "copied" ? "Copied" : copyState === "failed" ? "Copy failed" : "Copy Email"}
                </button>
                <span
                  role="status"
                  aria-live="polite"
                  style={{
                    fontFamily: "'JetBrains Mono', monospace",
                    fontSize: 12,
                    color: copyState === "failed" ? "hsl(0, 78%, 74%)" : "hsl(150, 62%, 68%)",
                    opacity: copyAnnouncement ? 1 : 0,
                    transition: "opacity 0.15s ease",
                  }}
                >
                  {copyAnnouncement}
                </span>
              </span>
            </div>
          </div>

          <h2
            style={{
              fontFamily: "'JetBrains Mono', monospace",
              fontSize: 13.5,
              fontWeight: 700,
              letterSpacing: "0.06em",
              textTransform: "uppercase",
              color: "hsl(150, 60%, 66%)",
              marginBottom: 10,
            }}
          >
            Experience
          </h2>
          {experience.map((exp) => (
            <div key={exp.title} style={{ marginBottom: 18 }}>
              <p style={{ fontWeight: 700, fontSize: 15.5, color: "hsl(38, 88%, 64%)" }}>
                {exp.title} — {exp.company}{" "}
                <span
                  style={{
                    fontFamily: "'JetBrains Mono', monospace",
                    fontSize: 12.5,
                    color: "hsl(250, 14%, 76%)",
                    fontWeight: 400,
                  }}
                >
                  ({exp.period})
                </span>
              </p>
              <ul style={{ marginTop: 8, paddingLeft: 20, lineHeight: 1.65, fontSize: 14.5, maxWidth: "72ch" }}>
                {exp.duties.map((d) => (
                  <li key={d} style={{ marginBottom: 4 }}>{d}</li>
                ))}
              </ul>
            </div>
          ))}

          <h2
            style={{
              fontFamily: "'JetBrains Mono', monospace",
              fontSize: 13.5,
              fontWeight: 700,
              letterSpacing: "0.06em",
              textTransform: "uppercase",
              color: "hsl(150, 60%, 66%)",
              margin: "20px 0 10px",
            }}
          >
            Education
          </h2>
          <div style={{ display: "grid", gap: 12 }}>
            {education.map((edu) => (
              <div
                key={edu.degree}
                style={{
                  paddingBottom: 12,
                  borderBottom: "1px solid hsl(250, 15%, 20%)",
                  fontSize: 14.5,
                }}
              >
                <div
                  style={{
                    display: "flex",
                    flexWrap: "wrap",
                    justifyContent: "space-between",
                    gap: 8,
                    marginBottom: edu.details ? 4 : 0,
                  }}
                >
                  <div>
                    <strong>{edu.degree}</strong> — {edu.school}
                  </div>
                  <span
                    style={{
                      color: "hsl(150, 60%, 66%)",
                      fontFamily: "'JetBrains Mono', monospace",
                      fontSize: 12.5,
                    }}
                  >
                    {edu.years}
                  </span>
                </div>
                {edu.details && (
                  <p style={{ fontSize: 13.5, color: "hsl(250, 14%, 76%)", lineHeight: 1.55, margin: 0, maxWidth: "58ch" }}>
                    {edu.details}
                  </p>
                )}
              </div>
            ))}
          </div>
        </section>

        {/* Featured Projects & Repositories */}
        <section id="qv-projects" aria-labelledby="qv-projects-heading" style={sectionBlockStyle}>
          <h2
            id="qv-projects-heading"
            style={{
              fontFamily: "'Space Grotesk', sans-serif",
              fontSize: 20,
              fontWeight: 700,
              letterSpacing: "-0.015em",
              color: "hsl(38, 88%, 62%)",
              marginBottom: 14,
            }}
          >
            Featured Projects
          </h2>
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit, minmax(300px, 1fr))",
              gap: 14,
              marginBottom: 28,
            }}
          >
            {projects.map((proj, index) => {
              const previewIdx = proj.previewImage
                ? projectPreviewItems.findIndex((p) => p.title === proj.title)
                : -1;
              const isFlagship = index === 0;
              return (
                <article
                  key={proj.title}
                  className="qv-surface-card"
                  style={{
                    gridColumn: isFlagship ? "1 / -1" : undefined,
                    background: isFlagship
                      ? "hsla(38, 30%, 13%, 0.42)"
                      : "hsl(252, 16%, 14%)",
                    border: isFlagship
                      ? "1px solid hsla(38, 85%, 55%, 0.55)"
                      : "1px solid hsl(250, 16%, 25%)",
                    padding: 16,
                    borderRadius: 2,
                    display: "flex",
                    flexDirection: "column",
                    justifyContent: "space-between",
                    gap: 12,
                  }}
                >
                  <div>
                    <p style={{ fontWeight: 700, fontSize: isFlagship ? 17 : 15.5, color: "hsl(38, 88%, 64%)", marginBottom: 4 }}>
                      {proj.title}
                    </p>
                    <p
                      style={{
                        fontFamily: "'JetBrains Mono', monospace",
                        fontSize: 12,
                        color: "hsl(150, 60%, 66%)",
                        marginBottom: 8,
                      }}
                    >
                      {proj.tech} · {proj.period}
                    </p>
                    <p style={{ fontSize: 14, lineHeight: 1.6, color: "hsl(40, 20%, 88%)", marginBottom: 10, maxWidth: "72ch" }}>
                      {proj.description}
                    </p>
                    {proj.previewImage && previewIdx >= 0 && (
                      <button
                        type="button"
                        onClick={() => setLightboxIdx(projectPreviewOffset + previewIdx)}
                        aria-label={`Inspect ${proj.title} preview`}
                        className="qv-media-btn qv-no-print"
                        style={{
                          display: "block",
                          width: "100%",
                          padding: 0,
                          background: "none",
                          border: "1px solid hsl(250, 16%, 28%)",
                          cursor: "zoom-in",
                          marginBottom: 10,
                          overflow: "hidden",
                        }}
                      >
                        <MediaThumbnail
                          src={`${import.meta.env.BASE_URL}${proj.previewImage}`}
                          alt={`${proj.title} preview`}
                          aspectHint="16 / 9"
                          fit="cover"
                        />
                      </button>
                    )}
                    {proj.highlights && proj.highlights.length > 0 && (
                      <ul
                        style={{
                          margin: 0,
                          paddingLeft: 18,
                          fontSize: 13.5,
                          lineHeight: 1.55,
                          color: "hsl(250, 14%, 78%)",
                          display: "grid",
                          gap: 4,
                        }}
                      >
                        {proj.highlights.map((h) => (
                          <li key={h}>{h}</li>
                        ))}
                      </ul>
                    )}
                  </div>
                  <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 12 }}>
                    {proj.href && (
                      <a
                        href={proj.href}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="qv-inline-link"
                        style={{
                          display: "inline-flex",
                          alignItems: "center",
                          gap: 4,
                          fontFamily: "'JetBrains Mono', monospace",
                          fontSize: 12.5,
                          color: "hsl(38, 88%, 64%)",
                          textDecoration: "underline",
                          textUnderlineOffset: 3,
                        }}
                      >
                        View Source on GitHub ↗
                      </a>
                    )}
                    {proj.liveUrl && (
                      <a
                        href={proj.liveUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="qv-inline-link"
                        style={{
                          display: "inline-flex",
                          alignItems: "center",
                          gap: 4,
                          fontFamily: "'JetBrains Mono', monospace",
                          fontSize: 12.5,
                          color: "hsl(150, 62%, 68%)",
                          textDecoration: "underline",
                          textUnderlineOffset: 3,
                        }}
                      >
                        Live Demo ↗
                      </a>
                    )}
                    {proj.badge && (
                      <span
                        style={{
                          display: "inline-block",
                          fontFamily: "'JetBrains Mono', monospace",
                          fontSize: 12,
                          color: "hsl(150, 62%, 70%)",
                          background: "hsla(150, 35%, 14%, 0.45)",
                          border: "1px solid hsla(150, 45%, 42%, 0.6)",
                          padding: "3px 9px",
                          borderRadius: 2,
                        }}
                      >
                        {proj.badge}
                      </span>
                    )}
                  </div>
                </article>
              );
            })}
          </div>

          <div
            style={{
              display: "flex",
              flexWrap: "wrap",
              alignItems: "center",
              justifyContent: "space-between",
              gap: 10,
              marginBottom: 14,
            }}
          >
            <h3
              style={{
                fontFamily: "'JetBrains Mono', monospace",
                fontSize: 13.5,
                fontWeight: 700,
                letterSpacing: "0.06em",
                textTransform: "uppercase",
                color: "hsl(150, 60%, 66%)",
                margin: 0,
              }}
            >
              GitHub Repositories
            </h3>

            {/* Filter & Search controls */}
            <div
              className="qv-no-print"
              style={{
                display: "flex",
                flexWrap: "wrap",
                alignItems: "center",
                gap: 8,
              }}
            >
              <label htmlFor="qv-repo-search" className="qv-visually-hidden">
                Search repositories
              </label>
              <input
                id="qv-repo-search"
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search repos..."
                style={{
                  fontFamily: "'JetBrains Mono', monospace",
                  fontSize: 12.5,
                  padding: "6px 10px",
                  minHeight: 36,
                  background: "hsl(252, 18%, 10%)",
                  border: "1px solid hsl(250, 16%, 28%)",
                  color: "hsl(40, 25%, 92%)",
                  width: 170,
                  borderRadius: 2,
                }}
              />
              <div
                role="group"
                aria-label="Filter repositories by technology"
                style={{ display: "flex", flexWrap: "wrap", gap: 6 }}
              >
                {repoTags.map((tag) => {
                  const active = selectedTag === tag;
                  return (
                    <button
                      key={tag}
                      type="button"
                      aria-pressed={active}
                      onClick={() => setSelectedTag(tag)}
                      className="qv-tag-btn"
                      style={{
                        fontFamily: "'JetBrains Mono', monospace",
                        fontSize: 12,
                        padding: "6px 10px",
                        minHeight: 36,
                        cursor: "pointer",
                        borderRadius: 2,
                        background: active ? "hsl(38, 85%, 55%)" : "hsl(252, 16%, 14%)",
                        color: active ? "hsl(255, 20%, 8%)" : "hsl(40, 22%, 88%)",
                        border: active
                          ? "1px solid hsl(38, 92%, 68%)"
                          : "1px solid hsl(250, 16%, 28%)",
                        fontWeight: active ? 700 : 500,
                      }}
                    >
                      {tag}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {filteredRepos.length === 0 ? (
            <div
              role="status"
              style={{
                padding: "24px 16px",
                textAlign: "center",
                background: "hsl(252, 16%, 13%)",
                border: "1px dashed hsl(250, 16%, 30%)",
              }}
            >
              <p style={{ fontSize: 14.5, color: "hsl(250, 14%, 76%)", marginBottom: 12 }}>
                No repositories match the current filter ({selectedTag}
                {searchQuery ? ` · "${searchQuery}"` : ""}).
              </p>
              <button
                type="button"
                onClick={() => {
                  setSelectedTag("All");
                  setSearchQuery("");
                }}
                className="qv-action-btn"
                style={{
                  fontFamily: "'JetBrains Mono', monospace",
                  fontSize: 12.5,
                  padding: "8px 14px",
                  minHeight: 40,
                  background: "hsl(252, 18%, 16%)",
                  border: "1px solid hsl(38, 85%, 55%)",
                  color: "hsl(38, 88%, 64%)",
                  cursor: "pointer",
                  borderRadius: 2,
                }}
              >
                Reset Filters
              </button>
            </div>
          ) : (
            <div
              style={{
                display: "grid",
                gridTemplateColumns: "repeat(auto-fit, minmax(230px, 1fr))",
                gap: 10,
              }}
            >
              {filteredRepos.map((repo) => (
                <a
                  key={repo.title}
                  href={repo.href}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="qv-interactive-card"
                  style={{
                    display: "block",
                    padding: 13,
                    background: "hsl(252, 16%, 13%)",
                    border: "1px solid hsl(250, 16%, 24%)",
                    color: "inherit",
                    textDecoration: "none",
                    borderRadius: 2,
                  }}
                >
                  <p style={{ fontWeight: 700, fontSize: 14.5, marginBottom: 4 }}>
                    {repo.title} ↗
                  </p>
                  <p style={{ fontSize: 13.5, color: "hsl(250, 14%, 76%)", marginBottom: 8, lineHeight: 1.5 }}>
                    {repo.desc}
                  </p>
                  <span
                    style={{
                      fontFamily: "'JetBrains Mono', monospace",
                      fontSize: 12,
                      color: "hsl(38, 88%, 64%)",
                    }}
                  >
                    {repo.tags.join(" · ")}
                  </span>
                </a>
              ))}
            </div>
          )}
        </section>

        {/* Skills (single clean presentation — no duplicate plain-text + chips!) */}
        <section
          id="qv-skills"
          aria-labelledby="qv-skills-heading"
          style={sectionBlockStyle}
        >
          <h2
            id="qv-skills-heading"
            style={{
              fontFamily: "'Space Grotesk', sans-serif",
              fontSize: 20,
              fontWeight: 700,
              letterSpacing: "-0.015em",
              color: "hsl(38, 88%, 62%)",
              marginBottom: 14,
            }}
          >
            Technical Skills
          </h2>
          <div style={{ display: "grid", gap: 16, fontSize: 14.5 }}>
            <div>
              <p
                style={{
                  fontFamily: "'JetBrains Mono', monospace",
                  fontSize: 12.5,
                  fontWeight: 700,
                  color: "hsl(38, 88%, 64%)",
                  marginBottom: 8,
                  textTransform: "uppercase",
                  letterSpacing: "0.05em",
                }}
              >
                Proficient
              </p>
              <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
                {skills.intermediate.map((s) => (
                  <span
                    key={s}
                    style={{
                      fontFamily: "'JetBrains Mono', monospace",
                      fontSize: 12.5,
                      fontWeight: 600,
                      padding: "5px 11px",
                      background: "hsla(38, 45%, 16%, 0.45)",
                      border: "1px solid hsla(38, 85%, 55%, 0.5)",
                      color: "hsl(40, 26%, 92%)",
                      borderRadius: 2,
                    }}
                  >
                    {s}
                  </span>
                ))}
              </div>
            </div>
            <div>
              <p
                style={{
                  fontFamily: "'JetBrains Mono', monospace",
                  fontSize: 12.5,
                  fontWeight: 700,
                  color: "hsl(150, 60%, 66%)",
                  marginBottom: 8,
                  textTransform: "uppercase",
                  letterSpacing: "0.05em",
                }}
              >
                Familiar / Studied
              </p>
              <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
                {skills.beginner.map((s) => (
                  <span
                    key={s}
                    style={{
                      fontFamily: "'JetBrains Mono', monospace",
                      fontSize: 12.5,
                      padding: "5px 11px",
                      background: "hsl(252, 16%, 15%)",
                      border: "1px solid hsl(250, 16%, 26%)",
                      color: "hsl(40, 22%, 88%)",
                      borderRadius: 2,
                    }}
                  >
                    {s}
                  </span>
                ))}
              </div>
            </div>
            <div>
              <p
                style={{
                  fontFamily: "'JetBrains Mono', monospace",
                  fontSize: 12.5,
                  fontWeight: 700,
                  color: "hsl(255, 55%, 78%)",
                  marginBottom: 8,
                  textTransform: "uppercase",
                  letterSpacing: "0.05em",
                }}
              >
                Tools
              </p>
              <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
                {skills.tools.map((t) => (
                  <span
                    key={t}
                    style={{
                      fontFamily: "'JetBrains Mono', monospace",
                      fontSize: 12.5,
                      padding: "5px 11px",
                      background: "hsl(252, 16%, 15%)",
                      border: "1px solid hsl(250, 16%, 26%)",
                      color: "hsl(40, 22%, 88%)",
                      borderRadius: 2,
                    }}
                  >
                    {t}
                  </span>
                ))}
              </div>
            </div>
          </div>
        </section>

        {/* Gallery & 3D Work */}
        <section id="qv-gallery" aria-labelledby="qv-gallery-heading" style={sectionBlockStyle}>
          <h2
            id="qv-gallery-heading"
            style={{
              fontFamily: "'Space Grotesk', sans-serif",
              fontSize: 20,
              fontWeight: 700,
              letterSpacing: "-0.015em",
              color: "hsl(38, 88%, 62%)",
              marginBottom: 14,
            }}
          >
            Design &amp; Editorial Artwork
          </h2>
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))",
              gap: 12,
            }}
          >
            {[...galleryPosters, ...galleryMagazines].map((item, i) => (
              <figure
                key={item.title}
                className="qv-surface-card"
                style={{
                  background: "hsl(252, 16%, 13%)",
                  border: "1px solid hsl(250, 16%, 24%)",
                  padding: 10,
                  borderRadius: 2,
                }}
              >
                <button
                  type="button"
                  onClick={() => setLightboxIdx(i)}
                  aria-label={`Inspect ${item.title}`}
                  className="qv-media-btn"
                  style={{
                    display: "block",
                    width: "100%",
                    padding: 0,
                    background: "none",
                    border: "none",
                    cursor: "zoom-in",
                    marginBottom: 8,
                  }}
                >
                  <MediaThumbnail
                    src={item.image}
                    alt={item.title}
                    aspectHint={item.category === "poster" ? "3 / 4" : "16 / 10"}
                  />
                </button>
                <figcaption style={{ fontSize: 13.5, lineHeight: 1.5 }}>
                  <strong>{item.title}</strong> —{" "}
                  <span style={{ color: "hsl(250, 14%, 76%)" }}>{item.description}</span>
                </figcaption>
              </figure>
            ))}
          </div>
        </section>

        <section id="qv-forge" aria-labelledby="qv-forge-heading" style={sectionBlockStyle}>
          <h2
            id="qv-forge-heading"
            style={{
              fontFamily: "'Space Grotesk', sans-serif",
              fontSize: 20,
              fontWeight: 700,
              letterSpacing: "-0.015em",
              color: "hsl(38, 88%, 62%)",
              marginBottom: 14,
            }}
          >
            3D Work (Blender)
          </h2>
          {forgeWorks.map((work, i) => (
            <figure
              key={work.title}
              className="qv-surface-card"
              style={{
                background: "hsl(252, 16%, 13%)",
                border: "1px solid hsl(250, 16%, 24%)",
                padding: 12,
                borderRadius: 2,
              }}
            >
              <button
                type="button"
                onClick={() => setLightboxIdx(galleryOffset + i)}
                aria-label={`Inspect ${work.title}`}
                className="qv-media-btn"
                style={{
                  display: "block",
                  width: "100%",
                  padding: 0,
                  background: "none",
                  border: "none",
                  cursor: "zoom-in",
                  marginBottom: 10,
                }}
              >
                <MediaThumbnail src={work.image} alt={work.alt} aspectHint="16 / 9" fit="cover" />
              </button>
              <figcaption style={{ fontSize: 14.5, lineHeight: 1.6, maxWidth: "58ch" }}>
                <strong>{work.title}</strong> — {work.description}
              </figcaption>
            </figure>
          ))}
        </section>

        {/* Certificates */}
        <section id="qv-certs" aria-labelledby="qv-certs-heading" style={sectionBlockStyle}>
          <h2
            id="qv-certs-heading"
            style={{
              fontFamily: "'Space Grotesk', sans-serif",
              fontSize: 20,
              fontWeight: 700,
              letterSpacing: "-0.015em",
              color: "hsl(38, 88%, 62%)",
              marginBottom: 14,
            }}
          >
            Certificates
          </h2>
          <ul
            role="list"
            style={{ listStyle: "none", display: "grid", gap: 10, fontSize: 14.5, padding: 0, margin: 0 }}
          >
            {certificates.map((c) => (
              <li
                key={c.name}
                className="qv-surface-card"
                style={{
                  padding: "13px 15px",
                  background: "hsl(252, 16%, 13%)",
                  border: "1px solid hsl(250, 16%, 24%)",
                  borderRadius: 2,
                  display: "grid",
                  gap: 6,
                }}
              >
                <div
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    flexWrap: "wrap",
                    gap: 8,
                  }}
                >
                  <span>
                    <strong style={{ color: "hsl(38, 88%, 64%)" }}>{c.name}</strong> — {c.issuer} ({c.year})
                  </span>
                  <div style={{ display: "flex", alignItems: "center", gap: 14, flexWrap: "wrap" }}>
                    <a
                      href={c.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="qv-inline-link"
                      style={{
                        color: "hsl(150, 62%, 68%)",
                        textDecoration: "underline",
                        textUnderlineOffset: 3,
                        fontFamily: "'JetBrains Mono', monospace",
                        fontSize: 12.5,
                      }}
                    >
                      {c.linkLabel}
                    </a>
                    <a
                      href={c.verifyUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="qv-inline-link"
                      style={{
                        color: "hsl(38, 88%, 64%)",
                        textDecoration: "underline",
                        textUnderlineOffset: 3,
                        fontFamily: "'JetBrains Mono', monospace",
                        fontSize: 12.5,
                      }}
                    >
                      Verify on LinkedIn ↗
                    </a>
                  </div>
                </div>
                {c.summary && (
                  <p style={{ fontSize: 13.5, color: "hsl(250, 14%, 76%)", margin: 0, lineHeight: 1.55, maxWidth: "70ch" }}>
                    {c.summary}
                  </p>
                )}
              </li>
            ))}
          </ul>
        </section>

        {/* Contact */}
        <section id="qv-contact" aria-labelledby="qv-contact-heading" style={sectionBlockStyle}>
          <h2
            id="qv-contact-heading"
            style={{
              fontFamily: "'Space Grotesk', sans-serif",
              fontSize: 20,
              fontWeight: 700,
              letterSpacing: "-0.015em",
              color: "hsl(38, 88%, 62%)",
              marginBottom: 14,
            }}
          >
            Contact
          </h2>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 10 }}>
            <a
              href={resumeHref}
              download={personalInfo.resumePdf}
              className="qv-primary-btn"
              style={{
                display: "inline-flex",
                alignItems: "center",
                minHeight: 44,
                padding: "10px 16px",
                border: "1px solid hsl(38, 92%, 68%)",
                background: "hsl(38, 85%, 55%)",
                color: "hsl(255, 20%, 8%)",
                textDecoration: "none",
                fontSize: 14,
                fontWeight: 700,
                borderRadius: 2,
              }}
            >
              ⬇ Download Resume (PDF)
            </a>
            <a
              href={personalInfo.github}
              target="_blank"
              rel="noopener noreferrer"
              className="qv-interactive-card"
              style={{
                display: "inline-flex",
                alignItems: "center",
                minHeight: 44,
                padding: "10px 16px",
                border: "1px solid hsl(250, 16%, 28%)",
                background: "hsl(252, 16%, 14%)",
                color: "hsl(40, 25%, 92%)",
                textDecoration: "none",
                fontSize: 14,
                fontWeight: 600,
                borderRadius: 2,
              }}
            >
              GitHub ↗
            </a>
            <a
              href={personalInfo.linkedin}
              target="_blank"
              rel="noopener noreferrer"
              className="qv-interactive-card"
              style={{
                display: "inline-flex",
                alignItems: "center",
                minHeight: 44,
                padding: "10px 16px",
                border: "1px solid hsl(250, 16%, 28%)",
                background: "hsl(252, 16%, 14%)",
                color: "hsl(40, 25%, 92%)",
                textDecoration: "none",
                fontSize: 14,
                fontWeight: 600,
                borderRadius: 2,
              }}
            >
              LinkedIn ↗
            </a>
            <a
              href={`mailto:${personalInfo.email}`}
              className="qv-interactive-card"
              style={{
                display: "inline-flex",
                alignItems: "center",
                minHeight: 44,
                padding: "10px 16px",
                border: "1px solid hsl(38, 85%, 55%)",
                background: "hsl(252, 16%, 14%)",
                color: "hsl(38, 88%, 64%)",
                textDecoration: "none",
                fontSize: 14,
                fontWeight: 600,
                borderRadius: 2,
              }}
            >
              Email Me
            </a>
          </div>
        </section>
      </main>

      <footer
        style={{
          maxWidth: 1020,
          margin: "0 auto",
          padding: "0 16px 36px",
          fontSize: 13,
          color: "hsl(250, 14%, 72%)",
          display: "flex",
          flexWrap: "wrap",
          justifyContent: "space-between",
          gap: 8,
        }}
      >
        <span>© 2026 {personalInfo.name} · Computer Science Portfolio</span>
        <span>Tip: Share direct resume mode via ?view=quick</span>
      </footer>

      <ImageLightbox
        items={allMediaImages}
        activeIndex={lightboxIdx}
        onChangeIndex={setLightboxIdx}
      />
      <style>{`
        .qv-visually-hidden:where(:not(:focus-within, :active)) {
          position: absolute !important;
          clip-path: inset(50%) !important;
          overflow: hidden !important;
          width: 1px !important;
          height: 1px !important;
          margin: -1px !important;
          padding: 0 !important;
          border: 0 !important;
          white-space: nowrap !important;
        }
        #quick-view-page p,
        #quick-view-page li,
        #quick-view-page figcaption {
          text-wrap: pretty;
        }
        .qv-skip-link {
          position: fixed;
          top: 10px;
          left: 10px;
          z-index: 120;
          padding: 10px 16px;
          background: hsl(38, 85%, 55%);
          color: hsl(255, 20%, 8%);
          font-family: 'IBM Plex Sans', sans-serif;
          font-size: 13px;
          font-weight: 700;
          text-decoration: none;
          border: 1px solid hsl(38, 92%, 68%);
        }
        .qv-skip-link:not(:focus-visible, :active) {
          position: absolute !important;
          clip-path: inset(50%) !important;
          overflow: hidden !important;
          width: 1px !important;
          height: 1px !important;
          margin: -1px !important;
          padding: 0 !important;
          border: 0 !important;
          white-space: nowrap !important;
        }
        .qv-interactive-card,
        .qv-nav-link,
        .qv-action-btn,
        .qv-primary-btn,
        .qv-tag-btn {
          transition: border-color 0.15s ease, background 0.15s ease, transform 0.12s ease;
        }
        .qv-interactive-card:hover,
        .qv-nav-link:hover,
        .qv-action-btn:hover,
        .qv-tag-btn:hover {
          border-color: hsl(38, 85%, 55%) !important;
          background: hsl(252, 18%, 17%) !important;
        }
        .qv-primary-btn:hover {
          background: hsl(38, 92%, 62%) !important;
        }
        .qv-interactive-card:active,
        .qv-nav-link:active,
        .qv-action-btn:active,
        .qv-primary-btn:active,
        .qv-tag-btn:active {
          transform: scale(0.98);
        }
        .qv-media-btn:hover img {
          transform: scale(1.015);
        }
        @media print {
          .qv-no-print,
          .qv-skip-link,
          .qv-sticky-nav {
            display: none !important;
          }
          #quick-view-page {
            position: static !important;
            height: auto !important;
            overflow: visible !important;
            background: #ffffff !important;
            color: #111111 !important;
          }
          #quick-view-page * {
            color: #111111 !important;
            background: transparent !important;
            box-shadow: none !important;
            text-shadow: none !important;
          }
          .qv-top-header {
            border-bottom: 1px solid #cccccc !important;
          }
          #quick-view-page section,
          #quick-view-page article,
          #quick-view-page figure,
          #quick-view-page li {
            border-color: #cccccc !important;
            break-inside: avoid;
          }
          #quick-view-page a {
            text-decoration: underline !important;
          }
        }
      `}</style>
    </div>
  );
};

export default QuickViewPortfolio;
