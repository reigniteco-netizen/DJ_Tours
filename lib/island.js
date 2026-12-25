// The map of Dominica with the places DG Tours visits.
// Coastline, roads, rivers and place positions: OpenStreetMap contributors (ODbL; the credit on the page is required).
// Mountain shading in public/img/dominica-relief.jpg: SRTM elevation data, courtesy of the U.S. Geological Survey.
const SHAPE = require('./island-shape.json');

// A stop typed in the admin page gets a pin when its name matches one here.
// at: latitude, longitude. label: where its name goes, in map units from the pin; negative x puts it on the left.
const PLACES = {
  'emerald pool': { at: [15.3972, -61.3119], label: [15, 6] },
  'spanny falls': { at: [15.4017, -61.3475], label: [-15, 11] },
  'jacko falls': { at: [15.4004, -61.3429], label: [20, -20] },
  'river tubing': { at: [15.4138, -61.3861], label: [-15, -2] }, // Layou River; the exact start point is not confirmed
  'milton falls': { at: [15.5169, -61.4295], label: [15, 6] },
  'indian river': { at: [15.5707, -61.4525], label: [16, 12] },
  'red rocks': { at: [15.5959, -61.3432], label: [14, -22] },
  'chocolate factory': { at: [15.5938, -61.3408], label: [22, 10] },
  'chaudiere pool': { at: [15.5684, -61.3744], label: [15, 8] },
  'batibou beach': { at: [15.5969, -61.3697], label: [-10, -22] },
  'titou gorge': { at: [15.3293, -61.3243], label: [15, 0] },
  'trafalgar falls': { at: [15.3277, -61.334], label: [-15, 0] },
  'hot springs': { at: [15.3157, -61.3365], label: [15, 14] },
  'champagne reef': { at: [15.2447, -61.3733], label: [-15, 6] },
  'cabrits national park': { at: [15.5862, -61.4737], label: [12, -14] },
  'middleham falls': { at: [15.3483, -61.3358], label: [-15, 6] },
  'scotts head': { at: [15.2146, -61.3728], label: [-15, 6] },
  'boiling lake': { at: [15.3184, -61.2944], label: [15, 6] },
};
const TOWNS = [{ lines: ['Portsmouth'], at: [15.5785, -61.4575] }, { lines: ['Roseau', 'cruise port'], at: [15.2964, -61.3878] }, { lines: ['Airport'], at: [15.5466, -61.3017], east: true }];
const PEAKS = [['Morne Diablotins', [15.504, -61.398], 22], ['Morne Trois Pitons', [15.3712, -61.3276], -11]];
// The shapes and the shading image were drawn with this same scale.
const xy = ([lat, lon]) => [Math.round((lon + 61.5) * 1706), Math.round((15.655 - lat) * 1759)];

function map(tours, esc) {
  const pins = new Map();
  for (const t of tours) {
    for (const stop of t.stops) {
      const key = stop.toLowerCase();
      if (PLACES[key]) pins.set(key, { name: stop, label: PLACES[key].label, at: xy(PLACES[key].at), tours: [...(pins.get(key)?.tours || []), t.id] });
    }
  }
  const town = ({ lines, at, east }) => {
    const [x, y] = xy(at);
    const tx = east ? x + 12 : x - 12;
    return `<g class="town"><rect x="${x - 4}" y="${y - 4}" width="8" height="8"/><text y="${y + 6}" text-anchor="${east ? 'start' : 'end'}">${lines.map((l, i) => `<tspan x="${tx}" dy="${i * 20}">${l}</tspan>`).join('')}</text></g>`;
  };
  const peak = ([name, at, dy]) => {
    const [x, y] = xy(at);
    return `<g class="peak"><path d="M${x} ${y - 6}l6 11h-12z"/><text x="${x}" y="${y + dy}" text-anchor="middle">${name}</text></g>`;
  };
  const pin = (p) => {
    const [x, y] = p.at, [dx, dy] = p.label;
    const line = Math.abs(dy) > 12 ? `<path d="M${x} ${y}L${x + dx * 0.8} ${y + dy - 5}"/>` : '';
    return `<g class="pin" data-tours="${esc(p.tours.join(' '))}">${line}<circle cx="${x}" cy="${y}" r="5"/><text x="${x + dx}" y="${y + dy}"${dx < 0 ? ' text-anchor="end"' : ''}>${esc(p.name)}</text></g>`;
  };
  return `<svg class="map" viewBox="-62 6 560 796" role="img" aria-label="Map of Dominica showing the stops on each tour"><clipPath id="isle"><path d="${SHAPE.coast}"/></clipPath><path class="shore" d="${SHAPE.coast}"/><g clip-path="url(#isle)"><image href="/img/dominica-relief.jpg" x="30" y="20" width="420" height="772" preserveAspectRatio="none"/><path class="river" d="${SHAPE.rivers}"/><path class="road minor" d="${SHAPE.minor}"/><path class="road" d="${SHAPE.main}"/></g><path class="coast" d="${SHAPE.coast}"/>${PEAKS.map(peak).join('')}${TOWNS.map(town).join('')}${[...pins.values()].map(pin).join('')}</svg>`;
}

// The island shape on its own, used as a faint background.
const outline = () => `<svg class="outline" viewBox="30 20 420 772" aria-hidden="true"><path d="${SHAPE.outline}"/></svg>`;

// Whether any of a tour's stops can be shown on the map.
const hasPins = (t) => t.stops.some((s) => PLACES[s.toLowerCase()]);

module.exports = { map, outline, hasPins };
