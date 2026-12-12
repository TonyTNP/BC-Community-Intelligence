import {
  describe,
  expect,
  it,
} from "vitest";

import { createElement } from "react";

import {
  render,
  screen,
} from "@testing-library/react";

import userEvent from "@testing-library/user-event";


// ==========================================
// FRONTEND TEST INFRASTRUCTURE SMOKE TESTS
// ==========================================

describe("Frontend testing infrastructure", () => {

  it("executes basic TypeScript assertions", () => {

    const result = 2 + 3;

    expect(result).toBe(5);

  });


  it("provides a browser document", () => {

    expect(document.body).toBeInTheDocument();

  });


  it("supports browser localStorage", () => {

    localStorage.setItem(
      "smoke-test",
      "Community Compass"
    );

    expect(
      localStorage.getItem("smoke-test")
    ).toBe("Community Compass");

  });


  it("isolates localStorage between tests", () => {

    expect(
      localStorage.getItem("smoke-test")
    ).toBeNull();

  });


  it("renders React elements", () => {

    render(
      createElement(
        "h1",
        null,
        "Community Compass"
      )
    );

    expect(
      screen.getByRole("heading", {
        name: "Community Compass",
      })
    ).toBeInTheDocument();

  });


  it("supports user interaction with React elements", async () => {

    const user = userEvent.setup();

    render(
      createElement("input", {
        "aria-label": "Search community",
      })
    );

    const input = screen.getByRole("textbox", {
      name: "Search community",
    });

    await user.type(input, "Victoria");

    expect(input).toHaveValue("Victoria");

  });

});
