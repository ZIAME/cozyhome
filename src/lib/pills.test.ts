import { describe, expect, it } from "vitest";
import { pickPills } from "./pills";

describe("pickPills", () => {
  const room = ["deen", "journal", "design", "content", "planner", "hobbies"];
  it("defaults to the first three in the room", () => expect(pickPills(null, room)).toEqual(["deen", "journal", "content"]));
  it("keeps your choice, in your order, at most three", () => expect(pickPills(["planner", "deen", "design", "journal"], room)).toEqual(["planner", "deen", "design"]));
  it("drops chosen trackers that left the room", () => expect(pickPills(["code", "planner"], room)).toEqual(["planner"]));
  it("falls back when none of the chosen are left", () => expect(pickPills(["code"], room)).toEqual(["deen", "journal", "content"]));
  it("respects choosing none", () => expect(pickPills([], room)).toEqual([]));
});
