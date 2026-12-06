import { useRef, useState, useEffect, type MouseEvent } from "react";
import { setAudioMuted } from "@/lib/sound-engine";

const BGM_VOLUME = 0.25;

interface BgMusicProps {
  inQuickView?: boolean;
}

const BgMusic = ({ inQuickView = false }: BgMusicProps) => {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const errorTimerRef = useRef<number | null>(null);
  const [playing, setPlaying] = useState(false);
  const [audioError, setAudioError] = useState(false);

  useEffect(() => {
    const audio = new Audio();
    audio.src = `${import.meta.env.BASE_URL}bgm.webm`;
    audio.loop = true;
    audio.volume = BGM_VOLUME;
    audio.preload = "none";
    audioRef.current = audio;
    // Ensure ambience remains muted until user explicitly opts in via #bgm-toggle
    setAudioMuted(true);

    return () => {
      if (errorTimerRef.current !== null) {
        window.clearTimeout(errorTimerRef.current);
      }
      audio.pause();
      audio.src = "";
      audioRef.current = null;
      setAudioMuted(true);
    };
  }, []);

  const toggleMusic = (e: MouseEvent<HTMLButtonElement>) => {
    if (e.detail > 0) {
      e.currentTarget.blur();
    }
    const audio = audioRef.current;
    if (!audio) return;

    if (playing) {
      audio.pause();
      setPlaying(false);
      setAudioError(false);
      setAudioMuted(true);
    } else {
      audio
        .play()
        .then(() => {
          setPlaying(true);
          setAudioError(false);
          setAudioMuted(false);
        })
        .catch(() => {
          setPlaying(false);
          setAudioError(true);
          setAudioMuted(true);
          if (errorTimerRef.current !== null) {
            window.clearTimeout(errorTimerRef.current);
          }
          errorTimerRef.current = window.setTimeout(() => {
            setAudioError(false);
          }, 3000);
        });
    }
  };

  return (
    <button
      id="bgm-toggle"
      type="button"
      className={
        inQuickView
          ? playing
            ? "bgm-in-quickview bgm-playing"
            : "bgm-in-quickview bgm-muted"
          : undefined
      }
      aria-pressed={playing}
      onClick={toggleMusic}
      title={
        audioError
          ? "Browser blocked audio playback — click to retry"
          : playing
          ? "Mute music and ambience"
          : "Play music and ambience"
      }
      style={{
        position: "fixed",
        top: inQuickView ? "auto" : 16,
        bottom: inQuickView ? 16 : "auto",
        left: inQuickView ? "auto" : 16,
        right: inQuickView ? 16 : "auto",
        zIndex: 100,
        fontFamily: "'JetBrains Mono', monospace",
        fontSize: "12px",
        fontWeight: 600,
        color: audioError
          ? "hsl(0, 75%, 74%)"
          : playing
          ? "hsl(38, 88%, 64%)"
          : "hsl(40, 22%, 86%)",
        background: "hsla(255, 22%, 8%, 0.92)",
        border: `1px solid ${
          audioError
            ? "hsl(0, 65%, 55%)"
            : playing
            ? "hsl(38, 85%, 55%)"
            : "hsla(250, 16%, 34%, 0.85)"
        }`,
        padding: "8px 12px",
        minHeight: 40,
        minWidth: 44,
        borderRadius: 2,
        cursor: "pointer",
        letterSpacing: "0.04em",
        transition: "border-color 0.15s ease, color 0.15s ease, background 0.15s ease",
        pointerEvents: "auto",
        boxShadow: "0 4px 14px rgba(0, 0, 0, 0.45)",
      }}
    >
      {audioError ? "⚠ AUDIO" : playing ? "🎵 ON" : "🔇 MUSIC"}
    </button>
  );
};

export default BgMusic;
