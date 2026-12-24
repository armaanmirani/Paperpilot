import { db, uid, nowIso, getSetting, setSetting, logActivity } from './db.js';
import { DEFAULT_SETTINGS } from './constants.js';

const SSC_SUBJECTS = [
  {
    id: 'subj_ssc_math1',
    name: 'Mathematics I (Algebra)',
    code: '71',
    mediums: ['English', 'Marathi', 'Hindi'],
    chapters: [
      'Linear Equations in Two Variables',
      'Quadratic Equations',
      'Arithmetic Progression',
      'Financial Planning',
      'Probability',
      'Statistics',
    ],
  },
  {
    id: 'subj_ssc_math2',
    name: 'Mathematics II (Geometry)',
    code: '72',
    mediums: ['English', 'Marathi', 'Hindi'],
    chapters: [
      'Similarity',
      'Pythagoras Theorem',
      'Circle',
      'Geometric Constructions',
      'Co-ordinate Geometry',
      'Trigonometry',
      'Mensuration',
    ],
  },
  {
    id: 'subj_ssc_sci1',
    name: 'Science & Technology I',
    code: '72-S1',
    mediums: ['English', 'Marathi', 'Hindi'],
    chapters: [
      'Gravitation',
      'Periodic Classification of Elements',
      'Chemical Reactions and Equations',
      'Effects of Electric Current',
      'Heat',
      'Refraction of Light',
      'Lenses',
      'Metallurgy',
      'Carbon Compounds',
      'Space Missions',
    ],
  },
  {
    id: 'subj_ssc_sci2',
    name: 'Science & Technology II',
    code: '72-S2',
    mediums: ['English', 'Marathi', 'Hindi'],
    chapters: [
      'Heredity and Evolution',
      'Life Processes in Living Organisms Part - 1',
      'Life Processes in Living Organisms Part - 2',
      'Environmental Management',
      'Towards Green Energy',
      'Animal Classification',
      'Introduction to Microbiology',
      'Cell Biology and Biotechnology',
      'Social Health',
      'Disaster Management',
    ],
  },
  {
    id: 'subj_ssc_eng',
    name: 'English (Language)',
    code: '03/17',
    mediums: ['English'],
    chapters: [
      'Unit 1: Prose & Poetry Comprehension',
      'Unit 2: Prose & Poetry Appreciation',
      'Unit 3: Language Study & Grammar',
      'Unit 4: Writing Skills (Letter, Report, Story, Speech)',
      'Unit 5: Unseen Passage & Summary Writing',
    ],
  },
  {
    id: 'subj_ssc_hist',
    name: 'History & Political Science',
    code: '73-H',
    mediums: ['English', 'Marathi', 'Hindi'],
    chapters: [
      'Historiography: Development in the West',
      'Historiography: Indian Tradition',
      'Applied History',
      'History of Indian Arts',
      'Mass Media and History',
      'Entertainment and History',
      'Sports and History',
      'Tourism and History',
      'Heritage Management',
      'Working of the Constitution (Pol. Sci.)',
      'The Electoral Process (Pol. Sci.)',
      'Political Parties (Pol. Sci.)',
      'Social and Political Movements (Pol. Sci.)',
      'Challenges faced by Indian Democracy (Pol. Sci.)',
    ],
  },
  {
    id: 'subj_ssc_geo',
    name: 'Geography',
    code: '73-G',
    mediums: ['English', 'Marathi', 'Hindi'],
    chapters: [
      'Field Visit',
      'Location and Extent',
      'Physiography and Drainage',
      'Climate',
      'Natural Vegetation and Wildlife',
      'Population',
      'Human Settlements',
      'Economy and Occupations',
      'Tourism, Transport and Communication',
    ],
  },
  {
    id: 'subj_ssc_mar',
    name: 'Marathi (Kumarbharati / Aksharbharati)',
    code: '01/16',
    mediums: ['Marathi'],
    chapters: [
      'गद्य विभाग (Prose)',
      'पद्य विभाग (Poetry)',
      'स्थूलवाचन (Rapid Reading)',
      'भाषाभ्यास (Grammar & Vocabulary)',
      'उपयोजित लेखन (Writing Skills)',
    ],
  },
  {
    id: 'subj_ssc_hin',
    name: 'Hindi (Lokbharati)',
    code: '02/15',
    mediums: ['Hindi'],
    chapters: [
      'गद्य विभाग (Prose)',
      'पद्य विभाग (Poetry)',
      'पूरक पठन (Supplementary Reading)',
      'भाषा अध्ययन (व्याकरण)',
      'रचना विभाग (उपयोजित लेखन)',
    ],
  },
];

