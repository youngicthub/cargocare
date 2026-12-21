import { integer, pgTable, serial, text, timestamp } from "drizzle-orm/pg-core";
import { shipmentsTable } from "./shipments.js";

export const shipmentEventsTable = pgTable("shipment_events", {
  id: serial("id").primaryKey(),
  shipmentId: integer("shipment_id")
    .notNull()
    .references(() => shipmentsTable.id, { onDelete: "cascade" }),
  status: text("status").notNull(),
  location: text("location").notNull(),
  note: text("note"),
  occurredAt: timestamp("occurred_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});