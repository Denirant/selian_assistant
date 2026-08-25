export type RussianPhoneParts = {
  prefix: "+7" | "8";
  subscriber: string;
};

export function parseRussianPhone(value: string): RussianPhoneParts {
  const trimmed = value.trim();
  const digits = trimmed.replace(/\D/g, "");

  if (trimmed.startsWith("8"))
    return { prefix: "8", subscriber: digits.slice(1, 11) };
  if (digits.startsWith("7"))
    return { prefix: "+7", subscriber: digits.slice(1, 11) };
  return { prefix: "+7", subscriber: digits.slice(0, 10) };
}

export function formatRussianPhone(value: string): string {
  if (!value.trim()) return "";
  const { prefix, subscriber } = parseRussianPhone(value);
  if (!subscriber) return prefix;

  const area = subscriber.slice(0, 3);
  const first = subscriber.slice(3, 6);
  const second = subscriber.slice(6, 8);
  const third = subscriber.slice(8, 10);

  let result = `${prefix} (${area}`;
  if (area.length === 3) result += ")";
  if (first) result += ` ${first}`;
  if (second) result += ` ${second}`;
  if (third) result += ` ${third}`;
  return result;
}

export function isCompleteRussianPhone(value: string): boolean {
  return parseRussianPhone(value).subscriber.length === 10;
}
