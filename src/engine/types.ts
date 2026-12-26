/** All shared strict types. Section 5 of the design document is the source for the core shapes. */

export type ClassId = 'titan' | 'necromancer' | 'mercenary';
export type AscendancyId =
  | 'earthshaker' | 'warbringer'
  | 'lich' | 'infernalist'
  | 'tactician' | 'witchhunter';

export type Tag =
  | 'Attack' | 'Spell' | 'Melee' | 'Projectile' | 'AoE' | 'Strike' | 'Slam'
  | 'Physical' | 'Fire' | 'Cold' | 'Lightning' | 'Chaos'
  | 'Minion' | 'Curse' | 'Guard' | 'Movement' | 'Sly' | 'Ammo' | 'Spirit';

export type Rarity = 'Normal' | 'Magic' | 'Rare' | 'Unique';
export type DamageType = 'Physical' | 'Fire' | 'Cold' | 'Lightning' | 'Chaos';
export type CurrencyId = 'transmute' | 'augment' | 'regal' | 'chaos' | 'jeweller' | 'vaal';
export type WeaponSet = 1 | 2;

export interface RngStreams {
  seed: string;
  map: number;
  loot: number;
  combat: number;
  event: number;
}
export type RngStreamName = 'map' | 'loot' | 'combat' | 'event';

export type ModifierCondition =
  | 'first_card_turn' | 'target_frozen' | 'target_stunned'
  | 'target_low_hp' | 'target_full_hp' | 'weapon_set_1' | 'weapon_set_2';

export interface Modifier {
  id: string;
  source: string;
  stat: string;
  op: 'flat' | 'increased' | 'more' | 'override';
  value: number;
  requiredTags?: Tag[];
  condition?: ModifierCondition;
}

/* ------------------------------------------------------------------ */
/* Effects & triggers: the data language shared by cards, spirits,     */
/* relics, uniques, passives and ascendancies                          */
/* ------------------------------------------------------------------ */

export type DotId = 'ignite' | 'bleed' | 'poison';
export type LockId = 'stun' | 'freeze' | 'electrocute';
export type AilmentId = LockId | DotId | 'doom';

export type StatusId =
  | 'weak' | 'vulnerable' // turn based debuffs
  | 'might' // +flat damage per hit
  | 'fury' // +% increased damage
  | 'fortify' // +armor
  | 'focus' // +% increased ailment buildup
  | 'thorns' // physical damage back to attackers
  | 'regen' // HP at start of turn
  | 'enfeeble' // deals X% less damage
  | 'staggered' // -1 Energy next turn (slam_aoe bonus stun)
  | 'energized' // +X energy at start of turn
  | 'steadfast'; // guard is retained between turns

export interface StatusInstance {
  id: StatusId;
  value: number;
  /** Remaining turns; -1 = until end of combat. */
  turns: number;
}

export interface DotInstance {
  id: DotId;
  perTurn: number;
  turns: number;
}

export type EffectCondition =
  | 'target_frozen' | 'target_stunned' | 'target_electrocuted' | 'target_low_hp' | 'target_full_hp'
  | 'target_bleeding' | 'target_poisoned' | 'target_ignited' | 'target_vulnerable' | 'target_doomed'
  | 'target_broken' | 'first_card' | 'has_companion' | 'has_guard' | 'has_es' | 'no_ammo' | 'player_low_hp';

export type ScaleKey =
  | 'player_guard' | 'player_es' | 'player_armor' | 'player_missing_hp' | 'cards_played' | 'ammo'
  | 'companion_hp' | 'evasion' | 'target_doom' | 'target_bleed' | 'target_poison' | 'target_ignite'
  | 'exhausted' | 'hand_size';

export interface EffectScale { per: ScaleKey; factor: number }
export type EffectTarget = 'target' | 'all' | 'random' | 'self';

