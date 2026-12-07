import { partialUpdateSchema } from "#shared/partial-update-schema.js";
import { routeParam } from "../lib/routeParam.js";
import type { Express } from "express";
import { z } from "zod";
import { storage } from "../storage.js";
import { insertFaqSchema } from "#shared/schema.js";
import { requireAdmin, sendError, setPublicCache } from "./_shared.js";

export function registerFaqRoutes(app: Express) {
  app.get("/api/faqs", async (_req, res) => {
    try {
      const faqList = await storage.getFaqs();
      setPublicCache(res, 300);
      res.json(faqList);
    } catch (err) {
      console.error("[faqs] GET /api/faqs failed:", err);
      res.status(500).json({ message: "Failed to load FAQs" });
    }
  });

  app.post("/api/faqs", requireAdmin, async (req, res) => {
    try {
      const validatedData = insertFaqSchema.parse(req.body);
      const faq = await storage.createFaq(validatedData);
      res.status(201).json(faq);
    } catch (err) {
      if (err instanceof z.ZodError) {
        return res.status(400).json({ message: "Validation error", errors: err.issues });
      }
      sendError(res, err, "Failed to create FAQ");
    }
  });

  app.put("/api/faqs/:id", requireAdmin, async (req, res) => {
    try {
      const validatedData = partialUpdateSchema(insertFaqSchema).parse(req.body);
      const faq = await storage.updateFaq(Number(routeParam(req, "id")), validatedData);
      res.json(faq);
    } catch (err) {
      if (err instanceof z.ZodError) {
        return res.status(400).json({ message: "Validation error", errors: err.issues });
      }
      sendError(res, err, "Failed to update FAQ");
    }
  });

  app.delete("/api/faqs/:id", requireAdmin, async (req, res) => {
    try {
      await storage.deleteFaq(Number(routeParam(req, "id")));
      res.json({ success: true });
    } catch (err) {
      sendError(res, err, "Failed to delete FAQ");
    }
  });
}
