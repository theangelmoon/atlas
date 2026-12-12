import { createContext, useContext, useState, type ReactNode } from "react";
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

export function DiceProvider({ children }: { children: ReactNode }) {
  const [history, setHistory] = useState<DiceRollResult[]>([]);

  function recordRoll(result: DiceRollResult): DiceRollResult {
    setHistory((prev) => [result, ...prev].slice(0, MAX_HISTORY));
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
