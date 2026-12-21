/* Job Town — "Play pretend" kits: real tools for playing with a grown-up or friend.
 * Hold-up screens, pretend gadgets, forms/reports, tickets and certificates, plus a case file.
 * Reports are saved only on this iPad (localStorage, key = <kid key>-cases). */
(function () {
  'use strict';
  const JT = window.JT;
  const { C, KID, P, speak, hush, sfx, esc, go, pick, rand, shuffle, easyTap } = JT;
  const $ = (s, r = document) => r.querySelector(s);
  let cleanups = [];
  const onLeave = (fn) => { cleanups.push(fn); JT.leave = () => { cleanups.forEach((f) => { try { f(); } catch (e) {} }); cleanups = []; }; };

  /* ---------- shared pick lists ---------- */
  const YESNO = [['Yes', '✅'], ['No', '❌']];
  const FEEL = [['Happy', '😀'], ['OK', '🙂'], ['Poorly', '🤒'], ['Sad', '😢'], ['Grumpy', '😠'], ['Sleepy', '😴']];
  const HOWBAD = [['A tiny bit', '🙂'], ['A bit', '😐'], ['Quite bad', '😣'], ['Really bad', '😭']];
  const BODY = [['Head', '🤕'], ['Eyes', '👀'], ['Ears', '👂'], ['Nose', '👃'], ['Teeth', '🦷'], ['Tummy', '🤢'], ['Arm', '💪'], ['Hand', '✋'], ['Knee', '🦵'], ['Foot', '🦶']];
  const TEMP = [['Normal', '🙂'], ['A bit hot', '😓'], ['Very hot', '🥵'], ['Cold', '🥶']];
  const STARS = [['1 star', '⭐'], ['2 stars', '⭐⭐'], ['3 stars', '⭐⭐⭐']];
  const DAYS = [['Monday', '1️⃣'], ['Tuesday', '2️⃣'], ['Wednesday', '3️⃣'], ['Thursday', '4️⃣'], ['Friday', '5️⃣'], ['Saturday', '🎉']];
  const PAID = [['Cash', '💷'], ['Card', '💳'], ['Buttons', '🔘'], ['Hugs', '🤗']];
  const ANIMALS = [['Dog', '🐶'], ['Cat', '🐱'], ['Rabbit', '🐰'], ['Hamster', '🐹'], ['Horse', '🐴'], ['Fish', '🐠'], ['Dragon', '🐉']];
  const ZOO = [['Lion', '🦁'], ['Elephant', '🐘'], ['Giraffe', '🦒'], ['Monkey', '🐒'], ['Penguin', '🐧'], ['Crocodile', '🐊'], ['Panda', '🐼']];
  const VEHICLES = [['Car', '🚗'], ['Bus', '🚌'], ['Tractor', '🚜'], ['Motorbike', '🏍️'], ['Lorry', '🚚'], ['Racing car', '🏎️']];
  const MENU = [['🍕', 'Pizza', '£3'], ['🍔', 'Burger', '£3'], ['🍝', 'Spaghetti', '£4'], ['🌭', 'Hot dog', '£2'], ['🍟', 'Chips', '£1'], ['🥞', 'Pancakes', '£2'], ['🍦', 'Ice cream', '£1'], ['🧁', 'Cupcake', '£1'], ['🥤', 'Milkshake', '£2']];
  const SHOP = [['🍌', 'Bananas', '£1'], ['🍎', 'Apples', '£1'], ['🥛', 'Milk', '£2'], ['🍞', 'Bread', '£2'], ['🧀', 'Cheese', '£3'], ['🥚', 'Eggs', '£2'], ['🍫', 'Chocolate', '£1'], ['🍓', 'Strawberries', '£2'], ['🧃', 'Juice', '£1']];
  const STYLES = [['✂️', 'Little trim', '£2'], ['💇', 'Bob', '£5'], ['🌀', 'Princess curls', '£7'], ['⚡', 'Spiky', '£4'], ['🌈', 'Rainbow colours', '£10'], ['🎀', 'Plaits', '£3'], ['🥚', 'Shiny bald', '£1']];
  const asPick = (list) => list.map((x) => [x[1], x[0]]);

  const tempFace = (v) => v < 35.5 ? ['🥶', 'Cold'] : v < 37.6 ? ['🙂', 'Normal'] : v < 38.6 ? ['😓', 'A bit hot'] : ['🥵', 'Very hot'];

  /* ---------- the kits ---------- */
  const certificate = (heading, reasons, stamp) => ({ id: 'cert', type: 'form', style: 'certificate', title: heading, icon: '🏅', heading, who: 'Who gets it?', stamp, fields: [{ k: 'For', pick: reasons }] });
  const KITS = {
    optician: [
      { id: 'chart', type: 'eyechart', title: 'Eye chart to hold up', icon: '🔠' },
      { id: 'colour', type: 'colourtest', title: 'Colour dot test', icon: '🌈' },
      { id: 'mirror', type: 'mirror', title: 'Try-on mirror', icon: '🪞' },
      { id: 'results', type: 'form', style: 'report', title: 'Eye test results', icon: '📋', heading: 'Eye Test Results', who: "Patient's name", stamp: 'EYES CHECKED',
        fields: [{ k: 'Left eye', pick: [['Perfect', '😎'], ['Good', '👍'], ['Blurry', '😵‍💫'], ["Can't see", '🙈']] }, { k: 'Right eye', pick: [['Perfect', '😎'], ['Good', '👍'], ['Blurry', '😵‍💫'], ["Can't see", '🙈']] },
          { k: 'Needs glasses?', pick: YESNO }, { k: 'Glasses style', pick: [['Round', '⭕'], ['Square', '⬜'], ['Heart', '❤️'], ['Star', '⭐'], ['Sunglasses', '😎']] }, { k: 'Draw their new glasses', draw: true }, { k: "Optician's notes", text: true }] },
      { id: 'rx', type: 'form', style: 'prescription', title: 'Glasses prescription', icon: '🧾', heading: 'Glasses Prescription', who: "Patient's name", stamp: 'APPROVED',
        fields: [{ k: 'Lenses', pick: [['Weak', '🔍'], ['Medium', '🔎'], ['Super strong', '🔭']] }, { k: 'Wear them', pick: [['All the time', '🕐'], ['For reading', '📖'], ['For telly', '📺'], ['For football', '⚽']], multi: true }] },
    ],
    doctor: [
      { id: 'heart', type: 'heartbeat', title: 'Heartbeat monitor', icon: '💓' },
      { id: 'temp', type: 'thermometer', title: 'Thermometer', icon: '🌡️' },
      { id: 'xray', type: 'xray', title: 'X-ray machine', icon: '🩻' },
      { id: 'report', type: 'form', style: 'report', title: "Doctor's report", icon: '📋', heading: "Doctor's Report", who: "Patient's name", stamp: 'SEEN BY THE DOCTOR',
        fields: [{ k: 'Where does it hurt?', pick: BODY, multi: true }, { k: 'How bad?', pick: HOWBAD }, { k: 'Temperature', temp: true },
          { k: 'What happened?', pick: [['Fell over', '🤸'], ['Bumped it', '💥'], ['Too many sweets', '🍬'], ['Caught a cold', '🤧'], ["Don't know", '🤷']] }, { k: 'Draw the poorly bit', draw: true }, { k: "Doctor's notes", text: true }] },
      { id: 'rx', type: 'form', style: 'prescription', title: 'Prescription', icon: '💊', heading: 'Prescription', who: "Patient's name", stamp: 'DOCTOR APPROVED',
        fields: [{ k: 'Medicine', pick: [['Tablets', '💊'], ['Spoon of medicine', '🥄'], ['Cream', '🧴'], ['Plaster', '🩹'], ['Bed rest', '🛏️'], ['Ice cream', '🍦'], ['Cuddles', '🤗']], multi: true },
          { k: 'How often?', pick: [['Once a day', '1️⃣'], ['Twice a day', '2️⃣'], ['Every hour', '⏰'], ['Before bed', '🌙']] }] },
      certificate('Bravery Certificate', [['Being super brave', '🦁'], ['Being a great patient', '⭐'], ['Taking the medicine', '💊'], ['Sitting still', '🪑']], 'WELL DONE'),
    ],
    nurse: [
      { id: 'temp', type: 'thermometer', title: 'Thermometer', icon: '🌡️' },
      { id: 'heart', type: 'heartbeat', title: 'Heartbeat monitor', icon: '💓' },
      { id: 'chart', type: 'form', style: 'report', title: 'Patient chart', icon: '📋', heading: 'Patient Chart', who: "Patient's name", stamp: 'CHECKED BY NURSE',
        fields: [{ k: 'Temperature', temp: true }, { k: 'Feeling', pick: FEEL }, { k: 'Given', pick: [['Medicine', '💊'], ['Plaster', '🩹'], ['Injection', '💉'], ['Drink of water', '💧'], ['Lolly', '🍭']], multi: true },
          { k: 'Sleep', pick: [['Slept well', '😴'], ['Bit restless', '🥱'], ['Up all night', '🦉']] }, { k: "Nurse's notes", text: true }] },
      certificate('Bravery Certificate', [['Being super brave', '🦁'], ['Having an injection', '💉'], ['Being a great patient', '⭐']], 'WELL DONE'),
    ],
    police: [
      { id: 'siren', type: 'siren', title: 'Police lights and siren', icon: '🚨', v: 'police' },
      { id: 'radio', type: 'radio', title: 'Police radio', icon: '📻', v: 'police' },
      { id: 'sign', type: 'sign', title: 'Hold-up signs', icon: '🛑', v: 'police' },
      { id: 'crime', type: 'form', style: 'report', title: 'Crime report', icon: '🔎', heading: 'Police Crime Report', who: 'Who reported it?', stamp: 'CASE OPEN',
        fields: [{ k: 'What happened?', pick: [['Cookie stolen', '🍪'], ['Bike missing', '🚲'], ['Lost pet', '🐶'], ['Teddy kidnapped', '🧸'], ['Noisy neighbours', '📢'], ['Messy bedroom', '🧦']] },
          { k: 'Where?', pick: [['Kitchen', '🍳'], ['Bedroom', '🛏️'], ['Garden', '🌳'], ['Park', '🛝'], ['School', '🏫']] },
          { k: 'The suspect had', pick: [['A hat', '🎩'], ['Glasses', '👓'], ['A beard', '🧔'], ['A mask', '🥷'], ['Very tall', '🦒'], ['Very small', '🐭']], multi: true }, { k: 'Draw the suspect', draw: true }, { k: 'The witness says', text: true }] },
      { id: 'ticket', type: 'form', style: 'ticket', title: 'Speeding ticket', icon: '🎫', heading: 'Speeding Ticket', who: "Driver's name", stamp: 'FINED',
        fields: [{ k: 'Vehicle', pick: [['Car', '🚗'], ['Bike', '🚲'], ['Scooter', '🛴'], ['Tractor', '🚜'], ['Rocket', '🚀']] }, { k: 'How fast?', pick: [['Slow', '🐢'], ['Fast', '🐎'], ['Super fast', '🚀'], ['Faster than light', '⚡']] },
          { k: 'Fine', pick: [['£1', '🪙'], ['£5', '💷'], ['£100', '💰'], ['A million pounds', '🤑'], ['Tidy your room', '🧹']] }] },
    ],
    fire: [
      { id: 'siren', type: 'siren', title: 'Fire engine lights and siren', icon: '🚨', v: 'fire' },
      { id: 'radio', type: 'radio', title: 'Fire station radio', icon: '📻', v: 'fire' },
      { id: 'report', type: 'form', style: 'report', title: 'Fire report', icon: '📋', heading: 'Fire Report', who: 'Who called 999?', stamp: 'FIRE OUT',
        fields: [{ k: 'Where was the fire?', pick: [['House', '🏠'], ['Kitchen', '🍳'], ['School', '🏫'], ['Tree', '🌳'], ['Car', '🚗'], ['Bin', '🗑️']] }, { k: 'How big?', pick: [['Small', '🔥'], ['Medium', '🔥🔥'], ['Huge', '🔥🔥🔥']] },
          { k: 'Put out with', pick: [['Hose', '💦'], ['Extinguisher', '🧯'], ['Bucket', '🪣'], ['Fire blanket', '🟥']], multi: true },
          { k: 'Rescued', pick: [['Cat', '🐱'], ['Dog', '🐶'], ['Grandma', '👵'], ['Teddy', '🧸'], ['Nobody needed it', '👍']], multi: true }, { k: 'Draw the fire', draw: true }, { k: "Firefighter's notes", text: true }] },
      certificate('Fire Safety Certificate', [['Knowing to call 999', '📞'], ['Checking the smoke alarm', '🔔'], ['Being a brave helper', '🦸']], 'FIRE SAFE'),
    ],
    vet: [
      { id: 'heart', type: 'heartbeat', title: 'Heartbeat monitor', icon: '💓' },
      { id: 'scales', type: 'scales', title: 'Weighing scales', icon: '⚖️' },
      { id: 'xray', type: 'xray', title: 'X-ray machine', icon: '🩻', vet: true },
      { id: 'notes', type: 'form', style: 'report', title: "Vet's notes", icon: '📋', heading: "Vet's Notes", who: "Pet's name", stamp: 'CHECKED BY THE VET',
        fields: [{ k: 'Animal', pick: ANIMALS }, { k: 'Poorly bit', pick: [['Paw', '🐾'], ['Ear', '👂'], ['Tummy', '🤢'], ['Tail', '〰️'], ['Teeth', '🦷'], ['Fur', '🧶']], multi: true },
          { k: 'Treatment', pick: [['Bandage', '🩹'], ['Medicine', '💊'], ['Injection', '💉'], ['Bath', '🛁'], ['Treats', '🦴'], ['Lots of strokes', '🤗']], multi: true }, { k: 'Draw the animal', draw: true }, { k: "Vet's notes", text: true }] },
      certificate('Healthy Pet Certificate', [['Being a good boy', '🐶'], ['Being a good girl', '🐱'], ['Sitting still', '🪑'], ['Being fluffy', '🧸']], 'HEALTHY PET'),
    ],
    dentist: [
      { id: 'mirror', type: 'mirror', title: 'Mirror to see your teeth', icon: '🪞' },
      { id: 'timer', type: 'timer', title: 'Brushing timer', icon: '⏱️', mins: 2 },
      { id: 'report', type: 'form', style: 'report', title: 'Teeth report', icon: '🦷', heading: 'Teeth Report', who: "Patient's name", stamp: 'SPARKLY',
        fields: [{ k: 'Wobbly teeth', pick: [['None', '0️⃣'], ['One', '1️⃣'], ['Two', '2️⃣'], ['Lots', '🔢']] }, { k: 'Brushing', pick: [['Brilliant', '⭐'], ['OK', '👍'], ['Must try harder', '😬']] },
          { k: 'Sweets', pick: [['Hardly any', '🥕'], ['Some', '🍬'], ['Way too many', '🍭']] }, { k: 'Draw their smile', draw: true }, { k: "Dentist's notes", text: true }] },
      certificate('Super Brusher Certificate', [['Brushing twice a day', '🪥'], ['A sparkly smile', '😁'], ['Being brave in the chair', '💺']], 'SUPER BRUSHER'),
    ],
    paramedic: [
      { id: 'siren', type: 'siren', title: 'Ambulance lights and siren', icon: '🚨', v: 'ambulance' },
      { id: 'radio', type: 'radio', title: 'Ambulance radio', icon: '📻', v: 'ambulance' },
      { id: 'heart', type: 'heartbeat', title: 'Heartbeat monitor', icon: '💓' },
      { id: 'report', type: 'form', style: 'report', title: 'Ambulance report', icon: '📋', heading: 'Ambulance Report', who: "Patient's name", stamp: 'PATIENT SAFE',
        fields: [{ k: 'What happened?', pick: [['Fell over', '🤸'], ['Bumped head', '🤕'], ['Tummy ache', '🤢'], ['Bee sting', '🐝'], ['Twisted ankle', '🦶']] },
          { k: 'Treatment', pick: [['Bandage', '🩹'], ['Ice pack', '🧊'], ['Sling', '💪'], ['Oxygen', '😮‍💨'], ['Cuddle', '🤗']], multi: true }, { k: 'Go to hospital?', pick: YESNO }, { k: "Paramedic's notes", text: true }] },
    ],
    teacher: [
      { id: 'board', type: 'whiteboard', title: 'Whiteboard', icon: '🧑‍🏫' },
      { id: 'sign', type: 'sign', title: 'Classroom signs', icon: '🪧', v: 'teacher' },
      { id: 'timer', type: 'timer', title: 'Class timer', icon: '⏱️', mins: 1 },
      { id: 'report', type: 'form', style: 'report', title: 'School report', icon: '📒', heading: 'School Report', who: "Pupil's name", stamp: 'TOP OF THE CLASS',
        fields: [{ k: 'Reading', pick: STARS }, { k: 'Maths', pick: STARS }, { k: 'Drawing', pick: STARS }, { k: 'PE', pick: STARS },
          { k: 'Behaviour', pick: [['Angel', '😇'], ['Good', '🙂'], ['Cheeky', '😜'], ['Chatterbox', '🗣️']] }, { k: "Teacher's comments", text: true }] },
      certificate('Star of the Week', [['Great reading', '📚'], ['Super sums', '➕'], ['Being kind', '💖'], ['Tidying up', '🧹']], 'STAR PUPIL'),
    ],
    chef: [
      { id: 'menu', type: 'board', title: 'Menu to show customers', icon: '📜', heading: "Today's Menu", items: MENU },
      { id: 'timer', type: 'timer', title: 'Oven timer', icon: '⏲️', mins: 1 },
      { id: 'order', type: 'form', style: 'receipt', title: 'Order pad', icon: '📝', heading: 'Order', who: "Customer's name", stamp: 'ORDER UP',
        fields: [{ k: 'Table', pick: [['Table 1', '1️⃣'], ['Table 2', '2️⃣'], ['Table 3', '3️⃣'], ['Takeaway', '🛍️']] }, { k: 'Food', pick: asPick(MENU), multi: true },
          { k: 'Drinks', pick: [['Water', '💧'], ['Juice', '🧃'], ['Milkshake', '🥤'], ['Tea', '☕']], multi: true }, { k: 'Special requests', text: true }] },
      { id: 'receipt', type: 'form', style: 'receipt', title: 'Receipt', icon: '🧾', heading: 'Receipt', who: "Customer's name", stamp: 'PAID',
        fields: [{ k: 'They had', pick: asPick(MENU), multi: true }, { k: 'Paid with', pick: PAID }, { k: 'Total', text: true }] },
    ],
    shop: [
      { id: 'scan', type: 'scanner', title: 'Barcode scanner', icon: '📟', items: SHOP },
      { id: 'sign', type: 'sign', title: 'Shop signs', icon: '🪧', v: 'shop' },
      { id: 'prices', type: 'board', title: 'Price list', icon: '🏷️', heading: 'Price List', items: SHOP },
      { id: 'receipt', type: 'form', style: 'receipt', title: 'Receipt', icon: '🧾', heading: 'Receipt', who: "Customer's name", stamp: 'PAID',
        fields: [{ k: 'They bought', pick: asPick(SHOP), multi: true }, { k: 'Paid with', pick: PAID }, { k: 'Total', text: true }] },
    ],
    builder: [
      { id: 'plans', type: 'whiteboard', title: 'Drawing board for plans', icon: '📐' },
      { id: 'plan', type: 'form', style: 'report', title: 'Building plan', icon: '📋', heading: 'Building Plan', who: "Customer's name", stamp: 'APPROVED',
        fields: [{ k: 'Build a', pick: [['House', '🏠'], ['Castle', '🏰'], ['Treehouse', '🌳'], ['Bridge', '🌉'], ['Rocket', '🚀'], ['Den', '⛺']] },
          { k: 'Colour', pick: [['Red', '🟥'], ['Blue', '🟦'], ['Green', '🟩'], ['Yellow', '🟨'], ['Purple', '🟪']] }, { k: 'Rooms', pick: [['1', '1️⃣'], ['2', '2️⃣'], ['3', '3️⃣'], ['Loads', '🔢']] },
          { k: 'Extras', pick: [['Slide', '🛝'], ['Pool', '🏊'], ['Secret door', '🚪'], ['Garden', '🌻']], multi: true }, { k: 'Draw the plan', draw: true }, { k: "Builder's notes", text: true }] },
      { id: 'bill', type: 'form', style: 'receipt', title: 'Builder\'s bill', icon: '🧾', heading: "Builder's Bill", who: "Customer's name", stamp: 'PAID',
        fields: [{ k: 'Job done', pick: [['Fixed the roof', '🏠'], ['Built a wall', '🧱'], ['Painted', '🖌️'], ['Fixed a door', '🚪']], multi: true }, { k: 'Cost', pick: [['£1', '🪙'], ['£10', '💷'], ['£1000', '💰'], ['A biscuit', '🍪']] }] },
      { id: 'timer', type: 'timer', title: 'Tea break timer', icon: '☕', mins: 1 },
    ],
    pilot: [
      { id: 'radio', type: 'radio', title: 'Cockpit radio', icon: '📻', v: 'pilot' },
      { id: 'sign', type: 'sign', title: 'Plane signs', icon: '🪧', v: 'pilot' },
      { id: 'pass', type: 'form', style: 'boarding', title: 'Boarding pass', icon: '🎫', heading: 'Boarding Pass', who: 'Passenger name', stamp: 'BOARDING', sign: false,
        fields: [{ k: 'From', pick: [['Bordon', '🏡'], ['London', '🏙️'], ['Paris', '🗼'], ['The Moon', '🌙']] }, { k: 'To', pick: [['Spain', '🌞'], ['Greece', '🏛️'], ['Cyprus', '🏝️'], ['Disneyland', '🏰'], ['The North Pole', '🎅']] },
          { k: 'Seat', pick: [['Window', '🪟'], ['Middle', '💺'], ['Aisle', '🚶'], ['Cockpit', '👩‍✈️']] }, { k: 'Snack', pick: [['Crisps', '🥔'], ['Sandwich', '🥪'], ['Biscuit', '🍪'], ['Juice', '🧃']] }] },
      { id: 'timer', type: 'timer', title: 'Flight timer', icon: '⏱️', mins: 2 },
    ],
    astronaut: [
      { id: 'count', type: 'countdown', title: 'Rocket countdown', icon: '🔟' },
      { id: 'radio', type: 'radio', title: 'Mission control radio', icon: '📻', v: 'space' },
      { id: 'mission', type: 'form', style: 'report', title: 'Mission report', icon: '📋', heading: 'Mission Report', who: "Astronaut's name", stamp: 'MISSION COMPLETE',
        fields: [{ k: 'Went to', pick: [['The Moon', '🌙'], ['Mars', '🔴'], ['Saturn', '🪐'], ['The Sun (too hot!)', '☀️'], ['A black hole', '⚫']] },
          { k: 'Aliens met', pick: [['None', '🚫'], ['Friendly ones', '👽'], ['Grumpy ones', '👾'], ['Loads', '🛸']] },
          { k: 'Brought back', pick: [['Moon rock', '🪨'], ['Space dust', '✨'], ['An alien pet', '🐙'], ['Nothing', '🤷']], multi: true }, { k: 'Draw the alien', draw: true }, { k: 'Mission notes', text: true }] },
      certificate('Space Cadet Certificate', [['Flying to the Moon', '🌙'], ['Being a brave astronaut', '🚀'], ['Making friends with aliens', '👽']], 'SPACE CADET'),
    ],
    farmer: [
      { id: 'scales', type: 'scales', title: 'Weighing scales', icon: '⚖️' },
      { id: 'diary', type: 'form', style: 'report', title: 'Farm diary', icon: '📔', heading: 'Farm Diary', who: null, stamp: 'FARM JOBS DONE',
        fields: [{ k: 'Animals fed', pick: [['Cows', '🐮'], ['Pigs', '🐷'], ['Sheep', '🐑'], ['Chickens', '🐔'], ['Horses', '🐴']], multi: true },
          { k: 'Eggs collected', pick: [['1', '🥚'], ['2', '🥚🥚'], ['3', '🥚🥚🥚'], ['Loads', '🧺']] }, { k: 'Weather', pick: [['Sunny', '☀️'], ['Rainy', '🌧️'], ['Windy', '💨'], ['Snowy', '❄️']] },
          { k: 'Draw the farm', draw: true }, { k: 'Farm notes', text: true }] },
      { id: 'receipt', type: 'form', style: 'receipt', title: 'Farm shop receipt', icon: '🧾', heading: 'Farm Shop Receipt', who: "Customer's name", stamp: 'PAID',
        fields: [{ k: 'They bought', pick: [['Eggs', '🥚'], ['Milk', '🥛'], ['Carrots', '🥕'], ['Apples', '🍎'], ['Potatoes', '🥔']], multi: true }, { k: 'Paid with', pick: PAID }, { k: 'Total', text: true }] },
    ],
    zoo: [
      { id: 'sign', type: 'sign', title: 'Zoo signs', icon: '🪧', v: 'zoo' },
      { id: 'scales', type: 'scales', title: 'Animal scales', icon: '⚖️' },
      { id: 'notes', type: 'form', style: 'report', title: 'Animal care notes', icon: '📋', heading: 'Animal Care Notes', who: "Animal's name", stamp: 'LOOKED AFTER',
        fields: [{ k: 'Animal', pick: ZOO }, { k: 'Food given', pick: [['Fish', '🐟'], ['Bananas', '🍌'], ['Meat', '🍖'], ['Leaves', '🌿'], ['Bamboo', '🎋']], multi: true }, { k: 'Mood', pick: FEEL }, { k: 'Zookeeper notes', text: true }] },
      certificate('Junior Zookeeper Certificate', [['Feeding the animals', '🍌'], ['Cleaning the enclosures', '🧹'], ['Being kind to animals', '💖']], 'JUNIOR ZOOKEEPER'),
    ],
    hair: [
      { id: 'mirror', type: 'mirror', title: 'Salon mirror', icon: '🪞' },
      { id: 'book', type: 'board', title: 'Style book', icon: '📖', heading: 'Choose your style', items: STYLES },
      { id: 'timer', type: 'timer', title: 'Hairdryer timer', icon: '💨', mins: 1 },
      { id: 'booking', type: 'form', style: 'ticket', title: 'Appointment card', icon: '📅', heading: 'Salon Appointment', who: "Customer's name", stamp: 'BOOKED', sign: false,
        fields: [{ k: 'Haircut', pick: asPick(STYLES) }, { k: 'Extras', pick: [['Wash', '🧴'], ['Blow-dry', '💨'], ['Glitter', '✨'], ['Head massage', '💆']], multi: true }, { k: 'Day', pick: DAYS }] },
      { id: 'receipt', type: 'form', style: 'receipt', title: 'Receipt', icon: '🧾', heading: 'Salon Receipt', who: "Customer's name", stamp: 'PAID',
        fields: [{ k: 'They had', pick: asPick(STYLES), multi: true }, { k: 'Paid with', pick: PAID }, { k: 'Total', text: true }] },
    ],
    postie: [
      { id: 'scan', type: 'scanner', title: 'Parcel scanner', icon: '📟', items: [['📦', 'Parcel', '£3'], ['✉️', 'Letter', '£1'], ['🎁', 'Present', '£2'], ['💌', 'Birthday card', '£1'], ['🧸', 'Teddy parcel', '£4']] },
      { id: 'note', type: 'form', style: 'ticket', title: 'Delivery note', icon: '📦', heading: 'Delivery Note', who: 'Parcel for', stamp: 'DELIVERED', signLabel: 'Signed by the customer',
        fields: [{ k: 'Parcel size', pick: [['Small', '📩'], ['Medium', '📦'], ['Huge', '🎁']] }, { k: 'Left', pick: [['With them', '🙋'], ['On the doorstep', '🚪'], ['With next door', '🏠'], ['With the dog', '🐶']] }] },
      { id: 'missed', type: 'form', style: 'ticket', title: 'Sorry we missed you card', icon: '💌', heading: 'Sorry We Missed You', who: 'Card for', stamp: 'POSTIE CALLED', sign: false,
        fields: [{ k: 'We tried to deliver', pick: [['A parcel', '📦'], ['A letter', '✉️'], ['A present', '🎁']] }, { k: 'Collect it', pick: DAYS }] },
    ],
    mechanic: [
      { id: 'check', type: 'form', style: 'report', title: 'Car check', icon: '🔧', heading: 'Vehicle Check', who: "Owner's name", stamp: 'ROADWORTHY',
        fields: [{ k: 'Vehicle', pick: VEHICLES }, { k: 'Tyres', pick: [['OK', '✅'], ['Flat', '❌']] }, { k: 'Lights', pick: [['Working', '💡'], ['Broken', '❌']] },
          { k: 'Engine', pick: [['Purring', '😺'], ['Spluttering', '🤧'], ['Smoking', '💨']] }, { k: 'Fixed', pick: [['Tyre', '🛞'], ['Engine', '⚙️'], ['Lights', '💡'], ['Horn', '📯'], ['Windscreen', '🪟']], multi: true }, { k: "Mechanic's notes", text: true }] },
      { id: 'bill', type: 'form', style: 'receipt', title: 'Garage bill', icon: '🧾', heading: 'Garage Bill', who: "Owner's name", stamp: 'PAID',
        fields: [{ k: 'Work done', pick: [['New tyre', '🛞'], ['Oil change', '🛢️'], ['Car wash', '🧽'], ['New horn', '📯']], multi: true }, { k: 'Paid with', pick: PAID }, { k: 'Total', text: true }] },
      { id: 'timer', type: 'timer', title: 'Repair timer', icon: '⏱️', mins: 1 },
    ],
    scientist: [
      { id: 'micro', type: 'microscope', title: 'Microscope', icon: '🔬' },
      { id: 'timer', type: 'timer', title: 'Experiment timer', icon: '⏱️', mins: 1 },
      { id: 'notes', type: 'form', style: 'report', title: 'Experiment notes', icon: '🧪', heading: 'Experiment Notes', who: null, stamp: 'SCIENCE!',
        fields: [{ k: 'We used', pick: [['Water', '💧'], ['Vinegar', '🧪'], ['Bicarb', '🧂'], ['Food colouring', '🎨'], ['Glitter', '✨']], multi: true },
          { k: 'What happened?', pick: [['It fizzed', '🫧'], ['Changed colour', '🌈'], ['Pretend explosion', '💥'], ['Nothing', '😐']] }, { k: 'Draw the experiment', draw: true }, { k: 'Notes', text: true }] },
      certificate('Super Scientist Certificate', [['A brilliant experiment', '🧪'], ['Asking great questions', '❓'], ['Wearing safety goggles', '🥽']], 'SUPER SCIENTIST'),
    ],
    lifeguard: [
      { id: 'whistle', type: 'whistle', title: 'Whistle', icon: '📢' },
      { id: 'sign', type: 'sign', title: 'Beach flags', icon: '🚩', v: 'lifeguard' },
      { id: 'report', type: 'form', style: 'report', title: 'Rescue report', icon: '📋', heading: 'Rescue Report', who: "Swimmer's name", stamp: 'SAFE',
        fields: [{ k: 'Where?', pick: [['Sea', '🌊'], ['Pool', '🏊'], ['Lake', '🏞️']] }, { k: 'Rescued with', pick: [['Ring', '🛟'], ['Rescue board', '🏄'], ['Swam out', '🏊'], ['Boat', '🚤']] }, { k: 'OK now?', pick: YESNO }, { k: 'Lifeguard notes', text: true }] },
      certificate('Swimming Certificate', [['5 metres', '5️⃣'], ['10 metres', '🔟'], ['Swimming underwater', '🤿'], ['Doggy paddle', '🐶']], 'GREAT SWIMMER'),
    ],
  };

  const SIGNS = {
    police: [['STOP', '#e53935', '#fff', '🛑'], ['SLOW DOWN', '#ffb300', '#222', '🐢'], ['POLICE LINE — DO NOT CROSS', '#ffd600', '#111', '🚧'], ['HANDS UP!', '#1e3a8a', '#fff', '🙌']],
    teacher: [['QUIET PLEASE', '#5e35b1', '#fff', '🤫'], ['LINE UP', '#00897b', '#fff', '🚶'], ['WELL DONE!', '#f9a825', '#222', '⭐'], ['HOME TIME', '#e53935', '#fff', '🏠']],
    shop: [['OPEN', '#2e7d32', '#fff', '🛒'], ['CLOSED', '#c62828', '#fff', '🚫'], ['SALE!', '#ff4081', '#fff', '🏷️'], ['BACK IN 5 MINUTES', '#455a64', '#fff', '⏰']],
    pilot: [['FASTEN YOUR SEATBELTS', '#1565c0', '#fff', '💺'], ['WELCOME ABOARD', '#00897b', '#fff', '✈️'], ['GATE 7 NOW BOARDING', '#ffb300', '#222', '🛫'], ['BAGS ON THE BELT', '#6d4c41', '#fff', '🧳']],
    zoo: [['FEEDING TIME', '#ff8f00', '#fff', '🍌'], ['DO NOT FEED THE ANIMALS', '#c62828', '#fff', '🚫'], ['MIND THE CROCODILE', '#2e7d32', '#fff', '🐊'], ['THIS WAY TO THE LIONS', '#6d4c41', '#fff', '🦁']],
    lifeguard: [['RED FLAG — NO SWIMMING', '#d32f2f', '#fff', '🚩'], ['SWIM BETWEEN THE FLAGS', '#ffd600', '#c62828', '🏊'], ['LIFEGUARD ON DUTY', '#d32f2f', '#ffd600', '🛟'], ['OUT OF THE WATER!', '#1565c0', '#fff', '📢']],
  };
  const RADIO = {
    police: ['Control to all officers: a cookie has gone missing from the kitchen!', 'Calling all cars: a very noisy dog in the garden!', 'Officer, please go and check on Daddy, he is being far too silly!', 'Well done, officer. The robber has been caught!'],
    fire: ['Fire control: there is a cat stuck up a tree!', 'Emergency! Smoke is coming from the kitchen toaster!', 'All engines to the school, the fire alarm is ringing!', 'Great work, crew. Back to the station for a cup of tea.'],
    ambulance: ['Control: someone has fallen off their bike in the park!', 'Emergency call: a grandad has a very bad tummy ache!', 'Please hurry, someone has been stung by a bee!', 'The patient is safe. Great job, team.'],
    pilot: ['Control tower to captain: you are clear for take off!', 'Captain, there is a big storm ahead. Please fly around it!', 'Tower to captain: please land on runway two.', 'Welcome to Spain, captain. Enjoy the sunshine!'],
    space: ['Mission control to rocket: all systems are go!', 'Mission control here. We can see an alien spaceship next to you!', 'Rocket, you are running low on fuel. Head for home!', 'Welcome back to Earth, astronaut. Splashdown!'],
  };
  const SIREN = { police: ['#1e5bff', '#ff2d2d', '🚓', 'wail'], fire: ['#ff2d2d', '#ffb000', '🚒', 'hilo'], ambulance: ['#1e5bff', '#ffd400', '🚑', 'yelp'] };

  /* ---------- case file storage ---------- */
  const CKEY = C.key + '-cases';
  const loadCases = () => { try { return JSON.parse(localStorage.getItem(CKEY)) || []; } catch (e) { return []; } };
  function saveCases(list) {
    for (let tries = 0; tries < 30; tries++) {
      try { localStorage.setItem(CKEY, JSON.stringify(list)); return true; } catch (e) { if (list.length <= 1) return false; list.pop(); }
    }
    return false;
  }
  const dateStr = (ts) => new Date(ts || Date.now()).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' });

  /* ---------- job screen section ---------- */
  function section(j) {
    const kit = KITS[j.id] || [];
    if (!kit.length) return '';
    return `<h3 class="sect">🎭 Play pretend <small>with a grown-up or a friend</small></h3>
      <div class="acts kit" id="kit">${kit.map((t, i) => `<button class="act" style="--jc:${j.jc};animation-delay:${i * 70}ms" data-t="${t.id}"><span class="em">${t.icon}</span>
        <span><span class="nm">${esc(t.title)}</span><br><span class="st">${kindLabel(t)}</span></span></button>`).join('')}</div>`;
  }
  const kindLabel = (t) => ({ form: t.style === 'certificate' ? '🏅 Certificate' : t.style === 'receipt' ? '🧾 Fill in' : '✏️ Fill in', eyechart: '🙌 Hold it up', colourtest: '🙌 Hold it up', sign: '🙌 Hold it up', board: '🙌 Hold it up', whiteboard: '✏️ Draw' }[t.type] || '🎛️ Gadget');
  function wire(j) {
    const el = $('#kit'); if (!el) return;
    el.onclick = (e) => { const b = e.target.closest('.act'); if (!b) return; const t = KITS[j.id].find((x) => x.id === b.dataset.t); easyTap(b, t.title, () => { sfx.pop(); go(`#/kit/${j.id}/${t.id}`); }); };
  }

  /* ---------- open a tool ---------- */
  function open(j, id) {
    const t = (KITS[j.id] || []).find((x) => x.id === id);
    if (!t) return go('#/job/' + j.id);
    JT.frame({ back: '#/job/' + j.id, title: t.title }, `<div id="tool" class="tool-wrap" style="--jc:${j.jc}"></div>`);
    const el = $('#tool');
    const fn = (window.JTPretend && JTPretend.types[t.type]) || { form, eyechart, colourtest, sign, board, whiteboard, heartbeat, thermometer, xray, siren, radio, scales, timer, countdown, scanner, whistle, mirror, microscope }[t.type];
    fn(el, j, t);
    window.dispatchEvent(new CustomEvent('jt:tool', { detail: { job: j.id, tool: t.id, title: t.title } }));
  }

  /* full-screen shell for hold-up screens and gadgets */
  function full(j, cls, inner, bar) {
    const d = document.createElement('div');
    d.className = 'full ' + (cls || ''); d.style.setProperty('--jc', j.jc);
    d.innerHTML = `<button class="fclose" aria-label="Close">✖</button><div class="fbody">${inner}</div>${bar ? `<div class="fbar">${bar}</div>` : ''}`;
    document.body.appendChild(d);
    d.querySelector('.fclose').onclick = () => { sfx.pop(); go('#/job/' + j.id); };
    return d;
  }
  const fbtn = (id, em, label) => `<button class="fbtn" data-b="${id}"><span>${em}</span>${esc(label)}</button>`;
  function onBar(d, handlers) {
    d.querySelector('.fbar').addEventListener('click', (e) => { const b = e.target.closest('.fbtn'); if (!b || !handlers[b.dataset.b]) return; sfx.pop(); handlers[b.dataset.b](b); });
  }

  /* ---------- drawing pad ---------- */
  const INKS = ['#2b2250', '#e53935', '#1e88e5', '#43a047', '#fb8c00', '#8e24aa', '#ff69b4'];
  function pad(host, h, signOnly) {
    host.innerHTML = `<div class="pad"><canvas></canvas><div class="padbar">${signOnly ? '' : INKS.map((c, i) => `<button class="pc ${i ? '' : 'on'}" data-c="${c}" style="background:${c}" aria-label="Colour"></button>`).join('') + '<button class="pc er" data-c="#ffffff" aria-label="Rubber">🧽</button>'}<button class="pc clr" aria-label="Clear">🗑️</button></div></div>`;
    const cv = host.querySelector('canvas'), ctx = cv.getContext('2d');
    let ink = INKS[0], down = false, dirty = false, lx = 0, ly = 0, W = 0;
    const blank = () => { ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, W, h); };
    const setup = () => { W = cv.clientWidth || 600; const dpr = Math.min(2, window.devicePixelRatio || 1); cv.width = W * dpr; cv.height = h * dpr; ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.lineCap = ctx.lineJoin = 'round'; blank(); };
    cv.style.height = h + 'px'; requestAnimationFrame(setup);
    const pt = (e) => { const r = cv.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
    cv.addEventListener('pointerdown', (e) => { down = true; dirty = true; cv.setPointerCapture(e.pointerId); [lx, ly] = pt(e); ctx.beginPath(); ctx.fillStyle = ink; ctx.arc(lx, ly, (ink === '#ffffff' ? 14 : signOnly ? 2 : 4), 0, 7); ctx.fill(); });
    cv.addEventListener('pointermove', (e) => { if (!down) return; const [x, y] = pt(e); ctx.strokeStyle = ink; ctx.lineWidth = ink === '#ffffff' ? 28 : signOnly ? 4 : 8; ctx.beginPath(); ctx.moveTo(lx, ly); ctx.lineTo(x, y); ctx.stroke(); lx = x; ly = y; });
    const up = () => { down = false; }; cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
    host.querySelector('.padbar').onclick = (e) => {
      const b = e.target.closest('.pc'); if (!b) return; sfx.pop();
      if (b.classList.contains('clr')) { blank(); dirty = false; return; }
      ink = b.dataset.c; host.querySelectorAll('.pc').forEach((x) => x.classList.toggle('on', x === b));
    };
    return { get: () => (dirty ? cv.toDataURL('image/jpeg', 0.7) : null) };
  }

  /* ---------- forms, reports, tickets, certificates ---------- */
  function form(el, j, t) {
    const pads = {}; let signPad = null;
    el.innerHTML = `<div class="paper style-${t.style}">
      <div class="ph"><span class="pi">${t.icon}</span><div><h2>${esc(t.heading)}</h2><div class="pdate">${dateStr()} · ${esc(KID)}'s ${esc(j.place)}</div></div></div>
      ${t.who !== null ? `<div class="fld"><button class="fl" data-say="${esc(t.who || "Patient's name")}">🔊 ${esc(t.who || "Patient's name")}</button><input class="nm" type="text" placeholder="e.g. Daddy" autocomplete="off" autocapitalize="words" enterkeyhint="done"></div>` : ''}
      ${t.fields.map((f, i) => `<div class="fld" data-i="${i}"><button class="fl" data-say="${esc(f.k)}">🔊 ${esc(f.k)}${f.multi ? ' <small>(pick lots)</small>' : ''}</button>
        ${f.pick ? `<div class="chips">${f.pick.map((o) => `<button class="chip" data-v="${esc(o[0])}" data-e="${esc(o[1])}"><span>${o[1]}</span>${esc(o[0])}</button>`).join('')}</div>`
          : f.draw ? '<div class="padhost"></div>'
          : f.temp ? `<div class="tempin"><button class="tbtn" data-d="-1">➖</button><input class="tval" type="text" inputmode="decimal" placeholder="37.0" value="${JT.lastTemp ? JT.lastTemp.toFixed(1) : ''}"><span class="tunit">°C</span><button class="tbtn" data-d="1">➕</button><span class="tface">${JT.lastTemp ? tempFace(JT.lastTemp)[0] : '🌡️'}</span></div>`
          : '<textarea rows="3" placeholder="Write here…"></textarea>'}</div>`).join('')}
      ${t.sign !== false ? `<div class="fld"><button class="fl" data-say="${esc(t.signLabel || 'Sign your name')}">🔊 ${esc(t.signLabel || 'Sign your name')}</button><div class="signhost"></div></div>` : ''}
      <button class="donebtn stampit">🔖 Stamp it!</button></div>`;
    el.querySelectorAll('.fld').forEach((fd) => {
      const i = fd.dataset.i; if (i === undefined) return;
      const f = t.fields[+i];
      if (f.draw) pads[i] = pad(fd.querySelector('.padhost'), 280);
      if (f.temp) {
        const inp = fd.querySelector('.tval'), face = fd.querySelector('.tface');
        const show = () => { const v = parseFloat(inp.value); face.textContent = isNaN(v) ? '🌡️' : tempFace(v)[0]; };
        inp.addEventListener('input', show);
        fd.querySelectorAll('.tbtn').forEach((b) => b.onclick = () => { sfx.pop(); const v = parseFloat(inp.value) || 37; inp.value = Math.min(43, Math.max(32, v + 0.1 * +b.dataset.d)).toFixed(1); show(); });
        inp.addEventListener('change', () => { const v = parseFloat(inp.value); if (!isNaN(v)) speak(`${v.toFixed(1).replace('.', ' point ')} degrees. ${tempFace(v)[1]}.`, { quiet: true }); });
      }
      if (f.pick) fd.querySelector('.chips').onclick = (e) => {
        const c = e.target.closest('.chip'); if (!c) return; sfx.pop();
        if (!f.multi) fd.querySelectorAll('.chip').forEach((x) => x !== c && x.classList.remove('on'));
        c.classList.toggle('on'); if (c.classList.contains('on')) speak(c.dataset.v, { quiet: true });
      };
    });
    const sh = el.querySelector('.signhost'); if (sh) signPad = pad(sh, 140, true);
    el.addEventListener('click', (e) => { const l = e.target.closest('.fl'); if (l) speak(l.dataset.say, { quiet: true }); });
    speak(t.style === 'certificate' ? `Make a certificate! Type who it's for, pick why, then sign it and stamp it.` : `Fill in the ${t.heading}. Ask the questions, tap the answers, then stamp it!`);
    el.querySelector('.stampit').onclick = () => {
      const rec = { id: Date.now(), ts: Date.now(), job: j.id, icon: t.icon, style: t.style, heading: t.heading, place: `${KID}'s ${j.place}`, jc: j.jc,
        who: t.who === null ? null : (t.who || "Patient's name"), patient: ((el.querySelector('.nm') || {}).value || '').trim() || (t.who === null ? KID : 'Mystery guest'),
        rows: [], imgs: [], sign: signPad ? signPad.get() : null, stamp: t.stamp || 'APPROVED', by: KID };
      el.querySelectorAll('.fld').forEach((fd) => {
        const i = fd.dataset.i; if (i === undefined) return; const f = t.fields[+i];
        if (f.pick) { const on = [...fd.querySelectorAll('.chip.on')].map((c) => c.dataset.e + ' ' + c.dataset.v); if (on.length) rec.rows.push([f.k, on.join(', ')]); }
        else if (f.draw) { const img = pads[i].get(); if (img) rec.imgs.push([f.k, img]); }
        else if (f.temp) { const v = parseFloat(fd.querySelector('.tval').value); if (!isNaN(v)) { const [fc, lbl] = tempFace(v); rec.rows.push([f.k, `🌡️ ${v.toFixed(1)}°C ${fc} ${lbl}`]); } }
        else { const v = fd.querySelector('textarea').value.trim(); if (v) rec.rows.push([f.k, v]); }
      });
      const list = loadCases(); list.unshift(rec); const ok = saveCases(list);
      window.dispatchEvent(new CustomEvent('jt:report', { detail: rec }));
      viewer(rec, { fresh: true, ok, again: () => go(location.hash, true) });
    };
  }

  function paperHTML(r) {
    if (r.style === 'certificate') {
      const why = (r.rows[0] || [])[1] || 'being brilliant';
      return `<div class="paper style-certificate view"><div class="certin"><div class="pi">🏅</div><h2>${esc(r.heading)}</h2><p class="cp">This certificate is awarded to</p>
        <div class="cname">${esc(r.patient)}</div><p class="cp">for</p><div class="cwhy">${esc(why)}</div>
        <div class="cfoot"><div>${r.sign ? `<img class="sig" src="${r.sign}" alt="Signature">` : ''}<small>Signed by ${esc(r.by)}</small></div><div><small>${dateStr(r.ts)}</small></div></div></div>
        <div class="stamp">${esc(r.stamp)}</div></div>`;
    }
    return `<div class="paper style-${r.style} view"><div class="ph"><span class="pi">${r.icon}</span><div><h2>${esc(r.heading)}</h2><div class="pdate">${dateStr(r.ts)} · ${esc(r.place)}</div></div></div>
      ${r.who ? `<div class="vrow"><b>${esc(r.who)}</b><span class="vbig">${esc(r.patient)}</span></div>` : ''}
      ${r.rows.map(([k, v]) => `<div class="vrow"><b>${esc(k)}</b><span>${esc(v)}</span></div>`).join('')}
      ${r.imgs.map(([k, src]) => `<div class="vrow col"><b>${esc(k)}</b><img src="${src}" alt="${esc(k)}"></div>`).join('')}
      ${r.sign ? `<div class="vrow"><b>Signed</b><img class="sig" src="${r.sign}" alt="Signature"></div>` : `<div class="vrow"><b>By</b><span>${esc(r.by)}</span></div>`}
      <div class="stamp">${esc(r.stamp)}</div></div>`;
  }

  function viewer(r, opt = {}) {
    const o = document.createElement('div');
    o.className = 'overlay reportview'; o.style.setProperty('--jc', r.jc || C.theme.a);
    o.innerHTML = `<div class="rv"><div class="rvpaper">${paperHTML(r)}</div>
      ${opt.fresh && !opt.ok ? '<p class="warn">The case file is full, so this one could not be saved. Delete some old ones.</p>' : ''}
      <div class="winbtns">${opt.again ? '<button class="main" data-a="again">✏️ Do another</button>' : ''}
        ${window.JTExtras ? JTExtras.viewerButtons(r) : ''}<button data-a="print">🖨️ Print</button><button data-a="share">📤 Share</button><button data-a="cases">📁 Case file</button><button data-a="close">✖ Close</button></div></div>`;
    document.body.appendChild(o);
    if (opt.fresh) { sfx.win(); JT.confetti([C.theme.a, C.theme.b, C.theme.c, '#fff']); speak(r.style === 'certificate' ? `Congratulations, ${r.patient}! Here is your certificate.` : `Stamped! Here is your ${r.heading}, ${r.patient}.`); }
    o.querySelector('.winbtns').onclick = async (e) => {
      const b = e.target.closest('button'); if (!b) return; sfx.pop();
      const a = b.dataset.a;
      if (a === 'close') { o.remove(); if (opt.onClose) opt.onClose(); }
      if (a === 'again') { o.remove(); opt.again(); }
      if (a === 'cases') { o.remove(); go('#/cases', true); }
      if (a === 'print') printRec(r);
      if (window.JTExtras && JTExtras.viewerAction(a, r, b)) return;
      if (a === 'share') shareRec(r, b);
    };
  }

  function printRec(r) {
    const p = document.createElement('div'); p.className = 'print-area'; p.innerHTML = paperHTML(r);
    document.body.appendChild(p);
    const done = () => { p.remove(); window.removeEventListener('afterprint', done); };
    window.addEventListener('afterprint', done);
    setTimeout(() => { window.print(); setTimeout(done, 3000); }, 300);
  }

  /* draw the report onto a canvas so it can be shared as a picture */
  const loadImg = (src) => new Promise((res) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => res(null); i.src = src; });
  function wrap(ctx, text, maxW) {
    const words = String(text).split(' '); const lines = []; let line = '';
    words.forEach((w) => { const test = line ? line + ' ' + w : w; if (ctx.measureText(test).width > maxW && line) { lines.push(line); line = w; } else line = test; });
    if (line) lines.push(line); return lines;
  }
  async function toCanvas(r) {
    const W = 1000, PAD = 60, font = '"Baloo 2","Chalkboard SE",Arial,sans-serif';
    const imgs = await Promise.all(r.imgs.map(([, s]) => loadImg(s)));
    const sig = r.sign ? await loadImg(r.sign) : null;
    const cv = document.createElement('canvas'); cv.width = W; cv.height = 4000; const x = cv.getContext('2d');
    x.fillStyle = '#fffdf6'; x.fillRect(0, 0, W, 4000);
    let y = PAD;
    x.fillStyle = r.jc || '#333'; x.fillRect(0, 0, W, 24);
    x.textBaseline = 'top'; x.fillStyle = '#2b2250';
    if (r.style === 'certificate') {
      x.textAlign = 'center'; x.font = `100px ${font}`; x.fillText('🏅', W / 2, y); y += 130;
      x.font = `bold 60px ${font}`; x.fillText(r.heading, W / 2, y); y += 100;
      x.font = `34px ${font}`; x.fillText('This certificate is awarded to', W / 2, y); y += 60;
      x.font = `bold 80px ${font}`; x.fillStyle = r.jc || '#2b2250'; x.fillText(r.patient, W / 2, y); y += 110; x.fillStyle = '#2b2250';
      x.font = `34px ${font}`; x.fillText('for', W / 2, y); y += 56;
      x.font = `bold 46px ${font}`; wrap(x, (r.rows[0] || [])[1] || 'being brilliant', W - 2 * PAD).forEach((l) => { x.fillText(l, W / 2, y); y += 58; });
      y += 30; x.textAlign = 'left';
    } else {
      x.font = `bold 56px ${font}`; x.fillText(`${r.icon} ${r.heading}`, PAD, y); y += 76;
      x.font = `28px ${font}`; x.fillStyle = '#6b6390'; x.fillText(`${dateStr(r.ts)} · ${r.place}`, PAD, y); y += 60; x.fillStyle = '#2b2250';
      const rows = (r.who ? [[r.who, r.patient]] : []).concat(r.rows);
      rows.forEach(([k, v]) => {
        x.strokeStyle = '#e6e1f3'; x.lineWidth = 2; x.beginPath(); x.moveTo(PAD, y); x.lineTo(W - PAD, y); x.stroke(); y += 16;
        x.font = `bold 30px ${font}`; x.fillStyle = '#6b6390'; x.fillText(k, PAD, y); y += 40; x.fillStyle = '#2b2250';
        x.font = `40px ${font}`; wrap(x, v, W - 2 * PAD).forEach((l) => { x.fillText(l, PAD, y); y += 50; }); y += 10;
      });
      imgs.forEach((im, i) => { if (!im) return; x.font = `bold 30px ${font}`; x.fillStyle = '#6b6390'; x.fillText(r.imgs[i][0], PAD, y); y += 44; const h = Math.min(500, im.height * ((W - 2 * PAD) / im.width)); x.drawImage(im, PAD, y, W - 2 * PAD, h); y += h + 30; });
    }
    if (sig) { x.font = `bold 30px ${font}`; x.fillStyle = '#6b6390'; x.fillText('Signed', PAD, y); y += 40; x.drawImage(sig, PAD, y, 420, 420 * sig.height / sig.width); y += 420 * sig.height / sig.width + 20; }
    else { x.font = `30px ${font}`; x.fillStyle = '#6b6390'; x.fillText('By ' + r.by, PAD, y); y += 50; }
    y += 140;
    x.save(); x.translate(W - 260, y - 120); x.rotate(-0.2); x.strokeStyle = '#d32f2f'; x.fillStyle = '#d32f2f'; x.lineWidth = 8; x.font = `bold 40px ${font}`; x.textAlign = 'center';
    const sw = Math.max(260, x.measureText(r.stamp).width + 60); x.strokeRect(-sw / 2, -40, sw, 90); x.fillText(r.stamp, 0, -18); x.restore();
    const out = document.createElement('canvas'); out.width = W; out.height = y + PAD; out.getContext('2d').drawImage(cv, 0, 0);
    return out;
  }
  async function shareRec(r, btn) {
    const old = btn.textContent; btn.textContent = '⏳ Making picture…';
    try {
      const cv = await toCanvas(r);
      const blob = await new Promise((res) => cv.toBlob(res, 'image/png'));
      const file = new File([blob], `${r.heading.replace(/[^a-z0-9 ]/gi, '')} - ${r.patient.replace(/[^a-z0-9 ]/gi, '')}.png`, { type: 'image/png' });
      if (navigator.canShare && navigator.canShare({ files: [file] })) await navigator.share({ files: [file], title: r.heading });
      else { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = file.name; document.body.appendChild(a); a.click(); a.remove(); }
    } catch (e) { /* share cancelled */ }
    btn.textContent = old;
  }

  /* ---------- case file ---------- */
  function cases() {
    const list = loadCases();
    const jobs = JT.jobs();
    JT.frame({ back: '#/', title: 'Case file' }, `
      <div class="hello"><h2>📁 ${esc(KID)}'s case file</h2><div class="stars">${list.length} report${list.length === 1 ? '' : 's'} saved</div></div>
      ${list.length ? `<div class="caselist">${list.map((r, i) => { const j = jobs.find((x) => x.id === r.job) || {}; return `<div class="case" style="--jc:${r.jc || j.jc};animation-delay:${Math.min(i, 12) * 40}ms" data-id="${r.id}">
        <button class="copen"><span class="em">${r.icon}</span><span><span class="nm">${esc(r.heading)}</span><br><span class="st">${esc(r.patient)} · ${dateStr(r.ts)}</span></span></button>
        <button class="cdel" aria-label="Delete">🗑️</button></div>`; }).join('')}</div>`
        : '<div class="empty"><div style="font-size:80px">🗂️</div><p>No reports yet! Pick a job, then fill in a report in Play pretend.</p></div>'}`);
    speak(list.length ? `Here is your case file. Tap a report to look at it.` : 'Your case file is empty. Go and fill in some reports!');
    const cl = $('.caselist'); if (!cl) return;
    cl.onclick = (e) => {
      const card = e.target.closest('.case'); if (!card) return;
      const r = list.find((x) => String(x.id) === card.dataset.id);
      if (e.target.closest('.cdel')) {
        sfx.pop();
        const o = document.createElement('div'); o.className = 'overlay';
        o.innerHTML = `<div class="winbox"><div style="font-size:70px">🗑️</div><h2>Delete this?</h2><p>${esc(r.heading)} for ${esc(r.patient)}</p><div class="winbtns"><button class="main" id="no">No, keep it</button><button id="yes">Yes, delete</button></div></div>`;
        document.body.appendChild(o); speak(`Delete the ${r.heading} for ${r.patient}?`);
        o.querySelector('#no').onclick = () => o.remove();
        o.querySelector('#yes').onclick = () => { const del = () => { saveCases(loadCases().filter((x) => x.id !== r.id)); cases(); }; o.remove(); if (window.JTExtras) JTExtras.lock('Delete this report?', del); else del(); };
        return;
      }
      sfx.pop(); viewer(r, {}); speak(`${r.heading} for ${r.patient}.`);
    };
  }

  /* ---------- hold-up: eye chart ---------- */
  function eyechart(el, j) {
    const LET = 'EFPTOZLDC'.split(''), PIC = ['🍎', '🏠', '⭐', '🐟', '🚗', '🌙', '❤️', '🐶', '☂️'];
    const SIZES = [16, 12, 9.5, 7.5, 6, 4.8, 3.8];
    let pics = false, sel = -1;
    const d = full(j, 'light', '<div class="echart" id="ec"></div>',
      fbtn('new', '🔄', 'New letters') + fbtn('mode', '🍎', 'Pictures') + fbtn('cover', '🙈', 'Cover one eye') + fbtn('read', '👉', 'Read this line'));
    const draw = () => {
      const set = pics ? PIC : LET;
      d.querySelector('#ec').innerHTML = SIZES.map((s, i) => `<div class="erow ${i === sel ? 'sel' : ''}" data-r="${i}" style="font-size:${s}vmin">${shuffle(set).slice(0, i + 1).join(' ')}</div>`).join('');
    };
    draw();
    d.querySelector('#ec').onclick = (e) => { const r = e.target.closest('.erow'); if (!r) return; sel = +r.dataset.r; d.querySelectorAll('.erow').forEach((x, i) => x.classList.toggle('sel', i === sel)); sfx.pop(); };
    onBar(d, {
      new: () => { sel = -1; draw(); },
      mode: (b) => { pics = !pics; b.innerHTML = pics ? '<span>🔤</span>Letters' : '<span>🍎</span>Pictures'; sel = -1; draw(); },
      cover: () => speak('Please cover one eye with your hand.'),
      read: () => speak(sel < 0 ? 'Tap a line first, then I will ask.' : 'Can you read the line with the arrow, please?'),
    });
    speak('Turn the iPad round to show your patient. Tap a line to point at it.');
  }

  /* ---------- hold-up: colour dot test ---------- */
  function colourtest(el, j) {
    const d = full(j, 'light', '<canvas id="plate" class="plate"></canvas><div class="answer" id="ans" hidden></div>',
      fbtn('next', '➡️', 'Next one') + fbtn('ask', '🗣️', 'What number?') + fbtn('show', '👀', 'Show answer'));
    const cv = d.querySelector('#plate'); let num = 0;
    const PAL = [[['#e07b39', '#ef9a4f', '#d96a2b', '#f2b06a'], ['#7fae5a', '#93c06c', '#6c9a49', '#a5c97c']], [['#d9534f', '#e8706b', '#c9403c'], ['#8fbf6a', '#a3cc7e', '#7aa957']], [['#3a86ff', '#5b9bff', '#2b6fd6'], ['#ffbe0b', '#ffd04d', '#e6a800']]];
    const make = () => {
      const S = Math.min(window.innerWidth, window.innerHeight - 170) * 0.86; const dpr = Math.min(2, window.devicePixelRatio || 1);
      cv.width = cv.height = Math.floor(S * dpr); cv.style.width = cv.style.height = S + 'px';
      const N = cv.width; num = 1 + rand(9);
      const off = document.createElement('canvas'); off.width = off.height = N; const o = off.getContext('2d');
      o.fillStyle = '#000'; o.font = `bold ${N * 0.62}px Arial`; o.textAlign = 'center'; o.textBaseline = 'middle'; o.fillText(String(num), N / 2, N / 2 + N * 0.04);
      const data = o.getImageData(0, 0, N, N).data; const [fg, bg] = pick(PAL);
      const x = cv.getContext('2d'); x.clearRect(0, 0, N, N); const R = N / 2;
      x.fillStyle = '#f7f2e8'; x.beginPath(); x.arc(R, R, R, 0, 7); x.fill();
      for (let k = 0; k < 2600; k++) {
        const a = Math.random() * 6.283, rr = Math.sqrt(Math.random()) * (R - N * 0.03);
        const px = R + rr * Math.cos(a), py = R + rr * Math.sin(a); const dot = N * (0.008 + Math.random() * 0.016);
        const inside = data[((py | 0) * N + (px | 0)) * 4 + 3] > 100;
        x.fillStyle = pick(inside ? fg : bg); x.beginPath(); x.arc(px, py, dot, 0, 7); x.fill();
      }
      d.querySelector('#ans').hidden = true;
    };
    requestAnimationFrame(make);
    onBar(d, { next: make, ask: () => speak('What number can you see in the dots?'), show: () => { const a = d.querySelector('#ans'); a.textContent = num; a.hidden = !a.hidden; } });
    speak('Hold it up and ask your patient what number they can see.');
  }

  /* ---------- hold-up: signs ---------- */
  function sign(el, j, t) {
    const list = t.signs || SIGNS[t.v]; let i = 0;
    const d = full(j, 'sign', '<button class="bigsign" id="bs"></button>', fbtn('prev', '⬅️', 'Back') + fbtn('say', '🗣️', 'Say it') + fbtn('next', '➡️', 'Next sign'));
    const show = () => { const [txt, bg, fg, em] = list[i]; const b = d.querySelector('#bs'); b.style.background = bg; b.style.color = fg; b.innerHTML = `<span class="sem">${em}</span><span>${esc(txt)}</span>`; b.classList.remove('pop'); void b.offsetWidth; b.classList.add('pop'); speak(txt.replace('—', ',')); };
    show();
    d.querySelector('#bs').onclick = () => { i = (i + 1) % list.length; sfx.pop(); show(); };
    onBar(d, { prev: () => { i = (i + list.length - 1) % list.length; show(); }, next: () => { i = (i + 1) % list.length; show(); }, say: () => speak(list[i][0].replace('—', ',')) });
  }

  /* ---------- hold-up: menu / price list / style book ---------- */
  function board(el, j, t) {
    const d = full(j, 'light', `<div class="menuboard"><h2>${esc(t.heading)}</h2>${t.items.map(([em, name, price], k) => `<button class="mrow" style="animation-delay:${k * 60}ms" data-n="${esc(name)}" data-p="${esc(price)}"><span class="mem">${em}</span><span class="mn">${esc(name)}</span><span class="mp">${esc(price)}</span></button>`).join('')}</div>`, fbtn('say', '🗣️', 'What would you like?'));
    d.querySelector('.menuboard').onclick = (e) => { const r = e.target.closest('.mrow'); if (!r) return; sfx.pop(); r.classList.remove('pick'); void r.offsetWidth; r.classList.add('pick'); speak(`${r.dataset.n}, ${r.dataset.p}`); };
    onBar(d, { say: () => speak('Hello! What would you like today?') });
    speak(`Show your customer the ${t.heading.toLowerCase()}.`);
  }

  /* ---------- whiteboard ---------- */
  function whiteboard(el, j) {
    const d = full(j, 'light', '<div class="wbhost"></div>');
    pad(d.querySelector('.wbhost'), Math.max(300, window.innerHeight - 150));
    speak('Draw on the whiteboard! Tap the colours to change pens.');
  }

  /* ---------- gadget: heartbeat monitor ---------- */
  function heartbeat(el, j) {
    const d = full(j, 'dark monitor', '<div class="bpm"><span class="hb">❤️</span><b id="bpm">70</b><small>beats a minute</small></div><canvas id="ecg" class="ecg"></canvas>',
      fbtn('sleep', '😴', 'Sleeping') + fbtn('rest', '😌', 'Resting') + fbtn('run', '🏃', 'Running') + fbtn('scared', '😱', 'Scared'));
    const cv = d.querySelector('#ecg'); const x = cv.getContext('2d');
    let bpm = 70, t = 0, last = performance.now(), phasePrev = 0, raf = 0; const pts = [];
    const size = () => { const dpr = Math.min(2, window.devicePixelRatio || 1); cv.width = cv.clientWidth * dpr; cv.height = cv.clientHeight * dpr; x.setTransform(dpr, 0, 0, dpr, 0, 0); };
    requestAnimationFrame(size);
    const ecg = (p) => p < 0.08 ? Math.sin(p / 0.08 * Math.PI) * 0.12 : p < 0.14 ? 0 : p < 0.16 ? -0.15 : p < 0.2 ? 1 : p < 0.24 ? -0.3 : p < 0.36 ? 0 : p < 0.5 ? Math.sin((p - 0.36) / 0.14 * Math.PI) * 0.22 : 0;
    const loop = (now) => {
      const dt = Math.min(0.05, (now - last) / 1000); last = now; t += dt;
      const phase = (t * bpm / 60) % 1;
      if (phase < phasePrev) { const ac = JT.audio(); if (ac) { const o = ac.createOscillator(), g = ac.createGain(); o.frequency.value = 1000; g.gain.setValueAtTime(0.12, ac.currentTime); g.gain.exponentialRampToValueAtTime(0.001, ac.currentTime + 0.1); o.connect(g).connect(ac.destination); o.start(); o.stop(ac.currentTime + 0.12); } const hb = d.querySelector('.hb'); hb.classList.remove('beat'); void hb.offsetWidth; hb.classList.add('beat'); }
      phasePrev = phase;
      const w = cv.clientWidth, h = cv.clientHeight; pts.push(ecg(phase)); while (pts.length > w / 2) pts.shift();
      x.fillStyle = '#04140a'; x.fillRect(0, 0, w, h);
      x.strokeStyle = 'rgba(0,255,120,.12)'; x.lineWidth = 1; for (let gx = 0; gx < w; gx += 30) { x.beginPath(); x.moveTo(gx, 0); x.lineTo(gx, h); x.stroke(); } for (let gy = 0; gy < h; gy += 30) { x.beginPath(); x.moveTo(0, gy); x.lineTo(w, gy); x.stroke(); }
      x.strokeStyle = '#2bff88'; x.lineWidth = 4; x.shadowColor = '#2bff88'; x.shadowBlur = 12; x.beginPath();
      pts.forEach((v, k) => { const px = k * 2, py = h * 0.6 - v * h * 0.45; k ? x.lineTo(px, py) : x.moveTo(px, py); }); x.stroke(); x.shadowBlur = 0;
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    onLeave(() => cancelAnimationFrame(raf));
    const setB = (v, msg) => { bpm = v; d.querySelector('#bpm').textContent = v; speak(msg); };
    onBar(d, { sleep: () => setB(50, 'Sleeping. Nice and slow.'), rest: () => setB(70, 'Resting. That is normal.'), run: () => setB(130, 'Running! Your heart is going fast!'), scared: () => setB(170, 'Eek! Very fast! Take a deep breath.') });
    speak('Put the iPad on your patient and listen to their heartbeat!');
  }

  /* ---------- gadget: thermometer ---------- */
  function thermometer(el, j) {
    const d = full(j, 'light', `<div class="thermo"><svg viewBox="0 0 100 320"><rect x="38" y="20" width="24" height="230" rx="12" fill="#fff" stroke="#c9c2e0" stroke-width="4"/>
      <rect id="merc" x="44" y="240" width="12" height="10" rx="6" fill="#e53935"/><circle cx="50" cy="270" r="30" fill="#e53935" stroke="#c9c2e0" stroke-width="4"/>
      ${[35, 36, 37, 38, 39, 40].map((v, k) => `<line x1="64" x2="76" y1="${230 - k * 40}" y2="${230 - k * 40}" stroke="#6b6390" stroke-width="3"/><text x="80" y="${236 - k * 40}" font-size="16" fill="#6b6390">${v}</text>`).join('')}</svg>
      <div class="treading"><b id="deg">--</b><span id="tface">🤔</span></div></div>`,
      fbtn('type', '🔢', 'Type the reading') + fbtn('n', '🙂', 'Normal') + fbtn('w', '😓', 'A bit hot') + fbtn('h', '🥵', 'Very hot') + fbtn('c', '🥶', 'Cold') + fbtn('rep', '📋', 'Put on report'));
    let tick = 0;
    const measure = (target, face, msg) => {
      clearInterval(tick); JT.lastTemp = target; const merc = d.querySelector('#merc'); let v = Math.min(34, target - 0.5); speak('Pop it under their arm. Measuring…');
      tick = setInterval(() => {
        v = Math.min(target, v + 0.1); const y = Math.max(20, Math.min(240, 230 - (v - 35) * 40)); merc.setAttribute('y', y); merc.setAttribute('height', 250 - y);
        d.querySelector('#deg').textContent = v.toFixed(1) + '°'; sfx.pop();
        if (v >= target) { clearInterval(tick); d.querySelector('#tface').textContent = face; sfx.beep(); setTimeout(sfx.beep, 200); speak(`${target.toFixed(1).replace('.', ' point ')} degrees. ${msg}`); }
      }, 60);
    };
    onLeave(() => clearInterval(tick));
    const opts = { n: [37, '🙂', 'That is normal!'], w: [38.2, '😓', 'A bit hot. Have a drink of water.'], h: [39.6, '🥵', 'Very hot! Straight to bed!'], c: [35.4, '🥶', 'Brrr, you are cold! Get a blanket.'] };
    const msgs = { Cold: 'Brrr, you are cold! Get a blanket.', Normal: 'That is normal!', 'A bit hot': 'A bit hot. Have a drink of water.', 'Very hot': 'Very hot! Straight to bed!' };
    const typed = () => {
      const o = document.createElement('div'); o.className = 'overlay'; o.style.setProperty('--jc', j.jc);
      let val = '';
      o.innerHTML = `<div class="winbox"><div style="font-size:54px">🌡️</div><h2>Type the reading</h2><div class="tread2"><b id="tv">--.-</b> °C</div>
        <div class="tkeys">${'789456123.0⌫'.split('').map((k) => `<button data-k="${k}">${k}</button>`).join('')}</div>
        <div class="winbtns"><button class="main" id="tok">✅ Measure</button><button id="tx">Cancel</button></div></div>`;
      document.body.appendChild(o); speak('Type the temperature. Normal is about thirty seven.');
      const tv = o.querySelector('#tv');
      o.querySelector('.tkeys').onclick = (e) => { const b = e.target.closest('button'); if (!b) return; sfx.beep(); const k = b.dataset.k;
        if (k === '⌫') val = val.slice(0, -1); else if (k === '.' ) { if (!val.includes('.') && val) val += '.'; } else if (val.replace('.', '').length < 3) val += k;
        tv.textContent = val || '--.-'; };
      o.querySelector('#tx').onclick = () => o.remove();
      o.querySelector('#tok').onclick = () => {
        const v = parseFloat(val); if (isNaN(v) || v < 30 || v > 45) { sfx.oops(); speak('Hmm, that does not look right. Try a number like thirty seven point five.'); return; }
        o.remove(); const [fc, lbl] = tempFace(v); measure(v, fc, msgs[lbl]);
      };
    };
    const goReport = () => { const f = (KITS[j.id] || []).find((t) => t.type === 'form' && t.fields.some((x) => x.temp)); if (!JT.lastTemp) { speak('Take a temperature first!'); return; } if (f) go(`#/kit/${j.id}/${f.id}`); };
    onBar(d, { type: typed, n: () => measure(...opts.n), w: () => measure(...opts.w), h: () => measure(...opts.h), c: () => measure(...opts.c), rep: goReport });
    speak('Take your patient\'s temperature! Type the reading, or pick how hot they are.');
  }

  /* ---------- gadget: x-ray ---------- */
  function bone(x1, y1, x2, y2, w) {
    const dx = x2 - x1, dy = y2 - y1, L = Math.hypot(dx, dy), nx = -dy / L * w * 0.45, ny = dx / L * w * 0.45;
    return `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke-width="${w}" stroke-linecap="round"/>` +
      [[x1, y1], [x2, y2]].map(([px, py]) => `<circle cx="${px + nx}" cy="${py + ny}" r="${w * 0.62}"/><circle cx="${px - nx}" cy="${py - ny}" r="${w * 0.62}"/>`).join('');
  }
  const XR = {
    leg: () => bone(100, 30, 100, 185, 22) + '<circle cx="100" cy="205" r="13"/>' + bone(90, 225, 88, 355, 18) + bone(116, 228, 116, 350, 9) + [70, 85, 100, 115, 130].map((fx) => bone(fx + 10, 375, fx, 392, 6)).join(''),
    arm: () => bone(100, 25, 100, 175, 20) + bone(90, 195, 78, 330, 11) + bone(112, 195, 122, 330, 11) + [74, 88, 102, 116, 130].map((fx) => bone(fx + 4, 350, fx, 390, 5)).join(''),
    hand: () => '<rect x="62" y="230" width="76" height="60" rx="18" opacity=".55"/>' + [[66, 240, 40, 150], [82, 232, 74, 120], [100, 230, 100, 110], [118, 232, 126, 120], [134, 240, 158, 168]].map(([a, b, c, e]) => bone(a, b, (a + c) / 2, (b + e) / 2, 9) + bone((a + c) / 2, (b + e) / 2 - 8, c, e, 7)).join('') + bone(90, 300, 88, 380, 12) + bone(112, 300, 114, 380, 12),
    head: () => '<ellipse cx="100" cy="150" rx="78" ry="92" fill="none" stroke-width="12"/><ellipse cx="72" cy="150" rx="18" ry="22"/><ellipse cx="128" cy="150" rx="18" ry="22"/><path d="M100 172 l-10 26 h20z"/><path d="M50 210 Q100 280 150 210" fill="none" stroke-width="12"/>' + [70, 82, 94, 106, 118, 130].map((tx) => `<rect x="${tx - 4}" y="222" width="9" height="14" rx="3"/>`).join(''),
    chest: () => [...Array(9)].map((_, k) => `<rect x="92" y="${40 + k * 36}" width="16" height="26" rx="5"/>`).join('') + [...Array(6)].map((_, k) => `<path d="M100 ${80 + k * 34} Q40 ${70 + k * 34} 38 ${115 + k * 34}" fill="none" stroke-width="9"/><path d="M100 ${80 + k * 34} Q160 ${70 + k * 34} 162 ${115 + k * 34}" fill="none" stroke-width="9"/>`).join(''),
    paw: () => '<ellipse cx="100" cy="270" rx="44" ry="36" opacity=".6"/>' + [[52, 190], [82, 165], [118, 165], [148, 190]].map(([px, py]) => bone(100 + (px - 100) * 0.4, 250, px, py, 10) + `<circle cx="${px}" cy="${py - 14}" r="10"/>`).join('') + bone(100, 300, 100, 390, 18),
  };
  function xray(el, j, t) {
    let part = t.vet ? 'paw' : 'leg', broken = false;
    const d = full(j, 'dark xray', '<div class="xbox"><svg id="xs" viewBox="0 0 200 400"></svg><div class="scanline"></div></div>',
      (t.vet ? fbtn('paw', '🐾', 'Paw') : '') + fbtn('leg', '🦵', 'Leg') + fbtn('arm', '💪', 'Arm') + fbtn('hand', '✋', 'Hand') + fbtn('head', '💀', 'Head') + fbtn('chest', '🫁', 'Chest') + fbtn('broke', '💥', 'Broken?'));
    const show = (say) => {
      const box = d.querySelector('.xbox'); box.classList.remove('scan'); void box.offsetWidth; box.classList.add('scan');
      d.querySelector('#xs').innerHTML = `<g class="bones">${XR[part]()}</g>${broken ? '<polyline class="crack" points="80,150 96,142 86,132 108,124 98,114 120,106" />' : ''}`;
      if (say !== false) setTimeout(() => speak(broken ? 'Oh no, it is broken! It needs a plaster cast.' : 'Good news! Nothing is broken.'), 1300);
    };
    show(false);
    const set = (p) => () => { part = p; show(); };
    onBar(d, { paw: set('paw'), leg: set('leg'), arm: set('arm'), hand: set('hand'), head: set('head'), chest: set('chest'), broke: (b) => { broken = !broken; b.classList.toggle('on', broken); show(); } });
    speak('Hold the x-ray machine over your patient and pick what to scan!');
  }

  /* ---------- gadget: siren ---------- */
  function siren(el, j, t) {
    const [c1, c2, em, kind] = t.siren || SIREN[t.v];
    const d = full(j, 'siren', `<div class="sirenbg" style="--c1:${c1};--c2:${c2}"></div><div class="sveh">${em}</div>`, fbtn('sound', '🔊', 'Siren on') + fbtn('lights', '💡', 'Lights on/off'));
    let osc = null, lfo = null, gain = null;
    const stop = () => { try { osc.stop(); lfo.stop(); } catch (e) {} osc = lfo = null; };
    const start = () => {
      const ac = JT.audio(); if (!ac || C.mutedAll) return;
      osc = ac.createOscillator(); lfo = ac.createOscillator(); const depth = ac.createGain(); gain = ac.createGain();
      osc.type = 'triangle'; osc.frequency.value = kind === 'hilo' ? 650 : 750;
      lfo.type = kind === 'hilo' ? 'square' : 'sine'; lfo.frequency.value = kind === 'wail' ? 0.35 : kind === 'yelp' ? 3.5 : 0.9;
      depth.gain.value = kind === 'hilo' ? 150 : 320; gain.gain.value = 0.12;
      lfo.connect(depth).connect(osc.frequency); osc.connect(gain).connect(ac.destination); osc.start(); lfo.start();
    };
    onLeave(stop);
    onBar(d, { sound: (b) => { if (osc) { stop(); b.innerHTML = '<span>🔊</span>Siren on'; } else { start(); b.innerHTML = '<span>🔇</span>Siren off'; } }, lights: () => d.querySelector('.sirenbg').classList.toggle('off') });
    speak(t.v === 'police' ? 'Nee-naw! Police coming through!' : t.v === 'fire' ? 'Nee-naw! Fire engine on its way!' : 'Nee-naw! Ambulance coming through!');
  }

  /* ---------- gadget: radio ---------- */
  function crackle(len = 0.3) {
    const ac = JT.audio(); if (!ac) return;
    const buf = ac.createBuffer(1, ac.sampleRate * len, ac.sampleRate), data = buf.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * (Math.random() < 0.3 ? 1 : 0.3);
    const src = ac.createBufferSource(), bp = ac.createBiquadFilter(), g = ac.createGain();
    bp.type = 'bandpass'; bp.frequency.value = 1800; g.gain.value = 0.25; src.buffer = buf; src.connect(bp).connect(g).connect(ac.destination); src.start();
  }
  function radio(el, j, t) {
    const msgs = t.msgs || RADIO[t.v];
    const d = full(j, 'dark radiobox', `<div class="walkie"><div class="antenna"></div><div class="wscreen" id="ws">📻 Channel 9</div><div class="led" id="led"></div>
      <button class="talk" id="talk">🎙️<br>Hold to talk</button></div>
      <div class="calls">${msgs.map((m, i) => `<button class="call" data-i="${i}">📞 Incoming call ${i + 1}</button>`).join('')}</div>`);
    const ws = d.querySelector('#ws'), led = d.querySelector('#led'), talk = d.querySelector('#talk');
    d.querySelector('.calls').onclick = (e) => { const b = e.target.closest('.call'); if (!b) return; crackle(); led.className = 'led rx'; ws.textContent = '📡 Incoming…'; setTimeout(() => { speak(msgs[+b.dataset.i], { rate: 1.02, pitch: 0.9, quiet: true }); ws.textContent = '📡 ' + msgs[+b.dataset.i]; }, 350); setTimeout(() => { led.className = 'led'; crackle(0.2); }, 6000); };
    const down = (e) => { e.preventDefault(); hush(); crackle(0.2); led.className = 'led tx'; talk.classList.add('on'); ws.textContent = '🎙️ Talking… say "over" when done!'; };
    const up = () => { if (!talk.classList.contains('on')) return; crackle(0.25); led.className = 'led'; talk.classList.remove('on'); ws.textContent = '📻 Over!'; };
    talk.addEventListener('pointerdown', down); talk.addEventListener('pointerup', up); talk.addEventListener('pointerleave', up); talk.addEventListener('pointercancel', up);
    speak('Tap an incoming call to hear it. Hold the big button to talk to your partner!');
  }

  /* ---------- gadget: scales ---------- */
  function scales(el, j) {
    const d = full(j, 'light', `<div class="scale"><svg viewBox="0 0 300 190"><path d="M30 170 A120 120 0 0 1 270 170" fill="#fff" stroke="#c9c2e0" stroke-width="10"/>
      ${[...Array(11)].map((_, k) => { const a = Math.PI * (1 - k / 10); return `<line x1="${150 + 105 * Math.cos(a)}" y1="${170 - 105 * Math.sin(a)}" x2="${150 + 92 * Math.cos(a)}" y2="${170 - 92 * Math.sin(a)}" stroke="#6b6390" stroke-width="4"/>`; }).join('')}
      <g id="needle" class="needle"><line x1="150" y1="170" x2="150" y2="78" stroke="#e53935" stroke-width="7" stroke-linecap="round"/></g><circle cx="150" cy="170" r="14" fill="#2b2250"/></svg>
      <div class="sread"><b id="kg">0 kg</b></div><div class="splat">⚖️</div></div>`,
      fbtn('s', '🐭', 'Tiny') + fbtn('m', '🐶', 'Medium') + fbtn('l', '🐘', 'Huge') + fbtn('r', '🎲', 'Surprise'));
    const weigh = (min, max) => {
      const kg = min + Math.random() * (max - min), val = kg < 10 ? kg.toFixed(1) : Math.round(kg);
      const frac = Math.min(1, Math.log10(kg + 1) / 4); d.querySelector('#needle').style.transform = `rotate(${-90 + frac * 180}deg)`;
      d.querySelector('#kg').textContent = '…'; setTimeout(() => { d.querySelector('#kg').textContent = val + ' kg'; sfx.beep(); speak(`${val} kilograms!`); }, 1500);
    };
    const W = { s: [0.1, 3], m: [5, 40], l: [200, 5000] };
    onBar(d, { s: () => weigh(...W.s), m: () => weigh(...W.m), l: () => weigh(...W.l), r: () => weigh(...W[pick(['s', 'm', 'l'])]) });
    speak('Pop them on the scales! How heavy are they?');
  }

  /* ---------- gadget: timer ---------- */
  function timer(el, j, t) {
    let total = (t.mins || 1) * 60, left = total, tick = 0, running = false;
    const d = full(j, 'light', `<div class="tring"><svg viewBox="0 0 220 220"><circle cx="110" cy="110" r="96" fill="none" stroke="#eee8fb" stroke-width="18"/>
      <circle id="arc" cx="110" cy="110" r="96" fill="none" stroke="var(--jc)" stroke-width="18" stroke-linecap="round" transform="rotate(-90 110 110)" stroke-dasharray="603" stroke-dashoffset="0"/></svg><b id="tt"></b></div>`,
      fbtn('go', '▶️', 'Start') + fbtn('s30', '🐇', '30 secs') + fbtn('m1', '1️⃣', '1 minute') + fbtn('m2', '2️⃣', '2 minutes') + fbtn('m5', '5️⃣', '5 minutes'));
    const paint = () => { d.querySelector('#tt').textContent = `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`; d.querySelector('#arc').setAttribute('stroke-dashoffset', 603 * (1 - left / total)); };
    const stopT = () => { clearInterval(tick); running = false; const b = d.querySelector('[data-b=go]'); if (b) b.innerHTML = '<span>▶️</span>Start'; };
    const startT = () => { if (left <= 0) left = total; running = true; d.querySelector('[data-b=go]').innerHTML = '<span>⏸️</span>Pause'; tick = setInterval(() => { left--; paint(); if (left <= 10 && left > 0) sfx.pop(); if (left <= 0) { stopT(); sfx.win(); speak("Ding! Time's up!"); } }, 1000); };
    const setT = (s) => () => { stopT(); total = left = s; paint(); };
    paint(); onLeave(() => clearInterval(tick));
    onBar(d, { go: () => (running ? stopT() : startT()), s30: setT(30), m1: setT(60), m2: setT(120), m5: setT(300) });
    speak(`${t.title}! Press start.`);
  }

  /* ---------- gadget: rocket countdown ---------- */
  function countdown(el, j) {
    const d = full(j, 'dark space', '<div class="stars-bg"></div><div class="cnum" id="cn">10</div><div class="rocket" id="rk">🚀</div>', fbtn('go', '🔥', 'Start countdown'));
    let n = 10, tick = 0;
    onLeave(() => clearInterval(tick));
    onBar(d, { go: () => {
      clearInterval(tick); n = 10; const cn = d.querySelector('#cn'), rk = d.querySelector('#rk'); rk.className = 'rocket shake'; cn.textContent = n; speak('Ten');
      tick = setInterval(() => {
        n--; if (n > 0) { cn.textContent = n; cn.classList.remove('pop'); void cn.offsetWidth; cn.classList.add('pop'); speak(String(n)); sfx.pop(); }
        else { clearInterval(tick); cn.textContent = 'BLAST OFF!'; rk.className = 'rocket launch'; speak('Blast off!'); sfx.win(); setTimeout(() => { rk.className = 'rocket'; cn.textContent = '10'; }, 4200); }
      }, 1000);
    } });
    speak('Ready for blast off? Press start!');
  }

  /* ---------- gadget: barcode scanner ---------- */
  function scanner(el, j, t) {
    let total = 0;
    const d = full(j, 'light', `<div class="scanner"><div class="sgun">📟<div class="laser"></div></div><button class="scanbtn" id="sb">Tap to scan</button>
      <div class="slist" id="sl"></div><div class="stotal">Total: <b id="st">£0</b></div></div>`, fbtn('clear', '🧹', 'New customer') + fbtn('say', '🗣️', 'Say the total'));
    d.querySelector('#sb').onclick = () => {
      const [em, name, price] = pick(t.items); const g = d.querySelector('.sgun'); g.classList.remove('go'); void g.offsetWidth; g.classList.add('go');
      setTimeout(() => { sfx.beep(); total += parseInt(price.replace('£', ''), 10); d.querySelector('#sl').insertAdjacentHTML('afterbegin', `<div class="sitem">${em} ${esc(name)} <b>${esc(price)}</b></div>`); d.querySelector('#st').textContent = '£' + total; speak(`${name}, ${price}`); }, 400);
    };
    onBar(d, { clear: () => { total = 0; d.querySelector('#sl').innerHTML = ''; d.querySelector('#st').textContent = '£0'; speak('Next customer, please!'); }, say: () => speak(`That will be £${total}, please.`) });
    speak('Hold the scanner over the shopping and tap to scan. Beep!');
  }

  /* ---------- gadget: whistle ---------- */
  function whistle(el, j) {
    const d = full(j, 'light', '<button class="whistle" id="wh">📢<span>PHWEEET!</span></button>');
    d.querySelector('#wh').onclick = () => {
      const ac = JT.audio(); const b = d.querySelector('#wh'); b.classList.remove('blow'); void b.offsetWidth; b.classList.add('blow');
      if (!ac) return; const o = ac.createOscillator(), trem = ac.createOscillator(), tg = ac.createGain(), g = ac.createGain();
      o.frequency.value = 2900; trem.frequency.value = 28; tg.gain.value = 120; trem.connect(tg).connect(o.frequency);
      g.gain.setValueAtTime(0.0001, ac.currentTime); g.gain.exponentialRampToValueAtTime(0.15, ac.currentTime + 0.03); g.gain.setValueAtTime(0.15, ac.currentTime + 0.6); g.gain.exponentialRampToValueAtTime(0.0001, ac.currentTime + 0.75);
      o.connect(g).connect(ac.destination); o.start(); trem.start(); o.stop(ac.currentTime + 0.8); trem.stop(ac.currentTime + 0.8);
    };
    speak('Tap the big button to blow your whistle!');
  }

  /* ---------- gadget: mirror (front camera) ---------- */
  function mirror(el, j) {
    const d = full(j, 'dark mirrorbox', '<div class="mframe"><video id="mv" playsinline autoplay muted></video><div class="mmsg" id="mm">Asking to use the camera…</div></div>');
    const v = d.querySelector('#mv'); let stream = null;
    onLeave(() => { if (stream) stream.getTracks().forEach((tr) => tr.stop()); });
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) { d.querySelector('#mm').textContent = 'This iPad cannot open the camera here.'; return; }
    navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user' }, audio: false }).then((s) => { stream = s; v.srcObject = s; d.querySelector('#mm').remove(); speak('Mirror, mirror! Have a look.'); })
      .catch(() => { d.querySelector('#mm').textContent = 'Ask a grown-up to allow the camera, then try again.'; speak('Ask a grown-up to allow the camera.'); });
  }

  /* ---------- gadget: microscope ---------- */
  function microscope(el, j) {
    const d = full(j, 'dark', '<canvas id="mc" class="micro"></canvas>', fbtn('in', '🔍', 'Zoom in') + fbtn('out', '🔎', 'Zoom out') + fbtn('drop', '💧', 'New drop') + fbtn('germ', '🦠', 'Germs!'));
    const cv = d.querySelector('#mc'), x = cv.getContext('2d'); let zoom = 1, raf = 0, germs = false, cells = [];
    const seed = () => { cells = [...Array(18)].map(() => ({ x: Math.random(), y: Math.random(), r: 0.03 + Math.random() * 0.05, vx: (Math.random() - 0.5) * 0.002, vy: (Math.random() - 0.5) * 0.002, h: rand(360), w: Math.random() * 6 })); };
    seed();
    const loop = (ts) => {
      const S = cv.clientWidth, dpr = Math.min(2, window.devicePixelRatio || 1); if (cv.width !== S * dpr) { cv.width = cv.height = S * dpr; }
      x.setTransform(dpr, 0, 0, dpr, 0, 0); x.fillStyle = '#e9f7e4'; x.fillRect(0, 0, S, S);
      cells.forEach((c) => {
        c.x = (c.x + c.vx + 1) % 1; c.y = (c.y + c.vy + 1) % 1; const R = c.r * S * zoom, px = c.x * S, py = c.y * S;
        x.save(); x.translate(px, py); x.rotate(Math.sin(ts / 900 + c.w) * 0.4);
        if (germs) { x.fillStyle = `hsla(${c.h},70%,45%,.85)`; x.beginPath(); for (let k = 0; k < 12; k++) { const a = k / 12 * 6.283, rr = R * (k % 2 ? 0.75 : 1.05); x.lineTo(Math.cos(a) * rr, Math.sin(a) * rr); } x.fill(); x.fillStyle = '#fff'; x.beginPath(); x.arc(-R * 0.3, -R * 0.2, R * 0.15, 0, 7); x.arc(R * 0.3, -R * 0.2, R * 0.15, 0, 7); x.fill(); }
        else { x.fillStyle = `hsla(${c.h},60%,70%,.55)`; x.strokeStyle = `hsla(${c.h},60%,35%,.8)`; x.lineWidth = 3; x.beginPath(); x.ellipse(0, 0, R, R * 0.8, 0, 0, 7); x.fill(); x.stroke(); x.fillStyle = `hsla(${c.h},60%,30%,.8)`; x.beginPath(); x.arc(R * 0.2, 0, R * 0.25, 0, 7); x.fill(); }
        x.restore();
      });
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop); onLeave(() => cancelAnimationFrame(raf));
    onBar(d, { in: () => { zoom = Math.min(3, zoom * 1.4); speak('Zooming in!'); }, out: () => { zoom = Math.max(0.5, zoom / 1.4); speak('Zooming out!'); }, drop: () => { seed(); speak('A new drop of water. Look at all the tiny cells!'); }, germ: () => { germs = !germs; speak(germs ? 'Yuck! Germs!' : 'Back to the cells.'); } });
    speak('Look through the microscope! What can you see?');
  }

  window.JTPretend = { section, wire, open, cases, kits: KITS, types: {}, form, viewer, pad, full, fbtn, onBar, onLeave, paperHTML, loadCases, saveCases, dateStr, crackle, mirrorStream: null };
})();
