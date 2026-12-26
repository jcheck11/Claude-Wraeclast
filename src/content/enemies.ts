import type { AfflictionId, DamageType, DotId, EnemyDef, EnemyMove, EnemyPhase, RareModDef, SpriteSpec, StatusId } from '../engine/types';

/* ---- move helpers ---- */
type Extra = Partial<Omit<EnemyMove, 'id' | 'name' | 'kind'>>;
const atk = (id: string, name: string, damage: number, damageType: DamageType = 'Physical', x: Extra = {}): EnemyMove => ({ id, name, kind: 'attack', damage, damageType, ...x });
const multi = (id: string, name: string, damage: number, hits: number, damageType: DamageType = 'Physical', x: Extra = {}): EnemyMove => ({ id, name, kind: 'multi_attack', damage, hits, damageType, ...x });
const slam = (id: string, name: string, damage: number, damageType: DamageType = 'Physical', x: Extra = {}): EnemyMove => ({ id, name, kind: 'slam_aoe', damage, damageType, ...x });
const block = (id: string, name: string, guard: number, x: Extra = {}): EnemyMove => ({ id, name, kind: 'guard', guard, ...x });
const buff = (id: string, name: string, status: StatusId, value: number, turns = -1, x: Extra = {}): EnemyMove => ({ id, name, kind: 'buff', selfStatus: { id: status, value, turns }, ...x });
const debuff = (id: string, name: string, status: StatusId, turns: number, x: Extra = {}): EnemyMove => ({ id, name, kind: 'debuff', playerStatus: { id: status, value: 1, turns }, ...x });
const afflict = (id: string, name: string, affliction: AfflictionId, count = 1, x: Extra = {}): EnemyMove => ({ id, name, kind: 'afflict_card', affliction: { id: affliction, count }, ...x });
const pdot = (id: DotId, perTurn: number, turns: number): Extra => ({ playerDot: { id, perTurn, turns } });
const phase = (belowHpPct: number, name: string, ...sequence: string[]): EnemyPhase => ({ belowHpPct, name, sequence });

const sp = (rig: SpriteSpec['rig'], primary: string, secondary: string, glow: string, weapon: SpriteSpec['weapon'], scale: number, x: Partial<SpriteSpec> = {}): SpriteSpec => ({ rig, primary, secondary, glow, weapon, scale, ...x });

