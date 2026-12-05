import * as THREE from 'three';

export type ToolMode = 'nail' | 'hook';
export type CashewColorType = 'yellow' | 'red';
export type ZoneId = 'courtyard' | 'dongar';
export type ContainerTier = 'none' | 'paintBucket' | 'wovenTopli' | 'jumboTopli';
export type BucketTier = 'paint' | 'woven' | 'jumbo';
export type BucketPlacementState = 'carried' | 'placed';
export type GraphicsQuality = 'high' | 'balanced' | 'low';

export interface CashewItem {
  colorType: CashewColorType;
  isHeirloom: boolean;
}

export type UpgradeId =
  | 'paint_bucket'
  | 'bamboo_nail'
  | 'long_nail'
  | 'woven_topli'
  | 'konkan_chappals'
  | 'spring_flick'
  | 'branch_hook'
  | 'drying_mat'
  | 'multi_prong'
  | 'jumbo_topli'
  | 'dongar_boots'
  | 'leaf_sweeper'
  | 'catch_bunds'
  | 'rope_pulley'
  | 'niro_press'
  | 'drum_roaster';

export interface UpgradeDef {
  id: UpgradeId;
  name: string;
  cost: number;
  description: string;
  requires?: UpgradeId;
  section?: 'courtyard' | 'dongar';
}

export const UPGRADES: UpgradeDef[] = [
  {
    id: 'paint_bucket',
    name: 'Paint Bucket',
    cost: 110,
    description: 'Carry 15 cashews & place under trees with [G] (4.5m toss radius).'
  },
  {
    id: 'konkan_chappals',
    name: 'Sturdy Konkan Chappals',
    cost: 160,
    description: 'Increases walk speed across the laterite orchard by +35%.'
  },
  {
    id: 'bamboo_nail',
    name: 'Bamboo Pole + 3" Nail',
    cost: 220,
    description: 'Stand tall to skewer 3 cashews per jab and flick them into your bucket.',
    requires: 'paint_bucket'
  },
  {
    id: 'woven_topli',
    name: 'Woven Bamboo Topli',
    cost: 260,
    description: 'Carry 60 cashews with a wider 6.5m toss radius.',
    requires: 'paint_bucket'
  },
  {
    id: 'long_nail',
    name: 'Long Kebab Nail',
    cost: 280,
    description: 'Increases nail skewer capacity 3 → 6 and adds +0.6m reach.',
    requires: 'bamboo_nail'
  },
  {
    id: 'spring_flick',
    name: 'Spring-Flick Trigger',
    cost: 360,
    description: 'Auto-flicks full stacks straight into carried or distant bucket (+25% jab speed).',
    requires: 'bamboo_nail'
  },
  {
    id: 'branch_hook',
    name: 'Branch-Shaker Iron Hook',
    cost: 420,
    description: 'Press [Q] to flip pole and shake tree branches, raining 8–12 ripe cashews.',
    requires: 'bamboo_nail'
  },
  {
    id: 'drying_mat',
    name: 'Sun-Drying Angan Mat',
    cost: 480,
    description: 'Dry nuts on the courtyard mat (25s) for 2.25× value (₹180/kg).'
  },
  {
    id: 'jumbo_topli',
    name: 'Jumbo Cane Topli',
    cost: 650,
    description: 'Carry 150 cashews with an 8.0m toss radius for sweeping orchard rows.',
    requires: 'woven_topli'
  },
  {
    id: 'multi_prong',
    name: 'Multi-Prong Fork Tip',
    cost: 750,
    description: 'Increases nail capacity to 10 + mild bonda magnet assist.',
    requires: 'long_nail'
  },
  {
    id: 'dongar_boots',
    name: 'Grip Dongar Boots',
    cost: 450,
    description: 'Cleated hillside traction eliminates uphill climbing drag on steep laterite slopes.',
    section: 'dongar'
  },
  {
    id: 'leaf_sweeper',
    name: 'Bamboo Leaf-Sweeper',
    cost: 650,
    description: 'Sweeps thick dry-leaf mounds in one stroke, uncovering buried Wild Kaju clusters and Wild Kokum.',
    section: 'dongar'
  },
  {
    id: 'catch_bunds',
    name: 'Woven Bamboo Catch-Bunds',
    cost: 900,
    description: 'Places low bamboo barriers across hillside gullies to catch rolling cashews in neat piles.',
    section: 'dongar'
  },
  {
    id: 'rope_pulley',
    name: 'Hillside Rope-Pulley Chute',
    cost: 1650,
    description: 'Strings a gravity cable from the upper ridge to the base crate—dump your topli and zip harvests downhill.',
    section: 'dongar'
  },
  {
    id: 'niro_press',
    name: 'Niro Hand Juice Press',
    cost: 1100,
    description: 'Presses ripe cashews at the kopi into chilled Niro bottles (2.1× wet value in 15s).',
    section: 'dongar'
  },
  {
    id: 'drum_roaster',
    name: 'Iron Drum Roaster',
    cost: 2200,
    description: 'Roasts sun-dried cashews over a hearth drum into premium Roasted Kaju (4× base value in 18s).',
    requires: 'drying_mat',
    section: 'dongar'
  }
];

export const DAY_DURATION_SECONDS = 180; // 3-minute day cycle
export const DRY_DURATION_SECONDS = 25;
export const NIRO_PRESS_DURATION_SECONDS = 15;
export const ROASTER_DURATION_SECONDS = 18;
export const CASHEWS_PER_KG = 10;
export const CASHEWS_PER_NIRO_BOTTLE = 5;
export const WET_PRICE_PER_KG = 80;
export const DRIED_PRICE_PER_KG = 180;
export const WILD_WET_PRICE_PER_KG = 160;
export const WILD_DRIED_PRICE_PER_KG = 360;
export const NIRO_VALUE_MULTIPLIER = 2.1;
export const ROASTED_PRICE_PER_KG = WET_PRICE_PER_KG * 4;
export const WILD_ROASTED_PRICE_PER_KG = WILD_WET_PRICE_PER_KG * 4;
export const WILD_KOKUM_VALUE = 35;
export const DEMO_GOAL_RUPEES = 1500;
export const DONGAR_GOAL_RUPEES = 6500;

export type PulleyTransitState = 'idle' | 'loading' | 'descending' | 'returning';
export type MandiBonusId = 'niro_demand' | 'roasted_festival' | 'dried_export' | 'windy_night';

export interface MandiBonusDef {
  id: MandiBonusId;
  shortTitle: string;
  chalkboardLine: string;
  hudHint: string;
}

export const MANDI_BONUSES: Record<MandiBonusId, MandiBonusDef> = {
  niro_demand: {
    id: 'niro_demand',
    shortTitle: '+30% Niro Juice Demand',
    chalkboardLine: '+30% Niro Juice Rate',
    hudHint: 'Mandi: +30% Niro Juice'
  },
  roasted_festival: {
    id: 'roasted_festival',
    shortTitle: '+25% Festival Roasted Kaju',
    chalkboardLine: '+25% Festival Roasted Kaju',
    hudHint: 'Mandi: +25% Roasted Kaju'
  },
  dried_export: {
    id: 'dried_export',
    shortTitle: '+25% Sun-Dried Trader Rate',
    chalkboardLine: '+25% Sun-Dried Trader Rate',
    hudHint: 'Mandi: +25% Sun-Dried'
  },
  windy_night: {
    id: 'windy_night',
    shortTitle: 'Windy Night: Extra Wild Bondas',
    chalkboardLine: 'Windy Night: +Wild Kaju & Mounds',
    hudHint: 'Mandi: Windy Night (+Wild)'
  }
};