interface EffectBase { to?: EffectTarget; when?: EffectCondition }
export type CardEffect =
  | (EffectBase & { kind: 'damage'; amount: number; type: DamageType; hits?: number; scale?: EffectScale; bonus?: { when: EffectCondition; more: number } })
  | (EffectBase & { kind: 'dot'; dot: DotId; amount: number; turns: number })
  | (EffectBase & { kind: 'consume_dot'; dot: DotId })
  | (EffectBase & { kind: 'doom'; amount: number })
  | (EffectBase & { kind: 'status'; status: StatusId; value: number; turns: number })
  | (EffectBase & { kind: 'buildup'; lock: LockId; amount: number })
  | (EffectBase & { kind: 'armor_break'; amount: number })
  | (EffectBase & { kind: 'guard'; amount: number; scale?: EffectScale })
  | (EffectBase & { kind: 'es'; amount: number; scale?: EffectScale })
  | (EffectBase & { kind: 'heal'; amount: number })
  | (EffectBase & { kind: 'draw'; amount: number })
  | (EffectBase & { kind: 'energy'; amount: number })
  | (EffectBase & { kind: 'ammo'; amount: number })
  | (EffectBase & { kind: 'reload' })
  | (EffectBase & { kind: 'evasion'; amount: number })
  | (EffectBase & { kind: 'flask'; amount: number })
  | (EffectBase & { kind: 'cure' })
  | (EffectBase & { kind: 'self_damage'; amount: number })
  | (EffectBase & { kind: 'aftershock'; pct: number })
  | (EffectBase & { kind: 'companion'; action: 'attack' | 'heal' | 'summon' | 'empower'; amount: number })
  | (EffectBase & { kind: 'add_card'; cardId: string; count: number; pile: 'hand' | 'draw' | 'discard' });

export type TriggerEvent =
  | 'combat_start' | 'turn_start' | 'turn_end' | 'on_kill' | 'on_stun' | 'on_freeze' | 'on_electrocute'
  | 'on_crit' | 'on_card' | 'on_attack' | 'on_spell' | 'on_slam' | 'on_evade' | 'on_reload' | 'on_flask'
  | 'on_hp_loss' | 'on_armor_break' | 'on_shatter' | 'on_combat_win';

export interface Trigger {
  id: string;
  on: TriggerEvent;
  effects: CardEffect[];
  /** Fires only on turns where turn % every === 0 (turn events). */
  every?: number;
  /** Only on this exact turn number. */
  onTurn?: number;
  oncePerTurn?: boolean;
  /** 0..100 */
  chance?: number;
  /** Tags used when resolving this trigger's damage. */
  tags?: Tag[];
}

/* ------------------------------------------------------------------ */
/* Content definitions                                                 */
/* ------------------------------------------------------------------ */

export type CardTier = 'Common' | 'Uncommon' | 'Rare' | 'Neutral' | 'Quest' | 'QuestReward' | 'Status' | 'Curse';
export type CardKeyword = 'Exhaust' | 'Retain' | 'Innate' | 'Unplayable';
export type CardTargeting = 'enemy' | 'all' | 'self' | 'random';
export type QuestObjective = 'shatter' | 'stun' | 'full_es' | 'elite';

export interface QuestDef {
  objective: QuestObjective;
  required: number;
  rewardKind: 'card' | 'relic';
  rewardId: string;
}

export interface CardDef {
  id: string;
  name: string;
  classId: ClassId | 'neutral';
  tier: CardTier;
  /** Copies in the class starter deck. */
  starter?: number;
  archetype: string;
  cost: number;
  ammoCost?: number;
  tags: Tag[];
  targeting: CardTargeting;
  effects: CardEffect[];
  keywords?: CardKeyword[];
  weaponSet?: WeaponSet;
  cooldown?: number;
  baseCrit?: number;
  sockets: 1 | 2;
  /** Self damage if this card is in hand at end of turn. */
  handBurn?: number;
  quest?: QuestDef;
  /** Extra rules text for behaviour the effect list cannot express. */
  note?: string;
  flavor?: string;
}

export type GemColor = 'red' | 'green' | 'blue';