const STANDARD_BASE: EnemyDef[] = [
  // Act 1A - The Ogham Mire
  { id: 'e_mire_leech', name: 'Mire Leech', tier: 'standard', act: 1, biome: 'A', size: 1, hp: [15, 19], armor: 0, resistances: { Chaos: 10 }, ailmentThreshold: 26,
    moves: [atk('bite', 'Latch', 5, 'Physical', pdot('bleed', 1, 2)), atk('gnaw', 'Gnaw', 6)], phases: [phase(100, 'Feeding', 'gnaw', 'bite')], sprite: sp('serpent', '#4a5a3a', '#26301f', '#a8c25a', 'none', 0.75) },
  { id: 'e_bog_shambler', name: 'Bog Shambler', tier: 'standard', act: 1, biome: 'A', size: 2, hp: [28, 33], armor: 2, resistances: { Fire: -20, Cold: 15 }, ailmentThreshold: 38,
    moves: [atk('swipe', 'Sodden Swipe', 8), block('mud', 'Caked Mud', 6, { heal: 3 }), afflict('silt', 'Choking Silt', 'mana_siphoned')], phases: [phase(100, 'Shambling', 'swipe', 'silt', 'swipe', 'mud')], sprite: sp('humanoid', '#4d5238', '#2b2f20', '#8fae5a', 'claws', 0.95) },
  { id: 'e_rotwood_hulk', name: 'Rotwood Hulk', tier: 'standard', act: 1, biome: 'A', size: 3, hp: [44, 50], armor: 5, resistances: { Fire: -30 }, ailmentThreshold: 52,
    moves: [buff('root', 'Take Root', 'might', 2, -1, { guard: 6 }), slam('fall', 'Timberfall', 12), atk('club', 'Root Club', 9)], phases: [phase(100, 'Rooted', 'club', 'root', 'fall')], sprite: sp('giant', '#5a4630', '#33271a', '#9fbf4f', 'none', 1.15, { horns: true }) },
  // Act 1B - The Sunken Ossuary
  { id: 'e_bone_skitterer', name: 'Bone Skitterer', tier: 'standard', act: 1, biome: 'B', size: 1, hp: [14, 18], armor: 1, resistances: { Cold: 20 }, ailmentThreshold: 26,
    moves: [multi('flurry', 'Skitter', 3, 2), atk('pounce', 'Pounce', 6, 'Physical', { evasion: 1 })], phases: [phase(100, 'Skittering', 'flurry', 'pounce')], sprite: sp('beast', '#b8ac8f', '#6d6350', '#9fd3e0', 'claws', 0.75) },
  { id: 'e_crypt_acolyte', name: 'Crypt Acolyte', tier: 'standard', act: 1, biome: 'B', size: 2, hp: [25, 30], armor: 0, energyShield: 6, resistances: { Chaos: 25 }, ailmentThreshold: 36,
    moves: [atk('hex', 'Grave Bolt', 8, 'Chaos'), debuff('wither', 'Wither', 'weak', 2), afflict('chain', 'Funeral Chains', 'shackled')], phases: [phase(100, 'Chanting', 'hex', 'wither', 'hex', 'chain')], sprite: sp('humanoid', '#4b4058', '#241f2e', '#b58cff', 'staff', 0.92, { cape: true }) },
  { id: 'e_marrow_golem', name: 'Marrow Golem', tier: 'standard', act: 1, biome: 'B', size: 3, hp: [42, 48], armor: 7, resistances: { Physical: 0, Lightning: -20 }, ailmentThreshold: 54,
    moves: [atk('fist', 'Femur Fist', 10), block('knit', 'Knit Bone', 9), slam('crush', 'Ribcage Crush', 12)], phases: [phase(100, 'Assembled', 'fist', 'knit', 'crush')], sprite: sp('construct', '#c4b797', '#74694f', '#e0d29a', 'none', 1.15) },
  // Act 2A - Ashen Wastes
  { id: 'e_cinder_jackal', name: 'Cinder Jackal', tier: 'standard', act: 2, biome: 'A', size: 1, hp: [28, 34], armor: 2, resistances: { Fire: 40, Cold: -25 }, ailmentThreshold: 42,
    moves: [atk('bite', 'Ember Bite', 9, 'Fire', pdot('ignite', 2, 2)), multi('rend', 'Rend', 5, 2)], phases: [phase(100, 'Prowling', 'rend', 'bite')], sprite: sp('beast', '#6a3a28', '#35201a', '#ff7a2a', 'claws', 0.85) },
  { id: 'e_ash_zealot', name: 'Ash Zealot', tier: 'standard', act: 2, biome: 'A', size: 2, hp: [46, 54], armor: 4, resistances: { Fire: 30 }, ailmentThreshold: 58,
    moves: [atk('brand', 'Searing Brand', 13, 'Fire'), buff('fervor', 'Fervor', 'might', 3), afflict('cinders', 'Clinging Cinders', 'volatile', 2)], phases: [phase(100, 'Zealous', 'brand', 'cinders', 'brand', 'fervor')], sprite: sp('humanoid', '#74482f', '#35211a', '#ff9a3c', 'sword', 1, { cape: true }) },
  { id: 'e_slag_behemoth', name: 'Slag Behemoth', tier: 'standard', act: 2, biome: 'A', size: 3, hp: [76, 86], armor: 10, resistances: { Fire: 50, Cold: -30 }, ailmentThreshold: 84,
    moves: [atk('maul', 'Molten Maul', 15), block('cool', 'Cooling Crust', 14), slam('erupt', 'Eruption', 19, 'Fire')], phases: [phase(100, 'Smouldering', 'maul', 'cool', 'erupt')], sprite: sp('giant', '#4b3a36', '#251c1a', '#ff5a1f', 'none', 1.25) },
  // Act 2B - Drowned Foundry
  { id: 'e_rust_imp', name: 'Rust Imp', tier: 'standard', act: 2, biome: 'B', size: 1, hp: [26, 32], armor: 3, resistances: { Lightning: -20 }, ailmentThreshold: 40,
    moves: [atk('spanner', 'Loose Spanner', 9, 'Physical', { evasion: 1 }), afflict('corrode', 'Corrode', 'withered')], phases: [phase(100, 'Mischief', 'spanner', 'corrode', 'spanner')], sprite: sp('humanoid', '#8a5532', '#432a1c', '#ffb066', 'hammer', 0.7, { horns: true }) },
  { id: 'e_drowned_smith', name: 'Drowned Smith', tier: 'standard', act: 2, biome: 'B', size: 2, hp: [48, 56], armor: 6, resistances: { Cold: 30, Lightning: -25 }, ailmentThreshold: 60,
    moves: [atk('hammer', 'Tidal Hammer', 14, 'Physical'), debuff('chill', 'Brine Lungs', 'vulnerable', 2), atk('quench', 'Quench', 11, 'Cold')], phases: [phase(100, 'Working', 'quench', 'chill', 'hammer')], sprite: sp('humanoid', '#38545f', '#1c2b32', '#6fd0e0', 'hammer', 1.05) },
  { id: 'e_pressure_engine', name: 'Pressure Engine', tier: 'standard', act: 2, biome: 'B', size: 3, hp: [72, 82], armor: 14, resistances: { Lightning: -30, Chaos: 40 }, ailmentThreshold: 88,
    moves: [block('build', 'Build Pressure', 10, { selfStatus: { id: 'might', value: 3, turns: -1 } }), slam('vent', 'Steam Vent', 17, 'Fire'), multi('piston', 'Pistons', 6, 3)], phases: [phase(100, 'Running', 'piston', 'build', 'vent')], sprite: sp('construct', '#5e6166', '#2e3134', '#ff9c4a', 'none', 1.2) },
  // Act 3A - Vaal Sanctum
  { id: 'e_blood_thrall', name: 'Blood Thrall', tier: 'standard', act: 3, biome: 'A', size: 1, hp: [40, 47], armor: 4, resistances: { Chaos: 20 }, ailmentThreshold: 58,
    moves: [multi('slash', 'Ritual Cuts', 6, 2, 'Physical', pdot('bleed', 2, 2)), atk('lunge', 'Lunge', 13)], phases: [phase(100, 'Enthralled', 'lunge', 'slash')], sprite: sp('humanoid', '#7a3030', '#381616', '#ff5a5a', 'sword', 0.9) },
  { id: 'e_sanctum_priest', name: 'Sanctum Priest', tier: 'standard', act: 3, biome: 'A', size: 2, hp: [64, 74], armor: 3, energyShield: 16, resistances: { Chaos: 35, Lightning: 10 }, ailmentThreshold: 78,
    moves: [atk('lance', 'Blood Lance', 17, 'Chaos'), block('ward', 'Sanguine Ward', 0, { guardAll: 11 }), afflict('hex', 'Vaal Hex', 'hexed', 2)], phases: [phase(100, 'Officiating', 'lance', 'hex', 'lance', 'ward')], sprite: sp('humanoid', '#8a6a2a', '#3e1f1f', '#ffcf5a', 'staff', 1, { cape: true, horns: true }) },
  { id: 'e_vaal_automaton', name: 'Vaal Automaton', tier: 'standard', act: 3, biome: 'A', size: 3, hp: [108, 122], armor: 16, resistances: { Lightning: -20, Chaos: 30, Fire: 15 }, ailmentThreshold: 118,
    moves: [atk('blade', 'Turbine Blade', 21), buff('spin', 'Spin Up', 'might', 4, -1, { guard: 12 }), slam('beam', 'Sunfire Discharge', 26, 'Fire')], phases: [phase(100, 'Activated', 'blade', 'spin', 'beam')], sprite: sp('construct', '#a07f35', '#4a3a1c', '#ff4040', 'none', 1.25) },
  // Act 3B - The Shattered Spire
  { id: 'e_splinter_wisp', name: 'Splinter Wisp', tier: 'standard', act: 3, biome: 'B', size: 1, hp: [34, 41], armor: 0, energyShield: 9, resistances: { Lightning: 40, Physical: 0 }, ailmentThreshold: 54,
    moves: [multi('shards', 'Splinters', 5, 3, 'Lightning'), atk('arc', 'Arc', 12, 'Lightning', { evasion: 1 })], phases: [phase(100, 'Flickering', 'arc', 'shards')], sprite: sp('floating', '#5f7fd0', '#29335f', '#a9d4ff', 'none', 0.75) },
  { id: 'e_rift_knight', name: 'Rift Knight', tier: 'standard', act: 3, biome: 'B', size: 2, hp: [68, 78], armor: 12, resistances: { Cold: 25 }, ailmentThreshold: 84,
    moves: [atk('cleave', 'Rift Cleave', 18, 'Cold'), debuff('sever', 'Sever', 'vulnerable', 2, { guard: 9 }), atk('thrust', 'Void Thrust', 20)], phases: [phase(100, 'Oathbound', 'cleave', 'sever', 'thrust')], sprite: sp('humanoid', '#4d5a78', '#232a3b', '#80c8ff', 'sword', 1.08, { cape: true }) },
  { id: 'e_prism_warden', name: 'Prism Warden', tier: 'standard', act: 3, biome: 'B', size: 3, hp: [100, 114], armor: 10, energyShield: 14, resistances: { Fire: 20, Cold: 20, Lightning: 20, Chaos: -20 }, ailmentThreshold: 116,
    moves: [atk('ray', 'Refracted Ray', 20, 'Lightning'), afflict('refract', 'Refraction', 'mana_siphoned', 2, { guard: 12 }), slam('collapse', 'Prism Collapse', 25, 'Cold')], phases: [phase(100, 'Refracting', 'ray', 'refract', 'collapse')], sprite: sp('floating', '#8a78c8', '#3a3064', '#e0c8ff', 'orb', 1.2) },
];

