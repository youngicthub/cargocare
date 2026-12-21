import { Router, type IRouter } from "express";
import {
  CreateShipmentBody,
  CreateShipmentResponse,
  GetShipmentParams,
  GetShipmentResponse,
  ListShipmentsResponse,
} from "@workspace/api-zod";
import { db, shipmentsTable } from "@workspace/db";
import { desc, eq } from "drizzle-orm";

const router: IRouter = Router();

const toApiShipment = (shipment: typeof shipmentsTable.$inferSelect) => ({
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
  createdAt: shipment.createdAt,
  updatedAt: shipment.updatedAt,
});

router.get("/shipments", async (req, res) => {
  try {
    const shipments = await db
      .select()
      .from(shipmentsTable)
      .orderBy(desc(shipmentsTable.createdAt));

    res.json(ListShipmentsResponse.parse(shipments.map(toApiShipment)));
  } catch (error) {
    req.log.error({ err: error }, "Failed to list shipments");
    res.status(500).json({ error: "Unable to load shipments" });
  }
});

router.post("/shipments", async (req, res) => {
  const parsed = CreateShipmentBody.safeParse(req.body);

  if (!parsed.success) {
    res.status(400).json({ error: "Please provide all required shipment details." });
    return;
  }

  try {
    const [shipment] = await db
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
      })
      .returning();

    res.status(201).json(CreateShipmentResponse.parse(toApiShipment(shipment)));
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
    const [shipment] = await db
      .select()
      .from(shipmentsTable)
      .where(eq(shipmentsTable.trackingNumber, parsed.data.trackingNumber.toUpperCase()))
      .limit(1);

    if (!shipment) {
      res.status(404).json({ error: "Shipment not found." });
      return;
    }

    res.json(GetShipmentResponse.parse(toApiShipment(shipment)));
  } catch (error) {
    req.log.error({ err: error }, "Failed to get shipment");
    res.status(500).json({ error: "Unable to load shipment" });
  }
});

export default router;