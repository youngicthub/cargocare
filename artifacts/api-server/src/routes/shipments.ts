import { Router, type IRouter } from "express";
import {
  CreateShipmentBody,
  CreateShipmentResponse,
  GetShipmentParams,
  GetShipmentResponse,
  ListShipmentsResponse,
  UpdateShipmentBody,
  UpdateShipmentResponse,
} from "../../../../lib/api-zod/src/index.js";
import {
  db,
  shipmentEventsTable,
  shipmentsTable,
} from "../../../../lib/db/src/index.js";
import { asc, desc, eq } from "drizzle-orm";
import { requireAdmin } from "../middlewares/require-admin.js";
import { ensureDemoShipment } from "../lib/seed.js";

const router: IRouter = Router();

const toApiEvent = (event: typeof shipmentEventsTable.$inferSelect) => ({
  id: String(event.id),
  status: event.status as
    | "created"
    | "collected"
    | "in_transit"
    | "out_for_delivery"
    | "delivered",
  location: event.location,
  note: event.note,
  occurredAt: event.occurredAt,
});

const toApiShipment = (
  shipment: typeof shipmentsTable.$inferSelect,
  events: (typeof shipmentEventsTable.$inferSelect)[] = [],
) => ({
  id: String(shipment.id),
  trackingNumber: shipment.trackingNumber,
  origin: shipment.origin,
  destination: shipment.destination,
  recipientName: shipment.recipientName,
  serviceType: shipment.serviceType,
  status: shipment.status as
    | "created"
    | "collected"
    | "in_transit"
    | "out_for_delivery"
    | "delivered",
  currentLocation: shipment.currentLocation,
  estimatedDelivery: shipment.estimatedDelivery,
  notes: shipment.notes,
  media: shipment.media,
  createdAt: shipment.createdAt,
  updatedAt: shipment.updatedAt,
  events: events.map(toApiEvent),
});

async function getEvents(shipmentId: number) {
  return db
    .select()
    .from(shipmentEventsTable)
    .where(eq(shipmentEventsTable.shipmentId, shipmentId))
    .orderBy(asc(shipmentEventsTable.occurredAt), asc(shipmentEventsTable.id));
}

async function getShipmentByTrackingNumber(trackingNumber: string) {
  const [shipment] = await db
    .select()
    .from(shipmentsTable)
    .where(eq(shipmentsTable.trackingNumber, trackingNumber))
    .limit(1);
  if (!shipment) return null;
  const events = await getEvents(shipment.id);
  return toApiShipment(shipment, events);
}

router.get("/shipments", requireAdmin, async (req, res) => {
  try {
    const shipments = await db
      .select()
      .from(shipmentsTable)
      .orderBy(desc(shipmentsTable.updatedAt), desc(shipmentsTable.createdAt));
    const records = await Promise.all(
      shipments.map(async (shipment) =>
        toApiShipment(shipment, await getEvents(shipment.id)),
      ),
    );
    res.json(ListShipmentsResponse.parse(records));
  } catch (error) {
    req.log.error({ err: error }, "Failed to list shipments");
    res.status(500).json({ error: "Unable to load shipments" });
  }
});