const ELITE_BASE: EnemyDef[] = [
  { id: 'el_drowned_sentinel', name: 'Drowned Sentinel', tier: 'elite', act: 1, biome: 'A', size: 3, hp: [62, 68], armor: 8, resistances: { Cold: 30, Lightning: -20 }, ailmentThreshold: 72,
    moves: [atk('halberd', 'Waterlogged Halberd', 11), block('stance', 'Sentinel Stance', 10, { selfStatus: { id: 'thorns', value: 2, turns: 2 } }), slam('tide', 'Crashing Tide', 14, 'Cold')], phases: [phase(100, 'Watchful', 'halberd', 'stance', 'tide')], sprite: sp('humanoid', '#3e5e5a', '#1e302e', '#7fe0d0', 'axe', 1.2, { cape: true }) },
  { id: 'el_reed_hag', name: 'Hag of the Reeds', tier: 'elite', act: 1, biome: 'A', size: 3, hp: [54, 60], armor: 0, energyShield: 10, resistances: { Chaos: 40, Fire: -20 }, ailmentThreshold: 64,
    moves: [atk('gob', 'Bile Gob', 9, 'Chaos', pdot('poison', 2, 3)), debuff('curse', 'Reed Curse', 'weak', 2, { affliction: { id: 'hexed', count: 1 } }), multi('claws', 'Thorned Claws', 5, 3)], phases: [phase(100, 'Muttering', 'gob', 'curse', 'claws')], sprite: sp('humanoid', '#5c6b3a', '#2c331d', '#c8f060', 'claws', 1.1, { cape: true, horns: true }) },
  { id: 'el_ossuary_warden', name: 'Ossuary Warden', tier: 'elite', act: 1, biome: 'B', size: 3, hp: [64, 72], armor: 6, resistances: { Chaos: 20 }, ailmentThreshold: 74,
    moves: [atk('scythe', 'Reaping Arc', 12), afflict('toll', 'Toll the Bell', 'shackled', 2, { selfStatus: { id: 'might', value: 2, turns: -1 } }), atk('spike', 'Bone Spike', 10, 'Physical', pdot('bleed', 3, 2))], phases: [phase(100, 'Vigilant', 'scythe', 'toll', 'spike')], sprite: sp('humanoid', '#cabb96', '#4a4337', '#a8e0ff', 'scythe', 1.2, { cape: true }) },
  { id: 'el_pyre_captain', name: 'Pyre Captain', tier: 'elite', act: 2, biome: 'A', size: 3, hp: [104, 114], armor: 10, resistances: { Fire: 50 }, ailmentThreshold: 112,
    moves: [atk('blade', 'Burning Blade', 15, 'Fire', pdot('ignite', 3, 2)), buff('banner', 'Raise the Banner', 'might', 3, -1, { guard: 12 }), multi('salvo', 'Cinder Salvo', 7, 3, 'Fire')], phases: [phase(100, 'Commanding', 'blade', 'banner', 'salvo')], sprite: sp('humanoid', '#8a3f22', '#3c1c12', '#ffae42', 'sword', 1.25, { cape: true, horns: true }) },
  { id: 'el_scorched_colossus', name: 'Scorched Colossus', tier: 'elite', act: 2, biome: 'A', size: 3, hp: [122, 134], armor: 16, resistances: { Fire: 40, Cold: -30 }, ailmentThreshold: 130,
    moves: [block('brace', 'Brace', 16), slam('quake', 'Ashquake', 23), atk('fist', 'Basalt Fist', 17)], phases: [phase(100, 'Lumbering', 'fist', 'brace', 'quake')], sprite: sp('giant', '#584440', '#2a1f1d', '#ff6a2a', 'none', 1.4) },
  { id: 'el_tidewrought_foreman', name: 'Tidewrought Foreman', tier: 'elite', act: 2, biome: 'B', size: 3, hp: [108, 118], armor: 12, resistances: { Cold: 30, Lightning: -25 }, ailmentThreshold: 116,
    moves: [atk('wrench', 'Anchor Swing', 17), afflict('overtime', 'Mandatory Overtime', 'mana_siphoned', 2, { guard: 10 }), atk('scald', 'Scalding Jet', 15, 'Fire', pdot('ignite', 3, 2))], phases: [phase(100, 'Overseeing', 'wrench', 'overtime', 'scald')], sprite: sp('humanoid', '#3f6470', '#1f3138', '#ffbf6a', 'hammer', 1.3) },
  { id: 'el_flayed_oracle', name: 'Flayed Oracle', tier: 'elite', act: 3, biome: 'A', size: 3, hp: [146, 160], armor: 4, energyShield: 30, resistances: { Chaos: 45 }, ailmentThreshold: 150,
    moves: [atk('omen', 'Omen of Blood', 21, 'Chaos', pdot('poison', 3, 3)), debuff('vision', 'Terrible Vision', 'vulnerable', 2, { affliction: { id: 'withered', count: 2 } }), multi('barbs', 'Sinew Barbs', 8, 3)], phases: [phase(100, 'Prophesying', 'omen', 'vision', 'barbs')], sprite: sp('floating', '#a04040', '#4a1a1a', '#ffd070', 'orb', 1.25, { horns: true }) },
  { id: 'el_corrupted_champion', name: 'Corrupted Champion', tier: 'elite', act: 3, biome: 'A', size: 3, hp: [164, 180], armor: 18, resistances: { Physical: 0, Fire: 20, Chaos: 20 }, ailmentThreshold: 168,
    moves: [atk('sunder', 'Sundering Blow', 24), buff('rage', 'Vaal Rage', 'might', 5, -1, { guard: 14 }), slam('verdict', 'Final Verdict', 30)], phases: [phase(100, 'Duelling', 'sunder', 'rage', 'verdict')], sprite: sp('humanoid', '#8a7030', '#4a1818', '#ff3a3a', 'axe', 1.35, { cape: true, horns: true }) },
  { id: 'el_shard_devourer', name: 'Shard Devourer', tier: 'elite', act: 3, biome: 'B', size: 3, hp: [152, 168], armor: 10, resistances: { Cold: 30, Lightning: 30, Fire: -20 }, ailmentThreshold: 156,
    moves: [multi('maw', 'Crystal Maw', 8, 3, 'Cold'), block('absorb', 'Absorb Shards', 15, { heal: 10, selfStatus: { id: 'might', value: 3, turns: -1 } }), atk('burst', 'Prismatic Burst', 23, 'Lightning')], phases: [phase(100, 'Hungering', 'maw', 'absorb', 'burst')], sprite: sp('beast', '#6a6ac0', '#2c2c5a', '#b0f0ff', 'claws', 1.4, { horns: true }) },
];