const MANDI_BONUS_IDS: MandiBonusId[] = [
  'niro_demand',
  'roasted_festival',
  'dried_export',
  'windy_night'
];

const SAVE_STORAGE_KEY = 'konkan_kaju_save_v1';
const QUALITY_STORAGE_KEY = 'sawant_baug_quality';

interface SavedData {
  day: number;
  balance: number;
  unlocked: UpgradeId[];
  totalCashewsSkewered: number;
  totalRupeesEarned: number;
  bestSkewerStreak: number;
  upperTerraceUnlocked: boolean;
  endlessMode: boolean;
  tutorialCompleted: boolean;
  tutorialStep: number;
  isMuted?: boolean;
  activeZone?: ZoneId;
  crateWetCount?: number;
  crateWildWetCount?: number;
  matDryingCount?: number;
  matWildDryingCount?: number;
  matDryElapsed?: number;
  matDriedCount?: number;
  matWildDriedCount?: number;
  dongar_boots?: boolean;
  leaf_sweeper?: boolean;
  catch_bunds?: boolean;
  rope_pulley?: boolean;
  niro_press?: boolean;
  drum_roaster?: boolean;
  dongarCompleted?: boolean;
  dailyMandiBonus?: MandiBonusId | null;
  pulleyCargoTotal?: number;
  pulleyCargoWild?: number;
  niroPressingStandard?: number;
  niroPressingWild?: number;
  niroPressElapsed?: number;
  niroReadyStandard?: number;
  niroReadyWild?: number;
  niroStoredStandard?: number;
  niroStoredWild?: number;
  roasterActiveStandard?: number;
  roasterActiveWild?: number;
  roasterElapsed?: number;
  roasterReadyStandard?: number;
  roasterReadyWild?: number;
  roastedStoredStandard?: number;
  roastedStoredWild?: number;
  sweptLeafMoundIndices?: number[];
}

export interface SkeweredCashew {
  colorType: CashewColorType;
  isHeirloom: boolean;
}

export interface DaySaleSummary {
  day: number;
  wetCount: number;
  driedCount: number;
  unfinishedMatCount: number;
  unfinishedNiroCount: number;
  unfinishedRoasterCount: number;
  wetKg: number;
  driedKg: number;
  wetEarnings: number;
  driedEarnings: number;
  wildWetCount: number;
  wildDriedCount: number;
  wildUnfinishedMatCount: number;
  wildUnfinishedNiroCount: number;
  wildUnfinishedRoasterCount: number;
  wildWetKg: number;
  wildDriedKg: number;
  wildWetEarnings: number;
  wildDriedEarnings: number;
  niroStdCount: number;
  niroWildCount: number;
  niroStdKg: number;
  niroWildKg: number;
  niroStdEarnings: number;
  niroWildEarnings: number;
  roastedStdCount: number;
  roastedWildCount: number;
  roastedStdKg: number;
  roastedWildKg: number;
  roastedStdEarnings: number;
  roastedWildEarnings: number;
  mandiBonusId: MandiBonusId | null;
  totalKg: number;
  totalEarnings: number;
  unStoredCount: number;
  isNightfall: boolean;
}

export class GameState {
  public activeZone: ZoneId = 'courtyard';
  public day = 1;
  public dayTime = 0; // 0..DAY_DURATION_SECONDS
  public balance = 0;

  public bucketCount = 0;
  public bucketCashews: CashewItem[] = [];
  public pendingBucketCount = 0;
  public bucketState: BucketPlacementState = 'carried';
  public placedBucketPos = new THREE.Vector3(0, 0, 0);
  public crateWetCount = 0;
  public crateWildWetCount = 0;

  public matDryingCount = 0;
  public matWildDryingCount = 0;
  public matDryElapsed = 0;
  public matDriedCount = 0;
  public matWildDriedCount = 0;

  public skewered: SkeweredCashew[] = [];
  public isNailClogged = false;
  public toolMode: ToolMode = 'nail';
  public isCrouching = false;
  public isMuted = false;

  public isNightfall = false;
  public sunsetPromptShown = false;
  public unlocked = new Set<UpgradeId>();

  // Level 2 Dongar Slope upgrades
  public dongar_boots = false;
  public leaf_sweeper = false;
  public catch_bunds = false;
  public rope_pulley = false;
  public niro_press = false;
  public drum_roaster = false;

  // Sprint 2C Processing & Daily Mandi State
  public niroPressingStandard = 0;
  public niroPressingWild = 0;
  public niroPressElapsed = 0;
  public niroReadyStandard = 0;
  public niroReadyWild = 0;
  public niroStoredStandard = 0;
  public niroStoredWild = 0;

  public roasterActiveStandard = 0;
  public roasterActiveWild = 0;
  public roasterElapsed = 0;
  public roasterReadyStandard = 0;
  public roasterReadyWild = 0;
  public roastedStoredStandard = 0;
  public roastedStoredWild = 0;

  public dailyMandiBonus: MandiBonusId | null = null;
  public dongarCompleted = false;
  public sweptLeafMoundIndices: number[] = [];

  // Hillside Rope-Pulley Chute transit state
  public pulleyState: PulleyTransitState = 'idle';
  public pulleyProgress = 0;
  public pulleyCargoTotal = 0;
  public pulleyCargoWild = 0;
  public pulleyCargoItems: CashewItem[] = [];

  // Demo Goal & Run Stats
  public totalCashewsSkewered = 0;
  public totalRupeesEarned = 0;
  public bestSkewerStreak = 0;
  public currentSkewerStreak = 0;
  public upperTerraceUnlocked = false;
  public endlessMode = false;

  // Interactive Tutorial State (0..5 active steps, 6 = done)
  public tutorialStep = 0;
  public tutorialPickedCount = 0;
  public tutorialCompleted = false;
  public hasSavedGame = false;
  public graphicsQuality: GraphicsQuality = 'balanced';

  constructor() {
    this.loadQuality();
    this.load();
  }

  public loadQuality(): void {
    try {
      const q = window.localStorage.getItem(QUALITY_STORAGE_KEY);
      if (q === 'high' || q === 'balanced' || q === 'low') {
        this.graphicsQuality = q;
      }
    } catch {
      // Ignore storage errors
    }
  }

  public cycleGraphicsQuality(): GraphicsQuality {
    const next: GraphicsQuality =
      this.graphicsQuality === 'balanced'
        ? 'high'
        : this.graphicsQuality === 'high'
          ? 'low'
          : 'balanced';
    this.graphicsQuality = next;
    try {
      window.localStorage.setItem(QUALITY_STORAGE_KEY, next);
    } catch {
      // Ignore storage errors
    }
    return next;
  }

  public hasUpgrade(id: UpgradeId): boolean {
    return this.unlocked.has(id);
  }

  public get containerTier(): ContainerTier {
    if (this.unlocked.has('jumbo_topli')) return 'jumboTopli';
    if (this.unlocked.has('woven_topli')) return 'wovenTopli';
    if (this.unlocked.has('paint_bucket')) return 'paintBucket';
    return 'none';
  }