export interface SupportBehavior {
  repeatPct?: number;
  chainPct?: number;
  forkPct?: number;
  aoePct?: number;
  lifetap?: boolean;
  cullNormal?: number;
  cullBoss?: number;
  consumeFreezeMore?: number;
  evasionOnPlay?: number;
  exhaustAfterPlays?: number;
  extraTurns?: number;
  cooldown?: number;
  triggerOnFreeze?: boolean;
  physicalOnly?: boolean;
  companionIntercept?: boolean;
}

export interface SupportDef {
  id: string;
  name: string;
  colors: GemColor[];
  requiredTags: Tag[];
  excludedTags: Tag[];
  modifiers: Modifier[];
  behavior: SupportBehavior;
  costDelta: number;
  spiritCostDelta: number;
  /** Unlocked through an Atlas Archive tier rather than available from run 1. */
  archiveId?: string;
  description: string;
}

export interface CompanionDef {
  id: string;
  name: string;
  hp: number;
  damage: number;
  hits: number;
  damageType: DamageType;
  tags: Tag[];
  respawnTurns: number;
  sprite: string;
}

export interface SpiritDef {
  id: string;
  name: string;
  classId: ClassId;
  spiritCost: number;
  tags: Tag[];
  modifiers: Modifier[];
  triggers: Trigger[];
  companion?: CompanionDef;
  description: string;
}

export interface PassiveNodeDef {
  id: string;
  name: string;
  kind: 'origin' | 'minor' | 'notable' | 'keystone';
  ring: 'origin' | 'inner' | 'mid' | 'outer' | 'rim';
  radius: number;
  angle: number;
  sector: 'STR' | 'DEX' | 'INT' | 'STR/DEX' | 'DEX/INT' | 'INT/STR';
  cluster: string;
  description: string;
  modifiers: Modifier[];
  triggers: Trigger[];
  edges: string[];
  originClass?: ClassId;
}

export interface AscendancyNodeDef {
  id: string;
  name: string;
  cost: 2;
  description: string;
  modifiers: Modifier[];
  triggers: Trigger[];
}
export interface AscendancyDef {
  id: AscendancyId;
  name: string;
  classId: ClassId;
  theme: string;
  nodes: AscendancyNodeDef[];
}

export type WaystoneStat =
  | 'extraFire' | 'extraCold' | 'extraLightning' | 'ailmentThreshold' | 'enemyEsPct' | 'enemyArmor'
  | 'enemyRes' | 'eliteBossGuard' | 'enrage' | 'lessFlaskCharges' | 'lessRest' | 'startAfflicted'
  | 'volatileElites' | 'lessGuard' | 'spiritTax' | 'merchantTax' | 'dodgeTax' | 'extraAffliction';

export interface WaystoneModDef {
  id: string;
  name: string;
  slot: 'prefix' | 'suffix';
  stat: WaystoneStat;
  value: number;
  shardBonus: number;
  description: string;
}

export type AfflictionId = 'mana_siphoned' | 'volatile' | 'shackled' | 'withered' | 'hexed';

export type IntentKind = 'attack' | 'multi_attack' | 'slam_aoe' | 'guard' | 'buff' | 'debuff' | 'afflict_card';
export interface EnemyMove {
  id: string;
  name: string;
  kind: IntentKind;
  damage?: number;
  hits?: number;
  damageType?: DamageType;
  guard?: number;
  /** Guard granted to every enemy. */
  guardAll?: number;
  heal?: number;
  evasion?: number;
  selfStatus?: StatusInstance;
  playerStatus?: StatusInstance;
  playerDot?: DotInstance;
  affliction?: { id: AfflictionId; count: number };
}

export interface EnemyPhase {
  /** Phase is active while HP% is at or below this value. Phases are listed from 100 downwards. */
  belowHpPct: number;
  name: string;
  sequence: string[];
}

