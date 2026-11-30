import { describe, expect, it } from "vitest";
import { payload } from "./api";

describe("payload", () => {
  it("trims fields and drops empty ingredient rows", () => {
    expect(
      payload({
        name: " Lentil soup ",
        servings: 4,
        ingredients: [{ item: " rode linzen ", amount: " 250 g " }, { item: " ", amount: "1" }],
        steps: " Boil. ",
        source: "",
      }),
    ).toEqual({
      name: "Lentil soup",
      servings: 4,
      ingredients: [{ item: "rode linzen", amount: "250 g" }],
      steps: "Boil.",
      source: "",
    });
  });
});
