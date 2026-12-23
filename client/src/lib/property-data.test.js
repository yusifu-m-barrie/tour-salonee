import assert from "node:assert/strict";
import test from "node:test";
import { serializeProperty, validatePropertyInput } from "./property-data.js";

const validProperty = {
  name: "Coastline hideaway",
  slug: "coastline-hideaway",
  location: "Tokeh Beach, Western Area",
  city: "Tokeh Beach",
  category: "Beach stays",
  description: "A welcoming coastal stay with access to the beach and local attractions.",
  price: 250,
  currency: "SLE",
  inventoryUnits: 3,
  images: [{ url: "https://example.com/stay.jpg" }],
  status: "draft",
};

test("accepts a property with a valid photo", () => {
  const result = validatePropertyInput(validProperty);
  assert.equal(result.error, undefined);
  assert.equal(result.data.inventoryUnits, 3);
});

test("defaults accommodation inventory and rejects invalid unit counts", () => {
  assert.equal(validatePropertyInput({ ...validProperty, inventoryUnits: undefined }).data.inventoryUnits, 1);
  assert.match(validatePropertyInput({ ...validProperty, inventoryUnits: 0 }).error, /rooms or accommodation units/i);
});

test("takes the price, capacity and room count from the room types", () => {
  const { data } = validatePropertyInput({
    ...validProperty,
    price: "",
    roomTypes: [
      { name: "Single", bed: "single", price: 400, maxGuests: 1, units: 2 },
      { name: "Double", bed: "double", price: 700, maxGuests: 2, units: 5 },
    ],
  });
  assert.equal(data.price, 400);
  assert.equal(data.maxGuests, 2);
  assert.equal(data.inventoryUnits, 7);
  assert.equal(serializeProperty({ id: "x", manager_id: "y", room_types: data.roomTypes }).managerId, undefined);
  assert.ok(!JSON.stringify(serializeProperty({ id: "x", orange_money_number: "076123456", afrimoney_number: "077123456" })).includes("123456"));
});

test("accepts up to 50 photos and rejects the 51st", () => {
  const fiftyPhotos = {
    ...validProperty,
    images: Array.from({ length: 50 }, (_, index) => ({
      url: `https://example.com/stay-${index}.jpg`,
    })),
  };
  assert.equal(validatePropertyInput(fiftyPhotos).error, undefined);

  const property = {
    ...validProperty,
    images: Array.from({ length: 51 }, (_, index) => ({
      url: `https://example.com/stay-${index}.jpg`,
    })),
  };

  assert.match(validatePropertyInput(property).error, /between 1 and 50/i);
});

test("accepts uploaded property photo paths and rejects unsafe local paths", () => {
  assert.equal(validatePropertyInput({
    ...validProperty,
    images: [{ url: "/api/property-photos/123e4567-e89b-12d3-a456-426614174000.jpg" }],
  }).error, undefined);
  assert.match(validatePropertyInput({
    ...validProperty,
    images: [{ url: "/uploads/../private.jpg" }],
  }).error, /valid photo URLs/i);
});

test("validates optional check-in and check-out local date-times", () => {
  assert.equal(validatePropertyInput({
    ...validProperty,
    checkInFrom: "2026-12-17T14:30",
    checkOutBy: "2026-12-18T11:00",
  }).error, undefined);

  assert.match(validatePropertyInput({
    ...validProperty,
    checkInFrom: "2026-02-30T14:30",
  }).error, /valid check-in/i);
});

test("serializes PostgreSQL property rows for the public site and admin editor", () => {
  const property = serializeProperty({
    id: "c635bbf3-6eb3-4f3e-b02e-4587e937b4c1",
    slug: "coastline-hideaway",
    name: "Coastline hideaway",
    price: "250.50",
    rating: "4.8",
    images: [{ url: "https://example.com/stay.jpg", alt: "Coast" }],
    max_guests: 4,
    inventory_units: 3,
    check_in_from: "14:00",
    check_out_by: "11:00",
    cancellation_policy: "Free cancellation",
    amenities: ["Wi-Fi"],
  });

  assert.equal(property.id, "coastline-hideaway");
  assert.equal(property.adminId, "c635bbf3-6eb3-4f3e-b02e-4587e937b4c1");
  assert.equal(property.price, 250.5);
  assert.equal(property.rating, 4.8);
  assert.equal(property.maxGuests, 4);
  assert.equal(property.inventoryUnits, 3);
  assert.equal(property.checkInFrom, "14:00");
  assert.deepEqual(property.amenities, ["Wi-Fi"]);
});
