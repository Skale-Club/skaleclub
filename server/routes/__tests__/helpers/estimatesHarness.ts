import express from "express";
import { db } from "../../../db.js";
import { storage } from "../../../storage.js";
import { registerEstimatesRoutes } from "../../estimates.js";
import type { Estimate, InsertEstimate } from "#shared/schema.js";

export function createEstimatesHarness() {
  const rows = new Map<number, Estimate>();
  let nextId = 1;
  (db as unknown as { select: () => unknown }).select = () => ({
    from: () => ({ where: async () => [{ isAdmin: true }] }),
  });
  Object.assign(storage, {
    async listEstimates() {
      return { data: Array.from(rows.values()).map((row) => ({ ...row, viewCount: 0, lastViewedAt: null })), total: rows.size };
    },
    async getEstimate(id: number) {
      return rows.get(id);
    },
    async getEstimateBySlug(slug: string) {
      return Array.from(rows.values()).find((row) => row.slug === slug);
    },
    async createEstimate(data: InsertEstimate) {
      const row: Estimate = {
        id: nextId++, clientName: data.clientName, slug: data.slug,
        companyName: data.companyName ?? null, contactName: data.contactName ?? null,
        note: data.note ?? null, accessCode: data.accessCode ?? null, services: data.services ?? [],
        thumbnailUrl: data.thumbnailUrl ?? null, thumbnailSignature: data.thumbnailSignature ?? null,
        createdAt: new Date(), updatedAt: new Date(),
      };
      rows.set(row.id, row);
      return row;
    },
    async updateEstimate(id: number, data: Partial<InsertEstimate>) {
      const current = rows.get(id);
      if (!current) return undefined;
      const changes = Object.fromEntries(Object.entries(data).filter(([, value]) => value !== undefined));
      const updated = { ...current, ...changes, updatedAt: new Date() };
      rows.set(id, updated);
      return updated;
    },
    async deleteEstimate(id: number) {
      rows.delete(id);
    },
    async recordEstimateView() {},
  });

  const app = express();
  app.use(express.json({ limit: "1mb" }));
  app.use((req, _res, next) => {
    (req as unknown as { session: object }).session = req.get("x-test-admin") === "1" ? { userId: "test-admin" } : {};
    next();
  });
  registerEstimatesRoutes(app, undefined, async () => ({}));
  app.get("/api/admin/session", (req, res) => req.get("x-test-admin") === "1"
    ? res.json({ isAdmin: true, email: "admin@example.test", firstName: "Test", lastName: "Admin" })
    : res.status(401).json({ message: "Authentication required" }));
  app.get("/api/supabase-config", (_req, res) => res.json({}));
  app.get("/api/company-settings", (_req, res) => res.json({ companyName: "Skale Club", sectionsOrder: [] }));
  return { app, rows };
}
