export const STANDARD_DICE_SIDES = [4, 6, 8, 10, 12, 20, 100] as const;

export type DiceRollMode = "normal" | "advantage" | "disadvantage" | "drop_lowest";

export interface DieOutcome {
  value: number;
  kept: boolean;
}

export interface DiceRollRequest {
  count: number;
  sides: number;
  modifier?: number;
  mode?: DiceRollMode;
  keepHighest?: number;
  label?: string;
}

export interface DiceRollResult {
  id: string;
  notation: string;
  mode: DiceRollMode;
  count: number;
  sides: number;
  modifier: number;
  keptCount: number;
  dice: DieOutcome[];
  subtotal: number;
  total: number;
  label?: string;
  createdAt: string;
}

export type RandomUint32Source = () => number;

function defaultCryptoUint32(): number {
  const buf = new Uint32Array(1);
  globalThis.crypto.getRandomValues(buf);
  return buf[0];
}

function generateRollId(): string {
  if (typeof globalThis.crypto?.randomUUID === "function") {
    return globalThis.crypto.randomUUID();
  }
  const bytes = new Uint8Array(16);
  globalThis.crypto.getRandomValues(bytes);
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

/**
 * Generates an unbiased integer between 1 and `sides` using rejection sampling
 * over 32-bit values from `crypto.getRandomValues`.
 */
export function rollSingleDie(
  sides: number,
  rng: RandomUint32Source = defaultCryptoUint32
): number {
  if (!Number.isInteger(sides) || sides < 2 || sides > 10000) {
    throw new Error("O dado precisa ter entre 2 e 10.000 lados.");
  }

  const range = 0x1_0000_0000;
  const limit = Math.floor(range / sides) * sides;
  let value = rng() >>> 0;
  while (value >= limit) {
    value = rng() >>> 0;
  }
  return (value % sides) + 1;
}

function formatModifierSuffix(modifier: number): string {
  if (modifier === 0) return "";
  return modifier > 0 ? ` + ${modifier}` : ` - ${Math.abs(modifier)}`;
}

export function formatDiceNotation(req: {
  count: number;
  sides: number;
  modifier: number;
  mode: DiceRollMode;
  keptCount: number;
}): string {
  const mod = formatModifierSuffix(req.modifier);
  if (req.mode === "advantage") {
    return `2d20 (Vantagem)${mod}`;
  }
  if (req.mode === "disadvantage") {
    return `2d20 (Desvantagem)${mod}`;
  }
  if (req.mode === "drop_lowest") {
    return `${req.count}d${req.sides} menor ${req.keptCount}${mod}`;
  }
  return `${req.count}d${req.sides}${mod}`;
}

export function rollDice(
  request: DiceRollRequest,
  rng: RandomUint32Source = defaultCryptoUint32
): DiceRollResult {
  const mode: DiceRollMode = request.mode ?? "normal";
  const modifier = request.modifier ?? 0;

  if (!Number.isInteger(modifier) || modifier < -1000 || modifier > 1000) {
    throw new Error("O modificador precisa ser um número inteiro entre -1000 e 1000.");
  }

  let count = request.count;
  let sides = request.sides;
  let keptCount = count;

  if (mode === "advantage" || mode === "disadvantage") {
    count = 2;
    sides = 20;
    keptCount = 1;
  } else {
    if (!Number.isInteger(count) || count < 1 || count > 100) {
      throw new Error("A quantidade de dados precisa estar entre 1 e 100.");
    }
    if (!Number.isInteger(sides) || sides < 2 || sides > 10000) {
      throw new Error("O número de lados precisa estar entre 2 e 10.000.");
    }

    if (mode === "drop_lowest") {
      const requestedKeep = request.keepHighest ?? Math.max(1, count - 1);
      if (!Number.isInteger(requestedKeep) || requestedKeep < 1 || requestedKeep >= count) {
        throw new Error(
          `Para descartar os menores resultados em ${count}d${sides}, escolha manter entre 1 e ${count - 1} dados.`
        );
      }
      keptCount = requestedKeep;
    } else {
      keptCount = count;
    }
  }

  const rawValues = Array.from({ length: count }, () => rollSingleDie(sides, rng));
  const indexed = rawValues.map((value, index) => ({ value, index }));

  const keptIndices = new Set<number>();

  if (mode === "advantage") {
    const best = indexed.reduce((a, b) => (b.value > a.value ? b : a));
    keptIndices.add(best.index);
  } else if (mode === "disadvantage") {
    const worst = indexed.reduce((a, b) => (b.value < a.value ? b : a));
    keptIndices.add(worst.index);
  } else if (mode === "drop_lowest") {
    const sorted = [...indexed].sort((a, b) => b.value - a.value || a.index - b.index);
    for (let i = 0; i < keptCount; i++) {
      keptIndices.add(sorted[i].index);
    }
  } else {
    for (const item of indexed) {
      keptIndices.add(item.index);
    }
  }

  const dice: DieOutcome[] = rawValues.map((value, index) => ({
    value,
    kept: keptIndices.has(index),
  }));

  const subtotal = dice.reduce((sum, die) => (die.kept ? sum + die.value : sum), 0);
  const total = subtotal + modifier;

  return {
    id: generateRollId(),
    notation: formatDiceNotation({ count, sides, modifier, mode, keptCount }),
    mode,
    count,
    sides,
    modifier,
    keptCount,
    dice,
    subtotal,
    total,
    label: request.label?.trim() || undefined,
    createdAt: new Date().toISOString(),
  };
}

/**
 * Parses text dice expressions such as:
 * - "2d8+3", "d20", "3d6 - 1"
 * - "4d6 menor 3" (keeps highest 3, dropping the lowest)
 * - "4d6 kh3" / "4d6 dl1"
 * - "2d20 vantagem" / "2d20 desvantagem"
 */
export function parseDiceExpression(input: string): DiceRollRequest {
  const cleaned = input.trim().toLowerCase().replace(/\s+/g, " ");
  if (!cleaned) {
    throw new Error("Digite uma rolagem, por exemplo: 2d8+3 ou 4d6 menor 3.");
  }

  // Extract trailing modifier (+3 or - 2) if present
  let expr = cleaned;
  let modifier = 0;
  const modMatch = expr.match(/([+-])\s*(\d+)\s*$/);
  if (modMatch) {
    const sign = modMatch[1] === "-" ? -1 : 1;
    modifier = sign * Number(modMatch[2]);
    expr = expr.slice(0, modMatch.index).trim();
  }

  // Check advantage / disadvantage shorthand
  const advMatch = expr.match(/^(?:(\d*)\s*d\s*(\d+)\s+)?(vantagem|adv)$/);
  if (advMatch) {
    if (advMatch[2] && Number(advMatch[2]) !== 20) {
      throw new Error("Vantagem se aplica apenas ao d20.");
    }
    return { count: 2, sides: 20, modifier, mode: "advantage" };
  }

  const disMatch = expr.match(/^(?:(\d*)\s*d\s*(\d+)\s+)?(desvantagem|dis)$/);
  if (disMatch) {
    if (disMatch[2] && Number(disMatch[2]) !== 20) {
      throw new Error("Desvantagem se aplica apenas ao d20.");
    }
    return { count: 2, sides: 20, modifier, mode: "disadvantage" };
  }

  // Check drop-lowest forms: "4d6 menor 3", "4d6 kh3", "4d6 dl1"
  const dropMatch = expr.match(
    /^(\d*)\s*d\s*(\d+)\s+(?:(menor|maiores|maior|kh|keep)\s*(\d+)|(dl)\s*(\d+))$/
  );
  if (dropMatch) {
    const count = dropMatch[1] ? Number(dropMatch[1]) : 1;
    const sides = Number(dropMatch[2]);
    let keepHighest: number;

    if (dropMatch[5] === "dl") {
      const dropCount = Number(dropMatch[6]);
      keepHighest = count - dropCount;
    } else {
      keepHighest = Number(dropMatch[4]);
    }

    if (keepHighest < 1 || keepHighest >= count) {
      throw new Error(
        `Em "${input.trim()}", a quantidade mantida precisa ficar entre 1 e ${Math.max(1, count - 1)}.`
      );
    }

    return {
      count,
      sides,
      modifier,
      mode: "drop_lowest",
      keepHighest,
    };
  }

  // Standard form: "2d8", "d20", "1d100"
  const stdMatch = expr.match(/^(\d*)\s*d\s*(\d+)$/);
  if (stdMatch) {
    const count = stdMatch[1] ? Number(stdMatch[1]) : 1;
    const sides = Number(stdMatch[2]);
    return {
      count,
      sides,
      modifier,
      mode: "normal",
    };
  }

  throw new Error(
    `Não entendi "${input.trim()}". Tente algo como 1d20+5, 2d8+3 ou 4d6 menor 3.`
  );
}

export function rollDiceExpression(
  input: string,
  label?: string,
  rng: RandomUint32Source = defaultCryptoUint32
): DiceRollResult {
  const parsed = parseDiceExpression(input);
  return rollDice({ ...parsed, label }, rng);
}