const HSC_SUBJECTS = [
  {
    id: 'subj_hsc_phy',
    name: 'Physics',
    code: '54',
    mediums: ['English', 'Marathi'],
    chapters: [
      'Rotational Dynamics',
      'Mechanical Properties of Fluids',
      'Kinetic Theory of Gases and Radiation',
      'Thermodynamics',
      'Oscillations',
      'Superposition of Waves',
      'Wave Optics',
      'Electrostatics',
      'Current Electricity',
      'Magnetic Fields due to Electric Current',
      'Magnetic Materials',
      'Electromagnetic Induction',
      'AC Circuits',
      'Dual Nature of Radiation and Matter',
      'Structure of Atoms and Nuclei',
      'Semiconductor Devices',
    ],
  },
  {
    id: 'subj_hsc_chem',
    name: 'Chemistry',
    code: '55',
    mediums: ['English', 'Marathi'],
    chapters: [
      'Solid State',
      'Solutions',
      'Ionic Equilibria',
      'Chemical Thermodynamics',
      'Electrochemistry',
      'Chemical Kinetics',
      'Elements of Groups 16, 17 and 18',
      'Transition and Inner Transition Elements',
      'Coordination Compounds',
      'Halogen Derivatives',
      'Alcohols, Phenols and Ethers',
      'Aldehydes, Ketones and Carboxylic Acids',
      'Amines',
      'Biomolecules',
      'Introduction to Polymer Chemistry',
      'Green Chemistry and Nanochemistry',
    ],
  },
  {
    id: 'subj_hsc_math1',
    name: 'Mathematics & Statistics I',
    code: '40-I',
    mediums: ['English'],
    chapters: [
      'Mathematical Logic',
      'Matrices',
      'Trigonometric Functions',
      'Pair of Straight Lines',
      'Vectors',
      'Line and Plane',
      'Linear Programming',
    ],
  },
  {
    id: 'subj_hsc_math2',
    name: 'Mathematics & Statistics II',
    code: '40-II',
    mediums: ['English'],
    chapters: [
      'Differentiation',
      'Applications of Derivatives',
      'Indefinite Integration',
      'Definite Integration',
      'Application of Definite Integration',
      'Differential Equations',
      'Probability Distributions',
      'Binomial Distribution',
    ],
  },
  {
    id: 'subj_hsc_bio',
    name: 'Biology',
    code: '56',
    mediums: ['English', 'Marathi'],
    chapters: [
      'Reproduction in Lower and Higher Plants',
      'Reproduction in Lower and Higher Animals',
      'Inheritance and Variation',
      'Molecular Basis of Inheritance',
      'Origin and Evolution of Life',
      'Plant Water Relation',
      'Plant Growth and Mineral Nutrition',
      'Respiration and Circulation',
      'Control and Coordination',
      'Human Health and Diseases',
      'Enhancement of Food Production',
      'Biotechnology',
      'Organisms and Populations',
      'Ecosystems and Energy Flow',
      'Biodiversity, Conservation and Environmental Issues',
    ],
  },
  {
    id: 'subj_hsc_eng',
    name: 'English',
    code: '01',
    mediums: ['English'],
    chapters: [
      'Section I: Prose Reading & Comprehension',
      'Section II: Poetry Reading & Appreciation',
      'Section III: Writing Skills',
      'Section IV: Literary Genre (Novel)',
    ],
  },
  {
    id: 'subj_hsc_eco',
    name: 'Economics',
    code: '49',
    mediums: ['English', 'Marathi'],
    chapters: [
      'Introduction to Micro Economics and Macro Economics',
      'Utility Analysis',
      'Demand Analysis',
      'Elasticity of Demand',
      'Supply Analysis',
      'Forms of Market',
      'Index Numbers',
      'National Income',
      'Public Finance in India',
      'Money Market and Capital Market in India',
      'Foreign Trade of India',
    ],
  },
  {
    id: 'subj_hsc_bk',
    name: 'Book-Keeping & Accountancy',
    code: '50',
    mediums: ['English', 'Marathi'],
    chapters: [
      'Introduction to Partnership and Partnership Final Accounts',
      'Accounts of Not-for-Profit Concerns',
      'Reconstitution of Partnership (Admission)',
      'Reconstitution of Partnership (Retirement)',
      'Reconstitution of Partnership (Death)',
      'Dissolution of Partnership Firm',
      'Bills of Exchange (Proprietary Concerns)',
      'Company Accounts - Issue of Shares',
      'Analysis of Financial Statements',
      'Computer in Accounting',
    ],
  },
];

function getChapterId(subjectId, num) {
  return `ch_${subjectId}_${num}`;
}