export interface SpriteSpec {
  rig: 'humanoid' | 'beast' | 'blob' | 'floating' | 'giant' | 'serpent' | 'construct';
  primary: string;
  secondary: string;
  glow: string;
  weapon: 'none' | 'sword' | 'hammer' | 'axe' | 'staff' | 'claws' | 'bow' | 'orb' | 'scythe';
  scale: number;
  horns?: boolean;
  cape?: boolean;
}

export interface EnemyDef {
  id: string;
  name: string;
  tier: 'standard' | 'elite' | 'boss';
  act: 1 | 2 | 3;
  biome: 'A' | 'B';
  /** Encounter budget weight for standards. */
  size: 1 | 2 | 3;
  hp: [number, number];
  armor: number;
  energyShield?: number;
  resistances: Partial<Record<DamageType, number>>;
  ailmentThreshold: number;
  moves: EnemyMove[];
  phases: EnemyPhase[];
  sprite: SpriteSpec;
}

export interface RareModDef { id: string; name: string; description: string }

export type EquipSlot = 'weapon' | 'armor' | 'amulet' | 'ring' | 'life_flask' | 'utility_flask';
export interface FlaskDef { charges: number; perUse: number; effects: CardEffect[] }
export interface ItemDef {
  id: string;
  name: string;
  slot: EquipSlot;
  unique: boolean;
  classId?: ClassId;
  modifiers: Modifier[];
  triggers: Trigger[];
  flask?: FlaskDef;
  archiveId?: string;
  description: string;
}

export interface AffixDef {
  id: string;
  name: string;
  slot: 'prefix' | 'suffix';
  target: 'card' | 'gear' | 'flask';
  /** Card affixes: the card must have at least one of these tags. */
  anyTags?: Tag[];
  /** Card affixes: only on cards that deal damage. */
  needsDamage?: boolean;
  stat: string;
  op: 'flat' | 'increased' | 'more';
  range: [number, number];
  text: string;
}

export interface RelicDef {
  id: string;
  name: string;
  upside: string;
  downside: string;
  modifiers: Modifier[];
  triggers: Trigger[];
  /** One-off changes applied when picked up. */
  onPickup?: PickupEffect[];
}

export type PickupEffect =
  | { kind: 'gold'; amount: number }
  | { kind: 'hp'; amount: number }
  | { kind: 'hp_pct'; amount: number }
  | { kind: 'max_hp'; amount: number }
  | { kind: 'card'; cardId: string }
  | { kind: 'random_card'; tier: 'Common' | 'Uncommon' | 'Rare' }
  | { kind: 'remove_card'; pool: 'starter' | 'curse' }
  | { kind: 'support' }
  | { kind: 'currency'; orb: CurrencyId; amount: number }
  | { kind: 'random_currency'; amount: number }
  | { kind: 'equipment'; unique: boolean }
  | { kind: 'passive_points'; amount: number }
  | { kind: 'flask_charges'; amount: number }
  | { kind: 'socket_random'; amount: number }
  | { kind: 'transform_starters'; amount: number }
  | { kind: 'relic'; relicId: string }
  | { kind: 'quest'; cardId: string }
  | { kind: 'elite_fight' };

export interface AncientDef {
  id: string;
  name: string;
  act: 1 | 2 | 3;
  epithet: string;
  intro: string;
  blessings: [RelicDef, RelicDef, RelicDef];
}

export interface EventOptionDef {
  label: string;
  upside: string;
  cost: string;
  effects: PickupEffect[];
  /** Outcome is a gamble: pct chance for `effects`, otherwise `elseEffects`. */
  gamble?: { pct: number; elseEffects: PickupEffect[] };
  outcome: string;
  requires?: { gold?: number; hp?: number };
}
export interface EventDef {
  id: string;
  name: string;
  act: 1 | 2 | 3;
  body: string;
  options: EventOptionDef[];
}

export interface ArchiveDef {
  id: string;
  name: string;
  cost: number;
  group: 'biome' | 'pool' | 'satchel' | 'respec';
  requires?: string;
  description: string;
}

/* ------------------------------------------------------------------ */
/* Runtime state                                                       */
/* ------------------------------------------------------------------ */