  public get hasBucket(): boolean {
    return this.containerTier !== 'none';
  }

  public get carriedCashews(): number {
    return this.bucketCount;
  }

  public get hasBambooStick(): boolean {
    return this.unlocked.has('bamboo_nail');
  }

  public get nailCapacity(): number {
    if (this.unlocked.has('multi_prong')) return 10;
    if (this.unlocked.has('long_nail')) return 6;
    if (this.unlocked.has('bamboo_nail')) return 3;
    return 0;
  }

  public get reachDistance(): number {
    if (!this.hasBambooStick) return 2.2;
    return this.unlocked.has('long_nail') ? 4.0 : 3.4;
  }

  public get carryCapacity(): number {
    switch (this.containerTier) {
      case 'jumboTopli':
        return 150;
      case 'wovenTopli':
        return 60;
      case 'paintBucket':
        return 15;
      case 'none':
        return 5;
    }
  }

  public get bucketTier(): BucketTier {
    if (this.unlocked.has('jumbo_topli')) return 'jumbo';
    if (this.unlocked.has('woven_topli')) return 'woven';
    return 'paint';
  }

  public get bucketName(): string {
    switch (this.containerTier) {
      case 'jumboTopli':
        return 'Jumbo Cane Topli';
      case 'wovenTopli':
        return 'Woven Bamboo Topli';
      case 'paintBucket':
        return 'Paint Bucket';
      case 'none':
        return 'Bare Hands';
    }
  }

  public get bucketTossRadius(): number {
    switch (this.containerTier) {
      case 'jumboTopli':
        return 8.0;
      case 'wovenTopli':
        return 6.5;
      case 'paintBucket':
        return 4.5;
      case 'none':
        return 0;
    }
  }

  public getEffectiveFlickRadius(): number {
    return this.hasAutoFlick ? 16.0 : this.bucketTossRadius + 1.5;
  }

  public get walkSpeedMultiplier(): number {
    return this.unlocked.has('konkan_chappals') ? 1.35 : 1.0;
  }

  public get hasAutoFlick(): boolean {
    return this.unlocked.has('spring_flick');
  }

  public get jabSpeedMultiplier(): number {
    return this.unlocked.has('spring_flick') ? 1.25 : 1.0;
  }

  public get hasBranchHook(): boolean {
    return this.unlocked.has('branch_hook');
  }

  public get hasDryingMat(): boolean {
    return this.unlocked.has('drying_mat');
  }

  public get hasMagnetAssist(): boolean {
    return this.unlocked.has('multi_prong');
  }

  public get hasDongarBoots(): boolean {
    return this.dongar_boots;
  }

  public get hasLeafSweeper(): boolean {
    return this.leaf_sweeper;
  }

  public get hasCatchBunds(): boolean {
    return this.catch_bunds;
  }

  public get hasRopePulley(): boolean {
    return this.rope_pulley;
  }

  public get hasNiroPress(): boolean {
    return this.niro_press;
  }

  public get hasDrumRoaster(): boolean {
    return this.drum_roaster;
  }

  public get niroActiveCount(): number {
    return this.niroPressingStandard + this.niroPressingWild;
  }

  public get niroReadyCount(): number {
    return this.niroReadyStandard + this.niroReadyWild;
  }

  public get niroStoredCount(): number {
    return this.niroStoredStandard + this.niroStoredWild;
  }

  public get niroPressRemainingSeconds(): number {
    if (this.niroActiveCount <= 0) return 0;
    return Math.max(0, Math.ceil(NIRO_PRESS_DURATION_SECONDS - this.niroPressElapsed));
  }

  public get roasterActiveCount(): number {
    return this.roasterActiveStandard + this.roasterActiveWild;
  }

  public get roasterReadyCount(): number {
    return this.roasterReadyStandard + this.roasterReadyWild;
  }

  public get roastedStoredCount(): number {
    return this.roastedStoredStandard + this.roastedStoredWild;
  }

  public get roasterRemainingSeconds(): number {
    if (this.roasterActiveCount <= 0) return 0;
    return Math.max(0, Math.ceil(ROASTER_DURATION_SECONDS - this.roasterElapsed));
  }

  public get dayProgress(): number {
    return Math.min(1, Math.max(0, this.dayTime / DAY_DURATION_SECONDS));
  }

  public get timeOfDayLabel(): string {
    if (this.isNightfall) return 'Nightfall';
    const p = this.dayProgress;
    if (p < 0.34) return 'Morning';
    if (p < 0.72) return 'Afternoon';
    return 'Sunset';
  }

  public get sellableCashewsCount(): number {
    return (
      this.crateWetCount +
      this.matDryingCount +
      this.matDriedCount +
      this.niroActiveCount +
      this.niroReadyCount +
      this.niroStoredCount +
      this.roasterActiveCount +
      this.roasterReadyCount +
      this.roastedStoredCount
    );
  }

  public get unStoredCashewsCount(): number {
    return this.bucketCount + this.pendingBucketCount + this.skewered.length;
  }

  public get canAcceptInBucket(): boolean {
    return this.bucketCount + this.pendingBucketCount + this.skewered.length < this.carryCapacity;
  }

  public get remainingBucketSpace(): number {
    return Math.max(0, this.carryCapacity - this.bucketCount - this.pendingBucketCount);
  }

  public get matDryProgress(): number {
    if (this.matDryingCount <= 0) return 0;
    return Math.min(1, this.matDryElapsed / DRY_DURATION_SECONDS);
  }

  public get matDryRemainingSeconds(): number {
    if (this.matDryingCount <= 0) return 0;
    return Math.max(0, Math.ceil(DRY_DURATION_SECONDS - this.matDryElapsed));
  }

  public recordSkewer(): void {
    this.totalCashewsSkewered += 1;
    this.currentSkewerStreak += 1;
    if (this.currentSkewerStreak > this.bestSkewerStreak) {
      this.bestSkewerStreak = this.currentSkewerStreak;
    }
  }

  public resetSkewerStreak(): void {
    this.currentSkewerStreak = 0;
  }

  /**
   * Advances tutorial step 0 when picking 5 fallen cashews by hand.
   * Returns true if step 0 just completed.
   */
  public recordBarePick(): boolean {
    if (this.tutorialCompleted || this.tutorialStep !== 0) return false;
    this.tutorialPickedCount = Math.min(5, this.tutorialPickedCount + 1);
    if (this.tutorialPickedCount >= 5) {
      this.tutorialStep = this.crateWetCount >= 15 ? 2 : 1;
      this.save();
      return true;
    }
    return false;
  }

  /**
   * Completes final tutorial step (step 5) when player flicks skewered cashews.
   * Returns true if tutorial just finished.
   */
  public recordSkewerFlick(): boolean {
    if (this.tutorialCompleted || this.tutorialStep !== 5) return false;
    this.tutorialStep = 6;
    this.tutorialCompleted = true;
    this.save();
    return true;
  }

  public skipTutorial(): void {
    this.tutorialStep = 6;
    this.tutorialCompleted = true;
    this.save();
  }

  public canBuyUpgrade(def: UpgradeDef): boolean {
    if (this.unlocked.has(def.id)) return false;
    if (def.requires && !this.unlocked.has(def.requires)) return false;
    return this.balance >= def.cost;
  }

