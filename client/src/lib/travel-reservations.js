import { BED_TYPES } from "./rooms.js";

const slugPattern = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function isCalendarDate(value) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

function isFutureOrToday(value, today = new Date().toISOString().slice(0, 10)) {
  return isCalendarDate(value) && value >= today;
}

export function nightsBetween(checkIn, checkOut) {
  if (!isCalendarDate(checkIn) || !isCalendarDate(checkOut) || checkOut <= checkIn) return 0;
  return (Date.parse(`${checkOut}T00:00:00.000Z`) - Date.parse(`${checkIn}T00:00:00.000Z`)) / 86400000;
}

export function stayTotal(nightlyRate, nights, units) {
  return nightlyRate * nights * units;
}

export function validateTravelReservationInput(input, today = new Date().toISOString().slice(0, 10)) {
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    return { error: "Provide reservation details." };
  }

  const guests = Number(input.guests);
  const units = input.type === "accommodation" ? Number(input.units ?? 1) : 0;
  const specialRequests = typeof input.specialRequests === "string" ? input.specialRequests.trim() : "";
  if (!Number.isInteger(guests) || guests < 1 || guests > 100) {
    return { error: "Guest count must be between 1 and 100." };
  }
  if (specialRequests.length > 500) return { error: "Special requests must be 500 characters or fewer." };

  if (input.type === "accommodation") {
    if (!Number.isInteger(units) || units < 1 || units > 100) {
      return { error: "Choose between 1 and 100 rooms or accommodation units." };
    }
    const propertySlug = typeof input.propertySlug === "string" ? input.propertySlug.trim().toLowerCase() : "";
    const checkIn = typeof input.checkIn === "string" ? input.checkIn : "";
    const checkOut = typeof input.checkOut === "string" ? input.checkOut : "";
    const nights = nightsBetween(checkIn, checkOut);
    if (!slugPattern.test(propertySlug) || propertySlug.length > 90) {
      return { error: "Choose a valid property." };
    }
    if (!isFutureOrToday(checkIn, today) || !isCalendarDate(checkOut)) {
      return { error: "Choose valid check-in and check-out dates." };
    }
    if (nights < 1 || nights > 90) return { error: "Choose a stay of 1 to 90 nights." };
    const roomTypeId = typeof input.roomTypeId === "string" ? input.roomTypeId.toLowerCase() : "";
    const bedType = typeof input.bedType === "string" ? input.bedType : "";
    if (roomTypeId && !uuidPattern.test(roomTypeId)) return { error: "Choose a room type." };
    if (!roomTypeId && !Object.hasOwn(BED_TYPES, bedType)) return { error: "Choose a room or bed type." };
    return { data: { type: "accommodation", propertySlug, checkIn, checkOut, guests, units, nights, roomTypeId, bedType, specialRequests } };
  }

  if (input.type === "destination_visit") {
    const destinationId = typeof input.destinationId === "string" ? input.destinationId : "";
    const visitDate = typeof input.visitDate === "string" ? input.visitDate : "";
    if (!uuidPattern.test(destinationId)) return { error: "Choose a valid published destination." };
    if (!isFutureOrToday(visitDate, today)) return { error: "Choose a valid visit date that has not passed." };
    return { data: { type: "destination_visit", destinationId, visitDate, guests, units: 0, specialRequests } };
  }

  return { error: "Choose an accommodation or destination visit." };
}
