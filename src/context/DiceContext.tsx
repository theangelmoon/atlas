import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import {
  rollDice,
  rollDiceExpression,
  type DiceRollRequest,
  type DiceRollResult,
} from "../../shared/dice";

interface DiceContextValue {
  history: DiceRollResult[];
  latestRoll: DiceRollResult | null;
  roll: (request: DiceRollRequest) => DiceRollResult;
  rollExpression: (expression: string, label?: string) => DiceRollResult;
  clearHistory: () => void;
}

const DiceContext = createContext<DiceContextValue | null>(null);

const MAX_HISTORY = 50;
const DICE_CHANNEL_NAME = "atlas_dice_history_v1";

type DiceBroadcastMessage =
  | { type: "roll"; result: DiceRollResult; sourceId: string }
  | { type: "clear"; sourceId: string };

export function DiceProvider({ children }: { children: ReactNode }) {
  const [history, setHistory] = useState<DiceRollResult[]>([]);
  const channelRef = useRef<BroadcastChannel | null>(null);
  const windowSourceIdRef = useRef<string>(
    typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
      ? crypto.randomUUID()
      : `${Date.now()}-${Math.random().toString(36).slice(2)}`
  );

  useEffect(() => {
    if (typeof BroadcastChannel === "undefined") {
      return;
    }
    const channel = new BroadcastChannel(DICE_CHANNEL_NAME);
    channelRef.current = channel;
    channel.onmessage = (event: MessageEvent<DiceBroadcastMessage>) => {
      const data = event.data;
      if (!data || data.sourceId === windowSourceIdRef.current) {
        return;
      }
      if (data.type === "roll") {
        setHistory((prev) => {
          if (prev.some((entry) => entry.id === data.result.id)) {
            return prev;
          }
          return [data.result, ...prev].slice(0, MAX_HISTORY);
        });
      } else if (data.type === "clear") {
        setHistory([]);
      }
    };
    return () => {
      channel.close();
      if (channelRef.current === channel) {
        channelRef.current = null;
      }
    };
  }, []);

  function recordRoll(result: DiceRollResult): DiceRollResult {
    setHistory((prev) => [result, ...prev].slice(0, MAX_HISTORY));
    channelRef.current?.postMessage({
      type: "roll",
      result,
      sourceId: windowSourceIdRef.current,
    } satisfies DiceBroadcastMessage);
    return result;
  }

  function roll(request: DiceRollRequest): DiceRollResult {
    return recordRoll(rollDice(request));
  }

  function rollExpression(expression: string, label?: string): DiceRollResult {
    return recordRoll(rollDiceExpression(expression, label));
  }

  function clearHistory() {
    setHistory([]);
    channelRef.current?.postMessage({
      type: "clear",
      sourceId: windowSourceIdRef.current,
    } satisfies DiceBroadcastMessage);
  }

  return (
    <DiceContext.Provider
      value={{
        history,
        latestRoll: history[0] ?? null,
        roll,
        rollExpression,
        clearHistory,
      }}
    >
      {children}
    </DiceContext.Provider>
  );
}

export function useDice(): DiceContextValue {
  const ctx = useContext(DiceContext);
  if (!ctx) {
    throw new Error("useDice deve ser usado dentro de DiceProvider.");
  }
  return ctx;
}
