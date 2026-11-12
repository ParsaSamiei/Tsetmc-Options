import { describe, expect, it } from "vitest";
import { noteFa } from "./qualityNoteFa";

/** The English sentences `src/lib/clean.ts` and `crawler/src/clean.ts` store in the notes column. */
describe("quality note translation", () => {
  it("puts a counted note into Persian with Persian digits", () => {
    expect(
      noteFa(
        "14 canceled trade(s) dropped; the daily tradeCount excludes them",
      ),
    ).toBe(
      "۱۴ معاملهٔ لغوشده کنار گذاشته شد؛ شمارش معامله در بار روزانهٔ سایت هم آن‌ها را ندارد",
    );
  });

  it("translates every counted template", () => {
    const outside = noteFa(
      "7 tick(s) outside 09:00-12:30 (session bounds unverified)",
    );
    expect(outside).toContain("۷ تیک");
    expect(outside).toContain("۰۹:۰۰");
    expect(outside).not.toContain("tick");

    const duplicate = noteFa(
      "3 possible duplicate(s) (no nTran to disambiguate)",
    );
    expect(duplicate).toContain("۳ تیک");
    expect(duplicate).not.toContain("duplicate");
  });

  it("translates the fixed sentences", () => {
    expect(noteFa("no DailyBar row to compare against")).toBe(
      "بار روزانه‌ای نبود که شمار تیک‌ها با آن مقایسه شود",
    );
    expect(noteFa("daily row has trades but no raw tick file")).toBe(
      "بار روزانه معامله دارد ولی فایل خام تیک دریافت نشده است",
    );
    expect(noteFa("raw file is missing")).toBe("فایل خام این روز پیدا نشد");
  });

  it("leaves a raw parser message as written", () => {
    const note = "unexpected end of JSON input";
    expect(noteFa(note)).toBe(note);
  });

  it("ignores whitespace around the stored text", () => {
    expect(
      noteFa(
        "  2 canceled trade(s) dropped; the daily tradeCount excludes them  ",
      ),
    ).toContain("۲ معاملهٔ لغوشده");
  });
});