const BOSS_BASE: EnemyDef[] = [
  { id: 'bo_morrow', name: 'Morrow, the Mire-Bound', tier: 'boss', act: 1, biome: 'A', size: 3, hp: [168, 168], armor: 5, resistances: { Cold: 20, Fire: -10, Chaos: 20 }, ailmentThreshold: 125,
    moves: [atk('lash', 'Root Lash', 11), afflict('sink', 'Sinking Mire', 'mana_siphoned', 2, { guard: 8 }), slam('surge', 'Mire Surge', 17), multi('thorns', 'Thornstorm', 5, 3), buff('bloom', 'Black Bloom', 'might', 2, -1, { heal: 8 }), atk('drown', 'Drown', 14, 'Chaos', pdot('poison', 3, 3))],
    phases: [phase(100, 'The Still Water', 'lash', 'sink', 'surge', 'thorns'), phase(50, 'The Mire Wakes', 'bloom', 'drown', 'thorns', 'surge')], sprite: sp('giant', '#46583a', '#1f2a1a', '#b4e05a', 'staff', 1.6, { horns: true, cape: true }) },
  { id: 'bo_hollow_saint', name: 'Saint of Hollow Bones', tier: 'boss', act: 1, biome: 'B', size: 3, hp: [158, 158], armor: 3, energyShield: 14, resistances: { Chaos: 30, Lightning: -10 }, ailmentThreshold: 122,
    moves: [atk('crook', 'Crook of Judgement', 11), debuff('sermon', 'Hollow Sermon', 'weak', 2, { guard: 8 }), multi('ribs', 'Rib Volley', 4, 4), slam('toll', 'Funeral Toll', 17, 'Chaos'), afflict('penance', 'Penance', 'shackled', 2, { heal: 6 }), atk('reap', 'Last Rites', 16)],
    phases: [phase(100, 'The Liturgy', 'crook', 'sermon', 'ribs', 'toll'), phase(50, 'The Relics Rise', 'penance', 'ribs', 'reap', 'toll')], sprite: sp('humanoid', '#d6c9a6', '#5a4f3c', '#b0d8ff', 'scythe', 1.6, { cape: true, horns: true }) },
  { id: 'bo_ember_tyrant', name: 'Kharvos, Ember Tyrant', tier: 'boss', act: 2, biome: 'A', size: 3, hp: [288, 288], armor: 12, resistances: { Fire: 50, Cold: -15 }, ailmentThreshold: 205,
    moves: [atk('sweep', 'Tyrant Sweep', 17), atk('brand', 'Ember Brand', 15, 'Fire', pdot('ignite', 4, 3)), afflict('cinders', 'Living Cinders', 'volatile', 3, { guard: 14 }), slam('meteor', 'Falling Pyre', 26, 'Fire'), buff('stoke', 'Stoke the Heart', 'might', 4, -1, { guard: 14 }), multi('flurry', 'Molten Flurry', 7, 4, 'Fire')],
    phases: [phase(100, 'The Tyrant Sits', 'sweep', 'brand', 'cinders', 'meteor'), phase(60, 'The Tyrant Stands', 'stoke', 'flurry', 'sweep', 'meteor'), phase(25, 'Heart of the Pyre', 'flurry', 'meteor', 'brand')], sprite: sp('giant', '#7a2f1a', '#33130c', '#ff9b2a', 'sword', 1.75, { horns: true, cape: true }) },
  { id: 'bo_flooded_crucible', name: 'The Flooded Crucible', tier: 'boss', act: 2, biome: 'B', size: 3, hp: [300, 300], armor: 16, resistances: { Cold: 25, Fire: 25, Lightning: -20 }, ailmentThreshold: 212,
    moves: [multi('pistons', 'Twin Pistons', 9, 2), block('seal', 'Seal Valves', 20, { selfStatus: { id: 'might', value: 3, turns: -1 } }), slam('flood', 'Foundry Flood', 24, 'Cold'), atk('jet', 'Slag Jet', 16, 'Fire', pdot('ignite', 4, 2)), afflict('rust', 'Rising Rust', 'withered', 3), multi('overdrive', 'Overdrive', 6, 5)],
    phases: [phase(100, 'Idle Cycle', 'pistons', 'jet', 'seal', 'flood'), phase(60, 'Pressure Critical', 'rust', 'overdrive', 'flood', 'jet'), phase(25, 'Meltdown', 'overdrive', 'flood')], sprite: sp('construct', '#4d6a73', '#22323a', '#ff8c3a', 'none', 1.8) },
  { id: 'bo_blood_sun_queen', name: 'Izhtal, Queen of the Blood Sun', tier: 'boss', act: 3, biome: 'A', size: 3, hp: [440, 440], armor: 14, energyShield: 30, resistances: { Chaos: 35, Fire: 25, Cold: -10 }, ailmentThreshold: 300,
    moves: [atk('spear', 'Spear of Noon', 23), afflict('decree', 'Blood Decree', 'hexed', 3, { guard: 16 }), multi('rays', 'Solar Rays', 8, 4, 'Fire'), slam('eclipse', 'Eclipse', 34, 'Chaos'), buff('sacrifice', 'Royal Sacrifice', 'might', 5, -1, { heal: 16 }), debuff('gaze', "Queen's Gaze", 'vulnerable', 2, { guard: 20 }), atk('execute', 'Temple Execution', 30, 'Physical', pdot('bleed', 4, 3))],
    phases: [phase(100, 'Dawn', 'spear', 'decree', 'rays', 'eclipse'), phase(65, 'Zenith', 'sacrifice', 'gaze', 'execute', 'rays', 'eclipse'), phase(30, 'Red Dusk', 'eclipse', 'rays', 'execute')], sprite: sp('humanoid', '#b0852e', '#5a1616', '#ff4a2a', 'staff', 1.75, { cape: true, horns: true }) },
  { id: 'bo_architect_unmade', name: 'The Architect Unmade', tier: 'boss', act: 3, biome: 'B', size: 3, hp: [424, 424], armor: 10, energyShield: 50, resistances: { Lightning: 30, Cold: 30, Chaos: -10 }, ailmentThreshold: 295,
    moves: [atk('beam', 'Drafting Beam', 22, 'Lightning'), afflict('revise', 'Revision', 'mana_siphoned', 3, { guard: 16 }), multi('shards', 'Falling Masonry', 9, 3), slam('collapse', 'Load-Bearing Collapse', 33, 'Physical'), block('scaffold', 'Impossible Scaffold', 26, { selfStatus: { id: 'might', value: 4, turns: -1 } }), debuff('unmake', 'Unmake', 'weak', 2, { affliction: { id: 'shackled', count: 2 } }), multi('prism', 'Prism Barrage', 7, 5, 'Cold')],
    phases: [phase(100, 'Blueprint', 'beam', 'revise', 'shards', 'collapse'), phase(65, 'Demolition', 'scaffold', 'prism', 'unmake', 'collapse', 'beam'), phase(30, 'Unmade', 'prism', 'collapse', 'shards')], sprite: sp('floating', '#6f7fc4', '#2a2f58', '#d8e8ff', 'orb', 1.8, { cape: true }) },
];

