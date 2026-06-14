const EMISSIONS = {
  transport: [
    { id: 'car-petrol',  name: 'Petrol car',    icon: '🚗', factor: 0.21,  unit: 'km',   unitLabel: 'km driven',   desc: '0.21 kg per km' },
    { id: 'car-diesel',  name: 'Diesel car',    icon: '🚙', factor: 0.17,  unit: 'km',   unitLabel: 'km driven',   desc: '0.17 kg per km' },
    { id: 'car-ev',      name: 'Electric car',  icon: '⚡',  factor: 0.05,  unit: 'km',   unitLabel: 'km driven',   desc: '0.05 kg per km' },
    { id: 'bus',         name: 'Bus',           icon: '🚌', factor: 0.089, unit: 'km',   unitLabel: 'km travelled', desc: '0.089 kg per km' },
    { id: 'train',       name: 'Train',         icon: '🚆', factor: 0.041, unit: 'km',   unitLabel: 'km travelled', desc: '0.041 kg per km' },
    { id: 'metro',       name: 'Metro/Subway',  icon: '🚇', factor: 0.028, unit: 'km',   unitLabel: 'km travelled', desc: '0.028 kg per km' },
    { id: 'flight-short',name: 'Short-haul flight', icon: '✈️', factor: 0.255, unit: 'km', unitLabel: 'km flown', desc: '0.255 kg per km' },
    { id: 'flight-long', name: 'Long-haul flight',  icon: '🛫', factor: 0.195, unit: 'km', unitLabel: 'km flown', desc: '0.195 kg per km' },
    { id: 'motorbike',   name: 'Motorbike',     icon: '🏍️', factor: 0.114, unit: 'km',   unitLabel: 'km driven',   desc: '0.114 kg per km' },
    { id: 'bike',        name: 'Cycling',       icon: '🚴', factor: 0,     unit: 'trip', unitLabel: 'trips',       desc: '0 kg — zero emission' },
    { id: 'walk',        name: 'Walking',       icon: '🚶', factor: 0,     unit: 'trip', unitLabel: 'trips',       desc: '0 kg — zero emission' },
    { id: 'ferry',       name: 'Ferry',         icon: '⛴️', factor: 0.187, unit: 'km',   unitLabel: 'km travelled', desc: '0.187 kg per km' },
  ],
  food: [
    { id: 'beef-meal',       name: 'Beef meal',       icon: '🥩', factor: 6.6,  unit: 'meal', unitLabel: 'meals', desc: '6.6 kg per meal' },
    { id: 'lamb-meal',       name: 'Lamb meal',       icon: '🍖', factor: 5.9,  unit: 'meal', unitLabel: 'meals', desc: '5.9 kg per meal' },
    { id: 'pork-meal',       name: 'Pork meal',       icon: '🥓', factor: 2.9,  unit: 'meal', unitLabel: 'meals', desc: '2.9 kg per meal' },
    { id: 'chicken-meal',    name: 'Chicken meal',    icon: '🍗', factor: 1.8,  unit: 'meal', unitLabel: 'meals', desc: '1.8 kg per meal' },
    { id: 'fish-meal',       name: 'Fish meal',       icon: '🐟', factor: 1.4,  unit: 'meal', unitLabel: 'meals', desc: '1.4 kg per meal' },
    { id: 'eggs-meal',       name: 'Egg-based meal',  icon: '🍳', factor: 0.9,  unit: 'meal', unitLabel: 'meals', desc: '0.9 kg per meal' },
    { id: 'dairy-meal',      name: 'Dairy-heavy meal',icon: '🧀', factor: 1.1,  unit: 'meal', unitLabel: 'meals', desc: '1.1 kg per meal' },
    { id: 'vegetarian-meal', name: 'Vegetarian meal', icon: '🥦', factor: 0.8,  unit: 'meal', unitLabel: 'meals', desc: '0.8 kg per meal' },
    { id: 'vegan-meal',      name: 'Vegan meal',      icon: '🥗', factor: 0.5,  unit: 'meal', unitLabel: 'meals', desc: '0.5 kg per meal' },
    { id: 'coffee',          name: 'Coffee',          icon: '☕', factor: 0.28, unit: 'cup',  unitLabel: 'cups',  desc: '0.28 kg per cup' },
    { id: 'beer',            name: 'Beer',            icon: '🍺', factor: 0.5,  unit: 'pint', unitLabel: 'pints', desc: '0.5 kg per pint' },
    { id: 'wine',            name: 'Wine',            icon: '🍷', factor: 1.7,  unit: 'bottle', unitLabel: 'bottles', desc: '1.7 kg per bottle' },
  ],
  energy: [
    { id: 'electricity',    name: 'Electricity',       icon: '⚡', factor: 0.233, unit: 'kWh',  unitLabel: 'kWh used',     desc: '0.23 kg per kWh (UK grid)' },
    { id: 'gas-heating',    name: 'Gas heating',       icon: '🔥', factor: 0.202, unit: 'kWh',  unitLabel: 'kWh used',     desc: '0.2 kg per kWh' },
    { id: 'oil-heating',    name: 'Oil heating',       icon: '🛢️', factor: 0.247, unit: 'litre', unitLabel: 'litres used',  desc: '0.25 kg per litre' },
    { id: 'solar',          name: 'Solar generation',  icon: '☀️', factor: -0.18, unit: 'kWh',  unitLabel: 'kWh generated',desc: 'Saves 0.18 kg per kWh' },
    { id: 'ac-cooling',     name: 'Air conditioning',  icon: '❄️', factor: 0.35,  unit: 'hour', unitLabel: 'hours used',   desc: '0.35 kg per hour' },
    { id: 'ev-charge',      name: 'EV charging',       icon: '🔌', factor: 0.05,  unit: 'kWh',  unitLabel: 'kWh charged',  desc: '0.05 kg per kWh (EV efficiency)' },
    { id: 'hot-shower',     name: 'Hot shower',        icon: '🚿', factor: 0.35,  unit: 'min',  unitLabel: 'minutes',      desc: '0.35 kg per 10-min shower' },
    { id: 'tumble-dryer',   name: 'Tumble dryer',      icon: '🌀', factor: 1.1,   unit: 'load', unitLabel: 'loads',        desc: '1.1 kg per cycle' },
    { id: 'dishwasher',     name: 'Dishwasher',        icon: '🍽️', factor: 0.7,   unit: 'cycle', unitLabel: 'cycles',      desc: '0.7 kg per cycle' },
  ],
  shopping: [
    { id: 'clothing-item',   name: 'Clothing item',   icon: '👕', factor: 10.0, unit: 'item',    unitLabel: 'items',         desc: '10 kg per item avg' },
    { id: 'shoes',           name: 'Shoes',           icon: '👟', factor: 14.0, unit: 'pair',    unitLabel: 'pairs',         desc: '14 kg per pair' },
    { id: 'smartphone',      name: 'Smartphone',      icon: '📱', factor: 70.0, unit: 'device',  unitLabel: 'devices',       desc: '70 kg per device' },
    { id: 'laptop',          name: 'Laptop',          icon: '💻', factor: 300.0, unit: 'device', unitLabel: 'devices',       desc: '300 kg per device' },
    { id: 'tv',              name: 'TV',              icon: '📺', factor: 350.0, unit: 'device', unitLabel: 'devices',       desc: '350 kg per device' },
    { id: 'online-delivery', name: 'Online delivery', icon: '📦', factor: 0.5,  unit: 'package', unitLabel: 'packages',     desc: '0.5 kg per package' },
    { id: 'book',            name: 'Book',            icon: '📚', factor: 1.0,  unit: 'book',   unitLabel: 'books',         desc: '1 kg per book' },
    { id: 'streaming-hour',  name: 'Video streaming', icon: '📡', factor: 0.036, unit: 'hour',  unitLabel: 'hours',         desc: '0.036 kg per hour' },
    { id: 'grocery-shop',    name: 'Weekly groceries',icon: '🛒', factor: 3.4,  unit: 'shop',   unitLabel: 'shopping trips', desc: '3.4 kg per weekly shop' },
    { id: 'car-service',     name: 'Car service',     icon: '🔧', factor: 22.0, unit: 'service', unitLabel: 'services',     desc: '22 kg per service' },
  ],
};

const EQUIVALENTS = [
  { max: 0.5,   text: 'about the same as charging a laptop' },
  { max: 1.0,   text: 'like streaming 4 hours of video' },
  { max: 2.0,   text: 'equivalent to ~10 km in a petrol car' },
  { max: 5.0,   text: 'like running a tumble dryer 4 times' },
  { max: 10.0,  text: 'roughly a day of average UK emissions' },
  { max: 20.0,  text: 'equal to planting ~1 tree\'s annual absorption' },
  { max: 50.0,  text: 'like a short-haul return flight' },
  { max: 200.0, text: 'comparable to manufacturing a smartphone' },
  { max: Infinity, text: 'a significant portion of a monthly footprint' },
];

function getEquivalent(kg) {
  for (const eq of EQUIVALENTS) {
    if (Math.abs(kg) <= eq.max) return eq.text;
  }
  return EQUIVALENTS[EQUIVALENTS.length - 1].text;
}

function getActivity(category, id) {
  return (EMISSIONS[category] || []).find(a => a.id === id);
}
