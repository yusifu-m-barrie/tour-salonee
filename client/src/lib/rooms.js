export const BED_TYPES = {
  single: "Single bed",
  double: "Double bed",
  twin: "Two single beds",
  queen: "Queen bed",
  king: "King bed",
  triple: "Three single beds",
  family: "Family room (double and single beds)",
};

// Asked for when a property has a nightly price but its room types have not been entered yet.
export const BASIC_BED_TYPES = ["single", "double", "twin"];

const roomIdPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function wholeNumber(value, max) {
  const number = value === "" || value === null ? NaN : Number(value);
  return Number.isInteger(number) && number >= 1 && number <= max ? number : null;
}

/** Checks the room types entered for a property. New rooms get an id; saved rooms keep theirs. */
export function validateRoomTypes(input) {
  if (input === undefined || input === null) return { data: [] };
  if (!Array.isArray(input) || input.length > 20) return { error: "Add up to 20 room types." };

  const data = [];
  for (const item of input) {
    const name = typeof item?.name === "string" ? item.name.trim() : "";
    const price = item?.price === "" || item?.price === null ? NaN : Number(item?.price);
    const maxGuests = wholeNumber(item?.maxGuests, 20);
    const units = wholeNumber(item?.units, 100);
    if (name.length < 2 || name.length > 60) return { error: "Each room type needs a name of 2–60 characters." };
    if (!Object.hasOwn(BED_TYPES, item.bed)) return { error: `Choose the bed type for ${name}.` };
    if (!Number.isFinite(price) || price <= 0 || price > 1000000000) return { error: `Enter the nightly price for ${name}.` };
    if (!maxGuests) return { error: `${name} must sleep between 1 and 20 guests.` };
    if (!units) return { error: `Enter how many rooms of type ${name} there are (1–100).` };
    const id = typeof item.id === "string" && roomIdPattern.test(item.id) ? item.id.toLowerCase() : crypto.randomUUID();
    data.push({ id, name, bed: item.bed, price, maxGuests, units });
  }

  if (new Set(data.map((room) => room.id)).size !== data.length
    || new Set(data.map((room) => room.name.toLowerCase())).size !== data.length) {
    return { error: "Give each room type a different name." };
  }
  if (data.reduce((total, room) => total + room.units, 0) > 100) {
    return { error: "A property can have up to 100 rooms in total." };
  }
  return { data };
}

/**
 * The most rooms in use on any one night of a stay. Guests who leave on a date free the
 * room for guests arriving that date, so back-to-back stays never count twice.
 */
export function peakUnits(bookings, checkIn, checkOut) {
  const overlapping = bookings.filter((booking) => booking.checkIn < checkOut && booking.checkOut > checkIn);
  const nights = [checkIn, ...overlapping.map((booking) => booking.checkIn).filter((date) => date > checkIn)];
  return Math.max(...nights.map((night) => overlapping
    .filter((booking) => booking.checkIn <= night && booking.checkOut > night)
    .reduce((total, booking) => total + booking.units, 0)));
}

/** Rooms still free for the dates: in the whole property, and for each room type. */
export function roomsLeft({ roomTypes = [], inventoryUnits = 1 }, bookings, checkIn, checkOut) {
  const total = Math.max(0, inventoryUnits - peakUnits(bookings, checkIn, checkOut));
  const rooms = Object.fromEntries(roomTypes.map((room) => {
    const used = peakUnits(bookings.filter((booking) => booking.roomTypeId === room.id), checkIn, checkOut);
    return [room.id, Math.max(0, Math.min(total, room.units - used))];
  }));
  return { total, rooms };
}

export function addNights(date, nights) {
  const time = Date.parse(`${date}T00:00:00Z`);
  return Number.isNaN(time) || !Number.isInteger(nights) ? "" : new Date(time + nights * 86400000).toISOString().slice(0, 10);
}