  public buyUpgrade(def: UpgradeDef): boolean {
    if (!this.canBuyUpgrade(def)) return false;
    this.balance -= def.cost;
    this.unlocked.add(def.id);
    if (def.id === 'paint_bucket') {
      // Keep any 1–5 cashews currently held in bare hands and transfer them into the Paint Bucket
      this.bucketState = 'carried';
      if (!this.tutorialCompleted && this.tutorialStep <= 3) {
        this.tutorialStep = this.hasBambooStick ? 5 : 4;
      }
    } else if (!this.tutorialCompleted && def.id === 'bamboo_nail' && this.tutorialStep <= 4) {
      this.tutorialStep = 5;
    } else if (def.id === 'dongar_boots') {
      this.dongar_boots = true;
    } else if (def.id === 'leaf_sweeper') {
      this.leaf_sweeper = true;
    } else if (def.id === 'catch_bunds') {
      this.catch_bunds = true;
    } else if (def.id === 'rope_pulley') {
      this.rope_pulley = true;
    } else if (def.id === 'niro_press') {
      this.niro_press = true;
    } else if (def.id === 'drum_roaster') {
      this.drum_roaster = true;
    }
    this.save();
    return true;
  }

  /**
   * Advances daylight, sun-drying, Niro pressing, and Drum roasting timers.
   */
  public tick(dt: number): {
    dryCompletedCount: number;
    niroCompletedCount: number;
    roasterCompletedCount: number;
    sunsetJustReached: boolean;
  } {
    let dryCompletedCount = 0;
    let niroCompletedCount = 0;
    let roasterCompletedCount = 0;
    let sunsetJustReached = false;

    if (this.dayTime < DAY_DURATION_SECONDS) {
      this.dayTime = Math.min(DAY_DURATION_SECONDS, this.dayTime + dt);
      if (this.dayTime >= DAY_DURATION_SECONDS && !this.isNightfall) {
        this.isNightfall = true;
        this.sunsetPromptShown = true;
        sunsetJustReached = true;
      }
    }

    if (!this.isNightfall && this.matDryingCount > 0) {
      this.matDryElapsed += dt;
      if (this.matDryElapsed >= DRY_DURATION_SECONDS) {
        dryCompletedCount = this.matDryingCount;
        this.matDriedCount += this.matDryingCount;
        this.matWildDriedCount += this.matWildDryingCount;
        this.matDryingCount = 0;
        this.matWildDryingCount = 0;
        this.matDryElapsed = 0;
      }
    }

    if (!this.isNightfall && this.niroActiveCount > 0) {
      this.niroPressElapsed += dt;
      if (this.niroPressElapsed >= NIRO_PRESS_DURATION_SECONDS) {
        niroCompletedCount = this.niroActiveCount;
        this.niroReadyStandard += this.niroPressingStandard;
        this.niroReadyWild += this.niroPressingWild;
        this.niroPressingStandard = 0;
        this.niroPressingWild = 0;
        this.niroPressElapsed = 0;
      }
    }

    if (!this.isNightfall && this.roasterActiveCount > 0) {
      this.roasterElapsed += dt;
      if (this.roasterElapsed >= ROASTER_DURATION_SECONDS) {
        roasterCompletedCount = this.roasterActiveCount;
        this.roasterReadyStandard += this.roasterActiveStandard;
        this.roasterReadyWild += this.roasterActiveWild;
        this.roasterActiveStandard = 0;
        this.roasterActiveWild = 0;
        this.roasterElapsed = 0;
      }
    }

    if (dryCompletedCount > 0 || niroCompletedCount > 0 || roasterCompletedCount > 0) {
      this.save();
    }

    return { dryCompletedCount, niroCompletedCount, roasterCompletedCount, sunsetJustReached };
  }

  /**
   * Reserves capacity for cashews currently flying toward the bucket.
   */
  public popSkeweredForFlight(): CashewItem[] {
    if (this.skewered.length === 0) return [];
    const space = this.remainingBucketSpace;
    if (space <= 0) return [];
    const moved = Math.min(space, this.skewered.length);
    const popped = this.skewered.splice(0, moved).map((s) => ({
      colorType: s.colorType,
      isHeirloom: s.isHeirloom
    }));
    this.pendingBucketCount += popped.length;
    return popped;
  }

  /**
   * Reserves 1 slot for a bare-hand cashew flying into the bucket.
   */
  public reserveSingleBucketSlot(): boolean {
    if (this.remainingBucketSpace <= 0) return false;
    this.pendingBucketCount += 1;
    return true;
  }

  /**
   * Commits a reserved flying cashew into the physical bucket pile on impact.
   */
  public commitCashewToBucket(
    colorType: CashewColorType,
    fromPending = true,
    isHeirloom = false
  ): boolean {
    if (fromPending && this.pendingBucketCount > 0) {
      this.pendingBucketCount -= 1;
    }
    if (this.bucketCount >= this.carryCapacity) return false;
    this.bucketCount += 1;
    this.bucketCashews.push({ colorType, isHeirloom });
    return true;
  }

  /**
   * Flicks skewered cashews into the player's carry bucket/topli.
   * Returns the number of cashews transferred.
   */
  public flickSkeweredToBucket(): number {
    if (this.skewered.length === 0) return 0;
    const space = this.remainingBucketSpace;
    if (space <= 0) return 0;
    const moved = Math.min(space, this.skewered.length);
    const popped = this.skewered.splice(0, moved);
    for (const item of popped) {
      this.bucketCashews.push({ colorType: item.colorType, isHeirloom: item.isHeirloom });
    }
    this.bucketCount += moved;
    return moved;
  }

  /**
   * Dumps bucket into Verandah / Field Crate. Returns count dumped.
   */
  public dumpToCrate(): number {
    if (this.skewered.length > 0) {
      const moved = Math.min(this.skewered.length, Math.max(0, this.carryCapacity - this.bucketCount));
      const popped = this.skewered.splice(0, moved);
      for (const item of popped) {
        this.bucketCashews.push({ colorType: item.colorType, isHeirloom: item.isHeirloom });
      }
      this.bucketCount += moved;
    }
    if (this.bucketCount <= 0) return 0;
    const amount = this.bucketCount;
    let wildAmount = 0;
    for (const item of this.bucketCashews) {
      if (item.isHeirloom) wildAmount++;
    }
    this.crateWetCount += amount;
    this.crateWildWetCount += wildAmount;
    this.bucketCount = 0;
    this.bucketCashews = [];
    this.pendingBucketCount = 0;
    if (!this.tutorialCompleted && this.tutorialStep <= 1 && this.crateWetCount >= 15) {
      this.tutorialStep = 2;
    }
    this.save();
    return amount;
  }

  /**
   * Dumps bucket onto the Sun-Drying Mat. Returns count dumped.
   */
  public dumpToMat(): number {
    if (!this.hasDryingMat || this.isNightfall) return 0;
    if (this.skewered.length > 0) {
      const moved = Math.min(this.skewered.length, Math.max(0, this.carryCapacity - this.bucketCount));
      const popped = this.skewered.splice(0, moved);
      for (const item of popped) {
        this.bucketCashews.push({ colorType: item.colorType, isHeirloom: item.isHeirloom });
      }
      this.bucketCount += moved;
    }
    if (this.bucketCount <= 0) return 0;

    const amount = this.bucketCount;
    let wildAmount = 0;
    for (const item of this.bucketCashews) {
      if (item.isHeirloom) wildAmount++;
    }
    if (this.matDryingCount > 0) {
      this.matDryElapsed =
        (this.matDryElapsed * this.matDryingCount) / (this.matDryingCount + amount);
    } else {
      this.matDryElapsed = 0;
    }
    this.matDryingCount += amount;
    this.matWildDryingCount += wildAmount;
    this.bucketCount = 0;
    this.bucketCashews = [];
    this.pendingBucketCount = 0;
    this.save();
    return amount;
  }