router.post("/shipments", requireAdmin, async (req, res) => {
  const parsed = CreateShipmentBody.safeParse(req.body);

  if (!parsed.success) {
    res.status(400).json({ error: "Please provide all required shipment details." });
    return;
  }

  try {
    const created = await db.transaction(async (tx) => {
      const [shipment] = await tx
        .insert(shipmentsTable)
        .values({
          trackingNumber: parsed.data.trackingNumber.trim().toUpperCase(),
          origin: parsed.data.origin.trim(),
          destination: parsed.data.destination.trim(),
          recipientName: parsed.data.recipientName.trim(),
          serviceType: parsed.data.serviceType.trim(),
          status: parsed.data.status,
          currentLocation: parsed.data.currentLocation.trim(),
          estimatedDelivery: parsed.data.estimatedDelivery ?? null,
          notes: parsed.data.notes?.trim() || null,
          media:
            parsed.data.media?.map((item) => ({
              name: item.name ?? "",
              type: item.type ?? "",
              dataUrl: item.dataUrl ?? "",
            })) ?? [],
        })
        .returning();

      await tx.insert(shipmentEventsTable).values({
        shipmentId: shipment.id,
        status: shipment.status,
        location: shipment.currentLocation,
        note: "Shipment record created.",
        occurredAt: shipment.createdAt,
      });

      return shipment;
    });

    const response = toApiShipment(created, await getEvents(created.id));
    res.status(201).json(CreateShipmentResponse.parse(response));
  } catch (error: unknown) {
    if (
      typeof error === "object" &&
      error !== null &&
      "code" in error &&
      error.code === "23505"
    ) {
      res.status(409).json({ error: "That tracking number already exists." });
      return;
    }

    req.log.error({ err: error }, "Failed to create shipment");
    res.status(500).json({ error: "Unable to create shipment" });
  }
});

router.get("/shipments/:trackingNumber", async (req, res) => {
  const parsed = GetShipmentParams.safeParse(req.params);

  if (!parsed.success) {
    res.status(400).json({ error: "Invalid tracking number." });
    return;
  }

  try {
    // The standalone server seeds this on boot. On Vercel, initialize the
    // optional demo record when requested because functions have no boot hook.
    if (parsed.data.trackingNumber.trim().toUpperCase() === "CCH-284731") {
      await ensureDemoShipment();
    }
    const shipment = await getShipmentByTrackingNumber(
      parsed.data.trackingNumber.trim().toUpperCase(),
    );
    if (!shipment) {
      res.status(404).json({ error: "Shipment not found." });
      return;
    }
    res.json(GetShipmentResponse.parse(shipment));
  } catch (error) {
    req.log.error({ err: error }, "Failed to get shipment");
    res.status(500).json({ error: "Unable to load shipment" });
  }
});

router.put("/shipments/:trackingNumber", requireAdmin, async (req, res) => {
  const params = GetShipmentParams.safeParse(req.params);
  const parsed = UpdateShipmentBody.safeParse(req.body);

  if (!params.success || !parsed.success) {
    res.status(400).json({ error: "Please provide all shipment update details." });
    return;
  }

  try {
    const updated = await db.transaction(async (tx) => {
      const trackingNumber = params.data.trackingNumber.trim().toUpperCase();
      const [existing] = await tx
        .select()
        .from(shipmentsTable)
        .where(eq(shipmentsTable.trackingNumber, trackingNumber))
        .limit(1);

      if (!existing) return null;

      const [shipment] = await tx
        .update(shipmentsTable)
        .set({
          origin: parsed.data.origin.trim(),
          destination: parsed.data.destination.trim(),
          recipientName: parsed.data.recipientName.trim(),
          serviceType: parsed.data.serviceType.trim(),
          status: parsed.data.status,
          currentLocation: parsed.data.currentLocation.trim(),
          estimatedDelivery: parsed.data.estimatedDelivery ?? null,
          notes: parsed.data.notes?.trim() || null,
          media:
            parsed.data.media?.map((item) => ({
              name: item.name ?? "",
              type: item.type ?? "",
              dataUrl: item.dataUrl ?? "",
            })) ?? existing.media,
          updatedAt: new Date(),
        })
        .where(eq(shipmentsTable.id, existing.id))
        .returning();

      await tx.insert(shipmentEventsTable).values({
        shipmentId: shipment.id,
        status: shipment.status,
        location: shipment.currentLocation,
        note: parsed.data.eventNote?.trim() || null,
        occurredAt: shipment.updatedAt,
      });

      return shipment;
    });

    if (!updated) {
      res.status(404).json({ error: "Shipment not found." });
      return;
    }

    const response = toApiShipment(updated, await getEvents(updated.id));
    res.json(UpdateShipmentResponse.parse(response));
  } catch (error) {
    req.log.error({ err: error }, "Failed to update shipment");
    res.status(500).json({ error: "Unable to update shipment" });
  }
});

export default router;
