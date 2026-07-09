import { expect, test } from "@playwright/test";

test.describe("Stage 0 foundation", () => {
  test("home page exposes the product and workspace entry", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByRole("heading", { name: /review raw html prototype folders/i })).toBeVisible();
    await expect(page.getByRole("link", { name: /open workspace/i })).toBeVisible();
  });

  test("protected concept library redirects anonymous users", async ({ page }) => {
    await page.goto("/concepts");
    await expect(page).toHaveURL(/\/login/);
    await expect(page.getByRole("heading", { name: "Log in" })).toBeVisible();
  });

  test("auth route renders login form", async ({ page }) => {
    await page.goto("/login");
    await expect(page.getByRole("heading", { name: "Log in" })).toBeVisible();
    await expect(page.getByLabel("Email")).toBeVisible();
    await expect(page.getByLabel("Password")).toBeVisible();
  });

  test("guest share route is isolated from workspace shell", async ({ page }) => {
    await page.goto("/share/demo-token");
    await expect(page.getByRole("heading", { name: "This link is unavailable" })).toBeVisible();
    await expect(page.getByText("Concepts")).not.toBeVisible();
  });

  test("mobile concept library does not overflow horizontally", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/");
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
    expect(overflow).toBe(false);
  });
});