  /**
   * Loads carried/nearby cashews into the Hillside Rope-Pulley Chute for downhill zip.
   */
  public startPulleyZip(): { totalCount: number; wildCount: number; items: CashewItem[] } {
    if (!this.rope_pulley || this.pulleyState !== 'idle') {
      return { totalCount: 0, wildCount: 0, items: [] };
    }
    if (this.skewered.length > 0) {
      const moved = Math.min(this.skewered.length, Math.max(0, this.carryCapacity - this.bucketCount));
      const popped = this.skewered.splice(0, moved);
      for (const item of popped) {
        this.bucketCashews.push({ colorType: item.colorType, isHeirloom: item.isHeirloom });
      }
      this.bucketCount += moved;
    }
    if (this.bucketCount <= 0) {
      return { totalCount: 0, wildCount: 0, items: [] };
    }

    const totalCount = this.bucketCount;
    let wildCount = 0;
    for (const item of this.bucketCashews) {
      if (item.isHeirloom) wildCount++;
    }
    const items = [...this.bucketCashews];

    this.pulleyCargoTotal = totalCount;
    this.pulleyCargoWild = wildCount;
    this.pulleyCargoItems = items;
    this.pulleyState = 'loading';
    this.pulleyProgress = 0;

    this.bucketCount = 0;
    this.bucketCashews = [];
    this.pendingBucketCount = 0;
    this.save();
    return { totalCount, wildCount, items };
  }

  /**
   * Credits arriving pulley cargo into the base Field Crate and begins empty return.
   */
  public commitPulleyArrival(): number {
    const delivered = this.pulleyCargoTotal;
    if (delivered > 0) {
      this.crateWetCount += delivered;
      this.crateWildWetCount += this.pulleyCargoWild;
    }
    this.pulleyCargoTotal = 0;
    this.pulleyCargoWild = 0;
    this.pulleyCargoItems = [];
    this.pulleyState = 'returning';
    this.pulleyProgress = 0;
    this.save();
    return delivered;
  }

  /**
   * Flushes any mid-zip pulley payload directly into the Field Crate so cargo never vanishes.
   */
  public flushPulleyCargoToCrate(): number {
    const delivered = this.pulleyCargoTotal;
    if (delivered > 0) {
      this.crateWetCount += delivered;
      this.crateWildWetCount += this.pulleyCargoWild;
      this.save();
    }
    this.pulleyCargoTotal = 0;
    this.pulleyCargoWild = 0;
    this.pulleyCargoItems = [];
    this.pulleyState = 'idle';
    this.pulleyProgress = 0;
    return delivered;
  }

  /** Instant bonus rupee credit (e.g., foraging Wild Kokum). */
  public earnInstantRupees(amount: number): void {
    if (amount <= 0) return;
    this.balance += amount;
    this.totalRupeesEarned += amount;
    this.save();
  }

  /** Records a swept Dongar dry-leaf mound index for the current day to prevent reload farming. */
  public markLeafMoundSwept(spotIndex: number): void {
    if (spotIndex < 0) return;
    if (!this.sweptLeafMoundIndices.includes(spotIndex)) {
      this.sweptLeafMoundIndices.push(spotIndex);
      this.save();
    }
  }

  public collectNiroReady(): { totalCashews: number; bottleCount: number } {
    const totalCashews = this.niroReadyCount;
    if (totalCashews <= 0) return { totalCashews: 0, bottleCount: 0 };
    this.niroStoredStandard += this.niroReadyStandard;
    this.niroStoredWild += this.niroReadyWild;
    this.niroReadyStandard = 0;
    this.niroReadyWild = 0;
    this.save();
    const bottleCount = Math.max(1, Math.round(totalCashews / CASHEWS_PER_NIRO_BOTTLE));
    return { totalCashews, bottleCount };
  }

  public startNiroBatch(allowBucketPull: boolean): number {
    if (!this.niro_press || this.isNightfall || this.niroActiveCount > 0 || this.niroReadyCount > 0) {
      return 0;
    }

    const MAX_BATCH = 30;
    let remaining = MAX_BATCH;
    let stdLoaded = 0;
    let wildLoaded = 0;

    if (allowBucketPull) {
      if (this.skewered.length > 0) {
        const moved = Math.min(this.skewered.length, Math.max(0, this.carryCapacity - this.bucketCount));
        const popped = this.skewered.splice(0, moved);
        for (const item of popped) {
          this.bucketCashews.push({ colorType: item.colorType, isHeirloom: item.isHeirloom });
        }
        this.bucketCount += moved;
      }

      if (this.bucketCount > 0) {
        const takeFromBucket = Math.min(remaining, this.bucketCount);
        const taken = this.bucketCashews.splice(0, takeFromBucket);
        for (const item of taken) {
          if (item.isHeirloom) wildLoaded++;
          else stdLoaded++;
        }
        this.bucketCount = this.bucketCashews.length;
        remaining -= takeFromBucket;
      }
    }

    if (remaining > 0 && this.crateWetCount > 0) {
      const pullCrate = Math.min(remaining, this.crateWetCount);
      const wildPull =
        pullCrate === this.crateWetCount
          ? this.crateWildWetCount
          : Math.min(
              this.crateWildWetCount,
              Math.round((pullCrate * this.crateWildWetCount) / this.crateWetCount)
            );
      const stdPull = pullCrate - wildPull;
      this.crateWetCount -= pullCrate;
      this.crateWildWetCount = Math.max(0, this.crateWildWetCount - wildPull);
      stdLoaded += stdPull;
      wildLoaded += wildPull;
    }

    const total = stdLoaded + wildLoaded;
    if (total <= 0) return 0;

    this.niroPressingStandard = stdLoaded;
    this.niroPressingWild = wildLoaded;
    this.niroPressElapsed = 0;
    this.save();
    return total;
  }

  public collectRoasterReady(): number {
    const total = this.roasterReadyCount;
    if (total <= 0) return 0;
    this.roastedStoredStandard += this.roasterReadyStandard;
    this.roastedStoredWild += this.roasterReadyWild;
    this.roasterReadyStandard = 0;
    this.roasterReadyWild = 0;
    this.save();
    return total;
  }

  public startRoasterBatch(): number {
    if (
      !this.drum_roaster ||
      this.isNightfall ||
      this.roasterActiveCount > 0 ||
      this.roasterReadyCount > 0
    ) {
      return 0;
    }
    if (this.matDriedCount <= 0) return 0;

    const pull = Math.min(30, this.matDriedCount);
    const wildPull =
      pull === this.matDriedCount
        ? this.matWildDriedCount
        : Math.min(
            this.matWildDriedCount,
            Math.round((pull * this.matWildDriedCount) / this.matDriedCount)
          );
    const stdPull = pull - wildPull;
    this.matDriedCount -= pull;
    this.matWildDriedCount = Math.max(0, this.matWildDriedCount - wildPull);

    this.roasterActiveStandard = stdPull;
    this.roasterActiveWild = wildPull;
    this.roasterElapsed = 0;
    this.save();
    return pull;
  }

