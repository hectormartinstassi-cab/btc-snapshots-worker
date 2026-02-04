import express from "express";
import { chromium } from "playwright";

const app = express();
app.use(express.json({ limit: "25mb" }));

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

app.get("/health", (_req, res) => {
  res.json({ ok: true });
});

app.post("/run", async (req, res) => {
  const { run_id, callback_url, indicators } = req.body || {};

  if (!run_id || !callback_url || !Array.isArray(indicators) || indicators.length === 0) {
    return res.status(400).json({ error: "Missing run_id, callback_url or indicators[]" });
  }

  // Respondemos rápido (job async)
  res.json({ ok: true, started: true, run_id });

  let browser;
  try {
    browser = await chromium.launch({
      headless: true,
      args: ["--no-sandbox", "--disable-setuid-sandbox"],
    });

    const ctx = await browser.newContext({
      viewport: { width: 1400, height: 900 },
      userAgent:
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122 Safari/537.36",
    });

    const captured_at = new Date().toISOString();
    const snapshots = [];

    for (const ind of indicators) {
      const indicator_name = ind.name || ind.indicator_name || "unknown";
      const source_url = ind.source_url || ind.url;
      const timeframe = ind.timeframe || "raw";

      if (!source_url) continue;

      const page = await ctx.newPage();
      try {
        await page.goto(source_url, { waitUntil: "domcontentloaded", timeout: 60000 });
        await page.waitForLoadState("networkidle", { timeout: 60000 }).catch(() => {});
        await sleep(2000);

        const buffer = await page.screenshot({ fullPage: false, type: "png" });

        snapshots.push({
          indicator_name,
          timeframe,
          source_url,
          image_base64: buffer.toString("base64"),
          image_mime: "image/png",
        });
      } catch (e) {
        snapshots.push({
          indicator_name,
          timeframe,
          source_url,
          error: String(e?.message || e),
        });
      } finally {
        await page.close().catch(() => {});
      }
    }

    await fetch(callback_url, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ run_id, captured_at, snapshots }),
    });
  } catch (e) {
    console.error("Worker run failed:", e);
    try {
      await fetch(callback_url, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          run_id,
          captured_at: new Date().toISOString(),
          snapshots: [],
          error: String(e?.message || e),
        }),
      });
    } catch {}
  } finally {
    if (browser) await browser.close().catch(() => {});
  }
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(`Worker listening on port ${PORT}`);
});
