import { describe, expect, it } from "vitest";
import {
  decodeQualityNotes,
  encodeQualityNotes,
  sumRejected,
} from "./qualityNotes";

describe("quality notes", () => {
  it("round-trips notes and per-reason rejection counts", () => {
    const encoded = encodeQualityNotes({
      notes: ["2 canceled trade(s) dropped"],
      rejected: {
        bad_price: 1,
        bad_volume: 0,
        bad_time: 2,
        out_of_session: 0,
        duplicate: 3,
        canceled: 2,
      },
    });
    expect(decodeQualityNotes(encoded)).toEqual({
      notes: ["2 canceled trade(s) dropped"],
      rejected: {
        bad_price: 1,
        bad_volume: 0,
        bad_time: 2,
        out_of_session: 0,
        duplicate: 3,
        canceled: 2,
      },
    });
  });

  it("reads plain-text notes written before the JSON format", () => {
    expect(
      decodeQualityNotes("daily row has trades but no raw tick file"),
    ).toEqual({
      notes: ["daily row has trades but no raw tick file"],
      rejected: {
        bad_price: 0,
        bad_volume: 0,
        bad_time: 0,
        out_of_session: 0,
        duplicate: 0,
        canceled: 0,
      },
    });
  });

  it("ignores unknown reasons and survives null", () => {
    const decoded = decodeQualityNotes(
      JSON.stringify({
        notes: "not an array",
        rejected: { bad_price: 4, bogus: 9 },
      }),
    );
    expect(decoded.notes).toEqual([]);
    expect(decoded.rejected.bad_price).toBe(4);
    expect(sumRejected([decoded, decodeQualityNotes(null)]).bad_price).toBe(4);
  });
});