  public rollDailyMandiBonus(avoidRepeat = true): MandiBonusId | null {
    if (!this.upperTerraceUnlocked) {
      this.dailyMandiBonus = null;
      return null;
    }
    const candidates =
      avoidRepeat && this.dailyMandiBonus
        ? MANDI_BONUS_IDS.filter((id) => id !== this.dailyMandiBonus)
        : MANDI_BONUS_IDS;
    const picked = candidates[Math.floor(Math.random() * candidates.length)];
    this.dailyMandiBonus = picked;
    return picked;
  }

  public checkDongarCompleted(): boolean {
    if (this.upperTerraceUnlocked && !this.dongarCompleted && this.balance >= DONGAR_GOAL_RUPEES) {
      this.dongarCompleted = true;
      this.save();
      return true;
    }
    return false;
  }

  /**
   * Non-destructive preview of today's Verandah & Drying Mat yield for the Kanta ledger.
   */
  public previewEveningSale(): DaySaleSummary {
    const stdCrateWet = Math.max(0, this.crateWetCount - this.crateWildWetCount);
    const stdUnfinishedMat = Math.max(0, this.matDryingCount - this.matWildDryingCount);
    const stdDried = Math.max(0, this.matDriedCount - this.matWildDriedCount);

    const wildCrateWet = Math.min(this.crateWetCount, this.crateWildWetCount);
    const wildUnfinishedMat = Math.min(this.matDryingCount, this.matWildDryingCount);
    const wildDried = Math.min(this.matDriedCount, this.matWildDriedCount);

    // Unfinished Niro press cashews settle at wet rate; unfinished Roaster batches settle at sun-dried rate
    const unfinishedNiroStd = this.niroPressingStandard;
    const unfinishedNiroWild = this.niroPressingWild;
    const unfinishedRoasterStd = this.roasterActiveStandard;
    const unfinishedRoasterWild = this.roasterActiveWild;

    const wetCount = stdCrateWet + stdUnfinishedMat + unfinishedNiroStd;
    const driedCount = stdDried + unfinishedRoasterStd;
    const wildWetCount = wildCrateWet + wildUnfinishedMat + unfinishedNiroWild;
    const wildDriedCount = wildDried + unfinishedRoasterWild;

    // Include both collected & waiting-on-tray finished batches
    const niroStdCount = this.niroStoredStandard + this.niroReadyStandard;
    const niroWildCount = this.niroStoredWild + this.niroReadyWild;
    const roastedStdCount = this.roastedStoredStandard + this.roasterReadyStandard;
    const roastedWildCount = this.roastedStoredWild + this.roasterReadyWild;

    const wetKg = wetCount / CASHEWS_PER_KG;
    const driedKg = driedCount / CASHEWS_PER_KG;
    const wildWetKg = wildWetCount / CASHEWS_PER_KG;
    const wildDriedKg = wildDriedCount / CASHEWS_PER_KG;
    const niroStdKg = niroStdCount / CASHEWS_PER_KG;
    const niroWildKg = niroWildCount / CASHEWS_PER_KG;
    const roastedStdKg = roastedStdCount / CASHEWS_PER_KG;
    const roastedWildKg = roastedWildCount / CASHEWS_PER_KG;

    const totalKg =
      wetKg +
      driedKg +
      wildWetKg +
      wildDriedKg +
      niroStdKg +
      niroWildKg +
      roastedStdKg +
      roastedWildKg;

    const bonus = this.upperTerraceUnlocked ? this.dailyMandiBonus : null;
    const driedMult = bonus === 'dried_export' ? 1.25 : 1.0;
    const niroMult = bonus === 'niro_demand' ? 1.3 : 1.0;
    const roastedMult = bonus === 'roasted_festival' ? 1.25 : 1.0;

    const wetEarnings = Math.round(wetKg * WET_PRICE_PER_KG);
    const driedEarnings = Math.round(driedKg * DRIED_PRICE_PER_KG * driedMult);
    const wildWetEarnings = Math.round(wildWetKg * WILD_WET_PRICE_PER_KG);
    const wildDriedEarnings = Math.round(wildDriedKg * WILD_DRIED_PRICE_PER_KG * driedMult);
    const niroStdEarnings = Math.round(
      niroStdKg * WET_PRICE_PER_KG * NIRO_VALUE_MULTIPLIER * niroMult
    );
    const niroWildEarnings = Math.round(
      niroWildKg * WILD_WET_PRICE_PER_KG * NIRO_VALUE_MULTIPLIER * niroMult
    );
    const roastedStdEarnings = Math.round(roastedStdKg * ROASTED_PRICE_PER_KG * roastedMult);
    const roastedWildEarnings = Math.round(roastedWildKg * WILD_ROASTED_PRICE_PER_KG * roastedMult);

    const totalEarnings =
      wetEarnings +
      driedEarnings +
      wildWetEarnings +
      wildDriedEarnings +
      niroStdEarnings +
      niroWildEarnings +
      roastedStdEarnings +
      roastedWildEarnings;

    return {
      day: this.day,
      wetCount,
      driedCount,
      unfinishedMatCount: stdUnfinishedMat,
      unfinishedNiroCount: unfinishedNiroStd,
      unfinishedRoasterCount: unfinishedRoasterStd,
      wetKg,
      driedKg,
      wetEarnings,
      driedEarnings,
      wildWetCount,
      wildDriedCount,
      wildUnfinishedMatCount: wildUnfinishedMat,
      wildUnfinishedNiroCount: unfinishedNiroWild,
      wildUnfinishedRoasterCount: unfinishedRoasterWild,
      wildWetKg,
      wildDriedKg,
      wildWetEarnings,
      wildDriedEarnings,
      niroStdCount,
      niroWildCount,
      niroStdKg,
      niroWildKg,
      niroStdEarnings,
      niroWildEarnings,
      roastedStdCount,
      roastedWildCount,
      roastedStdKg,
      roastedWildKg,
      roastedStdEarnings,
      roastedWildEarnings,
      mandiBonusId: bonus,
      totalKg,
      totalEarnings,
      unStoredCount: this.unStoredCashewsCount,
      isNightfall: this.isNightfall
    };
  }

  /**
   * Commits and settles all stored verandah/kopi cashews at the Evening Kanta Scale.
   */
  public settleEveningSale(): DaySaleSummary {
    const summary = this.previewEveningSale();

    this.skewered = [];
    this.bucketCount = 0;
    this.bucketCashews = [];
    this.pendingBucketCount = 0;
    this.matDryingCount = 0;
    this.matWildDryingCount = 0;
    this.matDryElapsed = 0;
    this.crateWetCount = 0;
    this.crateWildWetCount = 0;
    this.matDriedCount = 0;
    this.matWildDriedCount = 0;
    this.niroPressingStandard = 0;
    this.niroPressingWild = 0;
    this.niroPressElapsed = 0;
    this.niroReadyStandard = 0;
    this.niroReadyWild = 0;
    this.niroStoredStandard = 0;
    this.niroStoredWild = 0;
    this.roasterActiveStandard = 0;
    this.roasterActiveWild = 0;
    this.roasterElapsed = 0;
    this.roasterReadyStandard = 0;
    this.roasterReadyWild = 0;
    this.roastedStoredStandard = 0;
    this.roastedStoredWild = 0;

    this.balance += summary.totalEarnings;
    this.totalRupeesEarned += summary.totalEarnings;

    if (!this.tutorialCompleted && this.tutorialStep <= 2 && summary.totalEarnings > 0) {
      if (this.tutorialStep === 2 || this.balance >= 110 || this.hasBucket) {
        this.tutorialStep = this.hasBambooStick ? 5 : this.hasBucket ? 4 : 3;
        this.save();
      }
    }

    return summary;
  }

