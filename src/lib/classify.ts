import { jalaliYmdToIso } from "./jalali";

export type OptionKind = "CALL" | "PUT";

export type Classification =
  | {
      kind: OptionKind;
      evidence: string;
      underlyingHint: string | null;
      strike: number | null;
      expiryIso: string | null;
    }
  | { kind: "NOT_OPTION"; evidence: string };

const CALL_PREFIX = "اختيارخ";

/** Live TSETMC names use Arabic Yeh (ي), not Persian Yeh (ی). */
const NAME_RE =
  /^(اختيارخ|اختيارف)\s+(.+)-(\d+)-(\d{2,4}\/\d{2}\/\d{2}|\d{8})$/;

export function parseOptionName(name: string): {
  optionType: OptionKind;
  underlyingHint: string;
  strike: number;
  expiryIso: string;
} | null {
  const match = NAME_RE.exec(name.trim());
  if (!match) return null;
  const optionType: OptionKind = match[1] === CALL_PREFIX ? "CALL" : "PUT";
  const datePart = match[4];
  let compact = datePart.includes("/")
    ? datePart.replaceAll("/", "")
    : datePart;
  // Some names use 05/09/04 instead of 1405/09/04.
  if (compact.length === 6) compact = `14${compact}`;
  const jy = Number(compact.slice(0, 4));
  const jm = Number(compact.slice(4, 6));
  const jd = Number(compact.slice(6, 8));
  return {
    optionType,
    underlyingHint: match[2],
    strike: Number(match[3]),
    expiryIso: jalaliYmdToIso(jy, jm, jd),
  };
}

export function classifyInstrument(input: {
  yVal: string;
  name: string;
  flow: number;
}): Classification {
  const parsed = parseOptionName(input.name);
  if (input.yVal === "311" || parsed?.optionType === "CALL") {
    return {
      kind: "CALL",
      evidence: `yVal=${input.yVal};name=${input.name.slice(0, 24)}`,
      underlyingHint: parsed?.underlyingHint ?? null,
      strike: parsed?.strike ?? null,
      expiryIso: parsed?.expiryIso ?? null,
    };
  }
  if (input.yVal === "312" || parsed?.optionType === "PUT") {
    return {
      kind: "PUT",
      evidence: `yVal=${input.yVal};name=${input.name.slice(0, 24)}`,
      underlyingHint: parsed?.underlyingHint ?? null,
      strike: parsed?.strike ?? null,
      expiryIso: parsed?.expiryIso ?? null,
    };
  }
  return {
    kind: "NOT_OPTION",
    evidence: `yVal=${input.yVal};flow=${input.flow}`,
  };
}
