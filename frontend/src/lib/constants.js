export const ROOM_TYPES = {
  single: { label: "Single sharing", beds: 1 },
  double: { label: "Double sharing", beds: 2 },
  triple: { label: "Triple sharing", beds: 3 },
};

export const CRITERIA = {
  distance: "Distance from home",
  year: "Year of study",
  medical: "Medical need",
  income: "Family income",
  pastUsage: "No hostel room before",
};

export const INCOME = { low: "Low", mid: "Middle", high: "High" };
export const YEARS = { 1: "1st year", 2: "2nd year", 3: "3rd year", 4: "4th year" };
export const HOSTEL_TYPES = { boys: "Boys’ hostel", girls: "Girls’ hostel" };
export const ORDINAL = ["", "first", "second", "third"];

// Same starting rules as functions/src/allocation.js, shown until an admin saves their own.
export const DEFAULT_SETTINGS = {
  applicationsOpen: false,
  collegeDomain: "",
  maxDistanceKm: 500,
  weights: { distance: 30, year: 20, medical: 20, income: 20, pastUsage: 10 },
};

export function emailAllowed(email, settings) {
  const domain = settings.collegeDomain;
  return !domain || email.toLowerCase().split("@")[1] === domain;
}