export interface MetaProfile {
  version: number;
  atlasShards: number;
  highestTierCleared: number; // -1 until Tier 0 is cleared, max 15
  classAscendancyPoints: Record<ClassId, number>; // 0, 2, 4, 6, 8
  unlockedArchiveIds: string[];
  totalRuns: number;
  totalVictories: number;
  bestEndlessWave: number;
  /** Crafted-but-unused Waystones, keyed by tier. Persisted so a reload cannot reroll for free. */
  waystoneDrafts: Record<string, WaystoneDraft>;
}

export interface MetaDelta {
  classId: ClassId;
  shards: number;
  runStarted?: boolean;
  victory?: boolean;
  tierCleared?: number;
  endlessWave?: number;
}

export interface WaystoneConfig {
  tier: number; // 0..15
  modifierIds: string[];
  corrupted: boolean;
  bonusRewardMult: number;
  startingBonus?: 'corrupted_3socket_card' | 'unique_gear';
  exalted?: boolean;
}
export interface WaystoneDraft { config: WaystoneConfig; rerolls: number }

export interface PassiveTreeState {
  unspentPoints: number;
  allocatedShared: string[];
  allocatedSet1: string[]; // max 8 points
  allocatedSet2: string[]; // max 8 points
  freeRespecsRemaining: number;
}

export interface CardAffix {
  id: string;
  name: string;
  slot: 'prefix' | 'suffix';
  value: number;
}

export type VaalOutcome = 'empowered' | 'socket' | 'mutation' | 'brick';
export type CorruptionEffect =
  | 'emp_damage' | 'emp_cost' | 'socket' | 'mut_chaos' | 'mut_retain' | 'mut_sly' | 'brick_damage' | 'brick_exhaust';
export interface Corruption { outcome: VaalOutcome; effect: CorruptionEffect }

export interface CardInstance {
  instanceId: string;
  defId: string;
  rarity: Rarity;
  affixes: CardAffix[];
  maxSockets: number;
  socketedSupportIds: string[];
  corrupted: boolean;
  corruption?: Corruption;
  questProgress?: number;
}

export interface EquipmentItem {
  instanceId: string;
  defId: string;
  name: string;
  slot: EquipSlot;
  rarity: Rarity;
  affixes: CardAffix[];
  corrupted: boolean;
  corruption?: Corruption;
  // Flask-only fields
  charges?: number;
  maxCharges?: number;
  chargesPerUse?: number;
}

export interface CombatCard extends CardInstance {
  afflictions: AfflictionId[];
  cooldown: number;
  playsThisCombat: number;
  triggeredThisTurn: boolean;
  /** Added mid-combat; never written back to the deck. */
  temporary?: boolean;
}

export interface EnemyState {
  id: string;
  defId: string;
  name: string;
  tier: 'standard' | 'elite' | 'boss';
  hp: number;
  maxHp: number;
  guard: number;
  energyShield: number;
  maxEnergyShield: number;
  armor: number;
  resistances: Record<DamageType, number>;
  ailmentThreshold: number;
  damageMult: number;
  evasion: number;
  stunBuildup: number;
  freezeBuildup: number;
  electrocuteBuildup: number;
  locks: Record<LockId, boolean>;
  immunity: Record<LockId, number>;
  statuses: StatusInstance[];
  dots: DotInstance[];
  doom: number;
  rareMods: string[];
  phaseIndex: number;
  moveCursor: number;
  intentId: string;
  /** Once-per-turn guard for Imploding Impacts. */
  implodedThisTurn: boolean;
}

export interface CompanionState {
  spiritId: string;
  name: string;
  hp: number;
  maxHp: number;
  damage: number;
  hits: number;
  damageType: DamageType;
  tags: Tag[];
  bonusDamage: number;
  interceptsHits: boolean;
  respawnTurns: number;
  /** >0 while downed. */
  respawnIn: number;
  sprite: string;
}

