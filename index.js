import express from "express";

const app = express();
app.use(express.json());

// Health check (GET)
app.get("/health", (req, res) => {
  res.json({ ok: true });
});

// ✅ FIX: endpoint que Lovable está llamando (POST /)
app.post("/", async (req, res) => {
  console.log("Trigger recibido desde Lovable");
  res.status(200).json({
    success: true,
    message: "Worker triggered",
    receivedBody: req.body ?? null,
  });
});

const port = process.env.PORT || 3000;
app.listen(port, () => {
  console.log("Worker listening on port", port);
});