/**
 * Balance dials, set with `npm run sim`. The entries above fix each enemy's identity and its strength relative to its
 * act; these multipliers set the absolute difficulty curve. Ailment Threshold follows HP so lock frequency is unaffected.
 */
const DIALS: Record<EnemyDef['tier'], Record<1 | 2 | 3, { hp: number; damage: number }>> = {
  standard: { 1: { hp: 2.32, damage: 2.06 }, 2: { hp: 2.25, damage: 1.78 }, 3: { hp: 2.9, damage: 2.03 } },
  elite: { 1: { hp: 2.55, damage: 2.17 }, 2: { hp: 2.3, damage: 1.83 }, 3: { hp: 2.9, damage: 2.03 } },
  boss: { 1: { hp: 2.92, damage: 2.31 }, 2: { hp: 2.3, damage: 1.8 }, 3: { hp: 3.25, damage: 2.05 } },
};
const tuned = (e: EnemyDef): EnemyDef => {
  const d = DIALS[e.tier][e.act];
  return {
    ...e,
    hp: [Math.round(e.hp[0] * d.hp), Math.round(e.hp[1] * d.hp)],
    ...(e.energyShield ? { energyShield: Math.round(e.energyShield * d.hp) } : {}),
    ailmentThreshold: Math.round(e.ailmentThreshold * d.hp),
    moves: e.moves.map((m) => ({
      ...m,
      ...(m.damage ? { damage: Math.max(1, Math.round(m.damage * d.damage)) } : {}),
      ...(m.guard ? { guard: Math.round(m.guard * d.hp) } : {}),
      ...(m.guardAll ? { guardAll: Math.round(m.guardAll * d.hp) } : {}),
      ...(m.heal ? { heal: Math.round(m.heal * d.hp) } : {}),
      ...(m.playerDot ? { playerDot: { ...m.playerDot, perTurn: Math.round(m.playerDot.perTurn * d.damage) } } : {}),
    })),
  };
};
export const STANDARD_ENEMIES: EnemyDef[] = STANDARD_BASE.map(tuned);
export const ELITE_ENEMIES: EnemyDef[] = ELITE_BASE.map(tuned);
export const BOSS_ENEMIES: EnemyDef[] = BOSS_BASE.map(tuned);

