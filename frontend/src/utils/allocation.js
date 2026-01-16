console.log("ALLOCATION MODULE LOADED");

export function calculateHPS(data, weights) {

  const dist = Number(data.distance || 0);

  const distanceScore = Math.min((dist / 500) * 100, 100);

  const yearScore =
    Number(data.year) === 1 ? 100 :
    Number(data.year) === 2 ? 80 :
    Number(data.year) === 3 ? 60 : 40;

  const medicalScore = data.medical ? 100 : 0;

  const socioScore =
    data.socioEconomic === "low" ? 100 :
    data.socioEconomic === "mid" ? 50 : 0;

  const pastScore = data.pastUsage ? 0 : 100;

  return Number((
    weights.distance * distanceScore +
    weights.year * yearScore +
    weights.medical * medicalScore +
    weights.socioEconomic * socioScore +
    weights.pastUsage * pastScore
  ).toFixed(2));
}

export function runAllocation(applicants, config) {

  console.log("INPUT TO ALLOCATION:", applicants, config);

  const scored = applicants.map(a => ({
    ...a,
    hpsScore: calculateHPS(a, config.weights)
  }));

  scored.sort((a, b) => b.hpsScore - a.hpsScore);

  return scored.map((a, i) => ({
    ...a,
    status: i < config.totalRooms ? "allocated" : "waitlisted",
    roomNumber: i < config.totalRooms ? `Room-${100 + i}` : null
  }));
}