const BANK_SEED = [
  // SSC Science I — Gravitation & Chemical Reactions & Electric Current
  {
    subject_id: 'subj_ssc_sci1',
    chapter_num: 1,
    question_type: 'mcq',
    difficulty: 'Easy',
    marks: 1,
    question_text: 'The SI unit of the universal gravitational constant (G) is:',
    options: ['N·m²/kg²', 'N·m/kg', 'N·kg²/m²', 'm/s²'],
    answer_text: '(a) N·m²/kg²',
    explanation: 'From F = G·m₁m₂/d², rearranging gives G = F·d²/(m₁m₂), whose SI unit is N·m²/kg².',
    marking_scheme: [{ step: 'Correct option (a) N·m²/kg²', marks: 1 }],
  },
  {
    subject_id: 'subj_ssc_sci1',
    chapter_num: 1,
    question_type: 'fill_blank',
    difficulty: 'Easy',
    marks: 1,
    question_text: 'The value of acceleration due to gravity (g) is maximum at the ________ of the Earth.',
    answer_text: 'poles',
    explanation: 'Because the Earth is slightly flattened at the poles, the polar radius is smaller than the equatorial radius. Since g ∝ 1/R², g is greatest at the poles.',
    marking_scheme: [{ step: 'Correct word: poles', marks: 1 }],
  },
  {
    subject_id: 'subj_ssc_sci1',
    chapter_num: 1,
    question_type: 'true_false',
    difficulty: 'Easy',
    marks: 1,
    question_text: 'The mass of an object changes when it is taken from the Earth to the Moon.',
    answer_text: 'False',
    explanation: 'Mass is the amount of matter in an object and remains constant everywhere. It is the weight (W = mg) that changes on the Moon.',
    marking_scheme: [{ step: 'Correct state: False', marks: 1 }],
  },
  {
    subject_id: 'subj_ssc_sci1',
    chapter_num: 1,
    question_type: 'very_short',
    difficulty: 'Medium',
    marks: 1,
    question_text: 'State Kepler’s first law of planetary motion.',
    answer_text: 'The orbit of a planet is an ellipse with the Sun at one of the foci.',
    explanation: 'Kepler’s first law describes the geometric shape of planetary orbits.',
    key_points: ['Orbit is an ellipse', 'Sun is located at one of the foci'],
    marking_scheme: [{ step: 'Complete accurate statement', marks: 1 }],
  },
  {
    subject_id: 'subj_ssc_sci1',
    chapter_num: 1,
    question_type: 'short',
    difficulty: 'Medium',
    marks: 2,
    question_text: 'Distinguish between mass and weight of an object (any two points).',
    answer_text: 'Mass is the amount of matter present in an object (SI unit: kg, scalar, constant everywhere). Weight is the gravitational force with which the Earth attracts an object (SI unit: N, vector, varies with location).',
    key_points: [
      'Definition: amount of matter vs gravitational force',
      'SI unit: kg vs newton (N)',
      'Scalar vs vector quantity',
      'Constant everywhere vs changes with g',
    ],
    marking_scheme: [
      { step: 'First valid distinguishing point', marks: 1 },
      { step: 'Second valid distinguishing point', marks: 1 },
    ],
  },
  {
    subject_id: 'subj_ssc_sci1',
    chapter_num: 1,
    question_type: 'numerical',
    difficulty: 'Medium',
    marks: 3,
    question_text: 'An object takes 5 s to reach the ground from a height of 5 m on a planet. What is the value of g on that planet?',
    answer_text: 'g = 0.4 m/s²',
    explanation: 'Using the second kinematic equation s = ut + ½gt² with initial velocity u = 0.',
    numerical_steps: [
      'Given: u = 0 m/s, s = 5 m, t = 5 s',
      'To find: Acceleration due to gravity (g)',
      'Formula: s = ut + (1/2)gt²',
      'Substitution: 5 = 0 × 5 + (1/2) × g × 5²',
      'Calculation: 5 = (25/2)g ⇒ g = 10 / 25 = 0.4 m/s²',
      'Final Answer: The value of g on the planet is 0.4 m/s².',
    ],
    marking_scheme: [
      { step: 'Correct given data and formula', marks: 1 },
      { step: 'Correct substitution and calculation', marks: 1 },
      { step: 'Final answer with correct SI unit (m/s²)', marks: 1 },
    ],
  },
  {
    subject_id: 'subj_ssc_sci1',
    chapter_num: 3,
    question_type: 'mcq',
    difficulty: 'Easy',
    marks: 1,
    question_text: 'The reaction of copper with oxygen on heating is an example of:',
    options: ['Combination reaction', 'Decomposition reaction', 'Displacement reaction', 'Neutralization reaction'],
    answer_text: '(a) Combination reaction',
    explanation: '2Cu + O₂ → 2CuO. Two reactants combine to form a single product.',
    marking_scheme: [{ step: 'Correct option (a)', marks: 1 }],
  },
  {
    subject_id: 'subj_ssc_sci1',
    chapter_num: 3,
    question_type: 'match',
    difficulty: 'Medium',
    marks: 2,
    question_text: 'Match the reactions in Column A with their types in Column B.',
    match_pairs: [
      { left: 'CaCO₃ → CaO + CO₂', right: 'Decomposition reaction' },
      { left: 'HCl + NaOH → NaCl + H₂O', right: 'Neutralization reaction' },
    ],
    answer_text: '1 - Decomposition reaction; 2 - Neutralization reaction',
    explanation: 'Calcium carbonate breaks down on heating; acid and base react to form salt and water.',
    marking_scheme: [
      { step: 'Pair 1 matched correctly', marks: 1 },
      { step: 'Pair 2 matched correctly', marks: 1 },
    ],
  },
  {
    subject_id: 'subj_ssc_sci1',
    chapter_num: 4,
    question_type: 'diagram',
    difficulty: 'Medium',
    marks: 3,
    question_text: 'Draw a neat labelled diagram of a simple electric motor and state the principle on which it works.',
    diagram_prompt: 'Neat labelled schematic showing rectangular coil ABCD, split-ring commutator, carbon brushes, permanent magnet poles (N-S), and battery.',
    answer_text: 'An electric motor works on the principle that when a current-carrying conductor is placed in a magnetic field, it experiences a mechanical force (given by Fleming’s left-hand rule).',
    key_points: [
      'Magnet poles N and S properly marked',
      'Armature coil ABCD and axle shown',
      'Split ring commutator and carbon brushes labelled',
      'Correct statement of working principle',
    ],
    marking_scheme: [
      { step: 'Neat accurate diagram', marks: 1 },
      { step: 'Correct labelling of key parts', marks: 1 },
      { step: 'Working principle stated correctly', marks: 1 },
    ],
  },
  {
    subject_id: 'subj_ssc_sci1',
    chapter_num: 4,
    question_type: 'application',
    difficulty: 'Hard',
    marks: 3,
    question_text: 'Why is tungsten metal used to make the filament of an electric bulb? Explain with three reasons.',
    answer_text: 'Tungsten has a very high melting point (~3380°C), high resistivity producing large heat, and can glow white-hot without melting when current passes through it.',
    key_points: [
      'Very high melting point (around 3380°C / 3422°C — verify textbook figure)',
      'Does not melt even when heated to white-hot temperature',
      'Emits visible light efficiently while glowing',
    ],
    marking_scheme: [
      { step: 'High melting point explanation', marks: 1 },
      { step: 'Heating / resistance property', marks: 1 },
      { step: 'Light emission without melting', marks: 1 },
    ],
  },
  {
    subject_id: 'subj_ssc_sci1',
    chapter_num: 6,
    question_type: 'case_based',
    difficulty: 'Medium',
    marks: 4,
    question_text: 'Read the scenario and answer: (a) Name the optical phenomenon responsible for twinkling of stars. (b) Why do planets not twinkle? (c) Explain why the Sun appears slightly earlier than actual sunrise.',
    case_passage: 'At night, a student observes that stars appear to twinkle continuously, whereas a bright planet nearby shines with a steady light. Her teacher explains that the Earth’s atmosphere has varying air density and refractive index at different heights.',
    answer_text: '(a) Atmospheric refraction of light. (b) Planets are much closer and act as extended collections of point sources, so average brightness remains nearly constant. (c) Sunlight bends towards the normal as it passes through denser atmospheric layers, making the Sun visible about 2 minutes before actual sunrise.',
    key_points: [
      'Atmospheric refraction identified',
      'Extended source explanation for planets',
      'Early sunrise caused by bending of light (~2 min earlier)',
    ],
    marking_scheme: [
      { step: '(a) Naming atmospheric refraction', marks: 1 },
      { step: '(b) Reason why planets do not twinkle', marks: 1.5 },
      { step: '(c) Explanation of advance sunrise', marks: 1.5 },
    ],
  },
  {
    subject_id: 'subj_ssc_sci1',
    chapter_num: 2,
    question_type: 'long',
    difficulty: 'Hard',
    marks: 4,
    question_text: 'State Mendeleev’s periodic law. Explain two merits and two demerits of Mendeleev’s periodic table.',
    answer_text: 'Mendeleev’s periodic law states that the properties of elements are a periodic function of their atomic masses.',
    key_points: [
      'Accurate statement of Mendeleev’s periodic law',
      'Merit 1: Prediction of undiscovered elements (e.g., eka-aluminium / gallium)',
      'Merit 2: Zero group for noble gases added later without disturbing table',
      'Demerit 1: Ambiguity in position of hydrogen',
      'Demerit 2: Position of isotopes could not be explained / Co-Ni anomaly',
    ],
    marking_scheme: [
      { step: 'Statement of Mendeleev’s periodic law', marks: 1 },
      { step: 'Two merits (0.5 mark each)', marks: 1 },
      { step: 'Two demerits (1 mark each)', marks: 2 },
    ],
  },

  // SSC Mathematics I (Algebra)
  {
    subject_id: 'subj_ssc_math1',
    chapter_num: 1,
    question_type: 'mcq',
    difficulty: 'Easy',
    marks: 1,
    question_text: 'To draw the graph of 4x + 5y = 19, find y when x = 1.',
    options: ['4', '3', '2', '-3'],
    answer_text: '(b) 3',
    explanation: 'Substitute x = 1: 4(1) + 5y = 19 ⇒ 5y = 15 ⇒ y = 3.',
    marking_scheme: [{ step: 'Correct option (b) 3', marks: 1 }],
  },
  {
    subject_id: 'subj_ssc_math1',
    chapter_num: 2,
    question_type: 'short',
    difficulty: 'Medium',
    marks: 2,
    question_text: 'Find the value of the discriminant (Δ) for the quadratic equation x² + 7x − 1 = 0.',
    answer_text: 'Δ = 53',
    numerical_steps: [
      'Comparing x² + 7x − 1 = 0 with ax² + bx + c = 0: a = 1, b = 7, c = −1',
      'Formula: Δ = b² − 4ac',
      'Substitution: Δ = (7)² − 4(1)(−1) = 49 + 4 = 53',
    ],
    marking_scheme: [
      { step: 'Identifying a, b, c and stating formula', marks: 1 },
      { step: 'Correct calculation Δ = 53', marks: 1 },
    ],
  },
  {
    subject_id: 'subj_ssc_math1',
    chapter_num: 3,
    question_type: 'numerical',
    difficulty: 'Medium',
    marks: 3,
    question_text: 'Find the 19th term of the following A.P.: 7, 13, 19, 25, ...',
    answer_text: 't₁₉ = 115',
    numerical_steps: [
      'Given A.P.: 7, 13, 19, 25, ...',
      'Here first term a = 7, common difference d = 13 − 7 = 6, n = 19',
      'Formula: tₙ = a + (n − 1)d',
      't₁₉ = 7 + (19 − 1) × 6 = 7 + 18 × 6 = 7 + 108 = 115',
      'Final Answer: The 19th term of the A.P. is 115.',
    ],
    marking_scheme: [
      { step: 'Correct values of a, d, n and formula', marks: 1 },
      { step: 'Correct substitution and multiplication', marks: 1 },
      { step: 'Final answer t₁₉ = 115', marks: 1 },
    ],
  },
  {
    subject_id: 'subj_ssc_math1',
    chapter_num: 5,
    question_type: 'application',
    difficulty: 'Medium',
    marks: 3,
    question_text: 'Two coins are tossed simultaneously. Write the sample space S and find the probability of getting at least one head.',
    answer_text: 'S = {HH, HT, TH, TT}; P(at least one head) = 3/4',
    numerical_steps: [
      'Sample space S = {HH, HT, TH, TT}, so n(S) = 4',
      'Let A be the event of getting at least one head: A = {HH, HT, TH}, so n(A) = 3',
      'P(A) = n(A) / n(S) = 3/4',
    ],
    marking_scheme: [
      { step: 'Correct sample space and n(S) = 4', marks: 1 },
      { step: 'Correct event set A and n(A) = 3', marks: 1 },
      { step: 'Probability formula and final answer 3/4', marks: 1 },
    ],
  },

  // HSC Physics — Rotational Dynamics & Thermodynamics
  {
    subject_id: 'subj_hsc_phy',
    chapter_num: 1,
    question_type: 'mcq',
    difficulty: 'Easy',
    marks: 1,
    question_text: 'The moment of inertia of a thin uniform ring of mass M and radius R about an axis passing through its centre and perpendicular to its plane is:',
    options: ['MR²', '½ MR²', '⅖ MR²', '⅔ MR²'],
    answer_text: '(a) MR²',
    explanation: 'Every element of the ring lies at the same perpendicular distance R from the central axis, so I = Σmr² = MR².',
    marking_scheme: [{ step: 'Correct option (a) MR²', marks: 1 }],
  },
  {
    subject_id: 'subj_hsc_phy',
    chapter_num: 1,
    question_type: 'very_short',
    difficulty: 'Easy',
    marks: 1,
    question_text: 'Define radius of gyration of a rigid body.',
    answer_text: 'The radius of gyration (K) of a body about a given axis is the distance between the axis of rotation and a point at which the whole mass of the body can be supposed to be concentrated so as to give the same moment of inertia as the body has about the same axis.',
    key_points: ['I = MK²', 'Equivalent distance for entire mass concentration'],
    marking_scheme: [{ step: 'Complete accurate definition', marks: 1 }],
  },
  {
    subject_id: 'subj_hsc_phy',
    chapter_num: 1,
    question_type: 'numerical',
    difficulty: 'Medium',
    marks: 3,
    question_text: 'A car of mass 1500 kg rounds a curve of radius 250 m at 90 km/h. Calculate the centripetal force acting on it.',
    answer_text: 'F = 3750 N',
    numerical_steps: [
      'Given: m = 1500 kg, r = 250 m, v = 90 km/h = 90 × (5/18) = 25 m/s',
      'Formula: F = mv² / r',
      'Substitution: F = (1500 × 25 × 25) / 250 = 6 × 625 = 3750 N',
      'Final Answer: The centripetal force acting on the car is 3750 N.',
    ],
    marking_scheme: [
      { step: 'Unit conversion of speed to m/s and formula', marks: 1 },
      { step: 'Correct substitution and arithmetic', marks: 1 },
      { step: 'Final answer with unit (3750 N)', marks: 1 },
    ],
  },
  {
    subject_id: 'subj_hsc_phy',
    chapter_num: 1,
    question_type: 'long',
    difficulty: 'Hard',
    marks: 4,
    question_text: 'Derive the expression for the maximum safe speed of a vehicle on a curved banked road (neglecting friction). Draw a neat labelled free-body diagram.',
    diagram_prompt: 'Vehicle on an inclined banked road at angle θ showing normal reaction N, resolved components N cos θ and N sin θ, and weight mg.',
    answer_text: 'v_max = √(rg tan θ)',
    key_points: [
      'Neat labelled diagram with angle θ, N, N cos θ, N sin θ, mg',
      'Vertical equilibrium: N cos θ = mg',
      'Horizontal centripetal force: N sin θ = mv²/r',
      'Dividing equations: tan θ = v²/(rg) ⇒ v = √(rg tan θ)',
    ],
    marking_scheme: [
      { step: 'Neat labelled diagram', marks: 1 },
      { step: 'Resolving N and writing force equations', marks: 1.5 },
      { step: 'Algebraic derivation to v = √(rg tan θ)', marks: 1.5 },
    ],
  },
  {
    subject_id: 'subj_hsc_phy',
    chapter_num: 4,
    question_type: 'short',
    difficulty: 'Medium',
    marks: 2,
    question_text: 'State the first law of thermodynamics and write its mathematical expression.',
    answer_text: 'The change in internal energy of a system (ΔU) is equal to the net heat supplied to the system (Q) minus the work done by the system (W): ΔU = Q − W (or Q = ΔU + W).',
    key_points: ['Statement referencing internal energy, heat, and work', 'Correct mathematical equation and sign convention'],
    marking_scheme: [
      { step: 'Accurate statement', marks: 1 },
      { step: 'Equation Q = ΔU + W with meaning of symbols', marks: 1 },
    ],
  },

  // HSC Chemistry
  {
    subject_id: 'subj_hsc_chem',
    chapter_num: 1,
    question_type: 'mcq',
    difficulty: 'Easy',
    marks: 1,
    question_text: 'The number of atoms per unit cell in a face-centred cubic (fcc) lattice is:',
    options: ['1', '2', '4', '6'],
    answer_text: '(c) 4',
    explanation: '8 corners × (1/8) + 6 faces × (1/2) = 1 + 3 = 4 atoms per unit cell.',
    marking_scheme: [{ step: 'Correct option (c) 4', marks: 1 }],
  },
  {
    subject_id: 'subj_hsc_chem',
    chapter_num: 2,
    question_type: 'short',
    difficulty: 'Medium',
    marks: 2,
    question_text: 'State Raoult’s law for a solution containing a non-volatile solute.',
    answer_text: 'For a solution of a non-volatile solute, the vapour pressure of the solvent over the solution is directly proportional to the mole fraction of the solvent in the solution: P₁ = P₁° x₁.',
    key_points: ['Proportionality with mole fraction of solvent', 'Mathematical form P₁ = P₁°x₁'],
    marking_scheme: [
      { step: 'Accurate statement', marks: 1 },
      { step: 'Mathematical form P₁ = P₁°x₁', marks: 1 },
    ],
  },

  // HSC Biology
  {
    subject_id: 'subj_hsc_bio',
    chapter_num: 1,
    question_type: 'short',
    difficulty: 'Medium',
    marks: 2,
    question_text: 'What is double fertilization in angiosperms? Name its two events.',
    answer_text: 'Double fertilization is a unique mechanism in flowering plants in which both male gametes take part in fertilization inside the embryo sac. The two events are syngamy (forming diploid zygote) and triple fusion (forming triploid PEN).',
    key_points: ['Both male gametes involved', 'Syngamy → zygote (2n)', 'Triple fusion → primary endosperm nucleus (3n)'],
    marking_scheme: [
      { step: 'Definition of double fertilization', marks: 1 },
      { step: 'Naming syngamy and triple fusion correctly', marks: 1 },
    ],
  },
];

