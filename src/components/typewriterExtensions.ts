import { Extension, Mark, mergeAttributes } from "@tiptap/core";
import type { ScriptBlockRole } from "../../shared/writing";

export type TextAlignValue = "left" | "center" | "right" | "justify";

function hexToTranslucentRgba(hex: string, alpha = 0.28): string {
  const clean = hex.replace("#", "").trim();
  if (!/^[0-9a-f]{6}$/i.test(clean)) {
    return `rgba(34, 162, 224, ${alpha})`;
  }
  const r = Number.parseInt(clean.slice(0, 2), 16);
  const g = Number.parseInt(clean.slice(2, 4), 16);
  const b = Number.parseInt(clean.slice(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

declare module "@tiptap/core" {
  interface Commands<ReturnType> {
    emotion: {
      setEmotion: (attrs: {
        emotionId: string;
        emotionName: string;
        color: string;
      }) => ReturnType;
      unsetEmotion: () => ReturnType;
    };
    fontSize: {
      setFontSize: (fontSize: string) => ReturnType;
      unsetFontSize: () => ReturnType;
    };
    scriptBlock: {
      setScriptRole: (role: ScriptBlockRole) => ReturnType;
    };
    textAlign: {
      setTextAlign: (align: TextAlignValue) => ReturnType;
      unsetTextAlign: () => ReturnType;
    };
  }
}

export const EmotionMark = Mark.create({
  name: "emotion",
  inclusive: false,

  addAttributes() {
    return {
      emotionId: {
        default: null,
        parseHTML: (el) => el.getAttribute("data-emotion-id"),
        renderHTML: (attrs) =>
          attrs.emotionId ? { "data-emotion-id": String(attrs.emotionId) } : {},
      },
      emotionName: {
        default: null,
        parseHTML: (el) => el.getAttribute("data-emotion-name"),
        renderHTML: (attrs) =>
          attrs.emotionName ? { "data-emotion-name": String(attrs.emotionName) } : {},
      },
      color: {
        default: "#22a2e0",
        parseHTML: (el) => el.getAttribute("data-emotion-color") || "#22a2e0",
        renderHTML: (attrs) => {
          const color = String(attrs.color || "#22a2e0");
          return {
            "data-emotion-color": color,
            style: `background-color: ${hexToTranslucentRgba(color, 0.28)}; border-radius: 4px; padding: 1px 3px;`,
          };
        },
      },
    };
  },

  parseHTML() {
    return [{ tag: "mark[data-emotion-id]" }];
  },

  renderHTML({ HTMLAttributes }) {
    return ["mark", mergeAttributes(HTMLAttributes, { class: "atlas-emotion-mark" }), 0];
  },

  addCommands() {
    return {
      setEmotion:
        (attrs) =>
        ({ commands }) =>
          commands.setMark(this.name, attrs),
      unsetEmotion:
        () =>
        ({ commands }) =>
          commands.unsetMark(this.name),
    };
  },
});

export const FontSizeExtension = Extension.create({
  name: "fontSize",

  addOptions() {
    return {
      types: ["textStyle"],
    };
  },

  addGlobalAttributes() {
    return [
      {
        types: this.options.types,
        attributes: {
          fontSize: {
            default: null,
            parseHTML: (element) => element.style.fontSize || null,
            renderHTML: (attributes) => {
              if (!attributes.fontSize) return {};
              return { style: `font-size: ${attributes.fontSize}` };
            },
          },
        },
      },
    ];
  },

  addCommands() {
    return {
      setFontSize:
        (fontSize: string) =>
        ({ chain }) =>
          chain().setMark("textStyle", { fontSize }).run(),
      unsetFontSize:
        () =>
        ({ chain }) =>
          chain().setMark("textStyle", { fontSize: null }).removeEmptyTextStyle().run(),
    };
  },
});

export const ScriptBlockExtension = Extension.create({
  name: "scriptBlock",

  addGlobalAttributes() {
    return [
      {
        types: ["paragraph"],
        attributes: {
          scriptRole: {
            default: "normal",
            parseHTML: (el) => el.getAttribute("data-script-role") || "normal",
            renderHTML: (attrs) => {
              const role = String(attrs.scriptRole || "normal");
              if (role === "normal") return {};
              return {
                "data-script-role": role,
                class: `script-role-${role}`,
              };
            },
          },
        },
      },
    ];
  },

  addCommands() {
    return {
      setScriptRole:
        (role: ScriptBlockRole) =>
        ({ commands }) =>
          commands.updateAttributes("paragraph", { scriptRole: role }),
    };
  },
});

export const TextAlignExtension = Extension.create({
  name: "textAlign",

  addOptions() {
    return {
      types: ["heading", "paragraph"],
    };
  },

  addGlobalAttributes() {
    return [
      {
        types: this.options.types,
        attributes: {
          textAlign: {
            default: null,
            parseHTML: (el) => el.style.textAlign || null,
            renderHTML: (attrs) => {
              const align = attrs.textAlign as TextAlignValue | null;
              if (!align || align === "left") return {};
              return { style: `text-align: ${align}` };
            },
          },
        },
      },
    ];
  },

  addCommands() {
    return {
      setTextAlign:
        (align: TextAlignValue) =>
        ({ commands }) =>
          this.options.types.every((type: string) =>
            commands.updateAttributes(type, { textAlign: align })
          ),
      unsetTextAlign:
        () =>
        ({ commands }) =>
          this.options.types.every((type: string) =>
            commands.resetAttributes(type, "textAlign")
          ),
    };
  },
});

let sharedAudioCtx: AudioContext | null = null;

export function playTypewriterKeySound(isEnter = false): void {
  try {
    const Ctx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctx) return;
    if (!sharedAudioCtx) {
      sharedAudioCtx = new Ctx();
    }
    if (sharedAudioCtx.state === "suspended") {
      void sharedAudioCtx.resume();
    }

    const now = sharedAudioCtx.currentTime;
    const osc = sharedAudioCtx.createOscillator();
    const gain = sharedAudioCtx.createGain();

    if (isEnter) {
      osc.type = "triangle";
      osc.frequency.setValueAtTime(1180, now);
      osc.frequency.exponentialRampToValueAtTime(860, now + 0.08);
      gain.gain.setValueAtTime(0.05, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
      osc.connect(gain);
      gain.connect(sharedAudioCtx.destination);
      osc.start(now);
      osc.stop(now + 0.12);
    } else {
      osc.type = "square";
      osc.frequency.setValueAtTime(320 + Math.random() * 90, now);
      osc.frequency.exponentialRampToValueAtTime(110, now + 0.025);
      gain.gain.setValueAtTime(0.025, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.028);
      osc.connect(gain);
      gain.connect(sharedAudioCtx.destination);
      osc.start(now);
      osc.stop(now + 0.03);
    }
  } catch {
    // AudioContext blocked or unsupported
  }
}
