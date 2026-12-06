import * as THREE from "three";
import type { BuildingId } from "@/data/portfolio-data";

export interface BuildingLabelMeta {
  title: string;
  subtitle: string;
  emoji: string;
  accentHex: string;
}

export const BUILDING_WORLD_LABELS: Record<BuildingId, BuildingLabelMeta> = {
  gate: {
    title: "Welcome",
    subtitle: "Town Gate",
    emoji: "🏰",
    accentHex: "#ffdd44",
  },
  tavern: {
    title: "About & Experience",
    subtitle: "The Tavern",
    emoji: "🍺",
    accentHex: "#ff9944",
  },
  questboard: {
    title: "Projects & Repos",
    subtitle: "Quest Board",
    emoji: "📜",
    accentHex: "#44ddff",
  },
  wizard: {
    title: "Skills & Stack",
    subtitle: "Wizard's Tower",
    emoji: "🧙",
    accentHex: "#bb88ff",
  },
  gallery: {
    title: "Design & Art",
    subtitle: "The Gallery",
    emoji: "🎨",
    accentHex: "#ff77bb",
  },
  forge: {
    title: "3D Work",
    subtitle: "The Forge",
    emoji: "⚒️",
    accentHex: "#ff6644",
  },
  noticeboard: {
    title: "Certificates",
    subtitle: "Notice Board",
    emoji: "🏆",
    accentHex: "#55ee88",
  },
  exit: {
    title: "Contact & PDF",
    subtitle: "Town Exit",
    emoji: "🕊️",
    accentHex: "#e8e4f0",
  },
};

export interface LabelSpriteResult {
  sprite: THREE.Sprite;
  texture: THREE.CanvasTexture;
  material: THREE.SpriteMaterial;
  baseScaleX: number;
  baseScaleY: number;
}

/**
 * Create a crisp high-DPI floating label sprite rendered in native screen resolution
 * (bypasses the 1/3-res pixel render target so portfolio labels stay razor-sharp).
 */
export function createWorldLabelSprite(options: {
  emoji: string;
  title: string;
  subtitle?: string;
  accentHex: string;
  worldScale?: number;
}): LabelSpriteResult {
  const { emoji, title, subtitle, accentHex, worldScale = 1 } = options;
  const width = 440;
  const height = subtitle ? 124 : 92;

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");

  if (ctx) {
    const pad = 6;
    const rx = 10;
    const w = width - pad * 2;
    const h = height - pad * 2;

    // Rounded obsidian badge background
    ctx.beginPath();
    ctx.moveTo(pad + rx, pad);
    ctx.lineTo(pad + w - rx, pad);
    ctx.quadraticCurveTo(pad + w, pad, pad + w, pad + rx);
    ctx.lineTo(pad + w, pad + h - rx);
    ctx.quadraticCurveTo(pad + w, pad + h, pad + w - rx, pad + h);
    ctx.lineTo(pad + rx, pad + h);
    ctx.quadraticCurveTo(pad, pad + h, pad, pad + h - rx);
    ctx.lineTo(pad, pad + rx);
    ctx.quadraticCurveTo(pad, pad, pad + rx, pad);
    ctx.closePath();

    ctx.fillStyle = "rgba(12, 10, 24, 0.94)";
    ctx.fill();

    // Accent border matching building beacon
    ctx.lineWidth = 4;
    ctx.strokeStyle = accentHex;
    ctx.stroke();

    // Top-accent thin inner highlight
    ctx.fillStyle = accentHex;
    ctx.fillRect(pad + 14, pad + 3, w - 28, 3.5);

    // Primary portfolio title (high-contrast cream white)
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.font = "700 35px 'Space Grotesk', system-ui, -apple-system, sans-serif";
    ctx.fillStyle = "#faf4e8";
    const titleY = subtitle ? height * 0.38 : height * 0.52;
    ctx.fillText(`${emoji} ${title}`, width / 2, titleY);

    // Secondary RPG landmark subtitle
    if (subtitle) {
      ctx.font = "700 24px 'JetBrains Mono', ui-monospace, monospace";
      ctx.fillStyle = accentHex;
      ctx.fillText(subtitle.toUpperCase(), width / 2, height * 0.76);
    }
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.minFilter = THREE.LinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.generateMipmaps = false;

  const material = new THREE.SpriteMaterial({
    map: texture,
    transparent: true,
    depthTest: false,
    depthWrite: false,
  });

  const sprite = new THREE.Sprite(material);
  const aspect = width / height;
  const baseScaleY = (subtitle ? 1.42 : 1.02) * worldScale;
  const baseScaleX = baseScaleY * aspect;
  sprite.scale.set(baseScaleX, baseScaleY, 1);

  return { sprite, texture, material, baseScaleX, baseScaleY };
}