  public startNextMorning(): void {
    this.day += 1;
    this.dayTime = 0;
    this.isNightfall = false;
    this.sunsetPromptShown = false;
    this.isNailClogged = false;
    this.bucketState = 'carried';
    this.placedBucketPos.set(0, 0, 0);
    if (this.upperTerraceUnlocked) {
      this.rollDailyMandiBonus(true);
    }
    this.sweptLeafMoundIndices = [];
    this.save();
  }

  public unlockUpperTerrace(): boolean {
    if (this.balance < DEMO_GOAL_RUPEES) return false;
    this.upperTerraceUnlocked = true;
    if (!this.dailyMandiBonus) {
      this.rollDailyMandiBonus(false);
    }
    this.save();
    return true;
  }

  public enableEndlessMode(): void {
    this.endlessMode = true;
    this.save();
  }

  private readNonNegInt(value: unknown, fallback = 0): number {
    return typeof value === 'number' && Number.isFinite(value) && value >= 0
      ? Math.floor(value)
      : fallback;
  }

  private readNonNegNum(value: unknown, fallback = 0): number {
    return typeof value === 'number' && Number.isFinite(value) && value >= 0 ? value : fallback;
  }

  public save(): void {
    try {
      const payload: SavedData = {
        day: this.day,
        balance: this.balance,
        unlocked: Array.from(this.unlocked),
        totalCashewsSkewered: this.totalCashewsSkewered,
        totalRupeesEarned: this.totalRupeesEarned,
        bestSkewerStreak: this.bestSkewerStreak,
        upperTerraceUnlocked: this.upperTerraceUnlocked,
        endlessMode: this.endlessMode,
        tutorialCompleted: this.tutorialCompleted,
        tutorialStep: this.tutorialStep,
        isMuted: this.isMuted,
        activeZone: this.activeZone,
        crateWetCount: this.crateWetCount,
        crateWildWetCount: this.crateWildWetCount,
        matDryingCount: this.matDryingCount,
        matWildDryingCount: this.matWildDryingCount,
        matDryElapsed: this.matDryElapsed,
        matDriedCount: this.matDriedCount,
        matWildDriedCount: this.matWildDriedCount,
        dongar_boots: this.dongar_boots,
        leaf_sweeper: this.leaf_sweeper,
        catch_bunds: this.catch_bunds,
        rope_pulley: this.rope_pulley,
        niro_press: this.niro_press,
        drum_roaster: this.drum_roaster,
        dongarCompleted: this.dongarCompleted,
        dailyMandiBonus: this.dailyMandiBonus,
        pulleyCargoTotal: this.pulleyCargoTotal,
        pulleyCargoWild: this.pulleyCargoWild,
        niroPressingStandard: this.niroPressingStandard,
        niroPressingWild: this.niroPressingWild,
        niroPressElapsed: this.niroPressElapsed,
        niroReadyStandard: this.niroReadyStandard,
        niroReadyWild: this.niroReadyWild,
        niroStoredStandard: this.niroStoredStandard,
        niroStoredWild: this.niroStoredWild,
        roasterActiveStandard: this.roasterActiveStandard,
        roasterActiveWild: this.roasterActiveWild,
        roasterElapsed: this.roasterElapsed,
        roasterReadyStandard: this.roasterReadyStandard,
        roasterReadyWild: this.roasterReadyWild,
        roastedStoredStandard: this.roastedStoredStandard,
        roastedStoredWild: this.roastedStoredWild,
        sweptLeafMoundIndices: [...this.sweptLeafMoundIndices]
      };
      window.localStorage.setItem(SAVE_STORAGE_KEY, JSON.stringify(payload));
      this.hasSavedGame = true;
    } catch {
      // Ignore storage quota or private-mode errors
    }
  }