export const ENEMIES: EnemyDef[] = [...STANDARD_ENEMIES, ...ELITE_ENEMIES, ...BOSS_ENEMIES];

export const RARE_MODS: RareModDef[] = [
  { id: 'rm_hasted', name: 'Hasted', description: 'Acts twice every 3rd turn.' },
  { id: 'rm_mana_siphoner', name: 'Mana Siphoner', description: 'Unblocked hits afflict a card with Mana Siphoned.' },
  { id: 'rm_volatile_core', name: 'Volatile Core', description: 'Explodes for 8 Fire damage on death.' },
  { id: 'rm_armored', name: 'Armored', description: '+12 Armor.' },
  { id: 'rm_frostweaver', name: 'Frostweaver', description: 'Deals 25% of damage as extra Cold. +30% Cold Resistance.' },
  { id: 'rm_soul_eater', name: 'Soul Eater', description: 'Gains +1 damage every turn and +3 when an ally dies.' },
  { id: 'rm_vampiric', name: 'Vampiric', description: 'Heals for 50% of the damage it deals to your HP.' },
  { id: 'rm_hexer', name: 'Hexer', description: 'You start combat Weak for 2 turns.' },
];

export const BIOMES: Record<'1A' | '1B' | '2A' | '2B' | '3A' | '3B', { name: string; tagline: string; sky: string; ground: string; accent: string }> = {
  '1A': { name: 'The Ogham Mire', tagline: 'Standing stones lean out of black water.', sky: '#18201a', ground: '#0d120e', accent: '#8fae5a' },
  '1B': { name: 'The Sunken Ossuary', tagline: 'The dead were stacked here, then the tide came.', sky: '#1b1a22', ground: '#0e0d13', accent: '#9fc7e0' },
  '2A': { name: 'Ashen Wastes', tagline: 'The horizon has been burning for a century.', sky: '#2a1710', ground: '#140b08', accent: '#ff8a3c' },
  '2B': { name: 'Drowned Foundry', tagline: 'Furnaces still roar beneath the waterline.', sky: '#14222a', ground: '#0a1216', accent: '#f0a050' },
  '3A': { name: 'Vaal Sanctum', tagline: 'Gold, blood, and a sun that will not set.', sky: '#2b1512', ground: '#150a09', accent: '#e0b040' },
  '3B': { name: 'The Shattered Spire', tagline: 'The staircase goes on without the tower.', sky: '#171a30', ground: '#0b0c18', accent: '#a9c4ff' },
};
