import assert from "node:assert/strict";
import test from "node:test";
import { validateBookingInput, validateDestinationInput, validatePackageInput } from "./tms-data.js";

const destinationId = "36570248-993a-4a2d-90f3-0d85e7506f41";

test("validates and normalizes destination records for authority publishing", () => {
  const result = validateDestinationInput({
    name: "Tacugama Chimpanzee Sanctuary",
    slug: "tacugama-chimpanzee-sanctuary",
    district: "Western Area Rural",
    description: "A forest sanctuary and conservation destination near Freetown.",
    imageUrl: "",
    status: "published",
    featured: true,
  });

  assert.equal(result.error, undefined);
  assert.equal(result.data.featured, true);
});

test("accepts up to 50 uploaded destination photos and rejects the 51st", () => {
  const images = Array.from({ length: 50 }, (_, index) => ({
    url: `/api/property-photos/36570248-993a-4a2d-90f3-0d85e7506f41.jpg`,
    alt: `Photo ${index + 1}`,
  }));
  const input = {
    name: "Tacugama Chimpanzee Sanctuary",
    slug: "tacugama-chimpanzee-sanctuary",
    district: "Western Area Rural",
    description: "A forest sanctuary and conservation destination near Freetown.",
    images,
    status: "published",
  };

  assert.equal(validateDestinationInput(input).data.images.length, 50);
  assert.match(validateDestinationInput({ ...input, images: [...images, images[0]] }).error, /up to 50/i);
});

test("validates package photo galleries and included-item selections", () => {
  const result = validatePackageInput({
    destinationId,
    title: "Freetown coastal day",
    slug: "freetown-coastal-day",
    description: "A guided coastal day trip with transport and local food included.",
    durationDays: 1,
    maxGroupSize: 8,
    price: 250,
    currency: "SLE",
    startLocation: "Aberdeen, Freetown",
    images: [{ url: "/api/property-photos/36570248-993a-4a2d-90f3-0d85e7506f41.webp" }],
    includes: ["Local guide", "Transport", "Local guide"],
    status: "published",
  });

  assert.equal(result.error, undefined);
  assert.equal(result.data.images.length, 1);
  assert.deepEqual(result.data.includes, ["Local guide", "Transport"]);
});

test("rejects tour packages whose destination identifier is malformed", () => {
  const result = validatePackageInput({
    destinationId: "not-a-uuid",
    title: "Freetown coastal day",
    slug: "freetown-coastal-day",
    description: "A guided coastal day trip with transport and local food included.",
    durationDays: 1,
    maxGroupSize: 8,
    price: 250,
    currency: "SLE",
    startLocation: "Aberdeen, Freetown",
    includes: ["Local guide"],
    status: "published",
  });

  assert.match(result.error, /valid destination/i);
});

test("accepts a future booking request and rejects impossible calendar dates", () => {
  const future = new Date(Date.now() + 86400000 * 2).toISOString().slice(0, 10);
  const valid = validateBookingInput({
    packageId: destinationId,
    tourDate: future,
    participants: 2,
    visitorOrigin: "domestic",
  });
  const invalidDate = validateBookingInput({
    packageId: destinationId,
    tourDate: "2026-02-31",
    participants: 2,
    visitorOrigin: "domestic",
  });

  assert.equal(valid.error, undefined);
  assert.match(invalidDate.error, /valid tour date/i);
});