  public load(): void {
    try {
      const raw = window.localStorage.getItem(SAVE_STORAGE_KEY);
      if (!raw) {
        this.hasSavedGame = false;
        return;
      }
      this.hasSavedGame = true;
      const data = JSON.parse(raw) as Partial<SavedData>;
      if (typeof data.day === 'number' && data.day >= 1) this.day = data.day;
      if (typeof data.balance === 'number' && data.balance >= 0) this.balance = data.balance;
      if (Array.isArray(data.unlocked)) {
        this.unlocked = new Set(data.unlocked);
      }
      // Migrate older saves that unlocked Bamboo Pole or Toplis before Paint Bucket existed
      if (
        (this.unlocked.has('bamboo_nail') ||
          this.unlocked.has('woven_topli') ||
          this.unlocked.has('jumbo_topli')) &&
        !this.unlocked.has('paint_bucket')
      ) {
        this.unlocked.add('paint_bucket');
      }
      if (typeof data.totalCashewsSkewered === 'number') {
        this.totalCashewsSkewered = data.totalCashewsSkewered;
      }
      if (typeof data.totalRupeesEarned === 'number') {
        this.totalRupeesEarned = data.totalRupeesEarned;
      }
      if (typeof data.bestSkewerStreak === 'number') {
        this.bestSkewerStreak = data.bestSkewerStreak;
      }
      if (typeof data.upperTerraceUnlocked === 'boolean') {
        this.upperTerraceUnlocked = data.upperTerraceUnlocked;
      }
      if (typeof data.endlessMode === 'boolean') {
        this.endlessMode = data.endlessMode;
      }
      if (typeof data.tutorialCompleted === 'boolean') {
        this.tutorialCompleted = data.tutorialCompleted;
      }
      if (typeof data.tutorialStep === 'number') {
        this.tutorialStep = data.tutorialStep;
      }
      if (typeof data.isMuted === 'boolean') {
        this.isMuted = data.isMuted;
      }
      this.activeZone =
        data.activeZone === 'courtyard' || data.activeZone === 'dongar'
          ? data.activeZone
          : 'courtyard';
      this.crateWetCount = this.readNonNegInt(data.crateWetCount);
      this.crateWildWetCount = Math.min(
        this.crateWetCount,
        this.readNonNegInt(data.crateWildWetCount)
      );
      this.matDryingCount = this.readNonNegInt(data.matDryingCount);
      this.matWildDryingCount = Math.min(
        this.matDryingCount,
        this.readNonNegInt(data.matWildDryingCount)
      );
      this.matDryElapsed =
        this.matDryingCount > 0
          ? Math.min(DRY_DURATION_SECONDS, this.readNonNegNum(data.matDryElapsed))
          : 0;
      this.matDriedCount = this.readNonNegInt(data.matDriedCount);
      this.matWildDriedCount = Math.min(
        this.matDriedCount,
        this.readNonNegInt(data.matWildDriedCount)
      );
      this.dongar_boots = Boolean(data.dongar_boots) || this.unlocked.has('dongar_boots');
      this.leaf_sweeper = Boolean(data.leaf_sweeper) || this.unlocked.has('leaf_sweeper');
      this.catch_bunds = Boolean(data.catch_bunds) || this.unlocked.has('catch_bunds');
      this.rope_pulley = Boolean(data.rope_pulley) || this.unlocked.has('rope_pulley');
      this.niro_press = Boolean(data.niro_press) || this.unlocked.has('niro_press');
      this.drum_roaster = Boolean(data.drum_roaster) || this.unlocked.has('drum_roaster');
      if (this.dongar_boots) this.unlocked.add('dongar_boots');
      if (this.leaf_sweeper) this.unlocked.add('leaf_sweeper');
      if (this.catch_bunds) this.unlocked.add('catch_bunds');
      if (this.rope_pulley) this.unlocked.add('rope_pulley');
      if (this.niro_press) this.unlocked.add('niro_press');
      if (this.drum_roaster) this.unlocked.add('drum_roaster');

      this.niroPressingStandard = this.readNonNegInt(data.niroPressingStandard);
      this.niroPressingWild = this.readNonNegInt(data.niroPressingWild);
      this.niroPressElapsed =
        this.niroActiveCount > 0
          ? Math.min(NIRO_PRESS_DURATION_SECONDS, this.readNonNegNum(data.niroPressElapsed))
          : 0;
      this.niroReadyStandard = this.readNonNegInt(data.niroReadyStandard);
      this.niroReadyWild = this.readNonNegInt(data.niroReadyWild);
      this.niroStoredStandard = this.readNonNegInt(data.niroStoredStandard);
      this.niroStoredWild = this.readNonNegInt(data.niroStoredWild);

      this.roasterActiveStandard = this.readNonNegInt(data.roasterActiveStandard);
      this.roasterActiveWild = this.readNonNegInt(data.roasterActiveWild);
      this.roasterElapsed =
        this.roasterActiveCount > 0
          ? Math.min(ROASTER_DURATION_SECONDS, this.readNonNegNum(data.roasterElapsed))
          : 0;
      this.roasterReadyStandard = this.readNonNegInt(data.roasterReadyStandard);
      this.roasterReadyWild = this.readNonNegInt(data.roasterReadyWild);
      this.roastedStoredStandard = this.readNonNegInt(data.roastedStoredStandard);
      this.roastedStoredWild = this.readNonNegInt(data.roastedStoredWild);

      this.sweptLeafMoundIndices = Array.isArray(data.sweptLeafMoundIndices)
        ? Array.from(
            new Set(
              data.sweptLeafMoundIndices.filter(
                (n): n is number => typeof n === 'number' && Number.isInteger(n) && n >= 0
              )
            )
          )
        : [];

      this.dongarCompleted = Boolean(data.dongarCompleted);
      this.dailyMandiBonus =
        data.dailyMandiBonus && MANDI_BONUS_IDS.includes(data.dailyMandiBonus)
          ? data.dailyMandiBonus
          : null;
      if (this.upperTerraceUnlocked && !this.dailyMandiBonus) {
        this.rollDailyMandiBonus(false);
      }

      // Credit any saved mid-zip pulley payload cleanly into the crate on reload
      const savedPulleyTotal = this.readNonNegInt(data.pulleyCargoTotal);
      const savedPulleyWild = Math.min(savedPulleyTotal, this.readNonNegInt(data.pulleyCargoWild));
      if (savedPulleyTotal > 0) {
        this.crateWetCount += savedPulleyTotal;
        this.crateWildWetCount += savedPulleyWild;
      }
      this.pulleyState = 'idle';
      this.pulleyProgress = 0;
      this.pulleyCargoTotal = 0;
      this.pulleyCargoWild = 0;
      this.pulleyCargoItems = [];

      if (this.crateWildWetCount > this.crateWetCount) this.crateWildWetCount = this.crateWetCount;
      if (this.matWildDryingCount > this.matDryingCount) this.matWildDryingCount = this.matDryingCount;
      if (this.matWildDriedCount > this.matDriedCount) this.matWildDriedCount = this.matDriedCount;
      if (!this.tutorialCompleted) {
        if (this.hasBambooStick) {
          this.tutorialStep = Math.max(this.tutorialStep, 5);
        } else if (this.hasBucket) {
          this.tutorialStep = Math.max(this.tutorialStep, 4);
        }
      }
      this.bucketState = 'carried';
      this.placedBucketPos.set(0, 0, 0);
      this.bucketCount = 0;
      this.bucketCashews = [];
      this.pendingBucketCount = 0;
      this.isNightfall = false;
      if (
        !this.tutorialCompleted &&
        this.tutorialStep === 2 &&
        this.balance === 0 &&
        this.crateWetCount === 0
      ) {
        this.tutorialStep = 1;
      }
    } catch {
      this.hasSavedGame = false;
    }
  }

  public resetSave(): void {
    try {
      window.localStorage.removeItem(SAVE_STORAGE_KEY);
    } catch {}
    this.hasSavedGame = false;
    this.activeZone = 'courtyard';
    this.day = 1;
    this.dayTime = 0;
    this.balance = 0;
    this.bucketCount = 0;
    this.bucketCashews = [];
    this.pendingBucketCount = 0;
    this.bucketState = 'carried';
    this.placedBucketPos.set(0, 0, 0);
    this.crateWetCount = 0;
    this.crateWildWetCount = 0;
    this.matDryingCount = 0;
    this.matWildDryingCount = 0;
    this.matDryElapsed = 0;
    this.matDriedCount = 0;
    this.matWildDriedCount = 0;
    this.skewered = [];
    this.isNailClogged = false;
    this.toolMode = 'nail';
    this.isCrouching = false;
    this.isNightfall = false;
    this.sunsetPromptShown = false;
    this.unlocked.clear();
    this.dongar_boots = false;
    this.leaf_sweeper = false;
    this.catch_bunds = false;
    this.rope_pulley = false;
    this.niro_press = false;
    this.drum_roaster = false;
    this.niroPressingStandard = 0;
    this.niroPressingWild = 0;
    this.niroPressElapsed = 0;
    this.niroReadyStandard = 0;
    this.niroReadyWild = 0;
    this.niroStoredStandard = 0;
    this.niroStoredWild = 0;
    this.roasterActiveStandard = 0;
    this.roasterActiveWild = 0;
    this.roasterElapsed = 0;
    this.roasterReadyStandard = 0;
    this.roasterReadyWild = 0;
    this.roastedStoredStandard = 0;
    this.roastedStoredWild = 0;
    this.dailyMandiBonus = null;
    this.dongarCompleted = false;
    this.sweptLeafMoundIndices = [];
    this.pulleyState = 'idle';
    this.pulleyProgress = 0;
    this.pulleyCargoTotal = 0;
    this.pulleyCargoWild = 0;
    this.pulleyCargoItems = [];
    this.totalCashewsSkewered = 0;
    this.totalRupeesEarned = 0;
    this.bestSkewerStreak = 0;
    this.currentSkewerStreak = 0;
    this.upperTerraceUnlocked = false;
    this.endlessMode = false;
    this.tutorialStep = 0;
    this.tutorialPickedCount = 0;
    this.tutorialCompleted = false;
  }
}