export interface PlayerCombat {
  energy: number;
  maxEnergy: number;
  guard: number;
  elementalGuard: number;
  energyShield: number;
  maxEnergyShield: number;
  armor: number;
  resistances: Record<DamageType, number>;
  evasionCharges: number;
  ammo: number;
  maxAmmo: number;
  statuses: StatusInstance[];
  dots: DotInstance[];
}

export interface PendingAftershock { targetId: string; damage: number; damageType: DamageType }

export type EncounterKind = 'normal' | 'elite' | 'boss';
export interface CombatState {
  kind: EncounterKind;
  turn: number;
  activeWeaponSet: WeaponSet;
  player: PlayerCombat;
  companion: CompanionState | null;
  enemies: EnemyState[];
  drawPile: CombatCard[];
  hand: CombatCard[];
  discardPile: CombatCard[];
  exhaustPile: CombatCard[];
  tookUnblockedDamageLastTurn: boolean;
  cardsPlayedThisTurn: number;
  attacksPlayedThisTurn: number;
  spellsPlayedThisTurn: number;
  dodgeUsedThisTurn: boolean;
  dodgeCooldown: number;
  swapUsedThisTurn: boolean;
  aftershocks: PendingAftershock[];
  firedTriggers: string[];
  goldPool: number;
  nextTempId: number;
  outcome: 'ongoing' | 'won' | 'lost';
}

export type NodeType = 'combat' | 'elite' | 'event' | 'campfire' | 'merchant' | 'treasure' | 'boss';
export interface MapNode {
  id: string;
  row: number; // 1..15
  col: number; // 0..6
  type: NodeType;
  next: string[];
}
export interface ActMapGraph {
  nodes: MapNode[];
  currentNodeId: string | null;
  visited: string[];
}

export interface RewardBundle {
  source: 'combat' | 'elite' | 'boss' | 'treasure' | 'waystone';
  gold: number;
  cardChoices: CardInstance[];
  supportChoices: string[];
  currencies: CurrencyId[];
  equipment: EquipmentItem | null;
  /** Treasure only: alternative to the equipment. */
  relicChoices: string[];
  passivePointsGained: number;
  spiritUnlocked?: string;
  questNotices: string[];
}

export interface EventState { eventId: string; resolved: boolean; outcome: string; notes: string[] }

export type MerchantItem = { price: number; sold: boolean } & (
  | { kind: 'card'; card: CardInstance }
  | { kind: 'support'; supportId: string }
  | { kind: 'equipment'; item: EquipmentItem }
  | { kind: 'currency'; orb: CurrencyId }
);
export interface MerchantState { items: MerchantItem[]; removalUsed: boolean }

export interface CampfireState { committed: 'none' | 'craft' | 'done'; respecsLeft: number }

export interface RunState {
  schemaVersion: number;
  phase:
    | 'ancient_intro' | 'map' | 'combat' | 'reward'
    | 'event' | 'campfire' | 'merchant' | 'treasure'
    | 'victory' | 'endless_choice' | 'game_over';
  rng: RngStreams;
  classId: ClassId;
  ascendancyId: AscendancyId | null;
  allocatedAscendancyNodes: string[];
  waystone: WaystoneConfig;
  act: 1 | 2 | 3;
  biomeVariant: 'A' | 'B';
  floor: number;
  endlessWave: number;
  gold: number;
  hp: number;
  maxHp: number;
  baseMaxHp: number;
  baseEs: number;
  maxSpirit: number;
  deck: CardInstance[];
  supportInventory: string[];
  spiritCards: { defId: string; active: boolean; socketedSupportIds: string[] }[];
  equipment: Partial<Record<EquipSlot, EquipmentItem>>;
  currencies: Record<CurrencyId, number>;
  relicIds: string[];
  passiveTree: PassiveTreeState;
  map: ActMapGraph;
  combat: CombatState | null;
  pendingReward: RewardBundle | null;
  activeEvent: EventState | null;
  merchantState: MerchantState | null;
  campfire: CampfireState | null;
  ancientId: string | null;
  seenEventIds: string[];
  cardRemovals: number;
  nextInstanceId: number;
  /** Atlas Archive unlocks frozen at run start so a run is reproducible from its save alone. */
  archiveIds: string[];
  shardsAwarded: number;
  victoryClaimed: boolean;
  stats: {
    elitesSlain: number;
    bossesSlain: number;
    cardsPlayed: number;
    totalDamageDealt: number;
    floorsCleared: number;
  };
}