export function seedDatabase() {
  // Replace the retired Gemini model saved by earlier runs
  if (getSetting('ai_model', null) === 'gemini-2.5-flash') {
    setSetting('ai_model', 'gemini-3.5-flash-lite');
  }

  // Ensure default settings exist
  for (const [k, v] of Object.entries(DEFAULT_SETTINGS)) {
    if (getSetting(k, null) === null) {
      setSetting(k, v);
    }
  }

  const existingBoards = db.prepare(`SELECT COUNT(*) AS cnt FROM boards`).get();
  if (existingBoards.cnt > 0) {
    return;
  }

  const ts = nowIso();
  const boardId = 'board_msbshse';
  db.prepare(
    `INSERT INTO boards (id, name, code, description, is_custom, created_at)
     VALUES (?, ?, ?, ?, 0, ?)`
  ).run(
    boardId,
    'Maharashtra State Board',
    'MSBSHSE',
    'Maharashtra State Board of Secondary and Higher Secondary Education (Reference Syllabus — verify latest Balbharati editions).',
    ts
  );

  const sscId = 'class_ssc_10';
  const hscId = 'class_hsc_12';
  db.prepare(
    `INSERT INTO classes (id, board_id, name, code, sort_order, is_custom, created_at)
     VALUES (?, ?, ?, ?, ?, 0, ?)`
  ).run(sscId, boardId, 'SSC (Class 10)', 'SSC', 1, ts);

  db.prepare(
    `INSERT INTO classes (id, board_id, name, code, sort_order, is_custom, created_at)
     VALUES (?, ?, ?, ?, ?, 0, ?)`
  ).run(hscId, boardId, 'HSC (Class 12)', 'HSC', 2, ts);

  const insertSubject = db.prepare(
    `INSERT INTO subjects (id, class_id, name, code, supported_mediums, sort_order, is_custom, created_at)
     VALUES (?, ?, ?, ?, ?, ?, 0, ?)`
  );
  const insertChapter = db.prepare(
    `INSERT INTO chapters (id, subject_id, number, title, unit_name, verification_status, notes, is_custom, created_at)
     VALUES (?, ?, ?, ?, ?, 'reference', ?, 0, ?)`
  );

  SSC_SUBJECTS.forEach((subj, idx) => {
    insertSubject.run(subj.id, sscId, subj.name, subj.code, JSON.stringify(subj.mediums), idx + 1, ts);
    subj.chapters.forEach((title, cIdx) => {
      insertChapter.run(
        getChapterId(subj.id, cIdx + 1),
        subj.id,
        cIdx + 1,
        title,
        '',
        'Reference chapter title. Verify against the latest Balbharati textbook before official exams.',
        ts
      );
    });
  });

  HSC_SUBJECTS.forEach((subj, idx) => {
    insertSubject.run(subj.id, hscId, subj.name, subj.code, JSON.stringify(subj.mediums), idx + 1, ts);
    subj.chapters.forEach((title, cIdx) => {
      insertChapter.run(
        getChapterId(subj.id, cIdx + 1),
        subj.id,
        cIdx + 1,
        title,
        '',
        'Reference chapter title. Verify against the latest Balbharati textbook before official exams.',
        ts
      );
    });
  });

  // Seed Question Bank
  const insertBank = db.prepare(
    `INSERT INTO question_bank (
      id, board_id, class_id, subject_id, chapter_id, medium, question_type,
      difficulty, marks, question_text, options_json, match_pairs_json,
      diagram_prompt, case_passage, answer_text, explanation,
      numerical_steps_json, key_points_json, marking_scheme_json,
      verification_status, tags, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  );

  for (const item of BANK_SEED) {
    const classId = item.subject_id.startsWith('subj_ssc_') ? sscId : hscId;
    insertBank.run(
      uid('qb'),
      boardId,
      classId,
      item.subject_id,
      getChapterId(item.subject_id, item.chapter_num),
      'English',
      item.question_type,
      item.difficulty,
      item.marks,
      item.question_text,
      JSON.stringify(item.options || []),
      JSON.stringify(item.match_pairs || []),
      item.diagram_prompt || '',
      item.case_passage || '',
      item.answer_text || '',
      item.explanation || '',
      JSON.stringify(item.numerical_steps || []),
      JSON.stringify(item.key_points || []),
      JSON.stringify(item.marking_scheme || []),
      'reference',
      JSON.stringify(['starter-bank']),
      ts,
      ts
    );
  }

  // Seed 2 realistic sample papers so dashboard is immediately helpful
  const samplePaper1Id = 'paper_sample_ssc_sci1';
  const sampleInstructions = [
    'All questions are compulsory.',
    'Figures to the right indicate full marks.',
    'Write neat, labelled diagrams wherever necessary.',
    'For numerical problems, write given data, formula, substitution, and final answer with correct SI units.',
  ];
  db.prepare(
    `INSERT INTO question_papers (
      id, title, board_id, class_id, subject_id, medium, chapter_ids, material_ids,
      total_marks, duration_minutes, difficulty, instructions, config_json,
      provider_used, model_used, is_sample, follow_board_pattern, pattern_note,
      status, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, '[]', ?, ?, ?, ?, ?, 'local', 'starter-bank', 1, 0, ?, 'saved', ?, ?)`
  ).run(
    samplePaper1Id,
    'SSC Science I — Unit Test (Ch. 1, 3 & 4)',
    boardId,
    sscId,
    'subj_ssc_sci1',
    'English',
    JSON.stringify(['ch_subj_ssc_sci1_1', 'ch_subj_ssc_sci1_3', 'ch_subj_ssc_sci1_4']),
    15,
    45,
    'Mixed',
    JSON.stringify(sampleInstructions),
    JSON.stringify({}),
    'Sample starter unit test built from local reference bank. Verify against latest textbook before printing.',
    ts,
    ts
  );

  const p1Questions = [
    {
      section: 'Q.1 (A) Objective Questions',
      type: 'mcq',
      chNum: 1,
      chTitle: 'Gravitation',
      marks: 1,
      diff: 'Easy',
      text: 'The SI unit of the universal gravitational constant (G) is:',
      options: ['N·m²/kg²', 'N·m/kg', 'N·kg²/m²', 'm/s²'],
      answer: '(a) N·m²/kg²',
      exp: 'From F = G·m₁m₂/d², G = F·d²/(m₁m₂) ⇒ N·m²/kg².',
      steps: [],
      keyPoints: [],
      scheme: [{ step: 'Correct option (a)', marks: 1 }],
    },
    {
      section: 'Q.1 (A) Objective Questions',
      type: 'fill_blank',
      chNum: 1,
      chTitle: 'Gravitation',
      marks: 1,
      diff: 'Easy',
      text: 'The value of acceleration due to gravity (g) is maximum at the ________ of the Earth.',
      options: [],
      answer: 'poles',
      exp: 'Polar radius is smaller than equatorial radius, so g ∝ 1/R² is maximum at poles.',
      steps: [],
      keyPoints: [],
      scheme: [{ step: 'Correct word: poles', marks: 1 }],
    },
    {
      section: 'Q.1 (B) Match & Answer',
      type: 'match',
      chNum: 3,
      chTitle: 'Chemical Reactions and Equations',
      marks: 2,
      diff: 'Medium',
      text: 'Match the reactions in Column A with their types in Column B.',
      matchPairs: [
        { left: 'CaCO₃ → CaO + CO₂', right: 'Decomposition reaction' },
        { left: 'HCl + NaOH → NaCl + H₂O', right: 'Neutralization reaction' },
      ],
      answer: '1 → Decomposition reaction; 2 → Neutralization reaction',
      exp: 'Thermal decomposition yields two simpler products; acid + base yields salt + water.',
      steps: [],
      keyPoints: [],
      scheme: [
        { step: 'First correct pair', marks: 1 },
        { step: 'Second correct pair', marks: 1 },
      ],
    },
    {
      section: 'Q.2 Answer the following',
      type: 'short',
      chNum: 1,
      chTitle: 'Gravitation',
      marks: 2,
      diff: 'Medium',
      text: 'Distinguish between mass and weight of an object (any two points).',
      answer: 'Mass is the amount of matter (kg, scalar, constant). Weight is the gravitational pull (N, vector, varies with g).',
      exp: 'Any two accurate contrasting points earn full marks.',
      steps: [],
      keyPoints: ['Matter content vs gravitational force', 'SI unit kg vs N', 'Constant vs variable'],
      scheme: [
        { step: 'Point 1', marks: 1 },
        { step: 'Point 2', marks: 1 },
      ],
    },
    {
      section: 'Q.3 Solve the following',
      type: 'numerical',
      chNum: 1,
      chTitle: 'Gravitation',
      marks: 3,
      diff: 'Medium',
      text: 'An object takes 5 s to reach the ground from a height of 5 m on a planet. What is the value of g on that planet?',
      answer: 'g = 0.4 m/s²',
      exp: 'Use s = ut + ½gt² with u = 0.',
      steps: [
        'Given: u = 0 m/s, s = 5 m, t = 5 s',
        'Formula: s = ut + ½gt²',
        '5 = 0 + ½ × g × 25',
        'g = 10 / 25 = 0.4 m/s²',
      ],
      keyPoints: [],
      scheme: [
        { step: 'Given data and formula', marks: 1 },
        { step: 'Substitution and calculation', marks: 1 },
        { step: 'Final answer with SI unit', marks: 1 },
      ],
    },
    {
      section: 'Q.3 Solve the following',
      type: 'diagram',
      chNum: 4,
      chTitle: 'Effects of Electric Current',
      marks: 3,
      diff: 'Medium',
      text: 'Draw a neat labelled diagram of a simple electric motor and state the principle on which it works.',
      diagramPrompt: 'Coil ABCD, magnet poles N-S, split-ring commutator, carbon brushes, battery.',
      answer: 'Works on the principle that a current-carrying conductor placed in a magnetic field experiences a mechanical force.',
      exp: 'Use Fleming’s left-hand rule to identify direction of force on the arms of the coil.',
      steps: [],
      keyPoints: ['Neat diagram', 'Labels: coil, magnets, split ring, brushes', 'Principle statement'],
      scheme: [
        { step: 'Neat diagram', marks: 1 },
        { step: 'Proper labelling', marks: 1 },
        { step: 'Correct principle', marks: 1 },
      ],
    },
    {
      section: 'Q.4 Application-Based Question',
      type: 'application',
      chNum: 4,
      chTitle: 'Effects of Electric Current',
      marks: 3,
      diff: 'Hard',
      text: 'Why is tungsten metal used to make the filament of an electric bulb? Explain with three reasons.',
      answer: 'Very high melting point, high resistance producing intense heat, and emits light at high temperature without melting.',
      exp: 'Verify the exact melting point value printed in your current Balbharati textbook.',
      steps: [],
      keyPoints: ['High melting point (~3380°C)', 'High resistivity', 'Glows white-hot without melting'],
      scheme: [
        { step: 'High melting point', marks: 1 },
        { step: 'Heating effect / resistance', marks: 1 },
        { step: 'Glows without melting', marks: 1 },
      ],
      needsReview: 1,
      reviewNote: 'Confirm exact melting point figure (3380°C / 3422°C) quoted in your textbook.',
    },
  ];

  const insertPQ = db.prepare(
    `INSERT INTO paper_questions (
      id, paper_id, order_index, section_label, question_type, chapter_id,
      chapter_title, marks, difficulty, question_text, options_json,
      match_pairs_json, diagram_prompt, case_passage, needs_review, review_note,
      source, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'sample', ?)`
  );

  const akId = 'ak_sample_ssc_sci1';
  db.prepare(
    `INSERT INTO answer_keys (id, paper_id, title, general_notes, provider_used, model_used, created_at, updated_at)
     VALUES (?, ?, ?, ?, 'local', 'starter-bank', ?, ?)`
  ).run(
    akId,
    samplePaper1Id,
    'Answer Key — SSC Science I Unit Test (Ch. 1, 3 & 4)',
    'Starter marking scheme. Tutor review is recommended before official grading.',
    ts,
    ts
  );

  const insertAKItem = db.prepare(
    `INSERT INTO answer_key_items (
      id, answer_key_id, question_id, order_index, correct_answer, explanation,
      numerical_steps_json, key_points_json, marking_scheme_json, total_marks,
      needs_review, review_note
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  );

  p1Questions.forEach((q, idx) => {
    const qId = `pq_s1_${idx + 1}`;
    insertPQ.run(
      qId,
      samplePaper1Id,
      idx + 1,
      q.section,
      q.type,
      getChapterId('subj_ssc_sci1', q.chNum),
      q.chTitle,
      q.marks,
      q.diff,
      q.text,
      JSON.stringify(q.options || []),
      JSON.stringify(q.matchPairs || []),
      q.diagramPrompt || '',
      q.casePassage || '',
      q.needsReview ? 1 : 0,
      q.reviewNote || '',
      ts
    );

    insertAKItem.run(
      `aki_s1_${idx + 1}`,
      akId,
      qId,
      idx + 1,
      q.answer,
      q.exp,
      JSON.stringify(q.steps || []),
      JSON.stringify(q.keyPoints || []),
      JSON.stringify(q.scheme || []),
      q.marks,
      q.needsReview ? 1 : 0,
      q.reviewNote || ''
    );
  });

  // Sample Paper 2 — HSC Physics
  const samplePaper2Id = 'paper_sample_hsc_phy';
  db.prepare(
    `INSERT INTO question_papers (
      id, title, board_id, class_id, subject_id, medium, chapter_ids, material_ids,
      total_marks, duration_minutes, difficulty, instructions, config_json,
      provider_used, model_used, is_sample, follow_board_pattern, pattern_note,
      status, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, '[]', ?, ?, ?, ?, ?, 'local', 'starter-bank', 1, 0, ?, 'saved', ?, ?)`
  ).run(
    samplePaper2Id,
    'HSC Physics — Practice Test (Rotational Dynamics)',
    boardId,
    hscId,
    'subj_hsc_phy',
    'English',
    JSON.stringify(['ch_subj_hsc_phy_1']),
    9,
    30,
    'Medium',
    JSON.stringify(sampleInstructions),
    JSON.stringify({}),
    'Sample starter practice test for HSC Physics.',
    ts,
    ts
  );

  const p2Questions = [
    {
      section: 'Section A — MCQ & VSA',
      type: 'mcq',
      chNum: 1,
      chTitle: 'Rotational Dynamics',
      marks: 1,
      diff: 'Easy',
      text: 'The moment of inertia of a thin uniform ring of mass M and radius R about an axis passing through its centre and perpendicular to its plane is:',
      options: ['MR²', '½ MR²', '⅖ MR²', '⅔ MR²'],
    },
    {
      section: 'Section A — MCQ & VSA',
      type: 'very_short',
      chNum: 1,
      chTitle: 'Rotational Dynamics',
      marks: 1,
      diff: 'Easy',
      text: 'Define radius of gyration of a rigid body.',
    },
    {
      section: 'Section B — Numerical',
      type: 'numerical',
      chNum: 1,
      chTitle: 'Rotational Dynamics',
      marks: 3,
      diff: 'Medium',
      text: 'A car of mass 1500 kg rounds a curve of radius 250 m at 90 km/h. Calculate the centripetal force acting on it.',
    },
    {
      section: 'Section C — Long Answer',
      type: 'long',
      chNum: 1,
      chTitle: 'Rotational Dynamics',
      marks: 4,
      diff: 'Hard',
      text: 'Derive the expression for the maximum safe speed of a vehicle on a curved banked road (neglecting friction). Draw a neat labelled free-body diagram.',
      diagramPrompt: 'Banked road angle θ, normal reaction N with components, and weight mg.',
    },
  ];

  p2Questions.forEach((q, idx) => {
    insertPQ.run(
      `pq_s2_${idx + 1}`,
      samplePaper2Id,
      idx + 1,
      q.section,
      q.type,
      getChapterId('subj_hsc_phy', q.chNum),
      q.chTitle,
      q.marks,
      q.diff,
      q.text,
      JSON.stringify(q.options || []),
      '[]',
      q.diagramPrompt || '',
      '',
      0,
      '',
      ts
    );
  });

  logActivity('paper_seeded', 'paper', samplePaper1Id, 'Starter sample paper added: SSC Science I — Unit Test (Ch. 1, 3 & 4)');
  logActivity('answer_key_created', 'answer_key', akId, 'Starter answer key linked to SSC Science I Unit Test');
  logActivity('paper_seeded', 'paper', samplePaper2Id, 'Starter sample paper added: HSC Physics — Practice Test (Rotational Dynamics)');
}
