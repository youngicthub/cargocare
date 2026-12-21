import {
  db,
  shipmentEventsTable,
  shipmentsTable,
} from "../../../../lib/db/src/index.js";

const DEMO_TRACKING_NUMBER = "CCH-284731";

export async function ensureDemoShipment() {
  const now = new Date();
  const estimatedDelivery = new Date(now.getTime() + 2 * 60 * 60 * 1000);

  await db.transaction(async (tx) => {
    const [shipment] = await tx
      .insert(shipmentsTable)
      .values({
        trackingNumber: DEMO_TRACKING_NUMBER,
        origin: "Portland, OR",
        destination: "Boise, ID",
        recipientName: "Horizon Studio",
        serviceType: "Dedicated delivery",
        status: "in_transit",
        currentLocation: "Ontario, OR",
        estimatedDelivery,
        notes: "Demo shipment for the public tracking experience.",
        createdAt: now,
        updatedAt: now,
      })
      .onConflictDoNothing({ target: shipmentsTable.trackingNumber })
      .returning();

    if (!shipment) return;

    await tx.insert(shipmentEventsTable).values([
      {
        shipmentId: shipment.id,
        status: "created",
        location: "Portland, OR",
        note: "Shipment record created.",
        occurredAt: new Date(now.getTime() - 3 * 60 * 60 * 1000),
      },
      {
        shipmentId: shipment.id,
        status: "collected",
        location: "Portland, OR",
        note: "Collected from sender and checked into the network.",
        occurredAt: new Date(now.getTime() - 2 * 60 * 60 * 1000),
      },
      {
        shipmentId: shipment.id,
        status: "in_transit",
        location: "Ontario, OR",
        note: "On the move toward the delivery window.",
        occurredAt: now,
      },
    ]);
  });
}