export type GameAction =
  | { type: 'PICK_ANCIENT_RELIC'; relicId: string }
  | { type: 'MOVE_TO_NODE'; nodeId: string }
  | { type: 'PLAY_CARD'; instanceId: string; targetEnemyId?: string }
  | { type: 'USE_FLASK'; slot: 'life_flask' | 'utility_flask' }
  | { type: 'DODGE_ROLL' }
  | { type: 'SWAP_WEAPON_SET' }
  | { type: 'END_TURN' }
  | { type: 'CLAIM_REWARD'; kind: 'gold' | 'card' | 'support' | 'currency' | 'equipment' | 'relic' | 'skip'; id?: string }
  | { type: 'FINISH_REWARD' }
  | { type: 'SOCKET_SUPPORT'; targetKind: 'card' | 'spirit'; targetId: string; supportId: string }
  | { type: 'UNSOCKET_SUPPORT'; targetKind: 'card' | 'spirit'; targetId: string; socketIndex: number }
  | { type: 'TOGGLE_SPIRIT_CARD'; defId: string }
  | { type: 'APPLY_CURRENCY'; orb: CurrencyId; targetKind: 'card' | 'equipment'; targetId: string }
  | { type: 'ALLOCATE_PASSIVE'; nodeId: string; mode: 'shared' | 'set1' | 'set2' }
  | { type: 'REFUND_PASSIVE'; nodeId: string }
  | { type: 'CAMPFIRE_ACTION'; choice: 'rest' | 'craft_done' | 'advance_quest'; questCardId?: string }
  | { type: 'EVENT_CHOICE'; optionIndex: number }
  | { type: 'LEAVE_EVENT' }
  | { type: 'MERCHANT_BUY'; itemIndex: number }
  | { type: 'MERCHANT_REMOVE_CARD'; cardInstanceId: string }
  | { type: 'LEAVE_MERCHANT' }
  | { type: 'ENTER_ENDLESS_WAVE' }
  | { type: 'CONCLUDE_RUN' };

export type VisualEvent =
  | { type: 'DAMAGE_DEALT'; targetId: string; amount: number; damageType: DamageType; crit: boolean; blocked: number }
  | { type: 'AILMENT_APPLIED'; targetId: string; ailment: AilmentId; triggered: boolean }
  | { type: 'CARD_PLAYED'; cardId: string; tags: Tag[]; targetId?: string }
  | { type: 'COMPANION_ACTION'; damage: number; targetId: string }
  | { type: 'ENEMY_DIED'; enemyId: string; explosionType?: DamageType }
  | { type: 'AFFLICTION_APPLIED'; cardInstanceId: string; afflictionName: string }
  | { type: 'CORRUPTION_RESULT'; outcome: VaalOutcome }
  | { type: 'LOOP_CAP_REACHED' }
  // UI-only additions to the Section 5 union
  | { type: 'ENEMY_ACTION'; enemyId: string; kind: IntentKind; name: string }
  | { type: 'ENEMY_PHASE'; enemyId: string; name: string }
  | { type: 'EVADED'; targetId: string }
  | { type: 'HEALED'; targetId: string; amount: number }
  | { type: 'GUARD_GAINED'; targetId: string; amount: number }
  | { type: 'CARD_DRAWN'; count: number }
  | { type: 'CRAFTED'; orb: CurrencyId }
  | { type: 'QUEST_COMPLETE'; name: string };

export interface StepResult { state: RunState; events: VisualEvent[]; metaDelta?: MetaDelta }
