import { useMemo, useState } from "react";
import { projects, repos } from "@/data/portfolio-data";

const bodyText: React.CSSProperties = {
  fontFamily: "'IBM Plex Sans', sans-serif",
  color: "hsl(40, 22%, 88%)",
  fontSize: 14,
  lineHeight: 1.6,
};

const flavorQuote: React.CSSProperties = {
  fontFamily: "'MedievalSharp', serif",
  fontStyle: "italic",
  color: "hsl(40, 22%, 82%)",
  fontSize: 15,
  lineHeight: 1.55,
};

const sectionHeadingStyle: React.CSSProperties = {
  fontFamily: "'JetBrains Mono', monospace",
  fontSize: 12,
  fontWeight: 700,
  color: "hsl(150, 60%, 66%)",
  letterSpacing: "0.08em",
  marginBottom: 10,
  textTransform: "uppercase",
};

const QuestBoardModal = () => {
  const [selectedTag, setSelectedTag] = useState<string>("All");

  const repoTags = useMemo(() => {
    const set = new Set<string>();
    for (const r of repos) {
      for (const t of r.tags) set.add(t);
    }
    return ["All", ...Array.from(set)];
  }, []);

  const filteredRepos = useMemo(
    () =>
      selectedTag === "All"
        ? repos
        : repos.filter((r) => r.tags.includes(selectedTag)),
    [selectedTag]
  );

  return (
    <div>
      <p style={{ ...flavorQuote, marginBottom: 18 }}>
        &ldquo;Featured commissions and scrolls of shipped code. Choose your quest wisely...&rdquo;
      </p>

      {/* Featured Quests */}
      <p style={sectionHeadingStyle}>⚔️ Featured Projects</p>
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(250px, 1fr))",
          gap: 12,
          marginBottom: 24,
        }}
      >
        {projects.map((project) => (
          <div
            key={project.title}
            style={{
              background: "hsla(38, 30%, 13%, 0.45)",
              border: "1px solid hsla(38, 85%, 55%, 0.48)",
              padding: "14px 16px",
              borderRadius: 2,
              display: "flex",
              flexDirection: "column",
              justifyContent: "space-between",
              gap: 10,
            }}
          >
            <div>
              <p
                style={{
                  fontFamily: "'IBM Plex Sans', sans-serif",
                  fontSize: 15.5,
                  fontWeight: 700,
                  color: "hsl(38, 88%, 64%)",
                  marginBottom: 4,
                  lineHeight: 1.35,
                }}
              >
                {project.title}
              </p>
              <p
                style={{
                  fontFamily: "'JetBrains Mono', monospace",
                  fontSize: 11.5,
                  color: "hsl(150, 60%, 66%)",
                  marginBottom: 8,
                }}
              >
                {project.tech} · {project.period}
              </p>
              <p style={{ ...bodyText, fontSize: 13.5, marginBottom: 8 }}>
                {project.description}
              </p>
              {project.highlights && project.highlights.length > 0 && (
                <ul
                  style={{
                    margin: 0,
                    paddingLeft: 18,
                    fontFamily: "'IBM Plex Sans', sans-serif",
                    fontSize: 13,
                    lineHeight: 1.5,
                    color: "hsl(40, 18%, 82%)",
                    display: "grid",
                    gap: 4,
                  }}
                >
                  {project.highlights.map((h) => (
                    <li key={h}>{h}</li>
                  ))}
                </ul>
              )}
            </div>
            <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 12 }}>
              {project.href && (
                <a
                  href={project.href}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="qb-link"
                  style={{
                    fontFamily: "'JetBrains Mono', monospace",
                    fontSize: 12,
                    color: "hsl(38, 88%, 66%)",
                    textDecoration: "underline",
                    textUnderlineOffset: 3,
                  }}
                >
                  View Repository ↗
                </a>
              )}
              {project.liveUrl && (
                <a
                  href={project.liveUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="qb-link"
                  style={{
                    fontFamily: "'JetBrains Mono', monospace",
                    fontSize: 12,
                    color: "hsl(150, 62%, 68%)",
                    textDecoration: "underline",
                    textUnderlineOffset: 3,
                  }}
                >
                  Live Demo ↗
                </a>
              )}
              {project.badge && (
                <span
                  style={{
                    fontFamily: "'JetBrains Mono', monospace",
                    fontSize: 11.5,
                    color: "hsl(150, 60%, 68%)",
                  }}
                >
                  {project.badge}
                </span>
              )}
            </div>
          </div>
        ))}
      </div>

      {/* Repositories Header + Tag Filter */}
      <div
        style={{
          display: "flex",
          flexWrap: "wrap",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 10,
          marginBottom: 12,
        }}
      >
        <p style={{ ...sectionHeadingStyle, marginBottom: 0 }}>
          📜 Guild Commissions (GitHub Repos)
        </p>
        <div
          role="group"
          aria-label="Filter guild commissions by technology"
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
                className="qb-filter-btn"
                style={{
                  fontFamily: "'JetBrains Mono', monospace",
                  fontSize: 11.5,
                  padding: "6px 10px",
                  minHeight: 34,
                  borderRadius: 2,
                  cursor: "pointer",
                  background: active ? "hsl(38, 85%, 55%)" : "hsla(250, 15%, 16%, 0.85)",
                  color: active ? "hsl(255, 20%, 8%)" : "hsl(40, 22%, 88%)",
                  border: active
                    ? "1px solid hsl(38, 92%, 68%)"
                    : "1px solid hsl(250, 16%, 30%)",
                  fontWeight: active ? 700 : 500,
                }}
              >
                {tag}
              </button>
            );
          })}
        </div>
      </div>

      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))",
          gap: 10,
        }}
      >
        {filteredRepos.map((repo) => (
          <a
            key={repo.title}
            href={repo.href}
            target="_blank"
            rel="noopener noreferrer"
            className="qb-repo-card"
            style={{
              display: "block",
              background: "hsla(252, 16%, 14%, 0.85)",
              border: "1px solid hsl(250, 16%, 26%)",
              padding: "12px 14px",
              borderRadius: 2,
              textDecoration: "none",
            }}
          >
            <p
              style={{
                fontFamily: "'IBM Plex Sans', sans-serif",
                fontSize: 14.5,
                fontWeight: 700,
                color: "hsl(40, 26%, 92%)",
                marginBottom: 4,
                lineHeight: 1.4,
              }}
            >
              📜 {repo.title} ↗
            </p>
            <p style={{ ...bodyText, fontSize: 13, color: "hsl(250, 14%, 76%)", marginBottom: 8 }}>
              {repo.desc}
            </p>
            <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
              {repo.tags.map((tag) => (
                <span
                  key={tag}
                  style={{
                    fontFamily: "'JetBrains Mono', monospace",
                    fontSize: 11,
                    padding: "2px 7px",
                    background: "hsla(250, 18%, 20%, 0.9)",
                    color: "hsl(268, 72%, 80%)",
                    border: "1px solid hsl(250, 16%, 32%)",
                  }}
                >
                  {tag}
                </span>
              ))}
            </div>
          </a>
        ))}
      </div>

      <style>{`
        .qb-repo-card,
        .qb-filter-btn {
          transition: border-color 0.15s ease, transform 0.12s ease, background 0.15s ease;
        }
        .qb-repo-card:hover,
        .qb-repo-card:focus-visible {
          border-color: hsl(38, 85%, 55%) !important;
          background: hsla(252, 18%, 17%, 0.95) !important;
          transform: translateY(-1px);
        }
        .qb-repo-card:active,
        .qb-filter-btn:active {
          transform: scale(0.98);
        }
        .qb-filter-btn:hover {
          border-color: hsl(38, 85%, 55%) !important;
        }
      `}</style>
    </div>
  );
};

export default QuestBoardModal;
