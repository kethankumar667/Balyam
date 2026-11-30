import "@testing-library/jest-dom/vitest";
import { afterEach, describe, expect, it } from "vitest";
import { cleanup, render } from "@testing-library/react";
import { FlippingCoin, GoldCoin } from "../CoinRain";

afterEach(cleanup);

describe("a coin with thickness", () => {
  it("draws the coin's side under its face, so a still coin is not a flat sticker", () => {
    const { container } = render(<GoldCoin size={40} />);
    const circles = container.querySelectorAll("svg > circle");
    // The one circle outside the face group is the side, drawn lower than the face's own centre.
    expect(circles).toHaveLength(1);
    expect(Number(circles[0]!.getAttribute("cy"))).toBeGreaterThan(32);
    expect(container.querySelectorAll("svg > g circle").length).toBeGreaterThanOrEqual(3);
  });

  it("gives every coin its own gradient ids, so one unmounting never strips the others", () => {
    const { container } = render(<><GoldCoin /><GoldCoin /></>);
    const ids = Array.from(container.querySelectorAll("defs [id]")).map((node) => node.id);
    expect(new Set(ids).size).toBe(ids.length);
  });
});

describe("FlippingCoin", () => {
  it("turns the face and swells a milled edge on the same clock, so the half-turn shows thickness, not a hairline", () => {
    const { container } = render(<FlippingCoin size={40} duration={0.8} delay={0.3} />);
    const edge = container.querySelector<HTMLElement>(".coin-edge");
    const face = container.querySelector<HTMLElement>("svg")!.parentElement!;
    expect(edge).not.toBeNull();
    expect(edge!.style.animation).toBe("coin-edge-flip 0.8s ease-in-out 0.3s infinite");
    expect(face.style.animation).toBe("coin-face-flip 0.8s ease-in-out 0.3s infinite");
  });

  it("sizes the edge from the coin, never thinner than three pixels", () => {
    const big = render(<FlippingCoin size={50} duration={1} delay={0} />);
    expect(big.container.querySelector<HTMLElement>(".coin-edge")!.style.width).toBe("10px");
    cleanup();
    const tiny = render(<FlippingCoin size={12} duration={1} delay={0} />);
    expect(tiny.container.querySelector<HTMLElement>(".coin-edge")!.style.width).toBe("3px");
  });
});
